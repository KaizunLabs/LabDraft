/**
 * Validation + fallback derivation for ScreenshotSpec. Isomorphic (no browser
 * or node-only APIs) so the server generate route validates the model's output
 * with it, and the client render pipeline derives a fallback spec from the
 * same code. Lenient by design: a malformed `screenshot` is dropped (returns
 * null), never thrown, so a schema slip degrades to the terminal fallback
 * instead of failing the whole generation.
 */
import type {
  NmapPort,
  ScreenshotSpec,
  TerminalStep,
  WiresharkPacket
} from "@/lib/ai-types";

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : typeof v === "string" ? v : null;
}
function reqStr(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function parseNmapPorts(v: unknown): NmapPort[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ports: NmapPort[] = [];
  for (const item of v) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const port = num(r.port);
    if (port === null) continue;
    ports.push({
      port,
      state: reqStr(r.state) ?? "open",
      service: reqStr(r.service) ?? "",
      version: typeof r.version === "string" ? r.version.trim() : ""
    });
  }
  return ports.length > 0 ? ports : null;
}

function parseWiresharkPackets(v: unknown): WiresharkPacket[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const packets: WiresharkPacket[] = [];
  for (const item of v) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const no = num(r.no);
    if (no === null) continue;
    packets.push({
      no,
      time: reqStr(r.time) ?? "0.000000",
      src: reqStr(r.src) ?? "",
      dst: reqStr(r.dst) ?? "",
      proto: reqStr(r.proto) ?? "TCP",
      length: num(r.length) ?? 0,
      info: typeof r.info === "string" ? r.info.trim() : ""
    });
  }
  return packets.length > 0 ? packets : null;
}

/** Validates a raw `screenshot` object from model output into a ScreenshotSpec,
 *  or null when it doesn't hold together (caller falls back to the terminal
 *  skin derived from the step). */
export function parseScreenshotSpec(raw: unknown): ScreenshotSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const tool = typeof r.tool === "string" ? r.tool : "";

  switch (tool) {
    case "terminal": {
      const command = reqStr(r.command);
      if (!command) return null;
      const variant = r.variant === "linux" ? "linux" : "kali";
      return { tool: "terminal", variant, command, stdout: str(r.stdout) ?? "" };
    }
    case "nmap": {
      const target = reqStr(r.target);
      const ports = parseNmapPorts(r.ports);
      if (!target || !ports) return null;
      return {
        tool: "nmap",
        target,
        startedAt: reqStr(r.startedAt) ?? new Date().toISOString().slice(0, 16).replace("T", " "),
        elapsed: reqStr(r.elapsed) ?? "4.21 seconds",
        ports
      };
    }
    case "jadx": {
      const className = reqStr(r.className);
      const decompiledJava = str(r.decompiledJava);
      if (!className || !decompiledJava) return null;
      const packageTree = Array.isArray(r.packageTree)
        ? r.packageTree.filter((x): x is string => typeof x === "string")
        : [];
      return { tool: "jadx", className, packageTree, decompiledJava };
    }
    case "wireshark": {
      const packets = parseWiresharkPackets(r.packets);
      if (!packets) return null;
      return { tool: "wireshark", filter: reqStr(r.filter) ?? "ip", packets };
    }
    case "metasploit": {
      const command = reqStr(r.command);
      if (!command) return null;
      return { tool: "metasploit", command, output: str(r.output) ?? "" };
    }
    case "burp": {
      const requestRaw = str(r.requestRaw);
      const responseRaw = str(r.responseRaw);
      if (!requestRaw || !responseRaw) return null;
      return {
        tool: "burp",
        host: reqStr(r.host) ?? "example.com",
        method: reqStr(r.method) ?? "GET",
        path: reqStr(r.path) ?? "/",
        requestRaw,
        responseRaw
      };
    }
    default:
      return null;
  }
}

/** Fallback spec when a step has a screenshotHint but no (valid) structured
 *  `screenshot`: render a faithful terminal window from its command + output.
 *  The Kali/Linux variant is inferred from the resolved environment. */
export function deriveTerminalSpec(step: TerminalStep, environment: "linux" | "kali"): ScreenshotSpec {
  return {
    tool: "terminal",
    variant: environment === "linux" ? "linux" : "kali",
    command: step.command,
    stdout: step.observation
  };
}

/** The effective spec for a step's screenshot slot: its validated structured
 *  spec if present, else a terminal fallback. Returns null when the step has
 *  no screenshotHint (no slot at all). */
export function resolveStepScreenshotSpec(
  step: TerminalStep,
  environment: "linux" | "kali"
): ScreenshotSpec | null {
  if (!step.screenshotHint) return null;
  return step.screenshot ?? deriveTerminalSpec(step, environment);
}
