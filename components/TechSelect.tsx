"use client";

import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  ariaLabel: string;
  id?: string;
  className?: string;
};

/**
 * Single-select combobox for Code Studio's technology list — same trigger +
 * portal-panel pattern as GlassSelect (so it looks and behaves identically),
 * with a search input added since the technology list is long enough that
 * scanning it unfiltered isn't practical.
 */
export default function TechSelect({ value, onChange, options, ariaLabel, id, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const [renderPanel, setRenderPanel] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const updatePanelPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 6;
    setPanelStyle({
      position: "fixed",
      left: r.left,
      top: r.bottom + gap,
      minWidth: r.width,
      zIndex: 10050
    });
  }, []);

  useLayoutEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
  }, [open, updatePanelPosition]);

  useLayoutEffect(() => {
    if (!renderPanel) return;
    updatePanelPosition();
  }, [renderPanel, updatePanelPosition]);

  useLayoutEffect(() => {
    if (open) setRenderPanel(true);
  }, [open]);

  useEffect(() => {
    if (open) return;
    const t = window.setTimeout(() => setRenderPanel(false), 160);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => updatePanelPosition();
    const onResize = () => updatePanelPosition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    // Focus after the panel actually mounts in the portal.
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const onKeyDownTrigger = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((o) => !o);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onKeyDownSearch = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "Enter" && filtered.length > 0) {
      e.preventDefault();
      onChange(filtered[0]);
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const panel = mounted && renderPanel ? (
    <div
      ref={panelRef}
      role="listbox"
      id={id ? `${id}-listbox` : undefined}
      aria-label={ariaLabel}
      style={panelStyle}
      className={`glass-select-panel origin-top overflow-hidden p-1.5 transition-[opacity,transform] duration-150 ease-out will-change-[opacity,transform] ${
        open ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
      }`}
    >
      <input
        ref={searchRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDownSearch}
        placeholder="Search technologies..."
        className="input-ld mb-1.5 !py-2 text-sm"
        aria-label={`Search ${ariaLabel.toLowerCase()}`}
      />
      <div className="max-h-64 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-3.5 py-2.5 text-sm text-ld-muted">No matches.</p>
        ) : (
          filtered.map((opt) => {
            const isSel = opt === value;
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={isSel}
                className="glass-select-option flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm transition-all duration-150 ease-out"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span>{opt}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id ? `${id}-listbox` : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKeyDownTrigger}
        className="input-ld flex w-full items-center justify-between gap-3 text-left font-sans outline-none"
      >
        <span className="min-w-0 truncate text-[15px] font-medium">{value}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden
          className="shrink-0 text-ld-muted transition-transform duration-150 ease-out"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
