/**
 * Client-side export timings.
 *
 * PDF and DOCX generation happen entirely in the browser (see
 * docs/ARCHITECTURE.md — the server never builds a document), so the server
 * has no way to observe how long an export takes. Rather than add a
 * telemetry endpoint just to satisfy a dashboard tile — a new public write
 * path, for a number nobody acts on in real time — the durations are kept in
 * localStorage and read back by the developer dashboard, which is a client
 * page anyway. The tile is therefore explicitly labelled "this browser".
 *
 * Nothing here is transmitted anywhere.
 */
const STORAGE_KEY = "labdraft_export_timings";
const MAX_SAMPLES = 25;

type Sample = { kind: "pdf" | "docx"; ms: number; at: number };

function read(): Sample[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is Sample =>
        typeof s === "object" &&
        s !== null &&
        typeof (s as Sample).ms === "number" &&
        ((s as Sample).kind === "pdf" || (s as Sample).kind === "docx")
    );
  } catch {
    return [];
  }
}

export function recordExportDuration(kind: Sample["kind"], ms: number): void {
  if (typeof window === "undefined" || !Number.isFinite(ms) || ms < 0) return;
  const next = [{ kind, ms: Math.round(ms), at: Date.now() }, ...read()].slice(0, MAX_SAMPLES);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota — timings are diagnostics, never a hard failure.
  }
}

export function readExportSamples(): Sample[] {
  return read();
}

/** Mean duration in ms for a kind, or null when nothing has been exported. */
export function averageExportMs(kind: Sample["kind"]): number | null {
  const samples = read().filter((s) => s.kind === kind);
  if (samples.length === 0) return null;
  return Math.round(samples.reduce((total, s) => total + s.ms, 0) / samples.length);
}
