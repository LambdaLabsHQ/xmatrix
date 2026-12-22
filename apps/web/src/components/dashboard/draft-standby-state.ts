import {
  dssApplyOptimisticSwitch,
  dssBuildStandbyQuerySnapshot,
  dssCreateEmptyScopedView,
  dssDecodeStandbyCommitJson,
  dssDowngradeExpiredReady,
  dssIsReadyExpired,
  dssParseResponseJson,
  dssProjectCollaboratorHint,
  dssProjectScopedView,
  dssResolveCommittedRollback,
  dssResolvePanelState,
  dssSummarizeRegistrations,
} from "#mbt/memory_selection";
import {
  MACHINE_STANDBY_SLOT_TTL_MS,
  encodeMbtSentinelJson,
  unshieldLoneSurrogatesInValue,
  type AgentRegistrationSummary,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorKey,
  type StandbyCollaboratorState,
} from "@xmatrix/protocol";

export type NonEmptyStandbyCandidates = readonly [
  SpaceStandbyCollaborator,
  ...SpaceStandbyCollaborator[],
];

export type ParsedStandbyResponse =
  | { readonly ok: false }
  | { readonly ok: true; readonly kind: "empty" }
  | {
      readonly ok: true;
      readonly kind: "active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: NonEmptyStandbyCandidates;
    };

type MbtCollabShape = {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly agentName: string;
  readonly standbyState: string;
  readonly warmCapable: boolean;
  readonly spaceId?: string;
  readonly machineName?: string;
  readonly model?: string;
  readonly effort?: string;
};

function toMbtCollaborator(c: SpaceStandbyCollaborator): MbtCollabShape {
  const spaceId = (c as { readonly spaceId?: string }).spaceId;
  return {
    ownerUserId: c.ownerUserId,
    machineId: c.machineId,
    harness: c.harness,
    agentName: c.agentName,
    standbyState: c.standbyState,
    warmCapable: c.warmCapable,
    spaceId,
    machineName: c.machineName,
    model: c.model,
    effort: c.effort,
  };
}

function fromMbtCollaborator(c: MbtCollabShape): SpaceStandbyCollaborator {
  return unshieldLoneSurrogatesInValue({
    ownerUserId: c.ownerUserId,
    machineId: c.machineId,
    harness: c.harness,
    agentName: c.agentName,
    standbyState: c.standbyState as StandbyCollaboratorState,
    warmCapable: c.warmCapable,
    ...(c.spaceId !== undefined ? { spaceId: c.spaceId } : {}),
    ...(c.machineName !== undefined ? { machineName: c.machineName } : {}),
    ...(c.model !== undefined ? { model: c.model } : {}),
    ...(c.effort !== undefined ? { effort: c.effort } : {}),
  });
}

function toNonEmptyCandidates(items: readonly MbtCollabShape[]): NonEmptyStandbyCandidates {
  const mapped = items.map(fromMbtCollaborator);
  return [mapped[0]!, ...mapped.slice(1)];
}

function safeEncodeRawResponse(raw: unknown): string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "";
  try {
    return encodeMbtSentinelJson(raw);
  } catch {
    return "";
  }
}

/**
 * Pure boundary parser: validates raw Hub/proxy payloads so `{}` or contradictory
 * payloads (`collaborator: null` with non-empty `candidates`, or malformed optional
 * fields like `model: 42` / `machineName: {}`) fail closed into `{ ok: false }`.
 * @testonly
 */
export const parseStandbyCollaboratorResponse = (raw: unknown): ParsedStandbyResponse => {
  const parsed = dssParseResponseJson(safeEncodeRawResponse(raw));
  if (!parsed.ok) return { ok: false };
  if (parsed.kind === "empty") return { ok: true, kind: "empty" };
  return {
    ok: true,
    kind: "active",
    collaborator: fromMbtCollaborator(parsed.collaborator!),
    candidates: toNonEmptyCandidates(parsed.candidates),
  };
};

/**
 * Orthogonal input 1: live standby-collaborator query state.
 * Contradictory states (`collaborator: null` with non-empty `candidates`) are
 * unrepresentable by construction via disjoint `loaded_empty` / `loaded_active`.
 */
