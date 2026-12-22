///|
#export_name("nornDeliveryMessageId")
pub fn norn_delivery_message_id(request_ref : String, epoch : Double) -> String {
  "norn:" + request_ref + ":" + epoch.to_int64().to_string()
}

///|
#export_name("clampNornRescheduleDelayMs")
pub fn clamp_norn_reschedule_delay_ms(delay_ms : Double) -> Int32 {
  let v = if delay_ms == delay_ms { delay_ms.trunc().to_int() } else { 100 }
  if v < 100 { 100 } else if v > 300_000 { 300_000 } else { v }
}

///|
#export_name("clampNornWaitingLimit")
pub fn clamp_norn_waiting_limit(limit : Double) -> Int32 {
  let v = if limit == limit { limit.trunc().to_int() } else { 200 }
  if v < 1 { 1 } else if v > 1000 { 1000 } else { v }
}

///|
#export_name("normalizeNornPersonMention")
pub fn normalize_norn_person_mention(label : String?) -> String? {
  match label {
    None => None
    Some(raw) => {
      let trimmed = trim_js(raw)
      let mut start = 0
      while start < trimmed.length() && trimmed.code_unit_at(start).to_int() == 0x40 {
        start = start + 1
      }
      let clean = slice_str(trimmed, start, trimmed.length())
      if clean.length() == 0 {
        return None
      }
      for i = 0; i < clean.length(); i = i + 1 {
        let c = clean.code_unit_at(i).to_int()
        if is_js_ws(c) || c == 0x3A || c == 0x28 || c == 0x29 {
          return None
        }
      }
      Some("@" + clean)
    }
  }
}

///|
fn norn_opt_str(m : Map[String, Json], key : String) -> Json {
  match m.get(key) {
    Some(Null) | None => jnull()
    Some(v) => jstr(json_as_str(Some(v)))
  }
}

///|
fn norn_str_only(m : Map[String, Json], key : String) -> Json {
  match m.get(key) {
    Some(String(s)) => jstr(s)
    _ => jnull()
  }
}

