/**
 * VS Code editor skin — the IDE analogue of the terminal skin, so a
 * non-terminal practical can carry a real "here is the code in the editor"
 * figure. Reproduces the Dark+ theme: activity bar, single open tab, the
 * line-number gutter, and an optional integrated-terminal panel underneath.
 *
 * Highlighting is a deliberately small generic tokenizer (keywords/strings/
 * comments/numbers) rather than a per-language grammar — the figure only has
 * to read as code at a glance, and one tokenizer covers every language the
 * app supports, including custom ones.
 */
import { esc, MONO_STACK, SANS_STACK, captionButtons } from "./shared";

const BG = "#1e1e1e";
const GUTTER_FG = "#858585";
const TAB_BAR_BG = "#252526";
const ACTIVITY_BG = "#333333";
const STATUS_BG = "#007acc";
const PANEL_BG = "#181818";

const DP = {
  keyword: "#569cd6",
  control: "#c586c0",
  string: "#ce9178",
  comment: "#6a9955",
  number: "#b5cea8",
  func: "#dcdcaa",
  type: "#4ec9b0",
  text: "#d4d4d4"
};

/** Cross-language keyword set. A word being a keyword in some other language
 *  only ever costs a slightly-off colour, never correctness. */
const KEYWORDS = new Set([
  "abstract","and","as","async","await","bool","boolean","break","case","catch","char","class",
  "const","continue","def","default","del","do","double","elif","else","end","enum","except",
  "export","extends","False","final","finally","float","fn","for","from","func","function","global",
  "goto","if","impl","implements","import","in","include","int","interface","is","lambda","let",
  "long","match","module","mut","namespace","new","nil","None","not","null","or","package","pass",
  "print","private","protected","public","raise","return","select","self","short","sizeof","static",
  "String","struct","super","switch","template","this","throw","throws","True","try","type","typedef",
  "union","unsigned","use","using","val","var","void","when","where","while","with","yield"
]);

/** Keywords that read as control flow — VS Code tints these differently. */
const CONTROL = new Set([
  "if","else","elif","for","while","return","break","continue","switch","case","try","catch",
  "except","finally","throw","raise","yield","await","match","do","when","pass"
]);

function highlight(code: string): string {
  const out: string[] = [];
  const re =
    /(\/\/[^\n]*|#[^\n]*|--[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?""")|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_.xXa-fA-F]*\b)|([A-Za-z_]\w*)(\s*\()|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const [, comment, str, num, callName, paren, ident, ws, other] = m;
    if (comment !== undefined) out.push(`<span style="color:${DP.comment}">${esc(comment)}</span>`);
    else if (str !== undefined) out.push(`<span style="color:${DP.string}">${esc(str)}</span>`);
    else if (num !== undefined) out.push(`<span style="color:${DP.number}">${esc(num)}</span>`);
    else if (callName !== undefined) {
      // An identifier immediately followed by "(" — a call or definition.
      const color = KEYWORDS.has(callName)
        ? CONTROL.has(callName)
          ? DP.control
          : DP.keyword
        : DP.func;
      out.push(`<span style="color:${color}">${esc(callName)}</span>${esc(paren ?? "")}`);
    } else if (ident !== undefined) {
      const color = KEYWORDS.has(ident)
        ? CONTROL.has(ident)
          ? DP.control
          : DP.keyword
        : /^[A-Z]/.test(ident)
          ? DP.type
          : DP.text;
      out.push(`<span style="color:${color}">${esc(ident)}</span>`);
    } else if (ws !== undefined) out.push(esc(ws));
    else out.push(esc(other));
  }
  return out.join("");
}

/** Icon square in the activity bar — a flat glyph, not a real codicon. */
function activityBar(): string {
  const item = (opacity: number, glyph: string) =>
    `<div style="height:36px;display:flex;align-items:center;justify-content:center;color:#ffffff;opacity:${opacity};font-size:15px;">${glyph}</div>`;
  return `<div style="width:44px;background:${ACTIVITY_BG};padding:6px 0;">
    ${item(1, "⧉")}${item(0.45, "⌕")}${item(0.45, "⑂")}${item(0.45, "▷")}${item(0.45, "⬚")}
  </div>`;
}

