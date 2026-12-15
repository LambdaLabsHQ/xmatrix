"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Compass, FileText, Hash, LayoutDashboard } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import {
  WorkspaceNavHistoryContext,
  WorkspaceNavHistoryStore,
  useWorkspaceNavHistory,
  useWorkspaceNavHistoryStore,
  type NavEntryKind,
  type NavHistoryMenuItem,
} from "./workspace-nav-history";

const NAV_MENU_MAX_ITEMS = 15;
const LONG_PRESS_MENU_MS = 450;

function isApplePlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);
}

/** Provides a session-scoped viewing-history stack for the mounted workspace shell. */
export function WorkspaceNavHistoryProvider({
  ownerKey,
  children,
}: {
  readonly ownerKey: string;
  readonly children: ReactNode;
}) {
  const store = useMemo(() => new WorkspaceNavHistoryStore(ownerKey), [ownerKey]);
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    return store.mount(window);
  }, [store]);
  return (
    <WorkspaceNavHistoryContext.Provider value={store}>
      {children}
    </WorkspaceNavHistoryContext.Provider>
  );
}

function NavEntryKindIcon({ kind }: { readonly kind: NavEntryKind }) {
  switch (kind) {
    case "flow":
      return <Hash className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
    case "page":
      return <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
    case "overview":
      return <LayoutDashboard className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
    default:
      return <Compass className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
  }
}

export interface WorkspaceHistoryNavProps {
  readonly className?: string;
}

/**
 * Compact Back / Forward controls for the desktop workspace viewing stack.
 * Hover tooltips name the adjacent page; right-click or long-press opens the
 * stack in that direction so the reader can jump across multiple pages at once.
 */
