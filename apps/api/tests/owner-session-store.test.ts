import { afterEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "../src/firestore.types";
import {
  OWNER_SIGN_OUT_CACHE_TTL_MS,
  createOwnerSignOutReader,
  readSignOutAt,
  recordOwnerSignOutAt,
  recordSignOutAt,
  resetOwnerSignOutCache,
} from "../src/auth/owner-session-store";
import { firestoreOwnerKey } from "../src/firestore";
import { memoryFirestore } from "./memory-firestore";

const uid = "owner";
const env = { FIREBASE_PROJECT_ID: "project-1" };

afterEach(() => {
  resetOwnerSignOutCache();
  vi.restoreAllMocks();
});

describe("owner session storage", () => {
  it("returns no floor for a missing record and reads stored seconds", async () => {
    const { db } = memoryFirestore();
    expect(await readSignOutAt(db, uid)).toBeUndefined();
    await recordSignOutAt(db, uid, 0);
    expect(await readSignOutAt(db, uid)).toBe(0);
  });

  it("keeps the latest second and retries a transaction conflict", async () => {
    const fixture = memoryFirestore();
    await recordSignOutAt(fixture.db, uid, 100);
    await recordSignOutAt(fixture.db, uid, 99);
    expect(await readSignOutAt(fixture.db, uid)).toBe(100);
    fixture.failNextCommit();
    await recordSignOutAt(fixture.db, uid, 101);
    expect(await readSignOutAt(fixture.db, uid)).toBe(101);
  });

  it.each(["", "-1", "1.5", "1e3", "invalid", "9007199254740992"])(
    "rejects an invalid stored time %j",
    async (stringValue) => {
      const { db, data } = memoryFirestore();
      const name = `${db.documents}/ownerSessions/${firestoreOwnerKey(uid)}`;
      data.set(name, { name, fields: { signOutAt: { stringValue } } });
      await expect(readSignOutAt(db, uid)).rejects.toThrow("Invalid owner session record");
      await expect(recordSignOutAt(db, uid, 100)).rejects.toThrow("Invalid owner session record");
      expect(data.get(name)?.fields.signOutAt?.stringValue).toBe(stringValue);
    },
  );
});

describe("owner sign-out cache", () => {
  it("caches missing and recorded sign-out values for at most five seconds", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(10_000);
    const fixture = memoryFirestore();
    const connect = vi.fn(async () => fixture.db);
    const read = createOwnerSignOutReader(connect);
    expect(OWNER_SIGN_OUT_CACHE_TTL_MS).toBe(5_000);

    expect(await read(env, uid)).toBeUndefined();
    expect(connect).toHaveBeenCalledTimes(1);
    const readsAfterFirst = fixture.requests.length;
    expect(readsAfterFirst).toBeGreaterThan(0);

    clock.mockReturnValue(14_999);
    expect(await read(env, uid)).toBeUndefined();
    expect(connect).toHaveBeenCalledTimes(1);
    expect(fixture.requests.length).toBe(readsAfterFirst);

    await recordSignOutAt(fixture.db, uid, 42);
    clock.mockReturnValue(15_000);
    expect(await read(env, uid)).toBe(42);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("never caches a failed storage read", async () => {
    const fixture = memoryFirestore();
    let fail = true;
    const db: Firestore = {
      documents: fixture.db.documents,
      request(path, body) {
        if (path === ":batchGet" && fail) {
          fail = false;
          return Promise.reject(new Error("Storage offline"));
        }
        return fixture.db.request(path, body);
      },
    };
    const connect = vi.fn(async () => db);
    const read = createOwnerSignOutReader(connect);
    await expect(read(env, uid)).rejects.toThrow("Storage offline");
    expect(await read(env, uid)).toBeUndefined();
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("keeps a newer same-isolate sign-out when an older read finishes late", async () => {
    vi.spyOn(Date, "now").mockReturnValue(20_000);
    let release: ((rows: unknown) => void) | undefined;
    let started: (() => void) | undefined;
    const startedReading = new Promise<void>((resolve) => {
      started = resolve;
    });
    const db: Firestore = {
      documents: "projects/project-1/databases/(default)/documents",
      request(path) {
        if (path !== ":batchGet") return Promise.reject(new Error("Unexpected request"));
        started?.();
        return new Promise((finish) => {
          release = finish;
        });
      },
    };
    const read = createOwnerSignOutReader(async () => db);
    const pending = read(env, uid);
    await startedReading;
    await recordOwnerSignOutAt(env, memoryFirestore().db, uid, 200);
    if (!release) throw new Error("Sign-out read did not start");
    release([]);
    expect(await pending).toBe(200);

    const connectAgain = vi.fn(async () => memoryFirestore().db);
    const readAgain = createOwnerSignOutReader(connectAgain);
    expect(await readAgain(env, uid)).toBe(200);
    expect(connectAgain).not.toHaveBeenCalled();
  });
});