///|
fn norn_branch_meta_into(row : Map[String, Json], out : Map[String, Json]) -> Unit {
  out["programChannelId"] = jstr(json_as_str(row.get("program_channel_id")))
  out["pageId"] = norn_opt_str(row, "page_id")
  out["pageName"] = norn_opt_str(row, "page_name")
  out["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
}

///|
#export_name("projectNornRequestRowsJson")
pub fn project_norn_request_rows_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for row_val in rows {
    let row = match row_val {
      Object(o) => o
      _ => continue
    }
    match row.get("request_id") {
      None | Some(Null) => continue
      _ => ()
    }
    let item : Map[String, Json] = Map([])
    item["requestId"] = jstr(json_as_str(row.get("request_id")))
    item["requestRef"] = jstr(json_as_str(row.get("request_ref")))
    item["epoch"] = jnum(json_as_num(row.get("epoch")).unwrap_or(0.0))
    item["holder"] = jstr(json_as_str(row.get("holder")))
    item["deliveryMessageId"] = jstr(json_as_str(row.get("delivery_message_id")))
    item["delivered"] = jbool(match row.get("delivered_at") {
      None | Some(Null) => false
      _ => true
    })
    item["settled"] = jbool(match row.get("settled_at") {
      None | Some(Null) => false
      _ => true
    })
    item["abandoned"] = jbool(json_get_bool(row, "abandoned"))
    item["brokeOff"] = jbool(json_get_bool(row, "broke_off"))
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("prepareNornPassWriteJson")
pub fn prepare_norn_pass_write_json(
  write_json : String,
  existing_request_ids : FixedArray[String],
) -> String {
  let write = parse_json_obj(write_json).unwrap_or(Map([]))
  let state = json_as_str(write.get("state"))
  let delegated_ids : Array[Json] = []
  let request_entries : Array[Json] = []
  let written_ids : Map[String, Bool] = Map([])
  for req_val in json_get_arr(write, "requests").unwrap_or([]) {
    let req = match req_val {
      Object(o) => o
      _ => continue
    }
    let req_id = json_as_str(req.get("requestId"))
    let req_ref = json_as_str(req.get("requestRef"))
    let epoch = json_as_num(req.get("epoch")).unwrap_or(0.0)
    written_ids[req_id] = true
    if json_get_bool(req, "delegated") {
      delegated_ids.push(jstr(req_id))
    }
    let entry : Map[String, Json] = Map([])
    entry["request_id"] = jstr(req_id)
    entry["request_ref"] = jstr(req_ref)
    entry["epoch"] = jnum(epoch)
    entry["holder"] = jstr(json_as_str(req.get("holder")))
    entry["delivery_message_id"] = jstr(norn_delivery_message_id(req_ref, epoch))
    entry["settled"] = jbool(json_get_bool(req, "settled"))
    entry["channel_id"] = norn_opt_str(req, "channelId")
    request_entries.push(jobj(entry))
  }
  let notice_entries : Array[Json] = []
  for n_val in json_get_arr(write, "notices").unwrap_or([]) {
    let n = match n_val {
      Object(o) => o
      _ => continue
    }
    let entry : Map[String, Json] = Map([])
    entry["notice_id"] = jstr(json_as_str(n.get("noticeId")))
    entry["recipient"] = jstr(json_as_str(n.get("recipient")))
    entry["body"] = jstr(json_as_str(n.get("body")))
    notice_entries.push(jobj(entry))
  }
  let mut needs_cleanup = false
  for ex_id in existing_request_ids {
    if !written_ids.contains(ex_id) {
      needs_cleanup = true
      break
    }
  }
  let waits = json_get_arr(write, "waits").unwrap_or([])
  let out : Map[String, Json] = Map([])
  out["delegatedIds"] = jarr(delegated_ids)
  out["requestEntries"] = jarr(request_entries)
  out["noticeEntries"] = jarr(notice_entries)
  out["needsDelegatorCleanup"] = jbool(needs_cleanup)
  out["waitsJson"] = if state == "running" && waits.length() > 0 {
    jstr(jarr(waits).stringify())
  } else {
    jnull()
  }
  out["stopReason"] = if state == "running" {
    norn_opt_str(write, "stopReason")
  } else {
    jnull()
  }
  jobj(out).stringify()
}

///|
fn project_norn_release_row(row : Map[String, Json]) -> Json {
  let out : Map[String, Json] = Map([])
  out["programId"] = jstr(json_as_str(row.get("program_id")))
  out["requestId"] = jstr(json_as_str(row.get("request_id")))
  out["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
  out["runId"] = norn_str_only(row, "run_id")
  out["mention"] = norn_str_only(row, "mention")
  out["holder"] = norn_str_only(row, "holder")
  out["requestRef"] = norn_str_only(row, "request_ref")
  out["deliveryMessageId"] = norn_str_only(row, "delivery_message_id")
  out["source"] = norn_str_only(row, "source")
  match row.get("reply_json") {
    Some(v) => out["reply"] = v
    None => ()
  }
  jobj(out)
}

///|
#export_name("projectNornChannelWorkJson")
pub fn project_norn_channel_work_json(input_json : String) -> String {
  let root = parse_json_obj(input_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let event_deliveries : Array[Json] = []
  for val in json_get_arr(root, "eventDeliveries").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["eventId"] = jstr(json_as_str(row.get("event_id")))
    item["payload"] = row.get("payload_json").unwrap_or(jnull())
    item["attempts"] = jnum(json_as_num(row.get("attempts")).unwrap_or(0.0))
    let running = json_get_str(row, "state") == Some("running") &&
      (match row.get("stop_reason") {
        None | Some(Null) => true
        _ => false
      })
    item["running"] = jbool(running)
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["pageId"] = norn_opt_str(row, "page_id")
    item["pageName"] = norn_opt_str(row, "page_name")
    item["authorityAllowed"] = jbool(json_get_bool(row, "authority_allowed"))
    event_deliveries.push(jobj(item))
  }
  out["eventDeliveries"] = jarr(event_deliveries)

  let closings : Array[Json] = []
  for val in json_get_arr(root, "closings").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["requestId"] = jstr(json_as_str(row.get("request_id")))
    item["holder"] = jstr(json_as_str(row.get("holder")))
    item["holderUserId"] = jstr(json_as_str(row.get("holder_user_id")))
    item["deliveryMessageId"] = jstr(json_as_str(row.get("delivery_message_id")))
    item["source"] = jstr(json_as_str(row.get("source")))
    item["reply"] = row.get("reply_json").unwrap_or(jnull())
    closings.push(jobj(item))
  }
  out["closings"] = jarr(closings)

  let notices : Array[Json] = []
  for val in json_get_arr(root, "notices").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["noticeId"] = jstr(json_as_str(row.get("notice_id")))
    item["recipient"] = jstr(json_as_str(row.get("recipient")))
    item["body"] = jstr(json_as_str(row.get("body")))
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["onPage"] = jbool(match row.get("page_id") {
      None | Some(Null) => false
      _ => true
    })
    notices.push(jobj(item))
  }
  out["notices"] = jarr(notices)

  let releases : Array[Json] = []
  for val in json_get_arr(root, "releases").unwrap_or([]) {
    match val {
      Object(o) => releases.push(project_norn_release_row(o))
      _ => ()
    }
  }
  out["releases"] = jarr(releases)

  let delegated_away : Array[Json] = []
  for val in json_get_arr(root, "delegatedAway").unwrap_or([]) {
    match val {
      Object(o) => delegated_away.push(project_norn_release_row(o))
      _ => ()
    }
  }
  out["delegatedAway"] = jarr(delegated_away)

  let passes : Array[Json] = []
  let pass_meta : Array[Json] = []
  for val in json_get_arr(root, "passes").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let pid = json_as_str(row.get("program_id"))
    passes.push(jstr(pid))
    let pm : Map[String, Json] = Map([])
    pm["programId"] = jstr(pid)
    pm["programChannelId"] = jstr(json_as_str(row.get("channel_id")))
    pm["pageId"] = norn_opt_str(row, "page_id")
    pm["pageName"] = norn_opt_str(row, "page_name")
    pm["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    pass_meta.push(jobj(pm))
  }
  out["passes"] = jarr(passes)
  out["passMeta"] = jarr(pass_meta)

  let deliveries : Array[Json] = []
  for val in json_get_arr(root, "deliveries").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["requestId"] = jstr(json_as_str(row.get("request_id")))
    item["requestRef"] = jstr(json_as_str(row.get("request_ref")))
    item["epoch"] = jnum(json_as_num(row.get("epoch")).unwrap_or(0.0))
    item["holder"] = jstr(json_as_str(row.get("holder")))
    item["deliveryMessageId"] = jstr(json_as_str(row.get("delivery_message_id")))
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["programChannelId"] = jstr(json_as_str(row.get("program_channel_id")))
    item["pageId"] = norn_opt_str(row, "page_id")
    item["pageName"] = norn_opt_str(row, "page_name")
    item["source"] = jstr(json_as_str(row.get("source")))
    item["authorMention"] = norn_str_only(row, "author_mention")
    item["onPage"] = jbool(match row.get("page_id") {
      None | Some(Null) => false
      _ => true
    })
    item["handedOn"] = jbool(json_get_bool(row, "handed_on"))
    item["withPerson"] = jbool(json_get_bool(row, "with_person"))
    item["there"] = match (json_get_str(row, "there_instance_id"), json_get_str(row, "there_mention")) {
      (Some(iid), Some(men)) => {
        let t : Map[String, Json] = Map([])
        t["instanceId"] = jstr(iid)
        t["mention"] = jstr(men)
        jobj(t)
      }
      _ => jnull()
    }
    item["addressed"] = match (json_get_str(row, "addressed_instance_id"), json_get_str(row, "addressed_mention")) {
      (Some(iid), Some(men)) => {
        let t : Map[String, Json] = Map([])
        t["instanceId"] = jstr(iid)
        t["mention"] = jstr(men)
        jobj(t)
      }
      _ => jnull()
    }
    item["delegation"] = row.get("delegation_json").unwrap_or(jnull())
    item["request"] = row.get("request_json").unwrap_or(jnull())
    deliveries.push(jobj(item))
  }
  out["deliveries"] = jarr(deliveries)

  let reports : Array[Json] = []
  for val in json_get_arr(root, "reports").unwrap_or([]) {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["state"] = jstr(json_as_str(row.get("state")))
    match json_get_str(row, "harness_source") {
      Some(hs) => {
        item["harnessSource"] = jstr(hs)
        match row.get("harness_answers") {
          Some(Null) | None => ()
          Some(ha) => item["harnessAnswers"] = ha
        }
      }
      None => ()
    }
    item["authorMention"] = norn_str_only(row, "author_mention")
    item["onPage"] = jbool(match row.get("page_id") {
      None | Some(Null) => false
      _ => true
    })
    item["authorInstanceId"] = norn_str_only(row, "author_instance_id")
    item["name"] = norn_str_only(row, "page_name")
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["ended"] = row.get("ended_json").unwrap_or(jnull())
    item["requests"] = row.get("requests_json").unwrap_or(jnull())
    let app_refs : Array[Json] = []
    for r in json_get_arr(row, "app_refs_json").unwrap_or([]) {
      match r {
        String(s) => app_refs.push(jstr(s))
        _ => ()
      }
    }
    item["appRefs"] = jarr(app_refs)
    item["authorityName"] = norn_str_only(row, "authority_name")
    let people : Array[Json] = []
    for p in json_get_arr(row, "people_json").unwrap_or([]) {
      match p {
        Object(po) =>
          match (json_get_str(po, "userId"), json_get_str(po, "name")) {
            (Some(uid), Some(nm)) => {
              let pe : Map[String, Json] = Map([])
              pe["userId"] = jstr(uid)
              pe["name"] = jstr(nm)
              people.push(jobj(pe))
            }
            _ => ()
          }
        _ => ()
      }
    }
    item["people"] = jarr(people)
    reports.push(jobj(item))
  }
  out["reports"] = jarr(reports)
  jobj(out).stringify()
}

