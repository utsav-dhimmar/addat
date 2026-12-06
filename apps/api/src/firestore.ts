import { importPKCS8, SignJWT } from "jose";
import { z } from "@hono/zod-openapi";
import type { WorkerEnv } from "./worker-env";

const tokenUrl = "https://oauth2.googleapis.com/token";
const tokenSchema = z.object({ access_token: z.string().min(1) });
const errorSchema = z.object({ error: z.object({ status: z.string() }) });

/** A provider or configuration failure with a status safe to classify. */
export class FirestoreError extends Error {
  constructor(readonly status: string) {
    super("Firestore request failed");
  }
}

/** Authenticates the Worker to Firestore. */
export async function connectFirestore(env: WorkerEnv["Bindings"]): Promise<Firestore> {
  const project = env?.FIREBASE_PROJECT_ID;
  if (!project || !/^[a-z][a-z0-9-]+$/.test(project)) {
    throw new FirestoreError("CONFIGURATION");
  }

  const email = env.FIRESTORE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = env.FIRESTORE_PRIVATE_KEY;

  if (!email || !privateKey) throw new FirestoreError("CONFIGURATION");
  const key = await importPKCS8(privateKey.replaceAll("\\n", "\n"), "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(email)
    .setAudience(tokenUrl)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenResponse.ok) throw new FirestoreError("TOKEN");
  const token = tokenSchema.parse(await tokenResponse.json()).access_token;

  const documents = `projects/${project}/databases/(default)/documents`;
  async function request(path: string, body?: object) {
    const response = await fetch(`https://firestore.googleapis.com/v1/${documents}${path}`, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await response.json();
    if (!response.ok) {
      const failure = errorSchema.safeParse(data);
      throw new FirestoreError(failure.success ? failure.data.error.status : "UNAVAILABLE");
    }
    return data;
  }
  return { documents, request };
}

/** Authenticated REST transport; operation-specific decoders validate the returned JSON. */
export interface Firestore {
  documents: string;
  request(path: string, body?: object): Promise<unknown>;
}

export type FirestoreDocument = z.infer<typeof firestoreDocumentSchema>;
export type FirestoreWrite =
  | {
      update: { name: string; fields: Record<string, { stringValue: string }> };
      currentDocument?: { exists: false };
    }
  | { delete: string };

export const firestoreDocumentSchema = z.object({
  name: z.string(),
  fields: z.record(z.string(), z.object({ stringValue: z.string() })),
});
const readSchema = z.array(
  z.union([z.object({ found: firestoreDocumentSchema }), z.object({ missing: z.string() })]),
);

export function firestoreOwnerKey(uid: string) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(uid)))
    .replaceAll("/", "_")
    .replaceAll("+", "-")
    .replace(/=+$/, "");
}

export async function readFirestoreDocuments(db: Firestore, names: string[], transaction?: string) {
  const rows = readSchema.parse(
    await db.request(":batchGet", { documents: names, ...(transaction ? { transaction } : {}) }),
  );
  return new Map(rows.flatMap((row) => ("found" in row ? [[row.found.name, row.found]] : [])));
}

/** Runs replay-safe document reads and writes with bounded retries for transaction conflicts. */
export async function runFirestoreTransaction<T>(
  db: Firestore,
  run: (
    get: (name: string) => Promise<FirestoreDocument | undefined>,
    writes: FirestoreWrite[],
  ) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const started = z
      .object({ transaction: z.string() })
      .parse(await db.request(":beginTransaction", {}));
    const { transaction } = started;
    const writes: FirestoreWrite[] = [];
    try {
      const result = await run(async (name) => {
        const documents = await readFirestoreDocuments(db, [name], transaction);
        return documents.get(name);
      }, writes);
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
