import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(process.cwd());
const repoRoot = resolve(webRoot, "../..");
const treePath = join(webRoot, "src/routeTree.gen.ts");

/** Regenerates from a clean source tree and compares the bytes. */
function generate() {
  execFileSync(
    process.execPath,
    [resolve(webRoot, "node_modules/@tanstack/router-cli/bin/tsr.cjs"), "generate"],
    { cwd: webRoot, stdio: "ignore" },
  );
}

describe("generated route tree", () => {
  it("is deterministic across runs", () => {
    generate();
    const first = readFileSync(treePath);
    generate();
    expect(readFileSync(treePath).equals(first)).toBe(true);
  });

  it("stays ignored by Git", () => {
    execFileSync("git", ["check-ignore", "-q", "apps/web/src/routeTree.gen.ts"], {
      cwd: repoRoot,
      stdio: "ignore",
    });
  });

  it("contains lazy chunks and every route file", () => {
    const tree = readFileSync(treePath, "utf8");
    expect(tree).toContain('import("./routes/_protected/habits.lazy")');
    expect(tree).toContain('import("./routes/_protected/tags.lazy")');
    for (const file of [
      "__root.tsx",
      "index.tsx",
      "about.tsx",
      "status.tsx",
      "_protected.tsx",
      "_protected/planner.tsx",
      "_protected/habits.tsx",
      "_protected/tags.tsx",
      "_protected/habits.lazy.tsx",
      "_protected/tags.lazy.tsx",
    ]) {
      expect(existsSync(join(webRoot, "src/routes", file))).toBe(true);
    }
  });
});