///|
#export_name("projectNornHeldRequestJson")
pub fn project_norn_held_request_json(
  row_json : String,
  has_row : Bool,
) -> JsonGateResult {
  if !has_row {
    return jgate_err("norn_request_unavailable", 404, "No such request")
  }
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return jgate_err("norn_request_unavailable", 404, "No such request")
  }
  if !json_get_bool(row, "held") {
    return jgate_err(
      "norn_request_not_held",
      403,
      "This request is not yours to answer",
    )
  }
  match row.get("settled_at") {
    None | Some(Null) => ()
    _ =>
      return jgate_err(
        "norn_request_ended",
        409,
        "The request has already ended",
      )
  }
  let out : Map[String, Json] = Map([])
  out["programId"] = jstr(json_as_str(row.get("program_id")))
  out["requestId"] = jstr(json_as_str(row.get("request_id")))
  out["epoch"] = jnum(json_as_num(row.get("epoch")).unwrap_or(0.0))
  out["holder"] = jstr(json_as_str(row.get("holder")))
  out["deliveryMessageId"] = jstr(json_as_str(row.get("delivery_message_id")))
  out["source"] = jstr(json_as_str(row.get("source")))
  out["startedFor"] = jbool(json_get_bool(row, "started_for"))
  norn_branch_meta_into(row, out)
  jgate_ok(jobj(out).stringify())
}

