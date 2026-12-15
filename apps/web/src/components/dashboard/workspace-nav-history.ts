"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

export const MAX_NAV_HISTORY_ENTRIES = 100;
export const NAV_HISTORY_ENTRY_ID_KEY = "__xmatrixNavEntryId";

export type NavEntryKind = "flow" | "page" | "overview" | "view";

export interface NavEntryMeta {
  readonly title: string;
  readonly kind: NavEntryKind;
}

export interface NavHistoryEntry {
  readonly id: number;
  readonly path: string;
  readonly title: string;
  readonly kind: NavEntryKind;
  readonly scrollTop?: number;
}

export interface NavHistoryState {
  readonly entries: readonly NavHistoryEntry[];
  readonly index: number;
  readonly nextId: number;
}

export interface NavHistoryMenuItem {
  readonly entry: NavHistoryEntry;
  readonly index: number;
}

export interface NavHistorySnapshot {
  readonly entries: readonly NavHistoryEntry[];
  readonly index: number;
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
  readonly previousEntry: NavHistoryEntry | null;
  readonly nextEntry: NavHistoryEntry | null;
  /** Entries before the current page, most recent first. */
  readonly backEntries: readonly NavHistoryMenuItem[];
  /** Entries after the current page, nearest first. */
  readonly forwardEntries: readonly NavHistoryMenuItem[];
}

const VIEW_SEGMENT_TITLES: Readonly<Record<string, string>> = {
  pages: "Memory",
  memory: "Memory",
  messages: "Flow",
  flow: "Flow",
  direct: "Flow",
  channels: "Flow",
  c: "Flow",
  status: "Agents",
  agents: "Agents",
  roles: "Agents",
  machines: "Machines",
  local: "This Machine",
  apps: "App",
  import: "Import",
  activity: "Activity",
  team: "Team",
  profile: "Profile",
  settings: "Settings",
  admin: "Platform admin",
  more: "More",
  automation: "Memory",
};

export function normalizeNavPath(rawPath: string): string {
  try {
    const url = new URL(rawPath || "/app", "https://xmatrix.local");
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return rawPath || "/app";
  }
}

export function navPathBase(rawPath: string): string {
  const normalized = normalizeNavPath(rawPath);
  const hashIndex = normalized.indexOf("#");
  return hashIndex >= 0 ? normalized.slice(0, hashIndex) : normalized;
}

export function inferNavEntryMeta(rawPath: string): NavEntryMeta {
  let url: URL;
  try {
    url = new URL(rawPath || "/app", "https://xmatrix.local");
  } catch {
    return { title: "Workspace", kind: "view" };
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0] !== "app") {
    return { title: "Workspace", kind: "view" };
  }
  const child = segments[2] ?? (segments.length === 2 ? segments[1] : null);
  if (child === "channels" || child === "c") {
    if (segments[3]) return { title: "Flow", kind: "flow" };
    return { title: "Flow", kind: "view" };
  }
  if (child === "pages" || child === "memory" || child === "automation") {
    const pageParam = url.searchParams.get("page")?.trim();
    if (!pageParam || pageParam === "overview") {
      return { title: "Overview", kind: "overview" };
    }
    return { title: "Memory", kind: "page" };
  }
  if (child && VIEW_SEGMENT_TITLES[child]) {
    return { title: VIEW_SEGMENT_TITLES[child]!, kind: "view" };
  }
  const queryView = url.searchParams.get("view")?.trim();
  if (queryView && VIEW_SEGMENT_TITLES[queryView]) {
    return { title: VIEW_SEGMENT_TITLES[queryView]!, kind: "view" };
  }
  return { title: "Flow", kind: "view" };
}

export function createInitialNavHistory(
  rawPath: string,
  meta?: Partial<NavEntryMeta>,
): NavHistoryState {
  const path = normalizeNavPath(rawPath);
  const inferred = inferNavEntryMeta(path);
  return {
    entries: [{
      id: 1,
      path,
      title: meta?.title?.trim() || inferred.title,
      kind: meta?.kind ?? inferred.kind,
    }],
    index: 0,
    nextId: 2,
  };
}

