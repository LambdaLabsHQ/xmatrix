///|
/// Effect-as-Data planners for `norn-host.ts`:
/// - Diagnostic formatting & fenced block tag formatting
/// - Running Norn block edit-guard planning
/// - Question option normalization & answer classification
/// - `nornPasses` undeliverable-reason classification
/// - `nornStep` v2->v3 eligibility, draining classification, and write/wake finalization

///|
#export_name("nornFormatDiagnosticsStr")
pub fn norn_format_diagnostics_str(prefix : String, diagnostics_json : String) -> String {
  let arr = match parse_json_arr(diagnostics_json) {
    Some(a) => a
    None => return ""
  }
  let lines : Array[String] = []
  for item in arr {
    if lines.length() >= 20 {
      break
    }
    match item {
      Json::Object(d) => {
        let sev = json_str_opt(d, "severity").unwrap_or("error")
        if sev != "error" {
          continue
        }
        let msg = json_str_opt(d, "message").unwrap_or("")
        let (line, col) = match json_obj_opt(d, "span") {
          Some(sp) =>
            match json_obj_opt(sp, "start") {
              Some(st) => (
                json_num_opt(st, "line").unwrap_or(0.0).to_int(),
                json_num_opt(st, "column").unwrap_or(0.0).to_int(),
              )
              None => (0, 0)
            }
          None => (0, 0)
        }
        lines.push(line.to_string() + ":" + col.to_string() + " " + msg)
      }
      _ => ()
    }
  }
  if lines.length() == 0 {
    return ""
  }
  let buf = StringBuilder()
  if prefix.length() > 0 {
    buf.write_string(prefix)
  }
  for i = 0; i < lines.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('\n')
    }
    buf.write_string(lines[i])
  }
  buf.to_string()
}

///|
#export_name("nornBlockTagStr")
pub fn norn_block_tag_str(
  kind : String,
  name : String,
  has_edition : Bool,
  edition : String,
) -> String {
  if has_edition {
    "```norn " + edition + " " + kind + " " + name
  } else {
    "```norn " + kind + " " + name
  }
}

