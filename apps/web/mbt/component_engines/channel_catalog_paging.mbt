///| Pure state & planning engine for `apps/web/src/components/dashboard/use-channel-catalog-paging.ts`.

///|
pub fn ccp_is_revoked_status(status : Int) -> Bool {
  status == 401 || status == 403 || status == 404
}

///|
pub fn ccp_plan_query_cache_event(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let ev_type = ce_str(m, "eventType", "")
  let k0 = ce_str(m, "k0", "")
  let k1 = ce_str(m, "k1", "")
  let k2 = ce_str(m, "k2", "")
  let k3 = ce_str(m, "k3", "")
  let k4 = ce_str(m, "k4", "")
  let k5 = ce_str(m, "k5", "")
  let session = ce_str(m, "session", "")
  let readers = ce_str_arr(m, "readerSpaceIds")

  let mut has_reader = false
  for r in readers {
    if r == k4 {
      has_reader = true
      break
    }
  }
  let valid_type = ev_type == "added" || ev_type == "removed" || ev_type == "updated"
  let key_session = k0 + "\u0000" + k1 + "\u0000" + k2
  let is_catalog = k5 == "catalog"
  let is_counts = k5 == "catalog-counts"
  let accept = valid_type && k0 == "xmatrix" && k3 == "channels" && k4.length() > 0 && has_reader && key_session == session && (is_catalog || is_counts)
  let out : Map[String, Json] = Map([])
  out.set("accept", Json::boolean(accept))
  out.set("spaceId", Json::string(if accept { k4 } else { "" }))
  out.set("isCatalog", Json::boolean(accept && is_catalog))
  Json::object(out).stringify()
}

///|
pub fn ccp_plan_load_action(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let has_token = ce_bool(m, "hasToken", false)
  let space_id = ce_str(m, "spaceId", "")
  let user_id = ce_str(m, "userId", "")
  let append = ce_bool(m, "append", false)
  let force = ce_bool(m, "force", false)
  let has_current = ce_bool(m, "hasCurrent", false)
  let has_next_cursor = ce_bool(m, "hasNextCursor", false)

  let out : Map[String, Json] = Map([])
  if !has_token || space_id.length() == 0 || user_id.length() == 0 {
    out.set("action", Json::string("noop"))
    out.set("cancelFirst", Json::boolean(false))
    return Json::object(out).stringify()
  }
  out.set("cancelFirst", Json::boolean(force))
  let action = if !append {
    if has_current && !force {
      "noop"
    } else if force && has_current {
      "invalidate"
    } else {
      "prefetch"
    }
  } else if has_next_cursor {
    "fetch_next"
  } else {
    "noop"
  }
  out.set("action", Json::string(action))
  Json::object(out).stringify()
}

