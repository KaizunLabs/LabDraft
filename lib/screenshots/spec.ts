/**
 * Validation + fallback derivation for ScreenshotSpec. Isomorphic (no browser
 * or node-only APIs) so the server generate route validates the model's output
 * with it, and the client render pipeline derives a fallback spec from the
 * same code. Lenient by design: a malformed `screenshot` is dropped (returns
 * null), never thrown, so a schema slip degrades to the terminal fallback
 * instead of failing the whole generation.
 */
import {
  GUI_APPS,
  isTerminalEnvironment,
  isTerminalOs,
  MAX_FIGURES_PER_PRACTICAL,
  PRACTICAL_SECTIONS,
  type GuiApp,
  type TerminalOs,
  type NmapPort,
  type PracticalFigure,
  type PracticalSection,
  type ResolvedPracticalEnvironment,
  type ScreenshotSpec,
  type TerminalStep,
  type WiresharkPacket
} from "@/lib/ai-types";
import { normalizeFigureCaption } from "@/lib/export-text";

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

function parseTableRows(v: unknown, columnCount: number): string[][] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const rows: string[][] = [];
  for (const item of v) {
    if (!Array.isArray(item)) continue;
    // Normalize ragged rows to the header width so the skin never renders a
    // torn table: short rows are padded, long ones truncated.
    const cells: string[] = [];
    for (let i = 0; i < columnCount; i++) {
      const cell = item[i];
      cells.push(typeof cell === "string" ? cell.trim() : typeof cell === "number" ? String(cell) : "");
    }
    rows.push(cells);
  }
  return rows.length > 0 ? rows : null;
}

/** Elements that can execute script or pull in remote content. Stripped whole
 *  (tag plus contents) before a model-authored diagram is mounted. */
const SVG_FORBIDDEN_TAGS = ["script", "foreignObject", "iframe", "image", "use", "a", "animate", "set", "handler"];

/**
 * Reduces model-authored SVG to inert drawing markup.
 *
 * The diagram skin mounts this into the live document so html2canvas can
 * rasterize it, which makes the markup a genuine XSS sink: SVG can carry
 * <script>, event-handler attributes, and javascript: / external URLs. This is
 * a strict allowlist-shaped strip rather than a parser — it runs identically
 * on the server (route validation) and the client (render), and anything it
 * cannot make safe returns null so the figure is simply dropped.
 */
export function sanitizeDiagramSvg(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let svg = raw.trim();
  if (!svg) return null;

  // Must be a single <svg> root; anything else isn't a diagram.
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) return null;
  if (!/\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+[\d.]+\s+[\d.]+\s*["']/i.test(svg)) return null;

  // Comments and CDATA first — they can hide the patterns matched below.
  svg = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");

  for (const tag of SVG_FORBIDDEN_TAGS) {
    svg = svg.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), "");
    svg = svg.replace(new RegExp(`<${tag}\\b[^>]*/?>`, "gi"), "");
  }

  // Event handlers (onload=, onclick=, ...) in either quoting style or bare.
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // Any attribute whose value reaches outside the document.
  svg = svg.replace(
    /\s(?:href|xlink:href|src|from|to|values|style)\s*=\s*(?:"[^"]*(?:javascript:|data:text\/html|url\s*\()[^"]*"|'[^']*(?:javascript:|data:text\/html|url\s*\()[^']*')/gi,
    ""
  );

  // If anything script-ish survived the passes above, refuse the figure
  // outright rather than mounting markup we no longer fully understand.
  if (/<script|javascript:|on[a-z]+\s*=/i.test(svg)) return null;
  // A diagram with no drawing primitives left isn't worth a slot.
  if (!/<(path|rect|circle|line|polyline|polygon|ellipse|text|g|defs|marker)\b/i.test(svg)) return null;

  return svg;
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
      // `os` is optional and only honoured when valid: a model that emits
      // nothing (or nonsense) leaves it undefined, which renders as the
      // historical macOS chrome. The USER's choice is applied downstream by
      // withTerminalOs, so it wins over whatever the model happened to say.
      const os = isTerminalOs(r.os) ? r.os : undefined;
      const environment = isTerminalEnvironment(r.environment as ResolvedPracticalEnvironment)
        ? r.environment as Exclude<ResolvedPracticalEnvironment, "ide"> : undefined;
      return { tool: "terminal", variant, command, stdout: str(r.stdout) ?? "", os, ...(environment ? { environment } : {}) };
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
    case "vscode": {
      const code = str(r.code);
      if (!code || !code.trim()) return null;
      return {
        tool: "vscode",
        filename: reqStr(r.filename) ?? "main.txt",
        language: reqStr(r.language) ?? "",
        code,
        terminalOutput: str(r.terminalOutput) ?? ""
      };
    }
    case "console": {
      const stdout = str(r.stdout);
      if (stdout === null || !stdout.trim()) return null;
      return {
        tool: "console",
        title: reqStr(r.title) ?? "Output",
        command: reqStr(r.command) ?? "",
        stdout
      };
    }
    case "table": {
      const columns = Array.isArray(r.columns)
        ? r.columns.filter((c): c is string => typeof c === "string" && c.trim() !== "").map((c) => c.trim())
        : [];
      if (columns.length === 0) return null;
      const rows = parseTableRows(r.rows, columns.length);
      if (!rows) return null;
      return { tool: "table", title: reqStr(r.title) ?? "", columns, rows };
    }
    case "diagram": {
      const svg = sanitizeDiagramSvg(r.svg);
      if (!svg) return null;
      return { tool: "diagram", title: reqStr(r.title) ?? "", svg };
    }
    case "gui": {
      // Same sanitizer as `diagram`: the contents are model-authored SVG and
      // are mounted live, so they get the identical strict treatment.
      const svg = sanitizeDiagramSvg(r.svg);
      if (!svg) return null;
      const app = (GUI_APPS as readonly string[]).includes(String(r.app)) ? (r.app as GuiApp) : "generic";
      return { tool: "gui", title: reqStr(r.title) ?? "Application", app, svg };
    }
    default:
      return null;
  }
}