export type StandbyQuerySnapshot =
  | { readonly kind: "idle" }
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "loaded_empty" }
  | {
      readonly kind: "loaded_active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: NonEmptyStandbyCandidates;
    };

/**
 * Orthogonal input 2: the Space's agent registration catalog.
 * Only `{ kind: "loaded", registeredCount: 0, ... }` proves the Space has no agents yet.
 */
export type SpaceAgentCatalogSnapshot =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "loaded";
      readonly registeredCount: number;
      readonly enabledCount: number;
      readonly onlineEnabledCount: number;
      readonly manualOnlyOnlineCount: number;
    };

/**
 * Total, exhaustive UI state for the New Flow standby collaborator slot.
 */
export type DraftStandbyPanelState =
  | {
      readonly kind: "active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: NonEmptyStandbyCandidates;
      readonly canSwitch: boolean;
    }
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "manual_mention_only";
      readonly manualOnlyOnlineCount: number;
      readonly offlineCount: number;
    }
  | {
      readonly kind: "registered_unavailable";
      readonly registeredCount: number;
      readonly enabledCount: number;
    }
  | { readonly kind: "unconnected" }
  | { readonly kind: "hidden" };

/** Pure functional summary of a Space's agent registration catalog. */
export const summarizeSpaceAgentRegistrations = (input: {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly registrations?: readonly AgentRegistrationSummary[];
}): SpaceAgentCatalogSnapshot => {
  const res = dssSummarizeRegistrations(
    input.isSuccess,
    input.isError,
    (input.registrations ?? []).map((r) => ({
      state: r.state,
      machineOnline: r.live?.machine?.online === true,
      hasAutoAssignFalse: r.live?.machine?.autoAssign === false,
    })),
  );
  if (res.kind === "error") return { kind: "error" };
  if (res.kind === "loading") return { kind: "loading" };
  return {
    kind: "loaded",
    registeredCount: res.registeredCount,
    enabledCount: res.enabledCount,
    onlineEnabledCount: res.onlineEnabledCount,
    manualOnlyOnlineCount: res.manualOnlyOnlineCount,
  };
};

/** Pure projection from component props to disjoint `StandbyQuerySnapshot`. */
export const buildStandbyQuerySnapshot = (input: {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly loaded: boolean;
}): StandbyQuerySnapshot => {
  const res = dssBuildStandbyQuerySnapshot(
    input.collaborator ? toMbtCollaborator(input.collaborator) : undefined,
    input.candidates.map(toMbtCollaborator),
    input.loading,
    input.error,
    input.loaded,
  );
  if (res.kind === "loaded_active") {
    return {
      kind: "loaded_active",
      collaborator: fromMbtCollaborator(res.collaborator!),
      candidates: toNonEmptyCandidates(res.candidates),
    };
  }
  if (res.kind === "loading") return { kind: "loading" };
  if (res.kind === "error") return { kind: "error" };
  if (res.kind === "idle") return { kind: "idle" };
  return { kind: "loaded_empty" };
};

/** Pure projection of the first-responder hint carried into new Flow creation. */
export const projectCollaboratorHint = (
  collaborator: SpaceStandbyCollaborator | null,
): ChannelStandbyCollaboratorHint | undefined => {
  const hint = dssProjectCollaboratorHint(
    collaborator ? toMbtCollaborator(collaborator) : undefined,
  );
  if (!hint) return undefined;
  return {
    ownerUserId: hint.ownerUserId,
    machineId: hint.machineId,
    harness: hint.harness,
    agentName: hint.agentName,
    ...(hint.model !== undefined ? { model: hint.model } : {}),
    ...(hint.effort !== undefined ? { effort: hint.effort } : {}),
  };
};

