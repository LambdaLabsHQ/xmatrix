import {
  standbyCollaboratorKeyEquals,
  type AgentRegistrationSummary,
  type SpaceStandbyCollaborator,
  type StandbyCollaboratorState,
} from "@xmatrix/protocol";

const VALID_STANDBY_STATES = new Set<StandbyCollaboratorState>(["ready", "warming", "online"]);

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isValidStandbyCollaborator(value: unknown): value is SpaceStandbyCollaborator {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.ownerUserId === "string" && item.ownerUserId.trim().length > 0
    && typeof item.machineId === "string" && item.machineId.trim().length > 0
    && typeof item.harness === "string" && item.harness.trim().length > 0
    && typeof item.agentName === "string" && item.agentName.trim().length > 0
    && typeof item.standbyState === "string" && VALID_STANDBY_STATES.has(item.standbyState as StandbyCollaboratorState)
    && typeof item.warmCapable === "boolean"
    && isOptionalString(item.spaceId)
    && isOptionalString(item.machineName)
    && isOptionalString(item.model)
    && isOptionalString(item.effort)
  );
}

export type ParsedStandbyResponse =
  | { readonly ok: false }
  | { readonly ok: true; readonly kind: "empty" }
  | {
      readonly ok: true;
      readonly kind: "active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: readonly [SpaceStandbyCollaborator, ...SpaceStandbyCollaborator[]];
    };

/**
 * Validates raw Hub/proxy payloads at the boundary so `{}` or contradictory
 * payloads (`collaborator: null` with non-empty `candidates`) are rejected as
 * errors and can never enter the `loaded_empty` / `unconnected` branch.
 */
export function parseStandbyCollaboratorResponse(raw: unknown): ParsedStandbyResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false };
  const record = raw as Record<string, unknown>;
  if (!("collaborator" in record) || !Array.isArray(record.candidates)) return { ok: false };

  const candidates: SpaceStandbyCollaborator[] = [];
  for (const entry of record.candidates) {
    if (!isValidStandbyCollaborator(entry)) return { ok: false };
    candidates.push(entry);
  }

  if (record.collaborator === null) {
    if (candidates.length > 0) return { ok: false };
    return { ok: true, kind: "empty" };
  }

  if (!isValidStandbyCollaborator(record.collaborator)) return { ok: false };
  const collaborator = record.collaborator;
  const hasSelected = candidates.some((entry) => standbyCollaboratorKeyEquals(entry, collaborator));
  const normalizedCandidates: [SpaceStandbyCollaborator, ...SpaceStandbyCollaborator[]] = hasSelected
    ? [candidates[0]!, ...candidates.slice(1)]
    : [collaborator, ...candidates];
  return {
    ok: true,
    kind: "active",
    collaborator,
    candidates: normalizedCandidates,
  };
}

/**
 * Orthogonal input 1: the live standby-collaborator query against Hub.
 *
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
      readonly candidates: readonly [SpaceStandbyCollaborator, ...SpaceStandbyCollaborator[]];
    };

/**
 * Orthogonal input 2: the Space's agent registration catalog.
 *
 * A `loaded` snapshot with `registeredCount === 0` is the ONLY authoritative
 * proof that the Space has no connected agents yet.
 */
export type SpaceAgentCatalogSnapshot =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "loaded";
      /** Registrations attached to this Space (`state === "enabled" || "disabled"`). */
      readonly registeredCount: number;
      /** Registrations currently enabled in this Space (`state === "enabled"`). */
      readonly enabledCount: number;
      /** Enabled registrations whose machine daemon is currently online. */
      readonly onlineEnabledCount: number;
      /** Enabled + online registrations whose owner disabled automatic assignment (`autoAssign === false`). */
      readonly manualOnlyOnlineCount: number;
    };

/**
 * Total, exhaustive UI state for the New Flow standby collaborator slot.
 *
 * Formal invariants (verified exhaustively across the finite product space):
 * 1. `kind === "unconnected"` iff `standby.kind === "loaded_empty"`
 *    AND `catalog.kind === "loaded" && catalog.registeredCount === 0`.
 * 2. `standby.kind === "loaded_active"` always resolves to `active`.
 * 3. Any query or catalog failure without an active collaborator resolves to `error`
 *    (never misreporting `unconnected`).
 * 4. A Space with registered agents that have no auto-assignable online candidate
 *    resolves to `manual_mention_only` (reporting exact `manualOnlyOnlineCount`)
 *    or `registered_unavailable` (never `unconnected`).
 */