export function pushNavHistory(
  state: NavHistoryState,
  rawPath: string,
  meta?: Partial<NavEntryMeta>,
  maxEntries = MAX_NAV_HISTORY_ENTRIES,
): { readonly state: NavHistoryState; readonly entry: NavHistoryEntry; readonly pushed: boolean } {
  const path = normalizeNavPath(rawPath);
  if (state.entries.length === 0 || state.index < 0 || state.index >= state.entries.length) {
    const initial = createInitialNavHistory(path, meta);
    return { state: initial, entry: initial.entries[0]!, pushed: true };
  }
  const current = state.entries[state.index]!;
  if (current.path === path) {
    return { state, entry: current, pushed: false };
  }
  const inferred = inferNavEntryMeta(path);
  const entry: NavHistoryEntry = {
    id: state.nextId,
    path,
    title: meta?.title?.trim() || inferred.title,
    kind: meta?.kind ?? inferred.kind,
  };
  const limit = Math.max(1, maxEntries);
  const retained = state.entries.slice(0, state.index + 1);
  retained.push(entry);
  const entries = retained.length > limit ? retained.slice(retained.length - limit) : retained;
  return {
    state: {
      entries,
      index: entries.length - 1,
      nextId: state.nextId + 1,
    },
    entry,
    pushed: true,
  };
}

export function replaceNavHistory(
  state: NavHistoryState,
  rawPath: string,
  meta?: Partial<NavEntryMeta> & { readonly preserveMeta?: boolean },
): { readonly state: NavHistoryState; readonly entry: NavHistoryEntry } {
  const path = normalizeNavPath(rawPath);
  if (state.entries.length === 0 || state.index < 0 || state.index >= state.entries.length) {
    const initial = createInitialNavHistory(path, meta);
    return { state: initial, entry: initial.entries[0]! };
  }
  const current = state.entries[state.index]!;
  const keepMeta = Boolean(meta?.preserveMeta) || navPathBase(current.path) === navPathBase(path);
  const inferred = inferNavEntryMeta(path);
  const nextEntry: NavHistoryEntry = {
    id: current.id,
    path,
    title: meta?.title?.trim() || (keepMeta ? current.title : inferred.title),
    kind: meta?.kind ?? (keepMeta ? current.kind : inferred.kind),
  };
  if (
    current.path === nextEntry.path
    && current.title === nextEntry.title
    && current.kind === nextEntry.kind
  ) {
    return { state, entry: current };
  }
  const entries = state.entries.slice();
  entries[state.index] = nextEntry;
  return {
    state: { ...state, entries },
    entry: nextEntry,
  };
}

export function updateCurrentNavHistoryMeta(
  state: NavHistoryState,
  meta: { readonly title: string; readonly kind: NavEntryKind; readonly path?: string },
): NavHistoryState {
  if (state.entries.length === 0 || state.index < 0 || state.index >= state.entries.length) {
    return state;
  }
  const current = state.entries[state.index]!;
  if (meta.path && navPathBase(meta.path) !== navPathBase(current.path)) {
    return state;
  }
  const trimmedTitle = meta.title.trim();
  if (!trimmedTitle) return state;
  if (current.title === trimmedTitle && current.kind === meta.kind) {
    return state;
  }
  const entries = state.entries.slice();
  entries[state.index] = {
    ...current,
    title: trimmedTitle,
    kind: meta.kind,
  };
  return { ...state, entries };
}

export function updateCurrentNavHistoryScrollTop(
  state: NavHistoryState,
  rawScrollTop: number,
): NavHistoryState {
  if (state.entries.length === 0 || state.index < 0 || state.index >= state.entries.length) {
    return state;
  }
  const scrollTop = Number.isFinite(rawScrollTop) && rawScrollTop > 0 ? Math.round(rawScrollTop) : 0;
  const current = state.entries[state.index]!;
  if ((current.scrollTop ?? 0) === scrollTop) {
    return state;
  }
  const entries = state.entries.slice();
  entries[state.index] = { ...current, scrollTop };
  return { ...state, entries };
}

