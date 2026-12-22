///|
/// Effect-as-Data planners for `index-routes-pages.ts`.

///|
fn last_dot_index(s : String) -> Int {
  let mut idx = -1
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == 0x2E {
      idx = i
    }
  }
  idx
}

///|
fn sanitize_attachment_name(raw : String) -> String {
  let sb = StringBuilder()
  let len = raw.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(raw, i)
    if c == 0x0D || c == 0x0A || c == 0x22 || c == 0x2F || c == 0x5C {
      sb.write_char('_')
    } else {
      sb.write_string(sub_str(raw, i, i + 1))
    }
  }
  let trimmed = trim_str(sb.to_string())
  sub_str(trimmed, 0, 180)
}

///|
fn ascii_filename(raw : String) -> String {
  let sb = StringBuilder()
  let len = raw.length()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(raw, i)
    if c < 0x20 || c > 0x7E {
      sb.write_char('_')
    } else {
      sb.write_string(sub_str(raw, i, i + 1))
    }
  }
  sb.to_string()
}

///|
#export_name("parsePageErrorPayload")
pub fn parse_page_error_payload(payload_json : String, status : Int) -> RoutePlan {
  let obj = parse_json_obj(payload_json).unwrap_or(Map([]))
  let code_raw = j_get_trimmed(obj, "code")
  let detail_raw = j_get_trimmed(obj, "error")
  let code = if code_raw.length() > 0 { code_raw } else { "channel_dispatch_failed" }
  let eff_status = if status > 0 { status } else { 400 }
  plan_err(eff_status, detail_raw, code~)
}

///|
#export_name("checkCrystallizeAudienceContainment")
pub fn check_crystallize_audience_containment(
  has_effectively_restricted : Bool,
  effectively_restricted : Bool,
  access_mode : String,
  channel_mode : String,
) -> RoutePlan {
  let restricted = if has_effectively_restricted {
    effectively_restricted
  } else {
    access_mode == "restricted"
  }
  if !restricted {
    return plan_ok("{\"restricted\":false}")
  }
  if channel_mode.length() == 0 {
    return plan_ok("{\"restricted\":true}")
  }
  if channel_mode != "closed" {
    return plan_err(
      403,
      "A restricted page cannot be crystallized into an open channel.",
      code="restricted_page_channel_mismatch",
    )
  }
  plan_ok("{\"restricted\":true}")
}

///|
#export_name("checkPageMediaHolding")
pub fn check_page_media_holding(
  referenced : Bool,
  unsaved : Bool,
  held_for_page : Bool,
  held_by_open_page : Bool,
) -> Bool {
  if !referenced && !unsaved {
    return false
  }
  if referenced {
    held_for_page || held_by_open_page
  } else {
    held_for_page
  }
}

///|
#export_name("etagMatchesIfNoneMatch")
pub fn etag_matches_if_none_match(
  has_range : Bool,
  if_none_match : String,
  content_hash : String,
) -> Bool {
  if has_range || if_none_match.length() == 0 {
    return false
  }
  let etag = "\"" + content_hash + "\""
  let weak = "W/" + etag
  for token in split_char(if_none_match, 0x2C) {
    let trimmed = trim_str(token)
    if trimmed == "*" || trimmed == etag || trimmed == weak {
      return true
    }
  }
  false
}

