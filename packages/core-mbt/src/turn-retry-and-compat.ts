import {
  compat_admit_client,
  compat_compare_core,
  compat_compare_prerelease_presence,
  turn_retry_delay_ms,
  turn_retry_failure_state,
  turn_retry_is_active,
  turn_retry_next_attempt,
  turn_retry_terminal_action_state,
} from "#mbt";
import { bi64, num } from "./primitives.js";

// --- 10. Client SemVer & compatibility admission ---

export const compatCompareCore = (
  a: readonly [bigint, bigint, bigint],
  b: readonly [bigint, bigint, bigint],
): number => compat_compare_core(bi64(a[0]), bi64(a[1]), bi64(a[2]), bi64(b[0]), bi64(b[1]), bi64(b[2]));

export const compatComparePrereleasePresence = (aHasPre: boolean, bHasPre: boolean): number =>
  compat_compare_prerelease_presence(aHasPre, bHasPre);

const COMPAT_REASONS = ["compatible", "identity_invalid", "protocol_unsupported", "version_too_old"] as const;
export const compatAdmitClient = (
  identityValid: boolean,
  protocolMatches: boolean,
  versionCmp: number | undefined,
): (typeof COMPAT_REASONS)[number] =>
  COMPAT_REASONS[compat_admit_client(identityValid, protocolMatches, versionCmp !== undefined, versionCmp ?? 0)] ?? "identity_invalid";

// --- 28. Agent turn capacity-retry state machine (Z3-proved backoff & budget) ---

export const TURN_RETRY_STATES = [
  "waiting",
  "issued",
  "completed",
  "cancelled",
  "exhausted",
  "unsafe",
  "expired",
  "ineligible",
] as const;

export type TurnRetryState = (typeof TURN_RETRY_STATES)[number];

export function turnRetryIsActive(state: TurnRetryState): boolean {
  const code = TURN_RETRY_STATES.indexOf(state);
  return code >= 0 ? turn_retry_is_active(code) : false;
}

export function turnRetryFailureTransition(i: {
  readonly isCapacity: boolean;
  readonly safeToContinue: boolean;
  readonly used: number;
}): {
  readonly state: TurnRetryState;
  readonly attempt: number;
  readonly delayMs: number;
} {
  const clampedUsed = Number.isInteger(i.used) ? Math.max(0, Math.min(3, i.used)) : 3;
  const stateCode = turn_retry_failure_state(i.isCapacity, i.safeToContinue, clampedUsed);
  const attempt = turn_retry_next_attempt(stateCode, clampedUsed);
  const delayMs = stateCode === 0 ? num(turn_retry_delay_ms(clampedUsed)) : 0;
  return {
    state: TURN_RETRY_STATES[stateCode] ?? "ineligible",
    attempt,
    delayMs,
  };
}

export function turnRetryTerminalActionState(i: {
  readonly prevState: TurnRetryState;
  readonly sameOperation: boolean;
  readonly action: "completed" | "cancelled";
}): TurnRetryState {
  const prevCode = TURN_RETRY_STATES.indexOf(i.prevState);
  if (prevCode < 0) return i.prevState;
  const actionCode = i.action === "completed" ? 0 : 1;
  const nextCode = turn_retry_terminal_action_state(prevCode, i.sameOperation, actionCode);
  return TURN_RETRY_STATES[nextCode] ?? i.prevState;
}
