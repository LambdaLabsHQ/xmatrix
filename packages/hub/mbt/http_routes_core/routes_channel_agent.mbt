///|
/// Effect-as-Data planners for `index-routes-channel-agent.ts`.

///|
const CHANNEL_HIERARCHY_RETIRED_ERR : String = "Channels no longer nest or archive. Organize work on a page, and move a conversation between Spaces with a transfer proposal."

///|
fn has_meaningful_product_field(obj : Map[String, Json], field : String) -> Bool {
  match obj.get(field) {
    None | Some(Null) => false
    Some(String(s)) => s.length() > 0
    Some(Array(a)) => a.length() > 0
    Some(Object(m)) => m.length() > 0
    _ => true
  }
}

///|
#export_name("resolveCollaboratorRequestId")
pub fn resolve_collaborator_request_id(
  body_json : String,
  uuid_fallback : String,
) -> String {
  match parse_json_obj(body_json) {
    Some(o) =>
      match j_get_str(o, "requestId") {
        Some(s) => {
          let t = trim_str(s)
          if t.length() > 0 && s.length() <= 128 { t } else { uuid_fallback }
        }
        None => uuid_fallback
      }
    None => uuid_fallback
  }
}

///|
#export_name("planCollaboratorReconcile")
pub fn plan_collaborator_reconcile(
  body_json : String,
  is_agent_run : Bool,
  uuid_fallback : String,
  single_write_code : String,
) -> RoutePlan {
  let body = parse_json_obj(body_json)
  let req_id = resolve_collaborator_request_id(body_json, uuid_fallback)
  match body {
    Some(o) =>
      match j_get_str(o, "declaration") {
        Some(decl) => {
          let out : Map[String, Json] = Map([])
          out.set("mode", Json::string("declaration"))
          out.set("requestId", Json::string(req_id))
          out.set("declaration", Json::string(decl))
          plan_ok_obj(out)
        }
        None =>
          match j_get_obj(o, "action") {
            Some(act) => {
              if is_agent_run {
                let err : Map[String, Json] = Map([])
                err.set("ok", Json::boolean(false))
                err.set("applied", Json::array([]))
                err.set(
                  "error",
                  Json::string(
                    "Agent runs must reconcile collaborators declaratively via `declaration`, never imperative action verbs.",
                  ),
                )
                err.set("code", Json::string(single_write_code))
                return plan_err_obj(
                  403,
                  "Agent runs must reconcile collaborators declaratively via `declaration`, never imperative action verbs.",
                  single_write_code,
                  err,
                )
              }
              let kind = j_get_str(act, "kind").unwrap_or("")
              let valid = kind == "stop_all" ||
                (
                  (
                    kind == "stop" ||
                    kind == "interrupt" ||
                    kind == "reborn" ||
                    kind == "handoff" ||
                    kind == "reconfigure"
                  ) &&
                  j_get_str(act, "target") != None
                )
              if !valid {
                let err : Map[String, Json] = Map([])
                err.set("ok", Json::boolean(false))
                err.set("applied", Json::array([]))
                err.set("error", Json::string("Invalid collaborator action payload"))
                return plan_err_obj(400, "Invalid collaborator action payload", "", err)
              }
              let out : Map[String, Json] = Map([])
              out.set("mode", Json::string("action"))
              out.set("requestId", Json::string(req_id))
              out.set("action", Json::object(act))
              plan_ok_obj(out)
            }
            None => {
              let err : Map[String, Json] = Map([])
              err.set("ok", Json::boolean(false))
              err.set("applied", Json::array([]))
              err.set(
                "error",
                Json::string("declaration text or action object is required"),
              )
              plan_err_obj(
                400,
                "declaration text or action object is required",
                "",
                err,
              )
            }
          }
      }
    None => {
      let err : Map[String, Json] = Map([])
      err.set("ok", Json::boolean(false))
      err.set("applied", Json::array([]))
      err.set(
        "error",
        Json::string("declaration text or action object is required"),
      )
      plan_err_obj(400, "declaration text or action object is required", "", err)
    }
  }
}