///|
#export_name("buildPageFileHeadersJson")
pub fn build_page_file_headers_json(
  entry_file : String,
  entry_mime : String,
  content_hash : String,
  has_query_name : Bool,
  query_name : String,
  cache_control : String,
) -> String {
  let sanitized = sanitize_attachment_name(
    if has_query_name { query_name } else { entry_file },
  )
  let base_name = if sanitized.length() > 0 { sanitized } else { entry_file }
  let dot_idx = last_dot_index(entry_file)
  let dot_ext = if dot_idx >= 0 {
    sub_str(entry_file, dot_idx, entry_file.length())
  } else {
    ""
  }
  let raw_name = if dot_ext.length() > 0 &&
    !ends_with_str(to_ascii_lower(base_name), dot_ext) {
    base_name + dot_ext
  } else {
    base_name
  }
  let ascii_raw = ascii_filename(raw_name)
  let ascii_name = if ascii_raw.length() > 0 { ascii_raw } else { entry_file }
  let encoded_name = url_encode_component(raw_name)
  let headers : Map[String, Json] = Map([])
  headers.set("content-type", Json::string(entry_mime))
  headers.set(
    "content-disposition",
    Json::string(
      "attachment; filename=\"" +
      ascii_name +
      "\"; filename*=UTF-8''" +
      encoded_name,
    ),
  )
  headers.set(
    "content-security-policy",
    Json::string("default-src 'none'; sandbox"),
  )
  headers.set("cache-control", Json::string(cache_control))
  headers.set("x-content-type-options", Json::string("nosniff"))
  headers.set("etag", Json::string("\"" + content_hash + "\""))
  Json::object(headers).stringify()
}

///|
#export_name("validatePageOutputRequest")
pub fn validate_page_output_request(
  has_bound : Bool,
  bound_instance_id : String,
  bound_channel_id : String,
  param_channel_id : String,
  raw_text : String,
) -> RoutePlan {
  if !has_bound || bound_instance_id.length() == 0 || bound_channel_id != param_channel_id {
    return plan_err(403, "Assistant output requires this Channel's exact Run")
  }
  if raw_text.length() > 32768 {
    return plan_err(413, "Assistant output is too large")
  }
  match parse_json_opt(raw_text) {
    Some(val) => plan_ok(val.stringify())
    None => plan_err(400, "Invalid assistant output JSON")
  }
}

///|
#export_name("validateOverviewBriefingBody")
pub fn validate_overview_briefing_body(body_json : String) -> String {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let offset = match j_get_safe_int(body, "offsetMinutes") {
    Some(v) =>
      if v >= -840L && v <= 840L {
        v.to_int()
      } else {
        0
      }
    None => 0
  }
  let out : Map[String, Json] = Map([])
  out.set("offsetMinutes", j_num_int(offset))
  out.set("from", Json::string(j_get_str(body, "from").unwrap_or("")))
  out.set("to", Json::string(j_get_str(body, "to").unwrap_or("")))
  Json::object(out).stringify()
}

///|
#export_name("validateDreamRulesBody")
pub fn validate_dream_rules_body(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  match body.get("pageId") {
    Some(Null) => plan_ok("{\"pageId\":null}")
    Some(String(s)) => {
      let out : Map[String, Json] = Map([])
      out.set("pageId", Json::string(s))
      plan_ok_obj(out)
    }
    _ => plan_err(400, "pageId must be a string or null", code="invalid_request")
  }
}

