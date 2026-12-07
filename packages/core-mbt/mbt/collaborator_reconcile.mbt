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
//   1 = spawn
//   2 = reconfigure (model / effort / goal)
//   3 = handoff (agent / machine / repo / pwd)
//   4 = stop
//   5 = interrupt (transient turn signal — never mutates document)
//   6 = reborn (restore struck-through birthplace expression)
//
// Birthplace rewrite modes:
//   0 = none
//   1 = update
//   2 = remove
//   3 = restore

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
  // Theorem BP-4 (Purity of Transient & Spawn Actions): interrupt (5) and spawn (1) never rewrite an existing birthplace.
  proof_ensure: out => action_kind != 5 || out.rewrite_mode == 0,
  proof_ensure: out => action_kind != 1 || out.rewrite_mode == 0,
  // Theorem BP-5 (Exact Birthplace Projection Completeness):
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 2) || out.rewrite_mode == 1,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 3) || out.rewrite_mode == 1,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 4) || out.rewrite_mode == 2,
  proof_ensure: out => !(origin == 0 && action_succeeded && has_birthplace && action_kind == 6) || out.rewrite_mode == 3,
} {
  let rewrite_mode = if origin != 0 || !action_succeeded || !has_birthplace {
    0
  } else if action_kind == 2 || action_kind == 3 {
    1
  } else if action_kind == 4 {
    2
  } else if action_kind == 6 {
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

// --- Zero-Relic Birthplace Stop Outcome Algebra ---
//
// Outcome codes when stopping an Agent Instance anchored at a birthplace block:
//   0 = keep_unchanged (mixed prose / attachments / live sibling summons — never mutate prose or write `~~` relics)
//   1 = edit_in_place  (inline ```collaborators fence with remaining lines or surrounding prose)
//   2 = delete_block   (pure summon block or standalone empty ```collaborators block with no prose, attachments, or live siblings)

///|
#export_name("collaborator_birthplace_stop_outcome")
pub fn collaborator_birthplace_stop_outcome(
  is_collaborator_fence : Bool,
  has_remaining_declarations : Bool,
  has_other_content : Bool,
  has_live_siblings : Bool,
) -> Int where {
  proof_ensure: result => result >= 0 && result <= 2,
  // Theorem ZR-1 (Prose, Attachment & Sibling Preservation): non-fence blocks with prose/attachments or live siblings are never mutated.
  proof_ensure: result => is_collaborator_fence || !has_other_content || result == 0,
  proof_ensure: result => is_collaborator_fence || !has_live_siblings || result == 0,
  // Theorem ZR-2 (Zero Empty-Block Relic): stopping the last live summon or declaration in a contentless block deletes the block cleanly.
  proof_ensure: result => has_other_content || has_live_siblings || is_collaborator_fence || result == 2,
  proof_ensure: result => has_other_content || has_live_siblings || has_remaining_declarations || result == 2,
  // Theorem ZR-3 (Collaborator Fence Precision): a fence with remaining lines or surrounding prose is edited in place, never deleted whole.
  proof_ensure: result => !is_collaborator_fence || !has_remaining_declarations || result == 1,
  proof_ensure: result => !is_collaborator_fence || !has_other_content || result == 1,
  // Theorem ZR-4 (No Orphan Delete While Siblings Live): a block with live sibling instances is never deleted.
  proof_ensure: result => !has_live_siblings || result != 2,
} {
  if is_collaborator_fence {
    if has_remaining_declarations || has_other_content {
      1
    } else if has_live_siblings {
      0
    } else {
      2
    }
  } else if has_other_content || has_live_siblings {
    0
  } else {
    2
  }
}
