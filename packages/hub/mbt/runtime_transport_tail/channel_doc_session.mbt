///|
/// Effect-as-Data pure reconciliation, flush planning & notice builders for `channel-document-session.ts`.

///|
fn same_string_list(a : FixedArray[String], b : FixedArray[String]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i = 0; i < a.length(); i = i + 1 {
    if a[i] != b[i] {
      return false
    }
  }
  true
}

///|
fn is_monotone_reconcile(
  prev_ids : FixedArray[String],
  inc_ids : FixedArray[String],
) -> Bool {
  let seen_inc : Map[String, Bool] = Map([])
  for i = 0; i < inc_ids.length(); i = i + 1 {
    let bid = inc_ids[i]
    if bid.length() == 0 || seen_inc.contains(bid) {
      return false
    }
    seen_inc.set(bid, true)
  }
  let prev_idx : Map[String, Int] = Map([])
  for i = 0; i < prev_ids.length(); i = i + 1 {
    prev_idx.set(prev_ids[i], i)
  }
  let mut last_idx = -1
  for i = 0; i < inc_ids.length(); i = i + 1 {
    match prev_idx.get(inc_ids[i]) {
      Some(idx) => {
        if idx <= last_idx {
          return false
        }
        last_idx = idx
      }
      None => ()
    }
  }
  true
}

///|
pub fn plan_session_connect_action(
  has_head : Bool,
  head_ids : FixedArray[String],
  head_rev : Int,
  has_prefetched : Bool,
  prefetched_ids : FixedArray[String],
  prefetched_rev : Int,
) -> String {
  if !has_head {
    return "hydrate"
  }
  if !has_prefetched {
    return "admit_existing"
  }
  if !same_string_list(head_ids, prefetched_ids) {
    if prefetched_rev >= head_rev {
      if is_monotone_reconcile(head_ids, prefetched_ids) {
        return "external_sync"
      }
      return "close_4009"
    }
    return "admit_existing"
  }
  "external_sync"
}

///|
pub fn allows_section_yjs_update(
  block_id : String,
  tail_block_id : String,
  can_append : Bool,
  can_edit : Bool,
  is_block_editable : Bool,
) -> Bool {
  if block_id == tail_block_id {
    can_append
  } else {
    can_edit && block_id.length() > 0 && is_block_editable
  }
}

///|
pub(all) struct FlushPlanGateInputs {
  stale : Bool
  hasTail : Bool
  sameTail : Bool
  coveredEdit : Bool
  blockReadOnly : Bool
}

///|
pub fn compute_flush_gate_inputs(
  mode : String,
  has_block_id : Bool,
  client_can_edit : Bool,
  target_block_editable : Bool,
  raw_tail : String,
  tail_body : String,
  tail_same_as_current : Bool,
  has_expected_rev : Bool,
  expected_rev : Int,
  current_rev : Int,
  tail_since_rev : Int,
  has_op_id : Bool,
  draft_matches_covered : Bool,
  edit_base_matches_expected : Bool,
  covered_block_matches : Bool,
  has_launch : Bool,
  has_wait : Bool,
  has_invocation_selections : Bool,
) -> FlushPlanGateInputs {
  let block_read_only = has_block_id && (!client_can_edit || !target_block_editable)
  let raw_tail_nonempty = trim_str(raw_tail).length() > 0
  let consumed = mode != "edit" && raw_tail_nonempty && !tail_same_as_current
  let stale = consumed || (has_expected_rev && expected_rev != current_rev)
  let has_tail = trim_str(tail_body).length() > 0
  let same_tail = has_op_id &&
    tail_same_as_current &&
    has_expected_rev &&
    expected_rev >= tail_since_rev &&
    expected_rev < current_rev
  let covered_edit = draft_matches_covered &&
    edit_base_matches_expected &&
    covered_block_matches &&
    !has_launch &&
    !has_wait &&
    !has_invocation_selections
  { stale, hasTail: has_tail, sameTail: same_tail, coveredEdit: covered_edit, blockReadOnly: block_read_only }
}

///|
pub(all) struct FlushVerdictPlan {
  action : String
  errorCode : String
  errorMessage : String
  wantTailAppend : Bool
  writeEdits : Bool
}

