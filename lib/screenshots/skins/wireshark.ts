/**
 * Wireshark skin — the three stacked panes of the real capture window: a
 * green display-filter bar, the colour-coded packet list (No./Time/Source/
 * Destination/Protocol/Length/Info with Wireshark's per-protocol row tints),
 * a packet-details tree, and a hex byte pane. Light theme, like the default.
 */
import type { WiresharkPacket } from "@/lib/ai-types";
import { esc, MONO_STACK, SANS_STACK } from "./shared";

/** Wireshark's default per-protocol row colouring (close approximations). */
function rowTint(proto: string): string {
  const p = (proto || "").toUpperCase();
  if (p.includes("HTTP")) return "#e4ffc7";
  if (p.includes("DNS")) return "#d6ecff";
  if (p.includes("TLS") || p.includes("SSL")) return "#c8ffc8";
  if (p.includes("TCP")) return "#e7e6ff";
  if (p.includes("UDP")) return "#daeeff";
  if (p.includes("ICMP")) return "#fce0ff";
  if (p.includes("ARP")) return "#fad9d5";
  return "#ffffff";
}

const COLS: { key: keyof WiresharkPacket; label: string; w: string; align?: string }[] = [
  { key: "no", label: "No.", w: "48px", align: "right" },
  { key: "time", label: "Time", w: "90px" },
  { key: "src", label: "Source", w: "130px" },
  { key: "dst", label: "Destination", w: "130px" },
  { key: "proto", label: "Protocol", w: "78px" },
  { key: "length", label: "Length", w: "60px", align: "right" },
  { key: "info", label: "Info", w: "auto" }
];

export function renderWiresharkSkin(opts: {
  filter: string;
  packets: WiresharkPacket[];
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 940;
  const packets = (opts.packets ?? []).slice(0, 12);
  const selected = packets[0];

  const headerCells = COLS.map(
    (c) =>
      `<div style="flex:${c.w === "auto" ? "1" : `0 0 ${c.w}`};padding:4px 8px;font-weight:600;border-right:1px solid #c7c7c7;text-align:${c.align ?? "left"};overflow:hidden;">${esc(c.label)}</div>`
  ).join("");

  const rows = packets
    .map((pk) => {
      const bg = rowTint(pk.proto);
      const cells = COLS.map(
        (c) =>
          `<div style="flex:${c.w === "auto" ? "1" : `0 0 ${c.w}`};padding:3px 8px;border-right:1px solid rgba(0,0,0,0.06);text-align:${c.align ?? "left"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(pk[c.key])}</div>`
      ).join("");
      return `<div style="display:flex;background:${bg};color:#1a1a1a;">${cells}</div>`;
    })
    .join("");

  const detail = selected
    ? `<div>▸ Frame ${esc(selected.no)}: ${esc(selected.length)} bytes on wire</div>
       <div>▾ Internet Protocol Version 4, Src: ${esc(selected.src)}, Dst: ${esc(selected.dst)}</div>
       <div style="padding-left:16px;color:#555;">Protocol: ${esc(selected.proto)}</div>
       <div>▸ ${esc(selected.proto)} — ${esc(selected.info)}</div>`
    : "<div>No packet selected</div>";

  const hex = `0000  45 00 00 3c 1c 46 40 00  40 06 b1 e6 c0 a8 01 05   E..&lt;.F@.@.......
0010  c0 a8 01 01 00 50 e3 8a  00 00 00 00 a0 02 72 10   .....P........r.
0020  fe 30 00 00 02 04 05 b4  04 02 08 0a 00 0c e1 f2   .0..............`;

  const body = `<div style="display:flex;flex-direction:column;height:520px;font-family:${SANS_STACK};font-size:12px;color:#1a1a1a;background:#f0f0f0;">
    <div style="display:flex;gap:14px;background:#e8e8e8;border-bottom:1px solid #c7c7c7;padding:5px 12px;">
      <span>File</span><span>Edit</span><span>View</span><span>Go</span><span>Capture</span><span>Analyze</span><span>Statistics</span>
    </div>
    <div style="padding:6px 10px;background:#e8e8e8;border-bottom:1px solid #c7c7c7;">
      <div style="display:flex;align-items:center;background:#e6ffe6;border:1px solid #7ac77a;border-radius:3px;padding:5px 10px;font-family:${MONO_STACK};font-size:12px;color:#1a1a1a;">
        <span style="color:#3a8a3a;margin-right:8px;">✎</span>${esc(opts.filter || "ip")}
      </div>
    </div>
    <div style="flex:0 0 46%;overflow:hidden;border-bottom:2px solid #c7c7c7;">
      <div style="display:flex;background:#dfdfdf;border-bottom:1px solid #c7c7c7;">${headerCells}</div>
      ${rows}
    </div>
    <div style="flex:1;overflow:hidden;background:#ffffff;border-bottom:2px solid #c7c7c7;padding:6px 10px;font-family:${MONO_STACK};font-size:11.5px;line-height:1.5;">${detail}</div>
    <div style="flex:0 0 22%;overflow:hidden;background:#ffffff;padding:6px 10px;font-family:${MONO_STACK};font-size:11.5px;line-height:1.5;color:#333;white-space:pre;">${hex}</div>
  </div>`;

  return {
    html: `<div style="width:${width}px;border-radius:8px;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,0.3);border:1px solid #bcbcbc;">${body}</div>`,
    width
  };
}
