import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

const worker = "http://localhost:8787";
const envFile = new URL("../../.env", import.meta.url);
const localEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const firebaseKeys = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
];

export default defineConfig({
  envDir: false,
  envPrefix: [],
  define: Object.fromEntries(
    firebaseKeys.map((key) => [
      `import.meta.env.${key}`,
      JSON.stringify(process.env[key] ?? localEnv[key] ?? ""),
    ]),
  ),
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Route generation runs before React; tsr.config.json is the shared config
  // for this plugin and the standalone `tsr generate` check.
  plugins: [tanstackRouter(), react(), tailwindcss()],
  server: {
    proxy: {
      // Forward API calls to the locally running worker (pnpm turbo run dev).
      "/api": {
        target: worker,
      },
      "^/(docs|openapi\\.yaml)(\\?|$)": { target: worker },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
  },
});
