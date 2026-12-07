// Formal Collaborator Declaration reconciliation (`Runtime = f(Doc)`) and
// Connector trace replay-guard algebra. Proved by Z3 via `moon prove`.
//
// Slot transition codes:
//   0 = noop
//   1 = spawn
//   2 = reconfigure
//   3 = handoff
//   4 = stop
//   5 = error_unknown_slot

///|
#export_name("collaborator_slot_transition")
pub fn collaborator_slot_transition(
  in_prev_scope : Bool,
  in_next_scope : Bool,
  has_ordinal : Bool,
  identity_changed : Bool,
  config_changed : Bool,
) -> Int where {
  proof_ensure: result => result >= 0 && result <= 5,
  proof_ensure: result => !(in_prev_scope && !in_next_scope) || result == 4,
  proof_ensure: result => !(!in_prev_scope && in_next_scope && has_ordinal) || result == 5,
  proof_ensure: result => !(!in_prev_scope && in_next_scope && !has_ordinal) || result == 1,
  proof_ensure: result => !(in_prev_scope && in_next_scope && identity_changed) || result == 3,
  proof_ensure: result => !(in_prev_scope && in_next_scope && !identity_changed && !config_changed) || result == 0,
} {
  if !in_prev_scope && !in_next_scope {
    0
  } else if in_prev_scope && !in_next_scope {
    4
  } else if !in_prev_scope && in_next_scope {
    if has_ordinal {
      5
    } else {
      1
    }
  } else if identity_changed {
    3
  } else if config_changed {
    2
  } else {
    0
  }
}

///|
#export_name("collaborator_inline_should_reconcile")
pub fn collaborator_inline_should_reconcile(
  is_human_author : Bool,
  has_prev_blocks : Bool,
  has_next_blocks : Bool,
  blocks_equal : Bool,
) -> Bool where {
  proof_ensure: result => is_human_author || !result,
  proof_ensure: result => (has_prev_blocks || has_next_blocks) || !result,
  proof_ensure: result => !blocks_equal || !result,
} {
  is_human_author && (has_prev_blocks || has_next_blocks) && !blocks_equal
}

///|
#export_name("connector_edit_should_replay")
pub fn connector_edit_should_replay(
  had_prev_connector : Bool,
  has_next_connector : Bool,
) -> Bool where {
  proof_ensure: result => !had_prev_connector || !result,
  proof_ensure: result => has_next_connector || !result,
} {
  !had_prev_connector && has_next_connector
}

// --- Bidirectional Birthplace Sync & Loop-Freedom Algebra ---
//
// Mutation origin codes:
//   0 = reconcile_api (UI / declarative API)
//   1 = doc_edit (Human edited birthplace or inline collaborators block directly)
//   2 = agent_message (Non-human origin)
//
// Action kinds:
//   0 = noop
//   1 = spawn (pre-connect — `:N` has not materialized yet)
//   2 = reconfigure (model / effort / goal)
//   3 = handoff (agent / machine / repo / pwd)
//   4 = stop (remove collaborator declaration in place)
//   5 = interrupt (transient turn signal — never mutates document)
//   6 = reborn (evaluator restart of existing live/failed-wake slot — never mutates document)
//   7 = bind_ordinal (instance connected/live — materialize `:N` onto unbound declaration)
//
// Birthplace rewrite modes:
//   0 = none
//   1 = update
//   2 = remove
//   3 = bind

///|
pub(all) struct BirthplaceSyncPlan {
  rewrite_mode : Int
  notify_agents : Bool
  run_post_commit : Bool
}