/**
 * Validates the model's section-anchored `figures` array. Every entry must
 * name a real section and carry a spec that survives parseScreenshotSpec;
 * anything else is dropped individually, so one bad figure never costs the
 * others (or the practical). Capped at MAX_FIGURES_PER_PRACTICAL.
 */
export function parseFigures(raw: unknown): PracticalFigure[] {
  if (!Array.isArray(raw)) return [];
  const figures: PracticalFigure[] = [];
  for (const item of raw) {
    if (figures.length >= MAX_FIGURES_PER_PRACTICAL) break;
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const section = typeof r.section === "string" ? r.section.trim().toLowerCase() : "";
    if (!(PRACTICAL_SECTIONS as readonly string[]).includes(section)) continue;
    const spec = parseScreenshotSpec(r.spec ?? r.screenshot);
    if (!spec) continue;
    const caption = reqStr(r.caption);
    if (!caption) continue;
    figures.push({ section: section as PracticalSection, caption: normalizeFigureCaption(caption), spec });
  }
  return figures;
}

/** Fallback spec when a step has a screenshotHint but no (valid) structured
 *  `screenshot`: render a faithful terminal window from its command + output.
 *  The Kali/Linux variant is inferred from the resolved environment. */
export function deriveTerminalSpec(
  step: TerminalStep,
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  os?: TerminalOs
): ScreenshotSpec {
  return {
    tool: "terminal",
    variant: environment === "kali" ? "kali" : "linux",
    environment,
    command: step.command,
    stdout: step.observation,
    os
  };
}

/**
 * Applies the user's chosen desktop to a terminal spec.
 *
 * Terminal and VS Code skins both have explicit Windows/macOS treatments.
 * Tool-native captures pass through untouched because adding an arbitrary
 * desktop frame to nmap, jadx, or Wireshark would assert something the user
 * never chose.
 *
 * The user's choice deliberately overrides any `os` the model emitted: the
 * dropdown is an explicit statement about the machine the student is running
 * on, and the model has no way to know that.
 */
export function withTerminalOs(spec: ScreenshotSpec, os: TerminalOs | undefined): ScreenshotSpec {
  if (!os || (spec.tool !== "terminal" && spec.tool !== "vscode")) return spec;
  return { ...spec, os };
}

/** The effective spec for a step's screenshot slot: its validated structured
 *  spec if present, else a terminal fallback. Returns null when the step has
 *  no screenshotHint (no slot at all). */
export function resolveStepScreenshotSpec(
  step: TerminalStep,
  environment: Exclude<ResolvedPracticalEnvironment, "ide">,
  os?: TerminalOs
): ScreenshotSpec | null {
  if (!step.screenshotHint) return null;
  const spec = step.screenshot ?? deriveTerminalSpec(step, environment, os);
  return withTerminalOs(spec.tool === "terminal" ? { ...spec, environment } : spec, os);
}
