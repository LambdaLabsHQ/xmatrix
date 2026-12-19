"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  WEB_PROXY_ROUTES,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type SpaceStandbyCollaboratorRequest,
  type StandbyCollaboratorKey,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import {
  applyOptimisticCollaboratorSwitch,
  createEmptyScopedStandbyView,
  decodeStandbyCommit,
  downgradeExpiredReadySnapshot,
  EMPTY_COMMITTED_STANDBY,
  isStandbyReadyExpired,
  projectCollaboratorHint,
  projectScopedStandbyView,
  resolveCommittedRollback,
  type CommittedStandbySnapshot,
  type ScopedStandbyView,
} from "./draft-standby-state";

const WARMING_POLL_INTERVAL_MS = 1_200;
const WARMING_POLL_MAX_TICKS = 25;
const REVALIDATE_INTERVAL_MS = 120_000;
const REVALIDATE_DEDUPE_WINDOW_MS = 500;
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Hint only while the Space is in use. Opening a draft always makes its own
 * live selection, without waiting for or trusting this speculative request.
 * The daemon owns deduplication across tabs, the idle limit and refill.
 */
export function usePrepareSpaceStandby({ spaceId, userId, token, enabled }: {
  spaceId: string | null;
  userId: string | undefined;
  token: string | null | undefined;
  enabled: boolean;
}): void {
  const lastHint = useRef<{ spaceId: string; userId: string; at: number } | null>(null);
  useEffect(() => {
    if (!enabled || !spaceId || !userId || !token) return;
    const controller = new AbortController();
    const prepare = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const last = lastHint.current;
      const now = Date.now();
      if (last?.spaceId === spaceId && last.userId === userId && now - last.at < REVALIDATE_INTERVAL_MS) return;
      lastHint.current = { spaceId, userId, at: now };
      void xmatrixApiRequest<void>({
        url: WEB_PROXY_ROUTES.space_standby_prepare(spaceId),
        method: "POST",
        token,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      }).catch(() => { /* Best effort. The draft can always warm on demand. */ });
    };
    // Yield to navigation. Later activity can refresh an expired slot without
    // polling idle workspaces or reading any editor content.
    const timer = window.setTimeout(prepare, 150);
    for (const event of ["focus", "online", "pointerdown", "keydown"]) {
      window.addEventListener(event, prepare, { signal: controller.signal });
    }
    document.addEventListener("visibilitychange", prepare, { signal: controller.signal });
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [spaceId, userId, token, enabled]);
}

interface ActiveStandbyRequest {
  readonly controller: AbortController;
  readonly scopeKey: string;
  readonly mode: "initial" | "switch" | "poll";
  superseded: boolean;
  settled: boolean;
}

export interface SpaceStandbyCollaboratorState extends Omit<ScopedStandbyView, "scopeKey"> {
  readonly collaboratorHint: ChannelStandbyCollaboratorHint | undefined;
  readonly selectCollaborator: (candidate: SpaceStandbyCollaborator) => void;
  readonly retry: () => void;
  readonly resetSelection: () => void;
}

/**
 * Composes independent pure standby domain functions (`draft-standby-state.ts`)
 * with cancellable `async` + `AbortController` requests (with timeout):
 * - Interactive requests (`initial`, `retry`, `switch`) abort and displace any
 *   older in-flight poll/request so a slow or hung poll can never block a
 *   newly chosen collaborator's future revalidation.
 * - Background polls never preempt an active interactive request or stack
 *   concurrent polls, and deduplicate rapid `focus` + `visibilitychange` bursts.
 * - Every request owns its own `AbortController` identity and can only release
 *   its own slot, preventing late responses across Space/draft changes from
 *   interfering with the active scope.
 */
