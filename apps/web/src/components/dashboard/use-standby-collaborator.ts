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

export interface SpaceStandbyCollaboratorState {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly loaded: boolean;
  readonly collaboratorHint: ChannelStandbyCollaboratorHint | undefined;
  readonly selectCollaborator: (candidate: SpaceStandbyCollaborator) => void;
  readonly retry: () => void;
  readonly resetSelection: () => void;
}

/**
 * Queries and proactively warms the concrete standby AI collaborator for a new
 * Flow draft. Polls lightly ONLY while the selected collaborator is actively
 * transitioning from `warming` -> `ready` on its Machine Daemon.
 */
export function useSpaceStandbyCollaborator(input: {
  spaceId: string | null;
  token: string | null | undefined;
  enabled: boolean;
  sessionKey: string;
}): SpaceStandbyCollaboratorState {
  const { spaceId, token, enabled, sessionKey } = input;
  const [collaborator, setCollaborator] = useState<SpaceStandbyCollaborator | null>(null);
  const [candidates, setCandidates] = useState<SpaceStandbyCollaborator[]>([]);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [preferredKey, setPreferredKey] = useState<StandbyCollaboratorKey | null>(null);
  const requestSeqRef = useRef(0);
  const preferredKeyRef = useRef<StandbyCollaboratorKey | null>(null);
  const readyObservedAtRef = useRef<number | null>(null);
  preferredKeyRef.current = preferredKey;

  const resetSelection = useCallback(() => {
    preferredKeyRef.current = null;
    setPreferredKey(null);
  }, []);

  const fetchStandby = useCallback(async (
    preferred: StandbyCollaboratorKey | null,
    warm: boolean,
    mode: "initial" | "switch" | "poll",
  ) => {
    if (!spaceId || !token) return;
    const seq = ++requestSeqRef.current;
    if (mode === "initial") {
      setLoading(true);
      setError(false);
    }
    if (mode === "switch") setSwitching(true);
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
      if (requestSeqRef.current !== seq) return;
      const nextCollaborator = response.collaborator ?? null;
      readyObservedAtRef.current = nextCollaborator?.standbyState === "ready" ? Date.now() : null;
      setCollaborator(nextCollaborator);
      setCandidates(Array.isArray(response.candidates) ? response.candidates : []);
      setError(false);
      setLoaded(true);
    } catch {
      if (requestSeqRef.current !== seq) return;
      if (mode === "initial") {
        readyObservedAtRef.current = null;
        setCollaborator(null);
        setCandidates([]);
        setError(true);
        setLoaded(false);
      } else if (
        mode === "poll"
        && readyObservedAtRef.current !== null
        && Date.now() - readyObservedAtRef.current >= MACHINE_STANDBY_SLOT_TTL_MS
      ) {
        // Never leave a stale "Ready" badge past the 30-minute daemon slot TTL
        // when background revalidation fails (e.g. network hiccup or 500).
        readyObservedAtRef.current = null;
        setCollaborator((current) =>
          current?.standbyState === "ready" ? { ...current, standbyState: "online" } : current,
        );
      }
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
        setSwitching(false);
      }
    }
  }, [spaceId, token]);

  useEffect(() => {
    // Synchronously invalidate prior requests and clear Space/draft-scoped
    // state so switching Spaces or opening a fresh draft never leaks stale
    // collaborator badges, preferred overrides, or first-reply hints.
    requestSeqRef.current += 1;
    preferredKeyRef.current = null;
    readyObservedAtRef.current = null;
    setPreferredKey(null);
    setCollaborator(null);
    setCandidates([]);
    setError(false);
    setLoaded(false);
    setSwitching(false);
    if (!enabled || !spaceId || !token) {
      setLoading(false);
      return;
    }
    void fetchStandby(null, true, "initial");
  }, [enabled, spaceId, token, sessionKey, fetchStandby]);

  const retry = useCallback(() => {
    if (!enabled || !spaceId || !token) return;
    void fetchStandby(preferredKeyRef.current, true, "initial");
  }, [enabled, spaceId, token, fetchStandby]);

  useEffect(() => {
    if (!enabled || !spaceId || !token || collaborator?.standbyState !== "warming") return;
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
  }, [enabled, spaceId, token, collaborator?.standbyState, fetchStandby]);

  useEffect(() => {
    if (!enabled || !spaceId || !token || collaborator?.standbyState !== "ready") return;
    let cancelled = false;
    const revalidate = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchStandby(preferredKeyRef.current, false, "poll");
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
  }, [enabled, spaceId, token, collaborator?.standbyState, fetchStandby]);

  const selectCollaborator = useCallback((candidate: SpaceStandbyCollaborator) => {
    const nextKey: StandbyCollaboratorKey = {
      ownerUserId: candidate.ownerUserId,
      machineId: candidate.machineId,
      harness: candidate.harness,
    };
    setPreferredKey(nextKey);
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
    setCollaborator(nextCollaborator);
    setCandidates((current) =>
      current.map((item) => (standbyCollaboratorKeyEquals(item, nextKey) ? nextCollaborator : item)),
    );
    void fetchStandby(nextKey, true, "switch");
  }, [fetchStandby]);

  const collaboratorHint = useMemo<ChannelStandbyCollaboratorHint | undefined>(() => {
    if (!collaborator) return undefined;
    return {
      ownerUserId: collaborator.ownerUserId,
      machineId: collaborator.machineId,
      harness: collaborator.harness,
      agentName: collaborator.agentName,
      ...(collaborator.model ? { model: collaborator.model } : {}),
      ...(collaborator.effort ? { effort: collaborator.effort } : {}),
    };
  }, [collaborator]);

  return {
    collaborator,
    candidates,
    loading,
    switching,
    error,
    loaded,
    collaboratorHint,
    selectCollaborator,
    retry,
    resetSelection,
  };
}
