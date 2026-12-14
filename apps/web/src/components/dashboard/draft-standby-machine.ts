import {
  MACHINE_STANDBY_SLOT_TTL_MS,
  standbyCollaboratorKeyEquals,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorKey,
} from "@xmatrix/protocol";
import {
  parseStandbyCollaboratorResponse,
  projectCollaboratorHint,
} from "./draft-standby-state";

export const STANDBY_WARMING_POLL_INTERVAL_MS = 1_200;
export const STANDBY_WARMING_POLL_MAX_TICKS = 25;
export const STANDBY_REVALIDATE_INTERVAL_MS = 120_000;
export const STANDBY_REVALIDATE_DEDUPE_WINDOW_MS = 500;

export type StandbyRequestMode = "initial" | "switch" | "poll";

export interface CommittedStandbySnapshot {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly preferredKey: StandbyCollaboratorKey | null;
  readonly readyObservedAt: number | null;
}

export interface StandbyMachineState {
  readonly scopeKey: string;
  readonly enabled: boolean;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly preferredKey: StandbyCollaboratorKey | null;
  readonly readyObservedAt: number | null;
  readonly committed: CommittedStandbySnapshot;
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
  readonly nextSeq: number;
  readonly latestSeq: number;
  readonly inFlightInteractiveSeq: number | null;
  readonly inFlightPollSeq: number | null;
  readonly lastPollStartedAt: number | null;
}

export type StandbyEffect = {
  readonly kind: "fetch";
  readonly scopeKey: string;
  readonly seq: number;
  readonly mode: StandbyRequestMode;
  readonly preferred: StandbyCollaboratorKey | null;
  readonly warm: boolean;
};

export interface StandbyTransition {
  readonly state: StandbyMachineState;
  readonly effects: readonly StandbyEffect[];
}

export type StandbyEvent =
  | {
      readonly kind: "scope_changed";
      readonly scopeKey: string;
      readonly enabled: boolean;
      readonly nowMs: number;
    }
  | { readonly kind: "retry"; readonly nowMs: number }
  | {
      readonly kind: "select_collaborator";
      readonly candidate: SpaceStandbyCollaborator;
      readonly nowMs: number;
    }
  | { readonly kind: "reset_selection" }
  | {
      readonly kind: "revalidate_requested";
      readonly reason: "focus" | "visibility" | "interval" | "catalog" | "warming_tick";
      readonly nowMs: number;
    }
  | {
      readonly kind: "response_received";
      readonly scopeKey: string;
      readonly seq: number;
      readonly mode: StandbyRequestMode;
      readonly rawResponse: unknown;
      readonly nowMs: number;
    }
  | {
      readonly kind: "request_failed";
      readonly scopeKey: string;
      readonly seq: number;
      readonly mode: StandbyRequestMode;
      readonly nowMs: number;
    };

const EMPTY_COMMITTED: CommittedStandbySnapshot = {
  collaborator: null,
  candidates: [],
  preferredKey: null,
  readyObservedAt: null,
};

const NO_EFFECTS: readonly StandbyEffect[] = [];

const stay = (state: StandbyMachineState): StandbyTransition => ({
  state,
  effects: NO_EFFECTS,
});

const collaboratorKeyOf = (
  collaborator: SpaceStandbyCollaborator,
): StandbyCollaboratorKey => ({
  ownerUserId: collaborator.ownerUserId,
  machineId: collaborator.machineId,
  harness: collaborator.harness,
});

const snapshotHasReadySlot = (
  collaborator: SpaceStandbyCollaborator | null,
  candidates: readonly SpaceStandbyCollaborator[],
): boolean =>
  collaborator?.standbyState === "ready"
  || candidates.some((entry) => entry.standbyState === "ready");

const isReadyExpired = (readyObservedAt: number | null, nowMs: number): boolean =>
  readyObservedAt !== null && nowMs - readyObservedAt >= MACHINE_STANDBY_SLOT_TTL_MS;

/**
 * Pure batch downgrade: transitions EVERY expired `ready` slot in the snapshot
 * (`collaborator` AND all `candidates`) to `online` while preserving `warming`
 * and `online` entries.
 */
export const downgradeExpiredReadySnapshot = (
  collaborator: SpaceStandbyCollaborator | null,
  candidates: readonly SpaceStandbyCollaborator[],
): {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
} => ({
  collaborator: collaborator?.standbyState === "ready"
    ? { ...collaborator, standbyState: "online" }
    : collaborator,
  candidates: candidates.map((entry) =>
    entry.standbyState === "ready" ? { ...entry, standbyState: "online" } : entry,
  ),
});

