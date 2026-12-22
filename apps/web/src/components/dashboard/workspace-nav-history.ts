"use client";

import {
  wnhCreateInitial,
  wnhInferNavEntryMeta,
  wnhNavShortcutDirection,
  wnhPlanJumpDelta,
  wnhPlanScrollRestoreTick,
  wnhPush,
  wnhReplace,
  wnhSyncOnPopState,
  wnhUpdateCurrentMeta,
  wnhUpdateCurrentScrollTop,
  type MbtNavHistoryEntry,
  type MbtNavHistoryState,
} from "#mbt/cache_history_models";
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

function toMbtState(state: NavHistoryState): MbtNavHistoryState {
  return {
    entries: state.entries.map((e) => ({
      id: e.id,
      path: e.path,
      title: e.title,
      kind: e.kind,
      hasScrollTop: e.scrollTop !== undefined,
      scrollTop: e.scrollTop ?? 0,
    })),
    index: state.index,
    nextId: state.nextId,
  };
}

function fromMbtEntry(e: MbtNavHistoryEntry): NavHistoryEntry {
  return {
    id: e.id,
    path: e.path,
    title: e.title,
    kind: e.kind as NavEntryKind,
    ...(e.hasScrollTop ? { scrollTop: e.scrollTop } : {}),
  };
}

function fromMbtState(state: MbtNavHistoryState): NavHistoryState {
  return {
    entries: state.entries.map(fromMbtEntry),
    index: state.index,
    nextId: state.nextId,
  };
}

export function normalizeNavPath(rawPath: string): string {
  try {
    const url = new URL(rawPath || "/app", "https://xmatrix.local");
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return rawPath || "/app";
  }
}

export function inferNavEntryMeta(rawPath: string): NavEntryMeta {
  let url: URL;
  try {
    url = new URL(rawPath || "/app", "https://xmatrix.local");
  } catch {
    return { title: "Workspace", kind: "view" };
  }
  const meta = wnhInferNavEntryMeta(url.pathname, url.search);
  return { title: meta.title, kind: meta.kind as NavEntryKind };
}

export function createInitialNavHistory(
  rawPath: string,
  meta?: Partial<NavEntryMeta>,
): NavHistoryState {
  const path = normalizeNavPath(rawPath);
  const inferred = inferNavEntryMeta(path);
  return fromMbtState(
    wnhCreateInitial(
      path,
      inferred.title,
      inferred.kind,
      meta?.title !== undefined,
      meta?.title ?? "",
      meta?.kind !== undefined,
      meta?.kind ?? "",
    ),
  );
}

export function pushNavHistory(
  state: NavHistoryState,
  rawPath: string,
  meta?: Partial<NavEntryMeta>,
  maxEntries = MAX_NAV_HISTORY_ENTRIES,
): { readonly state: NavHistoryState; readonly entry: NavHistoryEntry; readonly pushed: boolean } {
  const path = normalizeNavPath(rawPath);
  const inferred = inferNavEntryMeta(path);
  const res = wnhPush(
    toMbtState(state),
    path,
    inferred.title,
    inferred.kind,
    meta?.title !== undefined,
    meta?.title ?? "",
    meta?.kind !== undefined,
    meta?.kind ?? "",
    maxEntries,
  );
  if (!res.changed) return { state, entry: state.entries[state.index]!, pushed: false };
  return {
    state: fromMbtState(res.state),
    entry: fromMbtEntry(res.entry),
    pushed: res.pushed,
  };
}

export function replaceNavHistory(
  state: NavHistoryState,
  rawPath: string,
  meta?: Partial<NavEntryMeta> & { readonly preserveMeta?: boolean },
): { readonly state: NavHistoryState; readonly entry: NavHistoryEntry } {
  const path = normalizeNavPath(rawPath);
  const inferred = inferNavEntryMeta(path);
  const res = wnhReplace(
    toMbtState(state),
    path,
    inferred.title,
    inferred.kind,
    meta?.title !== undefined,
    meta?.title ?? "",
    meta?.kind !== undefined,
    meta?.kind ?? "",
    Boolean(meta?.preserveMeta),
  );
  if (!res.changed) return { state, entry: state.entries[state.index]! };
  return {
    state: fromMbtState(res.state),
    entry: fromMbtEntry(res.entry),
  };
}

export function updateCurrentNavHistoryMeta(
  state: NavHistoryState,
  meta: { readonly title: string; readonly kind: NavEntryKind; readonly path?: string },
): NavHistoryState {
  const res = wnhUpdateCurrentMeta(
    toMbtState(state),
    meta.title,
    meta.kind,
    Boolean(meta.path),
    meta.path ? normalizeNavPath(meta.path) : "",
  );
  return res.changed ? fromMbtState(res.state) : state;
}

export function updateCurrentNavHistoryScrollTop(
  state: NavHistoryState,
  rawScrollTop: number,
): NavHistoryState {
  const res = wnhUpdateCurrentScrollTop(toMbtState(state), rawScrollTop);
  return res.changed ? fromMbtState(res.state) : state;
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
  const dir = wnhNavShortcutDirection(
    event.key,
    event.code ?? "",
    event.metaKey,
    event.ctrlKey,
    event.altKey,
    event.shiftKey,
    Boolean(event.defaultPrevented),
    Boolean(event.isComposing),
    apple,
  );
  return (dir as "back" | "forward" | undefined) ?? null;
}

export function syncNavHistoryOnPopState(
  state: NavHistoryState,
  entryId: number | null,
  rawPath: string,
): NavHistoryState {
  const path = normalizeNavPath(rawPath);
  const inferred = inferNavEntryMeta(path);
  const res = wnhSyncOnPopState(
    toMbtState(state),
    entryId !== null,
    entryId ?? 0,
    path,
    inferred.title,
    inferred.kind,
  );
  return res.changed ? fromMbtState(res.state) : state;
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
    for (const listener of this.listeners) listener();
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
      if (WINDOW_STORES.get(win) === this) WINDOW_STORES.delete(win);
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
      const plan = wnhPlanScrollRestoreTick(
        Boolean(scroller),
        scroller?.scrollHeight ?? 0,
        scroller?.clientHeight ?? 0,
        targetScrollTop,
        attempts,
        SCROLL_RESTORE_MAX_FRAMES,
      );
      if (scroller && (plan.action === "set_and_abort" || plan.action === "set_and_continue")) {
        scroller.scrollTop = plan.scrollTop;
      }
      if (plan.action === "set_and_abort" || plan.action === "abort") {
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
    if (!this.win || this.state.index < 0 || this.state.index >= this.state.entries.length - 1) return false;
    this.captureCurrentScrollTop();
    this.win.history.forward();
    return true;
  }

  jumpTo(targetIndex: number): boolean {
    if (!this.win || !Number.isInteger(targetIndex)) return false;
    const delta = wnhPlanJumpDelta(targetIndex, this.state.index, this.state.entries.length);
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
