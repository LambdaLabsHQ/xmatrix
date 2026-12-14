"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MACHINE_STANDBY_SLOT_TTL_MS,
  WEB_PROXY_ROUTES,
  standbyCollaboratorKeyEquals,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type SpaceStandbyCollaboratorRequest,
  type StandbyCollaboratorKey,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { parseStandbyCollaboratorResponse } from "./draft-standby-state";

const WARMING_POLL_INTERVAL_MS = 1_200;
const WARMING_POLL_MAX_TICKS = 25;
const READY_REVALIDATE_INTERVAL_MS = 120_000;
const REVALIDATE_DEDUPE_WINDOW_MS = 500;

interface StandbyCollaboratorFields {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
}

interface ScopedStandbyState extends StandbyCollaboratorFields {
  readonly scopeKey: string;
}

interface CommittedStandbySnapshot {
  readonly scopeKey: string;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly preferredKey: StandbyCollaboratorKey | null;
  readonly readyObservedAt: number | null;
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

/**
 * Downgrades EVERY expired `ready` entry in a snapshot to `online` across BOTH
 * the active collaborator AND the entire `candidates` list (preserving `online`
 * and `warming` entries) so stale readiness cannot linger in the picker or
 * resurrect after a failed switch rollback.
 */
export function downgradeExpiredReadySnapshot(
  collaborator: SpaceStandbyCollaborator | null,
  candidates: readonly SpaceStandbyCollaborator[],
): {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
} {
  const nextCollaborator = collaborator?.standbyState === "ready"
    ? { ...collaborator, standbyState: "online" as const }
    : collaborator;
  const nextCandidates = candidates.map((entry) =>
    entry.standbyState === "ready" ? { ...entry, standbyState: "online" as const } : entry,
  );
  return {
    collaborator: nextCollaborator,
    candidates: nextCandidates,
  };
}

function snapshotHasReadySlot(
  collaborator: SpaceStandbyCollaborator | null,
  candidates: readonly SpaceStandbyCollaborator[],
): boolean {
  return collaborator?.standbyState === "ready"
    || candidates.some((entry) => entry.standbyState === "ready");
}

export interface SpaceStandbyCollaboratorState extends StandbyCollaboratorFields {
  readonly collaboratorHint: ChannelStandbyCollaboratorHint | undefined;
  readonly selectCollaborator: (candidate: SpaceStandbyCollaborator) => void;
  readonly retry: () => void;
  readonly resetSelection: () => void;
}

/**
 * Queries and proactively warms the concrete standby AI collaborator for a new
 * Flow draft. Polls lightly ONLY while the selected collaborator is actively
 * transitioning from `warming` -> `ready` on its Machine Daemon, and revalidates
 * on focus/visibility/catalog changes (deduplicated) so an open page stays current.
 */
export function useSpaceStandbyCollaborator(input: {
  spaceId: string | null;
  token: string | null | undefined;
  enabled: boolean;
  sessionKey: string;
  /** Optional Space registration fingerprint; when it changes on an open page, revalidates automatically. */
  refreshKey?: string;
}): SpaceStandbyCollaboratorState {
  const { spaceId, token, enabled, sessionKey, refreshKey } = input;
  const scopeKey = `${spaceId ?? ""}\u0000${sessionKey}`;
  const willFetch = Boolean(enabled && spaceId && token);
  const [rawState, setRawState] = useState<ScopedStandbyState>(() => emptyScopedState(scopeKey, willFetch));
  const state = projectScopedStandbyState(rawState, scopeKey, willFetch);

  const requestSeqRef = useRef(0);
  const interactiveSeqRef = useRef(0);
  const pollInFlightRef = useRef(false);
  const lastPollStartedAtRef = useRef(0);
  const scopeKeyRef = useRef(scopeKey);
  scopeKeyRef.current = scopeKey;
  const preferredKeyRef = useRef<StandbyCollaboratorKey | null>(null);
  const readyObservedAtRef = useRef<number | null>(null);
  const committedSnapshotRef = useRef<CommittedStandbySnapshot>({
    scopeKey,
    collaborator: null,
    candidates: [],
    preferredKey: null,
    readyObservedAt: null,
  });

  const resetSelection = useCallback(() => {
    preferredKeyRef.current = null;
  }, []);

  const fetchStandby = useCallback(async (
    preferred: StandbyCollaboratorKey | null,
    warm: boolean,
    mode: "initial" | "switch" | "poll",
    rollbackOnSwitchFailure?: Omit<CommittedStandbySnapshot, "scopeKey">,
  ) => {
    if (!spaceId || !token) return;
    // Never let a background focus/visibility/interval poll preempt or discard
    // an in-flight user-initiated initial load or collaborator switch.
    if (mode === "poll" && (interactiveSeqRef.current !== 0 || pollInFlightRef.current)) return;
    const activeScope = `${spaceId}\u0000${sessionKey}`;
    const isInteractive = mode === "initial" || mode === "switch";
    const seq = ++requestSeqRef.current;
    if (isInteractive) {
      interactiveSeqRef.current = seq;
    } else {
      pollInFlightRef.current = true;
      lastPollStartedAtRef.current = Date.now();
    }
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
      const rawResponse = await xmatrixApiRequest<unknown>({
        url: WEB_PROXY_ROUTES.space_standby_collaborator(spaceId),
        token,
        method: "POST",
        body,
      });
      if (requestSeqRef.current !== seq || scopeKeyRef.current !== activeScope) return;
      const parsed = parseStandbyCollaboratorResponse(rawResponse);
      if (!parsed.ok) {
        throw new Error("Invalid standby collaborator response");
      }
      const nextCollaborator = parsed.kind === "active" ? parsed.collaborator : null;
      const nextCandidates = parsed.kind === "active" ? parsed.candidates : [];
      const observedAt = snapshotHasReadySlot(nextCollaborator, nextCandidates) ? Date.now() : null;
      readyObservedAtRef.current = observedAt;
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
        readyObservedAt: observedAt,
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
          readyObservedAt: null,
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
        const rawFallback = rollbackOnSwitchFailure
          ?? (committedSnapshotRef.current.scopeKey === activeScope
            ? committedSnapshotRef.current
            : { collaborator: null, candidates: [], preferredKey: null, readyObservedAt: null });
        const expired = rawFallback.readyObservedAt !== null
          && Date.now() - rawFallback.readyObservedAt >= MACHINE_STANDBY_SLOT_TTL_MS;
        const resolved = expired
          ? downgradeExpiredReadySnapshot(rawFallback.collaborator, rawFallback.candidates)
          : { collaborator: rawFallback.collaborator, candidates: rawFallback.candidates };
        const nextReadyObservedAt = expired ? null : rawFallback.readyObservedAt;
        preferredKeyRef.current = rawFallback.preferredKey;
        readyObservedAtRef.current = nextReadyObservedAt;
        committedSnapshotRef.current = {
          scopeKey: activeScope,
          collaborator: resolved.collaborator,
          candidates: resolved.candidates,
          preferredKey: rawFallback.preferredKey,
          readyObservedAt: nextReadyObservedAt,
        };
        setRawState((prev) => ({
          ...projectScopedStandbyState(prev, activeScope, false),
          collaborator: resolved.collaborator,
          candidates: resolved.candidates,
          switching: false,
          switchError: true,
        }));
      } else if (
        mode === "poll"
        && readyObservedAtRef.current !== null
        && Date.now() - readyObservedAtRef.current >= MACHINE_STANDBY_SLOT_TTL_MS
      ) {
        // Never leave a stale "Ready" badge past the 30-minute daemon slot TTL
        // when background revalidation fails — downgrade BOTH active row,
        // picker candidates, and the committed rollback snapshot together.
        readyObservedAtRef.current = null;
        if (committedSnapshotRef.current.scopeKey === activeScope) {
          const downgradedCommit = downgradeExpiredReadySnapshot(
            committedSnapshotRef.current.collaborator,
            committedSnapshotRef.current.candidates,
          );
          committedSnapshotRef.current = {
            ...committedSnapshotRef.current,
            collaborator: downgradedCommit.collaborator,
            candidates: downgradedCommit.candidates,
            readyObservedAt: null,
          };
        }
        setRawState((prev) => {
          const current = projectScopedStandbyState(prev, activeScope, false);
          const downgraded = downgradeExpiredReadySnapshot(current.collaborator, current.candidates);
          return {
            ...current,
            collaborator: downgraded.collaborator,
            candidates: downgraded.candidates,
          };
        });
      }
    } finally {
      if (isInteractive && interactiveSeqRef.current === seq) {
        interactiveSeqRef.current = 0;
      }
      if (!isInteractive) {
        pollInFlightRef.current = false;
      }
    }
  }, [spaceId, token, sessionKey]);

  useEffect(() => {
    requestSeqRef.current += 1;
    interactiveSeqRef.current = 0;
    pollInFlightRef.current = false;
    lastPollStartedAtRef.current = 0;
    preferredKeyRef.current = null;
    readyObservedAtRef.current = null;
    committedSnapshotRef.current = {
      scopeKey,
      collaborator: null,
      candidates: [],
      preferredKey: null,
      readyObservedAt: null,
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
    void fetchStandby(preferredKeyRef.current, !state.collaborator, "poll");
  }, [willFetch, refreshKey, state.collaborator, fetchStandby]);

  const shouldRevalidateOnFocus = Boolean(
    state.collaborator !== null
    || state.loaded
    || state.error,
  );
  const warmOnRevalidate = !state.collaborator;

  useEffect(() => {
    if (!willFetch || !shouldRevalidateOnFocus) return;
    let cancelled = false;
    const revalidate = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (pollInFlightRef.current || Date.now() - lastPollStartedAtRef.current < REVALIDATE_DEDUPE_WINDOW_MS) {
        return;
      }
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
          readyObservedAt: committedSnapshotRef.current.readyObservedAt,
        }
      : {
          collaborator: state.collaborator,
          candidates: state.candidates,
          preferredKey: preferredKeyRef.current,
          readyObservedAt: readyObservedAtRef.current,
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
