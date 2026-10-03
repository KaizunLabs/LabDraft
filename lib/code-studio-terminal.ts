/** Code Studio window styles affect presentation only, never execution or AI prompts. */
export const STUDIO_TERMINAL_STYLES = [
  { value: "mac", label: "macOS Terminal", title: "Terminal" },
  { value: "windows", label: "Windows Terminal", title: "Windows Terminal" },
  { value: "powershell", label: "PowerShell", title: "PowerShell" },
  { value: "vscode", label: "VS Code Terminal", title: "Terminal" },
  { value: "kali", label: "Kali Linux Terminal", title: "kali@kali: ~" }
] as const;

export type StudioTerminalStyle = (typeof STUDIO_TERMINAL_STYLES)[number]["value"];

const STORAGE_KEY = "labdraft_code_studio_terminal_style";

export function isStudioTerminalStyle(value: unknown): value is StudioTerminalStyle {
  return STUDIO_TERMINAL_STYLES.some((style) => style.value === value);
}

export function defaultStudioTerminalStyle(language: string): StudioTerminalStyle {
  if (language.includes("Kali Linux Commands")) return "kali";
  if (language.includes("PowerShell")) return "powershell";
  return "mac";
}

export function loadStudioTerminalStyle(): StudioTerminalStyle | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isStudioTerminalStyle(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveStudioTerminalStyle(style: StudioTerminalStyle): void {
  try {
    localStorage.setItem(STORAGE_KEY, style);
  } catch {
    // The current selection still works when browser storage is unavailable.
  }
}