export function WorkspaceHistoryNav({ className }: WorkspaceHistoryNavProps) {
  const store = useWorkspaceNavHistoryStore();
  const { canGoBack, canGoForward, previousEntry, nextEntry, backEntries, forwardEntries } = useWorkspaceNavHistory();
  const [openMenu, setOpenMenu] = useState<"back" | "forward" | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOpenedRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => clearLongPress, []);

  useEffect(() => {
    if (!openMenu) return;
    if ((openMenu === "back" && backEntries.length === 0) || (openMenu === "forward" && forwardEntries.length === 0)) {
      setOpenMenu(null);
      return;
    }
    return listenForOverlayDismissal((event) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && groupRef.current?.contains(target)) return;
      setOpenMenu(null);
    }, () => setOpenMenu(null));
  }, [openMenu, backEntries.length, forwardEntries.length]);

  const apple = isApplePlatform();
  const backShortcut = apple ? "⌘[" : "Alt+←";
  const forwardShortcut = apple ? "⌘]" : "Alt+→";
  const backTitle = previousEntry ? `Back to ${previousEntry.title} (${backShortcut})` : `Back (${backShortcut})`;
  const forwardTitle = nextEntry ? `Forward to ${nextEntry.title} (${forwardShortcut})` : `Forward (${forwardShortcut})`;

  const startLongPress = (direction: "back" | "forward", items: readonly NavHistoryMenuItem[]) => {
    clearLongPress();
    longPressOpenedRef.current = false;
    if (items.length === 0) return;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOpenedRef.current = true;
      setOpenMenu(direction);
    }, LONG_PRESS_MENU_MS);
  };

  const buttonClass =
    "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35";

  const menuItems = openMenu === "back"
    ? backEntries.slice(0, NAV_MENU_MAX_ITEMS)
    : openMenu === "forward"
      ? forwardEntries.slice(0, NAV_MENU_MAX_ITEMS)
      : [];

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label="Page navigation history"
      data-testid="workspace-nav-history"
      className={cn(
        "app-nav-history relative hidden shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag] md:inline-flex",
        className,
      )}
    >
      <button
        type="button"
        data-testid="workspace-nav-back"
        title={backTitle}
        aria-label={previousEntry ? `Back to ${previousEntry.title}` : "Back"}
        aria-haspopup={backEntries.length > 0 ? "menu" : undefined}
        aria-expanded={openMenu === "back" ? true : undefined}
        disabled={!canGoBack}
        onPointerDown={(event) => {
          if (event.button === 0) startLongPress("back", backEntries);
        }}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerLeave={clearLongPress}
        onContextMenu={(event) => {
          if (backEntries.length === 0) return;
          event.preventDefault();
          clearLongPress();
          setOpenMenu((current) => (current === "back" ? null : "back"));
        }}
        onClick={() => {
          clearLongPress();
          if (longPressOpenedRef.current) {
            longPressOpenedRef.current = false;
            return;
          }
          setOpenMenu(null);
          store?.goBack();
        }}
        className={buttonClass}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        data-testid="workspace-nav-forward"
        title={forwardTitle}
        aria-label={nextEntry ? `Forward to ${nextEntry.title}` : "Forward"}
        aria-haspopup={forwardEntries.length > 0 ? "menu" : undefined}
        aria-expanded={openMenu === "forward" ? true : undefined}
        disabled={!canGoForward}
        onPointerDown={(event) => {
          if (event.button === 0) startLongPress("forward", forwardEntries);
        }}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerLeave={clearLongPress}
        onContextMenu={(event) => {
          if (forwardEntries.length === 0) return;
          event.preventDefault();
          clearLongPress();
          setOpenMenu((current) => (current === "forward" ? null : "forward"));
        }}
        onClick={() => {
          clearLongPress();
          if (longPressOpenedRef.current) {
            longPressOpenedRef.current = false;
            return;
          }
          setOpenMenu(null);
          store?.goForward();
        }}
        className={buttonClass}
      >
        <ArrowRight className="size-4" aria-hidden="true" />
      </button>

      {openMenu && menuItems.length > 0 && (
        <PaperPopover
          role="menu"
          aria-label={openMenu === "back" ? "Back history" : "Forward history"}
          data-testid="workspace-nav-history-menu"
          className="absolute left-0 top-full z-40 mt-1.5 max-h-72 w-64 overflow-y-auto py-1 text-sm"
        >
          {menuItems.map(({ entry, index }) => (
            <button
              key={entry.id}
              type="button"
              role="menuitem"
              title={entry.title}
              data-testid="workspace-nav-history-item"
              onClick={() => {
                setOpenMenu(null);
                store?.jumpTo(index);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-foreground/[0.06]"
            >
              <NavEntryKindIcon kind={entry.kind} />
              <span className="min-w-0 flex-1 truncate">{entry.title}</span>
            </button>
          ))}
        </PaperPopover>
      )}
    </div>
  );
}

/**
 * Global desktop keyboard shortcuts for Back / Forward across the workspace
 * viewing stack: `⌘[` / `⌘]` on macOS and `Alt+←` / `Alt+→` elsewhere.
 */
export function useWorkspaceNavShortcuts(enabled: boolean): void {
  const store = useWorkspaceNavHistoryStore();
  useEffect(() => {
    if (!enabled || !store) return;
    const apple = isApplePlatform();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (apple) {
        if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        if (event.code === "BracketLeft" || event.key === "[") {
          if (store.goBack()) event.preventDefault();
          return;
        }
        if (event.code === "BracketRight" || event.key === "]") {
          if (store.goForward()) event.preventDefault();
        }
        return;
      }
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === "ArrowLeft") {
        if (store.goBack()) event.preventDefault();
        return;
      }
      if (event.key === "ArrowRight") {
        if (store.goForward()) event.preventDefault();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, store]);
}

/** Keeps the current viewing-stack entry's label synced with the active screen. */
export function useWorkspaceNavTitleSync(meta: {
  readonly title: string;
  readonly kind: NavEntryKind;
  readonly path?: string;
  readonly enabled: boolean;
}): void {
  const store = useWorkspaceNavHistoryStore();
  const { title, kind, path, enabled } = meta;
  useEffect(() => {
    if (!enabled || !store || !title.trim()) return;
    store.syncMeta({ title, kind, ...(path ? { path } : {}) });
  }, [enabled, store, title, kind, path]);
}