/** Total, exhaustive panel state resolver shared by desktop rail and mobile bar. */
export const resolveDraftStandbyPanelState = (input: {
  readonly standby: StandbyQuerySnapshot;
  readonly catalog: SpaceAgentCatalogSnapshot;
  readonly allowSwitch: boolean;
}): DraftStandbyPanelState => {
  const mbtStandby =
    input.standby.kind === "loaded_active"
      ? {
          kind: "loaded_active",
          collaborator: toMbtCollaborator(input.standby.collaborator),
          candidates: input.standby.candidates.map(toMbtCollaborator),
        }
      : {
          kind: input.standby.kind,
          collaborator: undefined,
          candidates: [],
        };
  const mbtCatalog =
    input.catalog.kind === "loaded"
      ? {
          kind: "loaded",
          registeredCount: input.catalog.registeredCount,
          enabledCount: input.catalog.enabledCount,
          onlineEnabledCount: input.catalog.onlineEnabledCount,
          manualOnlyOnlineCount: input.catalog.manualOnlyOnlineCount,
        }
      : {
          kind: input.catalog.kind,
          registeredCount: 0,
          enabledCount: 0,
          onlineEnabledCount: 0,
          manualOnlyOnlineCount: 0,
        };
  const res = dssResolvePanelState(mbtStandby, mbtCatalog, input.allowSwitch);
  switch (res.kind) {
    case "active":
      return {
        kind: "active",
        collaborator: fromMbtCollaborator(res.collaborator!),
        candidates: toNonEmptyCandidates(res.candidates),
        canSwitch: res.canSwitch,
      };
    case "loading":
      return { kind: "loading" };
    case "error":
      return { kind: "error" };
    case "manual_mention_only":
      return {
        kind: "manual_mention_only",
        manualOnlyOnlineCount: res.manualOnlyOnlineCount,
        offlineCount: res.offlineCount,
      };
    case "registered_unavailable":
      return {
        kind: "registered_unavailable",
        registeredCount: res.registeredCount,
        enabledCount: res.enabledCount,
      };
    case "unconnected":
      return { kind: "unconnected" };
    default:
      return { kind: "hidden" };
  }
};

export interface CommittedStandbySnapshot {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly preferredKey: StandbyCollaboratorKey | null;
  readonly readyObservedAt: number | null;
}

export const EMPTY_COMMITTED_STANDBY: CommittedStandbySnapshot = {
  collaborator: null,
  candidates: [],
  preferredKey: null,
  readyObservedAt: null,
};

export const isStandbyReadyExpired = (
  readyObservedAt: number | null,
  nowMs: number,
): boolean =>
  dssIsReadyExpired(
    readyObservedAt !== null,
    readyObservedAt ?? 0,
    nowMs,
    MACHINE_STANDBY_SLOT_TTL_MS,
  );

/**
 * Pure batch TTL downgrade: transitions EVERY expired `ready` slot in the
 * snapshot (`collaborator` AND all `candidates`) to `online` while preserving
 * `warming` and `online` entries.
 */
export const downgradeExpiredReadySnapshot = (
  collaborator: SpaceStandbyCollaborator | null,
  candidates: readonly SpaceStandbyCollaborator[],
): {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
} => {
  const res = dssDowngradeExpiredReady(
    collaborator ? toMbtCollaborator(collaborator) : undefined,
    candidates.map(toMbtCollaborator),
  );
  return {
    collaborator: res.collaborator ? fromMbtCollaborator(res.collaborator) : null,
    candidates: res.candidates.map(fromMbtCollaborator),
  };
};

/**
 * Pure switch-failure rollback: restores the last confirmed server snapshot
 * while preserving its original `readyObservedAt` (downgrading expired `ready`
 * entries cleanly so a failed switch can never extend or resurrect TTL).
 */
export const resolveCommittedRollback = (
  committed: CommittedStandbySnapshot,
  nowMs: number,
): CommittedStandbySnapshot => {
  if (!isStandbyReadyExpired(committed.readyObservedAt, nowMs)) return committed;
  const res = dssResolveCommittedRollback(
    {
      collaborator: committed.collaborator ? toMbtCollaborator(committed.collaborator) : undefined,
      candidates: committed.candidates.map(toMbtCollaborator),
      preferredKey: committed.preferredKey ?? undefined,
      hasReadyObservedAt: committed.readyObservedAt !== null,
      readyObservedAt: committed.readyObservedAt ?? 0,
    },
    nowMs,
    MACHINE_STANDBY_SLOT_TTL_MS,
  );
  return {
    collaborator: res.collaborator ? fromMbtCollaborator(res.collaborator) : null,
    candidates: res.candidates.map(fromMbtCollaborator),
    preferredKey: res.preferredKey
      ? {
          ownerUserId: res.preferredKey.ownerUserId,
          machineId: res.preferredKey.machineId,
          harness: res.preferredKey.harness,
        }
      : null,
    readyObservedAt: res.hasReadyObservedAt ? res.readyObservedAt : null,
  };
};

