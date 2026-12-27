import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  CheckSquare,
  HeartPulse,
  Home,
  Leaf,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sprout,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { usersApi } from "../settings/usersApi";
import {
  buildSearchResultGroups,
  buildStaticCommands,
  filterStaticCommands,
  getNextActiveIndex,
} from "./commandRegistry";
import { searchApi } from "./searchApi";

const ICON_MAP = {
  dashboard: Home,
  habits: Sprout,
  tasks: CheckSquare,
  calendar: Calendar,
  budget: Wallet,
  reading: BookOpen,
  goals: Target,
  wellness: HeartPulse,
  garden: Leaf,
  settings: Settings,
  theme: Moon,
  motion: Sparkles,
};

export function CommandPaletteModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { user, setPreferencesOnUser } = useAuth();
  const { isDark, reducedMotion, setTheme, toggleTheme, setReducedMotion } = useTheme();
  const { addToast } = useToast();

  const [query, setQuery] = useState("");
  const [searchPayload, setSearchPayload] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);
  const lastFetchedQueryRef = useRef("");

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement;
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    }

    // Cleanup transient state & abort in-flight requests when closing
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    requestSeqRef.current += 1;
    lastFetchedQueryRef.current = "";
    setQuery("");
    setSearchPayload(null);
    setSearching(false);
    setSearchError("");
    setActiveIndex(0);

    const prevEl = previousFocusRef.current;
    previousFocusRef.current = null;
    if (
      prevEl &&
      prevEl.isConnected &&
      !prevEl.disabled &&
      typeof prevEl.focus === "function"
    ) {
      prevEl.focus();
    } else if (typeof document !== "undefined") {
      const fallback = document.querySelector("main") || document.body;
      if (fallback && typeof fallback.focus === "function") {
        if (!fallback.hasAttribute("tabindex") && fallback !== document.body) {
          fallback.setAttribute("tabindex", "-1");
        }
        fallback.focus();
      }
    }
    return undefined;
  }, [isOpen]);

  // Debounced unified search when query >= 2 chars
  useEffect(() => {
    if (!isOpen) return undefined;
    const trimmed = query.trim();

    if (trimmed.length < 2) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      lastFetchedQueryRef.current = "";
      setSearchPayload(null);
      setSearching(false);
      setSearchError("");
      return undefined;
    }

    if (trimmed === lastFetchedQueryRef.current) {
      return undefined;
    }

    setSearching(true);
    setSearchError("");

    const timer = window.setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++requestSeqRef.current;

      try {
        const res = await searchApi.search({
          query: trimmed,
          limit: 5,
          signal: controller.signal,
        });
        if (seq !== requestSeqRef.current) return;
        lastFetchedQueryRef.current = trimmed;
        setSearchPayload(res);
      } catch (err) {
        if (err?.name === "AbortError" || seq !== requestSeqRef.current) return;
        setSearchError(err.message || "Unable to search records.");
        setSearchPayload(null);
      } finally {
        if (seq === requestSeqRef.current) {
          setSearching(false);
        }
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [isOpen, query]);

  const staticCommands = useMemo(
    () => buildStaticCommands({ isDark, reducedMotion }),
    [isDark, reducedMotion]
  );

  const filteredCommands = useMemo(
    () => filterStaticCommands(staticCommands, query),
    [staticCommands, query]
  );

  const searchGroups = useMemo(
    () => buildSearchResultGroups(searchPayload),
    [searchPayload]
  );

  const sections = useMemo(() => {
    const list = [];
    for (const grp of searchGroups) {
      list.push({ title: grp.title, items: grp.items });
    }
    const groupedStatic = {};
    for (const cmd of filteredCommands) {
      if (!groupedStatic[cmd.group]) groupedStatic[cmd.group] = [];
      groupedStatic[cmd.group].push(cmd);
    }
    for (const [groupName, items] of Object.entries(groupedStatic)) {
      list.push({ title: groupName, items });
    }
    return list;
  }, [searchGroups, filteredCommands]);

  const flatItems = useMemo(
    () => sections.flatMap((sec) => sec.items),
    [sections]
  );

  useEffect(() => {
    setActiveIndex(flatItems.length > 0 ? 0 : -1);
  }, [flatItems.length, query]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !flatItems[activeIndex]) return;
    const activeEl = document.getElementById(`cmd-opt-${flatItems[activeIndex].id}`);
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen, activeIndex, flatItems]);

  const activateItem = useCallback(
    async (item) => {
      if (!item) return;

      if (item.kind === "navigate" && item.to) {
        onClose();
        navigate(item.to);
        return;
      }

      if (item.kind === "toggle_theme") {
        const nextTheme = isDark ? "light" : "dark";
        const prevTheme = isDark ? "dark" : "light";
        toggleTheme();
        onClose();
        if (user) {
          try {
            const updated = await usersApi.updatePreferences({ theme: nextTheme });
            setPreferencesOnUser(updated);
            addToast({
              title: "Theme updated",
              description: `Switched to ${nextTheme === "dark" ? "Twilight Plum" : "Cozy Meadow"}.`,
              variant: "success",
            });
          } catch (err) {
            setTheme(prevTheme);
            addToast({
              title: "Could not save theme",
              description: err.message || "Theme preference failed to save.",
              variant: "error",
            });
          }
        }
        return;
      }

      if (item.kind === "toggle_reduced_motion") {
        const nextReduced = !reducedMotion;
        const prevReduced = reducedMotion;
        setReducedMotion(nextReduced);
        onClose();
        if (user) {
          try {
            const updated = await usersApi.updatePreferences({
              reduced_motion: nextReduced,
            });
            setPreferencesOnUser(updated);
            addToast({
              title: "Motion preference updated",
              description: nextReduced ? "Reduced motion enabled." : "Standard motion enabled.",
              variant: "success",
            });
          } catch (err) {
            setReducedMotion(prevReduced);
            addToast({
              title: "Could not save preference",
              description: err.message || "Failed to update reduced motion.",
              variant: "error",
            });
          }
        }
      }
    },
    [
      onClose,
      navigate,
      isDark,
      toggleTheme,
      setTheme,
      reducedMotion,
      setReducedMotion,
      user,
      setPreferencesOnUser,
      addToast,
    ]
  );

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "Tab" && dialogRef.current) {
      const focusables = Array.from(
        dialogRef.current.querySelectorAll(
          'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
          return;
        }
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
          return;
        }
      }
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActiveIndex((prev) => getNextActiveIndex(prev, e.key, flatItems.length));
      return;
    }
    if (e.key === "Enter" && activeIndex >= 0 && flatItems[activeIndex]) {
      e.preventDefault();
      activateItem(flatItems[activeIndex]);
    }
  };

  if (!isOpen) return null;

  const activeItem = activeIndex >= 0 ? flatItems[activeIndex] : null;
  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`w-full max-w-xl overflow-hidden rounded-lg border border-border-soft bg-surface shadow-float ${
          reducedMotion ? "" : "transition-opacity duration-150"
        }`}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-border-soft px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeItem ? `cmd-opt-${activeItem.id}` : undefined}
            aria-label="Search commands, pages, and records"
            placeholder="Type a command or search tasks, habits, books, goals..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="hidden rounded border border-border-soft bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted sm:inline-block">
            Esc
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-sm p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Announcements */}
        <div role="status" aria-live="polite" className="sr-only">
          {searching
            ? "Searching your planner..."
            : searchError
              ? searchError
              : flatItems.length === 0
                ? "No matching commands or records."
                : `${flatItems.length} results available.`}
        </div>

        {searchError && (
          <div
            role="alert"
            className="border-b border-danger/20 bg-danger/10 px-4 py-2 text-xs text-danger"
          >
            {searchError}
          </div>
        )}

        {/* Results List */}
        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label="Command palette results"
          className="max-h-[65vh] overflow-y-auto p-2"
        >
          {searching && (
            <p className="px-3 py-2 text-xs text-ink-muted">Searching records...</p>
          )}

          {!searching && flatItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-ink-muted">
              No matching commands or records for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              {sections.map((sec) => (
                <div key={sec.title} className="space-y-1">
                  <p className="px-3 pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {sec.title}
                  </p>
                  {sec.items.map((item) => {
                    const idx = runningIdx++;
                    const isActive = idx === activeIndex;
                    const Icon = ICON_MAP[item.iconKey] || Leaf;
                    return (
                      <button
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => activateItem(item)}
                        className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                          isActive
                            ? "bg-accent-secondary text-ink"
                            : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Icon className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {item.label}
                            </p>
                            {item.subtitle && (
                              <p className="truncate text-xs text-ink-muted">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                        {isActive && (
                          <span className="shrink-0 text-[11px] font-medium text-accent">
                            Enter ↵
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft bg-surface-muted/50 px-4 py-2 text-[11px] text-ink-muted">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Ctrl/Cmd + K</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPaletteModal;
