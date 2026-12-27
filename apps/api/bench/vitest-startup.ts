/**
 * Measures Vitest startup configurations for the test-execution benchmark.
 *
 *   run     --pkg web|api|root --label NAME --samples FILE [--config FILE]
 *           [--identities DIR] [--memory] [--warmup] [--cwd ROOT] [-- VITEST_ARGS...]
 *   pairs   --pkg web|api --before NAME --after NAME --samples FILE --pairs N
 *           [--config FILE | --config-before FILE --config-after FILE]
 *           [--args-before "ARGS"] [--args-after "ARGS"] [--warmup N]
 *           [--identities DIR]
 *   compare   --samples FILE --before NAME --after NAME
 *   diff      --before FILE --after FILE
 *   inventory --samples FILE --out FILE [--web-args "ARGS"] [--note TEXT]
 *   table   --samples FILE --labels NAME[,NAME...]
 *   verify    --samples FILE --baseline FILE [--web-args "ARGS"]
 *
 * Every timed run starts a fresh `vitest run` process and records its external
 * wall time, the test identities reported by the JSON reporter, and the
 * runner's own worker and environment counts. `pairs` alternates the two arms
 * so machine drift affects both equally. `--root` times `turbo run test` with
 * the cache forced off instead and records the package result summaries.
 *
 * `inventory` runs the Web, API, route and OpenAPI suites once and stores
 * their test identities, runtime and revision. `verify` repeats the runs and
 * fails when an identity or outcome differs from the stored file.
 */
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { arch, cpus, freemem, platform, release, tmpdir, totalmem } from "node:os";
import { dirname, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { z } from "@hono/zod-openapi";

type Package = "web" | "api";
type Spec = {
  label: string;
  pkg: Package | "root";
  config: string | null;
  extra: string[];
  root: boolean;
  warmup: boolean;
};
type Outcome = {
  elapsedMs: number;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  peakWorkingSetMb: number | null;
};

const projectDiagnosticSchema = z.object({
  name: z.string(),
  environment: z.string().nullable(),
  pool: z.string().nullable(),
  isolate: z.boolean().nullable(),
  files: z.number(),
  failed: z.number(),
  environmentCreations: z.number(),
  environmentMs: z.number(),
  workerPreparations: z.number(),
  prepareMs: z.number(),
  setupMs: z.number(),
  importMs: z.number(),
  testMs: z.number(),
  heapMb: z.array(z.number()),
});
const diagnosticsSchema = z.object({
  workersSpawned: z.number().nullable(),
  startupMs: z.number().nullable(),
  maxWorkers: z.number().nullable(),
  fileParallelism: z.boolean().nullable(),
  projects: z.array(projectDiagnosticSchema),
});
const jsonReportSchema = z.object({
  numTotalTests: z.number(),
  numPassedTests: z.number(),
  numFailedTests: z.number(),
  numPendingTests: z.number(),
  testResults: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      message: z.string().optional(),
      assertionResults: z.array(
        z.object({
          fullName: z.string(),
          status: z.string(),
          failureMessages: z.array(z.string()).optional(),
        }),
      ),
    }),
  ),
});
const identityFileSchema = z.array(z.string());
type Diagnostics = z.infer<typeof diagnosticsSchema>;
type Counts = {
  files: number;
  tests: number;
  passed: number;
  failed: number;
  pending: number;
  identityHash: string;
};
type Failure = { name: string; message: string };
type Sample = {
  label: string;
  pkg: Package | "root";
  config: string | null;
  args: string[];
  startedAt: string;
  warmup: boolean;
  timedOut: boolean;
  elapsedMs: number;
  exitCode: number | null;
  node: string;
  platform: string;
  freeMemMb: number;
  counts?: Counts;
  /** Failed cases and file-level errors, with the first message of each. */
  failures?: Failure[];
  diagnostics?: Diagnostics;
  peakWorkingSetMb?: number | null;
  rootResults?: string[];
};

const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../..");
const reporter = resolve(root, "apps/api/bench/vitest-diagnostics-reporter.ts");
const [, , mode, ...argv] = process.argv;
const flags = parseFlags(argv);
assert(mode, "mode is required");
const samplesFile = requiredText("samples");

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function text(name: string): string | undefined {
  const value = flags.values.get(name);
  return typeof value === "string" ? value : undefined;
}

function requiredText(name: string): string {
  const value = text(name);
  assert(value, `--${name} is required`);
  return value;
}

