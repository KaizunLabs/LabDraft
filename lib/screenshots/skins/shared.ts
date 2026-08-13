/**
 * Shared building blocks for the tool "skins" — self-contained HTML/CSS
 * replicas of real security-tool windows (lib/screenshots/skins/*). Each skin
 * returns a fully inline-styled HTML string with no dependency on the app's
 * global CSS, so it renders identically whether mounted on-screen or captured
 * off-screen by html2canvas. Every interpolated value MUST pass through esc()
 * — skins render model-generated text, which is untrusted.
 */

/** HTML-escapes text before it is interpolated into a skin's markup. */
export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Monospace stack covering the good defaults on every OS (Consolas/Windows,
 *  Menlo/macOS, DejaVu Sans Mono/Linux) so terminal skins render crisply
 *  without shipping a font binary. */
export const MONO_STACK =
  "'Cascadia Code','JetBrains Mono','DejaVu Sans Mono',Menlo,Consolas,'Liberation Mono','Courier New',monospace";

/** UI sans stack for GUI-tool chrome (menus, tabs, status bars). */
export const SANS_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

/** The three macOS-style traffic-light window dots, as an inline-styled span
 *  row. Terminals across Kali/GNOME builds ship variants of this; it reads as
 *  "a real terminal window" at a glance. */
export function trafficLights(): string {
  const dot = (color: string) =>
    `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${color};margin-right:8px;"></span>`;
  return `<span style="display:inline-flex;align-items:center;">${dot("#ff5f57")}${dot("#febc2e")}${dot("#28c840")}</span>`;
}

/**
 * Which OS the window chrome imitates.
 *
 * "mac" is the original look every skin was written against — rounded corners
 * and traffic lights. "windows" is the Windows Terminal / VS Code integrated
 * terminal look: square corners, caption buttons on the RIGHT, title aligned
 * left after a small tab strip.
 *
 * Only the generic terminal skin offers the choice today; the tool-specific
 * skins (nmap, jadx, wireshark, burp) keep the default, since a Windows-framed
 * jadx would be claiming something about the capture that nobody asked for.
 */
export type WindowChrome = "mac" | "windows";

export const DEFAULT_WINDOW_CHROME: WindowChrome = "mac";

/** Minimise / maximise / close, drawn as strokes rather than glyphs so they
 *  render identically without depending on Segoe MDL2 being installed. */
export function captionButtons(fg: string): string {
  const box = (inner: string) =>
    `<span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:22px;">${inner}</span>`;
  const line = (style: string) =>
    `<span style="display:inline-block;background:${fg};${style}"></span>`;
  return (
    `<span style="display:inline-flex;align-items:center;">` +
    box(line("width:10px;height:1px;")) +
    box(`<span style="display:inline-block;width:9px;height:9px;border:1px solid ${fg};"></span>`) +
    box(
      `<span style="position:relative;display:inline-block;width:10px;height:10px;">` +
        line("position:absolute;left:0;top:4px;width:10px;height:1px;transform:rotate(45deg);") +
        line("position:absolute;left:0;top:4px;width:10px;height:1px;transform:rotate(-45deg);") +
        `</span>`
    ) +
    `</span>`
  );
}

/** Wraps a skin body in a window frame with a titlebar. `chrome` selects the
 *  macOS or Windows treatment; `titlebarBg`/`bodyBg` set the colours. */
