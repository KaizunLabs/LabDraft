import { describe, expect, it } from "vitest";
import {
  armComboboxCommitFocus,
  clearComboboxCommitFocus,
  consumeComboboxFocus,
  createComboboxFocusGate
} from "@/hooks/useComboboxCommitFocus";

describe("combobox commit focus gate", () => {
  it("allows ordinary focus to open the popup", () => {
    const gate = createComboboxFocusGate();
    expect(consumeComboboxFocus(gate)).toBe(true);
  });

  it("suppresses exactly the first focus caused by a committed pointer selection", () => {
    const gate = createComboboxFocusGate();
    armComboboxCommitFocus(gate);

    expect(consumeComboboxFocus(gate)).toBe(false);
    expect(consumeComboboxFocus(gate)).toBe(true);
  });

  it("clears an unused suppression so a later genuine focus still opens", () => {
    const gate = createComboboxFocusGate();
    armComboboxCommitFocus(gate);
    clearComboboxCommitFocus(gate);

    expect(consumeComboboxFocus(gate)).toBe(true);
  });
});