function number(name: string, fallback: number): number {
  const value = text(name);
  return value === undefined ? fallback : Number(value);
}

function parseFlags(args: string[]): { values: Map<string, string | true>; rest: string[] } {
  const values = new Map<string, string | true>();
  const rest: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    assert(arg !== undefined, "argument is defined");
    if (arg === "--") {
      rest.push(...args.slice(index + 1));
      break;
    }
    if (!arg.startsWith("--")) {
      rest.push(arg);
      continue;
    }
    const equals = arg.indexOf("=");
    if (equals !== -1) {
      values.set(arg.slice(2, equals), arg.slice(equals + 1));
      continue;
    }
    const next = args[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      values.set(arg.slice(2), next);
      index++;
    } else values.set(arg.slice(2), true);
  }
  return { values, rest };
}

function splitArgs(value: string | undefined): string[] {
  return value?.match(/"[^"]*"|\S+/g)?.map((part) => part.replaceAll('"', "")) ?? [];
}

function packageArg(): Package {
  const pkg = text("pkg");
  assert(pkg === "web" || pkg === "api", "--pkg must be web or api");
  return pkg;
}

function record(sample: Sample): void {
  mkdirSync(dirname(resolve(samplesFile)), { recursive: true });
  appendFileSync(resolve(samplesFile), JSON.stringify(sample) + "\n");
}

/**
 * Seven planner cases embed a random UUID and tomorrow's date in their
 * titles, so identities are compared with those tokens replaced.
 */
function normalize(line: string): string {
  return line
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "<date>");
}

function identities(report: z.infer<typeof jsonReportSchema>, appDir: string): string[] {
  const lines: string[] = [];
  for (const file of report.testResults) {
    const name = relative(appDir, file.name).replaceAll("\\", "/");
    for (const assertion of file.assertionResults)
      lines.push(normalize(`${name} :: ${assertion.fullName} = ${assertion.status}`));
  }
  return lines.toSorted();
}

/** Keeps the first message of each failed case and of file-level errors. */
function failures(report: z.infer<typeof jsonReportSchema>, appDir: string): Failure[] {
  const found: Failure[] = [];
  for (const file of report.testResults) {
    const name = relative(appDir, file.name).replaceAll("\\", "/");
    if (file.status === "failed" && file.message?.trim())
      found.push({ name, message: file.message.trim().slice(0, 1500) });
    for (const assertion of file.assertionResults) {
      const message = assertion.failureMessages?.[0];
      if (message)
        found.push({ name: `${name} :: ${assertion.fullName}`, message: message.slice(0, 1500) });
    }
  }
  return found;
}

async function execute(command: string, args: string[], cwd: string, memory: boolean) {
  const started = performance.now();
  const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  const peak = memory ? trackWorkingSet(child) : Promise.resolve<number | null>(null);
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });
  let timedOut = false;
  const timer = setTimeout(
    () => {
      timedOut = true;
      child.kill();
    },
    15 * 60 * 1000,
  );
  const exitCode = await new Promise<number | null>((done) => {
    child.on("error", (error) => {
      stderr += error.message;
      done(null);
    });
    child.on("close", (code) => done(code));
  });
  clearTimeout(timer);
  const outcome: Outcome = {
    elapsedMs: performance.now() - started,
    exitCode,
    stdout,
    stderr,
    timedOut,
    peakWorkingSetMb: await peak,
  };
  return outcome;
}

/**
 * Samples the working set of the child's process tree on Windows through
 * PowerShell. The sampler is a separate process, so it is only used for
 * diagnostic runs and never for paired timings.
 */
function trackWorkingSet(child: ChildProcess): Promise<number | null> {
  if (process.platform !== "win32" || child.pid === undefined) return Promise.resolve(null);
  const script = `
$root = ${child.pid}
while ($true) {
  $all = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
  if ($all) {
    $ids = New-Object 'System.Collections.Generic.HashSet[int]'
    [void]$ids.Add($root)
    do {
      $added = $false
      foreach ($p in $all) {
        if ($ids.Contains([int]$p.ParentProcessId) -and $ids.Add([int]$p.ProcessId)) { $added = $true }
      }
    } while ($added)
    $sum = 0
    foreach ($p in $all) { if ($ids.Contains([int]$p.ProcessId)) { $sum += [int64]$p.WorkingSetSize } }
    Write-Output $sum
  }
  Start-Sleep -Milliseconds 250
}`;
  const sampler = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  let peak = 0;
  createInterface({ input: sampler.stdout }).on("line", (line) => {
    peak = Math.max(peak, Number(line) / 1024 / 1024);
  });
  return new Promise((done) => {
    child.on("close", () => {
      setTimeout(() => {
        sampler.kill();
        done(Math.round(peak));
      }, 400);
    });
  });
}

