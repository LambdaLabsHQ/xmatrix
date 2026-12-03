import {
  quotaClassifyHandoffPrecheck,
  quotaDetectHarnessAccountDelta,
} from "@xmatrix/core-mbt";
import type { HarnessInventory, HarnessInventoryItem } from "./harness-management.js";

/**
 * Pure consistency algebra shared across Hub and DB, backed by the Z3-proved
 * MoonBit core (`packages/core-mbt/mbt/quota_handoff.mbt`).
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
 */
export function classifyHandoffPrecheckRefusal(input: {
  refusalCode: string;
  hasExplicitPlacement: boolean;
  isUsageLimitHandoff: boolean;
}): HandoffPrecheckDecision {
  const decision = quotaClassifyHandoffPrecheck({
    isUsageLimit: input.isUsageLimitHandoff,
    isQuotaExhausted: input.refusalCode === "registration_quota_exhausted",
    hasExplicitPlacement: input.hasExplicitPlacement,
  });
  if (!decision.keepSource || decision.refusalCode === "none") {
    return { action: "proceed_stop_then_offer" };
  }
  return {
    action: "keep_source",
    code: decision.refusalCode,
    verifyQuota: decision.verifyQuota,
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

/**
 * Detect harnesses whose local or remote account changed between two
 * observations of a Machine's harness inventory (deduplicated per harness id).
 */
export function detectHarnessInventoryAccountChanges(
  previous: HarnessInventory | undefined,
  next: HarnessInventory,
): HarnessInventoryAccountChanges {
  if (!previous) return { accountChangedHarnesses: [], probeHarnesses: [] };
  const prevById = new Map<string, HarnessInventoryItem>();
  for (const item of previous.items) prevById.set(item.id, item);

  const seenIds = new Set<string>();
  const accountChangedHarnesses: string[] = [];
  const probeHarnesses: string[] = [];

  for (const item of next.items) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    const prev = prevById.get(item.id);
    if (!prev) continue;
    const delta = quotaDetectHarnessAccountDelta({
      prevAccount: normalizedLoginAccount(prev),
      nextAccount: normalizedLoginAccount(item),
      prevLogin: prev.login,
      nextLogin: item.login,
      nextInstalled: item.installed,
      nextQuotaPermitted: item.quotaAccess === undefined || item.quotaAccess === "granted",
    });
    if (!delta.changed) continue;
    accountChangedHarnesses.push(item.id);
    if (delta.shouldProbe) probeHarnesses.push(item.id);
  }

  return { accountChangedHarnesses, probeHarnesses };
}
