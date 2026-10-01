/**
 * Single source of truth for the app version. Bump this on each release —
 * every UI surface that shows a version reads from here, so a release only
 * ever touches this file.
 */
export const APP_VERSION = "2.0.7";

/** Display form used in the UI (What's New card, roadmap modal, etc.). */
export const APP_VERSION_LABEL = `LabDraft v${APP_VERSION}`;
