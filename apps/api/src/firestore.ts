import { importPKCS8, SignJWT } from "jose";
import {
  batchGetResponseSchema,
  firestoreErrorSchema,
  firestorePageSchema,
  oauthTokenSchema,
  transactionSchema,
} from "./firestore.schemas";
import type {
  Firestore,
  FirestoreDocument,
  FirestorePage,
  FirestoreWrite,
} from "./firestore.types";
import type { WorkerEnv } from "./worker-env";

const tokenUrl = "https://oauth2.googleapis.com/token";
const pageSize = "100";
const refreshMarginMs = 60_000;

type ServiceCredential = {
  project: string;
  email: string;
  privateKey: string;
  token: string;
  usableUntil: number;
};

// Only completed credentials can cross requests within the same Worker isolate.
let cachedCredential: ServiceCredential | undefined;

/** A provider or configuration failure with a status safe to classify. */
export class FirestoreError extends Error {
  constructor(readonly status: string) {
    super("Firestore request failed");
  }
}

async function mintFirestoreCredential(
  project: string,
  email: string,
  privateKey: string,
): Promise<ServiceCredential> {
  const key = await importPKCS8(privateKey.replaceAll("\\n", "\n"), "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(email)
    .setAudience(tokenUrl)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
  const startedAt = Date.now();
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenResponse.ok) throw new FirestoreError("TOKEN");
  const { access_token: token, expires_in: expiresIn } = oauthTokenSchema.parse(
    await tokenResponse.json(),
  );
  const usableUntil = startedAt + expiresIn * 1000 - refreshMarginMs;
  return { project, email, privateKey, token, usableUntil };
}

/** Connects to Firestore using the configured service account and a request-local client. */
export async function connectFirestore(env: WorkerEnv["Bindings"]): Promise<Firestore> {
  const project = env?.FIREBASE_PROJECT_ID;
  const email = env?.FIRESTORE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = env?.FIRESTORE_PRIVATE_KEY;
  if (!project || !/^[a-z][a-z0-9-]+$/.test(project) || !email || !privateKey) {
    throw new FirestoreError("CONFIGURATION");
  }

  const matchesBindings = (credential: ServiceCredential) =>
    credential.project === project &&
    credential.email === email &&
    credential.privateKey === privateKey;
  let credential = cachedCredential;
  if (!credential || !matchesBindings(credential) || credential.usableUntil <= Date.now()) {
    credential = await mintFirestoreCredential(project, email, privateKey);
    if (Number.isSafeInteger(credential.usableUntil) && credential.usableUntil > Date.now()) {
      cachedCredential = credential;
    }
  }
  const { token } = credential;

  const documents = `projects/${project}/databases/(default)/documents`;
  async function request(path: string, body?: object) {
    const response = await fetch(`https://firestore.googleapis.com/v1/${documents}${path}`, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8000),
    });
    const current = cachedCredential;
    if (response.status === 401 && current?.token === token && matchesBindings(current)) {
      cachedCredential = undefined;
    }
    const data: unknown = await response.json();
    if (!response.ok) {
      const failure = firestoreErrorSchema.safeParse(data);
      throw new FirestoreError(failure.success ? failure.data.error.status : "UNAVAILABLE");
    }
    return data;
  }
  return { documents, request };
}

/** Encodes a UID as the URL-safe document key that scopes all owner data. */
export function firestoreOwnerKey(uid: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(uid)))
    .replaceAll("/", "_")
    .replaceAll("+", "-")
    .replace(/=+$/, "");
}

/**
 * Reads every document in a collection by following the provider's page tokens.
 *
 * Pages of 100 documents are requested so large collections are paged by
 * Firestore instead of truncated. Tokens are treated as opaque and URL-encoded.
 * A page without `nextPageToken` ends the listing and a page without
 * `documents` is empty. Only the storage envelope is validated here; callers
 * decode their own documents.
 *
 * @param collection Path relative to the database's `documents` root.
 * @returns Every listed document in provider order.
 * @throws If any page is outside the Firestore page format. Nothing is returned for a listing that fails partway.
 */
export async function listFirestoreCollection(
  db: Firestore,
  collection: string,
): Promise<FirestoreDocument[]> {
  const documents: FirestoreDocument[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize });
    if (pageToken) query.set("pageToken", pageToken);
    const page: FirestorePage = firestorePageSchema.parse(
      await db.request(`${collection}?${query}`),
    );
    documents.push(...(page.documents ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return documents;
}

/**
 * Reads documents by name, optionally inside a transaction, and returns only the ones that exist keyed by name.
 * @throws If the response is outside the `:batchGet` format. Missing documents are not an error.
 */
export async function readFirestoreDocuments(db: Firestore, names: string[], transaction?: string) {
  const rows = batchGetResponseSchema.parse(
    await db.request(":batchGet", { documents: names, ...(transaction ? { transaction } : {}) }),
  );
  return new Map(rows.flatMap((row) => ("found" in row ? [[row.found.name, row.found]] : [])));
}

/**
 * Runs replay-safe document reads and writes with bounded retries for transaction conflicts.
 *
 * `get` reads inside the transaction. Writes pushed by `run` commit together only
 * when it returns; otherwise the transaction rolls back. A conflict retries the
 * whole `run` up to three times, so `run` must be free of side effects apart
 * from its pushes.
 *
 * @throws The first non-retryable error from `run` or storage, or a conflict that remained after three retries.
 */
export async function runFirestoreTransaction<T>(
  db: Firestore,
  run: (
    get: (name: string) => Promise<FirestoreDocument | undefined>,
    writes: FirestoreWrite[],
    transaction: string,
  ) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const started = transactionSchema.parse(await db.request(":beginTransaction", {}));
    const { transaction } = started;
    const writes: FirestoreWrite[] = [];
    try {
      const result = await run(
        async (name) => {
          const documents = await readFirestoreDocuments(db, [name], transaction);
          return documents.get(name);
        },
        writes,
        transaction,
      );
      if (writes.length) await db.request(":commit", { transaction, writes });
      else await db.request(":rollback", { transaction });
      return result;
    } catch (error) {
      await db.request(":rollback", { transaction }).catch(() => undefined);
      if (
        !(error instanceof FirestoreError) ||
        !["ABORTED", "ALREADY_EXISTS", "FAILED_PRECONDITION"].includes(error.status) ||
        attempt >= 3
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * 2 ** attempt));
    }
  }
}
