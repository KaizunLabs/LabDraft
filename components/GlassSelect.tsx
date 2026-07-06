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

export type GlassSelectOption<T extends string = string> = { value: T; label: string };

type Props<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: GlassSelectOption<T>[];
  ariaLabel: string;
  id?: string;
  className?: string;
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className="shrink-0 text-[#8b9099] transition-transform duration-150 ease-out"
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
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0 text-[#c5c9d0]">
      <path
        d="M2.5 7L5.5 10L11.5 4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function GlassSelect<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  id,
  className = ""
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const [renderPanel, setRenderPanel] = useState(false);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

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
      {options.map((opt) => {
        const isSel = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="option"
            aria-selected={isSel}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm text-[#8b9099] transition-all duration-150 ease-out hover:bg-[rgba(197,201,208,0.08)] hover:text-[#e8eaed]"
            style={
              isSel
                ? { color: "#e8eaed", background: "rgba(197, 201, 208, 0.06)" }
                : undefined
            }
            onClick={() => {
              onChange(opt.value);
              setOpen(false);
            }}
          >
            <span>{opt.label}</span>
            {isSel ? <CheckIcon /> : <span className="w-[14px]" aria-hidden />}
          </button>
        );
      })}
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
        <span className="min-w-0 truncate text-[15px] font-medium">{selected?.label ?? value}</span>
        <Chevron open={open} />
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