export function navShortcutDirection(
  event: {
    readonly key: string;
    readonly code?: string;
    readonly metaKey: boolean;
    readonly ctrlKey: boolean;
    readonly altKey: boolean;
    readonly shiftKey: boolean;
    readonly defaultPrevented?: boolean;
    readonly isComposing?: boolean;
  },
  apple: boolean,
): "back" | "forward" | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (apple) {
    if (event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      if (event.code === "BracketLeft" || event.key === "[") return "back";
      if (event.code === "BracketRight" || event.key === "]") return "forward";
    }
    if (event.ctrlKey && !event.metaKey && !event.altKey) {
      if (!event.shiftKey && (event.code === "Minus" || event.key === "-")) return "back";
      if (event.shiftKey && (event.code === "Minus" || event.key === "_" || event.key === "-")) return "forward";
    }
    return null;
  }
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.key === "ArrowLeft") return "back";
  if (event.key === "ArrowRight") return "forward";
  return null;
}

export function syncNavHistoryOnPopState(
  state: NavHistoryState,
  entryId: number | null,
  rawPath: string,
): NavHistoryState {
  const path = normalizeNavPath(rawPath);
  if (entryId !== null) {
    const targetIndex = state.entries.findIndex((entry) => entry.id === entryId);
    if (targetIndex >= 0) {
      const target = state.entries[targetIndex]!;
      if (state.index === targetIndex && target.path === path) {
        return state;
      }
      if (target.path === path) {
        return { ...state, index: targetIndex };
      }
      const entries = state.entries.slice();
      entries[targetIndex] = { ...target, path };
      return { ...state, entries, index: targetIndex };
    }
  }

  if (state.index > 0 && state.entries[state.index - 1]?.path === path) {
    return { ...state, index: state.index - 1 };
  }
  if (state.index >= 0 && state.index + 1 < state.entries.length && state.entries[state.index + 1]?.path === path) {
    return { ...state, index: state.index + 1 };
  }

  const inferred = inferNavEntryMeta(path);
  const id = entryId ?? state.nextId;
  return {
    entries: [{ id, path, title: inferred.title, kind: inferred.kind }],
    index: 0,
    nextId: Math.max(state.nextId + 1, id + 1),
  };
}

export function buildNavHistorySnapshot(state: NavHistoryState): NavHistorySnapshot {
  const canGoBack = state.index > 0;
  const canGoForward = state.index >= 0 && state.index < state.entries.length - 1;
  const backEntries: NavHistoryMenuItem[] = [];
  for (let i = state.index - 1; i >= 0; i -= 1) {
    backEntries.push({ entry: state.entries[i]!, index: i });
  }
  const forwardEntries: NavHistoryMenuItem[] = [];
  for (let i = state.index + 1; i < state.entries.length; i += 1) {
    forwardEntries.push({ entry: state.entries[i]!, index: i });
  }
  return {
    entries: state.entries,
    index: state.index,
    canGoBack,
    canGoForward,
    previousEntry: canGoBack ? state.entries[state.index - 1] ?? null : null,
    nextEntry: canGoForward ? state.entries[state.index + 1] ?? null : null,
    backEntries,
    forwardEntries,
  };
}

