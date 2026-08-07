/**
 * The single source of truth for "which lab is this?".
 *
 * There are two genuinely different questions hiding behind that phrase, and
 * they used to be answered by two exported types that both happened to be
 * called `LabType` (in lib/general-practical.ts and lib/practicals/validation.ts),
 * plus two more copies of the two-value union spelled out by hand in
 * lib/deep-link.ts and components/generator/GeneratorPreview.tsx. Nothing
 * caught the collision because the two names never met in one file's import
 * scope — which is exactly what makes it dangerous to edit by grep.
 *
 * The two questions, now with two names:
 *
 *   PracticalLabType  Which of the two generator flows the /practical form is
 *                     in. Code Studio is a different route with a different
 *                     form, so it is deliberately NOT a member here.
 *   SavedLabType      What kind of record this is once it has been saved.
 *                     Mirrors the Postgres `lab_type` enum, so it covers all
 *                     three products.
 *
 * `PracticalLabType` is a strict subset of `SavedLabType`, and TypeScript
 * enforces that in one direction only: a PracticalLabType is always a valid
 * SavedLabType, never the reverse. Widening is free; narrowing has to be a
 * checked narrowing, which is the point.
 *
 * The string values themselves are load-bearing and must not be edited here:
 * they are the Postgres enum values on `saved_practicals.lab_type`, the
 * `?type=` deep-link vocabulary, and the keys the dashboard filters on. The
 * user-facing names for these are display strings elsewhere and change
 * independently.
 *
 * Pure module: no imports, no I/O.
 */

/** The two generator flows served by /practical. */
export const PRACTICAL_LAB_TYPES = ["programming", "general"] as const;
export type PracticalLabType = (typeof PRACTICAL_LAB_TYPES)[number];

/**
 * Every kind of record `saved_practicals` can hold. Mirrors
 * `public.lab_type` (supabase/migrations/20260727120000_auth_foundation.sql) —
 * a value rejected here would be rejected by the database anyway, so keeping
 * the two in step turns a constraint violation into a clean 400.
 */
export const SAVED_LAB_TYPES = ["programming", "general", "code_studio"] as const;
export type SavedLabType = (typeof SAVED_LAB_TYPES)[number];
