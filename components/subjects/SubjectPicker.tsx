"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "@/lib/icons";
import { useComboboxCommitFocus } from "@/hooks/useComboboxCommitFocus";
import type { PracticalLabType } from "@/lib/lab-types";
import {
  catalogFor,
  flattenGroups,
  groupSubjects,
  searchSubjects,
  subjectExists,
  type SubjectOption
} from "@/lib/subjects/search";

/**
 * The subject typeahead.
 *
 * An inline combobox rather than a modal palette: it lives inside a form the
 * user is already filling in, and taking over the screen to answer one field
 * would lose them their place. The interaction contract is deliberately the
 * same as GlobalSearchDialog's, though — arrows walk one continuous list,
 * Home/End jump, Enter commits, Escape backs out — and it reuses that
 * palette's row/list classes so no new design language enters the app.
 *
 * The field stays a real text input rather than a button-that-opens-a-list.
 * Subject was a free-text field until now; keeping it typable means the
 * fastest path (type the name, press Enter) is unchanged for anyone who
 * already knew what they wanted, and the catalog is an assist rather than a
 * gate. That is also why an unmatched value is not rejected — see `onAdd`.
 */
export default function SubjectPicker({
  labType,
  value,
  onChange,
  onSelect,
  customSubjects = [],
  onAdd,
  invalid = false,
  describedBy,
  inputId,
  placeholder = "e.g., Data Structures"
}: {
  labType: PracticalLabType;
  value: string;
  onChange: (next: string) => void;
  /** Called only when a catalog/custom row is committed, not on free typing. */
  onSelect?: (subject: SubjectOption) => void;
  /** The user's own subjects — from their account, or localStorage when signed out. */
  customSubjects?: SubjectOption[];
  /** When provided, an unmatched query offers to become a new custom subject. */
  onAdd?: (name: string) => void;
  invalid?: boolean;
  describedBy?: string;
  inputId?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { refocusAfterCommit, shouldOpenOnFocus } = useComboboxCommitFocus(inputRef);

  const reactId = useId();
  const listboxId = `subject-listbox-${reactId}`;
  const fieldId = inputId ?? `subject-input-${reactId}`;

  // The pool never changes identity per keystroke, so the expensive part
  // (building 181 option objects) happens once per lab type.
  const options = useMemo(
    () => [...customSubjects, ...catalogFor(labType)],
    [customSubjects, labType]
  );

  // While closed the input mirrors committed `value`; while open it holds the
  // in-progress query. Without this the list would re-filter itself down to a
  // single row the moment a subject is chosen.
  useEffect(() => {
    if (!open) setQuery(value);
  }, [value, open]);

  const groups = useMemo(
    () => groupSubjects(searchSubjects(options, open ? query : ""), labType, open && Boolean(query.trim())),
    [options, query, open, labType]
  );
  const flat = useMemo(() => flattenGroups(groups), [groups]);

  const trimmed = query.trim();
  const canAdd = Boolean(onAdd) && trimmed.length > 0 && !subjectExists(options, trimmed);
  // The add row is the last stop in the keyboard walk, so a user who arrows
  // past the final result lands on it rather than wrapping to the top.
  const rowCount = flat.length + (canAdd ? 1 : 0);
  const addIndex = canAdd ? flat.length : -1;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Close on outside pointer-down. Pointerdown, not click, so the list cannot
  // swallow a click meant for something else on the form.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector<HTMLElement>("[data-active]");
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, groups]);

  const commit = useCallback(
    (subject: SubjectOption) => {
      onChange(subject.name);
      onSelect?.(subject);
      setQuery(subject.name);
      setOpen(false);
      refocusAfterCommit();
    },
    [onChange, onSelect, refocusAfterCommit]
  );

  const add = useCallback(
    (name: string) => {
      onAdd?.(name);
      onChange(name);
      setQuery(name);
      setOpen(false);
      refocusAfterCommit();
    },
    [onAdd, onChange, refocusAfterCommit]
  );

  const selectIndex = useCallback(
    (index: number) => {
      if (index === addIndex) add(trimmed);
      else if (flat[index]) commit(flat[index]);
    },
    [addIndex, add, trimmed, flat, commit]
  );

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      // Revert to the last committed value: Escape is "forget what I typed",
      // not "clear the field".
      setQuery(value);
      setOpen(false);
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (rowCount === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + step + rowCount) % rowCount);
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
      setActiveIndex(Math.max(0, rowCount - 1));
      return;
    }
    if (e.key === "Enter") {
      // Only intercept Enter when a row is genuinely highlighted. Otherwise
      // this is a plain text field inside a form and Enter should do whatever
      // the form says — never silently swallowed.
      if (rowCount === 0) return;
      e.preventDefault();
      selectIndex(activeIndex);
      return;
    }
    if (e.key === "Tab") {
      // Tab commits the highlighted row and moves on, which is what a user
      // expects from an autocomplete; it must not leave the list open behind
      // them.
      if (rowCount > 0 && activeIndex < flat.length) commit(flat[activeIndex]);
      setOpen(false);
    }
  }

  const activeId = open && rowCount > 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  // Running index across groups so the rendered rows and the flat keyboard
  // order agree on what "row 7" means.
  let cursor = -1;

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
          onChange={(e) => {
            setQuery(e.target.value);
            // Typing is also editing the field itself, so an unmatched value
            // the user never picks from the list is still their answer.
            onChange(e.target.value);
            setOpen(true);
          }}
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
          maxLength={100}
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
                <div key={group.branchId} role="group" aria-labelledby={`${listboxId}-${group.branchId}`}>
                  <p className="cmd-section-label" id={`${listboxId}-${group.branchId}`}>
                    {group.label}
                  </p>
                  <ul role="presentation" className="cmd-list">
                    {group.subjects.map((subject) => {
                      cursor += 1;
                      const index = cursor;
                      return (
                        <li key={`${group.branchId}:${subject.name}`} role="none">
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
                            <span className="min-w-0 flex-1 truncate text-sm text-ld-text">
                              {subject.name}
                            </span>
                            {subject.abbreviation ? (
                              <span className="cmd-row-destination shrink-0">
                                {subject.abbreviation}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            ) : !canAdd ? (
              <div className="cmd-empty">
                <p className="text-sm font-medium text-ld-text">No subject matches “{trimmed}”</p>
                <p className="mt-1 text-xs text-ld-text2">
                  Try the short code — DAA, DBMS, SOM — or keep typing to use it as-is.
                </p>
              </div>
            ) : null}

            {canAdd ? (
              <ul role="presentation" className="cmd-list">
                <li role="none">
                  <button
                    type="button"
                    id={`${listboxId}-opt-${addIndex}`}
                    role="option"
                    aria-selected={activeIndex === addIndex}
                    data-active={activeIndex === addIndex ? "" : undefined}
                    className="cmd-row"
                    onClick={() => selectIndex(addIndex)}
                    onMouseMove={() => setActiveIndex(addIndex)}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-ld-text">
                      Add “<span className="font-semibold">{trimmed}</span>” as a new subject
                    </span>
                    <span className="cmd-row-enter" aria-hidden>
                      ↵
                    </span>
                  </button>
                </li>
              </ul>
            ) : null}
          </div>

          {onAdd ? (
            <p className="subject-pop-note">
              Subjects you add stay private to you. To have one added for everyone, email{" "}
              <span className="font-medium text-ld-text2">kaizunlabs.ofc@gmail.com</span>.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