/** Pure optimistic projection for a user-initiated collaborator switch. */
export const applyOptimisticCollaboratorSwitch = (
  candidate: SpaceStandbyCollaborator,
  candidates: readonly SpaceStandbyCollaborator[],
): {
  readonly nextKey: StandbyCollaboratorKey;
  readonly collaborator: SpaceStandbyCollaborator;
  readonly candidates: readonly SpaceStandbyCollaborator[];
} => {
  const res = dssApplyOptimisticSwitch(
    toMbtCollaborator(candidate),
    candidates.map(toMbtCollaborator),
  );
  return {
    nextKey: {
      ownerUserId: res.nextKey.ownerUserId,
      machineId: res.nextKey.machineId,
      harness: res.nextKey.harness,
    },
    collaborator: fromMbtCollaborator(res.collaborator),
    candidates: res.candidates.map(fromMbtCollaborator),
  };
};

/** Pure response decoder producing the next confirmed server snapshot at `nowMs`. */
export const decodeStandbyCommit = (
  rawResponse: unknown,
  requestedPreferred: StandbyCollaboratorKey | null,
  nowMs: number,
): { readonly ok: false } | { readonly ok: true; readonly committed: CommittedStandbySnapshot } => {
  const res = dssDecodeStandbyCommitJson(
    safeEncodeRawResponse(rawResponse),
    requestedPreferred ?? undefined,
    nowMs,
  );
  if (!res.ok) return { ok: false };
  const c = res.committed;
  return {
    ok: true,
    committed: {
      collaborator: c.collaborator ? fromMbtCollaborator(c.collaborator) : null,
      candidates: c.candidates.map(fromMbtCollaborator),
      preferredKey: c.preferredKey
        ? {
            ownerUserId: c.preferredKey.ownerUserId,
            machineId: c.preferredKey.machineId,
            harness: c.preferredKey.harness,
          }
        : null,
      readyObservedAt: c.hasReadyObservedAt ? c.readyObservedAt : null,
    },
  };
};

export interface ScopedStandbyView {
  readonly scopeKey: string;
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
}

export const createEmptyScopedStandbyView = (
  scopeKey: string,
  loading: boolean,
): ScopedStandbyView => {
  const v = dssCreateEmptyScopedView(scopeKey, loading);
  return {
    scopeKey: v.scopeKey,
    collaborator: null,
    candidates: [],
    loading: v.loading,
    switching: v.switching,
    error: v.error,
    switchError: v.switchError,
    loaded: v.loaded,
  };
};

/**
 * Synchronously projects view state onto `scopeKey` during React render so
 * switching Spaces or starting a fresh draft NEVER exposes the previous
 * collaborator or first-reply hint on frame 0 before effects run.
 */
export const projectScopedStandbyView = (
  view: ScopedStandbyView,
  scopeKey: string,
  willFetch: boolean,
): ScopedStandbyView => {
  if (view.scopeKey === scopeKey) return view;
  const v = dssProjectScopedView(
    {
      scopeKey: view.scopeKey,
      collaborator: view.collaborator ? toMbtCollaborator(view.collaborator) : undefined,
      candidates: view.candidates.map(toMbtCollaborator),
      loading: view.loading,
      switching: view.switching,
      error: view.error,
      switchError: view.switchError,
      loaded: view.loaded,
    },
    scopeKey,
    willFetch,
  );
  return {
    scopeKey: v.scopeKey,
    collaborator: v.collaborator ? fromMbtCollaborator(v.collaborator) : null,
    candidates: v.candidates.map(fromMbtCollaborator),
    loading: v.loading,
    switching: v.switching,
    error: v.error,
    switchError: v.switchError,
    loaded: v.loaded,
  };
};