///|
fn collapse_ws_slice_120(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=if len < 120 { len } else { 120 })
  let mut in_ws = true
  let mut out_len = 0
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if !in_ws {
        in_ws = true
      }
    } else {
      if in_ws && out_len > 0 {
        if out_len >= 120 {
          break
        }
        buf.write_char(' ')
        out_len = out_len + 1
      }
      if out_len >= 120 {
        break
      }
      in_ws = false
      buf.write_string(slice_str(s, i, i + 1))
      out_len = out_len + 1
    }
  }
  buf.to_string()
}

///|
#export_name("groupNornOpenQuestionCardsJson")
pub fn group_norn_open_question_cards_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let by_asker : Map[String, Array[Json]] = Map([])
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let asker = match json_get_nonempty_trimmed(row, "asker_instance_id") {
      Some(s) => s
      None => continue
    }
    let req_ref = match json_get_nonempty_trimmed(row, "request_ref") {
      Some(s) => s
      None => continue
    }
    let list = match by_asker.get(asker) {
      Some(arr) => arr
      None => {
        let arr : Array[Json] = []
        by_asker[asker] = arr
        arr
      }
    }
    if list.length() < 5 {
      let item : Map[String, Json] = Map([])
      item["requestRef"] = jstr(req_ref)
      item["text"] = jstr(collapse_ws_slice_120(json_as_str(row.get("text"))))
      list.push(jobj(item))
    }
  }
  let out : Map[String, Json] = Map([])
  for k, v in by_asker {
    out[k] = jarr(v)
  }
  jobj(out).stringify()
}

