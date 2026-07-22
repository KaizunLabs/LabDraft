/**
 * nmap skin — the real `nmap -sV` report inside a Kali terminal window:
 * the "Starting Nmap ..." banner, "Nmap scan report for <target>", the
 * aligned PORT/STATE/SERVICE/VERSION table, and the "Nmap done:" footer with
 * timing. Rendered as a terminal so it reads as an actual scan session.
 */
import type { NmapPort } from "@/lib/ai-types";
import { esc, MONO_STACK, windowFrame } from "./shared";

const TERM_BG = "#14141f";
const PROMPT = "#5aa9e6";
const OUT = "#c8c8d0";
const OPEN = "#4be36b";

function pad(text: string, width: number): string {
  const s = String(text);
  return s.length >= width ? s : s + " ".repeat(width - s.length);
}

export function renderNmapSkin(opts: {
  target: string;
  startedAt: string;
  elapsed: string;
  ports: NmapPort[];
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 760;
  const ports = opts.ports ?? [];
  const upCount = 1;

  // Column widths mirror nmap's own alignment (PORT is left-padded to the
  // widest "NNNNN/tcp" entry, min 8).
  const portCol = Math.max(8, ...ports.map((p) => `${p.port}/tcp`.length + 1));
  const stateCol = 6;
  const svcCol = Math.max(12, ...ports.map((p) => (p.service ?? "").length + 1));

  const header =
    `<span style="color:${OUT};font-weight:700">` +
    esc(pad("PORT", portCol) + pad("STATE", stateCol) + pad("SERVICE", svcCol) + "VERSION") +
    `</span>`;

  const rows = ports
    .map((p) => {
      const portCell = esc(pad(`${p.port}/tcp`, portCol));
      const stateCell = `<span style="color:${OPEN}">${esc(pad(p.state || "open", stateCol))}</span>`;
      const svcCell = esc(pad(p.service || "", svcCol));
      const verCell = `<span style="color:#c9a26d">${esc(p.version || "")}</span>`;
      return `<div>${portCell}${stateCell}${svcCell}${verCell}</div>`;
    })
    .join("");

  const body = `<div style="font-family:${MONO_STACK};font-size:13px;line-height:1.55;color:${OUT};padding:14px 16px;">
    <div><span style="color:${PROMPT}">┌──(</span><span style="color:${OPEN};font-weight:700">kali㉿kali</span><span style="color:${PROMPT}">)-[</span><span style="color:#fff;font-weight:700">~</span><span style="color:${PROMPT}">]</span></div>
    <div><span style="color:${PROMPT}">└─</span><span style="color:${PROMPT};font-weight:700">$</span> <span style="color:#fff">nmap -sV ${esc(opts.target)}</span></div>
    <div style="margin-top:6px;white-space:pre-wrap;word-break:break-word;">Starting Nmap 7.94 ( https://nmap.org ) at ${esc(opts.startedAt)}</div>
    <div>Nmap scan report for <span style="color:#fff">${esc(opts.target)}</span></div>
    <div>Host is up (0.00042s latency).</div>
    <div style="height:8px;"></div>
    <div>${header}</div>
    ${rows}
    <div style="height:8px;"></div>
    <div>Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .</div>
    <div>Nmap done: 1 IP address (${upCount} host up) scanned in ${esc(opts.elapsed)}</div>
  </div>`;

  return {
    html: windowFrame({
      title: "kali@kali: ~ — nmap",
      titlebarBg: "#2b2b3a",
      titlebarFg: "#d7d7e0",
      bodyBg: TERM_BG,
      width,
      body
    }),
    width
  };
}