async function measure(spec: Spec, memory: boolean): Promise<Sample> {
  const startedAt = new Date().toISOString();
  const freeMemMb = Math.round(freemem() / 1024 / 1024);
  if (spec.root) {
    for (const arg of spec.extra) {
      assert(/^--maxWorkers=[1-9]\d*$/.test(arg), "root timing accepts only --maxWorkers=N");
    }
    const args = [
      "turbo",
      "run",
      "test",
      "--force",
      ...(spec.extra.length ? ["--", ...spec.extra] : []),
    ];
    const cwd = resolve(text("cwd") ?? root);
    const outcome =
      process.platform === "win32"
        ? await execute("cmd.exe", ["/d", "/s", "/c", "pnpm " + args.join(" ")], cwd, memory)
        : await execute("pnpm", args, cwd, memory);
    const sample = finish(spec, { startedAt, freeMemMb, args, outcome, memory });
    sample.rootResults = stripVTControlCharacters(outcome.stdout)
      .split(/\r?\n/)
      .filter((line) => /^@repo\/[^:]+:test:\s*(Tests|Test Files)\s/.test(line));
    return sample;
  }
  const appDir = resolve(root, "apps", spec.pkg);
  // vitest.mjs is the package bin but is not part of the exports map
  const entry = resolve(
    dirname(createRequire(resolve(appDir, "package.json")).resolve("vitest/package.json")),
    "vitest.mjs",
  );
  const scratch = mkdtempSync(resolve(tmpdir(), "addat-vitest-"));
  const reportPath = resolve(scratch, "report.json");
  const args = [
    "run",
    ...(spec.config ? ["--config", spec.config] : []),
    ...spec.extra,
    "--reporter=default",
    `--reporter=${relative(appDir, reporter).replaceAll("\\", "/")}`,
    "--reporter=json",
    `--outputFile.json=${reportPath}`,
    "--no-color",
  ];
  const outcome = await execute(process.execPath, [entry, ...args], appDir, memory);
  const sample = finish(spec, { startedAt, freeMemMb, args, outcome, memory });
  if (existsSync(reportPath)) {
    const report = jsonReportSchema.parse(JSON.parse(readFileSync(reportPath, "utf8")));
    const lines = identities(report, appDir);
    const failed = failures(report, appDir);
    if (failed.length) sample.failures = failed;
    sample.counts = {
      files: report.testResults.length,
      tests: report.numTotalTests,
      passed: report.numPassedTests,
      failed: report.numFailedTests,
      pending: report.numPendingTests,
      identityHash: createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16),
    };
    const dir = text("identities");
    if (dir) {
      mkdirSync(resolve(dir), { recursive: true });
      writeFileSync(resolve(dir, `${spec.label}.json`), JSON.stringify(lines, null, 1) + "\n");
    }
  }
  rmSync(scratch, { recursive: true, force: true });
  return sample;
}

function finish(
  spec: Spec,
  context: {
    startedAt: string;
    freeMemMb: number;
    args: string[];
    outcome: Outcome;
    memory: boolean;
  },
): Sample {
  const { startedAt, freeMemMb, args, outcome, memory } = context;
  const sample: Sample = {
    label: spec.label,
    pkg: spec.pkg,
    config: spec.config,
    args,
    startedAt,
    warmup: spec.warmup,
    timedOut: outcome.timedOut,
    elapsedMs: Math.round(outcome.elapsedMs),
    exitCode: outcome.exitCode,
    node: process.version,
    platform: process.platform,
    freeMemMb,
  };
  if (memory) sample.peakWorkingSetMb = outcome.peakWorkingSetMb;
  if (outcome.exitCode !== 0) {
    const message = stripVTControlCharacters(outcome.stderr).trim().slice(-1500);
    if (message) sample.failures = [{ name: spec.label, message }];
  }
  const line = outcome.stdout.match(/^ADDAT_VITEST_DIAGNOSTICS (.+)$/m)?.[1];
  if (line) sample.diagnostics = diagnosticsSchema.parse(JSON.parse(line));
  return sample;
}