export type DraftStandbyPanelState =
  | {
      readonly kind: "active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: readonly [SpaceStandbyCollaborator, ...SpaceStandbyCollaborator[]];
      readonly canSwitch: boolean;
    }
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      /** Space has online enabled agents that only accept explicit machine dispatch (`autoAssign: false`). */
      readonly kind: "manual_mention_only";
      readonly manualOnlyOnlineCount: number;
      readonly offlineCount: number;
    }
  | {
      /** Space already has registered agents, but none can auto-reply right now (offline / disabled / signed out / blocked). */
      readonly kind: "registered_unavailable";
      readonly registeredCount: number;
      readonly enabledCount: number;
    }
  | {
      /** PROVEN: both standby query AND registration catalog succeeded with 0 registered agents in this Space. */
      readonly kind: "unconnected";
    }
  | { readonly kind: "hidden" };

export function summarizeSpaceAgentRegistrations(input: {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly registrations?: readonly AgentRegistrationSummary[];
}): SpaceAgentCatalogSnapshot {
  if (input.isError) return { kind: "error" };
  if (!input.isSuccess) return { kind: "loading" };
  const list = input.registrations ?? [];
  let registeredCount = 0;
  let enabledCount = 0;
  let onlineEnabledCount = 0;
  let manualOnlyOnlineCount = 0;
  for (const registration of list) {
    if (registration.state === "enabled" || registration.state === "disabled") {
      registeredCount += 1;
    }
    if (registration.state !== "enabled") continue;
    enabledCount += 1;
    const machine = registration.live?.machine;
    if (machine?.online) {
      onlineEnabledCount += 1;
      if (machine.autoAssign === false) {
        manualOnlyOnlineCount += 1;
      }
    }
  }
  return {
    kind: "loaded",
    registeredCount,
    enabledCount,
    onlineEnabledCount,
    manualOnlyOnlineCount,
  };
}

export function buildStandbyQuerySnapshot(input: {
  readonly collaborator: SpaceStandbyCollaborator | null;
  readonly candidates: readonly SpaceStandbyCollaborator[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly loaded: boolean;
}): StandbyQuerySnapshot {
  if (input.collaborator) {
    const hasSelected = input.candidates.some((entry) => standbyCollaboratorKeyEquals(entry, input.collaborator!));
    const normalizedCandidates: [SpaceStandbyCollaborator, ...SpaceStandbyCollaborator[]] = hasSelected
      ? [input.candidates[0]!, ...input.candidates.slice(1)]
      : [input.collaborator, ...input.candidates];
    return {
      kind: "loaded_active",
      collaborator: input.collaborator,
      candidates: normalizedCandidates,
    };
  }
  if (input.loading) return { kind: "loading" };
  if (input.error) return { kind: "error" };
  if (!input.loaded) return { kind: "idle" };
  // Contradictory props (`collaborator === null` while `candidates` is non-empty)
  // must fail safe into `error`, never `loaded_empty`.
  if (input.candidates.length > 0) return { kind: "error" };
  return { kind: "loaded_empty" };
}

export function resolveDraftStandbyPanelState(input: {
  readonly standby: StandbyQuerySnapshot;
  readonly catalog: SpaceAgentCatalogSnapshot;
  readonly allowSwitch: boolean;
}): DraftStandbyPanelState {
  const { standby, catalog, allowSwitch } = input;
  switch (standby.kind) {
    case "idle":
      return { kind: "hidden" };
    case "loading":
      return { kind: "loading" };
    case "error":
      return { kind: "error" };
    case "loaded_active":
      return {
        kind: "active",
        collaborator: standby.collaborator,
        candidates: standby.candidates,
        canSwitch: allowSwitch && standby.candidates.length > 1,
      };
    case "loaded_empty": {
      switch (catalog.kind) {
        case "loading":
          return { kind: "loading" };
        case "error":
          return { kind: "error" };
        case "loaded": {
          if (catalog.registeredCount === 0) {
            return { kind: "unconnected" };
          }
          if (
            catalog.enabledCount > 0
            && catalog.manualOnlyOnlineCount > 0
            && catalog.manualOnlyOnlineCount === catalog.onlineEnabledCount
          ) {
            return {
              kind: "manual_mention_only",
              manualOnlyOnlineCount: catalog.manualOnlyOnlineCount,
              offlineCount: Math.max(0, catalog.registeredCount - catalog.onlineEnabledCount),
            };
          }
          return {
            kind: "registered_unavailable",
            registeredCount: catalog.registeredCount,
            enabledCount: catalog.enabledCount,
          };
        }
      }
    }
  }
}
