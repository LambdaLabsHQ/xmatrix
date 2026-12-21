import {
  collaborator_birthplace_edit_dispatch,
  collaborator_birthplace_sync_plan,
  collaborator_inline_should_reconcile,
  collaborator_slot_transition,
  connector_edit_should_replay,
  problem_reason_is_code_shaped,
  problem_surface_decide,
} from "#mbt";

// --- 25. Collaborator Declaration reconciliation & Connector replay-guard algebra ---

const COLLABORATOR_SLOT_TRANSITIONS = [
  "noop",
  "spawn",
  "reconfigure",
  "handoff",
  "stop",
  "error_unknown_slot",
] as const;

export const collaboratorSlotTransition = (i: {
  readonly inPrevScope: boolean;
  readonly inNextScope: boolean;
  readonly hasOrdinal: boolean;
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
}): (typeof COLLABORATOR_SLOT_TRANSITIONS)[number] =>
  COLLABORATOR_SLOT_TRANSITIONS[
    collaborator_slot_transition(
      i.inPrevScope,
      i.inNextScope,
      i.hasOrdinal,
      i.identityChanged,
      i.configChanged,
    )
  ] ?? "noop";

export const collaboratorInlineShouldReconcile = (i: {
  readonly isHumanAuthor: boolean;
  readonly hasPrevBlocks: boolean;
  readonly hasNextBlocks: boolean;
  readonly blocksEqual: boolean;
}): boolean =>
  collaborator_inline_should_reconcile(
    i.isHumanAuthor,
    i.hasPrevBlocks,
    i.hasNextBlocks,
    i.blocksEqual,
  );

export const connectorEditShouldReplay = (
  hadPrevConnector: boolean,
  hasNextConnector: boolean,
): boolean => connector_edit_should_replay(hadPrevConnector, hasNextConnector);

const BIRTHPLACE_ORIGINS = ["reconcile_api", "doc_edit", "agent_message"] as const;
const BIRTHPLACE_ACTION_KINDS = [
  "noop",
  "spawn",
  "reconfigure",
  "handoff",
  "stop",
  "interrupt",
  "reborn",
  "bind_ordinal",
] as const;
const BIRTHPLACE_REWRITE_MODES = ["none", "update", "remove", "bind"] as const;

export type BirthplaceSyncOrigin = (typeof BIRTHPLACE_ORIGINS)[number];
export type BirthplaceActionKind = (typeof BIRTHPLACE_ACTION_KINDS)[number];
export type BirthplaceSyncRewriteMode = (typeof BIRTHPLACE_REWRITE_MODES)[number];

/** Z3-proved birthplace sync & loop-freedom planner (system rewrites never run post-commit). */
export function collaboratorBirthplaceSyncPlan(i: {
  readonly origin: BirthplaceSyncOrigin;
  readonly actionKind: BirthplaceActionKind;
  readonly actionSucceeded: boolean;
  readonly hasBirthplace: boolean;
}): {
  readonly rewriteMode: BirthplaceSyncRewriteMode;
  readonly runPostCommit: boolean;
} {
  const raw = collaborator_birthplace_sync_plan(
    BIRTHPLACE_ORIGINS.indexOf(i.origin),
    BIRTHPLACE_ACTION_KINDS.indexOf(i.actionKind),
    i.actionSucceeded,
    i.hasBirthplace,
  ) as { rewrite_mode: number; run_post_commit: boolean };
  return {
    rewriteMode: BIRTHPLACE_REWRITE_MODES[raw.rewrite_mode] ?? "none",
    runPostCommit: raw.run_post_commit,
  };
}

const BIRTHPLACE_EDIT_ACTIONS: Record<number, "noop" | "reconfigure" | "handoff" | "stop"> = {
  0: "noop",
  2: "reconfigure",
  3: "handoff",
  4: "stop",
};

/** Z3-proved birthplace edit dispatcher guaranteeing mutual exclusion against double-launch. */
export function collaboratorBirthplaceEditDispatch(i: {
  readonly isHumanAuthor: boolean;
  readonly isLiveBornInstance: boolean;
  readonly summonRemoved: boolean;
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly isNewlyAddedSummon: boolean;
}): {
  readonly reconcileAction: "noop" | "reconfigure" | "handoff" | "stop";
  readonly allowNewLaunch: boolean;
} {
  const raw = collaborator_birthplace_edit_dispatch(
    i.isHumanAuthor,
    i.isLiveBornInstance,
    i.summonRemoved,
    i.identityChanged,
    i.configChanged,
    i.isNewlyAddedSummon,
  ) as { reconcile_action: number; allow_new_launch: boolean };
  return {
    reconcileAction: BIRTHPLACE_EDIT_ACTIONS[raw.reconcile_action] ?? "noop",
    allowNewLaunch: raw.allow_new_launch,
  };
}

// --- 26. Problem-surface presentation (codes never become the primary reading) ---

const PROBLEM_SURFACE_PRIMARY_KINDS = [
  "launch",
  "startup",
  "reborn",
  "routing",
  "generic",
  "prose",
] as const;

export type ProblemSurfacePrimaryKind = (typeof PROBLEM_SURFACE_PRIMARY_KINDS)[number];

export function problemReasonIsCodeShaped(i: {
  readonly len: number;
  readonly allTokenChars: boolean;
  readonly hasSeparator: boolean;
  readonly isUpperCode: boolean;
  readonly isLowerWord: boolean;
  readonly hasColonDetail: boolean;
  readonly isKnownCode: boolean;
}): boolean {
  return problem_reason_is_code_shaped(
    i.len,
    i.allTokenChars,
    i.hasSeparator,
    i.isUpperCode,
    i.isLowerWord,
    i.hasColonDetail,
    i.isKnownCode,
  );
}

export function problemSurfaceDecide(i: {
  readonly hasLaunchWords: boolean;
  readonly hasStartupWords: boolean;
  readonly hasRebornWords: boolean;
  readonly hasRoutingWords: boolean;
  readonly reasonIsCodeShaped: boolean;
  readonly hasProse: boolean;
}): {
  readonly primaryKind: ProblemSurfacePrimaryKind;
  readonly detailsHoldCode: boolean;
} {
  const raw = problem_surface_decide(
    i.hasLaunchWords,
    i.hasStartupWords,
    i.hasRebornWords,
    i.hasRoutingWords,
    i.reasonIsCodeShaped,
    i.hasProse,
  ) as { primary_kind: number; details_hold_code: boolean };
  return {
    primaryKind: PROBLEM_SURFACE_PRIMARY_KINDS[raw.primary_kind] ?? "generic",
    detailsHoldCode: raw.details_hold_code,
  };
}
