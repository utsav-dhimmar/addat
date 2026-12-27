import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { z } from "@hono/zod-openapi";
import { ownerCalendar } from "@repo/domain/habit-tracking";
import { weekMonday } from "@repo/domain/iso-week";
import { decodeJwt, importPKCS8, SignJWT } from "jose";
import {
  connectFirestore,
  firestoreOwnerKey,
  listFirestoreCollection,
  readFirestoreDocuments,
} from "../src/firestore";
import type { FirestoreWrite } from "../src/firestore.types";

const settingsSchema = z.object({
  FIREBASE_PROJECT_ID: z.string().min(1),
  ALLOWED_FIREBASE_UID: z.string().min(1),
  FIRESTORE_SERVICE_ACCOUNT_EMAIL: z.string().min(1),
  FIRESTORE_PRIVATE_KEY: z.string().min(1),
  OWNER_TIME_ZONE: z.string().min(1),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1),
  VITE_FIREBASE_API_KEY: z.string().min(1),
  VITE_FIREBASE_APP_ID: z.string().min(1),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1),
});
const sessionSchema = z.object({ idToken: z.string(), localId: z.string() });
const environmentSchema = z.enum(["local", "cloudflare"]);
const fixtureSchema = z.object({
  today: z.iso.date(),
  week: z.iso.date(),
  habit: z.uuid(),
  documents: z.array(z.string()),
  owner: sessionSchema,
  visitor: sessionSchema,
  key: z.string(),
});
type Settings = z.infer<typeof settingsSchema>;
type DocumentWrite = Extract<FirestoreWrite, { update: object }>;
export type BenchmarkEnvironment = z.infer<typeof environmentSchema>;
export type Fixture = z.infer<typeof fixtureSchema>;
export const focus = "Latency benchmark week";
export const habitName = "Latency benchmark habit";
const fixturePrefix = "addat-latency-";

export async function loadSettings(file: string) {
  return settingsSchema.parse(parseEnv(await readFile(file, "utf8")));
}

export async function loadFixture(directory: string, environment: BenchmarkEnvironment) {
  return fixtureSchema.parse(
    JSON.parse(await readFile(join(directory, environment + ".json"), "utf8")),
  );
}

async function identity(settings: Settings, action: string, body: object) {
  const query = new URLSearchParams({ key: settings.VITE_FIREBASE_API_KEY });
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:${action}?${query}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    },
  );
  const data: unknown = await response.json();
  if (!response.ok) {
    const provider = z.object({ error: z.object({ message: z.string() }) }).safeParse(data);
    const reason = provider.success ? provider.data.error.message : "";
    const code = /^[A-Z_]+$/.test(reason) ? " " + reason : "";
    throw new Error(`Firebase Authentication ${action} returned ${response.status}${code}`);
  }
  return data;
}