///|
#export_name("validateLocalePreferencePatch")
pub fn validate_locale_preference_patch(body_json : String) -> RoutePlan {
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None =>
      return plan_err(400, "A version and one or more locale preferences are required")
  }
  if has_disallowed_key(body, ["expectedVersion", "displayLocale", "editingLocale"]) {
    return plan_err(400, "A version and one or more locale preferences are required")
  }
  let ver = match j_get_safe_int(body, "expectedVersion") {
    Some(v) => v
    None =>
      return plan_err(400, "A version and one or more locale preferences are required")
  }
  let out : Map[String, Json] = Map([])
  out.set("expectedVersion", j_num_i64(ver))
  let mut has_any = false
  for key in ["displayLocale", "editingLocale"] {
    match body.get(key) {
      None => ()
      Some(Null) => {
        has_any = true
        out.set(key, Json::null())
      }
      Some(String(s)) => {
        has_any = true
        out.set(key, Json::string(s))
      }
      _ =>
        return plan_err(
          400,
          "A version and one or more locale preferences are required",
        )
    }
  }
  if !has_any {
    return plan_err(400, "One or more locale preferences are required")
  }
  plan_ok_obj(out)
}

///|
#export_name("validateChannelViewPreferencePatch")
pub fn validate_channel_view_preference_patch(body_json : String) -> RoutePlan {
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None =>
      return plan_err(
        400,
        "A version and one or more channel view preferences are required",
      )
  }
  if has_disallowed_key(
      body,
      ["expectedVersion", "followUpReviewSchedule", "pinnedChannelIds"],
    ) {
    return plan_err(
      400,
      "A version and one or more channel view preferences are required",
    )
  }
  let ver = match j_get_safe_int(body, "expectedVersion") {
    Some(v) => v
    None =>
      return plan_err(
        400,
        "A version and one or more channel view preferences are required",
      )
  }
  let out : Map[String, Json] = Map([])
  out.set("expectedVersion", j_num_i64(ver))
  let mut has_any = false
  match body.get("followUpReviewSchedule") {
    None => ()
    Some(String(s)) => {
      has_any = true
      out.set("followUpReviewSchedule", Json::string(s))
    }
    _ =>
      return plan_err(
        400,
        "A version and one or more channel view preferences are required",
      )
  }
  match body.get("pinnedChannelIds") {
    None => ()
    Some(Array(a)) => {
      has_any = true
      out.set("pinnedChannelIds", Json::array(a))
    }
    _ =>
      return plan_err(
        400,
        "A version and one or more channel view preferences are required",
      )
  }
  if !has_any {
    return plan_err(
      400,
      "A version and one or more channel view preferences are required",
    )
  }
  plan_ok_obj(out)
}

///|
#export_name("parseChannelsListQuery")
pub fn parse_channels_list_query(
  family_of_raw : String,
  find_raw : String,
) -> RoutePlan {
  let words = split_ws_nonempty(find_raw)
  if words.length() > 20 {
    return plan_err(400, "find holds too many or too long words")
  }
  for w in words {
    if w.length() > 200 {
      return plan_err(400, "find holds too many or too long words")
    }
  }
  let out : Map[String, Json] = Map([])
  let fam = trim_str(family_of_raw)
  if fam.length() > 0 {
    out.set("familyOfChannelId", Json::string(fam))
  }
  out.set("find", j_str_arr(words))
  plan_ok_obj(out)
}

