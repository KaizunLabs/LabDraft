"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type FluidTabOption<T extends string> = { value: T; label: string };

/**
 * Fluid segmented control — the app-wide replacement for the static
 * pill-tab markup. A single indicator pill glides (transform + width,
 * spring-flavored easing) beneath the options instead of each button
 * repainting its own background, so switching reads as one continuous
 * motion.
 *
 * Semantics are a radiogroup: arrow keys move and select (Home/End jump),
 * the active option is the only tab stop. The indicator is measured from
 * the active button and re-measured on container resize, so it stays
 * glued through wraps/breakpoints. Hidden until first measurement to
 * avoid a (0,0) fly-in on mount.
 */
export default function FluidTabs<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = ""
}: {
  value: T;
  onChange: (next: T) => void;
  options: readonly FluidTabOption<T>[];
  ariaLabel: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<T, HTMLButtonElement>());
  const [indicator, setIndicator] = useState<{ x: number; w: number } | null>(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const active = buttonRefs.current.get(value);
    if (!container || !active) return;
    // offsetLeft is relative to the positioned container — no rect math,
    // no scroll dependence.
    setIndicator({ x: active.offsetLeft, w: active.offsetWidth });
  }, [value]);

  useLayoutEffect(measure, [measure]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  function onKeyDown(e: React.KeyboardEvent) {
    const idx = options.findIndex((o) => o.value === value);
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % options.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + options.length) % options.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = options.length - 1;
    if (next === null) return;
    e.preventDefault();
    const opt = options[next];
    onChange(opt.value);
    buttonRefs.current.get(opt.value)?.focus();
  }

  return (
    <div
      ref={containerRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`pill-tab-switcher ${className}`.trim()}
      onKeyDown={onKeyDown}
    >
      {indicator ? (
        <span
          aria-hidden
          className="pill-tab-indicator"
          style={{ transform: `translateX(${indicator.x}px)`, width: indicator.w }}
        />
      ) : null}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.value, el);
              else buttonRefs.current.delete(opt.value);
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            className={`pill-tab${active ? " pill-tab-active" : ""}${indicator ? " pill-tab-on-indicator" : ""}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