///|
#export_name("collaborator_birthplace_sync_plan")
pub fn collaborator_birthplace_sync_plan(
  origin : Int,
  action_kind : Int,
  action_succeeded : Bool,
  has_birthplace : Bool,
) -> BirthplaceSyncPlan where {
  proof_ensure: out => out.rewrite_mode >= 0 && out.rewrite_mode <= 3,
  // Theorem BP-1 (Non-Recursion): birthplace rewrite NEVER wakes agents and NEVER re-runs edit post-commit.
  proof_ensure: out => !out.notify_agents && !out.run_post_commit,
  // Theorem BP-2 (Loop-Freedom): edits originating from doc_edit or non-reconcile origins NEVER rewrite birthplace back.
  proof_ensure: out => origin == 0 || out.rewrite_mode == 0,
  // Theorem BP-3 (Fail-Closed): failed actions or instances without a birthplace never mutate the document.
  proof_ensure: out => action_succeeded || out.rewrite_mode == 0,
  proof_ensure: out => has_birthplace || out.rewrite_mode == 0,
  // Theorem BP-4 (Purity of Operational & Pre-Connect Actions): spawn (1), interrupt (5), and reborn (6) never mutate document spec.
  proof_ensure: out => action_kind != 1 || out.rewrite_mode == 0,
  proof_ensure: out => action_kind != 5 || out.rewrite_mode == 0,
  proof_ensure: out => action_kind != 6 || out.rewrite_mode == 0,
  // Theorem BP-5 (Exact Birthplace Projection Completeness):
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 2) || out.rewrite_mode == 1,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 3) || out.rewrite_mode == 1,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 4) || out.rewrite_mode == 2,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 7) || out.rewrite_mode == 3,
} {
  let rewrite_mode = if origin != 0 || !action_succeeded || !has_birthplace {
    0
  } else if action_kind == 2 || action_kind == 3 {
    1
  } else if action_kind == 4 {
    2
  } else if action_kind == 7 {
    3
  } else {
    0
  }
  { rewrite_mode, notify_agents: false, run_post_commit: false }
}

// --- Birthplace Document Edit Dispatch (Zero Double-Launch Invariant) ---
//
// Reconcile action codes:
//   0 = noop
//   2 = reconfigure
//   3 = handoff
//   4 = stop

///|
pub(all) struct BirthplaceEditDispatch {
  reconcile_action : Int
  allow_new_launch : Bool
}

///|
#export_name("collaborator_birthplace_edit_dispatch")
pub fn collaborator_birthplace_edit_dispatch(
  is_human_author : Bool,
  is_live_born_instance : Bool,
  summon_removed : Bool,
  identity_changed : Bool,
  config_changed : Bool,
  is_newly_added_summon : Bool,
) -> BirthplaceEditDispatch where {
  proof_ensure: out => out.reconcile_action == 0 || out.reconcile_action == 2 || out.reconcile_action == 3 || out.reconcile_action == 4,
  // Theorem ED-1 (Human Authority): non-human edits never reconcile or launch summons.
  proof_ensure: out => is_human_author || (out.reconcile_action == 0 && !out.allow_new_launch),
  // Theorem ED-2 (Mutual Exclusion / Zero Double-Launch): a summon that reconciles a live born instance NEVER launches a duplicate Run.
  proof_ensure: out => !(out.reconcile_action != 0 && out.allow_new_launch),
  // Theorem ED-3 (Modified Live Birthplace Protection): editing an existing live born summon NEVER spawns a second instance.
  proof_ensure: out => !(is_live_born_instance && !is_newly_added_summon && out.allow_new_launch),
  // Theorem ED-4 (Prose-Edit Purity): editing surrounding prose on a live born summon is a zero-side-effect no-op.
  proof_ensure: out => !(is_human_author && is_live_born_instance && !is_newly_added_summon && !summon_removed && !identity_changed && !config_changed) || (out.reconcile_action == 0 && !out.allow_new_launch),
  // Theorem ED-5 (Completeness for Live Birthplace Mutations):
  proof_ensure: out => !(is_human_author && is_live_born_instance && !is_newly_added_summon && summon_removed) || out.reconcile_action == 4,
  proof_ensure: out => !(is_human_author && is_live_born_instance && !is_newly_added_summon && !summon_removed && identity_changed) || out.reconcile_action == 3,
  proof_ensure: out => !(is_human_author && is_live_born_instance && !is_newly_added_summon && !summon_removed && !identity_changed && config_changed) || out.reconcile_action == 2,
  // Theorem ED-6 (Brand-New Summon Preserved): adding a brand-new summon on the same block still launches cleanly.
  proof_ensure: out => !(is_human_author && is_newly_added_summon) || (out.reconcile_action == 0 && out.allow_new_launch),
} {
  if !is_human_author {
    { reconcile_action: 0, allow_new_launch: false }
  } else if is_newly_added_summon {
    { reconcile_action: 0, allow_new_launch: true }
  } else if !is_live_born_instance {
    { reconcile_action: 0, allow_new_launch: false }
  } else if summon_removed {
    { reconcile_action: 4, allow_new_launch: false }
  } else if identity_changed {
    { reconcile_action: 3, allow_new_launch: false }
  } else if config_changed {
    { reconcile_action: 2, allow_new_launch: false }
  } else {
    { reconcile_action: 0, allow_new_launch: false }
  }
}