///|
pub fn plan_flush_verdict(
  plan_str : String,
  stale : Bool,
  client_can_append : Bool,
  client_can_edit : Bool,
  all_edits_editable : Bool,
) -> FlushVerdictPlan {
  if plan_str == "reject" {
    return {
      action: "reject",
      errorCode: if stale { "revision_conflict" } else { "invalid_flush" },
      errorMessage: if stale {
        "Document revision changed. Refresh before saving."
      } else {
        "No paragraph to append."
      },
      wantTailAppend: false,
      writeEdits: false,
    }
  }
  let want_tail = plan_str == "append" || plan_str == "both"
  let write_edits = plan_str == "edit" || plan_str == "both"
  if (want_tail && !client_can_append) ||
    (write_edits && (!client_can_edit || !all_edits_editable)) {
    return {
      action: "reject",
      errorCode: "document_readonly",
      errorMessage: "This document section is read-only.",
      wantTailAppend: false,
      writeEdits: false,
    }
  }
  if plan_str == "covered" {
    return {
      action: "covered",
      errorCode: "",
      errorMessage: "",
      wantTailAppend: false,
      writeEdits: false,
    }
  }
  {
    action: "commit",
    errorCode: "",
    errorMessage: "",
    wantTailAppend: want_tail,
    writeEdits: write_edits,
  }
}

///|
pub fn can_reanchor_stale_append(
  mode : String,
  has_op_id : Bool,
  stale_window : Bool,
  expected_rev : Int,
  fresh_rev : Int,
  head_ids : FixedArray[String],
  fresh_ids : FixedArray[String],
) -> Bool {
  mode == "append" &&
  has_op_id &&
  stale_window &&
  fresh_rev > expected_rev &&
  same_string_list(head_ids, fresh_ids)
}

///|
pub fn plan_external_sync_sections_json(
  head_rev : Int,
  incoming_rev : Int,
  current_hash : String,
  incoming_hash : String,
  prev_json : String,
  incoming_json : String,
) -> String {
  if incoming_rev < head_rev ||
    (incoming_rev == head_rev && incoming_hash == current_hash) {
    return "{\"action\":\"noop\"}"
  }
  let prev_arr = parse_json_arr(prev_json).unwrap_or([])
  let prev_by_id : Map[String, Map[String, Json]] = Map([])
  let prev_id_list : Array[String] = []
  for item in prev_arr {
    match item {
      Object(m) => {
        let bid = obj_str_or(m, "blockId", "")
        prev_by_id.set(bid, m)
        prev_id_list.push(bid)
      }
      _ => ()
    }
  }
  let inc_arr = parse_json_arr(incoming_json).unwrap_or([])
  let inc_by_id : Map[String, Bool] = Map([])
  let inc_id_list : Array[String] = []
  for item in inc_arr {
    match item {
      Object(m) => {
        let bid = obj_str_or(m, "blockId", "")
        inc_by_id.set(bid, true)
        inc_id_list.push(bid)
      }
      _ => ()
    }
  }
  let prev_ids = FixedArray::from_array(prev_id_list)
  let inc_ids = FixedArray::from_array(inc_id_list)
  if incoming_hash != current_hash &&
    (
      (prev_ids.length() == 0 && inc_ids.length() == 0) ||
      !is_monotone_reconcile(prev_ids, inc_ids)
    ) {
    return "{\"action\":\"reset_lineage\"}"
  }
  let removed_ids : Array[Json] = []
  for bid in prev_id_list {
    if !inc_by_id.contains(bid) {
      removed_ids.push(j_str(bid))
    }
  }
  let added_ids : Array[Json] = []
  let steps : Array[Json] = []
  for item in inc_arr {
    match item {
      Object(inc) => {
        let bid = obj_str_or(inc, "blockId", "")
        let prior = prev_by_id.get(bid)
        match prior {
          None => {
            added_ids.push(j_str(bid))
            continue
          }
          Some(p) => {
            let inc_raw = obj_str_or(inc, "body", "")
            let inc_proj = obj_str_or(inc, "projected", "")
            let live_body = obj_str_or(inc, "liveBody", "")
            let has_doc_el = obj_bool_or(inc, "hasDocEl", false)
            let prior_raw = obj_str_or(p, "body", "")
            if prior_raw == inc_raw {
              continue
            }
            let base_proj = obj_str_or(p, "projected", "")
            if base_proj == inc_proj || !has_doc_el || live_body == inc_proj {
              continue
            }
            let step : Map[String, Json] = Map([])
            step.set("blockId", j_str(bid))
            step.set(
              "mode",
              j_str(if live_body == base_proj { "direct" } else { "merge" }),
            )
            step.set("baseBody", j_str(base_proj))
            step.set("liveBody", j_str(live_body))
            step.set("incomingBody", j_str(inc_proj))
            steps.push(j_obj(step))
          }
        }
      }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("action", j_str("apply"))
  out.set("removedBlockIds", j_arr(removed_ids))
  out.set("addedBlockIds", j_arr(added_ids))
  out.set("steps", j_arr(steps))
  j_obj(out).stringify()
}

///|
pub fn build_failure_notice_json(
  has_op_id : Bool,
  op_id : String,
  outcome : String,
  code : String,
  message : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if has_op_id {
    out.set("type", j_str("flush_error"))
    out.set("opId", j_str(op_id))
    out.set("outcome", j_str(outcome))
  } else {
    out.set("type", j_str("error"))
  }
  out.set("code", j_str(code))
  out.set("message", j_str(message))
  j_obj(out).stringify()
}

///|
pub fn build_session_notice_json(
  channel_id : String,
  window_scope_hash : String,
  can_edit : Bool,
  can_append : Bool,
  content_revision : Int,
  has_older : Bool,
  window_token_json : String,
  blocks_json : String,
  crdt_epoch : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("session"))
  out.set("channelId", j_str(channel_id))
  out.set("windowScopeHash", j_str(window_scope_hash))
  out.set("canEdit", j_bool(can_edit))
  out.set("canAppend", j_bool(can_append))
  out.set("contentRevision", j_int(content_revision))
  out.set("hasOlder", j_bool(has_older))
  out.set("windowToken", parse_json_opt(window_token_json).unwrap_or(j_obj(Map([]))))
  out.set("blocks", parse_json_opt(blocks_json).unwrap_or(j_arr([])))
  out.set("crdtEpoch", j_str(crdt_epoch))
  j_obj(out).stringify()
}

///|
pub fn build_covered_committed_notice_json(
  channel_id : String,
  op_id : String,
  content_revision : Int,
  window_token_json : String,
  blocks_json : String,
  edited_at : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("committed"))
  out.set("channelId", j_str(channel_id))
  out.set("opId", j_str(op_id))
  out.set("contentRevision", j_int(content_revision))
  out.set("windowToken", parse_json_opt(window_token_json).unwrap_or(j_obj(Map([]))))
  out.set("blocks", parse_json_opt(blocks_json).unwrap_or(j_arr([])))
  out.set("updatedBlocks", j_arr([]))
  out.set("removedBlockIds", j_arr([]))
  out.set("evictBlockIds", j_arr([]))
  out.set("editedAt", j_str(edited_at))
  j_obj(out).stringify()
}

