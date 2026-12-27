import assert from "node:assert/strict";
import { appendFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "@hono/zod-openapi";
import { habitListSchema, savedHabitEntrySchema } from "@repo/schemas/habit";
import { milestoneYearSchema } from "@repo/schemas/milestone";
import { planSchema } from "@repo/schemas/planner";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";
import { customToken, focus, habitName, loadFixture, loadSettings } from "./fixtures";
import type { BenchmarkEnvironment, Fixture } from "./fixtures";

type Variant = "before" | "after";
type Target = { variant: Variant; origin: string };
type Timing = { ms: number; count?: number };
type Sample = {
  environment: BenchmarkEnvironment;
  variant: Variant;
  operation: string;
  group: "warm" | "first" | "cmp" | "check" | "cache-hit";
  block: number;
  http: number;
  ms: number;
  error?: string;
  requests?: number;
  upstream?: Record<string, Timing>;
  colo?: string;
  placement?: string;
};

const [, , mode, environmentName, beforeUrl, afterUrl, fixtureDir, envFile, countArg = ""] =
  process.argv;
const environment = z.enum(["local", "cloudflare"]).parse(environmentName);
assert(mode === "api" || mode === "browser" || mode === "placement");
assert(beforeUrl && afterUrl && fixtureDir && envFile);
const directory = fixtureDir;
const origin = (value: string) => new URL(value).origin;
const targets: [Target, Target] = [
  { variant: "before", origin: origin(beforeUrl) },
  { variant: "after", origin: origin(afterUrl) },
];
const [before, after] = targets;
const sharedOrigin = before.origin === after.origin;
const blocks = [
  [before, after],
  [after, before],
];
const count = countArg ? Number(countArg) : mode === "browser" ? 30 : 100;
assert(Number.isSafeInteger(count) && count > 0 && count % 2 === 0);
const fixture = await loadFixture(directory, environment);
const todayPath = "/api/habits";
const weekPath = "/api/planner/week?date=" + fixture.week;
const yearPath = "/api/planner/milestones?year=" + fixture.today.slice(0, 4);
const savePath = `/api/habits/${fixture.habit}/entries/${fixture.today}`;
const output = join(directory, `${environment}-${mode}.jsonl`);
const sample = (target: Target) => ({ environment, variant: target.variant });

async function record(value: Sample) {
  await appendFile(output, JSON.stringify(value) + "\n");
}

function serverTimings(header: string | null) {
  const values: Record<string, Timing> = {};
  const safeLine =
    /^(worker|oauth|firestore|firestore-window|jwks);dur=([\d.]+)(?:;desc="(\d+)")?$/;
  for (const metric of header?.split(", ") ?? []) {
    const parsed = safeLine.exec(metric);
    if (parsed?.[1]) {
      const timing: Timing = { ms: Number(parsed[2]) };
      if (parsed[3]) timing.count = Number(parsed[3]);
      values[parsed[1]] = timing;
    }
  }
  return values;
}

async function measureApi(
  target: Target,
  operation: string,
  path: string,
  group: Sample["group"],
  block: number,
  token: string | undefined = fixture.owner.idToken,
  value?: boolean,
) {
  const headers: Record<string, string> = {
    "X-Latency-Key": fixture.key,
    "X-Latency-Variant": target.variant,
  };
  if (token) headers.Authorization = "Bearer " + token;
  if (value !== undefined) headers["Content-Type"] = "application/json";
  const start = performance.now();
  try {
    const response = await fetch(new URL(path, target.origin), {
      headers,
      ...(value === undefined ? {} : { method: "PUT", body: JSON.stringify({ value }) }),
      signal: AbortSignal.timeout(25_000),
    });
    const text = await response.text();
    const ms = performance.now() - start;
    const upstream = serverTimings(response.headers.get("Server-Timing"));
    const colo = response.headers.get("CF-Ray")?.split("-").at(-1);
    const placement = response.headers.get("cf-placement");
    await record({
      ...sample(target),
      operation,
      group,
      block,
      http: response.status,
      ms,
      upstream,
      ...(colo && /^[A-Z]{3}$/.test(colo) ? { colo } : {}),
      ...(placement && /^[a-zA-Z0-9 -]+$/.test(placement) ? { placement } : {}),
    });
    return { response, text, upstream };
  } catch (error) {
    await record({
      ...sample(target),
      operation,
      group,
      block,
      http: 0,
      ms: performance.now() - start,
      error: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

async function runPlacement() {
  for (const target of targets) {
    await Promise.all([1, 2].map(() => measureApi(target, "week", weekPath, "first", 0)));
  }
  for (const [index, order] of blocks.entries()) {
    for (const target of order) {
      for (let request = 0; request < count / 2; request++) {
        const week = await measureApi(target, "week", weekPath, "warm", index + 1);
        if (week?.response.ok)
          assert.equal(planSchema.parse(JSON.parse(week.text)).text.focus, focus);
      }
      console.log(`Placement block ${index + 1} ${target.variant} ${count / 2} Week requests`);
    }
  }
}

async function runApi() {
  for (const target of targets) {
    const session = await measureApi(target, "session", "/api/auth/session", "first", 0);
    assert.equal(session?.response.status, 200, "Fixture owner was not authorized");
    assert.equal(
      z.object({ uid: z.string() }).parse(JSON.parse(session?.text ?? "")).uid,
      fixture.owner.localId,
    );
    const week = await measureApi(target, "week", weekPath, "first", 0);
    assert.equal(week?.response.status, 200, "First fixture week failed");
    const plan = planSchema.parse(JSON.parse(week?.text ?? ""));
    assert.equal(plan.text.focus, focus);
    assert.equal(plan.tasks.length, 2);
    assert.equal(plan.templates.length, 1);
    assert.equal(plan.tasks.filter((task) => task.tagIds.length === 1).length, 2);
    const exchanges = week?.upstream.oauth?.count;
    assert(exchanges === 1 || (target.variant === "after" && exchanges === 0));
    for (const [label, token, status] of [
      ["missing", "", 401],
      ["invalid", "invalid", 401],
      ["visitor", fixture.visitor.idToken, 403],
    ] as const) {
      const check = await measureApi(target, label, weekPath, "check", 0, token);
      assert.equal(check?.response.status, status);
      assert.equal(check?.upstream.oauth?.count, 0);
      assert.equal(check?.upstream.firestore?.count, 0);
    }
  }

  for (const [index, order] of blocks.entries()) {
    for (const target of order) {
      for (let request = 0; request < count / 2; request++) {
        const week = await measureApi(target, "week", weekPath, "warm", index + 1);
        if (week?.response.ok)
          assert.equal(planSchema.parse(JSON.parse(week.text)).text.focus, focus);
        const habits = await measureApi(target, "habits", todayPath, "warm", index + 1);
        if (habits?.response.ok) {
          const list = habitListSchema.parse(JSON.parse(habits.text));
          assert.equal(list.habits.length, 3);
          const habit = list.habits.find((item) => item.id === fixture.habit);
          assert.equal(habit?.tagIds.length, 1);
          assert.equal(list.todayEntries.length, 1);
        }
        const year = await measureApi(target, "year", yearPath, "warm", index + 1);
        if (year?.response.ok) {
          const milestones = milestoneYearSchema.parse(JSON.parse(year.text)).milestones;
          assert.equal(milestones.length, 1);
          assert.equal(milestones[0]?.tagIds.length, 1);
        }
        const value = request % 2 === 0;
        const write = await measureApi(
          target,
          "save",
          savePath,
          "warm",
          index + 1,
          fixture.owner.idToken,
          value,
        );
        if (write?.response.ok)
          assert.equal(savedHabitEntrySchema.parse(JSON.parse(write.text)).value, value);
        if (request % 10 === 9) {
          console.log(
            `${environment} API block ${index + 1} ${target.variant} ${request + 1}/${count / 2}`,
          );
        }
      }
      await measureApi(target, "session", "/api/auth/session", "cmp", index + 1);
      await measureApi(target, "health", "/api/health", "cmp", index + 1, "");
    }
  }
}

async function browserSession(browser: Browser, target: Target, source: string) {
  const settings = await loadSettings(envFile ?? "");
  const setup = await browser.newContext();
  try {
    await setup.route("**/__latency_sign_in", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>Benchmark sign-in</title>" }),
    );
    await setup.route("**/__latency_auth.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: source }),
    );
    const page = await setup.newPage();
    await page.goto(target.origin + "/__latency_sign_in");
    await page.evaluate(
      async ({ config, token }) => {
        const url = new URL("/__latency_auth.js", location.origin).href;
        const module: { signIn?: unknown } = await import(url);
        if (typeof module.signIn !== "function") throw new Error("Missing fixture sign-in");
        await module.signIn(config, token);
      },
      {
        config: {
          apiKey: settings.VITE_FIREBASE_API_KEY,
          appId: settings.VITE_FIREBASE_APP_ID,
          authDomain: settings.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: settings.FIREBASE_PROJECT_ID,
        },
        token: await customToken(settings, fixture.owner.localId),
      },
    );
    return browser.newContext({ storageState: await setup.storageState({ indexedDB: true }) });
  } finally {
    await setup.close();
  }
}

async function measureBrowser(
  page: Page,
  target: Target,
  operation: string,
  group: Sample["group"],
  block: number,
  journey: () => Promise<void>,
) {
  let requests = 0;
  const onRequest = (request: { url(): string }) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) requests++;
  };
  page.on("request", onRequest);
  const start = performance.now();
  try {
    await journey();
    await record({
      ...sample(target),
      operation,
      group,
      block,
      http: 200,
      ms: performance.now() - start,
      requests,
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    await record({
      ...sample(target),
      operation,
      group,
      block,
      http: 0,
      ms: performance.now() - start,
      requests,
      error: name,
    });
    console.log(`${environment} browser ${target.variant} ${operation} ${name}`);
  } finally {
    page.off("request", onRequest);
  }
}

async function saveAndConfirm(page: Page, target: Target, block: number, data: Fixture) {
  const row = page.getByRole("region", { name: habitName, exact: true });
  const nextValue = (await row.getByRole("status").textContent()) !== "Complete";
  await row.getByLabel("Status for " + habitName).click();
  await page.getByRole("option", { name: nextValue ? "Done" : "Incomplete", exact: true }).click();
  await measureBrowser(page, target, "browser save", "warm", block, async () => {
    const refreshed = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "GET" &&
        new URL(response.url()).pathname === todayPath,
    );
    await row.getByRole("button", { name: "Save", exact: true }).click();
    const response = await refreshed;
    const entry = habitListSchema
      .parse(await response.json())
      .todayEntries.find((item) => item.habitId === data.habit);
    assert.equal(entry?.value, nextValue);
    await row
      .getByRole("status")
      .filter({ hasText: nextValue ? /^Complete$/ : /^Incomplete$/ })
      .waitFor();
  });
}

async function runBrowser() {
  const compiled = await build({
    stdin: {
      resolveDir: join(import.meta.dirname, "../../web"),
      contents: `import { initializeApp } from "firebase/app";
        import { getAuth, signInWithCustomToken } from "firebase/auth";
        export async function signIn(config, token) {
          await signInWithCustomToken(getAuth(initializeApp(config)), token);
        }`,
    },
    bundle: true,
    format: "esm",
    write: false,
  });
  const source = compiled.outputFiles[0]?.text;
  assert(source);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    console.log(`Chrome ${browser.version()}`);
    const [baseline, candidate] = await Promise.all(
      targets.map((target) => browserSession(browser, target, source)),
    );
    assert(baseline && candidate);
    if (sharedOrigin) {
      await baseline.addCookies([
        {
          name: "addat_latency_variant",
          value: "before",
          url: before.origin + "/api/",
          httpOnly: true,
          sameSite: "Strict",
        },
      ]);
    }
    const visited = new Set<Variant>();
    for (const [index, order] of blocks.entries()) {
      for (const target of order) {
        const page = await (target.variant === "before" ? baseline : candidate).newPage();
        page.setDefaultTimeout(20_000);
        const navigateWeek = async () => {
          await page.goto(target.origin + "/planner", { waitUntil: "commit" });
          await page.getByText(focus, { exact: true }).waitFor();
        };
        const navigateHabits = async () => {
          await page.goto(target.origin + "/habits", { waitUntil: "commit" });
          await page.getByRole("region", { name: habitName, exact: true }).waitFor();
        };
        if (!visited.has(target.variant)) {
          await measureBrowser(page, target, "browser week", "first", 0, navigateWeek);
          await measureBrowser(page, target, "browser habits", "first", 0, navigateHabits);
          visited.add(target.variant);
        }
        for (let run = 0; run < count / 2; run++) {
          const block = index + 1;
          await measureBrowser(page, target, "browser week", "warm", block, navigateWeek);
          await measureBrowser(page, target, "browser habits", "warm", block, navigateHabits);
          await saveAndConfirm(page, target, block, fixture);
          await measureBrowser(page, target, "browser week in-session", "warm", block, async () => {
            await page.getByRole("link", { name: "Planner", exact: true }).first().click();
            await page.getByText(focus, { exact: true }).waitFor();
          });
          await measureBrowser(
            page,
            target,
            "browser habits revisit",
            "cache-hit",
            block,
            async () => {
              await page.getByRole("link", { name: "Habits", exact: true }).first().click();
              await page.getByRole("region", { name: habitName, exact: true }).waitFor();
            },
          );
          if (run % 5 === 4)
            console.log(
              `${environment} browser block ${block} ${target.variant} ${run + 1}/${count / 2}`,
            );
        }
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

// A second run uses a fresh output directory, keeping the original measurements intact.
await readFile(output).then(
  () => {
    throw new Error("Benchmark output already exists");
  },
  (error: { code?: string }) => {
    if (error.code !== "ENOENT") throw error;
  },
);
await (mode === "api" ? runApi() : mode === "browser" ? runBrowser() : runPlacement());