export function readNavEntryIdFromState(historyState: unknown): number | null {
  if (!historyState || typeof historyState !== "object") return null;
  const value = (historyState as Record<string, unknown>)[NAV_HISTORY_ENTRY_ID_KEY];
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

export function withNavEntryId(
  state: Record<string, unknown> | null,
  entryId: number | null,
): Record<string, unknown> | null {
  if (entryId === null) return state;
  return { ...state, [NAV_HISTORY_ENTRY_ID_KEY]: entryId };
}

const EMPTY_STATE: NavHistoryState = { entries: [], index: -1, nextId: 1 };
const SERVER_SNAPSHOT: NavHistorySnapshot = buildNavHistorySnapshot(EMPTY_STATE);
const WINDOW_STORES = new WeakMap<Window, WorkspaceNavHistoryStore>();

const SCROLL_RESTORE_MAX_FRAMES = 12;

function windowFullPath(win: Window): string {
  return `${win.location.pathname}${win.location.search}${win.location.hash}`;
}

function findActiveDocumentScroller(win: Window): HTMLElement | null {
  const candidates = win.document.querySelectorAll<HTMLElement>(
    ".app-main .app-page-article, .app-main .app-tool-detail-scroll",
  );
  for (const node of candidates) {
    if (node.offsetParent !== null && node.clientHeight > 0) return node;
  }
  return null;
}

/**
 * Per-session viewing-stack owner bound to the signed-in workspace shell.
 * Unmounting or switching accounts disposes the stack and detaches `popstate`,
 * ensuring page titles and history never leak across sessions.
 */
export class WorkspaceNavHistoryStore {
  readonly ownerKey: string;
  private state: NavHistoryState = EMPTY_STATE;
  private cachedSnapshotState: NavHistoryState = EMPTY_STATE;
  private cachedSnapshot: NavHistorySnapshot = SERVER_SNAPSHOT;
  private readonly listeners = new Set<() => void>();
  private win: Window | null = null;
  private pendingScrollRestore: { readonly entryId: number; readonly scrollTop: number } | null = null;
  private cancelScrollRestore: (() => void) | null = null;

  constructor(ownerKey = "") {
    this.ownerKey = ownerKey;
  }

  private captureCurrentScrollTop(): void {
    if (!this.win) return;
    const scroller = findActiveDocumentScroller(this.win);
    if (!scroller) return;
    this.setState(updateCurrentNavHistoryScrollTop(this.state, scroller.scrollTop));
  }

  private stopScrollRestore(): void {
    this.cancelScrollRestore?.();
    this.cancelScrollRestore = null;
  }

  private readonly handlePopState = () => {
    if (!this.win) return;
    this.stopScrollRestore();
    this.captureCurrentScrollTop();
    const entryId = readNavEntryIdFromState(this.win.history.state);
    const path = windowFullPath(this.win);
    const next = syncNavHistoryOnPopState(this.state, entryId, path);
    const target = next.index >= 0 ? next.entries[next.index] ?? null : null;
    this.pendingScrollRestore = target && target.scrollTop && target.scrollTop > 0 && !path.includes("#")
      ? { entryId: target.id, scrollTop: target.scrollTop }
      : null;
    this.setState(next);
  };

  private setState(next: NavHistoryState): void {
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) {
      listener();
    }
  }

  mount(win: Window): () => void {
    this.win = win;
    WINDOW_STORES.set(win, this);
    const path = windowFullPath(win);
    const existingId = readNavEntryIdFromState(win.history.state);
    const initial = createInitialNavHistory(path);
    if (existingId !== null) {
      this.setState({
        entries: [{ ...initial.entries[0]!, id: existingId }],
        index: 0,
        nextId: existingId + 1,
      });
    } else {
      this.setState(initial);
      const rawState = win.history.state && typeof win.history.state === "object"
        ? (win.history.state as Record<string, unknown>)
        : null;
      try {
        win.history.replaceState(withNavEntryId(rawState, initial.entries[0]!.id), "", path);
      } catch {
        // Restricted history contexts keep in-memory tracking only.
      }
    }
    win.addEventListener("popstate", this.handlePopState);
    return () => {
      this.stopScrollRestore();
      this.pendingScrollRestore = null;
      win.removeEventListener("popstate", this.handlePopState);
      if (WINDOW_STORES.get(win) === this) {
        WINDOW_STORES.delete(win);
      }
      this.win = null;
    };
  }

  recordPush(path: string): number | null {
    this.stopScrollRestore();
    this.pendingScrollRestore = null;
    this.captureCurrentScrollTop();
    const result = pushNavHistory(this.state, path);
    this.setState(result.state);
    return result.entry.id;
  }

  recordReplace(path: string, options?: { readonly preserveMeta?: boolean }): number | null {
    const result = replaceNavHistory(this.state, path, options);
    this.setState(result.state);
    return result.entry.id;
  }

  syncMeta(meta: { readonly title: string; readonly kind: NavEntryKind; readonly path?: string }): void {
    this.setState(updateCurrentNavHistoryMeta(this.state, meta));
  }

  consumePendingScrollRestore(): void {
    if (!this.win || !this.pendingScrollRestore) return;
    const current = this.state.index >= 0 ? this.state.entries[this.state.index] ?? null : null;
    if (!current || current.id !== this.pendingScrollRestore.entryId) return;
    const targetScrollTop = this.pendingScrollRestore.scrollTop;
    this.pendingScrollRestore = null;
    this.stopScrollRestore();

    const win = this.win;
    let frameId = 0;
    let attempts = 0;
    let cancelled = false;
    const abort = () => {
      if (cancelled) return;
      cancelled = true;
      if (frameId) win.cancelAnimationFrame(frameId);
      win.removeEventListener("wheel", abort, true);
      win.removeEventListener("pointerdown", abort, true);
      win.removeEventListener("touchstart", abort, true);
      win.removeEventListener("keydown", abort, true);
      if (this.cancelScrollRestore === abort) this.cancelScrollRestore = null;
    };
    this.cancelScrollRestore = abort;
    win.addEventListener("wheel", abort, { capture: true, passive: true });
    win.addEventListener("pointerdown", abort, { capture: true, passive: true });
    win.addEventListener("touchstart", abort, { capture: true, passive: true });
    win.addEventListener("keydown", abort, { capture: true, passive: true });

    const tick = () => {
      if (cancelled) return;
      attempts += 1;
      const scroller = findActiveDocumentScroller(win);
      if (scroller) {
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (maxScroll >= targetScrollTop) {
          scroller.scrollTop = targetScrollTop;
          abort();
          return;
        }
        if (maxScroll > 0) {
          scroller.scrollTop = maxScroll;
        }
      }
      if (attempts >= SCROLL_RESTORE_MAX_FRAMES) {
        abort();
        return;
      }
      frameId = win.requestAnimationFrame(tick);
    };
    frameId = win.requestAnimationFrame(tick);
  }

  goBack(): boolean {
    if (!this.win || this.state.index <= 0) return false;
    this.captureCurrentScrollTop();
    this.win.history.back();
    return true;
  }

  goForward(): boolean {
    if (!this.win || this.state.index < 0 || this.state.index >= this.state.entries.length - 1) {
      return false;
    }
    this.captureCurrentScrollTop();
    this.win.history.forward();
    return true;
  }

  jumpTo(targetIndex: number): boolean {
    if (!this.win || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= this.state.entries.length) {
      return false;
    }
    const delta = targetIndex - this.state.index;
    if (delta === 0) return false;
    this.captureCurrentScrollTop();
    this.win.history.go(delta);
    return true;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): NavHistorySnapshot => {
    if (this.cachedSnapshotState !== this.state) {
      this.cachedSnapshotState = this.state;
      this.cachedSnapshot = buildNavHistorySnapshot(this.state);
    }
    return this.cachedSnapshot;
  };
}

export const WorkspaceNavHistoryContext = createContext<WorkspaceNavHistoryStore | null>(null);

export function useWorkspaceNavHistoryStore(): WorkspaceNavHistoryStore | null {
  return useContext(WorkspaceNavHistoryContext);
}

const NOOP_SUBSCRIBE = () => () => {};
const EMPTY_GET_SNAPSHOT = () => SERVER_SNAPSHOT;

export function useWorkspaceNavHistory(): NavHistorySnapshot {
  const store = useContext(WorkspaceNavHistoryContext);
  return useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    store ? store.getSnapshot : EMPTY_GET_SNAPSHOT,
    EMPTY_GET_SNAPSHOT,
  );
}

export function recordNavHistoryPush(path: string): number | null {
  if (typeof window === "undefined") return null;
  return WINDOW_STORES.get(window)?.recordPush(path) ?? null;
}

export function recordNavHistoryReplace(
  path: string,
  options?: { readonly preserveMeta?: boolean },
): number | null {
  if (typeof window === "undefined") return null;
  return WINDOW_STORES.get(window)?.recordReplace(path, options) ?? null;
}