const resolveCommittedForRollback = (
  committed: CommittedStandbySnapshot,
  nowMs: number,
): CommittedStandbySnapshot => {
  if (!isReadyExpired(committed.readyObservedAt, nowMs)) return committed;
  const downgraded = downgradeExpiredReadySnapshot(committed.collaborator, committed.candidates);
  return {
    ...committed,
    collaborator: downgraded.collaborator,
    candidates: downgraded.candidates,
    readyObservedAt: null,
  };
};

export const createStandbyMachineState = (
  scopeKey: string,
  enabled: boolean,
  nextSeq = 1,
): StandbyMachineState => ({
  scopeKey,
  enabled,
  collaborator: null,
  candidates: [],
  preferredKey: null,
  readyObservedAt: null,
  committed: EMPTY_COMMITTED,
  loading: enabled,
  switching: false,
  error: false,
  switchError: false,
  loaded: false,
  nextSeq,
  latestSeq: 0,
  inFlightInteractiveSeq: null,
  inFlightPollSeq: null,
  lastPollStartedAt: null,
});

/**
 * Synchronously projects `state` onto `scopeKey` during React render so switching
 * Spaces or starting a fresh draft NEVER exposes the previous Space/draft's
 * collaborator or first-reply hint on frame 0 before effects run.
 */
export const projectStandbyMachineForScope = (
  state: StandbyMachineState,
  scopeKey: string,
  enabled: boolean,
): StandbyMachineState =>
  state.scopeKey === scopeKey && state.enabled === enabled
    ? state
    : createStandbyMachineState(scopeKey, enabled, state.nextSeq);

export const selectCollaboratorHint = (
  state: StandbyMachineState,
): ChannelStandbyCollaboratorHint | undefined =>
  projectCollaboratorHint(state.collaborator);

export const selectShouldRevalidateOnFocus = (state: StandbyMachineState): boolean =>
  state.enabled && (state.collaborator !== null || state.loaded || state.error);

const dispatchFetch = (
  state: StandbyMachineState,
  input: {
    readonly mode: StandbyRequestMode;
    readonly preferred: StandbyCollaboratorKey | null;
    readonly warm: boolean;
    readonly nowMs: number;
  },
): StandbyTransition => {
  const seq = state.nextSeq;
  const isInteractive = input.mode === "initial" || input.mode === "switch";
  const nextState: StandbyMachineState = {
    ...state,
    nextSeq: seq + 1,
    latestSeq: seq,
    inFlightInteractiveSeq: isInteractive ? seq : state.inFlightInteractiveSeq,
    inFlightPollSeq: isInteractive ? state.inFlightPollSeq : seq,
    lastPollStartedAt: isInteractive ? state.lastPollStartedAt : input.nowMs,
  };
  return {
    state: nextState,
    effects: [
      {
        kind: "fetch",
        scopeKey: state.scopeKey,
        seq,
        mode: input.mode,
        preferred: input.preferred,
        warm: input.warm,
      },
    ],
  };
};

const clearInFlightSeq = (
  state: StandbyMachineState,
  seq: number,
  mode: StandbyRequestMode,
): StandbyMachineState => ({
  ...state,
  inFlightInteractiveSeq:
    (mode === "initial" || mode === "switch") && state.inFlightInteractiveSeq === seq
      ? null
      : state.inFlightInteractiveSeq,
  inFlightPollSeq:
    mode === "poll" && state.inFlightPollSeq === seq
      ? null
      : state.inFlightPollSeq,
});

const applyRequestFailure = (
  state: StandbyMachineState,
  mode: StandbyRequestMode,
  nowMs: number,
): StandbyMachineState => {
  switch (mode) {
    case "initial":
      return {
        ...state,
        collaborator: null,
        candidates: [],
        readyObservedAt: null,
        committed: EMPTY_COMMITTED,
        loading: false,
        switching: false,
        error: true,
        switchError: false,
        loaded: false,
      };
    case "switch": {
      const restored = resolveCommittedForRollback(state.committed, nowMs);
      return {
        ...state,
        collaborator: restored.collaborator,
        candidates: restored.candidates,
        preferredKey: restored.preferredKey,
        readyObservedAt: restored.readyObservedAt,
        committed: restored,
        switching: false,
        switchError: true,
      };
    }
    case "poll": {
      if (!isReadyExpired(state.readyObservedAt, nowMs)) return state;
      const downgradedCurrent = downgradeExpiredReadySnapshot(state.collaborator, state.candidates);
      const downgradedCommit = resolveCommittedForRollback(state.committed, nowMs);
      return {
        ...state,
        collaborator: downgradedCurrent.collaborator,
        candidates: downgradedCurrent.candidates,
        readyObservedAt: null,
        committed: downgradedCommit,
      };
    }
  }
};