export function useSpaceStandbyCollaborator(input: {
  spaceId: string | null;
  token: string | null | undefined;
  enabled: boolean;
  sessionKey: string;
  /** Optional Space registration fingerprint; revalidates on change. */
  refreshKey?: string;
}): SpaceStandbyCollaboratorState {
  const { spaceId, token, enabled, sessionKey, refreshKey } = input;
  const scopeKey = `${spaceId ?? ""}\u0000${sessionKey}`;
  const willFetch = Boolean(enabled && spaceId && token);

  const [rawView, setRawView] = useState<ScopedStandbyView>(() =>
    createEmptyScopedStandbyView(scopeKey, willFetch),
  );
  const view = projectScopedStandbyView(rawView, scopeKey, willFetch);

  const scopeKeyRef = useRef(scopeKey);
  scopeKeyRef.current = scopeKey;
  const viewRef = useRef(view);
  viewRef.current = view;
  const activeRequestRef = useRef<ActiveStandbyRequest | null>(null);
  const lastPollStartedAtRef = useRef<number | null>(null);
  const preferredKeyRef = useRef<StandbyCollaboratorKey | null>(null);
  const committedRef = useRef<{ readonly scopeKey: string; readonly snapshot: CommittedStandbySnapshot }>({
    scopeKey,
    snapshot: EMPTY_COMMITTED_STANDBY,
  });

  const resetSelection = useCallback(() => {
    preferredKeyRef.current = null;
  }, []);

  const cancelActiveRequest = useCallback(() => {
    const current = activeRequestRef.current;
    if (!current) return;
    current.superseded = true;
    current.controller.abort();
    activeRequestRef.current = null;
  }, []);

  const runStandbyQuery = useCallback(async (params: {
    readonly mode: "initial" | "switch" | "poll";
    readonly preferred: StandbyCollaboratorKey | null;
    readonly warm: boolean;
    readonly burstTrigger?: boolean;
    readonly rollbackSnapshot?: CommittedStandbySnapshot;
  }) => {
    if (!spaceId || !token) return;
    const activeScope = `${spaceId}\u0000${sessionKey}`;
    const isInteractive = params.mode === "initial" || params.mode === "switch";
    const startedAt = Date.now();

    if (!isInteractive) {
      if (activeRequestRef.current !== null) return;
      if (
        params.burstTrigger
        && lastPollStartedAtRef.current !== null
        && startedAt - lastPollStartedAtRef.current < REVALIDATE_DEDUPE_WINDOW_MS
      ) {
        return;
      }
      lastPollStartedAtRef.current = startedAt;
    } else {
      // Interactive loads and switches displace and cancel any older in-flight
      // request (including a slow/hung background poll).
      cancelActiveRequest();
    }

    const controller = new AbortController();
    const request: ActiveStandbyRequest = {
      controller,
      scopeKey: activeScope,
      mode: params.mode,
      superseded: false,
      settled: false,
    };
    activeRequestRef.current = request;

    if (params.mode === "initial") {
      setRawView((prev) => ({
        ...projectScopedStandbyView(prev, activeScope, true),
        loading: true,
        error: false,
        switchError: false,
      }));
    } else if (params.mode === "switch") {
      setRawView((prev) => ({
        ...projectScopedStandbyView(prev, activeScope, false),
        switching: true,
        switchError: false,
      }));
    }

    const releaseSelf = () => {
      if (activeRequestRef.current === request) {
        activeRequestRef.current = null;
      }
    };

    const handleFailure = () => {
      if (request.settled || request.superseded || scopeKeyRef.current !== activeScope) return;
      request.settled = true;
      releaseSelf();
      const nowMs = Date.now();
      if (params.mode === "initial") {
        committedRef.current = { scopeKey: activeScope, snapshot: EMPTY_COMMITTED_STANDBY };
        setRawView({
          scopeKey: activeScope,
          collaborator: null,
          candidates: [],
          loading: false,
          switching: false,
          error: true,
          switchError: false,
          loaded: false,
        });
        return;
      }
      if (params.mode === "switch") {
        const baseline = params.rollbackSnapshot
          ?? (committedRef.current.scopeKey === activeScope
            ? committedRef.current.snapshot
            : EMPTY_COMMITTED_STANDBY);
        const restored = resolveCommittedRollback(baseline, nowMs);
        preferredKeyRef.current = restored.preferredKey;
        committedRef.current = { scopeKey: activeScope, snapshot: restored };
        setRawView((prev) => ({
          ...projectScopedStandbyView(prev, activeScope, false),
          collaborator: restored.collaborator,
          candidates: restored.candidates,
          switching: false,
          switchError: true,
        }));
        return;
      }
      const currentCommit = committedRef.current.scopeKey === activeScope
        ? committedRef.current.snapshot
        : EMPTY_COMMITTED_STANDBY;
      if (!isStandbyReadyExpired(currentCommit.readyObservedAt, nowMs)) return;
      const downgradedCommit = resolveCommittedRollback(currentCommit, nowMs);
      committedRef.current = { scopeKey: activeScope, snapshot: downgradedCommit };
      setRawView((prev) => {
        const current = projectScopedStandbyView(prev, activeScope, false);
        const downgraded = downgradeExpiredReadySnapshot(current.collaborator, current.candidates);
        return {
          ...current,
          collaborator: downgraded.collaborator,
          candidates: downgraded.candidates,
        };
      });
    };

    const timeoutId = setTimeout(() => {
      controller.abort();
      handleFailure();
    }, REQUEST_TIMEOUT_MS);

    try {
      const body: SpaceStandbyCollaboratorRequest = {
        ...(params.preferred ? { preferred: params.preferred } : {}),
        warm: params.warm,
      };
      const rawResponse = await xmatrixApiRequest<unknown>({
        url: WEB_PROXY_ROUTES.space_standby_collaborator(spaceId),
        token,
        method: "POST",
        body,
        signal: controller.signal,
      });
      if (request.settled || request.superseded || controller.signal.aborted || scopeKeyRef.current !== activeScope) {
        return;
      }
      const decoded = decodeStandbyCommit(rawResponse, params.preferred, Date.now());
      if (!decoded.ok) {
        handleFailure();
        return;
      }
      request.settled = true;
      releaseSelf();
      committedRef.current = { scopeKey: activeScope, snapshot: decoded.committed };
      preferredKeyRef.current = decoded.committed.preferredKey;
      setRawView({
        scopeKey: activeScope,
        collaborator: decoded.committed.collaborator,
        candidates: decoded.committed.candidates,
        loading: false,
        switching: false,
        error: false,
        switchError: false,
        loaded: true,
      });
    } catch {
      handleFailure();
    } finally {
      clearTimeout(timeoutId);
      releaseSelf();
    }
  }, [spaceId, token, sessionKey, cancelActiveRequest]);

  useEffect(() => {
    cancelActiveRequest();
    lastPollStartedAtRef.current = null;
    preferredKeyRef.current = null;
    committedRef.current = { scopeKey, snapshot: EMPTY_COMMITTED_STANDBY };
    setRawView(createEmptyScopedStandbyView(scopeKey, willFetch));
    if (!willFetch) return;
    void runStandbyQuery({ mode: "initial", preferred: null, warm: true });
    return () => {
      cancelActiveRequest();
    };
  }, [scopeKey, willFetch, runStandbyQuery, cancelActiveRequest]);

  useEffect(() => {
    if (!willFetch || view.collaborator?.standbyState !== "warming") return;
    const ticks = { count: 0 };
    const timer = setInterval(() => {
      if (ticks.count >= WARMING_POLL_MAX_TICKS) {
        clearInterval(timer);
        return;
      }
      ticks.count += 1;
      void runStandbyQuery({ mode: "poll", preferred: preferredKeyRef.current, warm: false });
    }, WARMING_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [willFetch, view.collaborator?.standbyState, runStandbyQuery]);

  const lastRefreshKeyRef = useRef<string | undefined>(refreshKey);
  useEffect(() => {
    const prevKey = lastRefreshKeyRef.current;
    lastRefreshKeyRef.current = refreshKey;
    if (!willFetch || prevKey === undefined || prevKey === refreshKey) return;
    void runStandbyQuery({
      mode: "poll",
      preferred: preferredKeyRef.current,
      warm: viewRef.current.collaborator === null,
    });
  }, [willFetch, refreshKey, runStandbyQuery]);

  const shouldRevalidateOnFocus = Boolean(
    willFetch && (view.collaborator !== null || view.loaded || view.error),
  );
  useEffect(() => {
    if (!shouldRevalidateOnFocus) return;
    const revalidate = (burstTrigger: boolean) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void runStandbyQuery({
        mode: "poll",
        preferred: preferredKeyRef.current,
        warm: viewRef.current.collaborator === null,
        burstTrigger,
      });
    };
    const interval = setInterval(() => revalidate(false), REVALIDATE_INTERVAL_MS);
    const onFocus = () => revalidate(true);
    const onVisibility = () => {
      if (document.visibilityState === "visible") revalidate(true);
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", onFocus);
    }
    return () => {
      clearInterval(interval);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", onFocus);
      }
    };
  }, [shouldRevalidateOnFocus, runStandbyQuery]);

  const retry = useCallback(() => {
    if (!willFetch) return;
    void runStandbyQuery({ mode: "initial", preferred: preferredKeyRef.current, warm: true });
  }, [willFetch, runStandbyQuery]);

  const selectCollaborator = useCallback((candidate: SpaceStandbyCollaborator) => {
    if (!willFetch) return;
    const activeScope = scopeKeyRef.current;
    const rollbackSnapshot = committedRef.current.scopeKey === activeScope
      ? committedRef.current.snapshot
      : {
          collaborator: viewRef.current.collaborator,
          candidates: viewRef.current.candidates,
          preferredKey: preferredKeyRef.current,
          readyObservedAt: null,
        };
    const optimistic = applyOptimisticCollaboratorSwitch(candidate, viewRef.current.candidates);
    preferredKeyRef.current = optimistic.nextKey;
    setRawView((prev) => ({
      ...projectScopedStandbyView(prev, activeScope, false),
      collaborator: optimistic.collaborator,
      candidates: optimistic.candidates,
      switching: true,
      switchError: false,
    }));
    void runStandbyQuery({
      mode: "switch",
      preferred: optimistic.nextKey,
      warm: true,
      rollbackSnapshot,
    });
  }, [willFetch, runStandbyQuery]);

  const collaboratorHint = useMemo<ChannelStandbyCollaboratorHint | undefined>(
    () => projectCollaboratorHint(view.collaborator),
    [view.collaborator],
  );

  return {
    collaborator: view.collaborator,
    candidates: view.candidates,
    loading: view.loading,
    switching: view.switching,
    error: view.error,
    switchError: view.switchError,
    loaded: view.loaded,
    collaboratorHint,
    selectCollaborator,
    retry,
    resetSelection,
  };
}
