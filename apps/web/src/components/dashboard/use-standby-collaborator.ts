"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MACHINE_STANDBY_SLOT_TTL_MS,
  WEB_PROXY_ROUTES,
  standbyCollaboratorKeyEquals,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type SpaceStandbyCollaboratorRequest,
  type SpaceStandbyCollaboratorResponse,
  type StandbyCollaboratorKey,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";

const WARMING_POLL_INTERVAL_MS = 1_200;
const WARMING_POLL_MAX_TICKS = 25;
const READY_REVALIDATE_INTERVAL_MS = 120_000;

interface ScopedStandbyState {
  readonly scopeKey: string;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
}

function emptyScopedState(scopeKey: string, loading: boolean): ScopedStandbyState {
  return {
    scopeKey,
    collaborator: null,
    candidates: [],
    loading,
    switching: false,
    error: false,
    switchError: false,
    loaded: false,
  };
}

/**
 * Synchronously projects `state` for `currentScopeKey` so switching Spaces or
 * starting a new draft NEVER exposes the previous Space/draft's collaborator
 * or first-reply hint, even during the very first React commit before effects run.
 */
export function projectScopedStandbyState(
  state: ScopedStandbyState,
  currentScopeKey: string,
  willFetch: boolean,
): ScopedStandbyState {
  return state.scopeKey === currentScopeKey
    ? state
    : emptyScopedState(currentScopeKey, willFetch);
}

export interface SpaceStandbyCollaboratorState {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
  readonly collaboratorHint: ChannelStandbyCollaboratorHint | undefined;
  readonly selectCollaborator: (candidate: SpaceStandbyCollaborator) => void;
  readonly retry: () => void;
  readonly resetSelection: () => void;
}

/**
 * Queries and proactively warms the concrete standby AI collaborator for a new
 * Flow draft. Polls lightly ONLY while the selected collaborator is actively
 * transitioning from `warming` -> `ready` on its Machine Daemon, and revalidates
 * on focus/visibility/catalog changes so an open page stays current.
 */
