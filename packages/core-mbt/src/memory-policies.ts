import {
  memory_dream_proposal_guard,
  memory_dream_schedule_decision,
  memory_norn_auto_retire_decision,
  memory_organizer_action_gate,
  memory_organizer_create_guard,
  memory_organizer_run_eligibility,
  memory_organizer_write_guard,
  memory_page_write_budget_decision,
} from "#mbt";
import { i64, int } from "./primitives.js";

// --- Layer-2 Memory Organizer guardrails & scheduling algebra ---

export type MemoryOrganizerWriteGuard =
  | "block_unauthorized"
  | "block_exposure_widening"
  | "suggest_only"
  | "allow_direct";
const MEMORY_ORGANIZER_WRITE_GUARDS: readonly MemoryOrganizerWriteGuard[] = [
  "block_unauthorized",
  "block_exposure_widening",
  "suggest_only",
  "allow_direct",
];

export type MemoryOrganizerRunEligibility =
  | "skip_already_current"
  | "defer_in_flight"
  | "defer_active_churn"
  | "defer_cooldown"
  | "run_organizer";
const MEMORY_ORGANIZER_RUN_ELIGIBILITIES: readonly MemoryOrganizerRunEligibility[] = [
  "skip_already_current",
  "defer_in_flight",
  "defer_active_churn",
  "defer_cooldown",
  "run_organizer",
];

export type MemoryOrganizerActionKind = "skip" | "update_page" | "create_page" | "apply_sections";
const MEMORY_ORGANIZER_ACTION_CODES: Record<MemoryOrganizerActionKind, number> = {
  skip: 0,
  update_page: 1,
  create_page: 2,
  apply_sections: 3,
};

export type MemoryOrganizerActionGate =
  | "noop_skip"
  | "reject_invalid"
  | "reconcile_page"
  | "apply_create_page"
  | "apply_reconcile_sections";
const MEMORY_ORGANIZER_ACTION_GATES: readonly MemoryOrganizerActionGate[] = [
  "noop_skip",
  "reject_invalid",
  "reconcile_page",
  "apply_create_page",
  "apply_reconcile_sections",
];

export type MemoryOrganizerCreateGuard =
  | "block_invalid_parent"
  | "block_root_drift"
  | "block_duplicate_page"
  | "allow_create";
const MEMORY_ORGANIZER_CREATE_GUARDS: readonly MemoryOrganizerCreateGuard[] = [
  "block_invalid_parent",
  "block_root_drift",
  "block_duplicate_page",
  "allow_create",
];

export function memoryOrganizerWriteGuard(i: {
  readonly flowIsClosed: boolean;
  readonly targetIsOpen: boolean;
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetCanEdit: boolean;
}): MemoryOrganizerWriteGuard {
  const code = memory_organizer_write_guard(
    i.flowIsClosed,
    i.targetIsOpen,
    i.targetIsGovernance,
    i.targetAgentSuggestOnly,
    i.targetCanEdit,
  );
  return MEMORY_ORGANIZER_WRITE_GUARDS[code] ?? "block_unauthorized";
}

export function memoryOrganizerRunEligibility(i: {
  readonly hasNewMessages: boolean;
  readonly quietElapsedMs: number;
  readonly quietThresholdMs: number;
  readonly cooldownElapsedMs: number;
  readonly cooldownMs: number;
  readonly hasInFlight: boolean;
  readonly hasActiveAgent: boolean;
  readonly watermarkCurrent: boolean;
}): MemoryOrganizerRunEligibility {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.quietElapsedMs)));
  const threshold = Math.max(0, Math.min(86_400_000, Math.trunc(i.quietThresholdMs)));
  const cooldownElapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.cooldownElapsedMs)));
  const cooldown = Math.max(0, Math.min(86_400_000, Math.trunc(i.cooldownMs)));
  const code = memory_organizer_run_eligibility(
    i.hasNewMessages,
    i64(elapsed),
    i64(threshold),
    i64(cooldownElapsed),
    i64(cooldown),
    i.hasInFlight,
    i.hasActiveAgent,
    i.watermarkCurrent,
  );
  return MEMORY_ORGANIZER_RUN_ELIGIBILITIES[code] ?? "skip_already_current";
}

export function memoryOrganizerActionGate(i: {
  readonly action: MemoryOrganizerActionKind;
  readonly hasTargetPage: boolean;
  readonly hasSectionUpdates: boolean;
  readonly hasTitle: boolean;
  readonly hasNonEmptyBody: boolean;
}): MemoryOrganizerActionGate {
  const code = memory_organizer_action_gate(
    MEMORY_ORGANIZER_ACTION_CODES[i.action],
    i.hasTargetPage,
    i.hasSectionUpdates,
    i.hasTitle,
    i.hasNonEmptyBody,
  );
  return MEMORY_ORGANIZER_ACTION_GATES[code] ?? "reject_invalid";
}

export function memoryOrganizerCreateGuard(i: {
  readonly hasParentId: boolean;
  readonly parentValidAndCompatible: boolean;
  readonly spaceHasHierarchy: boolean;
  readonly hasDuplicatePage: boolean;
}): MemoryOrganizerCreateGuard {
  const code = memory_organizer_create_guard(
    i.hasParentId,
    i.parentValidAndCompatible,
    i.spaceHasHierarchy,
    i.hasDuplicatePage,
  );
  return MEMORY_ORGANIZER_CREATE_GUARDS[code] ?? "block_invalid_parent";
}

// --- Space Memory Dream scheduling & proposal apply guardrails ---

export type MemoryDreamScheduleDecision =
  | "skip_no_pages"
  | "defer_in_flight"
  | "skip_up_to_date"
  | "defer_cooldown"
  | "defer_retry_backoff"
  | "run_dream";

