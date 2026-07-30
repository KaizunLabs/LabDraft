import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": rootDir,
      // Vite resolves the real `server-only` package through its browser
      // condition, which throws by design. That guard is wanted in the app
      // build (it stops a client component from importing a module that
      // handles secrets) but makes those same modules untestable here, so
      // tests get a no-op. The production build still uses the real package.
      "server-only": path.resolve(rootDir, "tests/stubs/server-only.ts")
    }
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"]
  }
});
