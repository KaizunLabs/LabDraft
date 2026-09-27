import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  EMPTY_SETTINGS,
  getUserSettings,
  readTerminalOsSetting
} from "@/lib/dashboard/settings";
import { DEFAULT_TERMINAL_OS } from "@/lib/ai-types";
import { EMPTY_BRANDING, mergeAccountBranding } from "@/lib/branding";
import {
  loadTerminalOsPreference,
  saveTerminalOsPreference,
  TERMINAL_OS_PREFERENCE_KEY
} from "@/lib/terminal-os-preference";

function settingsClient(data: unknown): SupabaseClient {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  return { from: vi.fn().mockReturnValue({ select }) } as unknown as SupabaseClient;
}

describe("account settings preferences", () => {
  it("reads the saved terminal figure style from the existing preferences JSON", async () => {
    const { settings, degraded } = await getUserSettings(
      settingsClient({
        institution_name: "Example Institute",
        roll_number: "CS-42",
        theme: "dark",
        preferences: { terminalOs: "windows", unrelatedPreference: true },
        institution_logo_path: null
      }),
      "user-id"
    );

    expect(degraded).toBe(false);
    expect(settings).toMatchObject({
      institutionName: "Example Institute",
      rollNumber: "CS-42",
      theme: "dark",
      terminalOs: "windows"
    });
  });

  it("falls back safely when stored preferences are missing or invalid", () => {
    expect(readTerminalOsSetting(null)).toBe(DEFAULT_TERMINAL_OS);
    expect(readTerminalOsSetting({ terminalOs: "linux" })).toBe(DEFAULT_TERMINAL_OS);
    expect(EMPTY_SETTINGS.terminalOs).toBe(DEFAULT_TERMINAL_OS);
  });

  it("copies saved institution and roll values into exports without clearing document options", () => {
    const branding = {
      ...EMPTY_BRANDING,
      includeCertificate: true,
      includeIndex: true,
      logoDataUrl: "data:image/png;base64,example"
    };

    expect(mergeAccountBranding(branding, "Example Institute", "CS-42")).toMatchObject({
      institution: "Example Institute",
      rollNo: "CS-42",
      includeCertificate: true,
      includeIndex: true,
      logoDataUrl: "data:image/png;base64,example"
    });
  });
});

describe("terminal figure browser preference", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists and restores the Windows/macOS choice without accepting unknown values", () => {
    expect(saveTerminalOsPreference("windows")).toBe(true);
    expect(store.get(TERMINAL_OS_PREFERENCE_KEY)).toBe("windows");
    expect(loadTerminalOsPreference()).toBe("windows");

    store.set(TERMINAL_OS_PREFERENCE_KEY, "paid-or-unknown");
    expect(loadTerminalOsPreference()).toBe(DEFAULT_TERMINAL_OS);
  });
});
