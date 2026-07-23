/**
 * Per-step screenshot attachments for terminal-environment practicals (see
 * lib/ai-types.ts's TerminalStep.screenshotHint). Mirrors lib/branding.ts's
 * logo pipeline exactly: validate -> downscale via canvas -> re-encode to a
 * data URL, then `dataUrlToUint8Array` (branding.ts, reused as-is) turns that
 * into bytes for docx's ImageRun. jsPDF's addImage takes the data URL
 * directly, no conversion needed.
 *
 * Deliberately NOT persisted to localStorage (unlike Branding) — a single
 * scan screenshot can be hundreds of KB even downscaled, and a bulk manual
 * may have dozens of them; that would blow the quota fast. Attachments are
 * session-only, held in component state for the lifetime of the tab.
 */

/** Max source file accepted before processing. */
export const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024;
/** Longest edge (px) kept after downscaling — generous enough for a
 *  full-width terminal/tool capture without bloating memory or export size. */
const MAX_SCREENSHOT_EDGE = 1400;

export type ScreenshotAsset = {
  dataUrl: string;
  width: number;
  height: number;
  format: "PNG" | "JPEG";
};

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be loaded."));
    img.src = src;
  });
}

/**
 * Validates a user-supplied screenshot (PNG/JPEG, ≤4MB), downscales it if
 * needed, and re-encodes. Runs client-side only — throws a user-facing
 * message on any failure, same contract as lib/branding.ts's processLogoFile.
 */
export async function processScreenshotFile(file: File): Promise<ScreenshotAsset> {
  if (file.type !== "image/png" && file.type !== "image/jpeg") {
    throw new Error("Please choose a PNG or JPEG image.");
  }
  if (file.size > MAX_SCREENSHOT_BYTES) {
    throw new Error("That image is over 4 MB. Please choose a smaller file.");
  }

  const sourceUrl = await readAsDataUrl(file);
  const img = await loadImage(sourceUrl);
  if (!img.width || !img.height) throw new Error("That image appears to be empty.");

  const scale = Math.min(1, MAX_SCREENSHOT_EDGE / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const isPng = file.type === "image/png";
  if (scale === 1) {
    // Already within bounds — keep the original bytes rather than a
    // re-encoded (and for JPEG, re-compressed) copy.
    return { dataUrl: sourceUrl, width, height, format: isPng ? "PNG" : "JPEG" };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image in this browser.");
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);
  return { dataUrl, width, height, format: isPng ? "PNG" : "JPEG" };
}

/** Stable key for a step's screenshot slot: unique per practical + step index
 *  in both the single form and every row of a bulk batch. */
export function screenshotSlotKey(practicalNumber: number, stepIndex: number): string {
  return `${practicalNumber}:${stepIndex}`;
}

/** Stable key for a section-anchored figure's slot. The `f` prefix keeps
 *  figures in their own namespace so they can never collide with a step slot
 *  in the same practical (a terminal practical can carry both). */
export function figureSlotKey(practicalNumber: number, figureIndex: number): string {
  return `${practicalNumber}:f${figureIndex}`;
}

/**
 * Returns `result` with every figure anchor removed: no section figures, and
 * no per-step `screenshotHint`. Used when "Include Code & Output Screenshots"
 * is off.
 *
 * Stripping the anchors — rather than threading an `includeScreenshots` flag
 * through every PDF/DOCX drawing function — means the exporters need no
 * changes at all: with nothing to anchor to they emit neither an image nor
 * the dashed "[Insert screenshot: ...]" placeholder, leaving Code and Output
 * as plain text exactly as the rest of the document already renders them.
 * Pure: the caller's result object is never mutated.
 */
export function stripFigures<T extends { steps?: { screenshotHint: string | null }[]; figures?: unknown[] }>(
  result: T
): T {
  const next = { ...result } as T;
  delete (next as { figures?: unknown[] }).figures;
  if (next.steps) {
    (next as { steps?: unknown[] }).steps = next.steps.map((step) => ({ ...step, screenshotHint: null }));
  }
  return next;
}
