///| Pure realtime frame routing, history gating & event-dispatch planner for `apps/web/src/components/dashboard/human-relay.ts`.

///|
pub fn hr_classify_packet_frame(
  claimed_type : String,
  catalog_valid : Bool,
  workspace_valid : Bool,
) -> String {
  if (claimed_type == "space_channel_catalog_changed" && !catalog_valid) ||
     (claimed_type == "workspace_resource_changed" && !workspace_valid) {
    return "skip"
  }
  if claimed_type == "instance_live" ||
     claimed_type == "channel_block_state" ||
     claimed_type == "working_presence" ||
     claimed_type == "channel_live_block_draft" {
    claimed_type
  } else {
    "relay_batch"
  }
}

///|
pub fn hr_plan_channel_updated_effects(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let has_prev = ce_bool(m, "hasPrevious", false)
  let same_prev = ce_bool(m, "sameAsPrevious", false)
  let has_cat_prev = ce_bool(m, "hasCatalogPrevious", false)
  let same_cat_prev = ce_bool(m, "sameAsCatalogPrevious", false)
  let presence_only = has_prev && same_prev && (!has_cat_prev || same_cat_prev)

  let mode_or_space_changed = has_prev && (
    ce_str(m, "prevMode", "") != ce_str(m, "nextMode", "") ||
    ce_str(m, "prevSpaceId", "") != ce_str(m, "nextSpaceId", "")
  )
  let head_or_rev_advanced = has_prev && (
    ce_num(m, "nextHead", 0.0) > ce_num(m, "prevHead", 0.0) ||
    ce_num(m, "nextRev", 0.0) > ce_num(m, "prevRev", 0.0)
  )
  let is_selected = ce_str(m, "channelId", "") == ce_str(m, "selectedChannelId", "")
  let sidecar_action = if head_or_rev_advanced {
    if is_selected { "invalidate_sidecars" } else { "purge_page_edits" }
  } else {
    "none"
  }
  let structure_changed = has_prev && (
    ce_str(m, "prevSpaceId", "") != ce_str(m, "nextSpaceId", "") ||
    ce_str(m, "prevName", "") != ce_str(m, "nextName", "") ||
    ce_str(m, "prevMode", "") != ce_str(m, "nextMode", "") ||
    ce_str(m, "prevMetaKind", "") != ce_str(m, "nextMetaKind", "")
  )

  let out : Map[String, Json] = Map([])
  out.set("presenceOnly", Json::boolean(presence_only))
  out.set("invalidateAgentTrace", Json::boolean(!presence_only))
  out.set("clearHistory", Json::boolean(mode_or_space_changed))
  out.set("sidecarAction", Json::string(sidecar_action))
  out.set("flushCatalog", Json::boolean(has_prev && !presence_only))
  out.set("announceStructure", Json::boolean(structure_changed))
  Json::object(out).stringify()
}

///|
pub fn hr_events_affect_shell(view : String, event_types : FixedArray[String]) -> Bool {
  if view == "activity" {
    return true
  }
  for i = 0; i < event_types.length(); i = i + 1 {
    let t = event_types[i]
    if t == "channel_mention" || t == "agent_spawn_started" || t == "agent_spawn_finished" {
      return true
    }
  }
  false
}