export function renderVsCodeSkin(opts: {
  filename: string;
  language: string;
  code: string;
  terminalOutput: string;
  width?: number;
  os?: "mac" | "windows";
}): { html: string; width: number } {
  const width = opts.width ?? 820;
  const lines = opts.code.replace(/\r\n/g, "\n").split("\n");
  // Trailing blank lines look like a rendering bug in a figure; drop them.
  while (lines.length > 1 && lines[lines.length - 1].trim() === "") lines.pop();

  const gutter = lines
    .map(
      (_, i) =>
        `<div style="height:19px;line-height:19px;text-align:right;padding-right:14px;color:${GUTTER_FG};">${i + 1}</div>`
    )
    .join("");
  const codeLines = lines
    .map(
      (line) =>
        `<div style="height:19px;line-height:19px;white-space:pre;">${line.trim() === "" ? "&nbsp;" : highlight(line)}</div>`
    )
    .join("");

  const panel = opts.terminalOutput.trim()
    ? `<div style="border-top:1px solid #2b2b2b;background:${PANEL_BG};">
        <div style="display:flex;gap:18px;padding:6px 14px 0;font-family:${SANS_STACK};font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#8a8a8a;">
          <span>Problems</span><span>Output</span><span>Debug Console</span>
          <span style="color:#e7e7e7;border-bottom:1px solid #e7e7e7;padding-bottom:4px;">Terminal</span>
        </div>
        <div style="font-family:${MONO_STACK};font-size:12.5px;line-height:1.5;color:#cccccc;padding:10px 14px 14px;white-space:pre-wrap;word-break:break-word;">${esc(
          opts.terminalOutput
        )}</div>
      </div>`
    : "";

  const langLabel = opts.language.trim() || "Plain Text";

  const chromeHeader =
    opts.os === "windows"
      ? `<div style="display:flex;align-items:center;background:${TAB_BAR_BG};padding:0 0 0 12px;height:35px;border-bottom:1px solid #1a1a1a;">
      <span style="flex:1;color:#a9a9a9;font-size:11.5px;">${esc(opts.filename)} — Visual Studio Code</span>
      ${captionButtons("#a9a9a9")}
    </div>`
      : `<div style="display:flex;align-items:center;background:${TAB_BAR_BG};padding:8px 12px;border-bottom:1px solid #1a1a1a;">
      <span style="display:inline-flex;gap:8px;margin-right:12px;">
        <span style="width:11px;height:11px;border-radius:50%;background:#ff5f57;"></span>
        <span style="width:11px;height:11px;border-radius:50%;background:#febc2e;"></span>
        <span style="width:11px;height:11px;border-radius:50%;background:#28c840;"></span>
      </span>
      <span style="flex:1;text-align:center;color:#a9a9a9;font-size:11.5px;">${esc(opts.filename)} — Visual Studio Code</span>
      <span style="width:60px;"></span>
    </div>`;

  const html = `<div style="width:${width}px;border-radius:8px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.4);font-family:${SANS_STACK};background:${BG};">
    ${chromeHeader}
    <div style="display:flex;">
      ${activityBar()}
      <div style="flex:1;min-width:0;">
        <div style="display:flex;background:${TAB_BAR_BG};">
          <div style="background:${BG};color:#ffffff;font-size:12px;padding:7px 16px;border-top:1px solid ${STATUS_BG};">${esc(
            opts.filename
          )}</div>
        </div>
        <div style="display:flex;background:${BG};padding:10px 0;min-height:120px;">
          <div style="font-family:${MONO_STACK};font-size:13px;width:52px;flex:none;">${gutter}</div>
          <div style="font-family:${MONO_STACK};font-size:13px;color:${DP.text};flex:1;min-width:0;overflow:hidden;padding-right:14px;">${codeLines}</div>
        </div>
        ${panel}
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;background:${STATUS_BG};color:#ffffff;font-size:11px;padding:3px 12px;">
      <span>⑂ main</span>
      <span>Ln ${lines.length}, Col 1 &nbsp;&nbsp; Spaces: 4 &nbsp;&nbsp; UTF-8 &nbsp;&nbsp; ${esc(langLabel)}</span>
    </div>
  </div>`;

  return { html, width };
}

/** Plain program-output console (an IDE Run panel) for practicals whose
 *  figure is simply what the program printed. */
export function renderConsoleSkin(opts: {
  title: string;
  command: string;
  stdout: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 720;
  const commandLine = opts.command.trim()
    ? `<div style="white-space:pre-wrap;word-break:break-word;"><span style="color:#4ec9b0">&gt;</span> <span style="color:#ffffff">${esc(
        opts.command
      )}</span></div>`
    : "";

  const html = `<div style="width:${width}px;border-radius:8px;overflow:hidden;box-shadow:0 10px 36px rgba(0,0,0,0.35);font-family:${SANS_STACK};background:${PANEL_BG};">
    <div style="display:flex;align-items:center;gap:18px;background:${TAB_BAR_BG};padding:7px 14px;font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#8a8a8a;">
      <span style="color:#e7e7e7;border-bottom:1px solid #e7e7e7;padding-bottom:4px;">${esc(opts.title)}</span>
      <span>Terminal</span><span>Problems</span>
    </div>
    <div style="font-family:${MONO_STACK};font-size:13px;line-height:1.55;color:#cccccc;padding:14px 16px;min-height:96px;">
      ${commandLine}
      <div style="white-space:pre-wrap;word-break:break-word;margin-top:${commandLine ? "4px" : "0"};">${esc(opts.stdout)}</div>
      <div style="margin-top:4px;"><span style="display:inline-block;width:8px;height:15px;background:#cccccc;vertical-align:text-bottom;"></span></div>
    </div>
  </div>`;

  return { html, width };
}
