import {
  agentAccessGrant,
  agentAccessModes,
  type AgentAccessGrant,
  type AgentAccessMode,
  type AgentPreset,
  type AgentRegistrationEnvironment,
} from "@xmatrix/protocol";

/** A machine owner's harness environment as the Hub reads it back, with what
 * full access adds to that harness's launch. */
export type AgentEnvironmentState = {
  key: { ownerUserId: string; machineId: string; harness: string };
  version: number;
  environment: AgentRegistrationEnvironment | null;
  /** Absent from a Hub that does not report it. */
  fullAccess?: AgentAccessGrant;
  /** The modes this harness can be given; absent means `full` alone. */
  accessModes?: AgentAccessMode[];
};

export type InlineCandidateAccess = {
  /** Present when the machine owner already confirmed an access mode for this harness on this machine. */
  confirmedMode: AgentAccessMode | null;
  /** Resolved full-access grant (from Hub when loaded, else protocol preset fallback). */
  fullAccess: AgentAccessGrant;
  /** Supported access modes (from Hub when loaded, else protocol preset fallback). */
  modes: AgentAccessMode[];
  /** Whether the Hub environment query is currently in flight. */
  loading: boolean;
  /** Whether a concrete Hub environment payload was observed. */
  resolved: boolean;
};

/** Stable per-(machine, harness) key used in confirmed access maps so two
 * machines with the same harness never overwrite each other's chosen mode. */
export function accessConfirmationKey(key: { machineId: string; harness: string }): string {
  return `${key.machineId}:${key.harness}`;
}

export function lookupConfirmedAccess(
  confirmed: ReadonlyMap<string, AgentAccessMode> | undefined,
  key: { machineId: string; harness: string },
): AgentAccessMode | undefined {
  if (!confirmed) return undefined;
  return confirmed.get(accessConfirmationKey(key)) ?? confirmed.get(key.harness);
}

export function isResolvedEnvironmentState(state: Partial<AgentEnvironmentState> | undefined): state is AgentEnvironmentState {
  return Boolean(
    state
    && (typeof state.version === "number" || state.fullAccess !== undefined || state.environment !== undefined),
  );
}

export function deriveInlineCandidateAccess(
  preset: AgentPreset,
  state: Partial<AgentEnvironmentState> | undefined,
  loading: boolean,
): InlineCandidateAccess {
  const resolved = isResolvedEnvironmentState(state);
  const confirmedMode = state?.environment?.launch?.access ?? null;
  const fullAccess = state?.fullAccess ?? agentAccessGrant(preset, "full");
  const modes = state?.accessModes && state.accessModes.length > 0
    ? state.accessModes
    : agentAccessModes(preset);
  return { confirmedMode, fullAccess, modes, loading, resolved };
}

export function effectiveInlineMode(
  access: InlineCandidateAccess,
  chosen: AgentAccessMode | undefined,
): AgentAccessMode {
  if (access.confirmedMode) return access.confirmedMode;
  if (chosen && access.modes.includes(chosen)) return chosen;
  return "full";
}

/** Concise inline launch tokens (args, env, session) shown directly under each agent row. */
export function compactFullAccessTokens(grant: AgentAccessGrant): string[] {
  return [
    ...grant.args,
    ...Object.entries(grant.env).map(([key, value]) => `${key}=${value}`),
    ...Object.entries(grant.session).map(([key, value]) => `${key}=${value}`),
  ];
}

export function buildConfirmedAccessMap<
  T extends { id: string; key: { machineId: string; harness: string } },
>(
  candidates: readonly T[],
  accessById: ReadonlyMap<string, InlineCandidateAccess>,
  chosenModes: ReadonlyMap<string, AgentAccessMode>,
): Map<string, AgentAccessMode> {
  const confirmed = new Map<string, AgentAccessMode>();
  for (const candidate of candidates) {
    const access = accessById.get(candidate.id);
    if (!access) continue;
    // Already confirmed on this machine (e.g. in another Space): omit so `create` writes no mode.
    if (access.confirmedMode) continue;
    confirmed.set(
      accessConfirmationKey(candidate.key),
      effectiveInlineMode(access, chosenModes.get(candidate.id)),
    );
  }
  return confirmed;
}

export function isCandidateSignedOut(candidate: { loginState?: string }): boolean {
  return candidate.loginState === "signed_out";
}

/** Places ready/unknown candidates first and explicitly signed-out candidates
 * afterwards, preserving alphabetical order within each group. */
export function orderFoundCandidates<
  T extends { loginState?: string; preset: { displayName: string }; machineName: string },
>(candidates: readonly T[]): T[] {
  return [...candidates].sort((left, right) => {
    const leftOut = isCandidateSignedOut(left) ? 1 : 0;
    const rightOut = isCandidateSignedOut(right) ? 1 : 0;
    if (leftOut !== rightOut) return leftOut - rightOut;
    return left.preset.displayName.localeCompare(right.preset.displayName)
      || left.machineName.localeCompare(right.machineName);
  });
}

/** Default Found-list selection: ready/unknown candidates start checked while
 * explicitly signed-out candidates start unchecked so owners do not bring them
 * in only to see sign-in errors and disable them right away. */
export function isCandidateSelected(
  candidate: { id: string; loginState?: string },
  overrides: ReadonlyMap<string, boolean>,
): boolean {
  const override = overrides.get(candidate.id);
  if (override !== undefined) return override;
  return !isCandidateSignedOut(candidate);
}
