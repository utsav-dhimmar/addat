import { describe, expect, it } from "vitest";
import { readSignOutAt, recordSignOutAt } from "../src/auth/owner-session-store";
import { firestoreOwnerKey } from "../src/firestore";
import { memoryFirestore } from "./memory-firestore";

const uid = "owner";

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