///|
#export_name("planChannelCreatePreSpace")
pub fn plan_channel_create_pre_space(body_text : String) -> RoutePlan {
  if trim_str(body_text).length() == 0 {
    return plan_err(400, "Channel create body is required")
  }
  let parsed = match parse_json_opt(body_text) {
    Some(v) => v
    None => return plan_err(400, "Channel create body must be valid JSON")
  }
  let body = match parsed {
    Object(m) => m
    _ => return plan_err(400, "Channel create body must be a JSON object")
  }
  let req_meta = j_get_obj(body, "metadata")
  let has_meta_summary = match req_meta {
    Some(m) => j_has(m, "summary")
    None => false
  }
  if j_has(body, "summary") || has_meta_summary {
    return plan_err(
      403,
      "Channel Summary is maintained by xMatrix",
      code="channel_summary_ai_managed",
    )
  }
  let out : Map[String, Json] = Map([])
  out.set("requestedSpaceId", Json::string(j_get_trimmed(body, "spaceId")))
  out.set("body", Json::object(body))
  plan_ok_obj(out)
}

///|
#export_name("planChannelCreatePostSpace")
pub fn plan_channel_create_post_space(
  body_json : String,
  effective_space_id : String,
  run_created_by_json : String,
) -> RoutePlan {
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None => return plan_err(400, "Channel create body must be a JSON object")
  }
  let name = j_get_trimmed(body, "name")
  if effective_space_id.length() == 0 || name.length() == 0 {
    return plan_err(400, "spaceId and name are required")
  }
  let legacy_fields = [
    "members",
    "senderAgentId",
    "senderAgentName",
    "senderAgentInstanceId",
    "senderRunId",
    "senderExecutionKey",
  ]
  let unsupported : Array[String] = []
  for f in legacy_fields {
    if has_meaningful_product_field(body, f) {
      unsupported.push(f)
    }
  }
  if unsupported.length() > 0 {
    return plan_err(
      410,
      "Legacy channel creation fields retired at Authority cutover: " +
      join_strings(unsupported, ", "),
      code="legacy_channel_fields_retired",
    )
  }
  let mode = match body.get("mode") {
    None => "open"
    Some(String("open")) => "open"
    Some(String("closed")) => "closed"
    _ => return plan_err(400, "channel mode must be open or closed")
  }
  match j_get_arr(body, "access") {
    Some(arr) =>
      for entry in arr {
        match entry {
          String(s) =>
            if trim_str(s).length() > 0 {
              return plan_err(
                400,
                "Channel access is granted after the Channel is created",
              )
            }
          _ => ()
        }
      }
    None => ()
  }
  let meta : Map[String, Json] = Map([])
  match j_get_obj(body, "metadata") {
    Some(m) =>
      for entry in m {
        let (k, v) = entry
        meta.set(k, v)
      }
    None => ()
  }
  let topic = j_get_trimmed(body, "topic")
  if topic.length() > 0 {
    meta.set("topic", Json::string(topic))
  }
  if run_created_by_json.length() > 0 {
    match parse_json_obj(run_created_by_json) {
      Some(cb) =>
        for entry in cb {
          let (k, v) = entry
          meta.set(k, v)
        }
      None => ()
    }
  }
  if j_has(body, "parentChannelId") || j_get_str(meta, "kind") == Some("thread") {
    return plan_err(410, CHANNEL_HIERARCHY_RETIRED_ERR, code="channel_hierarchy_retired")
  }
  let out : Map[String, Json] = Map([])
  out.set("spaceId", Json::string(effective_space_id))
  out.set("name", Json::string(name))
  out.set("mode", Json::string(mode))
  out.set("metadata", Json::object(meta))
  plan_ok_obj(out)
}