///|
#export_name("nornGuardRunningBlocksPlanJson")
pub fn norn_guard_running_blocks_plan_json(
  current_blocks_json : String,
  target_blocks_json : String,
  running_names_json : String,
  remove_names_json : String,
  libs_changed : Bool,
) -> String {
  let current_blocks : Map[String, Map[String, Json]] = Map([])
  match parse_json_arr(current_blocks_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(b) => {
            let n = json_str_opt(b, "name").unwrap_or("")
            if n.length() > 0 && !current_blocks.contains(n) {
              current_blocks[n] = b
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let target_blocks : Map[String, Map[String, Json]] = Map([])
  match parse_json_arr(target_blocks_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(b) => {
            let n = json_str_opt(b, "name").unwrap_or("")
            if n.length() > 0 && !target_blocks.contains(n) {
              target_blocks[n] = b
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let remove_set : Map[String, Bool] = Map([])
  match parse_json_arr(remove_names_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => remove_set[s] = true
          _ => ()
        }
      }
    None => ()
  }
  let steps : Array[Json] = []
  let seen : Map[String, Bool] = Map([])
  match parse_json_arr(running_names_json) {
    Some(arr) =>
      for item in arr {
        let name = match item {
          Json::String(s) => s
          _ => continue
        }
        if seen.contains(name) {
          continue
        }
        seen[name] = true
        let before = match current_blocks.get(name) {
          Some(b) => b
          None => continue
        }
        let after = match target_blocks.get(name) {
          Some(a) => a
          None => {
            if !remove_set.contains(name) {
              let v : Map[String, Json] = Map([])
              v["kind"] = j_str("violation")
              v["name"] = j_str(name)
              v["reason"] = j_str("removed")
              v["detail"] = j_str("Running program `" + name + "` would be removed from the page.")
              steps.push(j_obj(v))
            }
            continue
          }
        }
        let before_prob = json_str_opt(before, "problem")
        let after_prob = json_str_opt(after, "problem")
        match after_prob {
          Some(ap) => {
            let unsupported_ed = json_bool_or(after, "unsupportedEdition", false)
            if !unsupported_ed && before_prob is None {
              let v : Map[String, Json] = Map([])
              v["kind"] = j_str("violation")
              v["name"] = j_str(name)
              v["reason"] = j_str("broken")
              v["detail"] = j_str(ap)
              steps.push(j_obj(v))
            }
            continue
          }
          None => ()
        }
        let b_src = json_str_opt(before, "source").unwrap_or("")
        let a_src = json_str_opt(after, "source").unwrap_or("")
        if a_src == b_src && !libs_changed {
          continue
        }
        let c : Map[String, Json] = Map([])
        c["kind"] = j_str("check")
        c["name"] = j_str(name)
        c["beforeSource"] = j_str(b_src)
        c["afterSource"] = j_str(a_src)
        match before_prob {
          Some(bp) => c["beforeProblem"] = j_str(bp)
          None => ()
        }
        steps.push(j_obj(c))
      }
    None => ()
  }
  to_json_str(j_arr(steps))
}

///|
#export_name("nornNormalizeOptionObjJson")
pub fn norn_normalize_option_obj_json(item_json : String) -> String {
  let item = match parse_json_obj(item_json) {
    Some(o) => o
    None => return "null"
  }
  let raw_label = json_str_opt(item, "label").unwrap_or("")
  let raw_value = json_str_opt(item, "value").unwrap_or("")
  if trim_js(raw_label).length() == 0 && trim_js(raw_value).length() == 0 {
    return "null"
  }
  let val = trim_js(if raw_value.length() > 0 { raw_value } else { raw_label })
  let lbl = trim_js(if raw_label.length() > 0 { raw_label } else { raw_value })
  let out : Map[String, Json] = Map([])
  out["value"] = j_str(val)
  out["label"] = j_str(lbl)
  match json_nonempty_str(item, "description") {
    Some(d) => out["description"] = j_str(d)
    None => ()
  }
  match json_nonempty_str(item, "preview") {
    Some(p) => out["preview"] = j_str(p)
    None => ()
  }
  if json_bool_or(item, "recommended", false) {
    out["recommended"] = j_bool(true)
  }
  let mut has_paren = false
  for i = 0; i < raw_value.length(); i = i + 1 {
    if raw_value.code_unit_at(i).to_int() == 0x28 {
      has_paren = true
      break
    }
  }
  if json_bool_or(item, "takesWords", false) || has_paren {
    out["takesWords"] = j_bool(true)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("nornClassifyReadAnswer")
pub fn norn_classify_read_answer(
  verb : String,
  has_form : Bool,
  form_kind : String,
  form_name : String,
  form_def_kind : String,
  has_eval_value : Bool,
  eval_value_type : String,
) -> String {
  let is_host_rep = !has_form || (form_kind == "named" && form_def_kind == "host")
  if verb == "run" && is_host_rep {
    return "host_record"
  }
  let wants_text = verb == "ask" ||
    (verb == "run" && (form_kind == "any" || (form_kind == "base" && form_name == "string")))
  if wants_text {
    if has_eval_value && eval_value_type == "string" {
      "use_eval"
    } else {
      "wrap_text"
    }
  } else if has_eval_value {
    "use_eval"
  } else {
    "refusal"
  }
}

///|
#export_name("nornPassesUndeliverableReason")
pub fn norn_passes_undeliverable_reason(
  deliverable_ok : Bool,
  holder : String,
  is_app : Bool,
  has_app_refusal : Bool,
  app_refusal : String,
  is_person : Bool,
  cond_count : Int,
  has_cond_refusal : Bool,
  cond_refusal : String,
  delivery_bytes : Int,
  max_bytes : Int,
) -> String {
  if !deliverable_ok {
    "This host cannot deliver a request to " + holder + " yet"
  } else if is_app {
    if has_app_refusal { app_refusal } else { "" }
  } else if is_person && cond_count > 0 {
    holder + " is a person: conditions such as ~repo apply to an Agent"
  } else if has_cond_refusal {
    cond_refusal
  } else if delivery_bytes > max_bytes {
    "The request is too large to deliver in one message"
  } else {
    ""
  }
}

///|
#export_name("nornStepPlanDrainingJson")
pub fn norn_step_plan_draining_json(
  requests_json : String,
  delivered_ids_json : String,
  delegated_ids_json : String,
) -> String {
  let delivered : Map[String, Bool] = Map([])
  match parse_json_arr(delivered_ids_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => delivered[s] = true
          _ => ()
        }
      }
    None => ()
  }
  let delegated : Map[String, Bool] = Map([])
  match parse_json_arr(delegated_ids_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => delegated[s] = true
          _ => ()
        }
      }
    None => ()
  }
  let cancel_ids : Array[Json] = []
  let mut in_flight_count = 0
  let mut has_next_due = false
  let mut next_due = 0.0
  match parse_json_arr(requests_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(req) => {
            if json_bool_or(req, "hasReply", false) || json_str_opt(req, "verb").unwrap_or("") == "spawn" {
              continue
            }
            let id = json_str_opt(req, "id").unwrap_or("")
            let is_app = json_bool_or(req, "isApp", false)
            let verb = json_str_opt(req, "verb").unwrap_or("")
            let was_delegated = json_bool_or(req, "hasDelegatedBy", false) || delegated.contains(id)
            let was_delivered = delivered.contains(id)
            if (is_app && verb == "prepare") || (!was_delivered && !was_delegated) {
              cancel_ids.push(j_str(id))
            } else {
              in_flight_count = in_flight_count + 1
              match json_num_opt(req, "by") {
                Some(b) =>
                  if !has_next_due || b < next_due {
                    has_next_due = true
                    next_due = b
                  }
                None => ()
              }
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["cancelIds"] = j_arr(cancel_ids)
  out["inFlightCount"] = j_int(in_flight_count)
  out["hasNextDue"] = j_bool(has_next_due)
  if has_next_due {
    out["nextDue"] = j_num(next_due)
  }
  to_json_str(j_obj(out))
}

///|
#export_name("nornStepFinalizeWriteJson")
pub fn norn_step_finalize_write_json(
  status : String,
  channel_id : String,
  requests_json : String,
  prev_requests_json : String,
  request_branches_json : String,
  branch_meta_json : String,
  active_branch_ids_json : String,
  said_count : Int,
) -> String {
  let prev_map : Map[String, Map[String, Json]] = Map([])
  match parse_json_arr(prev_requests_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(p) => {
            let rid = json_str_opt(p, "requestId").unwrap_or("")
            if rid.length() > 0 {
              prev_map[rid] = p
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let req_branches = parse_json_obj(request_branches_json).unwrap_or(Map([]))
  let branch_meta = parse_json_obj(branch_meta_json).unwrap_or(Map([]))
  let indexed : Array[Json] = []
  let wake_seen : Map[String, Bool] = Map([])
  let wake_channels : Array[Json] = []
  let add_wake = fn(ch : String) {
    if ch.length() > 0 && !wake_seen.contains(ch) {
      wake_seen[ch] = true
      wake_channels.push(j_str(ch))
    }
  }
  if status != "running" || said_count > 0 {
    add_wake(channel_id)
  }
  match parse_json_arr(requests_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(r) => {
            if json_str_opt(r, "verb").unwrap_or("") == "spawn" {
              continue
            }
            let rid = json_str_opt(r, "id").unwrap_or("")
            let settled = json_bool_or(r, "settled", false)
            let prev = prev_map.get(rid)
            if prev is None && settled {
              continue
            }
            let b_key = json_str_opt(req_branches, rid).unwrap_or("")
            let b_channel = if b_key.length() > 0 {
              match json_obj_opt(branch_meta, b_key) {
                Some(bm) => json_str_opt(bm, "channelId").unwrap_or("")
                None => ""
              }
            } else {
              ""
            }
            let epoch = json_num_opt(r, "epoch").unwrap_or(0.0)
            let entry : Map[String, Json] = Map([])
            entry["requestId"] = j_str(rid)
            match prev {
              Some(p) =>
                match json_str_opt(p, "requestRef") {
                  Some(rf) => entry["requestRef"] = j_str(rf)
                  None => ()
                }
              None => ()
            }
            entry["epoch"] = j_num(epoch)
            entry["holder"] = j_str(json_str_opt(r, "holder").unwrap_or(""))
            entry["settled"] = j_bool(settled)
            entry["delegated"] = j_bool(json_bool_or(r, "delegated", false))
            if b_channel.length() > 0 {
              entry["channelId"] = j_str(b_channel)
            }
            indexed.push(j_obj(entry))
            let target_ch = if b_channel.length() > 0 { b_channel } else { channel_id }
            let should_wake = match prev {
              None => true
              Some(p) =>
                json_num_opt(p, "epoch").unwrap_or(-1.0) != epoch ||
                json_bool_or(p, "settled", false) != settled ||
                (!settled && !json_bool_or(p, "delivered", false))
            }
            if should_wake {
              add_wake(target_ch)
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  let active_ids : Map[String, Bool] = Map([])
  match parse_json_arr(active_branch_ids_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::String(s) => active_ids[s] = true
          _ => ()
        }
      }
    None => ()
  }
  let extra_branches : Array[Json] = []
  branch_meta.each(fn(_k, v) {
    match v {
      Json::Object(bm) => {
        let ch = json_str_opt(bm, "channelId").unwrap_or("")
        if wake_seen.contains(ch) && !active_ids.contains(ch) {
          active_ids[ch] = true
          let b : Map[String, Json] = Map([])
          b["key"] = j_str(json_str_opt(bm, "key").unwrap_or(""))
          b["label"] = j_str(json_str_opt(bm, "label").unwrap_or(""))
          b["scope"] = j_str(json_str_opt(bm, "scope").unwrap_or(""))
          b["channelId"] = j_str(ch)
          extra_branches.push(j_obj(b))
        }
      }
      _ => ()
    }
  })
  let out : Map[String, Json] = Map([])
  out["indexedRequests"] = j_arr(indexed)
  out["wakeChannels"] = j_arr(wake_channels)
  out["extraBranches"] = j_arr(extra_branches)
  to_json_str(j_obj(out))
}
