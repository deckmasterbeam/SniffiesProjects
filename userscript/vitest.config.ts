import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export default defineConfig({
  plugins: [
    {
      name: "text-loader",
      transform(_code: string, id: string) {
        if (id.endsWith(".html") || id.endsWith(".css")) {
          return `export default ${JSON.stringify(readFileSync(id, "utf-8"))}`;
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@sniffies-projects/core": resolve(root, "core/src/index.ts"),
      "@core": resolve(root, "core/src"),
      "@icons": resolve(root, "client/icons"),
      "@userscript": resolve(root, "userscript/src"),
    },
  },
  define: {
    __DEBUG__: "false",
    __PROBLEM_REPORT_ENABLED__: "false",
  },
  test: {
    environment: "jsdom",
  },
});
