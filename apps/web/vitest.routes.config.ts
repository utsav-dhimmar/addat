import { defineConfig } from "vitest/config";

/** Standalone CI check for generated routes; excluded from the normal test run. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["checks/**/*.test.ts"],
  },
});
