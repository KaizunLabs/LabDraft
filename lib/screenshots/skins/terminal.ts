/**
 * Kali / generic-Linux terminal skin. Reproduces the real Kali zsh prompt
 * (┌──(kali㉿kali)-[~] / └─$) and the generic Linux prompt (user@host:~$)
 * with the tools' actual prompt colouring, on a dark terminal window with a
 * blinking block cursor. Also the fallback skin for any screenshot step
 * without richer tool-native data.
 */
import { esc, MONO_STACK, windowFrame, type WindowChrome } from "./shared";

const TERM_BG = "#14141f";
const KALI_PROMPT = "#5aa9e6";
const KALI_USER = "#4be36b";
const LINUX_USER = "#4be36b";
const LINUX_PATH = "#5aa9e6";
const OUT_FG = "#c8c8d0";

/**
 * Windows Terminal's own palette, kept together rather than scattered inline.
 *
 * The body is Windows Terminal's default dark background (#0C0C0C, noticeably
 * flatter and blacker than the Linux window's slightly blue #14141f), the
 * titlebar is the Windows 11 dark caption grey, and the prompt yellow is the
 * PowerShell console's own.
 */
const WIN = {
  bg: "#0c0c0c",
  titlebarBg: "#2b2b2b",
  titlebarFg: "#d4d4d4",
  prompt: "#ccc934",
  path: "#d4d4d4",
  out: "#cccccc"
} as const;

/** PowerShell's `PS C:\\Users\\Student>` prompt. */
function windowsPromptLine(command: string): string {
  return (
    `<div style="white-space:pre-wrap;word-break:break-word;">` +
    `<span style="color:${WIN.prompt}">PS </span>` +
    `<span style="color:${WIN.path}">C:\\Users\\Student</span>` +
    `<span style="color:${WIN.prompt}">&gt;</span> ` +
    `<span style="color:#ffffff">${esc(command)}</span></div>`
  );
}

function kaliPrompt(command: string): string {
  return (
    `<div style="white-space:pre-wrap;word-break:break-word;">` +
    `<span style="color:${KALI_PROMPT}">┌──(</span>` +
    `<span style="color:${KALI_USER};font-weight:700">kali㉿kali</span>` +
    `<span style="color:${KALI_PROMPT}">)-[</span>` +
    `<span style="color:#ffffff;font-weight:700">~</span>` +
    `<span style="color:${KALI_PROMPT}">]</span></div>` +
    `<div style="white-space:pre-wrap;word-break:break-word;">` +
    `<span style="color:${KALI_PROMPT}">└─</span>` +
    `<span style="color:${KALI_PROMPT};font-weight:700">$</span> ` +
    `<span style="color:#ffffff">${esc(command)}</span></div>`
  );
}

function linuxPrompt(command: string): string {
  return (
    `<div style="white-space:pre-wrap;word-break:break-word;">` +
    `<span style="color:${LINUX_USER};font-weight:700">user@host</span>` +
    `<span style="color:#ffffff">:</span>` +
    `<span style="color:${LINUX_PATH};font-weight:700">~</span>` +
    `<span style="color:#ffffff">$</span> ` +
    `<span style="color:#ffffff">${esc(command)}</span></div>`
  );
}

/**
 * Renders a terminal window for one command + its stdout.
 *
 * `os` selects the window chrome AND the shell being imitated, because the two
 * always travel together — a Windows caption bar over a Kali zsh prompt would
 * be incoherent. On "windows" the frame is squared with caption buttons right
 * (see windowFrame) and the session is PowerShell; otherwise it is the
 * existing macOS-framed Kali/Linux window, unchanged.
 */
export function renderTerminalSkin(opts: {
  variant: "kali" | "linux";
  command: string;
  stdout: string;
  width?: number;
  os?: WindowChrome;
}): { html: string; width: number } {
  const width = opts.width ?? 720;
  const os: WindowChrome = opts.os ?? "mac";

  if (os === "windows") {
    const body = `<div style="font-family:${MONO_STACK};font-size:13px;line-height:1.5;color:${WIN.out};padding:12px 14px;min-height:120px;">
    ${windowsPromptLine(opts.command)}
    <div style="white-space:pre-wrap;word-break:break-word;color:${WIN.out};margin-top:2px;">${esc(opts.stdout)}</div>
    <div style="margin-top:2px;"><span style="color:${WIN.prompt}">PS </span><span style="color:${WIN.path}">C:\\Users\\Student</span><span style="color:${WIN.prompt}">&gt;</span> <span style="display:inline-block;width:8px;height:15px;background:${WIN.out};vertical-align:text-bottom;"></span></div>
  </div>`;

    return {
      html: windowFrame({
        title: "Windows PowerShell",
        titlebarBg: WIN.titlebarBg,
        titlebarFg: WIN.titlebarFg,
        bodyBg: WIN.bg,
        width,
        body,
        chrome: "windows"
      }),
      width
    };
  }

  const prompt = opts.variant === "kali" ? kaliPrompt(opts.command) : linuxPrompt(opts.command);
  const title = opts.variant === "kali" ? "kali@kali: ~" : "user@host: ~";

  const body = `<div style="font-family:${MONO_STACK};font-size:13px;line-height:1.55;color:${OUT_FG};padding:14px 16px;min-height:120px;">
    ${prompt}
    <div style="white-space:pre-wrap;word-break:break-word;color:${OUT_FG};margin-top:2px;">${esc(opts.stdout)}</div>
    <div style="margin-top:2px;">${opts.variant === "kali" ? `<span style="color:${KALI_PROMPT}">└─</span><span style="color:${KALI_PROMPT};font-weight:700">$</span> ` : `<span style="color:${LINUX_USER};font-weight:700">user@host</span><span style="color:#fff">:</span><span style="color:${LINUX_PATH};font-weight:700">~</span><span style="color:#fff">$</span> `}<span style="display:inline-block;width:8px;height:15px;background:${OUT_FG};vertical-align:text-bottom;"></span></div>
  </div>`;

  return {
    html: windowFrame({
      title,
      titlebarBg: "#2b2b3a",
      titlebarFg: "#d7d7e0",
      bodyBg: TERM_BG,
      width,
      body
    }),
    width
  };
}

/** Metasploit console — a terminal window whose body is the msf6 banner-less
 *  prompt sequence. Reuses the terminal chrome with msf-specific prompt. */
export function renderMetasploitSkin(opts: {
  command: string;
  output: string;
  width?: number;
}): { html: string; width: number } {
  const width = opts.width ?? 760;
  const body = `<div style="font-family:${MONO_STACK};font-size:13px;line-height:1.55;color:${OUT_FG};padding:14px 16px;min-height:120px;">
    <div style="white-space:pre-wrap;word-break:break-word;"><span style="color:#e05561;font-weight:700">msf6</span> <span style="color:#5aa9e6">></span> <span style="color:#ffffff">${esc(opts.command)}</span></div>
    <div style="white-space:pre-wrap;word-break:break-word;color:${OUT_FG};margin-top:2px;">${esc(opts.output)}</div>
    <div style="margin-top:2px;"><span style="color:#e05561;font-weight:700">msf6</span> <span style="color:#5aa9e6">></span> <span style="display:inline-block;width:8px;height:15px;background:${OUT_FG};vertical-align:text-bottom;"></span></div>
  </div>`;
  return {
    html: windowFrame({
      title: "Metasploit Framework Console",
      titlebarBg: "#2b2b3a",
      titlebarFg: "#d7d7e0",
      bodyBg: TERM_BG,
      width,
      body
    }),
    width
  };
}
