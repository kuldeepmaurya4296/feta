import path from "node:path";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

export default defineConfig({
  resolve: {
    alias: [
      { find: "@", replacement: path.join(root, "src") },
      // `server-only` throws outside React Server Components; tests run server code directly.
      { find: "server-only", replacement: path.join(root, "tests/support/server-only.ts") },
      // One copy of graphql: Vite would pick its ESM build for our code while Pothos and Yoga load the CommonJS
      // one through Node, and graphql refuses types and errors from "another realm".
      { find: /^graphql$/, replacement: path.join(root, "node_modules/graphql/index.js") },
    ],
  },
  test: {
    environment: "node",
    projects: [
      { test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          // One in-memory MongoDB replica set (transactions work) for the whole run; each file uses its own database.
          globalSetup: ["tests/integration/global-setup.ts"],
          testTimeout: 30_000,
          hookTimeout: 120_000,
          // Auth.js imports `next/server` without a file extension, which Node's ESM loader can't find; let Vite
          // load it so tests can call its sign-out route.
          server: { deps: { inline: [/node_modules\/next-auth\//] } },
        },
      },
    ],
  },
});