///|
pub fn ccp_dedup_resolve_ids(ids : FixedArray[String], limit : Int) -> FixedArray[String] {
  let max_n = if limit < 0 { 0 } else { limit }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < ids.length(); i = i + 1 {
    if out.length() >= max_n {
      break
    }
    let id = ids[i]
    if !seen.contains(id) {
      seen.set(id, true)
      out.push(id)
    }
  }
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
pub fn ccp_plan_route_resolve(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let route_channel_id = ce_trim(ce_str(m, "routeChannelId", ""))
  let route_key = ce_trim(ce_str(m, "routeChannelKey", ""))
  let target_channel_id = ce_str(m, "targetChannelId", "")
  let target_route_token = ce_str(m, "targetRouteToken", "")
  let has_token = ce_bool(m, "hasToken", false)
  let user_id = ce_str(m, "userId", "")
  let route_space_id = ce_str(m, "routeSpaceId", "")
  let session = ce_str(m, "session", "")
  let last_resolve_key = ce_str(m, "lastResolveKey", "")
  let already_in_catalog = ce_bool(m, "alreadyInCatalog", false)
  let has_resolved_participants = ce_bool(m, "hasResolvedParticipants", false)
  let has_window = ce_bool(m, "hasWindow", false)

  let route_token = if route_channel_id.length() > 0 { "" } else { target_route_token }
  let requested_id = if route_channel_id.length() > 0 { route_channel_id } else { target_channel_id }
  let out : Map[String, Json] = Map([])
  if (requested_id.length() == 0 && route_token.length() == 0) || !has_token || user_id.length() == 0 || route_space_id.length() == 0 {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  let resolve_key = user_id + "\u0000" + route_space_id + "\u0000" + route_key
  if last_resolve_key == resolve_key {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  let participant_key = if requested_id.length() > 0 && route_token.length() == 0 {
    session + "\u0000" + route_space_id + "\u0000" + requested_id
  } else {
    ""
  }
  let in_cat = requested_id.length() > 0 && route_token.length() == 0 && already_in_catalog
  out.set("resolveKey", Json::string(resolve_key))
  out.set("participantKey", Json::string(participant_key))
  out.set("requestedChannelId", Json::string(requested_id))
  out.set("routeToken", Json::string(route_token))
  if in_cat && participant_key.length() > 0 && has_resolved_participants {
    out.set("action", Json::string(if route_channel_id != requested_id { "select_only" } else { "noop_record" }))
    return Json::object(out).stringify()
  }
  let defer_resolve = in_cat && route_channel_id == requested_id && has_window
  out.set("action", Json::string(if defer_resolve { "defer_resolve" } else { "resolve_now" }))
  Json::object(out).stringify()
}

///|
pub fn ccp_plan_route_outcome(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let active = ce_bool(m, "active", false)
  let requested_id = ce_str(m, "requestedChannelId", "")
  let resolved_id = ce_str(m, "resolvedChannelId", "")
  let participant_key = ce_str(m, "participantKey", "")
  let in_result = ce_bool(m, "inResultChannels", false)
  let out : Map[String, Json] = Map([])
  if !active {
    out.set("action", Json::string("noop"))
    return Json::object(out).stringify()
  }
  if resolved_id.length() > 0 {
    out.set("action", Json::string("select"))
    out.set("channelId", Json::string(resolved_id))
    out.set("recordParticipantKey", Json::boolean(participant_key.length() > 0 && resolved_id == requested_id))
  } else if requested_id.length() > 0 && !in_result {
    out.set("action", Json::string("missing"))
    out.set("channelId", Json::string(requested_id))
  } else {
    out.set("action", Json::string("noop"))
  }
  Json::object(out).stringify()
}

///|
pub fn ccp_plan_catalog_change_targets(
  detail_space_id : String,
  reader_space_ids : FixedArray[String],
  loaded_space_ids : FixedArray[String],
) -> FixedArray[String] {
  if detail_space_id.length() > 0 {
    for i = 0; i < reader_space_ids.length(); i = i + 1 {
      if reader_space_ids[i] == detail_space_id {
        return [detail_space_id]
      }
    }
    return []
  }
  loaded_space_ids
}

///|
pub fn ccp_plan_catalog_page_diff(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let has_cached = ce_bool(m, "hasCached", false)
  let prev_count = ce_int(m, "prevRowCount", -1)
  let meta_same = ce_bool(m, "metaSame", false)
  let rows = ce_arr(m, "rows")

  let mut rows_changed = !has_cached || prev_count != rows.length()
  let actions : Array[String] = []
  for item in rows {
    let r = match item {
      Object(o) => o
      _ => continue
    }
    let reuse_prev = ce_bool(r, "reusePrev", false)
    let same_as_raw = ce_bool(r, "sameAsRaw", false)
    let same_at_index = ce_bool(r, "sameAtIndex", false)
    if reuse_prev {
      actions.push("prev")
      if !same_at_index {
        rows_changed = true
      }
    } else if same_as_raw {
      actions.push("raw")
      if !same_at_index {
        rows_changed = true
      }
    } else {
      actions.push("wrap")
      rows_changed = true
    }
  }
  let reuse_page = has_cached && !rows_changed && meta_same
  let out : Map[String, Json] = Map([])
  out.set("reusePage", Json::boolean(reuse_page))
  out.set("actions", ce_json_str_arr(actions))
  Json::object(out).stringify()
}