///|
#export_name("validateChannelOpenRequest")
pub fn validate_channel_open_request(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let channel_id = j_get_trimmed(body, "channelId")
  if channel_id.length() == 0 || channel_id.length() > 180 {
    return plan_err(400, "channelId is required")
  }
  let out : Map[String, Json] = Map([])
  out.set("channelId", Json::string(channel_id))
  if j_has(body, "historyLimit") {
    match j_get_safe_int(body, "historyLimit") {
      Some(v) =>
        if v < 1L || v > 50L {
          return plan_err(400, "historyLimit must be between 1 and 50")
        } else {
          out.set("historyLimit", j_num_i64(v))
        }
      None => return plan_err(400, "historyLimit must be between 1 and 50")
    }
  }
  if j_has(body, "order") {
    match j_get_str(body, "order") {
      Some("sequence") => out.set("order", Json::string("sequence"))
      Some("position") => out.set("order", Json::string("position"))
      _ => return plan_err(400, "order must be sequence or position")
    }
  }
  if j_has(body, "afterSequence") {
    match j_get_safe_int(body, "afterSequence") {
      Some(v) =>
        if v < 0L {
          return plan_err(400, "afterSequence must be a non-negative integer")
        } else {
          out.set("afterSequence", j_num_i64(v))
        }
      None => return plan_err(400, "afterSequence must be a non-negative integer")
    }
  }
  if j_has(body, "ifContentRevision") {
    match j_get_safe_int(body, "ifContentRevision") {
      Some(v) =>
        if v < 0L {
          return plan_err(400, "ifContentRevision must be a non-negative integer")
        } else {
          out.set("ifContentRevision", j_num_i64(v))
        }
      None =>
        return plan_err(400, "ifContentRevision must be a non-negative integer")
    }
  }
  let bp = j_get_trimmed(body, "beforePosition")
  if bp.length() > 0 {
    out.set("beforePosition", Json::string(bp))
  }
  let bm = j_get_trimmed(body, "beforeMessageId")
  if bm.length() > 0 {
    out.set("beforeMessageId", Json::string(bm))
  }
  out.set(
    "includeOpenBundle",
    Json::boolean(j_get_bool(body, "includeOpenBundle") != Some(false)),
  )
  out.set(
    "includeOutline",
    Json::boolean(j_get_bool(body, "includeOutline") == Some(true)),
  )
  plan_ok_obj(out)
}

