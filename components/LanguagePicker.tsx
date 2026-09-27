"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "@/lib/icons";
import { useComboboxCommitFocus } from "@/hooks/useComboboxCommitFocus";
import type { PracticalLanguage } from "@/lib/ai-types";
import {
  CORE_PRACTICAL_LANGUAGES,
  searchLanguages,
  isExactLanguageMatch,
  addCustomLanguage,
  type LanguageOption
} from "@/lib/language";

export default function LanguagePicker({
  value,
  onChange,
  customValue = "",
  onCustomValueChange,
  invalid = false,
  describedBy,
  inputId,
  placeholder = "e.g., Python, C++, Rust..."
}: {
  value: PracticalLanguage;
  onChange: (language: PracticalLanguage) => void;
  customValue?: string;
  onCustomValueChange?: (custom: string) => void;
  invalid?: boolean;
  describedBy?: string;
  inputId?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);

  // The current display text for the input
  const currentDisplay = value === "Other" ? customValue : value;
  const [query, setQuery] = useState(currentDisplay);
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { refocusAfterCommit, shouldOpenOnFocus } = useComboboxCommitFocus(inputRef);

  const reactId = useId();
  const listboxId = `language-listbox-${reactId}`;
  const fieldId = inputId ?? `language-input-${reactId}`;

  // Keep query in sync with currentDisplay when closed
  useEffect(() => {
    if (!open) {
      setQuery(currentDisplay);
    }
  }, [currentDisplay, open]);

  const filteredOptions = useMemo(
    () => searchLanguages(open ? query : ""),
    [query, open]
  );

  const trimmedQuery = query.trim();
  const isCustomCandidate =
    trimmedQuery.length > 0 &&
    !isExactLanguageMatch(filteredOptions, trimmedQuery);

  const totalRows = filteredOptions.length + (isCustomCandidate ? 1 : 0);
  const customRowIndex = isCustomCandidate ? filteredOptions.length : -1;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Close on outside click/pointerdown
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

  const commitSelection = useCallback(
    (selectedName: string) => {
      const isCore = (CORE_PRACTICAL_LANGUAGES as readonly string[]).includes(selectedName);
      if (isCore) {
        onChange(selectedName as PracticalLanguage);
        onCustomValueChange?.("");
      } else {
        onChange("Other");
        onCustomValueChange?.(selectedName);
        addCustomLanguage(selectedName);
      }
      setQuery(selectedName);
      setOpen(false);
      refocusAfterCommit();
    },
    [onChange, onCustomValueChange, refocusAfterCommit]
  );

  const selectIndex = useCallback(
    (index: number) => {
      if (index === customRowIndex) {
        commitSelection(trimmedQuery);
      } else if (filteredOptions[index]) {
        commitSelection(filteredOptions[index].name);
      }
    },
    [customRowIndex, trimmedQuery, filteredOptions, commitSelection]
  );

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    setOpen(true);

    const trimmed = val.trim();
    if (!trimmed) {
      onChange("Other");
      onCustomValueChange?.("");
      return;
    }

    const matchedCore = CORE_PRACTICAL_LANGUAGES.find(
      (l) => l.toLowerCase() === trimmed.toLowerCase()
    );

    if (matchedCore) {
      onChange(matchedCore);
      onCustomValueChange?.("");
    } else {
      onChange("Other");
      onCustomValueChange?.(val);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      setQuery(currentDisplay);
      setOpen(false);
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

    if (!open) return;

    if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(Math.max(0, totalRows - 1));
      return;
    }
    if (e.key === "Enter") {
      if (totalRows === 0) return;
      e.preventDefault();
      selectIndex(activeIndex);
      return;
    }
    if (e.key === "Tab") {
      if (totalRows > 0 && activeIndex < totalRows) {
        selectIndex(activeIndex);
      }
      setOpen(false);
    }
  }

  // Group filtered options by category for rendering
  const groups = useMemo(() => {
    const coreList = filteredOptions.filter((o) => o.category === "Core Lab Languages");
    const popularList = filteredOptions.filter((o) => o.category === "Popular Languages");
    const customList = filteredOptions.filter((o) => o.category === "My Custom Languages");
    const result: { label: string; items: LanguageOption[]; startIndex: number }[] = [];

    let count = 0;
    if (coreList.length > 0) {
      result.push({ label: "Core Lab Languages", items: coreList, startIndex: count });
      count += coreList.length;
    }
    if (popularList.length > 0) {
      result.push({
        label: "Popular Languages",
        items: popularList,
        startIndex: count
      });
      count += popularList.length;
    }
    if (customList.length > 0) {
      result.push({
        label: "My Custom Languages",
        items: customList,
        startIndex: count
      });
    }
    return result;
  }, [filteredOptions]);

  const activeId = open && totalRows > 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.6}
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ld-muted"
        />
        <input
          ref={inputRef}
          id={fieldId}
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (shouldOpenOnFocus()) setOpen(true);
          }}
          onKeyDown={onKeyDown}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          maxLength={50}
          placeholder={placeholder}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={`input-ld pl-9${invalid ? " input-ld-invalid" : ""}`}
        />
      </div>

      {open ? (
        <div className="subject-pop">
          <div ref={listRef} id={listboxId} role="listbox" className="subject-pop-scroll">
            {groups.length > 0 ? (
              groups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <p className="cmd-section-label">{group.label}</p>
                  <ul role="presentation" className="cmd-list">
                    {group.items.map((item, idx) => {
                      const index = group.startIndex + idx;
                      return (
                        <li key={item.name} role="none">
                          <button
                            type="button"
                            id={`${listboxId}-opt-${index}`}
                            role="option"
                            aria-selected={index === activeIndex}
                            data-active={index === activeIndex ? "" : undefined}
                            className="cmd-row"
                            onClick={() => selectIndex(index)}
                            onMouseMove={() => setActiveIndex(index)}
                          >
                            <span className="min-w-0 shrink truncate text-sm font-medium text-ld-text">
                              {item.displayLabel || item.name}
                            </span>
                            {item.description ? (
                              <span className="ml-auto shrink-0 pl-3 text-xs text-ld-muted truncate max-w-[180px] sm:max-w-[320px]">
                                {item.description}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            ) : !isCustomCandidate ? (
              <div className="cmd-empty">
                <p className="text-sm font-medium text-ld-text">No language matches “{trimmedQuery}”</p>
              </div>
            ) : null}

            {isCustomCandidate ? (
              <ul role="presentation" className="cmd-list">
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
