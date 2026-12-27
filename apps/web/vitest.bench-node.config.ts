import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * Benchmark candidate (not part of the normal configuration). Files that
 * proved DOM-free run in Node without the DOM setup file; the rest keep jsdom.
 * ADDAT_BENCH_NODE selects the group: "3" (default) or "6".
 */
const nodeOnly = [
  "tests/source-conventions.test.ts",
  "tests/habit-display.test.ts",
  "tests/year-progress.test.ts",
];
const nodeAndTransport = [
  ...nodeOnly,
  "tests/http-request.test.ts",
  "tests/auth-client.test.ts",
  "tests/feature-clients.test.ts",
];
const nodeGroup = process.env.ADDAT_BENCH_NODE === "6" ? nodeAndTransport : nodeOnly;

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    projects: [
      {
        test: {
          name: "dom",
          environment: "jsdom",
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: [...configDefaults.exclude, ...nodeGroup],
        },
      },
      {
        test: {
          name: "node",
          environment: "node",
          include: nodeGroup,
        },
      },
    ],
  },
});