///|
#export_name("prepareNornEventDeliveriesEnqueueJson")
pub fn prepare_norn_event_deliveries_enqueue_json(
  deliveries_json : String,
) -> String {
  let rows = parse_json_arr(deliveries_json).unwrap_or([])
  let out : Array[Json] = []
  let cap = if rows.length() > 200 { 200 } else { rows.length() }
  for i = 0; i < cap; i = i + 1 {
    let row = match rows[i] {
      Object(o) => o
      _ => continue
    }
    let entry : Map[String, Json] = Map([])
    entry["space_id"] = jstr(json_as_str(row.get("spaceId")))
    entry["channel_id"] = jstr(json_as_str(row.get("channelId")))
    entry["program_id"] = jstr(json_as_str(row.get("programId")))
    entry["event_id"] = jstr(json_as_str(row.get("eventId")))
    entry["payload_json"] = row.get("payload").unwrap_or(jnull())
    out.push(jobj(entry))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornHoldingProgramsJson")
pub fn project_norn_holding_programs_json(
  rows_json : String,
  source_prefix : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let hold_kinds : Array[Json] = []
    for w in json_get_arr(row, "waits_json").unwrap_or([]) {
      match w {
        Object(wo) =>
          if json_get_str(wo, "type") == Some("hold") {
            match json_get_str(wo, "kind") {
              Some(k) =>
                if str_starts_with(k, source_prefix) {
                  hold_kinds.push(jstr(k))
                }
              None => ()
            }
          }
        _ => ()
      }
    }
    let item : Map[String, Json] = Map([])
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["pageId"] = norn_opt_str(row, "page_id")
    item["pageName"] = norn_opt_str(row, "page_name")
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["holdKinds"] = jarr(hold_kinds)
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornPageProgramsJson")
pub fn project_norn_page_programs_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["name"] = jstr(json_as_str(row.get("page_name")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["source"] = jstr(json_as_str(row.get("source")))
    item["state"] = jstr(json_as_str(row.get("state")))
    item["stopReason"] = norn_opt_str(row, "stop_reason")
    item["retiredFromPageAt"] = norn_opt_str(row, "retired_from_page_at")
    item["runs"] = jnum(json_as_num(row.get("runs")).unwrap_or(0.0))
    item["ledger"] = row.get("ledger_json").unwrap_or(jnull())
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornWaitingProgramsJson")
pub fn project_norn_waiting_programs_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["pageId"] = norn_opt_str(row, "page_id")
    item["pageName"] = norn_opt_str(row, "page_name")
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["waits"] = match row.get("waits_json") {
      Some(Array(a)) => jarr(a)
      _ => jarr([])
    }
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornRetirablePageProgramsJson")
pub fn project_norn_retirable_page_programs_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["pageId"] = jstr(json_as_str(row.get("page_id")))
    item["pageName"] = jstr(json_as_str(row.get("page_name")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["source"] = jstr(json_as_str(row.get("source")))
    item["authorityUserId"] = jstr(json_as_str(row.get("authority_user_id")))
    item["updatedAt"] = jstr(json_as_str(row.get("updated_at")))
    item["stopReason"] = norn_opt_str(row, "stop_reason")
    item["endedError"] = norn_opt_str(row, "ended_error")
    item["governance"] = jbool(json_get_bool(row, "is_governance"))
    item["agentSuggestOnly"] = jbool(json_get_bool(row, "agent_suggest_only"))
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornPersonRequestsJson")
pub fn project_norn_person_requests_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["requestRef"] = jstr(json_as_str(row.get("request_ref")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["deliveryMessageId"] = jstr(json_as_str(row.get("delivery_message_id")))
    item["deliveredAt"] = jstr(json_as_str(row.get("delivered_at")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["pageId"] = norn_str_only(row, "page_id")
    item["pageName"] = norn_str_only(row, "page_name")
    item["source"] = jstr(json_as_str(row.get("source")))
    item["authorMention"] = norn_str_only(row, "author_mention")
    item["request"] = row.get("request_json").unwrap_or(jnull())
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectNornOpenRequestsJson")
pub fn project_norn_open_requests_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let held = json_get_bool(row, "held")
    let asked = json_get_bool(row, "asked")
    if !held && !asked {
      continue
    }
    let item : Map[String, Json] = Map([])
    item["requestRef"] = jstr(json_as_str(row.get("request_ref")))
    item["holder"] = jstr(json_as_str(row.get("holder")))
    item["programId"] = jstr(json_as_str(row.get("program_id")))
    item["text"] = jstr(json_as_str(row.get("text")))
    item["by"] = norn_opt_str(row, "by_iso")
    item["held"] = jbool(held)
    item["asked"] = jbool(asked)
    out.push(jobj(item))
  }
  jarr(out).stringify()
}
