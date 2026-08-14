"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState
} from "react";
import FluidTabs from "@/components/FluidTabs";
import { Search, ChevronDown } from "@/lib/icons";
import {
  ENVIRONMENT_OPTIONS,
  ENVIRONMENT_LABELS,
  isTerminalEnvironment,
  resolveEffectiveEnvironment,
  TERMINAL_OS_LABELS,
  TERMINAL_OS_OPTIONS,
  type EnvironmentOption,
  type PracticalEnvironment,
  type TerminalOs
} from "@/lib/ai-types";

const OS_OPTIONS = TERMINAL_OS_OPTIONS.map((os) => ({
  value: os,
  label: TERMINAL_OS_LABELS[os]
}));

export default function EnvironmentField({
  value,
  onChange,
  idPrefix = "environment",
  os,
  onOsChange,
  language = "",
  subject
}: {
  value: PracticalEnvironment;
  onChange: (next: PracticalEnvironment) => void;
  idPrefix?: string;
  os?: TerminalOs;
  onOsChange?: (next: TerminalOs) => void;
  language?: string;
  subject?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const reactId = useId();
  const listboxId = `${idPrefix}-listbox-${reactId}`;
  const inputElementId = `${idPrefix}-input-${reactId}`;

  const currentOption = useMemo(
    () => ENVIRONMENT_OPTIONS.find((o) => o.value === value) ?? {
      value,
      label: ENVIRONMENT_LABELS[value] || value,
      description: ""
    },
    [value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ENVIRONMENT_OPTIONS;
    return ENVIRONMENT_OPTIONS.filter((opt) => {
      if (opt.label.toLowerCase().includes(q)) return true;
      if (opt.description.toLowerCase().includes(q)) return true;
      if (opt.aliases.some((alias) => alias.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [query]);

  // Reset active index when query or open state changes
  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Sync query when closed
  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  // Close on outside pointer click
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Scroll active item into view
  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector<HTMLElement>("[data-active]");
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, filteredOptions]);

  const selectOption = useCallback(
    (opt: EnvironmentOption) => {
      onChange(opt.value);
      setOpen(false);
      setQuery("");

      // Smartly suggest matching OS style if available
      if (onOsChange) {
        if (opt.value === "powershell" || opt.value === "cmd") {
          onOsChange("windows");
        } else if (opt.value === "bash" || opt.value === "kali") {
          onOsChange("mac");
        }
      }

      inputRef.current?.focus();
    },
    [onChange, onOsChange]
  );

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (filteredOptions.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + step + filteredOptions.length) % filteredOptions.length);
      return;
    }

    if (!open) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault(); // Never submit parent form
      if (filteredOptions.length > 0 && filteredOptions[activeIndex]) {
        selectOption(filteredOptions[activeIndex]);
      }
      return;
    }

    if (e.key === "Tab") {
      if (filteredOptions.length > 0 && activeIndex < filteredOptions.length) {
        selectOption(filteredOptions[activeIndex]);
      }
      setOpen(false);
    }
  }

  // Terminal style controls the visual appearance of generated terminal figures (macOS vs Windows).
  // Rendered whenever terminal/shell execution is relevant (i.e. not in explicit IDE mode).
  const effectiveEnv = resolveEffectiveEnvironment(value, language, subject);
  const showOs =
    os !== undefined &&
    onOsChange !== undefined &&
    (value !== "ide" || isTerminalEnvironment(effectiveEnv));

  const activeId = open && filteredOptions.length > 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div className="block">
      <div className="mb-1 text-sm font-medium text-ld-text2">Execution environment</div>

      <div ref={rootRef} className="relative">
        <div
          className="relative cursor-pointer"
          onClick={() => {
            setOpen(true);
            inputRef.current?.focus();
          }}
        >
          <Search
            size={16}
            strokeWidth={1.6}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ld-muted"
          />
          <input
            ref={inputRef}
            id={inputElementId}
            type="text"
            value={open ? query : currentOption.label}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            maxLength={50}
            placeholder="Search environment (e.g., Bash, PowerShell, Kali)..."
            className="input-ld pl-9 pr-8"
          />
          <ChevronDown
            size={16}
            strokeWidth={1.6}
            aria-hidden
            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ld-muted transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>

        {open ? (
          <div className="subject-pop">
            <div ref={listRef} className="subject-pop-scroll">
              {filteredOptions.length > 0 ? (
                <ul role="listbox" id={listboxId} className="cmd-list">
                  {filteredOptions.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isActive = idx === activeIndex;
                    return (
                      <li key={opt.value} role="none">
                        <button
                          type="button"
                          id={`${listboxId}-opt-${idx}`}
                          role="option"
                          aria-selected={isSelected}
                          data-active={isActive ? "" : undefined}
                          className="cmd-row"
                          onClick={() => selectOption(opt)}
                          onMouseMove={() => setActiveIndex(idx)}
                        >
                          <span className="min-w-0 shrink truncate text-sm font-medium text-ld-text">
                            {opt.label}
                          </span>
                          {opt.description ? (
                            <span className="ml-auto shrink-0 pl-3 text-xs text-ld-muted truncate max-w-[190px] sm:max-w-[320px]">
                              {opt.description}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="cmd-empty">
                  <p className="text-sm font-medium text-ld-text">No matching environments</p>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <p className="mt-1 text-xs text-ld-text2">
        Where and how the program executes. Terminal/Shell environments generate an interactive
        command session transcript with screenshot figures instead of a single output block.
      </p>

      {showOs ? (
        <div className="mt-4 border-t border-ld-border/50 pt-3">
          <div className="mb-1.5 text-sm font-medium text-ld-text2">Terminal figure style</div>
          <FluidTabs
            value={os}
            onChange={onOsChange}
            options={OS_OPTIONS}
            ariaLabel="Terminal figure style"
          />
          <p className="mt-1.5 text-xs text-ld-text2">
            Visual window skin (macOS chrome vs. Windows PowerShell chrome) applied to generated terminal
            figures in the preview, PDF, and DOCX exports.
          </p>
        </div>
      ) : null}
    </div>
  );
}
