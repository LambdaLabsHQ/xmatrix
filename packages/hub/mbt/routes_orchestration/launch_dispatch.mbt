///|
/// Effect-as-Data planners, rejection sanitizers, wake-prompt selectors,
/// and reuse-delivery step reducers for `packages/hub/src/registration-launch-dispatch.ts`.

///|
fn is_valid_domain_code(code : String) -> Bool {
  let len = code.length()
  if len < 3 || len > 80 {
    return false
  }
  let c0 = cu_at(code, 0)
  if c0 < 0x61 || c0 > 0x7A {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = cu_at(code, i)
    let ok = (cu >= 0x61 && cu <= 0x7A) || is_ascii_digit(cu) || cu == 0x5F
    if !ok {
      return false
    }
  }
  true
}

///|
fn sanitize_rejection_code(
  code : String,
  known_codes : Array[String],
) -> String {
  if str_array_contains(known_codes, code) || is_valid_domain_code(code) {
    code
  } else {
    "registration_launch_rejected"
  }
}

///|
#export_name("planDispatchRejectionsJson")
pub fn plan_dispatch_rejections_json(
  rejected_json : String,
  known_codes_json : String,
  has_quota_retry : Bool,
  now_iso : String,
) -> String {
  let known_codes = j_read_str_array(parse_json_opt(known_codes_json))
  let items = match parse_json_opt(rejected_json) {
    Some(Array(a)) => a
    _ => []
  }
  let record_rejected : Array[Json] = []
  let public_items : Array[Json] = []
  let quota_refusals : Array[Json] = []
  let quota_offers : Array[Json] = []

  for idx = 0; idx < items.length(); idx = idx + 1 {
    let item = j_obj(items[idx]).unwrap_or(Map([]))
    let raw_code = j_get_str(item, "code").unwrap_or("")
    let code = sanitize_rejection_code(raw_code, known_codes)
    let rec : Map[String, Json] = Map([])
    rec["sourceMention"] = item.get("sourceMention").unwrap_or(Json::string(""))
    rec["code"] = Json::string(code)
    for opt_key in ["tooOld", "offline", "machineAgents", "quotaExhausted"] {
      match item.get(opt_key) {
        Some(v) if !(v is Null) => rec[opt_key] = v
        _ => ()
      }
    }
    record_rejected.push(Json::object(rec))

    let pub_item : Map[String, Json] = Map([])
    for k, v in item {
      if k != "quotaTargets" && k != "quotaRefusedThrough" {
        pub_item[k] = v
      }
    }
    public_items.push(Json::object(pub_item))

    let refused_through = j_get_nonempty_str(item, "quotaRefusedThrough").unwrap_or(
      now_iso,
    )
    match j_get_arr(item, "quotaTargets") {
      Some(targets) if raw_code == "registration_quota_exhausted" &&
        targets.length() > 0 => {
        let sel_idx = item.get("selectionIndex").unwrap_or(Json::number(0.0))
        let qr : Map[String, Json] = Map([])
        qr["selectionIndex"] = sel_idx
        qr["registrations"] = Json::array(targets)
        qr["refusedThrough"] = Json::string(refused_through)
        quota_refusals.push(Json::object(qr))
        if !has_quota_retry {
          let qo : Map[String, Json] = Map([])
          qo["itemIndex"] = Json::number(idx.to_double())
          qo["selectionIndex"] = sel_idx
          qo["sourceMention"] = item.get("sourceMention").unwrap_or(Json::string(""))
          qo["registrations"] = Json::array(targets)
          qo["refusedThrough"] = Json::string(refused_through)
          quota_offers.push(Json::object(qo))
        }
      }
      _ => ()
    }
  }

  let out : Map[String, Json] = Map([])
  out["recordRejected"] = Json::array(record_rejected)
  out["publicItems"] = Json::array(public_items)
  out["quotaRefusals"] = Json::array(quota_refusals)
  out["quotaOffers"] = Json::array(quota_offers)
  Json::object(out).stringify()
}

