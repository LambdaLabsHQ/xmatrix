import {
  standbyCollaboratorKeyEquals,
  type AgentRegistrationSummary,
  type ChannelStandbyCollaboratorHint,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorState,
} from "@xmatrix/protocol";

const VALID_STANDBY_STATES: ReadonlySet<StandbyCollaboratorState> = new Set([
  "ready",
  "warming",
  "online",
]);

const isOptionalString = (value: unknown): boolean =>
  value === undefined || typeof value === "string";

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isValidStandbyCollaborator = (value: unknown): value is SpaceStandbyCollaborator => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (
    isNonEmptyString(item.ownerUserId)
    && isNonEmptyString(item.machineId)
    && isNonEmptyString(item.harness)
    && isNonEmptyString(item.agentName)
    && typeof item.standbyState === "string"
    && VALID_STANDBY_STATES.has(item.standbyState as StandbyCollaboratorState)
    && typeof item.warmCapable === "boolean"
    && isOptionalString(item.spaceId)
    && isOptionalString(item.machineName)
    && isOptionalString(item.model)
    && isOptionalString(item.effort)
  );
};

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

const normalizeActiveCandidates = (
  collaborator: SpaceStandbyCollaborator,
  candidates: readonly SpaceStandbyCollaborator[],
): NonEmptyStandbyCandidates =>
  candidates.some((entry) => standbyCollaboratorKeyEquals(entry, collaborator))
    ? [candidates[0]!, ...candidates.slice(1)]
    : [collaborator, ...candidates];

/**
 * Pure boundary parser: validates raw Hub/proxy payloads so `{}` or contradictory
 * payloads (`collaborator: null` with non-empty `candidates`, or malformed optional
 * fields like `model: 42` / `machineName: {}`) fail closed into `{ ok: false }`.
 */
export const parseStandbyCollaboratorResponse = (raw: unknown): ParsedStandbyResponse => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false };
  const record = raw as Record<string, unknown>;
  if (!("collaborator" in record) || !Array.isArray(record.candidates)) return { ok: false };
  if (!record.candidates.every(isValidStandbyCollaborator)) return { ok: false };

  const candidates = record.candidates as readonly SpaceStandbyCollaborator[];
  if (record.collaborator === null) {
    return candidates.length === 0 ? { ok: true, kind: "empty" } : { ok: false };
  }
  if (!isValidStandbyCollaborator(record.collaborator)) return { ok: false };

  return {
    ok: true,
    kind: "active",
    collaborator: record.collaborator,
    candidates: normalizeActiveCandidates(record.collaborator, candidates),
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

const ZERO_CATALOG_COUNTS = {
  registeredCount: 0,
  enabledCount: 0,
  onlineEnabledCount: 0,
  manualOnlyOnlineCount: 0,
} as const;

type CatalogCounts = {
  readonly registeredCount: number;
  readonly enabledCount: number;
  readonly onlineEnabledCount: number;
  readonly manualOnlyOnlineCount: number;
};

const accumulateRegistration = (
  acc: CatalogCounts,
  registration: AgentRegistrationSummary,
): CatalogCounts => {
  const attached = registration.state === "enabled" || registration.state === "disabled";
  const enabled = registration.state === "enabled";
  const online = enabled && registration.live?.machine?.online === true;
  const manualOnlyOnline = online && registration.live?.machine?.autoAssign === false;
  return {
    registeredCount: acc.registeredCount + (attached ? 1 : 0),
    enabledCount: acc.enabledCount + (enabled ? 1 : 0),
    onlineEnabledCount: acc.onlineEnabledCount + (online ? 1 : 0),
    manualOnlyOnlineCount: acc.manualOnlyOnlineCount + (manualOnlyOnline ? 1 : 0),
  };
};

/** Pure functional summary of a Space's agent registration catalog. */
export const summarizeSpaceAgentRegistrations = (input: {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly registrations?: readonly AgentRegistrationSummary[];
}): SpaceAgentCatalogSnapshot =>
  input.isError
    ? { kind: "error" }
    : !input.isSuccess
      ? { kind: "loading" }
      : {
          kind: "loaded",
          ...(input.registrations ?? []).reduce<CatalogCounts>(
            accumulateRegistration,
            ZERO_CATALOG_COUNTS,
          ),
        };

/** Pure projection from component props to disjoint `StandbyQuerySnapshot`. */
export const buildStandbyQuerySnapshot = (input: {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly loaded: boolean;
}): StandbyQuerySnapshot =>
  input.collaborator
    ? {
        kind: "loaded_active",
        collaborator: input.collaborator,
        candidates: normalizeActiveCandidates(input.collaborator, input.candidates),
      }
    : input.loading
      ? { kind: "loading" }
      : input.error
        ? { kind: "error" }
        : !input.loaded
          ? { kind: "idle" }
          : input.candidates.length > 0
            ? { kind: "error" }
            : { kind: "loaded_empty" };

/** Pure projection of the first-responder hint carried into new Flow creation. */
export const projectCollaboratorHint = (
  collaborator: SpaceStandbyCollaborator | null,
): ChannelStandbyCollaboratorHint | undefined =>
  collaborator
    ? {
        ownerUserId: collaborator.ownerUserId,
        machineId: collaborator.machineId,
        harness: collaborator.harness,
        agentName: collaborator.agentName,
        ...(collaborator.model ? { model: collaborator.model } : {}),
        ...(collaborator.effort ? { effort: collaborator.effort } : {}),
      }
    : undefined;

const resolveEmptyStandbyWithCatalog = (
  catalog: SpaceAgentCatalogSnapshot,
): DraftStandbyPanelState => {
  switch (catalog.kind) {
    case "loading":
      return { kind: "loading" };
    case "error":
      return { kind: "error" };
    case "loaded":
      return catalog.registeredCount === 0
        ? { kind: "unconnected" }
        : catalog.enabledCount > 0
          && catalog.manualOnlyOnlineCount > 0
          && catalog.manualOnlyOnlineCount === catalog.onlineEnabledCount
          ? {
              kind: "manual_mention_only",
              manualOnlyOnlineCount: catalog.manualOnlyOnlineCount,
              offlineCount: Math.max(0, catalog.registeredCount - catalog.onlineEnabledCount),
            }
          : {
              kind: "registered_unavailable",
              registeredCount: catalog.registeredCount,
              enabledCount: catalog.enabledCount,
            };
  }
};

/** Total, exhaustive panel state resolver shared by desktop rail and mobile bar. */
export const resolveDraftStandbyPanelState = (input: {
  readonly standby: StandbyQuerySnapshot;
  readonly catalog: SpaceAgentCatalogSnapshot;
  readonly allowSwitch: boolean;
}): DraftStandbyPanelState => {
  switch (input.standby.kind) {
    case "idle":
      return { kind: "hidden" };
    case "loading":
      return { kind: "loading" };
    case "error":
      return { kind: "error" };
    case "loaded_active":
      return {
        kind: "active",
        collaborator: input.standby.collaborator,
        candidates: input.standby.candidates,
        canSwitch: input.allowSwitch && input.standby.candidates.length > 1,
      };
    case "loaded_empty":
      return resolveEmptyStandbyWithCatalog(input.catalog);
  }
};
