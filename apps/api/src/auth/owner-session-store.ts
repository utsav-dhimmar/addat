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

export const readOwnerSignOutAt: ReadSignOutAt = async (env, uid) =>
  readSignOutAt(await connectFirestore(env), uid);

export async function recordSignOutAt(db: Firestore, uid: string, seconds: number) {
  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new Error("Invalid sign-out time");
  }
  const name = sessionDocumentName(db, uid);
  await runFirestoreTransaction(db, async (get, writes) => {
    const previous = decodeSignOutAt(await get(name));
    const signOutAt = Math.max(previous ?? 0, seconds);
    writes.push({ update: { name, fields: { signOutAt: { stringValue: String(signOutAt) } } } });
  });
}
