"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState
} from "react";
import { addCustomLanguage, getCustomLanguages } from "@/lib/language";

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
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const reactId = useId();
  const listboxId = `tech-stack-listbox-${reactId}`;
  const inputElementId = id ?? `tech-stack-input-${reactId}`;

  const atMax = value.length >= max;

  // Merge built-in options with locally saved custom languages
  const allTechOptions = useMemo(() => {
    const customLangs = getCustomLanguages();
    const merged = [...options];
    for (const c of customLangs) {
      if (!merged.some((m) => m.toLowerCase() === c.toLowerCase())) {
        merged.push(c);
      }
    }
    return merged;
  }, [options]);

  // Options that are not already selected
  const available = useMemo(
    () => allTechOptions.filter((o) => !value.includes(o)),
    [allTechOptions, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return available;
    return available.filter((o) => o.toLowerCase().includes(q));
  }, [available, query]);

  const trimmedQuery = query.trim();
  const canAddCustom =
    trimmedQuery.length > 0 &&
    !value.some((v) => v.toLowerCase() === trimmedQuery.toLowerCase()) &&
    !filtered.some((f) => f.toLowerCase() === trimmedQuery.toLowerCase());

  const totalRows = filtered.length + (canAddCustom ? 1 : 0);
  const customRowIndex = canAddCustom ? filtered.length : -1;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Close on outside click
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
  }, [activeIndex, open, filtered]);

  const addTech = useCallback(
    (techName: string) => {
      const trimmed = techName.trim();
      if (!trimmed || value.length >= max) return;
      if (value.some((v) => v.toLowerCase() === trimmed.toLowerCase())) return;

      const isCustom = !options.some((o) => o.toLowerCase() === trimmed.toLowerCase());
      if (isCustom) {
        addCustomLanguage(trimmed);
      }

      onChange([...value, trimmed]);
      setQuery("");
      if (value.length + 1 >= max) {
        setOpen(false);
      } else {
        inputRef.current?.focus();
      }
    },
    [value, max, options, onChange]
  );

  const removeTech = useCallback(
    (techName: string) => {
      onChange(value.filter((v) => v !== techName));
      inputRef.current?.focus();
    },
    [value, onChange]
  );

  const selectIndex = useCallback(
    (index: number) => {
      if (index === customRowIndex) {
        addTech(trimmedQuery);
      } else if (filtered[index]) {
        addTech(filtered[index]);
      }
    },
    [customRowIndex, trimmedQuery, filtered, addTech]
  );

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (e.key === "Backspace" && !query && value.length > 0) {
      removeTech(value[value.length - 1]);
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalRows === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + step + totalRows) % totalRows);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault(); // Never submit the parent form on Enter
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalRows === 0 && trimmedQuery) {
        addTech(trimmedQuery);
        return;
      }
      if (totalRows > 0) {
        selectIndex(activeIndex);
      }
      return;
    }

    if (e.key === "Tab") {
      if (open && totalRows > 0 && activeIndex < totalRows) {
        selectIndex(activeIndex);
      }
      setOpen(false);
    }
  }

  const activeId = open && totalRows > 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div
        role="group"
        aria-label={ariaLabel}
        onClick={() => {
          if (!atMax) {
            inputRef.current?.focus();
            setOpen(true);
          }
        }}
        className="input-ld flex min-h-[44px] flex-wrap items-center gap-1.5 py-1.5 px-2.5 cursor-text"
      >
        {value.map((tech) => (
          <span
            key={tech}
            className="tech-chip inline-flex items-center gap-1 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <span>{tech}</span>
            <button
              type="button"
              aria-label={`Remove ${tech}`}
              onClick={(e) => {
                e.stopPropagation();
                removeTech(tech);
              }}
              className="tech-chip-remove hover:opacity-100"
            >
              ×
            </button>
          </span>
        ))}

        {!atMax ? (
          <input
            ref={inputRef}
            id={inputElementId}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            maxLength={50}
            placeholder={
              value.length === 0
                ? "Search or type technology (e.g. Python, React)..."
                : "Add another..."
            }
            className="min-w-[120px] flex-1 bg-transparent text-sm text-ld-text placeholder:text-ld-muted outline-none border-none p-0 focus:ring-0"
          />
        ) : (
          <span className="text-xs text-ld-accent font-medium py-1 px-1">
            Max {max} selected
          </span>
        )}

        <span className="ml-auto shrink-0 text-xs font-medium text-ld-muted select-none">
          {value.length}/{max}
        </span>
      </div>

      {value.length < min ? (
        <p className="mt-1 text-xs text-ld-text2">
          Select at least {min} technologies for stack mode.
        </p>
      ) : null}

      {open && !atMax ? (
        <div className="subject-pop">
          <div ref={listRef} className="subject-pop-scroll">
            {filtered.length > 0 ? (
              <ul role="listbox" id={listboxId} className="cmd-list">
                {filtered.map((item, idx) => (
                  <li key={item} role="none">
                    <button
                      type="button"
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={idx === activeIndex}
                      data-active={idx === activeIndex ? "" : undefined}
                      className="cmd-row"
                      onClick={() => selectIndex(idx)}
                      onMouseMove={() => setActiveIndex(idx)}
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-ld-text">
                        {item}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : !canAddCustom ? (
              <div className="cmd-empty">
                <p className="text-sm font-medium text-ld-text">No matching technologies</p>
              </div>
            ) : null}

            {canAddCustom ? (
              <ul role="listbox" id={`${listboxId}-custom-list`} className="cmd-list">
                <li role="none">
                  <button
                    type="button"
                    id={`${listboxId}-opt-${customRowIndex}`}
                    role="option"
                    aria-selected={activeIndex === customRowIndex}
                    data-active={activeIndex === customRowIndex ? "" : undefined}
                    className="cmd-row"
                    onClick={() => selectIndex(customRowIndex)}
                    onMouseMove={() => setActiveIndex(customRowIndex)}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-ld-text">
                      Add “<span className="font-semibold">{trimmedQuery}</span>”
                    </span>
                    <span className="cmd-row-enter" aria-hidden>
                      ↵
                    </span>
                  </button>
                </li>
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
