"use client";

import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from "react";

type Props = {
  value: string[];
  onChange: (value: string[]) => void;
  options: readonly string[];
  ariaLabel: string;
  id?: string;
  className?: string;
  min?: number;
  max?: number;
};

/**
 * Multi-select combobox for Technology Stack mode: selected technologies
 * render as removable chips inside the trigger; opening the panel offers a
 * search box over the remaining (not-yet-selected) options, so duplicates
 * are structurally impossible. Shares GlassSelect/TechSelect's portal +
 * fixed-position panel so it matches their look and never gets clipped by
 * an ancestor's overflow.
 */
export default function TechMultiSelect({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  className = "",
  min = 2,
  max = 4
}: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const [renderPanel, setRenderPanel] = useState(false);

  const atMax = value.length >= max;

  const available = useMemo(
    () => options.filter((o) => !value.includes(o)),
    [options, value]
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return available;
    return available.filter((o) => o.toLowerCase().includes(q));
  }, [available, query]);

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
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  // Auto-close once the cap is reached — nothing left to add.
  useEffect(() => {
    if (atMax) setOpen(false);
  }, [atMax]);

  function addTech(tech: string) {
    if (atMax || value.includes(tech)) return;
    onChange([...value, tech]);
  }

  function removeTech(tech: string) {
    onChange(value.filter((v) => v !== tech));
  }

  const panel = mounted && renderPanel && !atMax ? (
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
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          } else if (e.key === "Enter" && filtered.length > 0) {
            e.preventDefault();
            addTech(filtered[0]);
            setQuery("");
          }
        }}
        placeholder="Search technologies..."
        className="input-ld mb-1.5 !py-2 text-sm"
        aria-label={`Search ${ariaLabel.toLowerCase()}`}
      />
      <div className="max-h-64 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-3.5 py-2.5 text-sm text-ld-muted">No matches.</p>
        ) : (
          filtered.map((opt) => (
            <button
              key={opt}
              type="button"
              role="option"
              aria-selected={false}
              className="glass-select-option flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm transition-all duration-150 ease-out"
              onClick={() => addTech(opt)}
            >
              <span>{opt}</span>
            </button>
          ))
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`relative ${className}`}>
      <div
        ref={triggerRef}
        id={id}
        role="group"
        aria-label={ariaLabel}
        onClick={() => {
          if (!atMax) setOpen((o) => !o);
        }}
        className="input-ld flex w-full flex-wrap items-center gap-2 text-left font-sans"
      >
        {value.length === 0 ? (
          <span className="text-[15px] text-ld-muted">Select 2–4 technologies...</span>
        ) : (
          value.map((tech) => (
            <span
              key={tech}
              className="tech-chip"
              onClick={(e) => e.stopPropagation()}
            >
              {tech}
              <button
                type="button"
                aria-label={`Remove ${tech}`}
                onClick={() => removeTech(tech)}
                className="tech-chip-remove"
              >
                ×
              </button>
            </span>
          ))
        )}
        {!atMax ? (
          <span className="ml-auto shrink-0 text-xs font-medium text-ld-muted">
            {value.length}/{max}
          </span>
        ) : (
          <span className="ml-auto shrink-0 text-xs font-medium text-ld-accent">Max {max}</span>
        )}
      </div>
      {value.length < min ? (
        <p className="mt-1.5 text-xs text-ld-text2">Select at least {min} technologies.</p>
      ) : null}
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
