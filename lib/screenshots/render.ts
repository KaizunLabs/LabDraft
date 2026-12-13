/**
 * Client-side "Option D" render pipeline: turn a validated ScreenshotSpec into
 * a PNG by mounting its faithful HTML skin off-screen and rasterizing it with
 * html2canvas at 2x device scale — the exact technique Code Studio already
 * uses to capture its VS Code chrome. No server, no headless browser, no
 * per-image cost. The PNG drops straight into the existing client-side PDF/
 * DOCX export plumbing (the screenshots map).
 *
 * Degrades gracefully: any failure or timeout returns null. The interactive
 * preview may still offer its upload slot, while PDF/DOCX omit the missing
 * figure entirely so a render problem never breaks or bloats the export.
 */
import type { ScreenshotSpec } from "@/lib/ai-types";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { buildSkinHtml } from "@/lib/screenshots/skins";

const CAPTURE_SCALE = 2;
const RENDER_TIMEOUT_MS = 8000;
const MAX_CACHED_CAPTURES = 40;

/** hash(spec) -> rendered PNG, so re-exporting (or re-rendering) the same
 *  practical reuses the capture instead of rasterizing again. */
const cache = new Map<string, ScreenshotAsset>();
const inFlight = new Map<string, Promise<ScreenshotAsset | null>>();

function cacheKey(spec: ScreenshotSpec): string {
  return JSON.stringify(spec);
}

/** A single reusable off-screen host, kept out of layout/paint but still
 *  rasterizable (html2canvas walks the real DOM box, so it must be attached
 *  and sized, not display:none). */
function getHost(): HTMLDivElement {
  let host = document.getElementById("ld-skin-host") as HTMLDivElement | null;
  if (!host) {
    host = document.createElement("div");
    host.id = "ld-skin-host";
    host.setAttribute("aria-hidden", "true");
    host.style.position = "fixed";
    host.style.left = "-100000px";
    host.style.top = "0";
    host.style.pointerEvents = "none";
    host.style.opacity = "0";
    host.style.zIndex = "-1";
    document.body.appendChild(host);
  }
  return host;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("render timeout")), ms))
  ]);
}

/**
 * Renders a spec to a PNG data URL. Returns null on any failure so the caller
 * can fall back to the placeholder. Server-safe: returns null if called where
 * there is no DOM.
 */
export async function renderSpecToPng(spec: ScreenshotSpec): Promise<ScreenshotAsset | null> {
  if (typeof document === "undefined") return null;

  const key = cacheKey(spec);
  const cached = cache.get(key);
  if (cached) {
    // Refresh insertion order so the cache behaves as a small LRU instead of
    // retaining the first batch of base64 PNGs for the lifetime of the tab.
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const render = captureSpec(spec, key);
  inFlight.set(key, render);
  try {
    return await render;
  } finally {
    inFlight.delete(key);
  }
}

async function captureSpec(spec: ScreenshotSpec, key: string): Promise<ScreenshotAsset | null> {
  const { html, width } = buildSkinHtml(spec);
  const host = getHost();
  const mount = document.createElement("div");
  mount.style.width = `${width}px`;
  mount.style.display = "inline-block";
  mount.innerHTML = html;
  host.appendChild(mount);

  try {
    const { default: html2canvas } = await import("html2canvas");
    // Let layout settle (and web fonts, if any, swap in) before capture.
    await new Promise((r) => requestAnimationFrame(() => r(null)));

    const target = (mount.firstElementChild as HTMLElement) ?? mount;
    const canvas = await withTimeout(
      html2canvas(target, {
        scale: CAPTURE_SCALE,
        backgroundColor: null,
        logging: false,
        useCORS: true
      }),
      RENDER_TIMEOUT_MS
    );

    const dataUrl = canvas.toDataURL("image/png");
    const asset: ScreenshotAsset = {
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      format: "PNG"
    };
    cache.set(key, asset);
    while (cache.size > MAX_CACHED_CAPTURES) {
      const oldestKey = cache.keys().next().value as string | undefined;
      if (!oldestKey) break;
      cache.delete(oldestKey);
    }
    return asset;
  } catch {
    return null;
  } finally {
    host.removeChild(mount);
  }
}