///|
#export_name("validateChannelTailsRequest")
pub fn validate_channel_tails_request(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let space_id = j_get_trimmed(body, "spaceId")
  if space_id.length() == 0 || space_id.length() > 180 {
    return plan_err(400, "spaceId is required")
  }
  let ids = match j_get_arr(body, "channelIds") {
    Some(arr) => {
      if arr.length() == 0 || arr.length() > 32 {
        return plan_err(400, "channelIds must contain between 1 and 32 channel ids")
      }
      let out_ids : Array[String] = []
      for item in arr {
        match item {
          String(s) =>
            if trim_str(s).length() == 0 || s.length() > 180 {
              return plan_err(
                400,
                "channelIds must contain between 1 and 32 channel ids",
              )
            } else {
              out_ids.push(s)
            }
          _ =>
            return plan_err(
              400,
              "channelIds must contain between 1 and 32 channel ids",
            )
        }
      }
      out_ids
    }
    None =>
      return plan_err(400, "channelIds must contain between 1 and 32 channel ids")
  }
  let out : Map[String, Json] = Map([])
  out.set("spaceId", Json::string(space_id))
  out.set("channelIds", j_str_arr(ids))
  if j_has(body, "limit") {
    match j_get_safe_int(body, "limit") {
      Some(v) =>
        if v < 1L || v > 40L {
          return plan_err(400, "limit must be between 1 and 40")
        } else {
          out.set("limit", j_num_i64(v))
        }
      None => return plan_err(400, "limit must be between 1 and 40")
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("planChannelPatch")
pub fn plan_channel_patch(body_text : String) -> RoutePlan {
  let patch = match parse_json_obj(body_text) {
    Some(o) => o
    None => return plan_err(400, "Invalid JSON body")
  }
  for f in ["parentChannelId", "archived", "archiveReason"] {
    if j_has(patch, f) {
      return plan_err(
        410,
        CHANNEL_HIERARCHY_RETIRED_ERR,
        code="channel_hierarchy_retired",
      )
    }
  }
  if j_has(patch, "summary") {
    return plan_err(
      403,
      "Channel Summary is maintained by xMatrix",
      code="channel_summary_ai_managed",
    )
  }
  let fields : Map[String, Json] = Map([])
  if j_has(patch, "expectedRevision") {
    match j_get_safe_int(patch, "expectedRevision") {
      Some(v) =>
        if v < 0L {
          return plan_err(400, "expectedRevision must be a non-negative safe integer")
        } else {
          fields.set("expectedRevision", j_num_i64(v))
        }
      None =>
        return plan_err(400, "expectedRevision must be a non-negative safe integer")
    }
  }
  let has_space_patch = j_has(patch, "spaceId")
  if has_space_patch {
    match j_get_str(patch, "spaceId") {
      Some(s) => fields.set("spaceId", Json::string(s))
      None => ()
    }
  }
  match j_get_str(patch, "name") {
    Some(n) => fields.set("name", Json::string(n))
    None => ()
  }
  match j_get_str(patch, "mode") {
    Some("open") => fields.set("mode", Json::string("open"))
    Some("closed") => fields.set("mode", Json::string("closed"))
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("hasSpacePatch", Json::boolean(has_space_patch))
  out.set(
    "spaceIdInvalid",
    Json::boolean(has_space_patch && j_get_str(patch, "spaceId") == None),
  )
  out.set("fields", Json::object(fields))
  plan_ok_obj(out)
}

///|
#export_name("planChannelHistoryQuery")
pub fn plan_channel_history_query(query_json : String) -> RoutePlan {
  let q = parse_json_obj(query_json).unwrap_or(Map([]))
  if j_get_str(q, "before").unwrap_or("").length() > 0 {
    return plan_err(
      400,
      "Channel family history pages by sequence; use beforeSequence",
      code="invalid_request",
    )
  }
  let out : Map[String, Json] = Map([])
  match j_get_str(q, "messageId") {
    Some(s) => out.set("messageId", Json::string(s))
    None => ()
  }
  for k in ["order", "beforePosition", "beforeMessageId", "afterPosition", "afterMessageId", "senderKind"] {
    match j_get_str(q, k) {
      Some(s) => if s.length() > 0 { out.set(k, Json::string(s)) }
      None => ()
    }
  }
  for k in ["limit", "beforeSequence", "afterSequence"] {
    match j_get_str(q, k) {
      Some(s) =>
        if s.length() > 0 {
          match parse_nonneg_int_str(trim_str(s)) {
            Some(n) => out.set(k, j_num_i64(n))
            None =>
              match parse_int_prefix(s) {
                Some(n) => out.set(k, j_num_int(n))
                None => ()
              }
          }
        }
      None => ()
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("pickHistoryAttentionBlock")
pub fn pick_history_attention_block(
  before_id : String,
  after_id : String,
  tail_id : String,
) -> String {
  let b = trim_str(before_id)
  if b.length() > 0 {
    return b
  }
  let a = trim_str(after_id)
  if a.length() > 0 {
    return a
  }
  trim_str(tail_id)
}

///|
#export_name("planAnnotationCreate")
pub fn plan_annotation_create(body_text : String, uuid_fallback : String) -> RoutePlan {
  let ann = match parse_json_obj(body_text) {
    Some(o) => o
    None => return plan_err(400, "Annotation body must be valid JSON")
  }
  let ns = match j_get_str(ann, "namespace") {
    Some(s) => if s.length() > 0 { s } else { return plan_err(400, "namespace required") }
    None => return plan_err(400, "namespace required")
  }
  let target_msg = match j_get_obj(ann, "target") {
    Some(t) =>
      if j_get_str(t, "kind") == Some("message") {
        j_get_str(t, "messageId")
      } else {
        None
      }
    None => None
  }
  let message_id = match target_msg {
    Some(id) => id
    None =>
      return plan_err(
        410,
        "Channel and message-range annotations retired at Authority cutover; use a message target",
        code="legacy_annotation_target_retired",
      )
  }
  let ann_id = j_get_trimmed(ann, "id")
  let out : Map[String, Json] = Map([])
  out.set("annotationId", Json::string(if ann_id.length() > 0 { ann_id } else { uuid_fallback }))
  out.set("messageId", Json::string(message_id))
  out.set("namespace", Json::string(ns))
  out.set("payload", ann.get("payload").unwrap_or(Json::object(Map([]))))
  plan_ok_obj(out)
}

///|
#export_name("validateChannelReadAckBody")
pub fn validate_channel_read_ack_body(body_json : String) -> RoutePlan {
  let body = parse_json_obj(body_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  if j_has(body, "sequence") {
    match j_get_safe_int(body, "sequence") {
      Some(v) =>
        if v < 0L {
          return plan_err(400, "sequence must be a non-negative safe integer")
        } else {
          out.set("sequence", j_num_i64(v))
        }
      None => return plan_err(400, "sequence must be a non-negative safe integer")
    }
  }
  if j_get_bool(body, "responded") == Some(true) {
    out.set("responded", Json::boolean(true))
  }
  if j_has(body, "freshInkSeenAt") {
    match j_get_str(body, "freshInkSeenAt") {
      Some(s) => out.set("freshInkSeenAt", Json::string(s))
      None => return plan_err(400, "freshInkSeenAt must be a valid ISO timestamp")
    }
  }
  if j_has(body, "freshInkSeenBlocks") {
    match j_get_obj(body, "freshInkSeenBlocks") {
      Some(blocks) => {
        if blocks.length() > 64 {
          return plan_err(400, "freshInkSeenBlocks cannot exceed 64 entries")
        }
        let cleaned : Map[String, Json] = Map([])
        for entry in blocks {
          let (k, v) = entry
          let key = trim_str(k)
          match v {
            String(ts) =>
              if key.length() == 0 || key.length() > 300 {
                return plan_err(
                  400,
                  "freshInkSeenBlocks entries must map blockId to valid ISO timestamps",
                )
              } else {
                cleaned.set(key, Json::string(ts))
              }
            _ =>
              return plan_err(
                400,
                "freshInkSeenBlocks entries must map blockId to valid ISO timestamps",
              )
          }
        }
        out.set("freshInkSeenBlocks", Json::object(cleaned))
      }
      None => return plan_err(400, "freshInkSeenBlocks must be an object")
    }
  }
  plan_ok_obj(out)
}

///|
#export_name("planChannelReadPostAck")
pub fn plan_channel_read_post_ack(
  payload_json : String,
  channel_id : String,
  user_id : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let acked = match j_get_num(payload, "ackedSequence") {
    Some(n) => n
    None => 0.0
  }
  let notify_others = j_get_bool(payload, "advanced") == Some(true) ||
    j_get_bool(payload, "responded") == Some(true)
  let notify_viewer = notify_others ||
    j_get_bool(payload, "freshInkUpdated") == Some(true)

  let resp : Map[String, Json] = Map([])
  resp.set("ok", Json::boolean(true))
  resp.set("readSequence", Json::number(acked))
  match j_get_obj(payload, "attention") {
    Some(a) => resp.set("attention", Json::object(a))
    None => ()
  }
  match j_get_obj(payload, "freshInkReadState") {
    Some(f) => resp.set("freshInkReadState", Json::object(f))
    None => ()
  }

  let out : Map[String, Json] = Map([])
  out.set("notifyViewer", Json::boolean(notify_viewer))
  out.set("response", Json::object(resp))
  if notify_viewer {
    let mr : Map[String, Json] = Map([])
    mr.set("channelId", Json::string(channel_id))
    mr.set("subjectId", Json::string("user:" + user_id))
    mr.set("readSequence", Json::number(acked))
    mr.set("actorUserId", Json::string(user_id))
    match j_get_obj(payload, "attention") {
      Some(a) => mr.set("attention", Json::object(a))
      None => ()
    }
    match j_get_obj(payload, "freshInkReadState") {
      Some(f) => mr.set("freshInkReadState", Json::object(f))
      None => ()
    }
    if !notify_others {
      mr.set("viewerOnly", Json::boolean(true))
    }
    out.set("memberRead", Json::object(mr))
  }
  Json::object(out).stringify()
}