///|
pub fn hr_plan_channel_history_gate(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let channel_id = ce_str(m, "channelId", "")
  let selected_id = ce_str(m, "selectedChannelId", "")
  let is_req_focus = ce_bool(m, "isRequestedFocusPage", false)
  let out : Map[String, Json] = Map([])
  if selected_id != channel_id && !is_req_focus {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  let has_floor = ce_bool(m, "hasFloor", false)
  let floor_rev = ce_num(m, "floorRev", 0.0)
  let has_sock_rev = ce_bool(m, "hasSocketRev", false)
  let sock_rev = ce_num(m, "socketRev", 0.0)
  if has_floor && has_sock_rev && sock_rev < floor_rev {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  let unchanged = ce_bool(m, "unchanged", false)
  let has_book = ce_bool(m, "hasBookEntry", false)
  let has_held_rev = ce_bool(m, "hasHeldRev", false)
  let held_rev = ce_num(m, "heldRev", 0.0)
  let has_cond_base = unchanged && has_book
  if unchanged && (!has_cond_base || !has_sock_rev || !has_held_rev || sock_rev != held_rev) {
    out.set("action", Json::string("invalidate_stale"))
    return Json::object(out).stringify()
  }
  let raw_count = ce_int(m, "rawCount", 0)
  let online_count = ce_int(m, "onlineCount", 0)
  let dropped_rows = online_count != raw_count
  out.set("action", Json::string(if has_cond_base && !dropped_rows { "conditional" } else { "full" }))
  out.set("checkRecovery", Json::boolean(!has_cond_base || dropped_rows))
  out.set("droppedRows", Json::boolean(dropped_rows))
  Json::object(out).stringify()
}

///|
pub fn hr_plan_history_commit_watermark(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let has_floor = ce_bool(m, "hasCurrentFloor", false)
  let cur_floor = ce_num(m, "currentFloor", 0.0)
  let has_sock_rev = ce_bool(m, "hasSocketRev", false)
  let sock_rev = ce_num(m, "socketRev", 0.0)
  let out : Map[String, Json] = Map([])
  if has_floor && (!has_sock_rev || sock_rev < cur_floor) {
    out.set("abort", Json::boolean(true))
    return Json::object(out).stringify()
  }
  let proves_head = ce_bool(m, "provesSequenceHead", false)
  let has_head_seq = ce_bool(m, "hasHistoryHeadSequence", false)
  let head_seq = ce_num(m, "historyHeadSequence", 0.0)
  let max_seq = ce_num(m, "onlineMaxSequence", 0.0)
  let had_book = ce_bool(m, "hadBookEntry", false)
  let has_gap = has_head_seq && head_seq > max_seq
  let note_mode = if proves_head {
    "head_sequence"
  } else if !has_gap && !had_book && max_seq > 0.0 {
    "online_max"
  } else {
    "none"
  }
  out.set("abort", Json::boolean(false))
  out.set("hasConfirmedGap", Json::boolean(has_gap))
  out.set("noteWatermark", Json::string(note_mode))
  Json::object(out).stringify()
}

///|
pub fn hr_plan_space_membership_effects(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let msg_type = ce_str(m, "type", "")
  let retains = ce_bool(m, "retainsAccess", false)
  let has_global_trace = ce_bool(m, "hasGlobalTraceTarget", false)
  let out : Map[String, Json] = Map([])
  out.set("resetLaunchTargets", Json::boolean(msg_type != "space_updated"))
  out.set("traceAction", Json::string(if retains { "reload" } else { "close" }))
  out.set("globalTraceAction", Json::string(
    if !has_global_trace { "none" } else if retains { "bump" } else { "clear" }
  ))
  out.set("spaceAction", Json::string(if retains { "replace" } else { "remove_revoke" }))
  Json::object(out).stringify()
}

///|
pub fn hr_plan_registration_quota_refetch(patched_any : Bool, view : String) -> String {
  if patched_any {
    return "none"
  }
  if view == "status" || view == "agents" || view == "machines" || view == "local" {
    "active"
  } else {
    "none_refetch"
  }
}

///|
pub fn hr_plan_message_updated(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let is_agent = ce_bool(m, "isAgent", false)
  let has_deleted = ce_bool(m, "hasDeletedAt", false)
  let has_recalled = ce_bool(m, "hasRecalledAt", false)
  let same_channel = ce_bool(m, "sameChannel", false)
  let out : Map[String, Json] = Map([])
  out.set("refreshSidecars", Json::boolean(is_agent && !has_deleted && !has_recalled))
  if !same_channel {
    out.set("mode", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  if has_deleted || has_recalled {
    out.set("mode", Json::string(if has_recalled && !has_deleted { "recall" } else { "delete" }))
  } else {
    out.set("mode", Json::string("edit"))
  }
  Json::object(out).stringify()
}

///|
pub fn hr_plan_focus_channel_source(
  selected_id : String,
  requested_live_id : String,
  route_view : String,
  route_channel_key : String,
  route_legacy_id : String,
  route_conversation_key : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if selected_id.length() > 0 {
    out.set("kind", Json::string("direct"))
    out.set("value", Json::string(selected_id))
    return Json::object(out).stringify()
  }
  if requested_live_id.length() > 0 {
    out.set("kind", Json::string("direct"))
    out.set("value", Json::string(requested_live_id))
    return Json::object(out).stringify()
  }
  let raw = if route_view == "messages" {
    if route_channel_key.length() > 0 { route_channel_key } else { route_legacy_id }
  } else {
    route_conversation_key
  }
  if raw.length() > 0 {
    out.set("kind", Json::string("route_raw"))
    out.set("value", Json::string(raw))
  } else {
    out.set("kind", Json::string("none"))
    out.set("value", Json::string(""))
  }
  Json::object(out).stringify()
}

///|
pub fn hr_extract_norn_request_ref(message_id : String, annotation_id : String) -> String {
  if !ce_ends_with(annotation_id, ":norn-request") {
    return ""
  }
  if !ce_starts_with(message_id, "norn:r") {
    return ""
  }
  let colon2 = ce_index_of(message_id, ":", 5)
  if colon2 <= 6 || colon2 + 1 >= message_id.length() {
    return ""
  }
  let ref_part = message_id.unsafe_substring(start=5, end=colon2)
  for i = 1; i < ref_part.length(); i = i + 1 {
    let cu = ref_part.code_unit_at(i).to_int()
    let ok = (cu >= 97 && cu <= 122) || (cu >= 48 && cu <= 57)
    if !ok {
      return ""
    }
  }
  let tail = message_id.unsafe_substring(start=colon2 + 1, end=message_id.length())
  for i = 0; i < tail.length(); i = i + 1 {
    let cu = tail.code_unit_at(i).to_int()
    if cu < 48 || cu > 57 {
      return ""
    }
  }
  ref_part
}