function loadSamples(): Sample[] {
  return readFileSync(resolve(samplesFile), "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const upper = sorted[Math.floor(sorted.length / 2)];
  if (upper === undefined) return Number.NaN;
  return sorted.length % 2 ? upper : (sorted[sorted.length / 2 - 1] ?? upper) / 2 + upper / 2;
}

const seconds = (ms: number) => (ms / 1000).toFixed(2);

function describe(label: string | undefined): Sample[] {
  assert(label, "--before and --after are required");
  const runs = loadSamples().filter((s) => s.label === label && !s.warmup);
  const times = runs.map((s) => s.elapsedMs);
  const passed = runs.filter((s) => s.exitCode === 0).length;
  console.log(
    `${label}: ${runs.length} runs, ${passed} passed, median ${seconds(median(times))} s, range ${seconds(Math.min(...times))}-${seconds(Math.max(...times))} s`,
  );
  console.log(`  samples: ${times.map(seconds).join(", ")}`);
  const hashes = new Set(runs.map((s) => s.counts?.identityHash));
  console.log(`  identity hashes: ${[...hashes].join(", ")}`);
  const last = runs.at(-1);
  if (last?.counts)
    console.log(
      `  tests: ${last.counts.tests} total, ${last.counts.passed} passed, ${last.counts.failed} failed in ${last.counts.files} files`,
    );
  for (const run of runs) {
    const d = run.diagnostics;
    if (!d) continue;
    const projects = d.projects
      .map(
        (p) =>
          `${p.name || "default"}[pool=${p.pool} isolate=${p.isolate} files=${p.files} env=${p.environmentCreations}/${p.environmentMs.toFixed(0)}ms prep=${p.workerPreparations}/${p.prepareMs.toFixed(0)}ms setup=${p.setupMs.toFixed(0)}ms import=${p.importMs.toFixed(0)}ms tests=${p.testMs.toFixed(0)}ms${p.heapMb.length ? ` heap=${p.heapMb.join("/")}` : ""}]`,
      )
      .join(" ");
    console.log(
      `  ${run.startedAt} ${seconds(run.elapsedMs)} s workers=${d.workersSpawned} startup=${(d.startupMs ?? 0).toFixed(0)}ms maxWorkers=${d.maxWorkers} peak=${run.peakWorkingSetMb ?? "-"}MB free=${run.freeMemMb}MB ${projects}`,
    );
  }
  return runs;
}

function compare(): void {
  const before = describe(text("before"));
  const after = describe(text("after"));
  const pairs = Math.min(before.length, after.length);
  const deltas = before.slice(0, pairs).map((s, i) => (after[i]?.elapsedMs ?? 0) - s.elapsedMs);
  const wins = deltas.filter(
    (delta, index) => delta < 0 && before[index]?.exitCode === 0 && after[index]?.exitCode === 0,
  ).length;
  console.log(
    `paired: ${pairs} attempts, ${wins} faster with both arms passing, deltas ${deltas.map((d) => (d / 1000).toFixed(2)).join(", ")} s`,
  );
}

function diff(): void {
  const aPath = text("before");
  const bPath = text("after");
  assert(aPath && bPath, "--before and --after are required");
  const a = new Set(identityFileSchema.parse(JSON.parse(readFileSync(aPath, "utf8"))));
  const b = new Set(identityFileSchema.parse(JSON.parse(readFileSync(bPath, "utf8"))));
  const onlyBefore = [...a].filter((line) => !b.has(line));
  const onlyAfter = [...b].filter((line) => !a.has(line));
  console.log(
    `${a.size} before, ${b.size} after, ${onlyBefore.length} removed, ${onlyAfter.length} added`,
  );
  for (const line of onlyBefore) console.log(`- ${line}`);
  for (const line of onlyAfter) console.log(`+ ${line}`);
}

/** Prints a Markdown table so the report can be regenerated from the samples. */
function table(): void {
  const labels = (text("labels") ?? "").split(",").map((label) => label.trim());
  assert(labels.every(Boolean), "--labels is a comma-separated list of sample labels");
  console.log(
    "| Label | Runs | Passed | Median (s) | Range (s) | Workers spawned | Worker cap | jsdom creations | jsdom setup (s, summed) |",
  );
  console.log("| --- | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: |");
  for (const label of labels) {
    const runs = loadSamples().filter((s) => s.label === label && !s.warmup);
    if (!runs.length) {
      console.log(`| ${label} | 0 | 0 | - | - | - | - | - | - |`);
      continue;
    }
    const times = runs.map((s) => s.elapsedMs);
    const passed = runs.filter((s) => s.exitCode === 0).length;
    const diagnostics = runs.flatMap((sample) => sample.diagnostics ?? []);
    const spawned = [...new Set(diagnostics.map((run) => run.workersSpawned))];
    const caps = [...new Set(diagnostics.map((run) => run.maxWorkers))];
    const dom = diagnostics.map((run) =>
      run.projects.filter((project) => project.environment === "jsdom"),
    );
    const creations = [
      ...new Set(
        dom.map((projects) => projects.reduce((total, p) => total + p.environmentCreations, 0)),
      ),
    ];
    const setup = dom.map((projects) => projects.reduce((total, p) => total + p.environmentMs, 0));
    console.log(
      `| ${label} | ${runs.length} | ${passed} | ${seconds(median(times))} | ${seconds(Math.min(...times))}–${seconds(Math.max(...times))} | ${spawned.join("/") || "-"} | ${caps.join("/") || "-"} | ${creations.join("/") || "-"} | ${setup.length ? seconds(median(setup)) : "-"} |`,
    );
  }
}

const suiteSchema = z.object({
  command: z.string(),
  files: z.number(),
  tests: z.number(),
  passed: z.number(),
  failed: z.number(),
  pending: z.number(),
  identityHash: z.string(),
  identities: z.array(z.string()),
});
const baselineSchema = z.object({
  revision: z.string(),
  capturedAt: z.string(),
  note: z.string().optional(),
  runtime: z.record(z.string(), z.string()),
  suites: z.record(z.string(), suiteSchema),
});

const suites = {
  web: {
    pkg: "web" as const,
    config: null,
    extra: [],
    command: "vitest run (apps/web/vitest.config.ts)",
  },
  api: { pkg: "api" as const, config: null, extra: [], command: "vitest run (apps/api defaults)" },
  routes: {
    pkg: "web" as const,
    config: "vitest.routes.config.ts",
    extra: [],
    command: "pnpm --filter @repo/web check:routes",
  },
  openapi: {
    pkg: "api" as const,
    config: null,
    extra: ["tests/documentation.test.ts"],
    command: "pnpm --filter @repo/api validate:openapi",
  },
};

async function runSuites(identityDir: string) {
  const results: Record<string, z.infer<typeof suiteSchema>> = {};
  // the Web suite is the only one that needs a worker cap on small machines
  const webArgs = splitArgs(text("web-args"));
  for (const [name, suite] of Object.entries(suites)) {
    const extra = name === "web" ? [...suite.extra, ...webArgs] : suite.extra;
    const sample = await measure(
      {
        label: `${name}-inventory`,
        pkg: suite.pkg,
        config: suite.config,
        extra,
        root: false,
        warmup: false,
      },
      false,
    );
    record(sample);
    assert(sample.exitCode === 0 && sample.counts, `${name} failed. Review ${samplesFile}`);
    const file = resolve(identityDir, `${name}-inventory.json`);
    const lines = identityFileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    rmSync(file, { force: true });
    const command = extra.length ? `${suite.command} -- ${extra.join(" ")}` : suite.command;
    results[name] = { command, ...sample.counts, identities: lines };
    console.log(
      `${name}: ${sample.counts.tests} tests, ${sample.counts.passed} passed, exit ${sample.exitCode}, ${seconds(sample.elapsedMs)} s`,
    );
  }
  return results;
}

async function captureSuites() {
  const identityDir = mkdtempSync(resolve(tmpdir(), "addat-vitest-identities-"));
  flags.values.set("identities", identityDir);
  try {
    return await runSuites(identityDir);
  } finally {
    rmSync(identityDir, { recursive: true, force: true });
  }
}

function version(app: string, name: string): string {
  const pkg = createRequire(resolve(root, "apps", app, "package.json")).resolve(
    `${name}/package.json`,
  );
  return z.object({ version: z.string() }).parse(JSON.parse(readFileSync(pkg, "utf8"))).version;
}

async function inventory() {
  const out = requiredText("out");
  const results = await captureSuites();
  const rootPackage = z
    .object({ packageManager: z.string() })
    .parse(JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")));
  const baseline: z.infer<typeof baselineSchema> = {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    capturedAt: new Date().toISOString(),
    ...(text("note") ? { note: text("note") } : {}),
    runtime: {
      node: process.version,
      pnpm: rootPackage.packageManager.replace("pnpm@", ""),
      vitest: version("web", "vitest"),
      vite: version("web", "vite"),
      jsdom: version("web", "jsdom"),
      turbo: version("", "turbo"),
      platform: `${platform()} ${release()} ${arch()}`,
      cpu: `${cpus().length} logical CPUs, ${cpus()[0]?.model ?? "unknown"}`,
      memoryGb: (totalmem() / 1024 / 1024 / 1024).toFixed(1),
    },
    suites: results,
  };
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), JSON.stringify(baseline, null, 1) + "\n");
  console.log(`wrote ${out} at ${baseline.revision.slice(0, 7)}`);
}

