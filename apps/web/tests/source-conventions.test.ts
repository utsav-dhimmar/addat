import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** Scans handwritten web source and tests for the conventions CI enforces. */
const webRoot = resolve(process.cwd());

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesIn(path);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".gen.ts") ? [path] : [];
  });
}

const relativeImport = /(?:from\s*|import\s*|import\(\s*)["']\.\.?\//;
const rawFetch = /\bfetch\s*\(/;
const globalFetch = /\b(?:window|globalThis)\s*\.\s*fetch\b/;
const barrel = /\bexport\s+\*\s+from\b/;
const relativeMock = /\bvi\.mock\(\s*["']\.\.?\//;
const relativeWebSource = /\.\.\/src\//;

/** Violations in a source file. The transport alone may call `fetch`. */
export function sourceViolations(source: string) {
  const found: string[] = [];
  if (relativeImport.test(source)) found.push("relative source import");
  if (rawFetch.test(source) || globalFetch.test(source)) found.push("raw fetch");
  if (barrel.test(source)) found.push("barrel export");
  return found;
}

/** Violations in a test file. Local test helpers and API fixtures stay allowed. */
function testViolations(source: string) {
  const found: string[] = [];
  if (relativeWebSource.test(source) || relativeMock.test(source)) {
    found.push("relative web source import or mock");
  }
  if (rawFetch.test(source) || globalFetch.test(source)) found.push("raw fetch");
  return found;
}

describe("web source conventions", () => {
  it("finds no violations in handwritten source or tests", () => {
    const failures: string[] = [];
    for (const path of filesIn(join(webRoot, "src"))) {
      if (path.endsWith("request.ts")) continue;
      for (const rule of sourceViolations(readFileSync(path, "utf8"))) {
        failures.push(`${path}: ${rule}`);
      }
    }
    for (const path of filesIn(join(webRoot, "tests"))) {
      // This file intentionally contains negative examples for the detector.
      if (path.endsWith("source-conventions.test.ts")) continue;
      for (const rule of testViolations(readFileSync(path, "utf8"))) {
        failures.push(`${path}: ${rule}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("detects negative examples for relative, dynamic and mocked imports", () => {
    expect(sourceViolations('import { a } from "./a";')).toContain("relative source import");
    expect(sourceViolations('const m = await import("../a");')).toContain("relative source import");
    expect(testViolations('vi.mock("../src/auth/auth-client", () => ({}));')).toContain(
      "relative web source import or mock",
    );
    expect(testViolations('import { a } from "../src/a";')).toContain(
      "relative web source import or mock",
    );
  });

  it("detects every raw fetch form", () => {
    for (const example of [
      'fetch("/api/health")',
      'window.fetch("/api/health")',
      'globalThis.fetch("/api/health")',
    ]) {
      expect(sourceViolations(example)).toContain("raw fetch");
    }
  });

  it("detects barrels", () => {
    expect(sourceViolations('export * from "./request";')).toContain("barrel export");
  });

  it("allows workspace subpaths, aliases, test helpers and fixtures", () => {
    expect(
      sourceViolations(
        'import { x } from "@/shared/http/request";\nimport { z } from "@repo/schemas/tag";',
      ),
    ).toEqual([]);
    expect(testViolations('import { renderWithQuery } from "./test-utils";')).toEqual([]);
    expect(
      testViolations('import { memoryFirestore } from "../../api/tests/memory-firestore";'),
    ).toEqual([]);
    expect(sourceViolations("const response = await requestPublic('/api/health', {});")).toEqual(
      [],
    );
  });
});
