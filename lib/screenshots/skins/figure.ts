/**
 * Non-software figure skins: the ruled observation table and the labelled
 * diagram. Unlike the tool skins these are not replicas of an application
 * window — they are the printed artefacts a lab manual actually contains, so
 * they render light-on-white to sit correctly on an exported page rather than
 * as a dark screenshot pasted into a document.
 */
import { esc, SANS_STACK } from "./shared";

const INK = "#1a1a1a";
const RULE = "#3d3d3d";
const HEAD_BG = "#ececea";
const PAPER = "#ffffff";

/** Ruled observation/readings table. Column widths are left to the browser's
 *  auto table layout — reading counts and label lengths vary too much between
 *  subjects for fixed widths to look right. */
export function renderTableSkin(opts: {
  title: string;
  columns: string[];
  rows: string[][];
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 760;

  const head = opts.columns
    .map(
      (c) =>
        `<th style="border:1px solid ${RULE};background:${HEAD_BG};padding:9px 12px;font-size:13.5px;font-weight:700;text-align:left;color:${INK};">${esc(
          c
        )}</th>`
    )
    .join("");

  const body = opts.rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="border:1px solid ${RULE};padding:8px 12px;font-size:13px;color:${INK};vertical-align:top;">${esc(
                cell
              )}</td>`
          )
          .join("")}</tr>`
    )
    .join("");

  const caption = opts.title.trim()
    ? `<div style="font-size:13.5px;font-weight:700;color:${INK};margin-bottom:10px;">${esc(opts.title)}</div>`
    : "";

  const html = `<div style="width:${width}px;background:${PAPER};padding:18px 20px;font-family:${SANS_STACK};box-sizing:border-box;">
    ${caption}
    <table style="border-collapse:collapse;width:100%;table-layout:auto;">
      <thead><tr>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table>
  </div>`;

  return { html, width };
}

/**
 * Labelled diagram. `svg` has already been through sanitizeDiagramSvg (see
 * lib/screenshots/spec.ts) — it is inserted verbatim here because that is the
 * whole point of the variant, so nothing downstream may relax that
 * precondition. The wrapper forces the SVG to scale to the figure width
 * regardless of what the model set on the root element.
 */
export function renderDiagramSkin(opts: {
  title: string;
  svg: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 700;

  const caption = opts.title.trim()
    ? `<div style="font-size:13.5px;font-weight:700;color:${INK};margin-bottom:12px;text-align:center;">${esc(
        opts.title
      )}</div>`
    : "";

  const html = `<div style="width:${width}px;background:${PAPER};padding:20px;font-family:${SANS_STACK};box-sizing:border-box;">
    ${caption}
    <div style="display:flex;justify-content:center;align-items:center;min-height:180px;">
      <div style="width:100%;max-width:${width - 60}px;">${opts.svg}</div>
    </div>
  </div>`;

  return { html, width };
}

/** Toolkit-specific window chrome for a `gui` figure. Keeping the chrome here
 *  rather than in the model's SVG means the window furniture is always
 *  correct and consistent — the model only has to draw the window's contents. */
const GUI_CHROME: Record<
  "tkinter" | "pygame" | "matplotlib" | "generic",
  { titlebarBg: string; titlebarFg: string; canvasBg: string; toolbar: boolean; defaultTitle: string }
> = {
  tkinter: {
    titlebarBg: "#dfdfdf",
    titlebarFg: "#1a1a1a",
    canvasBg: "#f0f0f0",
    toolbar: false,
    defaultTitle: "tk"
  },
  pygame: {
    titlebarBg: "#2b2b2b",
    titlebarFg: "#f0f0f0",
    canvasBg: "#000000",
    toolbar: false,
    defaultTitle: "pygame window"
  },
  matplotlib: {
    titlebarBg: "#dfdfdf",
    titlebarFg: "#1a1a1a",
    canvasBg: "#ffffff",
    // The pan/zoom/save toolbar is the single most recognizable part of a
    // matplotlib figure window — without it a plot reads as a bare chart.
    toolbar: true,
    defaultTitle: "Figure 1"
  },
  generic: {
    titlebarBg: "#dfdfdf",
    titlebarFg: "#1a1a1a",
    canvasBg: "#ffffff",
    toolbar: false,
    defaultTitle: "Application"
  }
};

/** The matplotlib navigation toolbar, drawn as flat glyphs. */
function matplotlibToolbar(): string {
  const icon = (glyph: string) =>
    `<span style="display:inline-block;width:26px;text-align:center;font-size:14px;color:#3c3c3c;">${glyph}</span>`;
  return `<div style="display:flex;align-items:center;gap:2px;background:#efefef;border-bottom:1px solid #c8c8c8;padding:5px 8px;">
    ${icon("⌂")}${icon("←")}${icon("→")}${icon("✥")}${icon("⛶")}${icon("⚙")}${icon("💾")}
  </div>`;
}

/**
 * A GUI application window: real toolkit chrome around model-authored SVG
 * contents. `svg` has already been through sanitizeDiagramSvg — same
 * precondition as renderDiagramSkin, and for the same reason.
 */
export function renderGuiSkin(opts: {
  title: string;
  app: "tkinter" | "pygame" | "matplotlib" | "generic";
  svg: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 640;
  const chrome = GUI_CHROME[opts.app] ?? GUI_CHROME.generic;
  const title = opts.title.trim() || chrome.defaultTitle;

  const html = `<div style="width:${width}px;border-radius:6px;overflow:hidden;box-shadow:0 10px 36px rgba(0,0,0,0.32);font-family:${SANS_STACK};border:1px solid #b4b4b4;">
    <div style="display:flex;align-items:center;background:${chrome.titlebarBg};padding:6px 10px;border-bottom:1px solid #c0c0c0;">
      <span style="flex:1;font-size:12px;font-weight:600;color:${chrome.titlebarFg};">${esc(title)}</span>
      <span style="display:inline-flex;gap:10px;font-size:12px;color:${chrome.titlebarFg};">
        <span>&#8210;</span><span>&#9633;</span><span>&#10005;</span>
      </span>
    </div>
    ${chrome.toolbar ? matplotlibToolbar() : ""}
    <div style="background:${chrome.canvasBg};padding:10px;display:flex;justify-content:center;align-items:center;min-height:200px;">
      <div style="width:100%;">${opts.svg}</div>
    </div>
  </div>`;

  return { html, width };
}
