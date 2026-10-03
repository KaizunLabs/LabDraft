import { describe, expect, it, vi } from "vitest";
import {
  defaultStudioTerminalStyle,
  isStudioTerminalStyle,
  loadStudioTerminalStyle,
  saveStudioTerminalStyle,
  STUDIO_TERMINAL_STYLES
} from "@/lib/code-studio-terminal";
import { isValidLanguageOrStack } from "@/lib/technologies";

describe("Code Studio terminal appearance", () => {
  it("offers five distinct, validated display styles", () => {
    expect(STUDIO_TERMINAL_STYLES.map((style) => style.value)).toEqual([
      "mac", "windows", "powershell", "vscode", "kali"
    ]);
    expect(STUDIO_TERMINAL_STYLES.every((style) => isStudioTerminalStyle(style.value))).toBe(true);
    expect(isStudioTerminalStyle("unknown")).toBe(false);
  });

  it("recommends matching chrome for Kali and PowerShell without changing the technology", () => {
    expect(defaultStudioTerminalStyle("Kali Linux Commands")).toBe("kali");
    expect(defaultStudioTerminalStyle("Python + Kali Linux Commands")).toBe("kali");
    expect(defaultStudioTerminalStyle("PowerShell")).toBe("powershell");
    expect(defaultStudioTerminalStyle("Python")).toBe("mac");
  });

  it("accepts the new language and Kali choices through the existing request contract", () => {
    for (const language of ["R", "Ruby", "Lua", "Kali Linux Commands"]) {
      expect(isValidLanguageOrStack(language)).toBe(true);
    }
    expect(isValidLanguageOrStack("Python + Kali Linux Commands")).toBe(true);
    expect(isValidLanguageOrStack("Kali Linux (unsupported)")).toBe(false);
  });

  it("persists a display choice locally and ignores invalid stored values", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    });
    try {
      expect(loadStudioTerminalStyle()).toBeNull();
      saveStudioTerminalStyle("windows");
      expect(loadStudioTerminalStyle()).toBe("windows");
      values.set("labdraft_code_studio_terminal_style", "invalid");
      expect(loadStudioTerminalStyle()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
