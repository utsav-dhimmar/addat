/**
 * Benchmark-only reporter for the Vitest startup comparison. It prints one
 * `ADDAT_VITEST_DIAGNOSTICS` line with the runner's own worker and
 * environment counts so `bench/vitest-startup.ts` can store them next to the
 * elapsed time. The shapes mirror Vitest's runner state; nothing is imported
 * from Vitest so either app can load the file by path.
 */
type DiagnosticResult = { duration?: number; state?: string };

type DiagnosticFile = {
  filepath: string;
  projectName?: string;
  environmentLoad?: number;
  prepareDuration?: number;
  setupDuration?: number;
  collectDuration?: number;
  result?: DiagnosticResult | null;
};

type DiagnosticModule = {
  diagnosticId: string;
  project?: { name: string };
  diagnostic: () => { heap?: number };
};

type ProjectConfig = { environment?: string; pool?: string; isolate?: boolean };

type RunnerContext = {
  state: {
    workersSpawned?: number;
    startupTime?: number;
    getFiles?: () => DiagnosticFile[];
  };
  config: { maxWorkers?: number; fileParallelism?: boolean };
  projects?: { name: string; config: ProjectConfig }[];
};

type ProjectDiagnostic = {
  name: string;
  environment: string | null;
  pool: string | null;
  isolate: boolean | null;
  files: number;
  failed: number;
  environmentCreations: number;
  environmentMs: number;
  workerPreparations: number;
  prepareMs: number;
  setupMs: number;
  importMs: number;
  testMs: number;
  /** Heap after each file, in completion order, when `logHeapUsage` is on. */
  heapMb: number[];
};

export default class VitestDiagnosticsReporter {
  private ctx: RunnerContext | undefined;
  private readonly heaps = new Map<string, number[]>();

  onInit(ctx: RunnerContext): void {
    this.ctx = ctx;
  }

  onTestModuleEnd(testModule: DiagnosticModule): void {
    const heap = testModule.diagnostic().heap;
    if (heap === undefined) return;
    const name = testModule.project?.name ?? "";
    this.heaps.set(name, [...(this.heaps.get(name) ?? []), heap / 1024 / 1024]);
  }

  onTestRunEnd(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const files = ctx.state.getFiles?.() ?? [];
    const groups = new Map<string, DiagnosticFile[]>();
    for (const file of files) {
      const name = file.projectName ?? "";
      groups.set(name, [...(groups.get(name) ?? []), file]);
    }
    const projects = (ctx.projects ?? []).map((project) => {
      const group = groups.get(project.name) ?? [];
      groups.delete(project.name);
      return summarize(project.name, project.config, group, this.heaps);
    });
    for (const [name, group] of groups) {
      projects.push(summarize(name, {}, group, this.heaps));
    }
    const output = {
      workersSpawned: ctx.state.workersSpawned ?? null,
      startupMs: ctx.state.startupTime ?? null,
      maxWorkers: ctx.config.maxWorkers ?? null,
      fileParallelism: ctx.config.fileParallelism ?? null,
      projects,
    };
    process.stdout.write(`ADDAT_VITEST_DIAGNOSTICS ${JSON.stringify(output)}\n`);
  }
}

function summarize(
  name: string,
  config: ProjectConfig,
  files: DiagnosticFile[],
  heaps: Map<string, number[]>,
): ProjectDiagnostic {
  const sum = (pick: (file: DiagnosticFile) => number | undefined) =>
    files.reduce((total, file) => total + (pick(file) ?? 0), 0);
  return {
    name,
    environment: config.environment ?? null,
    pool: config.pool ?? null,
    isolate: config.isolate ?? null,
    files: files.length,
    failed: files.filter((file) => file.result?.state === "fail").length,
    environmentCreations: files.filter((file) => (file.environmentLoad ?? 0) > 0).length,
    environmentMs: sum((file) => file.environmentLoad),
    workerPreparations: files.filter((file) => (file.prepareDuration ?? 0) > 0).length,
    prepareMs: sum((file) => file.prepareDuration),
    setupMs: sum((file) => file.setupDuration),
    importMs: sum((file) => file.collectDuration),
    testMs: sum((file) => file.result?.duration),
    heapMb: (heaps.get(name) ?? []).map((mb) => Math.round(mb)),
  };
}
