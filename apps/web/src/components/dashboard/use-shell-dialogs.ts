"use client";

import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Search (Cmd/Ctrl+F, Cmd/Ctrl+K, or a search button): one dialog.
 * Cmd/Ctrl+F searches where the reader is (scoped to the open conversation);
 * Cmd/Ctrl+K and the search button open workspace search. Both shortcuts work
 * even when focus is inside an input, textarea, or contenteditable composer.
 * Opening search on mobile focuses its input in the same task so the on-screen
 * keyboard comes up.
 */
export function useShellDialogs(isMobileViewport: boolean) {
  const [workspaceSearchOpen, setWorkspaceSearchOpen] = useState(false);
  /** Whether the open search starts scoped to where it was opened. */
  const [workspaceSearchHere, setWorkspaceSearchHere] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasCommandModifier = event.metaKey || event.ctrlKey;
      if (!hasCommandModifier || event.altKey || event.shiftKey || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key !== "f" && key !== "k") return;
      event.preventDefault();
      setWorkspaceSearchHere(key === "f");
      setWorkspaceSearchOpen(true);
    };

    // Capture on `document` so PageFind's `window` capture listener always owns Cmd/Ctrl+F first,
    // regardless of mount order, while Space search still preempts inputs and editors.
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  const openWorkspaceSearch = useCallback(() => {
    setWorkspaceSearchHere(false);

    if (!isMobileViewport || typeof document === "undefined") {
      setWorkspaceSearchOpen(true);
      return;
    }

    flushSync(() => {
      setWorkspaceSearchOpen(true);
    });
    document.querySelector<HTMLInputElement>("[data-workspace-search-input]")?.focus();
  }, [isMobileViewport]);

  return {
    workspaceSearchOpen,
    workspaceSearchHere,
    setWorkspaceSearchOpen,
    openWorkspaceSearch,
  };
}
