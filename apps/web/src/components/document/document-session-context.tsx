"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { pageAuthorColor } from "@xmatrix/protocol";
import { DocumentSessionPool } from "@/lib/document/document-session-pool";
import { warmSessionPoolBudget } from "@/lib/document/warm-session-lru-pool";
import { preloadDocumentEditor } from "./lazy-document-editor";
import { preloadPagesSurface } from "./lazy-pages-surface";

const HOVER_PREWARM_DEBOUNCE_MS = 100;

export interface DocumentSessionPoolContextValue {
  readonly pool: DocumentSessionPool;
  /** Debounced hover prewarm (default ~100ms) or immediate (`immediate: true`) on pointerdown/focus. */
  readonly prewarmDocument: (pageId: string, options?: { readonly immediate?: boolean }) => void;
  readonly cancelPrewarm: (pageId?: string) => void;
  readonly evictDocument: (pageId: string) => void;
}

const DocumentSessionPoolContext = createContext<DocumentSessionPoolContextValue | null>(null);

/**
 * Owns a per-workspace `DocumentSessionPool` with zero module-level state.
 * Mounted above both Flow and Memory surfaces in `WorkspaceShellView` so
 * switching between Flow and Memory (or between Memory documents) never tears
 * down warm document CRDT sockets.
 */
export function DocumentSessionPoolProvider({
  spaceId,
  userId,
  userName,
  token,
  children,
}: {
  readonly spaceId: string | null | undefined;
  readonly userId: string | null | undefined;
  readonly userName: string;
  readonly token: string | null | undefined;
  readonly children: ReactNode;
}) {
  const [pool] = useState(() => new DocumentSessionPool(warmSessionPoolBudget()));
  const latestRef = useRef({ spaceId, userId, userName, token });
  latestRef.current = { spaceId, userId, userName, token };
  const hoverTimerRef = useRef<{ pageId: string; id: number } | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current.id);
      hoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearHoverTimer();
    pool.setScope(spaceId ?? null, userId ?? null, token ?? null);
  }, [spaceId, userId, token, pool, clearHoverTimer]);

  useEffect(() => () => {
    clearHoverTimer();
    pool.destroyAll();
  }, [pool, clearHoverTimer]);

  const runPrewarm = useCallback((pageId: string) => {
    const cur = latestRef.current;
    if (!cur.spaceId || !cur.userId || !cur.token || !pageId) return;
    void preloadPagesSurface().catch(() => undefined);
    void preloadDocumentEditor().catch(() => undefined);
    pool.prewarm({
      spaceId: cur.spaceId,
      pageId,
      userId: cur.userId,
      token: cur.token,
      user: {
        id: cur.userId,
        name: cur.userName,
        color: pageAuthorColor({ kind: "user", id: cur.userId }),
      },
    });
  }, [pool]);

  const prewarmDocument = useCallback((pageId: string, options?: { readonly immediate?: boolean }) => {
    if (!pageId) return;
    void preloadPagesSurface().catch(() => undefined);
    void preloadDocumentEditor().catch(() => undefined);
    if (options?.immediate) {
      clearHoverTimer();
      runPrewarm(pageId);
      return;
    }
    if (hoverTimerRef.current?.pageId === pageId) return;
    clearHoverTimer();
    const id = window.setTimeout(() => {
      hoverTimerRef.current = null;
      runPrewarm(pageId);
    }, HOVER_PREWARM_DEBOUNCE_MS);
    hoverTimerRef.current = { pageId, id };
  }, [clearHoverTimer, runPrewarm]);

  const cancelPrewarm = useCallback((pageId?: string) => {
    if (!pageId || hoverTimerRef.current?.pageId === pageId) {
      clearHoverTimer();
    }
  }, [clearHoverTimer]);

  const evictDocument = useCallback((pageId: string) => {
    const curSpaceId = latestRef.current.spaceId;
    if (!curSpaceId || !pageId) return;
    pool.evict(curSpaceId, pageId);
  }, [pool]);

  const value = useMemo<DocumentSessionPoolContextValue>(() => ({
    pool,
    prewarmDocument,
    cancelPrewarm,
    evictDocument,
  }), [pool, prewarmDocument, cancelPrewarm, evictDocument]);

  return (
    <DocumentSessionPoolContext.Provider value={value}>
      {children}
    </DocumentSessionPoolContext.Provider>
  );
}

/** Returns the active workspace `DocumentSessionPool`, or `null` when rendered standalone. */
export function useDocumentSessionPool(): DocumentSessionPoolContextValue | null {
  return useContext(DocumentSessionPoolContext);
}