export function windowFrame(opts: {
  title: string;
  titlebarBg: string;
  titlebarFg: string;
  bodyBg: string;
  width: number;
  body: string;
  showLights?: boolean;
  chrome?: WindowChrome;
}): string {
  const chrome = opts.chrome ?? DEFAULT_WINDOW_CHROME;

  if (chrome === "windows") {
    // Square corners, a tighter shadow, and the title left-aligned with the
    // caption buttons hard right — the three cues that read as "Windows"
    // rather than "macOS" at a glance.
    return `<div style="width:${opts.width}px;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,0.42);font-family:${SANS_STACK};border:1px solid rgba(255,255,255,0.06);">
  <div style="display:flex;align-items:center;background:${opts.titlebarBg};padding:0 0 0 12px;height:32px;">
    <span style="color:${opts.titlebarFg};font-size:12px;font-weight:400;letter-spacing:0.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.title)}</span>
    <span style="display:inline-block;margin-left:8px;padding:1px 5px;border-radius:3px;background:rgba(255,255,255,0.1);font-size:10px;font-family:${SANS_STACK};color:rgba(255,255,255,0.65);letter-spacing:0.04em;text-transform:uppercase;font-weight:500;">Simulated Capture</span>
    <span style="flex:1;"></span>
    ${captionButtons(opts.titlebarFg)}
  </div>
  <div style="background:${opts.bodyBg};">${opts.body}</div>
</div>`;
  }

  const lights = opts.showLights === false ? "" : trafficLights();
  return `<div style="width:${opts.width}px;border-radius:10px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.35);font-family:${SANS_STACK};">
  <div style="display:flex;align-items:center;gap:10px;background:${opts.titlebarBg};padding:9px 12px;">
    ${lights}
    <span style="flex:1;text-align:center;color:${opts.titlebarFg};font-size:12px;font-weight:500;letter-spacing:0.01em;">${esc(opts.title)}</span>
    <span style="display:inline-block;padding:1px 5px;border-radius:3px;background:rgba(255,255,255,0.1);font-size:10px;font-family:${SANS_STACK};color:rgba(255,255,255,0.65);letter-spacing:0.04em;text-transform:uppercase;font-weight:500;">Simulated Capture</span>
    ${opts.showLights === false ? "" : '<span style="width:12px;"></span>'}
  </div>
  <div style="background:${opts.bodyBg};">${opts.body}</div>
</div>`;
}

/**
 * Minimal Java syntax highlighter for the jadx decompiled pane — enough for
 * visual fidelity (keywords, types, annotations, strings, comments, numbers)
 * without pulling in highlight.js/shiki. Colors match jadx's dark theme.
 * Input is escaped as it is tokenized, so the output is safe to inject.
 */
const JAVA_KEYWORDS = new Set([
  "abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class", "const",
  "continue", "default", "do", "double", "else", "enum", "extends", "final", "finally", "float",
  "for", "goto", "if", "implements", "import", "instanceof", "int", "interface", "long", "native",
  "new", "package", "private", "protected", "public", "return", "short", "static", "strictfp",
  "super", "switch", "synchronized", "this", "throw", "throws", "transient", "try", "void",
  "volatile", "while", "var", "true", "false", "null"
]);

const JV = {
  keyword: "#cc7832",
  string: "#6a8759",
  comment: "#808080",
  number: "#6897bb",
  annotation: "#bbb529",
  type: "#a9b7c6",
  text: "#a9b7c6"
};

export function highlightJava(code: string): string {
  const out: string[] = [];
  // One combined tokenizer pass: comments, strings, annotations, numbers,
  // identifiers (keyword-checked), and everything else as plain text. Ordering
  // in the alternation matters — comments/strings must win over identifiers.
  const re =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[A-Za-z_]\w*)|(\b\d[\d_.xXa-fA-FlLdD]*\b)|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const [, comment, str, annotation, num, ident, ws, other] = m;
    if (comment !== undefined) out.push(`<span style="color:${JV.comment}">${esc(comment)}</span>`);
    else if (str !== undefined) out.push(`<span style="color:${JV.string}">${esc(str)}</span>`);
    else if (annotation !== undefined) out.push(`<span style="color:${JV.annotation}">${esc(annotation)}</span>`);
    else if (num !== undefined) out.push(`<span style="color:${JV.number}">${esc(num)}</span>`);
    else if (ident !== undefined) {
      const color = JAVA_KEYWORDS.has(ident)
        ? JV.keyword
        : /^[A-Z]/.test(ident)
          ? JV.type
          : JV.text;
      out.push(`<span style="color:${color}">${esc(ident)}</span>`);
    } else if (ws !== undefined) out.push(esc(ws));
    else out.push(esc(other));
  }
  return out.join("");
}