async function verify() {
  const baseline = baselineSchema.parse(JSON.parse(readFileSync(requiredText("baseline"), "utf8")));
  const results = await captureSuites();
  let mismatches = 0;
  for (const [name, expected] of Object.entries(baseline.suites)) {
    const actual = results[name];
    assert(actual, `Missing suite ${name}`);
    const expectedSet = new Set(expected.identities);
    const actualSet = new Set(actual.identities);
    const removed = expected.identities.filter((line) => !actualSet.has(line));
    const added = actual.identities.filter((line) => !expectedSet.has(line));
    const same =
      actual.identityHash === expected.identityHash &&
      actual.files === expected.files &&
      actual.tests === expected.tests &&
      actual.passed === expected.passed &&
      actual.failed === expected.failed &&
      actual.pending === expected.pending;
    if (!same) mismatches++;
    console.log(
      `${name}: ${same ? "identical" : "DIFFERENT"} (${actual.tests} vs ${expected.tests} tests, ${removed.length} removed, ${added.length} added)`,
    );
    for (const line of removed) console.log(`- ${line}`);
    for (const line of added) console.log(`+ ${line}`);
  }
  if (mismatches) process.exitCode = 1;
}

switch (mode) {
  case "run": {
    const label = text("label");
    assert(label, "--label is required");
    const isRoot = text("pkg") === "root" || flags.values.has("root");
    const pkg: Package | "root" = isRoot ? "root" : packageArg();
    const sample = await measure(
      {
        label,
        pkg,
        config: text("config") ?? null,
        extra: flags.rest,
        root: isRoot,
        warmup: flags.values.has("warmup"),
      },
      flags.values.has("memory"),
    );
    record(sample);
    console.log(
      `${label}: ${seconds(sample.elapsedMs)} s, exit ${sample.exitCode}, ${sample.counts?.passed ?? "?"} passed, workers ${sample.diagnostics?.workersSpawned ?? "-"}`,
    );
    if (sample.exitCode !== 0) process.exitCode = 1;
    break;
  }
  case "pairs": {
    const pkg = packageArg();
    const before = text("before");
    const after = text("after");
    assert(before && after, "--before and --after are required");
    const pairs = number("pairs", 5);
    const warmup = number("warmup", 1);
    const beforeSpec = {
      label: before,
      pkg,
      config: text("config-before") ?? text("config") ?? null,
      extra: splitArgs(text("args-before")),
    };
    const afterSpec = {
      label: after,
      pkg,
      config: text("config-after") ?? text("config") ?? null,
      extra: splitArgs(text("args-after")),
    };
    for (let i = 0; i < warmup; i++)
      for (const spec of [beforeSpec, afterSpec])
        record(await measure({ ...spec, root: false, warmup: true }, false));
    for (let i = 0; i < pairs; i++)
      for (const spec of [beforeSpec, afterSpec]) {
        const sample = await measure({ ...spec, root: false, warmup: false }, false);
        record(sample);
        console.log(
          `pair ${i + 1} ${spec.label}: ${seconds(sample.elapsedMs)} s, exit ${sample.exitCode}, workers ${sample.diagnostics?.workersSpawned ?? "-"}`,
        );
      }
    break;
  }
  case "compare":
    compare();
    break;
  case "diff":
    diff();
    break;
  case "table":
    table();
    break;
  case "inventory":
    await inventory();
    break;
  case "verify":
    await verify();
    break;
  default:
    throw new Error(`Unknown mode: ${mode ?? ""}`);
}