///|
pub fn build_external_sync_notice_json(
  channel_id : String,
  content_revision : Int,
  window_token_json : String,
  blocks_json : String,
  author_label : String,
  had_conflict : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("type", j_str("external_sync"))
  out.set("channelId", j_str(channel_id))
  out.set("contentRevision", j_int(content_revision))
  out.set("windowToken", parse_json_opt(window_token_json).unwrap_or(j_obj(Map([]))))
  out.set("blocks", parse_json_opt(blocks_json).unwrap_or(j_arr([])))
  out.set("authorLabel", j_str(author_label))
  out.set("hadConflict", j_bool(had_conflict))
  j_obj(out).stringify()
}

///|
pub fn resolve_flush_launch_option(
  want_tail_append : Bool,
  tail_plan_is_commit : Bool,
  tail_plan_allow_auto_summon : Bool,
  has_option_launch : Bool,
  option_launch : Bool,
) -> Int {
  // Returns: -1 = omit, 0 = false, 1 = true
  if want_tail_append && tail_plan_is_commit && !tail_plan_allow_auto_summon {
    0
  } else if has_option_launch {
    if option_launch { 1 } else { 0 }
  } else {
    -1
  }
}

///|
pub fn build_committed_notices_json(
  channel_id : String,
  op_id : String,
  committed_json : String,
) -> String {
  let c = parse_json_obj(committed_json).unwrap_or(Map([]))
  let base : Map[String, Json] = Map([])
  base.set("type", j_str("committed"))
  base.set("channelId", j_str(channel_id))
  let keys : FixedArray[String] = [
    "contentRevision", "windowToken", "blocks", "updatedBlocks",
    "removedBlockIds", "evictBlockIds", "editedAt", "editedBy",
    "wokenInstanceIds", "appendedBlockId",
  ]
  for k in keys {
    match obj_get(c, k) {
      Some(v) => base.set(k, v)
      None => ()
    }
  }
  let sender = clone_map(base)
  sender.set("opId", j_str(op_id))
  let out : Map[String, Json] = Map([])
  out.set("sender", j_str(j_obj(sender).stringify()))
  out.set("broadcast", j_str(j_obj(base).stringify()))
  j_obj(out).stringify()
}
