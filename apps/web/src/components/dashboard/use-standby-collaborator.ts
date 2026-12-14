"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  WEB_PROXY_ROUTES,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type SpaceStandbyCollaboratorRequest,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import {
  createStandbyMachineState,
  projectStandbyMachineForScope,
  selectCollaboratorHint,
  selectShouldRevalidateOnFocus,
  STANDBY_REVALIDATE_INTERVAL_MS,
  STANDBY_WARMING_POLL_INTERVAL_MS,
  STANDBY_WARMING_POLL_MAX_TICKS,
  transitionStandbyMachine,
  type StandbyEffect,
  type StandbyEvent,
  type StandbyMachineState,
} from "./draft-standby-machine";

export {
  downgradeExpiredReadySnapshot,
  projectStandbyMachineForScope,
  transitionStandbyMachine,
} from "./draft-standby-machine";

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
 * Thin React effect shell around the pure `transitionStandbyMachine` reducer.
 * All business rules (response validation, scope isolation, poll-vs-switch
 * precedence, focus burst deduplication, 30m batch TTL decay, and switch
 * rollback) live in `draft-standby-machine.ts` & `draft-standby-state.ts`.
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

  const [rawState, setRawState] = useState<StandbyMachineState>(() =>
    createStandbyMachineState(scopeKey, willFetch),
  );
  const state = projectStandbyMachineForScope(rawState, scopeKey, willFetch);

  const stateRef = useRef<StandbyMachineState>(state);
  stateRef.current = state;
  const endpointRef = useRef<{ readonly spaceId: string | null; readonly token: string | null | undefined }>({
    spaceId,
    token,
  });
  endpointRef.current = { spaceId, token };

  const dispatchRef = useRef<(event: StandbyEvent) => void>(() => {});
  const runEffects = useCallback((effects: readonly StandbyEffect[]) => {
    const { spaceId: activeSpaceId, token: activeToken } = endpointRef.current;
    if (!activeSpaceId || !activeToken) return;
    effects.forEach((effect) => {
      const body: SpaceStandbyCollaboratorRequest = {
        ...(effect.preferred ? { preferred: effect.preferred } : {}),
        warm: effect.warm,
      };
      void xmatrixApiRequest<unknown>({
        url: WEB_PROXY_ROUTES.space_standby_collaborator(activeSpaceId),
        token: activeToken,
        method: "POST",
        body,
      }).then(
        (rawResponse) => {
          dispatchRef.current({
            kind: "response_received",
            scopeKey: effect.scopeKey,
            seq: effect.seq,
            mode: effect.mode,
            rawResponse,
            nowMs: Date.now(),
          });
        },
        () => {
          dispatchRef.current({
            kind: "request_failed",
            scopeKey: effect.scopeKey,
            seq: effect.seq,
            mode: effect.mode,
            nowMs: Date.now(),
          });
        },
      );
    });
  }, []);

  const dispatch = useCallback((event: StandbyEvent) => {
    const next = transitionStandbyMachine(stateRef.current, event);
    stateRef.current = next.state;
    setRawState(next.state);
    if (next.effects.length > 0) {
      runEffects(next.effects);
    }
  }, [runEffects]);
  dispatchRef.current = dispatch;

  useEffect(() => {
    dispatch({ kind: "scope_changed", scopeKey, enabled: willFetch, nowMs: Date.now() });
  }, [scopeKey, willFetch, dispatch]);

  useEffect(() => {
    if (!willFetch || state.collaborator?.standbyState !== "warming") return;
    const ticksRef = { count: 0 };
    const timer = setInterval(() => {
      if (ticksRef.count >= STANDBY_WARMING_POLL_MAX_TICKS) {
        clearInterval(timer);
        return;
      }
      ticksRef.count += 1;
      dispatch({ kind: "revalidate_requested", reason: "warming_tick", nowMs: Date.now() });
    }, STANDBY_WARMING_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [willFetch, state.collaborator?.standbyState, dispatch]);

  const lastRefreshKeyRef = useRef<string | undefined>(refreshKey);
  useEffect(() => {
    const prevKey = lastRefreshKeyRef.current;
    lastRefreshKeyRef.current = refreshKey;
    if (!willFetch || prevKey === undefined || prevKey === refreshKey) return;
    dispatch({ kind: "revalidate_requested", reason: "catalog", nowMs: Date.now() });
  }, [willFetch, refreshKey, dispatch]);

  const shouldRevalidateOnFocus = selectShouldRevalidateOnFocus(state);
  useEffect(() => {
    if (!shouldRevalidateOnFocus) return;
    const onInterval = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      dispatch({ kind: "revalidate_requested", reason: "interval", nowMs: Date.now() });
    };
    const onFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      dispatch({ kind: "revalidate_requested", reason: "focus", nowMs: Date.now() });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        dispatch({ kind: "revalidate_requested", reason: "visibility", nowMs: Date.now() });
      }
    };
    const interval = setInterval(onInterval, STANDBY_REVALIDATE_INTERVAL_MS);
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
  }, [shouldRevalidateOnFocus, dispatch]);

  const retry = useCallback(() => {
    dispatch({ kind: "retry", nowMs: Date.now() });
  }, [dispatch]);

  const resetSelection = useCallback(() => {
    dispatch({ kind: "reset_selection" });
  }, [dispatch]);

  const selectCollaborator = useCallback((candidate: SpaceStandbyCollaborator) => {
    dispatch({ kind: "select_collaborator", candidate, nowMs: Date.now() });
  }, [dispatch]);

  const collaboratorHint = useMemo(() => selectCollaboratorHint(state), [state]);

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