export async function customToken(settings: Settings, uid: string) {
  assert(uid.startsWith(fixturePrefix) && uid !== settings.ALLOWED_FIREBASE_UID);
  const email = settings.FIRESTORE_SERVICE_ACCOUNT_EMAIL;
  const key = await importPKCS8(settings.FIRESTORE_PRIVATE_KEY.replaceAll("\\n", "\n"), "RS256");
  return new SignJWT({ uid })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(email)
    .setSubject(email)
    .setAudience(
      "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    )
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

function update(name: string, data: object, fields: Record<string, string> = {}): DocumentWrite {
  return {
    update: {
      name,
      fields: Object.fromEntries(
        Object.entries({ data: JSON.stringify(data), ...fields }).map(([field, stringValue]) => [
          field,
          { stringValue },
        ]),
      ),
    },
    currentDocument: { exists: false },
  };
}

function fixtureWrites(root: string, uid: string, today: string, week: string, habit: string) {
  const owner = firestoreOwnerKey(uid);
  const catalog = `${root}/tagCatalogs/${owner}/tags`;
  const habits = `${root}/habitTrackers/${owner}/habits`;
  const planner = `${root}/planners/${owner}`;
  const live = crypto.randomUUID();
  const missing = crypto.randomUUID();
  const template = crypto.randomUUID();
  const task = crypto.randomUUID();
  const milestone = crypto.randomUUID();
  const archived = crypto.randomUUID();
  const absent = crypto.randomUUID();
  const year = today.slice(0, 4);
  return [
    {
      update: {
        name: `${catalog}/${live}`,
        fields: { name: { stringValue: "Benchmark tag" }, color: { stringValue: "#2563EB" } },
      },
      currentDocument: { exists: false },
    },
    update(`${habits}/${habit}`, {
      id: habit,
      name: habitName,
      startDate: week,
      archivedDate: null,
      type: "boolean",
      tagIds: [live, missing],
      tagRevision: 1,
    }),
    update(`${habits}/${archived}`, {
      id: archived,
      name: "Archived benchmark habit",
      startDate: week,
      archivedDate: today,
      type: "boolean",
    }),
    update(`${habits}/${absent}`, {
      id: absent,
      name: "Unrecorded benchmark habit",
      startDate: week,
      archivedDate: null,
      type: "boolean",
    }),
    update(`${habits}/${habit}/entries/${today}`, { value: false }),
    update(`${planner}/weeks/${week}`, { focus, notes: "Benchmark notes", revision: 1 }),
    update(`${planner}/templates/${template}`, {
      id: template,
      revision: 1,
      weekday: 1,
      start: week,
      stop: null,
      titles: [{ date: week, title: "Benchmark recurrence" }],
      tags: [{ date: week, tagIds: [live, missing] }],
    }),
    update(
      `${planner}/tasks/${task}`,
      {
        id: task,
        revision: 1,
        title: "Benchmark one-off",
        date: today,
        done: false,
        templateId: null,
        templateRevision: null,
        skipped: false,
        tagIds: [live, missing],
      },
      { date: today },
    ),
    update(
      `${planner}/tasks/${template}_${week}`,
      {
        revision: 1,
        date: week,
        templateId: template,
        personal: "Benchmark exception",
        completed: null,
        skipped: false,
      },
      { date: week },
    ),
    update(
      `${planner}/milestones/${milestone}`,
      {
        id: milestone,
        revision: 1,
        year,
        title: "Benchmark milestone",
        notes: "",
        targetDate: today,
        done: false,
        tagIds: [live, missing],
      },
      { year },
    ),
  ] satisfies DocumentWrite[];
}

async function createIdentity(settings: Settings) {
  const uid = fixturePrefix + crypto.randomUUID();
  const token = await customToken(settings, uid);
  const { idToken } = sessionSchema
    .pick({ idToken: true })
    .parse(await identity(settings, "signInWithCustomToken", { token, returnSecureToken: true }));
  assert.equal(decodeJwt(idToken).sub, uid);
  return { idToken, localId: uid };
}

async function removeIdentities(settings: Settings, localIds: string[]) {
  for (const uid of localIds) {
    assert(
      uid.startsWith(fixturePrefix) && z.uuid().safeParse(uid.slice(fixturePrefix.length)).success,
    );
    assert.notEqual(uid, settings.ALLOWED_FIREBASE_UID);
  }

  // Verify deletion by UID even when the expiring fixture ID token is already invalid.
  const endpoint = "https://oauth2.googleapis.com/token";
  const key = await importPKCS8(settings.FIRESTORE_PRIVATE_KEY.replaceAll("\\n", "\n"), "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/identitytoolkit" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(settings.FIRESTORE_SERVICE_ACCOUNT_EMAIL)
    .setAudience(endpoint)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
  const grant = await fetch(endpoint, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  assert(grant.ok, `Fixture cleanup OAuth request returned ${grant.status}`);
  const { access_token } = z.object({ access_token: z.string() }).parse(await grant.json());
  const projectAccounts = `https://identitytoolkit.googleapis.com/v1/projects/${settings.FIREBASE_PROJECT_ID}/accounts`;
  const request = async (action: string, body: object) => {
    const response = await fetch(projectAccounts + ":" + action, {
      method: "POST",
      headers: { Authorization: "Bearer " + access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    assert(response.ok, `Fixture account ${action} returned ${response.status}`);
    const data: unknown = await response.json();
    return data;
  };
  const deleted = z
    .object({ errors: z.array(z.unknown()).default([]) })
    .parse(await request("batchDelete", { localIds, force: true }));
  assert.equal(deleted.errors.length, 0, "Fixture account deletion reported errors");
  const lookup = z
    .object({ users: z.array(z.unknown()).default([]) })
    .parse(await request("lookup", { localId: localIds }));
  assert.equal(lookup.users.length, 0, "Temporary auth identities still exist");
}

async function prepare(settings: Settings, directory: string, environment: BenchmarkEnvironment) {
  assert.equal(settings.FIREBASE_PROJECT_ID, settings.VITE_FIREBASE_PROJECT_ID);
  const db = await connectFirestore(settings);
  const owner = await createIdentity(settings);
  let visitor: typeof owner | undefined;
  let created = false;
  let names: string[] = [];
  try {
    visitor = await createIdentity(settings);
    const today = ownerCalendar(settings.OWNER_TIME_ZONE).date(new Date());
    const week = weekMonday(today);
    const habit = crypto.randomUUID();
    const writes = fixtureWrites(db.documents, owner.localId, today, week, habit);
    names = writes.map((write) => write.update.name);
    const key = crypto.randomUUID();
    const fixture = { today, week, habit, documents: names, owner, visitor, key };
    const secrets = {
      FIREBASE_PROJECT_ID: settings.FIREBASE_PROJECT_ID,
      ALLOWED_FIREBASE_UID: owner.localId,
      FIRESTORE_SERVICE_ACCOUNT_EMAIL: settings.FIRESTORE_SERVICE_ACCOUNT_EMAIL,
      FIRESTORE_PRIVATE_KEY: settings.FIRESTORE_PRIVATE_KEY,
      OWNER_TIME_ZONE: settings.OWNER_TIME_ZONE,
      LATENCY_BENCHMARK_KEY: key,
    };
    await writeFile(join(directory, environment + ".json"), JSON.stringify(fixture), {
      flag: "wx",
    });
    if (environment === "cloudflare") {
      await writeFile(join(directory, "cloudflare-secrets.json"), JSON.stringify(secrets), {
        flag: "wx",
      });
    } else {
      const dotenv = Object.entries(secrets).map(
        ([field, value]) => `${field}="${value.replaceAll("\n", "\\n")}"`,
      );
      await writeFile(join(directory, ".env.local-benchmark"), dotenv.join("\n"), { flag: "wx" });
    }
    await db.request(":commit", { writes });
    created = true;
    assert.equal((await readFirestoreDocuments(db, names)).size, names.length);
    console.log(`Verified ${names.length} fixture documents for ${environment}`);
  } catch (error) {
    if (created) await db.request(":commit", { writes: names.map((name) => ({ delete: name })) });
    await removeIdentities(settings, visitor ? [owner.localId, visitor.localId] : [owner.localId]);
    throw error;
  }
}

async function cleanup(settings: Settings, directory: string, environment: BenchmarkEnvironment) {
  const fixture = await loadFixture(directory, environment);
  const db = await connectFirestore(settings);
  const owner = firestoreOwnerKey(fixture.owner.localId);
  assert(fixture.owner.localId.startsWith(fixturePrefix));
  assert.notEqual(fixture.owner.localId, settings.ALLOWED_FIREBASE_UID);
  const catalog = `/tagCatalogs/${owner}`;
  // The first browser visit can initialize the catalog and its starter reservations.
  const [tags, reservations] = await Promise.all([
    listFirestoreCollection(db, catalog + "/tags"),
    listFirestoreCollection(db, catalog + "/names"),
  ]);
  const roots = ["habitTrackers", "planners", "tagCatalogs"].map(
    (collection) => `${db.documents}/${collection}/${owner}`,
  );
  const documents = [
    ...new Set([
      ...fixture.documents,
      db.documents + catalog,
      ...[...tags, ...reservations].map(({ name }) => name),
    ]),
  ];
  for (const name of documents) {
    const allowed = roots.some((root) => name === root || name.startsWith(root + "/"));
    assert(allowed, "Unexpected document outside the disposable namespace");
  }
  await db.request(":commit", { writes: documents.map((name) => ({ delete: name })) });
  assert.equal((await readFirestoreDocuments(db, documents)).size, 0);
  await removeIdentities(settings, [fixture.owner.localId, fixture.visitor.localId]);
  console.log(
    `Verified ${documents.length} document paths empty and removed two identities for ${environment}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, envFile, directory, target] = process.argv;
  if (!envFile || !directory || (command !== "prepare" && command !== "cleanup")) {
    throw new Error(
      "Usage: tsx bench/fixtures.ts prepare|cleanup ENV_FILE DIRECTORY local|cloudflare",
    );
  }
  const settings = await loadSettings(envFile);
  const environment = environmentSchema.parse(target);
  await (command === "prepare" ? prepare : cleanup)(settings, directory, environment);
}
