"use client";

import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useId,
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
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0 text-ld-accent">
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;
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
    const panelHeight = panelRef.current?.scrollHeight ?? options.length * 44 + 12;
    const spaceBelow = window.innerHeight - r.bottom - gap - 8;
    const spaceAbove = r.top - gap - 8;
    const openAbove = spaceBelow < panelHeight && spaceAbove > spaceBelow;
    const availableHeight = Math.max(0, openAbove ? spaceAbove : spaceBelow);
    const visibleHeight = Math.min(panelHeight, availableHeight);
    const constrained = availableHeight < panelHeight;
    setPanelStyle({
      position: "fixed",
      left: r.left,
      top: openAbove ? r.top - gap - visibleHeight : r.bottom + gap,
      minWidth: r.width,
      maxWidth: "calc(100vw - 16px)",
      maxHeight: constrained ? visibleHeight : undefined,
      overflowY: constrained ? "auto" : undefined,
      zIndex: 10050
    });
  }, [options.length]);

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

  const openAtSelected = () => {
    setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  };

  const onKeyDownTrigger = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) openAtSelected();
      else setActiveIndex((index) => Math.max(0, Math.min(options.length - 1, index + (e.key === "ArrowDown" ? 1 : -1))));
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      if (!open) return;
      e.preventDefault();
      setActiveIndex(e.key === "Home" ? 0 : options.length - 1);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) openAtSelected();
      else if (options[activeIndex]) {
        onChange(options[activeIndex].value);
        setOpen(false);
      }
    }
  };

  const panel = mounted && renderPanel ? (
    <div
      ref={panelRef}
      role="listbox"
      id={listboxId}
      aria-label={ariaLabel}
      style={panelStyle}
      className={`glass-select-panel origin-top overflow-hidden p-1.5 transition-[opacity,transform] duration-150 ease-out will-change-[opacity,transform] ${
        open ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
      }`}
    >
      {options.map((opt, index) => {
        const isSel = opt.value === value;
        return (
          <button
            key={opt.value}
            id={`${listboxId}-option-${index}`}
            type="button"
            role="option"
            aria-selected={isSel}
            data-active={index === activeIndex ? "" : undefined}
            tabIndex={-1}
            className="glass-select-option flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left text-sm transition-all duration-150 ease-out"
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => {
              onChange(opt.value);
              setOpen(false);
              triggerRef.current?.focus();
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
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open && options[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (open) setOpen(false);
          else openAtSelected();
        }}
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
