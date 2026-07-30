"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { IconDocument } from "@/components/PracticalIcons";
import {
  CodeStudio as IconTerminalWindow,
  GeneralLab as IconFlask,
  ProgrammingLab as IconCodeBrackets,
  Search
} from "@/lib/icons";
import { loadRecentSearches, pushRecentSearch } from "@/lib/recent-searches";
import {
  defaultEntries,
  POPULAR_QUERIES,
  searchEntries,
  type SearchEntry,
  type SearchProduct
} from "@/lib/search-index";

/**
 * The command palette itself — mounted only once it has been opened (see
 * GlobalSearch.tsx, which loads this chunk lazily), so the homepage's first
 * paint never pays for it.
 *
 * Every result carries a fully-specified deep link (lib/search-index.ts), so
 * "select" is a plain `router.push` — the destination page reads the params
 * and pre-selects itself. There is no cross-page state to keep in sync.
 */

/* Widened from `(props: { className?: string }) => JSX.Element` when the
   product icons moved to the registry: lucide icons are
   ForwardRefExoticComponent, not plain function components, so the old
   annotation rejected them. ComponentType covers both, which matters because
   `page` is still a local hand-rolled icon. */
const PRODUCT_ICON: Record<SearchProduct, ComponentType<{ className?: string }>> = {
  "programming-lab": IconCodeBrackets,
  "general-practical": IconFlask,
  "code-studio": IconTerminalWindow,
  page: IconDocument
};

function ResultRow({
  entry,
  active,
  id,
  onSelect,
  onHover
}: {
  entry: SearchEntry;
  active: boolean;
  id: string;
  onSelect: () => void;
  onHover: () => void;
}) {
  const Icon = PRODUCT_ICON[entry.product];
  return (
    <li role="none">
      <button
        type="button"
        id={id}
        role="option"
        aria-selected={active}
        data-active={active ? "" : undefined}
        // `data-accent` re-tints this row through the existing section accent
        // scopes in globals.css — no per-product color lives in this file.
        data-accent={entry.accent === "copper" ? undefined : entry.accent ?? undefined}
        className="cmd-row"
        onClick={onSelect}
        onMouseMove={onHover}
      >
        <span className="cmd-row-icon" aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="truncate text-sm font-semibold text-ld-text">{entry.title}</span>
            <span className="cmd-row-destination">{entry.destination}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs leading-relaxed text-ld-text2">
            {entry.description}
          </span>
        </span>
        <span className="cmd-row-enter" aria-hidden>
          ↵
        </span>
      </button>
    </li>
  );
}

export default function GlobalSearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setRecentIds(loadRecentSearches());
  }, []);

  const results = useMemo(
    () => (query.trim() ? searchEntries(query) : defaultEntries(recentIds)),
    [query, recentIds]
  );

  const showingRecents = !query.trim() && recentIds.length > 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Body scroll lock while open, restored exactly as found.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const select = useCallback(
    (entry: SearchEntry | undefined) => {
      if (!entry) return;
      setRecentIds(pushRecentSearch(entry.id));
      onClose();
      router.push(entry.href);
    },
    [onClose, router]
  );

  // Keeps the active row inside the scroll viewport during arrow navigation.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>("[data-active]");
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (results.length === 0 ? 0 : (i - 1 + results.length) % results.length));
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(Math.max(0, results.length - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      select(results[activeIndex]);
    }
  }

  const listboxId = "labdraft-search-listbox";
  const activeId = results[activeIndex] ? `labdraft-search-option-${activeIndex}` : undefined;

  return createPortal(
    <div
      className="cmd-palette-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search LabDraft"
        className="cmd-palette-panel"
        onKeyDown={onKeyDown}
      >
        <div className="cmd-input-row">
          <Search size={18} strokeWidth={1.6} aria-hidden className="shrink-0 text-ld-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="text"
            role="combobox"
            aria-expanded
            aria-controls={listboxId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search subjects, languages and tools…"
            className="cmd-input"
            aria-label="Search LabDraft"
          />
          <button type="button" onClick={onClose} className="cmd-kbd shrink-0" aria-label="Close search">
            Esc
          </button>
        </div>

        {results.length > 0 ? (
          <>
            <p className="cmd-section-label" id="labdraft-search-section">
              {query.trim() ? "Results" : showingRecents ? "Recent" : "Jump to"}
            </p>
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-labelledby="labdraft-search-section"
              className="cmd-list"
            >
              {results.map((entry, index) => (
                <ResultRow
                  key={entry.id}
                  entry={entry}
                  active={index === activeIndex}
                  id={`labdraft-search-option-${index}`}
                  onSelect={() => select(entry)}
                  onHover={() => setActiveIndex(index)}
                />
              ))}
            </ul>
          </>
        ) : (
          <div className="cmd-empty">
            <p className="text-sm font-medium text-ld-text">No matches for “{query.trim()}”</p>
            <p className="mt-1 text-xs text-ld-text2">
              Try a subject (Biology), a language (Python), or a tool (SQL).
            </p>
          </div>
        )}

        {!query.trim() ? (
          <div className="cmd-popular">
            <span className="tag-label">Popular</span>
            <span className="flex flex-wrap gap-1.5">
              {POPULAR_QUERIES.map((popular) => (
                <button
                  key={popular}
                  type="button"
                  className="cmd-chip"
                  onClick={() => {
                    setQuery(popular);
                    inputRef.current?.focus();
                  }}
                >
                  {popular}
                </button>
              ))}
            </span>
          </div>
        ) : null}

        <div className="cmd-footer">
          <span>
            <span className="cmd-kbd">↑</span>
            <span className="cmd-kbd">↓</span> to navigate
          </span>
          <span>
            <span className="cmd-kbd">↵</span> to open
          </span>
          <span>
            <span className="cmd-kbd">Esc</span> to close
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
