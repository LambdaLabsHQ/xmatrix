///|
/// Effect-as-Data planners for `index-routes-channel-document.ts`.

///|
#export_name("parseDocumentGetQuery")
pub fn parse_document_get_query(query_json : String) -> RoutePlan {
  let q = parse_json_obj(query_json).unwrap_or(Map([]))
  let before_pos = j_get_trimmed(q, "beforePosition")
  let before_msg = j_get_trimmed(q, "beforeMessageId")
  let before_cursor_raw = j_get_str(q, "beforeCursor").unwrap_or("")
  let limit_raw = j_get_str(q, "limit").unwrap_or("")
  if before_msg.length() > 0 && before_pos.length() == 0 {
    return plan_err(
      400,
      "beforeMessageId requires beforePosition",
      code="invalid_request",
    )
  }
  let has_anchor_param = j_has(q, "anchorBlockId")
  let has_focus_param = j_has(q, "focusBlockId")
  let anchor = j_get_trimmed(q, "anchorBlockId")
  let focus = j_get_trimmed(q, "focusBlockId")
  if (has_anchor_param || has_focus_param) &&
    (
      anchor.length() == 0 ||
      focus.length() == 0 ||
      before_pos.length() > 0 ||
      before_cursor_raw.length() > 0
    ) {
    return plan_err(
      400,
      "Supply both document endpoints without a paging cursor.",
      code="invalid_request",
    )
  }
  let out : Map[String, Json] = Map([])
  if anchor.length() > 0 && focus.length() > 0 {
    out.set("documentEndpoints", j_str_arr([anchor, focus]))
  }
  match parse_int_prefix(limit_raw) {
    Some(n) => out.set("limit", j_num_int(n))
    None => ()
  }
  if before_pos.length() > 0 {
    out.set("beforePosition", Json::string(before_pos))
    if before_msg.length() > 0 {
      out.set("beforeMessageId", Json::string(before_msg))
    }
  } else {
    match parse_int_prefix(before_cursor_raw) {
      Some(c) => if c > 0 { out.set("beforeCursor", j_num_int(c)) }
      None => ()
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("planOrderedWindowQuery")
pub fn plan_ordered_window_query(
  has_limit : Bool,
  limit_val : Int,
  max_chunks : Int,
  has_before_pos : Bool,
  has_before_cursor : Bool,
) -> String {
  let raw_limit = if has_limit { limit_val } else { 80 }
  let clamped = if raw_limit < 1 {
    1
  } else if raw_limit > max_chunks {
    max_chunks
  } else {
    raw_limit
  }
  let use_legacy = !has_before_pos && has_before_cursor
  let out : Map[String, Json] = Map([])
  out.set("limit", j_num_int(clamped))
  out.set("useLegacySequenceCursor", Json::boolean(use_legacy))
  out.set("order", Json::string(if use_legacy { "sequence" } else { "position" }))
  Json::object(out).stringify()
}

///|
#export_name("validateDocumentSessionRequest")
pub fn validate_document_session_request(
  is_agent : Bool,
  raw_body_json : String,
  expected_fragment : String,
) -> RoutePlan {
  if is_agent {
    return plan_err(
      403,
      "Agents edit channel documents through /document/transactions or /document/patch",
      code="agent_yjs_forbidden",
    )
  }
  match parse_json_obj(raw_body_json) {
    Some(obj) =>
      if j_has(obj, "document") && j_get_str(obj, "document") != Some(expected_fragment) {
        return plan_err(
          409,
          "This document editor is out of date; reload to keep editing",
          code="channel_document_client_outdated",
        )
      }
    None => ()
  }
  plan_ok("{}")
}

///|
#export_name("validateDocumentSessionWsUpgrade")
pub fn validate_document_session_ws_upgrade(
  upgrade_header : String,
  protocol_header : String,
  scope_raw : String,
  prefix : String,
) -> RoutePlan {
  let ws = first_ws_subprotocol_ticket(
    upgrade_header,
    protocol_header,
    prefix,
    "Expected a channel document Yjs WebSocket",
  )
  if !ws.ok {
    return ws
  }
  let scope = trim_str(scope_raw)
  if scope.length() == 0 || scope.length() > 128 {
    return plan_err(400, "Window scope is required", code="invalid_request")
  }
  let out : Map[String, Json] = Map([])
  match parse_json_obj(ws.payload_json) {
    Some(o) =>
      match o.get("ticket") {
        Some(t) => out.set("ticket", t)
        None => ()
      }
    None => ()
  }
  out.set("scope", Json::string(scope))
  plan_ok_obj(out)
}

///|
#export_name("validateLegacyLinkQuery")
pub fn validate_legacy_link_query(
  block_id_raw : String,
  seq_raw : String,
) -> RoutePlan {
  let block_id = trim_str(block_id_raw)
  if block_id.length() > 0 {
    let out : Map[String, Json] = Map([])
    out.set("blockId", Json::string(block_id))
    return plan_ok_obj(out)
  }
  match parse_int_prefix(seq_raw) {
    Some(seq) =>
      if seq >= 1 {
        let out : Map[String, Json] = Map([])
        out.set("legacySequence", j_num_int(seq))
        plan_ok_obj(out)
      } else {
        plan_err(
          400,
          "Provide blockId or a positive integer sequence",
          code="invalid_request",
        )
      }
    None =>
      plan_err(
        400,
        "Provide blockId or a positive integer sequence",
        code="invalid_request",
      )
  }
}

///|
#export_name("buildDocumentCursorPlanJson")
pub fn build_document_cursor_plan_json(
  anchor_json : String,
  verb_raw : String,
  object_raw : String,
) -> String {
  let anchor = parse_json_obj(anchor_json).unwrap_or(Map([]))
  let single = j_get_bool(anchor, "singleChunk") == Some(true)
  let char_end = if single {
    anchor.get("endCharOffset").unwrap_or(j_num_int(0))
  } else {
    anchor.get("charEnd").unwrap_or(j_num_int(0))
  }
  let verb = if verb_raw.length() > 0 { verb_raw } else { "reading" }
  let source = if verb == "reading" { "explicit_read" } else { "explicit_write" }

  let attention : Map[String, Json] = Map([])
  attention.set("blockId", anchor.get("startChunkId").unwrap_or(Json::string("")))
  attention.set(
    "charOffset",
    anchor.get("startCharOffset").unwrap_or(j_num_int(0)),
  )
  attention.set("charEnd", char_end)
  attention.set("verb", Json::string(verb))
  attention.set("source", Json::string(source))
  if object_raw.length() > 0 {
    attention.set("object", Json::string(object_raw))
  }

  let response : Map[String, Json] = Map([])
  response.set("ok", Json::boolean(true))
  response.set("docOffset", anchor.get("docStart").unwrap_or(j_num_int(0)))
  response.set("docEnd", anchor.get("docEnd").unwrap_or(j_num_int(0)))
  response.set(
    "startBlockId",
    anchor.get("startChunkId").unwrap_or(Json::string("")),
  )
  response.set(
    "startCharOffset",
    anchor.get("startCharOffset").unwrap_or(j_num_int(0)),
  )
  response.set("endBlockId", anchor.get("endChunkId").unwrap_or(Json::string("")))
  response.set(
    "endCharOffset",
    anchor.get("endCharOffset").unwrap_or(j_num_int(0)),
  )

  let out : Map[String, Json] = Map([])
  out.set("attention", Json::object(attention))
  out.set("response", Json::object(response))
  Json::object(out).stringify()
}

///|
#export_name("mergeAndSortDocumentCommentsJson")
pub fn merge_and_sort_document_comments_json(
  legacy_json : String,
  cross_source_json : String,
) -> String {
  let by_id : Map[String, Json] = Map([])
  for raw in [legacy_json, cross_source_json] {
    match parse_json_opt(raw) {
      Some(Array(items)) =>
        for item in items {
          match item {
            Object(o) =>
              match j_get_str(o, "id") {
                Some(id) => by_id.set(id, item)
                None => ()
              }
            _ => ()
          }
        }
      _ => ()
    }
  }
  let merged : Array[(Double, String, String, Json)] = []
  for entry in by_id {
    let (id, item) = entry
    let (doc_start, created_at) = match item {
      Object(o) => (j_get_num(o, "docStart").unwrap_or(0.0), j_get_str(o, "createdAt").unwrap_or(""))
      _ => (0.0, "")
    }
    merged.push((doc_start, created_at, id, item))
  }
  merged.sort_by(fn(a, b) {
    if a.0 < b.0 {
      -1
    } else if a.0 > b.0 {
      1
    } else if a.1 < b.1 {
      -1
    } else if a.1 > b.1 {
      1
    } else if a.2 < b.2 {
      -1
    } else if a.2 > b.2 {
      1
    } else {
      0
    }
  })
  let out : Array[Json] = []
  for row in merged {
    out.push(row.3)
  }
  Json::array(out).stringify()
}

///|
#export_name("buildDocumentCommentPayload")
pub fn build_document_comment_payload(
  anchor_json : String,
  start_chunk_body_len : Int,
  has_quote_override : Bool,
  quote_override : String,
  body_text : String,
  author_label : String,
  author_kind : String,
  now_iso : String,
) -> RoutePlan {
  let anchor = parse_json_obj(anchor_json).unwrap_or(Map([]))
  let quote = if has_quote_override {
    quote_override
  } else {
    j_get_str(anchor, "text").unwrap_or("")
  }
  if quote.length() > 4000 {
    return plan_err(413, "Quote too long", code="document_comment_limit")
  }
  let single = j_get_bool(anchor, "singleChunk") == Some(true)
  let payload : Map[String, Json] = Map([])
  payload.set(
    "charStart",
    anchor.get("startCharOffset").unwrap_or(j_num_int(0)),
  )
  payload.set(
    "charEnd",
    if single {
      anchor.get("endCharOffset").unwrap_or(j_num_int(0))
    } else {
      j_num_int(start_chunk_body_len)
    },
  )
  if !single {
    payload.set("endChunkId", anchor.get("endChunkId").unwrap_or(Json::string("")))
    payload.set(
      "endCharOffset",
      anchor.get("endCharOffset").unwrap_or(j_num_int(0)),
    )
  }
  payload.set("quote", Json::string(quote))
  payload.set("body", Json::string(body_text))
  payload.set("status", Json::string("open"))
  payload.set("authorLabel", Json::string(author_label))
  payload.set("authorKind", Json::string(author_kind))
  payload.set("createdAt", Json::string(now_iso))
  payload.set("replies", Json::array([]))
  plan_ok_obj(payload)
}

///|
#export_name("planDocumentCommentUpdateGuards")
pub fn plan_document_comment_update_guards(
  action : String,
  principal_kind : String,
  has_attachments : Bool,
  phase : String,
) -> RoutePlan {
  if phase == "pre" {
    if action == "delete" && principal_kind != "user" {
      return plan_err(403, "A person must delete the comment")
    }
    return plan_ok("{}")
  }
  if action == "crystallize" || (action == "reply" && has_attachments) {
    return plan_err(
      404,
      "This operation requires a native document comment",
      code="comment_not_found",
    )
  }
  plan_ok("{}")
}

///|
#export_name("selectEditedHistoryBlockIds")
pub fn select_edited_history_block_ids(messages_json : String) -> FixedArray[String] {
  let ids : Array[String] = []
  match parse_json_opt(messages_json) {
    Some(Array(items)) =>
      for item in items {
        match item {
          Object(msg) => {
            let recalled = match msg.get("recalledAt") {
              None | Some(Null) | Some(String("")) => false
              _ => true
            }
            let deleted = match msg.get("deletedAt") {
              None | Some(Null) | Some(String("")) => false
              _ => true
            }
            let ver = j_get_num(msg, "entityVersion").unwrap_or(1.0)
            let edited = match msg.get("editedAt") {
              None | Some(Null) | Some(String("")) => false
              _ => true
            }
            if !recalled && !deleted && (ver > 1.0 || edited) {
              match j_get_str(msg, "messageId") {
                Some(id) => ids.push(id)
                None => ()
              }
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  let len = ids.length()
  if len <= 20 {
    FixedArray::from_array(ids)
  } else {
    let tail : Array[String] = []
    for i = len - 20; i < len; i = i + 1 {
      tail.push(ids[i])
    }
    FixedArray::from_array(tail)
  }
}

///|
#export_name("parsePositiveRevisionParam")
pub fn parse_positive_revision_param(raw : String) -> RoutePlan {
  match parse_int_prefix(raw) {
    Some(rev) =>
      if rev >= 1 {
        let out : Map[String, Json] = Map([])
        out.set("revision", j_num_int(rev))
        plan_ok_obj(out)
      } else {
        plan_err(400, "revision must be a positive integer", code="invalid_request")
      }
    None => plan_err(400, "revision must be a positive integer", code="invalid_request")
  }
}

///|
#export_name("buildDocumentSessionTicketJson")
pub fn build_document_session_ticket_json(input_json : String) -> String {
  let obj = parse_json_obj(input_json).unwrap_or(Map([]))
  let chunks = j_get_arr(obj, "chunks").unwrap_or([])
  let sections : Array[Json] = []
  for item in chunks {
    match item {
      Object(ch) => {
        let sec : Map[String, Json] = Map([])
        sec.set("blockId", ch.get("chunkId").unwrap_or(Json::string("")))
        sec.set("body", ch.get("body").unwrap_or(Json::string("")))
        sec.set("editable", ch.get("editable").unwrap_or(Json::boolean(false)))
        match ch.get("entityVersion") {
          Some(Null) | None => ()
          Some(v) => sec.set("entityVersion", v)
        }
        sections.push(Json::object(sec))
      }
      _ => ()
    }
  }
  let content_rev = obj.get("contentRevision").unwrap_or(j_num_int(0))
  let has_older = obj.get("hasOlder").unwrap_or(Json::boolean(false))
  let window_token = obj.get("windowToken").unwrap_or(Json::string(""))
  let blocks = obj.get("blocks").unwrap_or(Json::array([]))
  let head : Map[String, Json] = Map([])
  head.set("contentRevision", content_rev)
  head.set("hasOlder", has_older)
  head.set("windowToken", window_token)
  head.set("blocks", blocks)
  head.set("sections", Json::array(sections))

  let principal : Map[String, Json] = Map([])
  principal.set("id", obj.get("userId").unwrap_or(Json::string("")))
  principal.set("label", obj.get("label").unwrap_or(Json::string("")))
  if j_get_bool(obj, "canWrite") == Some(true) {
    match obj.get("actorSnapshot") {
      Some(Null) | None => ()
      Some(v) => principal.set("actorSnapshot", v)
    }
  }

  let reg : Map[String, Json] = Map([])
  reg.set("ticket", obj.get("ticket").unwrap_or(Json::string("")))
  reg.set("channelId", obj.get("channelId").unwrap_or(Json::string("")))
  reg.set("windowScopeHash", obj.get("windowScopeHash").unwrap_or(Json::string("")))
  reg.set("canEdit", obj.get("canWrite").unwrap_or(Json::boolean(false)))
  reg.set("canAppend", obj.get("canAppend").unwrap_or(Json::boolean(false)))
  reg.set("head", Json::object(head))
  reg.set("principal", Json::object(principal))

  let resp : Map[String, Json] = Map([])
  resp.set(
    "protocol",
    Json::string(
      j_get_str(obj, "subprotocolPrefix").unwrap_or("") +
      j_get_str(obj, "ticket").unwrap_or(""),
    ),
  )
  resp.set("socketPath", obj.get("socketPath").unwrap_or(Json::string("")))
  resp.set("windowScopeHash", obj.get("windowScopeHash").unwrap_or(Json::string("")))
  resp.set("canEdit", obj.get("canWrite").unwrap_or(Json::boolean(false)))
  resp.set("canAppend", obj.get("canAppend").unwrap_or(Json::boolean(false)))
  resp.set("contentRevision", content_rev)
  resp.set("hasOlder", has_older)
  resp.set("windowToken", window_token)
  resp.set("blocks", blocks)
  resp.set("fragment", obj.get("fragment").unwrap_or(Json::string("")))
  resp.set("heartbeat", obj.get("heartbeat").unwrap_or(Json::string("")))

  let out : Map[String, Json] = Map([])
  out.set("registerBody", Json::object(reg))
  out.set("response", Json::object(resp))
  Json::object(out).stringify()
}
