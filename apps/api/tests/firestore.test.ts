import { exportPKCS8, generateKeyPair } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectFirestore,
  listFirestoreCollection,
  runFirestoreTransaction,
} from "../src/firestore";
import type { Firestore } from "../src/firestore.types";
import { deferred } from "./deferred";

const issued = (access_token: string, expires_in: unknown = 3600) =>
  Response.json({ access_token, expires_in });
const unauthorized = () => Response.json({ error: { status: "UNAUTHENTICATED" } }, { status: 401 });

describe("Firestore service credentials", () => {
  const tokenUrl = "https://oauth2.googleapis.com/token";
  const fetchMock = vi.fn<typeof fetch>();
  let projectNumber = 0;
  let privateKey: string;
  let rotatedKey: string;
  const bindings = () => ({
    FIREBASE_PROJECT_ID: `fixture-${projectNumber}`,
    FIRESTORE_SERVICE_ACCOUNT_EMAIL: "fixture@example.test",
    FIRESTORE_PRIVATE_KEY: privateKey,
  });
  const exchanges = () => fetchMock.mock.calls.filter(([url]) => url === tokenUrl).length;

  beforeAll(async () => {
    const [initial, rotated] = await Promise.all([
      generateKeyPair("RS256", { extractable: true }),
      generateKeyPair("RS256", { extractable: true }),
    ]);
    [privateKey, rotatedKey] = await Promise.all([
      exportPKCS8(initial.privateKey),
      exportPKCS8(rotated.privateKey),
    ]);
  });
  beforeEach(() => {
    projectNumber++;
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("uses the provider lifetime from exchange start and refreshes 60 seconds early", async () => {
    fetchMock.mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 2000);
      return issued("first", 120);
    });
    fetchMock.mockResolvedValueOnce(issued("second"));
    const start = Date.now();
    await connectFirestore(bindings());
    vi.setSystemTime(start + 59_999);
    await connectFirestore(bindings());
    expect(exchanges()).toBe(1);
    vi.setSystemTime(start + 60_000);
    await connectFirestore(bindings());
    expect(exchanges()).toBe(2);
  });

  it("refreshes when project, service account email or signing key changes", async () => {
    fetchMock.mockImplementation(async () => issued("token"));
    const env = bindings();
    const project = { ...env, FIREBASE_PROJECT_ID: "different-project" };
    const email = { ...project, FIRESTORE_SERVICE_ACCOUNT_EMAIL: "other@example.test" };
    const key = { ...email, FIRESTORE_PRIVATE_KEY: rotatedKey };
    for (const config of [env, project, email, key, key]) {
      await connectFirestore(config);
    }
    expect(exchanges()).toBe(4);
  });

  it.each([{}, { expires_in: "3600" }, { expires_in: 60 }, { expires_in: 2.5 }])(
    "does not reuse a token with uncacheable lifetime metadata %j",
    async (metadata) => {
      fetchMock.mockImplementation(async (url) =>
        url === tokenUrl
          ? Response.json({ access_token: "token", ...metadata })
          : Response.json({}),
      );
      const first = await connectFirestore(bindings());
      await first.request("/a");
      await connectFirestore(bindings());
      expect(exchanges()).toBe(2);
      expect(fetchMock.mock.calls[1]?.[1]?.headers).toMatchObject({
        Authorization: "Bearer token",
      });
    },
  );

  it("does not share a pending exchange between cold requests or cache a failed exchange", async () => {
    const started = deferred<void>();
    const firstToken = deferred<Response>();
    fetchMock.mockImplementationOnce(() => {
      started.resolve();
      return firstToken.promise;
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const first = connectFirestore(bindings());
    await started.promise;
    try {
      await expect(connectFirestore(bindings())).rejects.toMatchObject({ status: "TOKEN" });
      fetchMock.mockResolvedValueOnce(issued("third"));
      await connectFirestore(bindings());
    } finally {
      firstToken.resolve(issued("first"));
      await first;
    }
    await connectFirestore(bindings());
    expect(exchanges()).toBe(3);
  });

  it("evicts a rejected credential without repeating the failing commit", async () => {
    fetchMock
      .mockResolvedValueOnce(issued("first"))
      .mockResolvedValueOnce(Response.json({ transaction: "tx" }))
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(issued("second"));
    const db = await connectFirestore(bindings());
    await expect(
      runFirestoreTransaction(db, async (_get, writes) => {
        writes.push({ delete: db.documents + "/fixture/test" });
      }),
    ).rejects.toMatchObject({ status: "UNAUTHENTICATED" });
    await connectFirestore(bindings());
    expect(fetchMock.mock.calls.map(([url]) => String(url).replace(db.documents, "db"))).toEqual([
      tokenUrl,
      "https://firestore.googleapis.com/v1/db:beginTransaction",
      "https://firestore.googleapis.com/v1/db:commit",
      "https://firestore.googleapis.com/v1/db:rollback",
      tokenUrl,
    ]);
  });

  it("keeps a newer credential when an older request gets a delayed 401", async () => {
    const response = deferred<Response>();
    fetchMock
      .mockResolvedValueOnce(issued("old", 120))
      .mockImplementationOnce(() => response.promise)
      .mockResolvedValueOnce(issued("new"))
      .mockResolvedValueOnce(Response.json({}));
    const old = await connectFirestore(bindings());
    const rejected = expect(old.request("/a")).rejects.toMatchObject({
      status: "UNAUTHENTICATED",
    });
    vi.setSystemTime(Date.now() + 60_000);
    await connectFirestore(bindings());
    response.resolve(unauthorized());
    await rejected;
    await (await connectFirestore(bindings())).request("/b");
    expect(exchanges()).toBe(2);
    expect(fetchMock.mock.lastCall?.[1]?.headers).toMatchObject({
      Authorization: "Bearer new",
    });
  });
});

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
