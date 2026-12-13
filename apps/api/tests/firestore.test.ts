import { describe, expect, it } from "vitest";
import { listFirestoreCollection } from "../src/firestore";
import type { Firestore } from "../src/firestore.types";

/** Serves copies of the scripted pages in order and records the requested paths. */
function scriptedFirestore(script: unknown[]) {
  const pages = [...script];
  const requests: string[] = [];
  const db: Firestore = {
    documents: "projects/demo/databases/(default)/documents",
    async request(path) {
      requests.push(path);
      const page = pages.shift();
      if (page === undefined) throw new Error("Unexpected extra page request");
      return page;
    },
  };
  return { db, requests };
}

const doc = (id: string) => ({ name: `/c/${id}`, fields: { name: { stringValue: id } } });
const pageToken = (request: string) =>
  new URL(request, "https://example.test").searchParams.get("pageToken");

describe("Firestore collection listing", () => {
  it("requests one empty page when the collection has no documents", async () => {
    for (const page of [{}, { documents: [] }, { documents: [], nextPageToken: "" }]) {
      const { db, requests } = scriptedFirestore([page]);
      await expect(listFirestoreCollection(db, "/c")).resolves.toEqual([]);
      expect(requests).toEqual(["/c?pageSize=100"]);
    }
  });

  it("follows opaque page tokens across pages and encodes them", async () => {
    const token = "a+b/=?&x y";
    const { db, requests } = scriptedFirestore([
      { documents: [doc("a")], nextPageToken: token },
      { documents: [doc("b"), doc("c")], nextPageToken: "last" },
      { documents: [doc("d")] },
    ]);

    const documents = await listFirestoreCollection(db, "/c");

    expect(documents.map((document) => document.fields.name?.stringValue)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(requests).toHaveLength(3);
    expect(pageToken(requests[0] ?? "")).toBeNull();
    // The token survives reserved characters because it is form-encoded, never concatenated raw.
    expect(requests[1]).toContain(new URLSearchParams({ pageToken: token }).toString());
    expect(pageToken(requests[1] ?? "")).toBe(token);
    expect(pageToken(requests[2] ?? "")).toBe("last");
    for (const request of requests) expect(request).toContain("pageSize=100");
  });

  it.each([
    ["a page that is not an object", [null]],
    ["a document list that is not an array", [{ documents: 7 }]],
    ["a document outside the string-field format", [{ documents: [{ name: 1 }] }]],
    ["a page token that is not a string", [{ documents: [], nextPageToken: 2 }]],
    [
      "a later page that is malformed",
      [{ documents: [doc("a")], nextPageToken: "next" }, { documents: "nope" }],
    ],
  ])("rejects %s instead of returning documents", async (_label, pages) => {
    const { db, requests } = scriptedFirestore(pages);
    await expect(listFirestoreCollection(db, "/c")).rejects.toThrow();
    expect(requests).toHaveLength(pages.length);
  });
});
