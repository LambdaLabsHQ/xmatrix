import type { HarnessInventory, HarnessInventoryItem } from "./harness-management.js";

/**
 * Pure consistency algebra shared across Hub, DB, and formal model checking
 * (`docs/formal/quota-handoff-consistency.tla`).
 */

export type HandoffPrecheckRefusalCode =
  | "handoff_kept_quota_exhausted"
  | "handoff_kept_placement_quota_exhausted"
  | "handoff_kept_placement"
  | "handoff_kept_unavailable";

export type HandoffPrecheckDecision =
  | { action: "proceed_stop_then_offer" }
  | {
    action: "keep_source";
    code: HandoffPrecheckRefusalCode;
    verifyQuota: boolean;
  };

/**
 * Classify a handoff successor precheck refusal without burying quota
 * exhaustion inside a generic placement failure.
 *
 * - Usage-limit handoffs keep the stop-then-offer path (the source has no
 *   quota left to continue).
 * - Quota exhaustion always triggers on-demand fresh quota verification and
 *   60s auto-replay (`verifyQuota: true`), whether or not explicit placement
 *   (`machine:` / `pwd:`) was written, while preserving the exact cause.
 */
export function classifyHandoffPrecheckRefusal(input: {
  refusalCode: string;
  hasExplicitPlacement: boolean;
  isUsageLimitHandoff: boolean;
}): HandoffPrecheckDecision {
  if (input.isUsageLimitHandoff) {
    return { action: "proceed_stop_then_offer" };
  }
  if (input.refusalCode === "registration_quota_exhausted") {
    return {
      action: "keep_source",
      code: input.hasExplicitPlacement
        ? "handoff_kept_placement_quota_exhausted"
        : "handoff_kept_quota_exhausted",
      verifyQuota: true,
    };
  }
  return {
    action: "keep_source",
    code: input.hasExplicitPlacement ? "handoff_kept_placement" : "handoff_kept_unavailable",
    verifyQuota: false,
  };
}

export interface HarnessInventoryAccountChanges {
  /** Harnesses whose signed-in account or sign-in state changed. */
  accountChangedHarnesses: string[];
  /** Subset of changed harnesses that are now signed in with quota access allowed. */
  probeHarnesses: string[];
}

function normalizedLoginAccount(item: Pick<HarnessInventoryItem, "loginAccount"> | undefined): string | undefined {
  const value = item?.loginAccount?.trim().toLowerCase();
  return value ? value : undefined;
}

function quotaAccessPermitsProbe(item: Pick<HarnessInventoryItem, "quotaAccess">): boolean {
  return item.quotaAccess === undefined || item.quotaAccess === "granted";
}

/**
 * Detect harnesses whose local or remote account changed between two
 * observations of a Machine's harness inventory.
 *
 * Only positive transitions between known states trigger invalidation so
 * initial discovery (when `previous` is absent or lacked account data) never
 * spuriously wipes valid readings:
 * - distinct non-empty `loginAccount` values (`acctA` -> `acctB`)
 * - explicit sign-in state transition (`signed_in` <-> `signed_out`)
 */
export function detectHarnessInventoryAccountChanges(
  previous: HarnessInventory | undefined,
  next: HarnessInventory,
): HarnessInventoryAccountChanges {
  if (!previous) return { accountChangedHarnesses: [], probeHarnesses: [] };
  const prevById = new Map<string, HarnessInventoryItem>();
  for (const item of previous.items) prevById.set(item.id, item);

  const accountChangedHarnesses: string[] = [];
  const probeHarnesses: string[] = [];

  for (const item of next.items) {
    const prev = prevById.get(item.id);
    if (!prev) continue;
    const prevAcct = normalizedLoginAccount(prev);
    const nextAcct = normalizedLoginAccount(item);
    const switchedAccount = Boolean(prevAcct && nextAcct && prevAcct !== nextAcct);
    const signedOut = prev.login === "signed_in" && item.login === "signed_out";
    const signedBackIn = prev.login === "signed_out" && item.login === "signed_in";
    if (!switchedAccount && !signedOut && !signedBackIn) continue;

    accountChangedHarnesses.push(item.id);
    if (item.installed && item.login !== "signed_out" && quotaAccessPermitsProbe(item)) {
      probeHarnesses.push(item.id);
    }
  }

  return { accountChangedHarnesses, probeHarnesses };
}
