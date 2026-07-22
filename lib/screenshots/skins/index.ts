/**
 * Skin dispatch: maps a validated ScreenshotSpec to its faithful HTML replica.
 * Pure string building with no browser dependency, so it is unit-testable in
 * node and reused unchanged by the client-side html2canvas capture pipeline.
 */
import type { ScreenshotSpec } from "@/lib/ai-types";
import { renderNmapSkin } from "./nmap";
import { renderJadxSkin } from "./jadx";
import { renderWiresharkSkin } from "./wireshark";
import { renderBurpSkin } from "./burp";
import { renderMetasploitSkin, renderTerminalSkin } from "./terminal";

export function buildSkinHtml(spec: ScreenshotSpec): { html: string; width: number } {
  switch (spec.tool) {
    case "nmap":
      return renderNmapSkin(spec);
    case "jadx":
      return renderJadxSkin(spec);
    case "wireshark":
      return renderWiresharkSkin(spec);
    case "burp":
      return renderBurpSkin(spec);
    case "metasploit":
      return renderMetasploitSkin(spec);
    case "terminal":
    default:
      return renderTerminalSkin(spec);
  }
}
