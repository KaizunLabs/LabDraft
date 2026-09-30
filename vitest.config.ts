import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Next preserves JSX for its own compiler; component regression tests need
  // the same React runtime transform inside Vitest.
  oxc: { jsx: { runtime: "automatic" } },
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
    include: ["tests/**/*.test.ts"],
    // Route-level suites dynamically import the full Next.js generation
    // pipeline. With the expanded v2.0.3 suite running in parallel, the
    // transform can exceed Vitest's 5s default on Windows even though the
    // assertions themselves are fast.
    testTimeout: 15_000
  }
});
