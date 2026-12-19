"use client";

import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import {
  hasActiveTextSelection,
  type SearchFilters,
  type SearchResultScope,
} from "./workspace-search-model";

export type DesktopDeepSearchState = {
  text: string;
  filters: SearchFilters;
  scope: SearchResultScope;
};

/**
 * Search shortcuts aligned to editor conventions:
 * - Cmd/Ctrl+Shift+F: global workspace search everywhere (primary shortcut).
 * - Cmd/Ctrl+K: silent fallback for global workspace search only when no text
 *   is selected (so editor link-insert conventions are never hijacked).
 * - Cmd/Ctrl+F: owned first by PageFind (Memory) and FlowFind (desktop Flow)
 *   via `window` capture; falls back here on mobile (scoped to open conversation)
 *   or on desktop non-document views (global search).
 */
export function useShellDialogs(isMobileViewport: boolean) {
  const [workspaceSearchOpen, setWorkspaceSearchOpen] = useState(false);
  /** Whether the open search starts scoped to where it was opened (used on mobile ⌘F). */
  const [workspaceSearchHere, setWorkspaceSearchHere] = useState(false);
  const [workspaceSearchInitialText, setWorkspaceSearchInitialText] = useState("");
  const [workspaceSearchOverrideFilters, setWorkspaceSearchOverrideFilters] = useState<SearchFilters | null>(null);
  const [desktopDeepSearch, setDesktopDeepSearch] = useState<DesktopDeepSearchState | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasCommandModifier = event.metaKey || event.ctrlKey;
      if (!hasCommandModifier || event.altKey || event.defaultPrevented) return;
      const key = event.key.toLowerCase();

      // Primary global search: Cmd/Ctrl+Shift+F
      if (event.shiftKey && key === "f") {
        event.preventDefault();
        setWorkspaceSearchHere(false);
        setWorkspaceSearchInitialText("");
        setWorkspaceSearchOverrideFilters(null);
        setWorkspaceSearchOpen(true);
        return;
      }

      if (event.shiftKey) return;

      // Silent compatibility fallback: Cmd/Ctrl+K when no text is selected.
      if (key === "k") {
        if (hasActiveTextSelection()) return;
        event.preventDefault();
        setWorkspaceSearchHere(false);
        setWorkspaceSearchInitialText("");
        setWorkspaceSearchOverrideFilters(null);
        setWorkspaceSearchOpen(true);
        return;
      }

      // Cmd/Ctrl+F: PageFind & FlowFind claim this first on window capture.
      // What reaches here is mobile (scoped in-channel search) or desktop views without an open document.
      if (key === "f") {
        event.preventDefault();
        setWorkspaceSearchHere(isMobileViewport);
        setWorkspaceSearchInitialText("");
        setWorkspaceSearchOverrideFilters(null);
        setWorkspaceSearchOpen(true);
      }
    };

    // Capture on `document` so PageFind / FlowFind `window` capture listeners always own
    // Cmd/Ctrl+F first, while global search still preempts inputs and editors.
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isMobileViewport]);

  const openWorkspaceSearch = useCallback(() => {
    setWorkspaceSearchHere(false);
    setWorkspaceSearchInitialText("");
    setWorkspaceSearchOverrideFilters(null);

    if (!isMobileViewport || typeof document === "undefined") {
      setWorkspaceSearchOpen(true);
      return;
    }

    flushSync(() => {
      setWorkspaceSearchOpen(true);
    });
    document.querySelector<HTMLInputElement>("[data-workspace-search-input]")?.focus();
  }, [isMobileViewport]);

  const openWorkspaceSearchWith = useCallback((initial: { text?: string; filters?: SearchFilters }) => {
    setWorkspaceSearchHere(false);
    setWorkspaceSearchInitialText(initial.text ?? "");
    setWorkspaceSearchOverrideFilters(initial.filters ?? null);
    setWorkspaceSearchOpen(true);
  }, []);

  const openDesktopDeepSearch = useCallback((state: DesktopDeepSearchState) => {
    setWorkspaceSearchOpen(false);
    setDesktopDeepSearch(state);
  }, []);

  const closeDesktopDeepSearch = useCallback(() => {
    setDesktopDeepSearch(null);
  }, []);

  return {
    workspaceSearchOpen,
    workspaceSearchHere,
    workspaceSearchInitialText,
    workspaceSearchOverrideFilters,
    desktopDeepSearch,
    setWorkspaceSearchOpen,
    setDesktopDeepSearch,
    openWorkspaceSearch,
    openWorkspaceSearchWith,
    openDesktopDeepSearch,
    closeDesktopDeepSearch,
  };
}
