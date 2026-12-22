///|
const OVERVIEW_WEEK_MS : Double = 604800000.0

///|
const BRIEFING_DISCUSSION_MAX_PAGES : Int = 3

///|
#export_name("overviewIsVirtualPageId")
pub fn overview_is_virtual_page_id(page_id : String?) -> Bool {
  match page_id {
    Some("overview") | Some("dream") => true
    _ => false
  }
}

///|
#export_name("overviewResultKey")
pub fn overview_result_key(page_id : String, revision : Int) -> String {
  page_id + ":" + revision.to_string()
}

///|
#export_name("overviewListsIndicesJson")
pub fn overview_lists_indices_json(
  results_json : String,
  handled_json : String,
) -> String {
  let handled_map : Map[String, String?] = Map([])
  match parse_sentinel_root(handled_json) {
    Some(Array(items)) =>
      for item in items {
        match as_plain_obj(item) {
          Some(obj) => {
            let pid = obj_get_str(obj, "pageId").unwrap_or("")
            let rev = obj_get_num(obj, "revision").unwrap_or(0.0).to_int()
            let conv = match obj_get_str(obj, "conversationId") {
              Some(c) if c.length() > 0 => Some(c)
              _ => None
            }
            handled_map.set(overview_result_key(pid, rev), conv)
          }
          None => ()
        }
      }
    _ => ()
  }
  let problem_indices : Array[Json] = []
  let moving : Array[Json] = []
  match parse_sentinel_root(results_json) {
    Some(Array(results)) =>
      for i = 0; i < results.length(); i = i + 1 {
        match as_plain_obj(results[i]) {
          Some(obj) => {
            if obj_get_str(obj, "kind").unwrap_or("") != "problem" {
              continue
            }
            let pid = obj_get_str(obj, "pageId").unwrap_or("")
            let rev = obj_get_num(obj, "revision").unwrap_or(0.0).to_int()
            let key = overview_result_key(pid, rev)
            match handled_map.get(key) {
              None => problem_indices.push(Json::number(i.to_double()))
              Some(Some(conv_id)) => {
                let entry : Map[String, Json] = Map([])
                entry.set("index", Json::number(i.to_double()))
                entry.set("conversationId", Json::string(conv_id))
                moving.push(Json::object(entry))
              }
              Some(None) => ()
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("problemIndices", Json::array(problem_indices))
  out.set("moving", Json::array(moving))
  Json::object(out).stringify()
}

///|
#export_name("overviewChangesIndicesJson")
pub fn overview_changes_indices_json(
  updated_at_ms : FixedArray[Double],
  has_seen : Bool,
  seen_ms : Double,
  now_ms : Double,
) -> String {
  let from = now_ms - OVERVIEW_WEEK_MS
  let entries : Array[(Int, Double, Bool)] = []
  for i = 0; i < updated_at_ms.length(); i = i + 1 {
    let t = updated_at_ms[i]
    if is_finite_double(t) && t > from {
      let fresh = if has_seen && is_finite_double(seen_ms) {
        t > seen_ms
      } else {
        true
      }
      entries.push((i, t, fresh))
    }
  }
  // Stable descending sort by timestamp
  for i = 1; i < entries.length(); i = i + 1 {
    let key = entries[i]
    let mut j = i - 1
    while j >= 0 && entries[j].1 < key.1 {
      entries[j + 1] = entries[j]
      j = j - 1
    }
    entries[j + 1] = key
  }
  let out : Array[Json] = []
  for entry in entries {
    let m : Map[String, Json] = Map([])
    m.set("index", Json::number(entry.0.to_double()))
    m.set("fresh", Json::boolean(entry.2))
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
#export_name("overviewSeenThroughIndex")
pub fn overview_seen_through_index(
  has_seen : Bool,
  seen_ms : Double,
  created_at_ms : FixedArray[Double],
) -> Int {
  let mut has_newest = has_seen && is_finite_double(seen_ms)
  let mut newest = if has_newest { seen_ms } else { 0.0 }
  let mut best_idx = -1
  for i = 0; i < created_at_ms.length(); i = i + 1 {
    let at = created_at_ms[i]
    if is_finite_double(at) && (!has_newest || at > newest) {
      has_newest = true
      newest = at
      best_idx = i
    }
  }
  best_idx
}

///|
#export_name("overviewNeedsByAgeIndicesJson")
pub fn overview_needs_by_age_indices_json(
  at_ms : FixedArray[Double],
  now_ms : Double,
) -> String {
  let from = now_ms - OVERVIEW_WEEK_MS
  let recent : Array[Json] = []
  let older : Array[Json] = []
  for i = 0; i < at_ms.length(); i = i + 1 {
    let t = at_ms[i]
    if is_finite_double(t) && t <= from {
      older.push(Json::number(i.to_double()))
    } else {
      recent.push(Json::number(i.to_double()))
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("recent", Json::array(recent))
  out.set("older", Json::array(older))
  Json::object(out).stringify()
}

///|
#export_name("overviewKeptOrderJson")
pub fn overview_kept_order_json(
  current_keys : FixedArray[String],
  handled_keys : FixedArray[String],
  handled_afters : FixedArray[String?],
) -> String {
  // Each slot is (key, is_current, idx)
  let kept : Array[(String, Bool, Int)] = []
  for i = 0; i < current_keys.length(); i = i + 1 {
    kept.push((current_keys[i], true, i))
  }
  let hn = if handled_keys.length() < handled_afters.length() {
    handled_keys.length()
  } else {
    handled_afters.length()
  }
  for h = 0; h < hn; h = h + 1 {
    let key = handled_keys[h]
    let mut exists = false
    for entry in kept {
      if entry.0 == key {
        exists = true
        break
      }
    }
    if exists {
      continue
    }
    let insert_pos = match handled_afters[h] {
      None => 0
      Some(after_key) => {
        let mut found = -1
        for k = 0; k < kept.length(); k = k + 1 {
          if kept[k].0 == after_key {
            found = k
            break
          }
        }
        found + 1
      }
    }
    kept.insert(insert_pos, (key, false, h))
  }
  let out : Array[Json] = []
  for entry in kept {
    let m : Map[String, Json] = Map([])
    m.set("source", Json::string(if entry.1 { "current" } else { "handled" }))
    m.set("index", Json::number(entry.2.to_double()))
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
#export_name("overviewNeedsOrderJson")
pub fn overview_needs_order_json(
  request_refs : FixedArray[String],
  request_ats : FixedArray[String],
  request_ms : FixedArray[Double],
  wait_ids : FixedArray[String],
  wait_ats : FixedArray[String],
  wait_ms : FixedArray[Double],
) -> String {
  // (is_request, index, key, at, time_ms)
  let needs : Array[(Bool, Int, String, String, Double)] = []
  for i = 0; i < request_refs.length(); i = i + 1 {
    let t = if i < request_ms.length() && is_finite_double(request_ms[i]) {
      request_ms[i]
    } else {
      0.0
    }
    let at_str = if i < request_ats.length() { request_ats[i] } else { "" }
    needs.push((true, i, "request:" + request_refs[i], at_str, t))
  }
  for i = 0; i < wait_ids.length(); i = i + 1 {
    let t = if i < wait_ms.length() && is_finite_double(wait_ms[i]) {
      wait_ms[i]
    } else {
      0.0
    }
    let at_str = if i < wait_ats.length() { wait_ats[i] } else { "" }
    needs.push((false, i, "wait:" + wait_ids[i], at_str, t))
  }
  // Stable descending sort by time_ms
  for i = 1; i < needs.length(); i = i + 1 {
    let key = needs[i]
    let mut j = i - 1
    while j >= 0 && needs[j].4 < key.4 {
      needs[j + 1] = needs[j]
      j = j - 1
    }
    needs[j + 1] = key
  }
  let out : Array[Json] = []
  for entry in needs {
    let m : Map[String, Json] = Map([])
    m.set("kind", Json::string(if entry.0 { "request" } else { "wait" }))
    m.set("index", Json::number(entry.1.to_double()))
    m.set("key", Json::string(entry.2))
    m.set("at", Json::string(entry.3))
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
#export_name("overviewWaitsIndicesJson")
pub fn overview_waits_indices_json(
  channels_json : String,
  requests_json : String,
) -> String {
  let reqs_by_channel : Map[String, Array[String]] = Map([])
  match parse_sentinel_root(requests_json) {
    Some(Array(reqs)) =>
      for req in reqs {
        match as_plain_obj(req) {
          Some(obj) => {
            let cid = obj_get_str(obj, "channelId").unwrap_or("")
            let mid = obj_get_str(obj, "messageId").unwrap_or("")
            let arr = match reqs_by_channel.get(cid) {
              Some(existing) => existing
              None => {
                let fresh : Array[String] = []
                reqs_by_channel.set(cid, fresh)
                fresh
              }
            }
            arr.push(mid)
          }
          None => ()
        }
      }
    _ => ()
  }
  let out : Array[Json] = []
  match parse_sentinel_root(channels_json) {
    Some(Array(channels)) =>
      for i = 0; i < channels.length(); i = i + 1 {
        match as_plain_obj(channels[i]) {
          Some(ch) => {
            let cid = obj_get_str(ch, "id").unwrap_or("")
            let attn = obj_get_obj(ch, "attention")
            let waiting = match attn {
              Some(a) => obj_get_num(a, "unreadAttentionCount").unwrap_or(0.0)
              None => 0.0
            }
            if waiting <= 0.0 {
              continue
            }
            let last_msg_id = match attn {
              Some(a) => obj_get_str(a, "lastMessageId")
              None => None
            }
            let cards = reqs_by_channel.get(cid)
            let keep = match cards {
              None => true
              Some(arr) => {
                if waiting > arr.length().to_double() {
                  true
                } else {
                  let mut matched_last = false
                  match last_msg_id {
                    Some(lmid) =>
                      for m in arr {
                        if m == lmid {
                          matched_last = true
                          break
                        }
                      }
                    None => ()
                  }
                  !matched_last
                }
              }
            }
            if keep {
              out.push(Json::number(i.to_double()))
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("overviewAttentionKeyJson")
pub fn overview_attention_key_json(channels_json : String) -> String {
  let parts : Array[String] = []
  match parse_sentinel_root(channels_json) {
    Some(Array(channels)) =>
      for ch in channels {
        match as_plain_obj(ch) {
          Some(obj) =>
            match obj_get_obj(obj, "attention") {
              Some(attn) => {
                let count = obj_get_num(attn, "unreadAttentionCount").unwrap_or(
                  0.0,
                )
                if count > 0.0 {
                  let cid = obj_get_str(obj, "id").unwrap_or("")
                  let lmid = obj_get_str(attn, "lastMessageId").unwrap_or("")
                  parts.push(
                    cid + ":" + format_num_clean(count) + ":" + lmid,
                  )
                }
              }
              None => ()
            }
          None => ()
        }
      }
    _ => ()
  }
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('|')
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
#export_name("overviewDigestSignalsJson")
pub fn overview_digest_signals_json(
  input_json : String,
  limit : Int,
) -> String {
  let signals : Array[Json] = []
  let push_signal = fn(kind : String, key : String, text : String) -> Unit {
    let clean = trim_js(text)
    if clean.length() == 0 || signals.length() >= limit {
      return
    }
    let m : Map[String, Json] = Map([])
    m.set("key", Json::string(key))
    m.set("kind", Json::string(kind))
    m.set("text", Json::string(clean))
    signals.push(Json::object(m))
  }
  match parse_sentinel_root(input_json) {
    Some(root) =>
      match as_plain_obj(root) {
        Some(obj) => {
          match obj_get_arr(obj, "problems") {
            Some(problems) =>
              for p in problems {
                match as_plain_obj(p) {
                  Some(po) => {
                    let pid = obj_get_str(po, "pageId").unwrap_or("")
                    let rev = obj_get_num(po, "revision").unwrap_or(0.0).to_int()
                    let text = obj_get_str(po, "text").unwrap_or("")
                    push_signal(
                      "problem",
                      "problem:" + overview_result_key(pid, rev),
                      text,
                    )
                  }
                  None => ()
                }
              }
            None => ()
          }
          match obj_get_arr(obj, "needs") {
            Some(needs) =>
              for n in needs {
                match as_plain_obj(n) {
                  Some(no) =>
                    push_signal(
                      "need",
                      obj_get_str(no, "key").unwrap_or(""),
                      obj_get_str(no, "text").unwrap_or(""),
                    )
                  None => ()
                }
              }
            None => ()
          }
          match obj_get_arr(obj, "changes") {
            Some(changes) =>
              for c in changes {
                match as_plain_obj(c) {
                  Some(co) => {
                    if !obj_get_bool(co, "fresh").unwrap_or(false) {
                      continue
                    }
                    match obj_get_obj(co, "page") {
                      Some(page) => {
                        let pid = obj_get_str(page, "pageId").unwrap_or("")
                        let title = obj_get_str(page, "title").unwrap_or("")
                        let summary_text = match obj_get_obj(page, "summary") {
                          Some(so) =>
                            trim_js(obj_get_str(so, "text").unwrap_or(""))
                          None => ""
                        }
                        let text = if summary_text.length() > 0 {
                          title + " \u2014 " + summary_text
                        } else {
                          title
                        }
                        push_signal("change", "change:" + pid, text)
                      }
                      None => ()
                    }
                  }
                  None => ()
                }
              }
            None => ()
          }
        }
        None => ()
      }
    None => ()
  }
  Json::array(signals).stringify()
}

///|
#export_name("overviewTreeKey")
pub fn overview_tree_key(
  head_revs : FixedArray[Int],
  summary_revs : FixedArray[Int],
) -> String {
  let mut heads = 0
  let mut summaries = 0
  for i = 0; i < head_revs.length(); i = i + 1 {
    heads = heads + head_revs[i]
  }
  for i = 0; i < summary_revs.length(); i = i + 1 {
    summaries = summaries + summary_revs[i]
  }
  head_revs.length().to_string() +
  ":" +
  heads.to_string() +
  ":" +
  summaries.to_string()
}

///|
#export_name("overviewBriefingDiscussionPlanJson")
pub fn overview_briefing_discussion_plan_json(
  window_label : String,
  part_label : String?,
  page_ids : FixedArray[String],
  readable_ids : FixedArray[String],
) -> String {
  let clean_window = trim_js(window_label)
  let clean_part = match part_label {
    Some(p) => trim_js(p)
    None => ""
  }
  let label = if clean_part.length() > 0 {
    let w = if clean_window.length() > 0 { clean_window } else { "Briefing" }
    "Overview \u00B7 " + w + " \u00B7 " + clean_part
  } else if clean_window.length() > 0 {
    "Overview \u00B7 " + clean_window
  } else {
    "Overview"
  }
  let readable : Map[String, Bool] = Map([])
  for id in readable_ids {
    readable.set(id, true)
  }
  let seen : Map[String, Bool] = Map([])
  let linked : Array[String] = []
  for raw in page_ids {
    let id = trim_js(raw)
    if id.length() > 0 && readable.contains(id) && !seen.contains(id) {
      seen.set(id, true)
      linked.push(id)
    }
  }
  let kept_ids : Array[Json] = []
  if linked.length() <= BRIEFING_DISCUSSION_MAX_PAGES {
    for id in linked {
      kept_ids.push(Json::string(id))
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("label", Json::string(label))
  out.set("pageIds", Json::array(kept_ids))
  Json::object(out).stringify()
}

///|
#export_name("overviewSystemHarnessShortName")
pub fn overview_system_harness_short_name(harness : String) -> String {
  match to_ascii_lower(harness) {
    "antigravity" => "agy"
    "opencode" => "ocode"
    "commandcode" => "cmd"
    "codebuddy" => "buddy"
    _ => harness
  }
}

///|
#export_name("overviewSystemCellAttention")
pub fn overview_system_cell_attention(brief : String) -> String {
  if brief == "Not installed on this machine" {
    "Install"
  } else if brief == "Not available on this machine" {
    "N/A"
  } else if brief == "Not signed in" {
    "Sign in"
  } else if str_starts_with(brief, "Too old") {
    "Update"
  } else if brief == "Not set up on its machine" {
    "Set up"
  } else if brief == "Out of quota \u00B7 window unavailable" {
    "Limit"
  } else if brief == "Out of balance" {
    "Balance"
  } else if brief == "Provider refusing requests" {
    "Refused"
  } else if str_ends_with(brief, " limit reached") {
    "Limit"
  } else {
    brief
  }
}

///|
#export_name("overviewSystemVisibleMachinesIndicesJson")
pub fn overview_system_visible_machines_indices_json(
  machines_json : String,
  limit : Int,
) -> String {
  let entries : Array[(Int, Int)] = []
  let mut total = 0
  match parse_sentinel_root(machines_json) {
    Some(Array(machines)) => {
      total = machines.length()
      if total <= limit {
        let all : Array[Json] = []
        for i = 0; i < total; i = i + 1 {
          all.push(Json::number(i.to_double()))
        }
        return Json::array(all).stringify()
      }
      for i = 0; i < total; i = i + 1 {
        let mut prio = 3
        match as_plain_obj(machines[i]) {
          Some(m) => {
            let working = obj_get_num(m, "working").unwrap_or(0.0)
            let online = obj_get_bool(m, "online").unwrap_or(false)
            let stalled = obj_get_bool(m, "stalled").unwrap_or(false)
            let has_load = match obj_get_str(m, "loadAlert") {
              Some(s) if s.length() > 0 => true
              _ => false
            }
            let mut has_cell_attn = false
            match obj_get_obj(m, "cells") {
              Some(cells) =>
                for _k, v in cells {
                  match as_plain_obj(v) {
                    Some(co) =>
                      if obj_get_str(co, "kind").unwrap_or("") == "attention" {
                        has_cell_attn = true
                        break
                      }
                    None => ()
                  }
                }
              None => ()
            }
            if working > 0.0 {
              prio = 0
            } else if stalled || has_load || has_cell_attn {
              prio = 1
            } else if !online {
              prio = 2
            } else {
              prio = 3
            }
          }
          None => ()
        }
        entries.push((i, prio))
      }
    }
    _ => return "[]"
  }
  // Stable sort by (prio, index)
  for i = 1; i < entries.length(); i = i + 1 {
    let key = entries[i]
    let mut j = i - 1
    while j >= 0 && entries[j].1 > key.1 {
      entries[j + 1] = entries[j]
      j = j - 1
    }
    entries[j + 1] = key
  }
  let chosen : Map[Int, Bool] = Map([])
  let lim = if limit < 0 { 0 } else if limit > entries.length() { entries.length() } else { limit }
  for i = 0; i < lim; i = i + 1 {
    chosen.set(entries[i].0, true)
  }
  let out : Array[Json] = []
  for i = 0; i < total; i = i + 1 {
    if chosen.contains(i) {
      out.push(Json::number(i.to_double()))
    }
  }
  Json::array(out).stringify()
}

///|
priv struct SysRegRec {
  id : String
  harness : String
  machine_id : String
  machine_name : String
  online : Bool
  state : String
  working : Int
  attention_brief : String?
  detail : String?
  has_usage_percent : Bool
  usage_percent : Double
  usage_high : Bool
}

///|
priv struct SysMachineEntry {
  id : String
  name : String
  online : Bool
  stalled : Bool
  mut working : Int
  load_alert : String?
  regs : Array[SysRegRec]
}

///|
#export_name("overviewSystemStatusJson")
pub fn overview_system_status_json(input_json : String) -> String? {
  let root_obj = match parse_sentinel_root(input_json) {
    Some(v) =>
      match as_plain_obj(v) {
        Some(o) => o
        None => return None
      }
    None => return None
  }
  let machines_arr = obj_get_arr(root_obj, "machines").unwrap_or([])
  let regs_arr = obj_get_arr(root_obj, "registrations").unwrap_or([])
  let working_agents_raw = obj_get_num(root_obj, "workingAgents").unwrap_or(0.0).to_int()
  let busy_machines_raw = obj_get_num(root_obj, "busyMachines").unwrap_or(0.0).to_int()
  if machines_arr.length() == 0 &&
    working_agents_raw == 0 &&
    regs_arr.length() == 0 {
    return None
  }

  let regs : Array[SysRegRec] = []
  for r in regs_arr {
    match as_plain_obj(r) {
      Some(ro) => {
        let w = obj_get_num(ro, "working").unwrap_or(0.0).to_int()
        let up = obj_get_num(ro, "usagePercent")
        regs.push({
          id: obj_get_str(ro, "id").unwrap_or(""),
          harness: obj_get_str(ro, "harness").unwrap_or(""),
          machine_id: obj_get_str(ro, "machineId").unwrap_or(""),
          machine_name: obj_get_str(ro, "machineName").unwrap_or(""),
          online: obj_get_bool(ro, "online").unwrap_or(false),
          state: obj_get_str(ro, "state").unwrap_or("offline"),
          working: if w > 0 { w } else { 0 },
          attention_brief: obj_get_str(ro, "attentionBrief"),
          detail: obj_get_str(ro, "detail"),
          has_usage_percent: up is Some(_),
          usage_percent: up.unwrap_or(0.0),
          usage_high: obj_get_bool(ro, "usageHigh").unwrap_or(false),
        })
      }
      None => ()
    }
  }

  // Harness stats: (working, attention, total)
  let h_order : Array[String] = []
  let h_stats : Map[String, (Int, Int, Int)] = Map([])
  for reg in regs {
    match h_stats.get(reg.harness) {
      Some((w, a, t)) => {
        let na = if reg.state == "attention" { a + 1 } else { a }
        h_stats.set(reg.harness, (w + reg.working, na, t + 1))
      }
      None => {
        h_order.push(reg.harness)
        let na = if reg.state == "attention" { 1 } else { 0 }
        h_stats.set(reg.harness, (reg.working, na, 1))
      }
    }
  }
  // Sort harnesses: working>0 desc, attention>0 desc, total desc, name asc
  for i = 1; i < h_order.length(); i = i + 1 {
    let key = h_order[i]
    let ks = h_stats.get(key).unwrap_or((0, 0, 0))
    let mut j = i - 1
    while j >= 0 {
      let cur = h_order[j]
      let cs = h_stats.get(cur).unwrap_or((0, 0, 0))
      let kw = if ks.0 > 0 { 1 } else { 0 }
      let cw = if cs.0 > 0 { 1 } else { 0 }
      let ka = if ks.1 > 0 { 1 } else { 0 }
      let ca = if cs.1 > 0 { 1 } else { 0 }
      let cmp = if cw != kw {
        kw - cw
      } else if ca != ka {
        ka - ca
      } else if cs.2 != ks.2 {
        ks.2 - cs.2
      } else {
        compare_str_locale_like(cur, key)
      }
      if cmp > 0 {
        h_order[j + 1] = cur
        j = j - 1
      } else {
        break
      }
    }
    h_order[j + 1] = key
  }

  let m_order : Array[String] = []
  let m_map : Map[String, SysMachineEntry] = Map([])
  for m_val in machines_arr {
    match as_plain_obj(m_val) {
      Some(mo) => {
        let id = obj_get_str(mo, "id").unwrap_or("")
        let online = obj_get_bool(mo, "online").unwrap_or(false)
        let stalled = online && obj_get_bool(mo, "stalled").unwrap_or(false)
        let raw_w = obj_get_num(mo, "working").unwrap_or(0.0).to_int()
        let working = if online && raw_w > 0 { raw_w } else { 0 }
        let load_alert = if online {
          match obj_get_str(mo, "loadAlert") {
            Some(s) if s.length() > 0 => Some(s)
            _ => None
          }
        } else {
          None
        }
        if !m_map.contains(id) {
          m_order.push(id)
        }
        m_map.set(id, {
          id,
          name: obj_get_str(mo, "name").unwrap_or(""),
          online,
          stalled,
          working,
          load_alert,
          regs: [],
        })
      }
      None => ()
    }
  }
  for reg in regs {
    match m_map.get(reg.machine_id) {
      Some(entry) => {
        if reg.online && reg.working > 0 && entry.working == 0 {
          if reg.working > entry.working {
            entry.working = reg.working
          }
        }
        entry.regs.push(reg)
      }
      None => {
        m_order.push(reg.machine_id)
        m_map.set(reg.machine_id, {
          id: reg.machine_id,
          name: reg.machine_name,
          online: reg.online,
          stalled: false,
          working: if reg.online { reg.working } else { 0 },
          load_alert: None,
          regs: [reg],
        })
      }
    }
  }

  let mut attention_count = 0
  // Build machines with sort metadata: (json_obj, online, working, has_attn, name)
  let built : Array[(Json, Bool, Int, Bool, String)] = []
  for mid in m_order {
    let entry = match m_map.get(mid) {
      Some(e) => e
      None => continue
    }
    if entry.stalled {
      attention_count = attention_count + 1
    }
    let mut paused_agents = 0
    let mut has_cell_attn = false
    let cells_map : Map[String, Json] = Map([])
    if h_order.length() > 0 {
      for harness in h_order {
        let matches : Array[SysRegRec] = []
        for reg in entry.regs {
          if reg.harness == harness {
            matches.push(reg)
          }
        }
        if matches.length() == 0 {
          let cm : Map[String, Json] = Map([])
          cm.set("kind", Json::string("absent"))
          cm.set("label", Json::null())
          cm.set("working", Json::number(0.0))
          cells_map.set(harness, Json::object(cm))
          continue
        }
        let mut best = matches[0]
        let mut total_working = 0
        for reg in matches {
          total_working = total_working + reg.working
          let b_attn = if best.state == "attention" { 1 } else { 0 }
          let r_attn = if reg.state == "attention" { 1 } else { 0 }
          let b_run = if best.state == "running" { 1 } else { 0 }
          let r_run = if reg.state == "running" { 1 } else { 0 }
          let better = if reg.working != best.working {
            reg.working > best.working
          } else if r_attn != b_attn {
            r_attn > b_attn
          } else {
            r_run > b_run
          }
          if better {
            best = reg
          }
        }
        let cm : Map[String, Json] = Map([])
        if !entry.online {
          if best.state != "paused" {
            paused_agents = paused_agents + 1
          }
          cm.set("kind", Json::string("paused"))
          cm.set(
            "label",
            Json::string(if best.state == "paused" { "Off" } else { "On" }),
          )
          cm.set("working", Json::number(0.0))
          match best.detail {
            Some(d) => cm.set("detail", Json::string(d))
            None => ()
          }
          cm.set("agentId", Json::string(best.id))
          cells_map.set(harness, Json::object(cm))
          continue
        }
        if best.state == "attention" {
          attention_count = attention_count + 1
          has_cell_attn = true
          let brief = match best.attention_brief {
            Some(b) => b
            None =>
              match best.detail {
                Some(d) => d
                None => "Needs attention"
              }
          }
          cm.set("kind", Json::string("attention"))
          cm.set("label", Json::string(overview_system_cell_attention(brief)))
          cm.set("working", Json::number(0.0))
          if best.has_usage_percent {
            cm.set("usagePercent", Json::number(js_round(best.usage_percent)))
          }
          if best.usage_high {
            cm.set("usageHigh", Json::boolean(true))
          }
          match best.detail {
            Some(d) => cm.set("detail", Json::string(d))
            None =>
              match best.attention_brief {
                Some(b) => cm.set("detail", Json::string(b))
                None => ()
              }
          }
          cm.set("agentId", Json::string(best.id))
          cells_map.set(harness, Json::object(cm))
          continue
        }
        if best.state == "paused" {
          cm.set("kind", Json::string("paused"))
          cm.set("label", Json::string("Off"))
          cm.set("working", Json::number(0.0))
          match best.detail {
            Some(d) => cm.set("detail", Json::string(d))
            None => ()
          }
          cm.set("agentId", Json::string(best.id))
          cells_map.set(harness, Json::object(cm))
          continue
        }
        if total_working > 0 {
          cm.set("kind", Json::string("working"))
          cm.set("label", Json::string(total_working.to_string() + " run"))
          cm.set("working", Json::number(total_working.to_double()))
        } else {
          cm.set("kind", Json::string("ready"))
          cm.set("label", Json::string("Ready"))
          cm.set("working", Json::number(0.0))
        }
        if best.has_usage_percent {
          cm.set("usagePercent", Json::number(js_round(best.usage_percent)))
        }
        if best.usage_high {
          cm.set("usageHigh", Json::boolean(true))
        }
        match best.detail {
          Some(d) => cm.set("detail", Json::string(d))
          None => ()
        }
        cm.set("agentId", Json::string(best.id))
        cells_map.set(harness, Json::object(cm))
      }
    }
    let mm : Map[String, Json] = Map([])
    mm.set("id", Json::string(entry.id))
    mm.set("name", Json::string(entry.name))
    mm.set("online", Json::boolean(entry.online))
    if entry.stalled {
      mm.set("stalled", Json::boolean(true))
    }
    mm.set("working", Json::number(entry.working.to_double()))
    match entry.load_alert {
      Some(la) => mm.set("loadAlert", Json::string(la))
      None => ()
    }
    if paused_agents > 0 {
      mm.set("pausedAgents", Json::number(paused_agents.to_double()))
    }
    if h_order.length() > 0 {
      mm.set("cells", Json::object(cells_map))
    }
    built.push(
      (
        Json::object(mm),
        entry.online,
        entry.working,
        entry.stalled || has_cell_attn,
        entry.name,
      ),
    )
  }

  // Sort machines: online desc, working desc, hasAttn desc, name asc
  for i = 1; i < built.length(); i = i + 1 {
    let key = built[i]
    let mut j = i - 1
    while j >= 0 {
      let cur = built[j]
      let ko = if key.1 { 1 } else { 0 }
      let co = if cur.1 { 1 } else { 0 }
      let ka = if key.3 { 1 } else { 0 }
      let ca = if cur.3 { 1 } else { 0 }
      let cmp = if co != ko {
        ko - co
      } else if cur.2 != key.2 {
        key.2 - cur.2
      } else if ca != ka {
        ka - ca
      } else {
        compare_str_locale_like(cur.4, key.4)
      }
      if cmp > 0 {
        built[j + 1] = cur
        j = j - 1
      } else {
        break
      }
    }
    built[j + 1] = key
  }

  let mut online_machines = 0
  let out_machines : Array[Json] = []
  for item in built {
    if item.1 {
      online_machines = online_machines + 1
    }
    out_machines.push(item.0)
  }
  let out_harnesses : Array[Json] = []
  for h in h_order {
    out_harnesses.push(Json::string(h))
  }
  let out : Map[String, Json] = Map([])
  out.set("onlineMachines", Json::number(online_machines.to_double()))
  out.set("totalMachines", Json::number(built.length().to_double()))
  out.set(
    "workingAgents",
    Json::number(
      (if working_agents_raw > 0 { working_agents_raw } else { 0 }).to_double(),
    ),
  )
  out.set(
    "busyMachines",
    Json::number(
      (if busy_machines_raw > 0 { busy_machines_raw } else { 0 }).to_double(),
    ),
  )
  out.set("attentionCount", Json::number(attention_count.to_double()))
  out.set("harnesses", Json::array(out_harnesses))
  out.set("machines", Json::array(out_machines))
  Some(Json::object(out).stringify())
}

///|
#export_name("overviewCanShowLiveControl")
pub fn overview_can_show_live_control(
  can_manage : Bool,
  enabled : Bool,
  has_channel_id : Bool,
  hostname : String?,
) -> Bool {
  if !can_manage {
    return false
  }
  if enabled || has_channel_id {
    return true
  }
  let host = match hostname {
    Some(h) => to_ascii_lower(trim_js(h))
    None => ""
  }
  if host.length() == 0 {
    return false
  }
  host == "localhost" ||
  host == "127.0.0.1" ||
  str_starts_with(host, "beta.") ||
  str_ends_with(host, ".pages.dev") ||
  str_ends_with(host, ".workers.dev")
}

///|
fn name_matches_live_overview(name : String) -> Bool {
  if str_index_of(name, "\u5B9E\u65F6\u603B\u89C8", 0) >= 0 {
    return true
  }
  let lower = to_ascii_lower(name)
  let mut pos = 0
  while pos < lower.length() {
    let idx = str_index_of(lower, "live", pos)
    if idx < 0 {
      return false
    }
    let mut k = idx + 4
    while k < lower.length() && is_js_ws(lower.code_unit_at(k).to_int()) {
      k = k + 1
    }
    if str_starts_with(slice_str(lower, k, lower.length()), "overview") {
      return true
    }
    pos = idx + 4
  }
  false
}

///|
#export_name("overviewRankLiveFlowCandidatesJson")
pub fn overview_rank_live_flow_candidates_json(
  channels_json : String,
  space_id : String,
  bound_channel_id : String?,
) -> String {
  // (orig_idx, is_bound, is_overview_named, updated_at_ms)
  let candidates : Array[(Int, Int, Int, Double)] = []
  match parse_sentinel_root(channels_json) {
    Some(Array(channels)) =>
      for i = 0; i < channels.length(); i = i + 1 {
        match as_plain_obj(channels[i]) {
          Some(ch) => {
            if obj_get_str(ch, "spaceId").unwrap_or("") != space_id {
              continue
            }
            if obj_get_str(ch, "mode").unwrap_or("") != "open" {
              continue
            }
            let created_by = obj_get_str(ch, "createdBy").unwrap_or("")
            if created_by == "xmatrix-memory-dream" {
              continue
            }
            let id = obj_get_str(ch, "id").unwrap_or("")
            let name = obj_get_str(ch, "name").unwrap_or("")
            let is_bound = match bound_channel_id {
              Some(bid) if bid == id => 1
              _ => 0
            }
            let is_named = if created_by == "xmatrix-live-overview" ||
              name_matches_live_overview(name) {
              1
            } else {
              0
            }
            let updated_ms = obj_get_num(ch, "updatedAtMs").unwrap_or(0.0)
            candidates.push((i, is_bound, is_named, updated_ms))
          }
          None => ()
        }
      }
    _ => ()
  }
  for i = 1; i < candidates.length(); i = i + 1 {
    let key = candidates[i]
    let mut j = i - 1
    while j >= 0 {
      let cur = candidates[j]
      let better = if cur.1 != key.1 {
        key.1 > cur.1
      } else if cur.2 != key.2 {
        key.2 > cur.2
      } else {
        key.3 > cur.3
      }
      if better {
        candidates[j + 1] = cur
        j = j - 1
      } else {
        break
      }
    }
    candidates[j + 1] = key
  }
  let out : Array[Json] = []
  for c in candidates {
    out.push(Json::number(c.0.to_double()))
  }
  Json::array(out).stringify()
}
