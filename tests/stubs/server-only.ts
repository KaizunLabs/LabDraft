/**
 * Test stub for the `server-only` package.
 *
 * The real package deliberately throws when resolved through a client
 * condition, which is exactly the build-time guard we want in the app: any
 * client component that imports lib/supabase/admin.ts or lib/auth/device-id.ts
 * fails the build instead of shipping a secret to browsers.
 *
 * Vitest resolves through Vite, which prefers the `browser` export condition,
 * so the real package throws in tests too — for modules that are legitimately
 * server-side and legitimately under test. Aliasing it to this no-op in
 * vitest.config.ts lets those modules be tested without weakening the guard
 * in the actual build, which still uses the real package.
 */
export {};