// --- Surgical Birthplace Stop Outcome Algebra (Never Auto-Delete Block) ---
//
// Outcome codes when removing a collaborator declaration from its birthplace block:
//   0 = keep_unchanged          (target declaration not found in block — fail closed)
//   1 = edit_remove_declaration (surgically remove only the target declaration span or fence line in place)
//   2 = edit_strip_empty_fence  (remove the last declaration line AND its now-empty ```collaborators fence wrapper in place)
//
// Invariant: removing a collaborator NEVER auto-deletes the host document block.

///|
#export_name("collaborator_birthplace_stop_outcome")
pub fn collaborator_birthplace_stop_outcome(
  target_found : Bool,
  is_collaborator_fence : Bool,
  has_remaining_declarations : Bool,
) -> Int where {
  proof_ensure: result => result >= 0 && result <= 2,
  // Theorem SR-1 (Fail-Closed): missing target never mutates the block.
  proof_ensure: result => target_found || result == 0,
  // Theorem SR-2 (Surgical Inline Span Removal): found inline declaration always removes only its span in place.
  proof_ensure: result => !target_found || is_collaborator_fence || result == 1,
  // Theorem SR-3 (Fence Line Removal vs Empty Fence Strip):
  proof_ensure: result => !target_found || !is_collaborator_fence || !has_remaining_declarations || result == 1,
  proof_ensure: result => !target_found || !is_collaborator_fence || has_remaining_declarations || result == 2,
} {
  if !target_found {
    0
  } else if is_collaborator_fence && !has_remaining_declarations {
    2
  } else {
    1
  }
}

// --- Birthplace Target Anchor Precedence (`:N` Exact Ordinal Over Positional Index) ---
//
// Match codes inside a birthplace block:
//   0 = none
//   1 = bound_ordinal         (exact `@agent:N` match — immune to prose/sibling position drift)
//   2 = unbound_selection     (pre-bind / legacy fallback at recorded `selection_index`)
//   3 = unbound_unique_agent  (pre-bind / legacy fallback by unique unbound agent match)

///|
#export_name("collaborator_birthplace_target_match")
pub fn collaborator_birthplace_target_match(
  has_exact_ordinal : Bool,
  has_unbound_selection : Bool,
  has_unique_unbound_agent : Bool,
) -> Int where {
  proof_ensure: result => result >= 0 && result <= 3,
  // Theorem BM-1 (Exact Ordinal Precedence): `:N` always wins over positional selectionIndex or agent-name fallback.
  proof_ensure: result => !has_exact_ordinal || result == 1,
  // Theorem BM-2 (Selection Index Fallback): without `:N`, matching unbound selectionIndex wins over name fallback.
  proof_ensure: result => has_exact_ordinal || !has_unbound_selection || result == 2,
  // Theorem BM-3 (Unique Agent Fallback): without `:N` or selectionIndex, unique unbound agent matches.
  proof_ensure: result => has_exact_ordinal || has_unbound_selection || !has_unique_unbound_agent || result == 3,
  // Theorem BM-4 (Fail-Closed): without any unambiguous match, return none (0).
  proof_ensure: result => has_exact_ordinal || has_unbound_selection || has_unique_unbound_agent || result == 0,
} {
  if has_exact_ordinal {
    1
  } else if has_unbound_selection {
    2
  } else if has_unique_unbound_agent {
    3
  } else {
    0
  }
}