///|
#export_name("buildAutoSummonTagsJson")
pub fn build_auto_summon_tags_json(selection_json : String) -> String {
  let sel = parse_json_obj_opt(selection_json).unwrap_or(Map([]))
  let tags : Map[String, Json] = Map([])
  j_set_opt_str(tags, "harness", j_get_str(sel, "harness"))
  let machine = match j_get_nonempty_str(sel, "machineName") {
    Some(s) => Some(s)
    None => j_get_nonempty_str(sel, "machineId")
  }
  j_set_opt_str(tags, "machine", machine)
  j_set_opt_str(tags, "model", j_get_nonempty_str(sel, "model"))
  j_set_opt_str(tags, "effort", j_get_nonempty_str(sel, "effort"))
  match j_get_nonempty_str(sel, "repo") {
    Some(r) => tags["repo"] = Json::string(r)
    None => j_set_opt_str(tags, "pwd", j_get_nonempty_str(sel, "pwd"))
  }
  match j_get_obj(sel, "parameters") {
    Some(p) if p.length() > 0 =>
      tags["parameters"] = Json::string(Json::object(p).stringify())
    _ => ()
  }
  Json::object(tags).stringify()
}

///|
#export_name("classifyAutoSummonPreviewError")
pub fn classify_auto_summon_preview_error(
  code : String,
  status : Int,
  prefer_fast_reply : Bool,
  has_offline : Bool,
) -> String {
  if code == "start_intent_declined" {
    return "declined"
  }
  let unavailable = code == "registration_daemon_offline" ||
    code == "registration_not_found" ||
    code == "registration_quota_exhausted" ||
    code == "registration_harness_outdated" ||
    code == "registration_harness_unavailable" ||
    code == "registration_harness_refused" ||
    code == "registration_machine_not_auto_assigned" ||
    code == "registration_model_unavailable"
  if (status == 404 || status == 409) && unavailable {
    if prefer_fast_reply && code == "registration_daemon_offline" && has_offline {
      return "defer_offline"
    }
    return "unavailable"
  }
  "rethrow"
}