///|
#export_name("validateDreamProposalStateBody")
pub fn validate_dream_proposal_state_body(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let status = match j_get_str(body, "status") {
    Some("delegated") => "delegated"
    Some("dismissed") => "dismissed"
    _ =>
      return plan_err(
        400,
        "status must be delegated or dismissed",
        code="invalid_request",
      )
  }
  let out : Map[String, Json] = Map([])
  out.set("status", Json::string(status))
  match j_get_str(body, "conversationId") {
    Some(s) => out.set("conversationId", Json::string(s))
    None => ()
  }
  match j_get_str(body, "note") {
    Some(s) => out.set("note", Json::string(s))
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("validateLiveOverviewPutBody")
pub fn validate_live_overview_put_body(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  if j_has(body, "enabled") {
    match j_get_bool(body, "enabled") {
      Some(b) => out.set("enabled", Json::boolean(b))
      None => return plan_err(400, "enabled must be a boolean", code="invalid_request")
    }
  }
  for key in ["channelId", "rulesPageId"] {
    match body.get(key) {
      None => ()
      Some(Null) => out.set(key, Json::null())
      Some(String(s)) => out.set(key, Json::string(s))
      _ =>
        return plan_err(
          400,
          key + " must be a string or null",
          code="invalid_request",
        )
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("validateLiveOverviewInitBody")
pub fn validate_live_overview_init_body(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  match body.get("channelId") {
    None => ()
    Some(Null) => out.set("channelId", Json::null())
    Some(String(s)) => out.set("channelId", Json::string(s))
    _ => return plan_err(400, "channelId must be a string or null", code="invalid_request")
  }
  if j_has(body, "launchAgent") {
    match j_get_bool(body, "launchAgent") {
      Some(b) => out.set("launchAgent", Json::boolean(b))
      None =>
        return plan_err(400, "launchAgent must be a boolean", code="invalid_request")
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("planPageGetQuery")
pub fn plan_page_get_query(
  query_json : String,
  run_channel_id : String,
) -> String {
  let q = parse_json_obj(query_json).unwrap_or(Map([]))
  let rev_raw = j_get_str(q, "revision").unwrap_or("")
  let outline = j_get_str(q, "outline").unwrap_or("").length() > 0
  let has_section = j_has(q, "section")
  let section_id = j_get_str(q, "section").unwrap_or("")
  let block_param = j_get_trimmed(q, "blockId")
  let effective_block = if block_param.length() > 0 {
    block_param
  } else {
    trim_str(section_id)
  }
  let conv_id = j_get_trimmed(q, "conversationId")
  let trail_conv = if conv_id.length() > 0 { conv_id } else { run_channel_id }
  let cursor_scope = if outline {
    "outline"
  } else if effective_block.length() > 0 {
    "section"
  } else {
    "full"
  }
  let out : Map[String, Json] = Map([])
  if rev_raw.length() > 0 {
    match parse_int_prefix(rev_raw) {
      Some(n) => out.set("revision", j_num_int(n))
      None => ()
    }
  }
  out.set("outline", Json::boolean(outline))
  out.set("hasSection", Json::boolean(has_section))
  out.set("sectionId", Json::string(section_id))
  out.set("effectiveBlockId", Json::string(effective_block))
  if trail_conv.length() > 0 {
    out.set("trailConversationId", Json::string(trail_conv))
  }
  out.set("skipImplicitLink", Json::boolean(outline || conv_id.length() == 0))
  out.set("cursorScope", Json::string(cursor_scope))
  Json::object(out).stringify()
}

///|
#export_name("planPageLiveTicketRequest")
pub fn plan_page_live_ticket_request(
  request_json : String,
  is_agent : Bool,
  can_edit : Bool,
  agent_suggest_only : Bool,
  expected_fragment : String,
) -> RoutePlan {
  let req = parse_json_obj(request_json).unwrap_or(Map([]))
  if j_get_str(req, "document") != Some(expected_fragment) {
    return plan_err(
      409,
      "This page editor is out of date; reload to keep editing",
      code="page_client_outdated",
    )
  }
  let co_writer = j_get_bool(req, "coWrite") == Some(true)
  let streams = co_writer && j_get_bool(req, "stream") == Some(true)
  let ack = j_get_bool(req, "acknowledged") == Some(true)
  if j_has(req, "initialInput") {
    let valid_init = match j_get_str(req, "initialInput") {
      Some(s) =>
        co_writer &&
        !streams &&
        ack &&
        trim_str(s).length() > 0 &&
        utf8_byte_len(s) <= 262144
      None => false
    }
    if !valid_init {
      return plan_err(
        400,
        "Invalid initial co-writing input",
        code="page_initial_input_invalid",
      )
    }
  }
  if is_agent && !co_writer {
    return plan_err(
      403,
      "An Agent joins only as a page co-writer",
      code="page_co_writing_required",
    )
  }
  if co_writer && (!is_agent || !can_edit) {
    return plan_err(
      403,
      "Only an Agent that may edit the page co-writes it",
      code="page_co_writing_forbidden",
    )
  }
  if co_writer && agent_suggest_only {
    return plan_err(
      409,
      "This page takes Agent edits as suggestions, so it is not co-written live",
      code="page_co_writing_suggest_only",
    )
  }
  let flags : Map[String, Json] = Map([])
  if co_writer {
    flags.set("coWriter", Json::boolean(true))
  }
  if streams {
    flags.set("streams", Json::boolean(true))
  }
  if co_writer && !streams && ack {
    flags.set("acknowledged", Json::boolean(true))
  }
  if co_writer && !streams && j_get_bool(req, "reportsStart") == Some(true) {
    flags.set("reportsStart", Json::boolean(true))
  }
  match j_get_str(req, "initialInput") {
    Some(s) => flags.set("initialInput", Json::string(s))
    None => ()
  }
  plan_ok_obj(flags)
}

///|
#export_name("validatePageWsUpgrade")
pub fn validate_page_ws_upgrade(
  upgrade_header : String,
  protocol_header : String,
  prefix : String,
) -> RoutePlan {
  first_ws_subprotocol_ticket(
    upgrade_header,
    protocol_header,
    prefix,
    "Expected a page session WebSocket",
  )
}

///|
#export_name("planPagePatchBody")
pub fn plan_page_patch_body(body_json : String) -> String {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let update : Map[String, Json] = Map([])
  let mut structural = false
  for key in ["parentPageId", "afterPageId", "accessMode"] {
    match body.get(key) {
      Some(v) => {
        structural = true
        update.set(key, v)
      }
      None => ()
    }
  }
  match j_get_str(body, "beforePageId") {
    Some(s) => {
      structural = true
      update.set("beforePageId", Json::string(s))
    }
    None => ()
  }
  let has_suggest = j_get_bool(body, "agentSuggestOnly") != None
  if j_has(body, "agentSuggestOnly") {
    structural = true
    match j_get_bool(body, "agentSuggestOnly") {
      Some(b) => update.set("agentSuggestOnly", Json::boolean(b))
      None => ()
    }
  }
  let has_access_arr = j_get_arr(body, "access") != None
  if j_has(body, "access") {
    structural = true
    match j_get_arr(body, "access") {
      Some(a) => update.set("access", Json::array(a))
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  match j_get_str(body, "title") {
    Some(t) => out.set("title", Json::string(t))
    None => ()
  }
  out.set("structural", Json::boolean(structural))
  out.set("update", Json::object(update))
  out.set("hasAgentSuggestOnly", Json::boolean(has_suggest))
  out.set(
    "agentSuggestOnly",
    Json::boolean(j_get_bool(body, "agentSuggestOnly") == Some(true)),
  )
  let needs_subtree = j_has(body, "accessMode") || j_has(body, "parentPageId")
  out.set("needsRevalidate", Json::boolean(needs_subtree || has_access_arr))
  out.set("needsSubtree", Json::boolean(needs_subtree))
  Json::object(out).stringify()
}

///|
#export_name("collectPageSubtreeIds")
pub fn collect_page_subtree_ids(
  root_page_id : String,
  tree_pages_json : String,
) -> FixedArray[String] {
  let children : Map[String, Array[String]] = Map([])
  match parse_json_opt(tree_pages_json) {
    Some(Array(pages)) =>
      for p in pages {
        match p {
          Object(o) =>
            match (j_get_str(o, "parentPageId"), j_get_str(o, "pageId")) {
              (Some(parent), Some(pid)) =>
                if parent.length() > 0 {
                  match children.get(parent) {
                    Some(list) => list.push(pid)
                    None => children.set(parent, [pid])
                  }
                }
              _ => ()
            }
          _ => ()
        }
      }
    _ => ()
  }
  let visited : Map[String, Bool] = Map([])
  let result : Array[String] = [root_page_id]
  visited.set(root_page_id, true)
  let mut head = 0
  while head < result.length() && result.length() < 256 {
    let cur = result[head]
    head = head + 1
    match children.get(cur) {
      Some(kids) =>
        for kid in kids {
          if result.length() >= 256 {
            break
          }
          if !visited.contains(kid) {
            visited.set(kid, true)
            result.push(kid)
          }
        }
      None => ()
    }
  }
  FixedArray::from_array(result)
}

///|
#export_name("validatePageChangesQuery")
pub fn validate_page_changes_query(since_raw : String) -> RoutePlan {
  if !is_positive_int_str(since_raw) {
    return plan_err(400, "since is a revision", code="invalid_request")
  }
  match parse_nonneg_int_str(since_raw) {
    Some(v) =>
      if v >= 1L {
        let out : Map[String, Json] = Map([])
        out.set("since", j_num_i64(v))
        plan_ok_obj(out)
      } else {
        plan_err(400, "since is a revision", code="invalid_request")
      }
    None => plan_err(400, "since is a revision", code="invalid_request")
  }
}

///|
#export_name("filterSortPageChangesRevisions")
pub fn filter_sort_page_changes_revisions(
  revisions_json : String,
  since : Int,
) -> String {
  let kept : Array[(Double, Json)] = []
  let since_d = since.to_double()
  match parse_json_opt(revisions_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(o) => {
            let rev = j_get_num(o, "revision").unwrap_or(0.0)
            let kind = j_get_str(o, "kind").unwrap_or("")
            if rev > since_d && kind != "suggestion" {
              kept.push((rev, item))
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  kept.sort_by(fn(a, b) {
    if a.0 < b.0 { -1 } else if a.0 > b.0 { 1 } else { 0 }
  })
  let out : Array[Json] = []
  for row in kept {
    out.push(row.1)
  }
  Json::array(out).stringify()
}

///|
#export_name("validateRevisionMomentQuery")
pub fn validate_revision_moment_query(
  revision_raw : String,
  conversation_raw : String,
) -> RoutePlan {
  if !is_positive_int_str(revision_raw) || conversation_raw.length() == 0 {
    return plan_err(
      400,
      "a revision and its conversation are required",
      code="invalid_request",
    )
  }
  match parse_nonneg_int_str(revision_raw) {
    Some(v) => {
      let out : Map[String, Json] = Map([])
      out.set("revision", j_num_i64(v))
      out.set("conversationId", Json::string(conversation_raw))
      plan_ok_obj(out)
    }
    None =>
      plan_err(
        400,
        "a revision and its conversation are required",
        code="invalid_request",
      )
  }
}

///|
#export_name("validatePreReviewRequest")
pub fn validate_pre_review_request(
  is_matching_run : Bool,
  body_json : String,
) -> RoutePlan {
  if !is_matching_run {
    return plan_err(
      403,
      "Only the Agent reviewing in this conversation records its verdict",
      code="pre_review_agent_only",
    )
  }
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let verdict = match j_get_str(body, "verdict") {
    Some("pass") => "pass"
    Some("changes") => "changes"
    _ => return plan_err(400, "verdict is pass or changes", code="invalid_request")
  }
  let summary = j_get_trimmed(body, "summary")
  if summary.length() == 0 || summary.length() > 4000 {
    return plan_err(400, "summary is 1-4000 characters", code="invalid_request")
  }
  let out : Map[String, Json] = Map([])
  out.set("verdict", Json::string(verdict))
  out.set("summary", Json::string(summary))
  plan_ok_obj(out)
}

///|
#export_name("buildPageAwarenessJson")
pub fn build_page_awareness_json(
  page_id : String,
  head_revision : Int,
  scope : String,
  order_json : String,
  updates_json : String,
  present_json : String,
  links_json : String,
  working_json : String,
) -> String {
  let updates = parse_json_obj(updates_json).unwrap_or(Map([]))
  let order : Array[String] = []
  match parse_json_opt(order_json) {
    Some(Array(arr)) =>
      for item in arr {
        match item {
          String(s) => order.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  let blocks : Array[Json] = []
  if scope == "sections" {
    for bid in order {
      let b : Map[String, Json] = Map([])
      b.set("blockId", Json::string(bid))
      b.set("updated", updates.get(bid).unwrap_or(Json::null()))
      b.set("present", Json::array([]))
      b.set("discussions", Json::array([]))
      b.set("working", Json::array([]))
      blocks.push(Json::object(b))
    }
  } else {
    let working = parse_json_obj(working_json).unwrap_or(Map([]))
    let present_list : Array[Map[String, Json]] = []
    match parse_json_opt(present_json) {
      Some(Array(arr)) =>
        for item in arr {
          match item {
            Object(o) => present_list.push(o)
            _ => ()
          }
        }
      _ => ()
    }
    let discussions_list : Array[Map[String, Json]] = []
    match parse_json_opt(links_json) {
      Some(Array(arr)) =>
        for item in arr {
          match item {
            Object(o) => {
              let has_anchor = match o.get("anchor") {
                Some(Object(_)) => true
                _ => false
              }
              let resolved = match o.get("resolvedAt") {
                None | Some(Null) | Some(String("")) => false
                _ => true
              }
              if has_anchor && !resolved {
                discussions_list.push(o)
              }
            }
            _ => ()
          }
        }
      _ => ()
    }
    let block_ids : Array[String] = []
    let seen : Map[String, Bool] = Map([])
    let add_bid = fn(bid : String) {
      if !seen.contains(bid) {
        seen.set(bid, true)
        block_ids.push(bid)
      }
    }
    for bid in order {
      add_bid(bid)
    }
    for d in discussions_list {
      add_bid(j_get_str(d, "blockId").unwrap_or(""))
    }
    for p in present_list {
      add_bid(j_get_str(p, "blockId").unwrap_or(""))
    }
    for entry in working {
      let (k, _) = entry
      add_bid(k)
    }
    for bid in block_ids {
      let p_arr : Array[Json] = []
      for p in present_list {
        if j_get_str(p, "blockId").unwrap_or("") == bid {
          let po : Map[String, Json] = Map([])
          for k in ["name", "kind", "activity", "conversationId"] {
            match p.get(k) {
              Some(v) => po.set(k, v)
              None => ()
            }
          }
          po.set("blockId", Json::string(bid))
          p_arr.push(Json::object(po))
        }
      }
      let d_arr : Array[Json] = []
      for d in discussions_list {
        if j_get_str(d, "blockId").unwrap_or("") == bid {
          let dobj : Map[String, Json] = Map([])
          match d.get("linkId") {
            Some(v) => dobj.set("linkId", v)
            None => ()
          }
          match d.get("conversationId") {
            Some(v) => dobj.set("conversationId", v)
            None => ()
          }
          match j_get_obj(d, "anchor") {
            Some(a) =>
              match a.get("quote") {
                Some(q) => dobj.set("quote", q)
                None => ()
              }
            None => ()
          }
          d_arr.push(Json::object(dobj))
        }
      }
      let b : Map[String, Json] = Map([])
      b.set("blockId", Json::string(bid))
      b.set("updated", updates.get(bid).unwrap_or(Json::null()))
      b.set("present", Json::array(p_arr))
      b.set("discussions", Json::array(d_arr))
      b.set("working", working.get(bid).unwrap_or(Json::array([])))
      blocks.push(Json::object(b))
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("pageId", Json::string(page_id))
  out.set("headRevision", j_num_int(head_revision))
  out.set("blocks", Json::array(blocks))
  Json::object(out).stringify()
}

///|
#export_name("analyzePageCommentCreateAnchor")
pub fn analyze_page_comment_create_anchor(body_json : String) -> String {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let has_block_id = j_get_str(body, "blockId") != None
  let block_id = j_get_trimmed(body, "blockId")
  let anchor = j_get_obj(body, "anchor")
  let raw_quote = match anchor {
    Some(a) =>
      match j_get_str(a, "quote") {
        Some(q) => q
        None => j_get_str(body, "quote").unwrap_or("")
      }
    None => j_get_str(body, "quote").unwrap_or("")
  }
  let has_yjs = match anchor {
    Some(a) => j_get_obj(a, "from") != None && j_get_obj(a, "to") != None
    None => false
  }
  let has_range = match anchor {
    Some(a) =>
      match j_get_obj(a, "range") {
        Some(r) =>
          match (j_get_safe_int(r, "start"), j_get_safe_int(r, "end")) {
            (Some(s), Some(e)) => s >= 0L && e > s
            _ => false
          }
        None => false
      }
    None => false
  }
  let needs_read = raw_quote.length() > 0 &&
    (!has_yjs || block_id.length() == 0 || !has_range)
  let out : Map[String, Json] = Map([])
  out.set("hasBlockId", Json::boolean(has_block_id))
  out.set("blockId", Json::string(block_id))
  out.set("rawQuote", Json::string(raw_quote))
  out.set("hasYjsPositions", Json::boolean(has_yjs))
  out.set("hasRange", Json::boolean(has_range))
  out.set("needsPageRead", Json::boolean(needs_read))
  Json::object(out).stringify()
}

///|
#export_name("validatePageCommentPatch")
pub fn validate_page_comment_patch(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  if j_has(body, "status") {
    match j_get_str(body, "status") {
      Some("open") => out.set("status", Json::string("open"))
      Some("resolving") => out.set("status", Json::string("resolving"))
      Some("resolved") => out.set("status", Json::string("resolved"))
      _ => return plan_err(400, "Invalid comment status", code="invalid_request")
    }
  }
  match j_get_str(body, "promotedConversationId") {
    Some(s) => out.set("promotedConversationId", Json::string(s))
    None => ()
  }
  plan_ok_obj(out)
}

///|
#export_name("validatePageEditsQuery")
pub fn validate_page_edits_query(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let ids = match j_get_arr(body, "messageIds") {
    Some(arr) => {
      let out : Array[String] = []
      for item in arr {
        match item {
          String(s) => out.push(s)
          _ =>
            return plan_err(
              400,
              "messageIds must list message ids",
              code="invalid_request",
            )
        }
      }
      out
    }
    None =>
      return plan_err(
        400,
        "messageIds must list message ids",
        code="invalid_request",
      )
  }
  let out : Map[String, Json] = Map([])
  out.set("messageIds", j_str_arr(ids))
  plan_ok_obj(out)
}

///|
#export_name("parseMemoryCursorTrailLimit")
pub fn parse_memory_cursor_trail_limit(raw : String) -> Int {
  if !is_ascii_digits(raw) {
    return -1
  }
  match parse_nonneg_int_str(raw) {
    Some(v) => if v <= 2147483647L { v.to_int() } else { -1 }
    None => -1
  }
}

///|
#export_name("validateUnlinkPageQuery")
pub fn validate_unlink_page_query(
  page_id : String,
  conversation_id : String,
) -> RoutePlan {
  if page_id.length() == 0 || conversation_id.length() == 0 {
    return plan_err(
      400,
      "name both pageId and conversationId",
      code="invalid_request",
    )
  }
  plan_ok("{}")
}

///|
#export_name("mergePageCommentAnchorJson")
pub fn merge_page_comment_anchor_json(
  existing_anchor_json : String,
  located_json : String,
  has_yjs_positions : Bool,
  has_range : Bool,
) -> String {
  let existing = parse_json_obj(existing_anchor_json).unwrap_or(Map([]))
  let located = parse_json_obj(located_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let existing_quote = j_get_str(existing, "quote").unwrap_or("")
  let quote = if has_yjs_positions && existing_quote.length() > 0 {
    existing_quote
  } else {
    j_get_str(located, "quote").unwrap_or("")
  }
  out.set("quote", Json::string(quote))
  out.set(
    "from",
    if has_yjs_positions {
      existing.get("from").unwrap_or(Json::object(Map([])))
    } else {
      Json::object(Map([]))
    },
  )
  out.set(
    "to",
    if has_yjs_positions {
      existing.get("to").unwrap_or(Json::object(Map([])))
    } else {
      Json::object(Map([]))
    },
  )
  out.set(
    "range",
    if has_range {
      existing.get("range").unwrap_or(Json::object(Map([])))
    } else {
      located.get("range").unwrap_or(Json::object(Map([])))
    },
  )
  Json::object(out).stringify()
}
