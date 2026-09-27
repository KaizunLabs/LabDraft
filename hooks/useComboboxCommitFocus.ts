"use client";

import { useCallback, useRef } from "react";

export type ComboboxFocusGate = {
  suppressNextFocus: boolean;
};

export function createComboboxFocusGate(): ComboboxFocusGate {
  return { suppressNextFocus: false };
}

/**
 * Returns whether a focus event should open the popup. A commit-triggered
 * refocus is consumed once; every later, genuine focus can open normally.
 */
export function consumeComboboxFocus(gate: ComboboxFocusGate): boolean {
  if (!gate.suppressNextFocus) return true;
  gate.suppressNextFocus = false;
  return false;
}

export function armComboboxCommitFocus(gate: ComboboxFocusGate): void {
  gate.suppressNextFocus = true;
}

export function clearComboboxCommitFocus(gate: ComboboxFocusGate): void {
  gate.suppressNextFocus = false;
}

/**
 * Keeps focus on a combobox after a pointer selection without immediately
 * reopening its popup through the input's normal onFocus behavior.
 */
export function useComboboxCommitFocus(inputRef: {
  current: HTMLInputElement | null;
}) {
  const gateRef = useRef<ComboboxFocusGate>(createComboboxFocusGate());

  const shouldOpenOnFocus = useCallback(
    () => consumeComboboxFocus(gateRef.current),
    []
  );

  const refocusAfterCommit = useCallback(() => {
    const input = inputRef.current;
    if (!input || document.activeElement === input) return;

    armComboboxCommitFocus(gateRef.current);
    input.focus();

    // If the browser did not emit focus synchronously, do not let a stale
    // suppression flag swallow the user's next real focus.
    queueMicrotask(() => clearComboboxCommitFocus(gateRef.current));
  }, [inputRef]);

  return { refocusAfterCommit, shouldOpenOnFocus };
}