const MEMORY_DREAM_SCHEDULE_DECISIONS: readonly MemoryDreamScheduleDecision[] = [
  "skip_no_pages",
  "defer_in_flight",
  "skip_up_to_date",
  "defer_cooldown",
  "defer_retry_backoff",
  "run_dream",
];

export type MemoryDreamProposalGuardKind =
  | "delete_empty"
  | "rename_page"
  | "reparent_page"
  | "delegate_agent";

const MEMORY_DREAM_PROPOSAL_KIND_CODES: Record<MemoryDreamProposalGuardKind, number> = {
  delete_empty: 0,
  rename_page: 1,
  reparent_page: 2,
  delegate_agent: 3,
};

export type MemoryDreamProposalGuard =
  | "block_unauthorized"
  | "block_privacy_boundary"
  | "block_destructive_precondition"
  | "require_agent_consolidation"
  | "allow_direct_apply";

const MEMORY_DREAM_PROPOSAL_GUARDS: readonly MemoryDreamProposalGuard[] = [
  "block_unauthorized",
  "block_privacy_boundary",
  "block_destructive_precondition",
  "require_agent_consolidation",
  "allow_direct_apply",
];

export function memoryDreamScheduleDecision(i: {
  readonly hasPages: boolean;
  readonly treeChanged: boolean;
  readonly elapsedSinceLastMs: number;
  readonly minIntervalMs: number;
  readonly hasInFlight: boolean;
  readonly manualTrigger: boolean;
  readonly failedAttempts: number;
  readonly maxAttempts: number;
  readonly retryBackoffElapsed: boolean;
}): MemoryDreamScheduleDecision {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.elapsedSinceLastMs)));
  const interval = Math.max(0, Math.min(604_800_000, Math.trunc(i.minIntervalMs)));
  const failed = Math.max(0, Math.min(1000, Math.trunc(i.failedAttempts)));
  const maxAttempts = Math.max(1, Math.min(100, Math.trunc(i.maxAttempts)));
  const code = memory_dream_schedule_decision(
    i.hasPages,
    i.treeChanged,
    i64(elapsed),
    i64(interval),
    i.hasInFlight,
    i.manualTrigger,
    int(failed),
    int(maxAttempts),
    i.retryBackoffElapsed,
  );
  return MEMORY_DREAM_SCHEDULE_DECISIONS[code] ?? "skip_up_to_date";
}

export function memoryDreamProposalGuard(i: {
  readonly proposalKind: MemoryDreamProposalGuardKind;
  readonly targetCanEdit: boolean;
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetIsRestricted: boolean;
  readonly dreamScopeIsOpen: boolean;
  readonly targetHasChildren: boolean;
  readonly targetHasRunningPrograms: boolean;
  readonly targetIsTrulyEmpty: boolean;
  readonly parentAccessWidens: boolean;
}): MemoryDreamProposalGuard {
  const code = memory_dream_proposal_guard(
    MEMORY_DREAM_PROPOSAL_KIND_CODES[i.proposalKind],
    i.targetCanEdit,
    i.targetIsGovernance,
    i.targetAgentSuggestOnly,
    i.targetIsRestricted,
    i.dreamScopeIsOpen,
    i.targetHasChildren,
    i.targetHasRunningPrograms,
    i.targetIsTrulyEmpty,
    i.parentAccessWidens,
  );
  return MEMORY_DREAM_PROPOSAL_GUARDS[code] ?? "block_unauthorized";
}

// --- Memory anti-bloat hard gates ---

export type MemoryNornAutoRetireDecision = "keep" | "defer_human" | "auto_retire";

const MEMORY_NORN_AUTO_RETIRE_DECISIONS: readonly MemoryNornAutoRetireDecision[] = [
  "keep",
  "defer_human",
  "auto_retire",
];

export function memoryNornAutoRetireDecision(i: {
  readonly isPageProgram: boolean;
  readonly stateCompleted: boolean;
  readonly hasStopOrError: boolean;
  readonly sourceMatches: boolean;
  readonly isGovernance: boolean;
  readonly agentSuggestOnly: boolean;
  readonly elapsedMs: number;
  readonly graceMs: number;
}): MemoryNornAutoRetireDecision {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.elapsedMs)));
  const grace = Math.max(0, Math.min(604_800_000, Math.trunc(i.graceMs)));
  const code = memory_norn_auto_retire_decision(
    i.isPageProgram,
    i.stateCompleted,
    i.hasStopOrError,
    i.sourceMatches,
    i.isGovernance,
    i.agentSuggestOnly,
    i64(elapsed),
    i64(grace),
  );
  return MEMORY_NORN_AUTO_RETIRE_DECISIONS[code] ?? "keep";
}

export type MemoryPageWriteBudgetDecision = "allow" | "allow_with_warning" | "block_growth";

const MEMORY_PAGE_WRITE_BUDGET_DECISIONS: readonly MemoryPageWriteBudgetDecision[] = [
  "allow",
  "allow_with_warning",
  "block_growth",
];

export function memoryPageWriteBudgetDecision(i: {
  readonly principalIsAgent: boolean;
  readonly pageNetGrew: boolean;
  readonly pageAfterOverHard: boolean;
  readonly pageGrowthSignificant: boolean;
  readonly sectionHardGrowth: boolean;
  readonly softWarn: boolean;
}): MemoryPageWriteBudgetDecision {
  const code = memory_page_write_budget_decision(
    i.principalIsAgent,
    i.pageNetGrew,
    i.pageAfterOverHard,
    i.pageGrowthSignificant,
    i.sectionHardGrowth,
    i.softWarn,
  );
  return MEMORY_PAGE_WRITE_BUDGET_DECISIONS[code] ?? "allow";
}