/**
 * Pure total state transition function for the New Flow standby collaborator lifecycle.
 * All time (`nowMs`), request identity (`scopeKey`, `seq`), and side effects (`StandbyEffect[]`)
 * are explicit values so every race, rollback, TTL expiry, and focus-dedupe rule is
 * deterministic and directly verifiable without mocks or timers.
 */
export const transitionStandbyMachine = (
  state: StandbyMachineState,
  event: StandbyEvent,
): StandbyTransition => {
  switch (event.kind) {
    case "scope_changed": {
      const fresh = createStandbyMachineState(event.scopeKey, event.enabled, state.nextSeq);
      return event.enabled
        ? dispatchFetch(fresh, {
            mode: "initial",
            preferred: null,
            warm: true,
            nowMs: event.nowMs,
          })
        : stay(fresh);
    }

    case "reset_selection":
      return stay({
        ...state,
        preferredKey: null,
      });

    case "retry":
      return state.enabled
        ? dispatchFetch(
            { ...state, loading: true, error: false, switchError: false },
            {
              mode: "initial",
              preferred: state.preferredKey,
              warm: true,
              nowMs: event.nowMs,
            },
          )
        : stay(state);

    case "select_collaborator": {
      if (!state.enabled) return stay(state);
      const nextKey = collaboratorKeyOf(event.candidate);
      const optimisticState =
        event.candidate.standbyState === "ready"
          ? "ready"
          : event.candidate.warmCapable
            ? "warming"
            : "online";
      const optimisticCollaborator: SpaceStandbyCollaborator = {
        ...event.candidate,
        standbyState: optimisticState,
      };
      const optimisticCandidates = state.candidates.map((item) =>
        standbyCollaboratorKeyEquals(item, nextKey) ? optimisticCollaborator : item,
      );
      return dispatchFetch(
        {
          ...state,
          collaborator: optimisticCollaborator,
          candidates: optimisticCandidates,
          preferredKey: nextKey,
          switching: true,
          switchError: false,
        },
        {
          mode: "switch",
          preferred: nextKey,
          warm: true,
          nowMs: event.nowMs,
        },
      );
    }

    case "revalidate_requested": {
      if (!state.enabled) return stay(state);
      // Never preempt an in-flight interactive switch/initial load or stack concurrent polls.
      if (state.inFlightInteractiveSeq !== null || state.inFlightPollSeq !== null) {
        return stay(state);
      }
      // Deduplicate rapid browser `focus` + `visibilitychange` bursts.
      const isBurstTrigger = event.reason === "focus" || event.reason === "visibility";
      if (
        isBurstTrigger
        && state.lastPollStartedAt !== null
        && event.nowMs - state.lastPollStartedAt < STANDBY_REVALIDATE_DEDUPE_WINDOW_MS
      ) {
        return stay(state);
      }
      const warm = event.reason === "warming_tick" ? false : state.collaborator === null;
      return dispatchFetch(state, {
        mode: "poll",
        preferred: state.preferredKey,
        warm,
        nowMs: event.nowMs,
      });
    }

    case "response_received": {
      if (event.scopeKey !== state.scopeKey) return stay(state);
      const cleared = clearInFlightSeq(state, event.seq, event.mode);
      if (event.seq !== state.latestSeq) return stay(cleared);

      const parsed = parseStandbyCollaboratorResponse(event.rawResponse);
      if (!parsed.ok) {
        return stay(applyRequestFailure(cleared, event.mode, event.nowMs));
      }
      const nextCollaborator = parsed.kind === "active" ? parsed.collaborator : null;
      const nextCandidates = parsed.kind === "active" ? parsed.candidates : [];
      const observedAt = snapshotHasReadySlot(nextCollaborator, nextCandidates)
        ? event.nowMs
        : null;
      const confirmedPreferred =
        state.preferredKey !== null && nextCollaborator !== null
          ? collaboratorKeyOf(nextCollaborator)
          : state.preferredKey;
      const committed: CommittedStandbySnapshot = {
        collaborator: nextCollaborator,
        candidates: nextCandidates,
        preferredKey: confirmedPreferred,
        readyObservedAt: observedAt,
      };
      return stay({
        ...cleared,
        collaborator: nextCollaborator,
        candidates: nextCandidates,
        preferredKey: confirmedPreferred,
        readyObservedAt: observedAt,
        committed,
        loading: false,
        switching: false,
        error: false,
        switchError: false,
        loaded: true,
      });
    }

    case "request_failed": {
      if (event.scopeKey !== state.scopeKey) return stay(state);
      const cleared = clearInFlightSeq(state, event.seq, event.mode);
      if (event.seq !== state.latestSeq) return stay(cleared);
      return stay(applyRequestFailure(cleared, event.mode, event.nowMs));
    }
  }
};
