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

/** Wraps a skin body in a window frame with a titlebar. `accent` tints the
 *  titlebar text; `bg`/`titlebarBg` set the window and bar colors. */
export function windowFrame(opts: {
  title: string;
  titlebarBg: string;
  titlebarFg: string;
  bodyBg: string;
  width: number;
  body: string;
  showLights?: boolean;
}): string {
  const lights = opts.showLights === false ? "" : trafficLights();
  return `<div style="width:${opts.width}px;border-radius:10px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.35);font-family:${SANS_STACK};">
  <div style="display:flex;align-items:center;gap:10px;background:${opts.titlebarBg};padding:9px 12px;">
    ${lights}
    <span style="flex:1;text-align:center;color:${opts.titlebarFg};font-size:12px;font-weight:500;letter-spacing:0.01em;">${esc(opts.title)}</span>
    ${opts.showLights === false ? "" : '<span style="width:56px;"></span>'}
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
