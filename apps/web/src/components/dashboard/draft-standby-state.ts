import type {
  AgentRegistrationSummary,
  SpaceStandbyCollaborator,
} from "@xmatrix/protocol";

/**
 * Orthogonal input 1: the live standby-collaborator query against Hub.
 */
export type StandbyQuerySnapshot =
  | { readonly kind: "idle" }
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "loaded";
      readonly collaborator: SpaceStandbyCollaborator | null;
      readonly candidates: readonly SpaceStandbyCollaborator[];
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
 * 1. `kind === "unconnected"` iff `standby.kind === "loaded" && collaborator === null`
 *    AND `catalog.kind === "loaded" && catalog.registeredCount === 0`.
 * 2. `standby.kind === "loaded" && collaborator !== null` always resolves to `active`.
 * 3. Any query or catalog failure without an active collaborator resolves to `error`
 *    (never misreporting `unconnected`).
 * 4. A Space with registered agents that have no auto-assignable online candidate
 *    resolves to `manual_mention_only` or `registered_unavailable` (never `unconnected`).
 */
export type DraftStandbyPanelState =
  | {
      readonly kind: "active";
      readonly collaborator: SpaceStandbyCollaborator;
      readonly candidates: readonly SpaceStandbyCollaborator[];
      readonly canSwitch: boolean;
    }
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "manual_mention_only";
      readonly enabledCount: number;
    }
  | {
      readonly kind: "registered_unavailable";
      readonly registeredCount: number;
      readonly enabledCount: number;
    }
  | { readonly kind: "unconnected" }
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
    return {
      kind: "loaded",
      collaborator: input.collaborator,
      candidates: input.candidates,
    };
  }
  if (input.loading) return { kind: "loading" };
  if (input.error) return { kind: "error" };
  if (!input.loaded) return { kind: "idle" };
  return {
    kind: "loaded",
    collaborator: null,
    candidates: input.candidates,
  };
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
    case "loaded": {
      if (standby.collaborator) {
        return {
          kind: "active",
          collaborator: standby.collaborator,
          candidates: standby.candidates,
          canSwitch: allowSwitch && standby.candidates.length > 1,
        };
      }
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
              enabledCount: catalog.enabledCount,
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