export function useSpaceStandbyCollaborator(input: {
  spaceId: string | null;
  token: string | null | undefined;
  enabled: boolean;
  sessionKey: string;
  /** Optional Space registration fingerprint; when it changes on an open page with no active standby AI, re-queries automatically. */
  refreshKey?: string;
}): SpaceStandbyCollaboratorState {
  const { spaceId, token, enabled, sessionKey, refreshKey } = input;
  const scopeKey = `${spaceId ?? ""}\u0000${sessionKey}`;
  const willFetch = Boolean(enabled && spaceId && token);
  const [rawState, setRawState] = useState<ScopedStandbyState>(() => emptyScopedState(scopeKey, willFetch));
  const state = projectScopedStandbyState(rawState, scopeKey, willFetch);

  const requestSeqRef = useRef(0);
  const interactiveSeqRef = useRef(0);
  const scopeKeyRef = useRef(scopeKey);
  scopeKeyRef.current = scopeKey;
  const preferredKeyRef = useRef<StandbyCollaboratorKey | null>(null);
  const readyObservedAtRef = useRef<number | null>(null);
  const committedSnapshotRef = useRef<{
    scopeKey: string;
    collaborator: SpaceStandbyCollaborator | null;
    candidates: readonly SpaceStandbyCollaborator[];
    preferredKey: StandbyCollaboratorKey | null;
  }>({ scopeKey, collaborator: null, candidates: [], preferredKey: null });

  const resetSelection = useCallback(() => {
    preferredKeyRef.current = null;
  }, []);

  const fetchStandby = useCallback(async (
    preferred: StandbyCollaboratorKey | null,
    warm: boolean,
    mode: "initial" | "switch" | "poll",
    rollbackOnSwitchFailure?: {
      readonly collaborator: SpaceStandbyCollaborator | null;
      readonly candidates: readonly SpaceStandbyCollaborator[];
      readonly preferredKey: StandbyCollaboratorKey | null;
    },
  ) => {
    if (!spaceId || !token) return;
    // Never let a background focus/visibility/interval poll preempt or discard
    // an in-flight user-initiated initial load or collaborator switch.
    if (mode === "poll" && interactiveSeqRef.current !== 0) return;
    const activeScope = `${spaceId}\u0000${sessionKey}`;
    const isInteractive = mode === "initial" || mode === "switch";
    const seq = ++requestSeqRef.current;
    if (isInteractive) interactiveSeqRef.current = seq;
    if (mode === "initial") {
      setRawState((prev) => ({
        ...projectScopedStandbyState(prev, activeScope, true),
        loading: true,
        error: false,
        switchError: false,
      }));
    } else if (mode === "switch") {
      setRawState((prev) => ({
        ...projectScopedStandbyState(prev, activeScope, false),
        switching: true,
        switchError: false,
      }));
    }
    try {
      const body: SpaceStandbyCollaboratorRequest = {
        ...(preferred ? { preferred } : {}),
        warm,
      };
      const response = await xmatrixApiRequest<SpaceStandbyCollaboratorResponse>({
        url: WEB_PROXY_ROUTES.space_standby_collaborator(spaceId),
        token,
        method: "POST",
        body,
      });
      if (requestSeqRef.current !== seq || scopeKeyRef.current !== activeScope) return;
      const nextCollaborator = response.collaborator ?? null;
      const nextCandidates = Array.isArray(response.candidates) ? response.candidates : [];
      readyObservedAtRef.current = nextCollaborator?.standbyState === "ready" ? Date.now() : null;
      const confirmedPreferred = nextCollaborator
        ? {
            ownerUserId: nextCollaborator.ownerUserId,
            machineId: nextCollaborator.machineId,
            harness: nextCollaborator.harness,
          }
        : preferred;
      committedSnapshotRef.current = {
        scopeKey: activeScope,
        collaborator: nextCollaborator,
        candidates: nextCandidates,
        preferredKey: preferred ? confirmedPreferred : null,
      };
      setRawState({
        scopeKey: activeScope,
        collaborator: nextCollaborator,
        candidates: nextCandidates,
        loading: false,
        switching: false,
        error: false,
        switchError: false,
        loaded: true,
      });
    } catch {
      if (requestSeqRef.current !== seq || scopeKeyRef.current !== activeScope) return;
      if (mode === "initial") {
        readyObservedAtRef.current = null;
        committedSnapshotRef.current = {
          scopeKey: activeScope,
          collaborator: null,
          candidates: [],
          preferredKey: null,
        };
        setRawState({
          scopeKey: activeScope,
          collaborator: null,
          candidates: [],
          loading: false,
          switching: false,
          error: true,
          switchError: false,
          loaded: false,
        });
      } else if (mode === "switch") {
        const fallback = rollbackOnSwitchFailure
          ?? (committedSnapshotRef.current.scopeKey === activeScope
            ? committedSnapshotRef.current
            : { collaborator: null, candidates: [], preferredKey: null });
        preferredKeyRef.current = fallback.preferredKey;
        readyObservedAtRef.current = fallback.collaborator?.standbyState === "ready" ? Date.now() : null;
        setRawState((prev) => ({
          ...projectScopedStandbyState(prev, activeScope, false),
          collaborator: fallback.collaborator,
          candidates: fallback.candidates,
          switching: false,
          switchError: true,
        }));
      } else if (
        mode === "poll"
        && readyObservedAtRef.current !== null
        && Date.now() - readyObservedAtRef.current >= MACHINE_STANDBY_SLOT_TTL_MS
      ) {
        // Never leave a stale "Ready" badge past the 30-minute daemon slot TTL
        // when background revalidation fails (e.g. network hiccup or 500).
        readyObservedAtRef.current = null;
        setRawState((prev) => {
          const current = projectScopedStandbyState(prev, activeScope, false);
          return current.collaborator?.standbyState === "ready"
            ? {
                ...current,
                collaborator: { ...current.collaborator, standbyState: "online" },
              }
            : current;
        });
      }
    } finally {
      if (isInteractive && interactiveSeqRef.current === seq) {
        interactiveSeqRef.current = 0;
      }
    }
  }, [spaceId, token, sessionKey]);

  useEffect(() => {
    requestSeqRef.current += 1;
    interactiveSeqRef.current = 0;
    preferredKeyRef.current = null;
    readyObservedAtRef.current = null;
    committedSnapshotRef.current = {
      scopeKey,
      collaborator: null,
      candidates: [],
      preferredKey: null,
    };
    setRawState(emptyScopedState(scopeKey, willFetch));
    if (!willFetch) return;
    void fetchStandby(null, true, "initial");
  }, [scopeKey, willFetch, fetchStandby]);

  const retry = useCallback(() => {
    if (!willFetch) return;
    void fetchStandby(preferredKeyRef.current, true, "initial");
  }, [willFetch, fetchStandby]);

  useEffect(() => {
    if (!willFetch || state.collaborator?.standbyState !== "warming") return;
    let cancelled = false;
    let ticks = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (cancelled || ticks >= WARMING_POLL_MAX_TICKS) return;
      timer = setTimeout(() => {
        ticks += 1;
        void fetchStandby(preferredKeyRef.current, false, "poll").then(() => {
          if (!cancelled) schedule();
        });
      }, WARMING_POLL_INTERVAL_MS);
    };
    schedule();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [willFetch, state.collaborator?.standbyState, fetchStandby]);

  const lastRefreshKeyRef = useRef<string | undefined>(refreshKey);

  useEffect(() => {
    const prevKey = lastRefreshKeyRef.current;
    lastRefreshKeyRef.current = refreshKey;
    if (!willFetch) return;
    if (prevKey === undefined || prevKey === refreshKey) return;
    if (state.collaborator) return;
    void fetchStandby(preferredKeyRef.current, true, "poll");
  }, [willFetch, refreshKey, state.collaborator, fetchStandby]);

  const shouldRevalidateOnFocus = Boolean(
    state.collaborator?.standbyState === "ready"
    || (state.loaded && !state.collaborator)
    || state.error,
  );
  const warmOnRevalidate = !state.collaborator;

  useEffect(() => {
    if (!willFetch || !shouldRevalidateOnFocus) return;
    let cancelled = false;
    const revalidate = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchStandby(preferredKeyRef.current, warmOnRevalidate, "poll");
    };
    const interval = setInterval(revalidate, READY_REVALIDATE_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") revalidate();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", revalidate);
    }
    return () => {
      cancelled = true;
      clearInterval(interval);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", revalidate);
      }
    };
  }, [willFetch, shouldRevalidateOnFocus, warmOnRevalidate, fetchStandby]);

  const selectCollaborator = useCallback((candidate: SpaceStandbyCollaborator) => {
    const rollback = committedSnapshotRef.current.scopeKey === scopeKeyRef.current
      ? {
          collaborator: committedSnapshotRef.current.collaborator,
          candidates: committedSnapshotRef.current.candidates,
          preferredKey: committedSnapshotRef.current.preferredKey,
        }
      : {
          collaborator: state.collaborator,
          candidates: state.candidates,
          preferredKey: preferredKeyRef.current,
        };
    const nextKey: StandbyCollaboratorKey = {
      ownerUserId: candidate.ownerUserId,
      machineId: candidate.machineId,
      harness: candidate.harness,
    };
    preferredKeyRef.current = nextKey;
    const optimisticState =
      candidate.standbyState === "ready"
        ? "ready"
        : candidate.warmCapable
          ? "warming"
          : "online";
    const nextCollaborator: SpaceStandbyCollaborator = {
      ...candidate,
      standbyState: optimisticState,
    };
    const activeScope = scopeKeyRef.current;
    setRawState((prev) => {
      const current = projectScopedStandbyState(prev, activeScope, false);
      return {
        ...current,
        collaborator: nextCollaborator,
        candidates: current.candidates.map((item) =>
          standbyCollaboratorKeyEquals(item, nextKey) ? nextCollaborator : item,
        ),
        switching: true,
        switchError: false,
      };
    });
    void fetchStandby(nextKey, true, "switch", rollback);
  }, [fetchStandby, state.collaborator, state.candidates]);

  const collaboratorHint = useMemo<ChannelStandbyCollaboratorHint | undefined>(() => {
    if (!state.collaborator) return undefined;
    return {
      ownerUserId: state.collaborator.ownerUserId,
      machineId: state.collaborator.machineId,
      harness: state.collaborator.harness,
      agentName: state.collaborator.agentName,
      ...(state.collaborator.model ? { model: state.collaborator.model } : {}),
      ...(state.collaborator.effort ? { effort: state.collaborator.effort } : {}),
    };
  }, [state.collaborator]);

  return {
    collaborator: state.collaborator,
    candidates: state.candidates,
    loading: state.loading,
    switching: state.switching,
    error: state.error,
    switchError: state.switchError,
    loaded: state.loaded,
    collaboratorHint,
    selectCollaborator,
    retry,
    resetSelection,
  };
}
