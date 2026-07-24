"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

/**
 * Navbar search entry point: a trigger that looks like an input, plus the
 * global Ctrl/Cmd+K shortcut.
 *
 * The palette itself is a separate chunk loaded on first open (`ssr: false`)
 * — the search index, the fuzzy matcher and the dialog are all dead weight
 * for a visitor who never searches, and keeping them out of the initial
 * bundle is what makes this feature free on first paint.
 */
const GlobalSearchDialog = dynamic(() => import("@/components/GlobalSearchDialog"), { ssr: false });

function useCommandKey(onOpen: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      e.preventDefault();
      onOpen();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpen]);
}

export default function GlobalSearch({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsMac(/mac|iphone|ipad|ipod/i.test(window.navigator.userAgent));
  }, []);

  useCommandKey(() => setOpen(true));

  function close() {
    setOpen(false);
    // Return focus where the user left it — the shortcut can be pressed from
    // anywhere, in which case the trigger is the sensible landing spot.
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`nav-search-trigger ${className}`.trim()}
        aria-label="Search LabDraft"
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
      >
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0">
          <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span className="nav-search-trigger-label">Search</span>
        <span className="nav-search-trigger-kbd" aria-hidden>
          {isMac ? "⌘" : "Ctrl"} K
        </span>
      </button>
      {open ? <GlobalSearchDialog onClose={close} /> : null}
    </>
  );
}
