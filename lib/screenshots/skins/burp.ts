/**
 * Burp Suite skin — the top tool tab bar (Proxy/Intruder/Repeater/...), the
 * Repeater request/response split panes, and Burp's dark chrome with its
 * orange accent. Request/response bodies are the model's raw HTTP text.
 */
import { esc, MONO_STACK, SANS_STACK } from "./shared";

const CHROME = "#2b2b2b";
const CHROME_DK = "#1f1f1f";
const PANE_BG = "#252525";
const BORDER = "#3c3c3c";
const ORANGE = "#ff6633";
const TEXT = "#cfcfcf";

const TABS = ["Dashboard", "Target", "Proxy", "Intruder", "Repeater", "Sequencer", "Decoder", "Comparer"];

function pane(title: string, raw: string): string {
  return `<div style="flex:1;display:flex;flex-direction:column;min-width:0;border:1px solid ${BORDER};border-radius:4px;overflow:hidden;">
    <div style="background:${CHROME_DK};color:${TEXT};padding:5px 10px;font-size:12px;border-bottom:1px solid ${BORDER};">${esc(title)}</div>
    <div style="flex:1;background:${PANE_BG};color:#d4d4d4;font-family:${MONO_STACK};font-size:12px;line-height:1.5;padding:8px 10px;white-space:pre-wrap;word-break:break-word;overflow:hidden;">${esc(raw)}</div>
  </div>`;
}

export function renderBurpSkin(opts: {
  host: string;
  method: string;
  path: string;
  requestRaw: string;
  responseRaw: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 940;

  const tabs = TABS.map((t) => {
    const active = t === "Repeater";
    return `<div style="padding:6px 14px;font-size:12.5px;color:${active ? "#fff" : "#b0b0b0"};border-bottom:2px solid ${active ? ORANGE : "transparent"};">${esc(t)}</div>`;
  }).join("");

  const body = `<div style="display:flex;flex-direction:column;height:500px;font-family:${SANS_STACK};background:${CHROME};">
    <div style="display:flex;align-items:center;background:${CHROME_DK};padding:0 8px;">
      <span style="color:${ORANGE};font-weight:700;font-size:13px;padding:8px 12px 8px 4px;">Burp Suite</span>
      ${tabs}
    </div>
    <div style="display:flex;align-items:center;gap:8px;background:${CHROME};border-bottom:1px solid ${BORDER};padding:6px 12px;font-size:12px;color:${TEXT};">
      <span style="background:${ORANGE};color:#fff;border-radius:3px;padding:3px 12px;font-weight:600;">Send</span>
      <span style="color:#8a8a8a;">Target:</span>
      <span>https://${esc(opts.host)}</span>
      <span style="margin-left:auto;color:#8a8a8a;">${esc(opts.method)} ${esc(opts.path)}</span>
    </div>
    <div style="display:flex;flex:1;gap:8px;padding:8px;min-height:0;">
      ${pane("Request", opts.requestRaw)}
      ${pane("Response", opts.responseRaw)}
    </div>
  </div>`;

  return {
    html: `<div style="width:${width}px;border-radius:8px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.4);border:1px solid ${BORDER};">${body}</div>`,
    width
  };
}