///|
#export_name("planAddressedRestingWakeRejectionsJson")
pub fn plan_addressed_resting_wake_rejections_json(
  matched_pairs_json : String,
  known_codes_json : String,
) -> String {
  let known_codes = j_read_str_array(parse_json_opt(known_codes_json))
  let out : Array[Json] = []
  let seen : Map[String, Bool] = Map([])
  match parse_json_opt(matched_pairs_json) {
    Some(Array(pairs)) =>
      for item in pairs {
        let p = j_obj(item).unwrap_or(Map([]))
        let address = j_get_str(p, "address").unwrap_or("")
        if address.length() == 0 || seen.contains(address) {
          continue
        }
        seen[address] = true
        let rec : Map[String, Json] = Map([])
        rec["sourceMention"] = Json::string(address)
        rec["targetRef"] = Json::string(j_get_str(p, "targetRef").unwrap_or(""))
        rec["code"] = Json::string(
          sanitize_rejection_code(j_get_str(p, "code").unwrap_or(""), known_codes),
        )
        match j_get_arr(p, "offline") {
          Some(off) if off.length() > 0 => rec["offline"] = Json::array(off)
          _ => ()
        }
        match p.get("quotaExhausted") {
          Some(qe) if !(qe is Null) => rec["quotaExhausted"] = qe
          _ => ()
        }
        out.push(Json::object(rec))
        if out.length() >= 50 {
          break
        }
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("buildDroppedWakeModelNoteJson")
pub fn build_dropped_wake_model_note_json(
  instance_id : String,
  model : String,
  resets_at_ms : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  out["key"] = Json::string(sub_str("wake-model-dropped:" + instance_id, 0, 80))
  out["text"] = Json::string(
    "It woke on the model it last ran: the provider quota for " +
    model +
    " is used up until " +
    format_utc_yyyy_mm_dd_hh_mm(resets_at_ms) +
    " UTC.",
  )
  Json::object(out).stringify()
}

///|
#export_name("selectMachineWakePromptJson")
pub fn select_machine_wake_prompt_json(
  rows_json : String,
  instance_id : String,
  awaiting_message_id : String,
) -> String? {
  let rows = match parse_json_opt(rows_json) {
    Some(Array(a)) => a
    _ => return None
  }
  let pick_best = fn(cands : Array[Map[String, Json]]) -> String? {
    let valid : Array[(String, Double, Double, String)] = []
    for row in cands {
      let mid = match j_get_str(row, "messageId") {
        Some(s) => s
        None => continue
      }
      let raw_body = j_get_str(row, "body").unwrap_or("")
      let att_count = j_get_int(row, "attachmentCount").unwrap_or(0)
      let body = if raw_body.length() > 0 {
        raw_body
      } else if att_count > 0 {
        "[" +
        att_count.to_string() +
        " attachment" +
        (if att_count == 1 { "" } else { "s" }) +
        "]"
      } else {
        ""
      }
      if body.length() == 0 {
        continue
      }
      let seq = j_get_num(row, "sequence").unwrap_or(0.0)
      let ver = j_get_num(row, "entityVersion").unwrap_or(1.0)
      valid.push((mid, seq, ver, body))
    }
    if valid.length() == 0 {
      return None
    }
    valid.sort_by(fn(a, b) {
      if b.1 > a.1 { 1 } else if b.1 < a.1 { -1 } else { 0 }
    })
    let best = valid[0]
    let out : Map[String, Json] = Map([])
    out["messageId"] = Json::string(best.0)
    out["body"] = Json::string(best.3)
    if best.2 > 1.0 {
      out["entityVersion"] = Json::number(best.2)
    }
    Some(Json::object(out).stringify())
  }

  let live : Array[Map[String, Json]] = []
  for item in rows {
    let r = j_obj(item).unwrap_or(Map([]))
    if j_get_bool(r, "isLive").unwrap_or(false) {
      live.push(r)
    }
  }
  if awaiting_message_id.length() > 0 {
    let awaited : Array[Map[String, Json]] = []
    for r in live {
      if j_get_str(r, "messageId").unwrap_or("") == awaiting_message_id {
        awaited.push(r)
      }
    }
    match pick_best(awaited) {
      Some(res) => return Some(res)
      None => ()
    }
  }
  let eligible : Array[Map[String, Json]] = []
  for r in live {
    if j_get_str(r, "messageKind").unwrap_or("") != "xmatrix.message.text" {
      continue
    }
    let sender_kind = j_get_str(r, "senderKind").unwrap_or("")
    let sender_id = j_get_str(r, "senderId").unwrap_or("")
    if (sender_kind == "user" || sender_kind == "agent") &&
      sender_id != instance_id {
      eligible.push(r)
    } else if sender_kind == "app" &&
      j_get_bool(r, "appWakeEligible").unwrap_or(false) {
      eligible.push(r)
    }
  }
  pick_best(eligible)
}

///|
#export_name("needsHashedMessageCommandId")
pub fn needs_hashed_message_command_id(
  prefix : String,
  message_id : String,
) -> Bool {
  utf8_byte_length(prefix + ":" + message_id) > 200
}

///|
#export_name("buildLaunchCommandKey")
pub fn build_launch_command_key(
  message_id : String,
  has_source_revision : Bool,
  source_revision : Int,
) -> String {
  if has_source_revision && source_revision > 1 {
    message_id + ":v" + source_revision.to_string()
  } else {
    message_id
  }
}

///|
#export_name("extractWaitingInstancesPageJson")
pub fn extract_waiting_instances_page_json(
  rows_json : String,
  owner_user_id : String,
  limit : Int,
) -> String {
  let rows = match parse_json_opt(rows_json) {
    Some(Array(a)) => a
    _ => []
  }
  let items : Array[Json] = []
  let mut last_channel = ""
  let mut last_instance = ""
  for item in rows {
    let r = j_obj(item).unwrap_or(Map([]))
    let ch = j_get_str(r, "channel_id").unwrap_or("")
    let iid = j_get_str(r, "instance_id").unwrap_or("")
    last_channel = ch
    last_instance = iid
    let m : Map[String, Json] = Map([])
    m["channelId"] = Json::string(ch)
    m["instanceId"] = Json::string(iid)
    m["ownerUserId"] = Json::string(owner_user_id)
    j_set_opt_str(m, "awaitingMessageId", j_get_nonempty_str(r, "awaiting_message_id"))
    items.push(Json::object(m))
  }
  let out : Map[String, Json] = Map([])
  out["items"] = Json::array(items)
  out["hasMore"] = Json::boolean(rows.length() >= limit)
  if rows.length() >= limit {
    let cur : Map[String, Json] = Map([])
    cur["channelId"] = Json::string(last_channel)
    cur["instanceId"] = Json::string(last_instance)
    out["nextCursor"] = Json::object(cur)
  }
  Json::object(out).stringify()
}

///|
#export_name("buildReuseResultEntryJson")
pub fn build_reuse_result_entry_json(confirmed_reused_json : String) -> String {
  let out_items : Array[Json] = []
  match parse_json_opt(confirmed_reused_json) {
    Some(Array(items)) =>
      for item in items {
        let e = j_obj(item).unwrap_or(Map([]))
        let m : Map[String, Json] = Map([])
        m["sourceMention"] = Json::string(j_get_str(e, "sourceMention").unwrap_or(""))
        m["instanceId"] = Json::string(j_get_str(e, "instanceId").unwrap_or(""))
        m["agentName"] = Json::string(j_get_str(e, "agentName").unwrap_or(""))
        j_set_opt_str(m, "harness", j_get_nonempty_str(e, "harness"))
        let cid = match j_get_num(e, "channelInstanceId") {
          Some(n) => n.to_int64().to_string()
          None => j_get_str(e, "channelInstanceId").unwrap_or("")
        }
        m["channelInstanceId"] = Json::string(cid)
        m["mode"] = Json::string(j_get_str(e, "mode").unwrap_or(""))
        out_items.push(Json::object(m))
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out["reusedInstances"] = Json::array(out_items)
  Json::object(out).stringify()
}

///|
#export_name("planReuseFallbackStepJson")
pub fn plan_reuse_fallback_step_json(
  fallback_json : String,
  attempted_ids_json : String,
) -> String {
  let fb = parse_json_obj_opt(fallback_json).unwrap_or(Map([]))
  let attempted = j_read_str_array(parse_json_opt(attempted_ids_json))
  let prepared : Array[Json] = []
  match j_get_arr(fb, "prepared") {
    Some(arr) =>
      for item in arr {
        match j_obj(item) {
          Some(m) if j_get_str(m, "launchId") is Some(_) => prepared.push(item)
          _ => ()
        }
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  if prepared.length() > 0 {
    out["action"] = Json::string("prepared")
    out["prepared"] = Json::array(prepared)
    j_set_opt_str(out, "shardId", j_get_str(fb, "shardId"))
    return Json::object(out).stringify()
  }
  match j_get_arr(fb, "reused") {
    Some(reused) if reused.length() > 0 =>
      match j_obj(reused[0]) {
        Some(first) => {
          let iid = j_get_str(first, "instanceId").unwrap_or("")
          if iid.length() > 0 && !str_array_contains(attempted, iid) {
            out["action"] = Json::string("try_reuse")
            out["entry"] = Json::object(first)
            return Json::object(out).stringify()
          }
        }
        None => ()
      }
    _ => ()
  }
  match j_get_arr(fb, "rejected") {
    Some(rej) if rej.length() > 0 => {
      out["action"] = Json::string("rejected")
      out["rejected"] = Json::array(rej)
      return Json::object(out).stringify()
    }
    _ => ()
  }
  out["action"] = Json::string("stop")
  Json::object(out).stringify()
}

///|
#export_name("extractFirstMessageBodyJson")
pub fn extract_first_message_body_json(
  messages_json : String,
  message_id : String,
  target_sequence : Int,
) -> String? {
  match parse_json_opt(messages_json) {
    Some(Array(items)) =>
      for item in items {
        let m = j_obj(item).unwrap_or(Map([]))
        if j_get_num(m, "sequence").unwrap_or(-1.0) == target_sequence.to_double() {
          if j_get_str(m, "messageId").unwrap_or("") != message_id {
            return None
          }
          let body = match j_get_str(m, "body") {
            Some(b) => b
            None => return None
          }
          let author_kind = match j_get_obj(m, "from") {
            Some(f) if j_get_str(f, "kind").unwrap_or("") == "agent" => "agent"
            _ => "user"
          }
          let out : Map[String, Json] = Map([])
          out["body"] = Json::string(body)
          out["authorKind"] = Json::string(author_kind)
          return Some(Json::object(out).stringify())
        }
      }
    _ => ()
  }
  None
}

///|
#export_name("extractReuseEnvelopeJson")
pub fn extract_reuse_envelope_json(
  messages_json : String,
  message_id : String,
  fallback_iso : String,
) -> String? {
  match parse_json_opt(messages_json) {
    Some(Array(items)) =>
      for item in items {
        let m = j_obj(item).unwrap_or(Map([]))
        if j_get_str(m, "messageId").unwrap_or("") != message_id {
          continue
        }
        let seq = match j_get_num(m, "sequence") {
          Some(n) => n
          None => return None
        }
        let from = match j_get_obj(m, "from") {
          Some(f) => f
          None => return None
        }
        let out : Map[String, Json] = Map([])
        out["sequence"] = Json::number(seq)
        out["from"] = Json::object(from)
        out["sentAt"] = Json::string(
          j_get_str(m, "sentAt").unwrap_or(fallback_iso),
        )
        return Some(Json::object(out).stringify())
      }
    _ => ()
  }
  None
}
