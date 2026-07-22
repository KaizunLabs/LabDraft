/**
 * jadx-gui skin — the tool's real three-region dark layout: a menu/tool bar,
 * a left package/class tree, and the main decompiled-Java pane with syntax
 * highlighting and a tab strip. Colours follow jadx's default dark theme.
 */
import { esc, highlightJava, MONO_STACK, SANS_STACK } from "./shared";

const CHROME = "#3c3f41";
const CHROME_DK = "#2b2b2b";
const EDITOR_BG = "#2b2b2b";
const BORDER = "#555555";
const TREE_BG = "#3c3f41";
const TEXT = "#bbbbbb";
const TAB_ACTIVE = "#4e5254";

function treeRow(label: string, depth: number, glyph: string, glyphColor: string, muted = false): string {
  return `<div style="padding:2px 0 2px ${8 + depth * 14}px;color:${muted ? "#8a8a8a" : TEXT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
    <span style="color:${glyphColor};font-weight:700;margin-right:6px;">${glyph}</span>${esc(label)}</div>`;
}

export function renderJadxSkin(opts: {
  className: string;
  packageTree: string[];
  decompiledJava: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 900;
  const treeItems = (opts.packageTree ?? []).slice(0, 14);

  // The tree shows the package chain as folders, then the classes. Entries
  // ending in ".java"/class-like names render as class leaves.
  const tree = treeItems
    .map((entry, i) => {
      const isClass = /\.(java|class)$|^[A-Z]/.test(entry.split("/").pop() ?? entry);
      const depth = Math.min(4, (entry.match(/\./g)?.length ?? 0) + (i === 0 ? 0 : 1));
      return isClass
        ? treeRow(entry, depth, "C", "#f0a732")
        : treeRow(entry, depth, "▸", "#9aa0a6", true);
    })
    .join("");

  const lines = opts.decompiledJava.replace(/\r\n/g, "\n").split("\n");
  const gutter = lines
    .map((_, i) => `<div>${i + 1}</div>`)
    .join("");
  const codeHtml = lines
    .map((line) => `<div style="white-space:pre;min-height:19px;">${highlightJava(line) || "&nbsp;"}</div>`)
    .join("");

  const tabName = (opts.className.split(".").pop() || opts.className) + ".java";

  const body = `<div style="display:flex;flex-direction:column;height:520px;font-family:${SANS_STACK};color:${TEXT};">
    <div style="display:flex;gap:16px;background:${CHROME};border-bottom:1px solid ${BORDER};padding:5px 12px;font-size:12px;">
      <span>File</span><span>View</span><span>Navigation</span><span>Tools</span><span>Help</span>
    </div>
    <div style="display:flex;gap:6px;background:${CHROME};border-bottom:1px solid ${BORDER};padding:5px 12px;font-size:12px;color:#9aa0a6;">
      <span>↩</span><span>↪</span><span style="opacity:.4">|</span><span>🔍 Search</span><span style="opacity:.4">|</span><span>Decompile</span>
    </div>
    <div style="display:flex;flex:1;min-height:0;">
      <div style="width:${Math.round(width * 0.3)}px;background:${TREE_BG};border-right:1px solid ${BORDER};overflow:hidden;font-size:12.5px;">
        <div style="padding:6px 8px;color:#9aa0a6;border-bottom:1px solid ${BORDER};font-weight:600;">Application</div>
        ${tree}
      </div>
      <div style="flex:1;display:flex;flex-direction:column;min-width:0;background:${EDITOR_BG};">
        <div style="display:flex;background:${CHROME_DK};border-bottom:1px solid ${BORDER};font-size:12.5px;">
          <div style="padding:6px 14px;background:${TAB_ACTIVE};color:#fff;border-right:1px solid ${BORDER};">${esc(tabName)}</div>
        </div>
        <div style="display:flex;flex:1;min-height:0;overflow:hidden;font-family:${MONO_STACK};font-size:12.5px;line-height:19px;">
          <div style="padding:8px 8px 8px 12px;color:#606366;text-align:right;background:${EDITOR_BG};user-select:none;">${gutter}</div>
          <div style="padding:8px 12px;color:#a9b7c6;overflow:hidden;flex:1;">${codeHtml}</div>
        </div>
      </div>
    </div>
    <div style="background:${CHROME};border-top:1px solid ${BORDER};padding:4px 12px;font-size:11.5px;color:#9aa0a6;">${esc(opts.className)}</div>
  </div>`;

  return {
    html: `<div style="width:${width}px;border-radius:10px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.4);border:1px solid ${BORDER};">${body}</div>`,
    width
  };
}
