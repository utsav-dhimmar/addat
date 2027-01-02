import {
  connectFirestore,
  firestoreOwnerKey,
  readFirestoreDocuments,
  runFirestoreTransaction,
} from "../firestore";
import type { Firestore, FirestoreDocument } from "../firestore.types";
import type { WorkerEnv } from "../worker-env";

export type ReadSignOutAt = (
  env: WorkerEnv["Bindings"],
  uid: string,
) => Promise<number | undefined>;

/** Maximum time a Worker isolate may reuse a successfully read sign-out time. */
export const OWNER_SIGN_OUT_CACHE_TTL_MS = 5_000;

type CacheEntry = {
  key: string;
  signOutAt: number | undefined;
  expiresAt: number;
};

let cachedSignOut: CacheEntry | undefined;

function cacheKey(projectId: string, uid: string) {
  return `${projectId}\0${uid}`;
}

function storeCached(projectId: string, uid: string, signOutAt: number | undefined) {
  const key = cacheKey(projectId, uid);
  const now = Date.now();
  const previous = cachedSignOut;
  const fresh = previous?.key === key && previous.expiresAt > now ? previous : undefined;
  const value =
    fresh?.signOutAt === undefined
      ? signOutAt
      : signOutAt === undefined
        ? fresh.signOutAt
        : Math.max(fresh.signOutAt, signOutAt);
  cachedSignOut = {
    key,
    signOutAt: value,
    expiresAt: Math.max(fresh?.expiresAt ?? 0, now + OWNER_SIGN_OUT_CACHE_TTL_MS),
  };
  return value;
}

/** Clears the module-level sign-out cache between isolated tests. */
export function resetOwnerSignOutCache() {
  cachedSignOut = undefined;
}

function sessionDocumentName(db: Firestore, uid: string) {
  return `${db.documents}/ownerSessions/${firestoreOwnerKey(uid)}`;
}

function decodeSignOutAt(doc: FirestoreDocument | undefined) {
  if (!doc) return undefined;
  const value = doc.fields.signOutAt?.stringValue;
  const seconds = Number(value);
  if (value === undefined || !/^\d+$/.test(value) || !Number.isSafeInteger(seconds)) {
    throw new Error("Invalid owner session record");
  }
  return seconds;
}

export async function readSignOutAt(db: Firestore, uid: string) {
  const name = sessionDocumentName(db, uid);
  const documents = await readFirestoreDocuments(db, [name]);
  return decodeSignOutAt(documents.get(name));
}

/** Creates a sign-out reader sharing the isolate cache, with injectable storage for tests. */
export function createOwnerSignOutReader(
  connect: (env: WorkerEnv["Bindings"]) => Promise<Firestore> = connectFirestore,
): ReadSignOutAt {
  return async (env, uid) => {
    const projectId = env.FIREBASE_PROJECT_ID;
    if (!projectId) return readSignOutAt(await connect(env), uid);
    const key = cacheKey(projectId, uid);
    const now = Date.now();
    if (cachedSignOut?.key === key && cachedSignOut.expiresAt > now) {
      return cachedSignOut.signOutAt;
    }
    const signOutAt = await readSignOutAt(await connect(env), uid);
    return storeCached(projectId, uid, signOutAt);
  };
}

export const readOwnerSignOutAt: ReadSignOutAt = createOwnerSignOutReader();

export async function recordSignOutAt(db: Firestore, uid: string, seconds: number) {
  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new Error("Invalid sign-out time");
  }
  const name = sessionDocumentName(db, uid);
  return runFirestoreTransaction(db, async (get, writes) => {
    const previous = decodeSignOutAt(await get(name));
    const signOutAt = Math.max(previous ?? 0, seconds);
    writes.push({ update: { name, fields: { signOutAt: { stringValue: String(signOutAt) } } } });
    return signOutAt;
  });
}

/** Records sign-out and immediately refreshes the same-isolate cache after success. */
export async function recordOwnerSignOutAt(
  env: WorkerEnv["Bindings"],
  db: Firestore,
  uid: string,
  seconds: number,
) {
  const recorded = await recordSignOutAt(db, uid, seconds);
  const projectId = env.FIREBASE_PROJECT_ID;
  if (projectId) storeCached(projectId, uid, recorded);
  return recorded;
}
