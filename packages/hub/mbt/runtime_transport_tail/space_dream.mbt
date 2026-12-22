///|
/// Effect-as-Data pure state transitions & builders for `space-dream.ts`.

///|
const DREAM_INPUT_MAX_BYTES : Int = 184320 // 180 * 1024

///|
const DREAM_LAUNCH_GRACE_MS : Double = 15000.0

///|
const SPACE_DREAM_OPEN_SCOPE_STR : String = "open"

///|
#export_name("selectFirstUndeletedChannelIdMbt")
pub fn select_first_undeleted_channel_id(
  candidates : FixedArray[String],
  deleted : FixedArray[String],
) -> String {
  let del_set : Map[String, Bool] = Map([])
  for id in deleted {
    del_set.set(id, true)
  }
  for id in candidates {
    if !del_set.contains(id) {
      return id
    }
  }
  if candidates.length() > 0 {
    candidates[candidates.length() - 1]
  } else {
    ""
  }
}

///|
fn build_dream_paths(
  pages : Array[Map[String, Json]],
) -> (Map[String, Map[String, Json]], Map[String, String]) {
  let by_id : Map[String, Map[String, Json]] = Map([])
  for p in pages {
    let pid = obj_str_or(p, "pageId", "")
    if pid.length() > 0 {
      by_id.set(pid, p)
    }
  }
  let paths : Map[String, String] = Map([])
  for p in pages {
    let pid = obj_str_or(p, "pageId", "")
    let chain : Array[String] = []
    let seen : Map[String, Bool] = Map([])
    let mut cur : Map[String, Json]? = Some(p)
    while chain.length() < 8 {
      match cur {
        None => break
        Some(node) => {
          let nid = obj_str_or(node, "pageId", "")
          if seen.contains(nid) {
            break
          }
          seen.set(nid, true)
          let title = obj_str_or(node, "title", "")
          chain.push(if title.length() > 0 { title } else { "Untitled" })
          match obj_str(node, "parentPageId") {
            Some(parent_id) =>
              cur = if parent_id.length() > 0 {
                by_id.get(parent_id)
              } else {
                None
              }
            None => cur = None
          }
        }
      }
    }
    let rev : Array[String] = []
    for i = chain.length() - 1; i >= 0; i = i - 1 {
      rev.push(chain[i])
    }
    paths.set(pid, join_strings(rev, " › "))
  }
  (by_id, paths)
}

///|
fn dream_label_of(
  id : String,
  by_id : Map[String, Map[String, Json]],
  paths : Map[String, String],
) -> String {
  match by_id.get(id) {
    Some(p) => {
      let path_str = match paths.get(id) {
        Some(v) => v
        None => obj_str_or(p, "title", "")
      }
      "\{id} (\{path_str})"
    }
    None => id
  }
}

///|
fn format_id_labels(
  ids : Array[String],
  by_id : Map[String, Map[String, Json]],
  paths : Map[String, String],
  sep : String,
) -> String {
  let out : Array[String] = []
  for id in ids {
    out.push(dream_label_of(id, by_id, paths))
  }
  join_strings(out, sep)
}

///|
#export_name("buildSpaceDreamInputJson")
pub fn build_space_dream_input_json(
  pages_json : String,
  entropy_json : String,
  now_iso : String,
) -> String {
  let pages_arr = match parse_json_arr(pages_json) {
    Some(a) => a
    None => []
  }
  let pages : Array[Map[String, Json]] = []
  for item in pages_arr {
    match item {
      Object(m) => pages.push(m)
      _ => ()
    }
  }
  let entropy = match parse_json_obj(entropy_json) {
    Some(m) => m
    None => Map([])
  }
  let (by_id, paths) = build_dream_paths(pages)
  let signals : Array[String] = []

  match obj_arr(entropy, "emptyOrphanPageIds") {
    Some(a) if a.length() > 0 => {
      let ids = json_arr_to_str_array(a)
      signals.push(
        "- Empty leaf pages (eligible for delete_empty): \{format_id_labels(ids, by_id, paths, "; ")}",
      )
    }
    _ => ()
  }
  match obj_arr(entropy, "untitledPageIds") {
    Some(a) if a.length() > 0 => {
      let ids = json_arr_to_str_array(a)
      signals.push(
        "- Untitled or image-titled pages: \{format_id_labels(ids, by_id, paths, "; ")}",
      )
    }
    _ => ()
  }
  match obj_arr(entropy, "bloatedPageIds") {
    Some(a) if a.length() > 0 => {
      let ids = json_arr_to_str_array(a)
      let items : Array[String] = []
      for id in ids {
        let chars = match by_id.get(id) {
          Some(p) => obj_safe_int(p, "charLength").unwrap_or(0)
          None => 0
        }
        items.push("\{dream_label_of(id, by_id, paths)} [\{chars} chars]")
      }
      signals.push(
        "- Bloated pages (>=25K chars): \{join_strings(items, "; ")}",
      )
    }
    _ => ()
  }
  match obj_arr(entropy, "duplicateClusters") {
    Some(a) if a.length() > 0 => {
      let clusters : Array[String] = []
      for g in a {
        match g {
          Array(ga) => {
            let ids = json_arr_to_str_array(ga)
            clusters.push("[\{format_id_labels(ids, by_id, paths, " | ")}]")
          }
          _ => ()
        }
      }
      if clusters.length() > 0 {
        signals.push(
          "- Duplicate title clusters: \{join_strings(clusters, "; ")}",
        )
      }
    }
    _ => ()
  }
  match obj_arr(entropy, "stalePageIds") {
    Some(a) if a.length() > 0 => {
      let ids = json_arr_to_str_array(a)
      signals.push(
        "- Stale (>14d) pages with pending markers: \{format_id_labels(ids, by_id, paths, "; ")}",
      )
    }
    _ => ()
  }
  match obj_arr(entropy, "spentOneShotEntries") {
    Some(a) if a.length() > 0 => {
      let spent : Array[String] = []
      for entry in a {
        match entry {
          Array(pair) if pair.length() >= 2 =>
            match (pair[0], pair[1]) {
              (String(pid), Array(names_arr)) => {
                let names = json_arr_to_str_array(names_arr)
                spent.push(
                  "\{dream_label_of(pid, by_id, paths)} [\{join_strings(names, ", ")}]",
                )
              }
              _ => ()
            }
          _ => ()
        }
      }
      if spent.length() > 0 {
        signals.push(
          "- Spent one-shot Norn fences (completed/failed, still on page; safe to strip after live verify): \{join_strings(spent, "; ")}",
        )
      }
    }
    _ => ()
  }

  let metrics = obj_obj(entropy, "metrics").unwrap_or(Map([]))
  let page_count = obj_safe_int(metrics, "pageCount").unwrap_or(0)
  let total_chars = obj_safe_int(metrics, "totalChars").unwrap_or(0)
  let header_lines : Array[String] = [
    "<dream-context now=\"\{now_iso}\" pageCount=\"\{page_count}\" totalChars=\"\{total_chars}\" />",
    "",
    "<entropy-signals>",
  ]
  if signals.length() > 0 {
    for sig in signals {
      header_lines.push(sig)
    }
  } else {
    header_lines.push("- None detected deterministically.")
  }
  header_lines.push("</entropy-signals>")
  header_lines.push("")
  header_lines.push("<memory-tree>")
  let header = join_strings(header_lines, "\n")

  let lines : Array[String] = []
  let mut used_bytes = utf8_byte_len(header) + 32
  for p in pages {
    let pid = obj_str_or(p, "pageId", "")
    let updated_at = obj_str_or(p, "updatedAt", "")
    let updated_day = sub_str(updated_at, 0, 10)
    let flags : Array[String] = []
    match obj_get(p, "governance") {
      Some(Null) | None | Some(False) => ()
      Some(String(s)) if s.length() == 0 => ()
      _ => flags.push("governance")
    }
    if obj_bool_or(p, "agentSuggestOnly", false) {
      flags.push("suggest-only")
    }
    if obj_bool_or(p, "hasChildren", false) {
      flags.push("has-children")
    }
    let flag_text = if flags.length() > 0 {
      " [\{join_strings(flags, ",")}]"
    } else {
      ""
    }
    let summary = obj_str_or(p, "summary", "")
    let detail = if summary.length() > 0 {
      summary
    } else {
      let preview = sub_str(
        collapse_whitespace(obj_str_or(p, "bodyPreview", "")),
        0,
        220,
      )
      if preview.length() > 0 {
        preview
      } else {
        "(empty)"
      }
    }
    let parent_str = match obj_str(p, "parentPageId") {
      Some(s) if s.length() > 0 => s
      _ => "root"
    }
    let display_path = match paths.get(pid) {
      Some(v) => v
      None => obj_str_or(p, "title", "")
    }
    let head_rev = obj_safe_int(p, "headRevision").unwrap_or(0)
    let char_len = obj_safe_int(p, "charLength").unwrap_or(0)
    let entry = "- \{pid} | parent:\{parent_str} | \{display_path} | r\{head_rev} | \{char_len} chars | \{updated_day}\{flag_text}\n  \{detail}"
    let size = utf8_byte_len(entry) + 1
    if used_bytes + size > DREAM_INPUT_MAX_BYTES {
      break
    }
    lines.push(entry)
    used_bytes = used_bytes + size
  }
  "\{header}\n\{join_strings(lines, "\n")}\n</memory-tree>"
}

///|
fn filter_dream_obj(
  dream : Map[String, Json],
  readable : Map[String, Bool],
) -> Json {
  match obj_obj(dream, "report") {
    None => j_obj(dream)
    Some(report) => {
      let next_findings : Array[Json] = []
      match obj_arr(report, "findings") {
        Some(findings) =>
          for f in findings {
            match f {
              Object(fm) => {
                let kept_pages : Array[Json] = []
                match obj_arr(fm, "pages") {
                  Some(ps) =>
                    for p in ps {
                      match p {
                        String(pid) if readable.contains(pid) =>
                          kept_pages.push(j_str(pid))
                        _ => ()
                      }
                    }
                  None => ()
                }
                if kept_pages.length() > 0 {
                  let copy = clone_map(fm)
                  copy.set("pages", j_arr(kept_pages))
                  next_findings.push(j_obj(copy))
                }
              }
              _ => ()
            }
          }
        None => ()
      }
      let next_proposals : Array[Json] = []
      match obj_arr(report, "proposals") {
        Some(props) =>
          for pr in props {
            match pr {
              Object(pm) => {
                let target = obj_str_or(pm, "targetPageId", "")
                if readable.contains(target) {
                  let copy = clone_map(pm)
                  let kept_sources : Array[Json] = []
                  match obj_arr(pm, "sourcePageIds") {
                    Some(srcs) =>
                      for s in srcs {
                        match s {
                          String(sid) if readable.contains(sid) =>
                            kept_sources.push(j_str(sid))
                          _ => ()
                        }
                      }
                    None => ()
                  }
                  copy.set("sourcePageIds", j_arr(kept_sources))
                  match obj_str(pm, "suggestedParentPageId") {
                    Some(sp) if sp.length() > 0 && !readable.contains(sp) =>
                      copy.remove("suggestedParentPageId")
                    _ => ()
                  }
                  next_proposals.push(j_obj(copy))
                }
              }
              _ => ()
            }
          }
        None => ()
      }
      let next_report : Map[String, Json] = Map([])
      match obj_get(report, "lead") {
        Some(v) => next_report.set("lead", v)
        None => next_report.set("lead", Json::null())
      }
      next_report.set("findings", j_arr(next_findings))
      next_report.set("proposals", j_arr(next_proposals))
      let out = clone_map(dream)
      out.set("report", j_obj(next_report))
      j_obj(out)
    }
  }
}

///|
fn readable_set_from_arr(arr : Array[Json]) -> Map[String, Bool] {
  let set : Map[String, Bool] = Map([])
  for item in arr {
    match item {
      String(s) => set.set(s, true)
      _ => ()
    }
  }
  set
}

///|
fn attach_flow_link(
  out : Map[String, Json],
  flow_link : Map[String, Json],
) -> Unit {
  for k, v in flow_link {
    out.set(k, v)
  }
}

///|
#export_name("planReadSpaceDreamJson")
pub fn plan_read_space_dream_json(input_json : String) -> String {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let flow_link = obj_obj(input, "flowLink").unwrap_or(Map([]))
  let metrics = obj_get(input, "metrics").unwrap_or(j_obj(Map([])))
  let readable = readable_set_from_arr(
    obj_arr(input, "readablePageIds").unwrap_or([]),
  )
  let active_agent_count = obj_safe_int(input, "activeAgentCount").unwrap_or(0)
  let current_hash = obj_str_or(input, "currentHash", "")
  let now_ms = obj_num(input, "nowMs").unwrap_or(0.0)
  let stale_ms = obj_num(input, "staleRunningMs").unwrap_or(0.0)
  let latest_started_ms = obj_num(input, "latestStartedAtMs").unwrap_or(0.0)

  let out : Map[String, Json] = Map([])
  match obj_obj(input, "latest") {
    None => {
      out.set("state", j_str("none"))
      out.set("metrics", metrics)
      attach_flow_link(out, flow_link)
      return j_obj(out).stringify()
    }
    Some(latest_raw) => {
      let latest = filter_dream_obj(latest_raw, readable)
      let earlier = match obj_obj(input, "earlierDone") {
        Some(e) => Some(filter_dream_obj(e, readable))
        None => None
      }
      let latest_state = obj_str_or(latest_raw, "state", "")
      if active_agent_count > 0 {
        out.set("state", j_str("running"))
        out.set("dream", latest)
        if latest_state == "done" {
          out.set("earlier", latest)
        } else {
          out.set("earlier", earlier.unwrap_or(Json::null()))
        }
        attach_flow_link(out, flow_link)
        return j_obj(out).stringify()
      }
      if latest_state == "running" {
        let stale = latest_started_ms + stale_ms < now_ms
        if !stale {
          out.set("state", j_str("running"))
          out.set("dream", latest)
          out.set("earlier", earlier.unwrap_or(Json::null()))
          attach_flow_link(out, flow_link)
          return j_obj(out).stringify()
        }
        match (earlier, obj_obj(input, "earlierDone")) {
          (Some(ef), Some(eraw)) => {
            out.set("state", j_str("done"))
            out.set("dream", ef)
            out.set("behind", j_bool(obj_str_or(eraw, "treeHash", "") != current_hash))
            attach_flow_link(out, flow_link)
            return j_obj(out).stringify()
          }
          _ => {
            out.set("state", j_str("none"))
            out.set("metrics", metrics)
            attach_flow_link(out, flow_link)
            return j_obj(out).stringify()
          }
        }
      }
      if latest_state == "done" {
        out.set("state", j_str("done"))
        out.set("dream", latest)
        out.set(
          "behind",
          j_bool(obj_str_or(latest_raw, "treeHash", "") != current_hash),
        )
        attach_flow_link(out, flow_link)
        return j_obj(out).stringify()
      }
      out.set("state", j_str("failed"))
      out.set("dream", latest)
      out.set("earlier", earlier.unwrap_or(Json::null()))
      attach_flow_link(out, flow_link)
      j_obj(out).stringify()
    }
  }
}

///|
pub(all) struct DreamScheduleInputs {
  treeChanged : Bool
  elapsedSinceLastMs : Double
  hasInFlight : Bool
  retryBackoffElapsed : Bool
}

///|
#export_name("computeDreamScheduleInputsMbt")
pub fn compute_dream_schedule_inputs(
  has_last_completed : Bool,
  last_completed_started_ms : Double,
  last_completed_tree_hash : String,
  current_hash : String,
  latest_state : String,
  latest_started_ms : Double,
  latest_updated_ms : Double,
  active_agent_count : Int,
  now_ms : Double,
  min_interval_ms : Double,
  stale_running_ms : Double,
  retry_backoff_ms : Double,
) -> DreamScheduleInputs {
  let recently_launched = has_last_completed &&
    now_ms - last_completed_started_ms < DREAM_LAUNCH_GRACE_MS
  let running_fresh = latest_state == "running" &&
    latest_started_ms + stale_running_ms >= now_ms
  let has_in_flight = active_agent_count > 0 || recently_launched || running_fresh
  let tree_changed = !has_last_completed ||
    last_completed_tree_hash != current_hash
  let elapsed = if has_last_completed {
    let diff = now_ms - last_completed_started_ms
    if diff > 0.0 {
      diff
    } else {
      0.0
    }
  } else {
    min_interval_ms
  }
  let retry_elapsed = latest_state != "failed" ||
    now_ms - latest_updated_ms >= retry_backoff_ms
  {
    treeChanged: tree_changed,
    elapsedSinceLastMs: elapsed,
    hasInFlight: has_in_flight,
    retryBackoffElapsed: retry_elapsed,
  }
}

///|
#export_name("buildRunningDreamReadJson")
pub fn build_running_dream_read_json(input_json : String) -> String {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let readable = readable_set_from_arr(
    obj_arr(input, "readablePageIds").unwrap_or([]),
  )
  let dream = match obj_obj(input, "dream") {
    Some(d) => filter_dream_obj(d, readable)
    None => Json::null()
  }
  let earlier = match obj_obj(input, "earlierDone") {
    Some(e) => filter_dream_obj(e, readable)
    None => Json::null()
  }
  let out : Map[String, Json] = Map([])
  out.set("state", j_str("running"))
  out.set("dream", dream)
  out.set("earlier", earlier)
  attach_flow_link(out, obj_obj(input, "flowLink").unwrap_or(Map([])))
  j_obj(out).stringify()
}

///|
pub(all) struct DreamAppendHeaderParsed {
  sequence : Int
  committedAt : String
}

///|
#export_name("parseDreamAppendHeaderJson")
pub fn parse_dream_append_header_json(
  body_json : String,
  now_iso : String,
) -> DreamAppendHeaderParsed {
  let obj = parse_json_obj(body_json).unwrap_or(Map([]))
  let msg = obj_obj(obj, "message")
  let seq_opt = match obj_safe_int(obj, "sequence") {
    Some(n) if n >= 1 => Some(n)
    _ =>
      match msg {
        Some(m) =>
          match obj_safe_int(m, "sequence") {
            Some(n) if n >= 1 => Some(n)
            _ => None
          }
        None => None
      }
  }
  let sent_at = match obj_str(obj, "committedAt") {
    Some(s) => s
    None =>
      match msg {
        Some(m) => obj_str_or(m, "sentAt", now_iso)
        None => now_iso
      }
  }
  { sequence: seq_opt.unwrap_or(1), committedAt: sent_at }
}

///|
#export_name("buildDreamReuseEntryJson")
pub fn build_dream_reuse_entry_json(
  instance_id : String,
  agent_name : String,
  harness : String,
  channel_instance_id : String,
  mode : String,
) -> String {
  let item : Map[String, Json] = Map([])
  item.set("sourceMention", j_str("@auto?"))
  item.set("instanceId", j_str(instance_id))
  item.set("agentName", j_str(agent_name))
  if harness.length() > 0 {
    item.set("harness", j_str(harness))
  }
  item.set("channelInstanceId", j_str(channel_instance_id))
  item.set("mode", j_str(mode))
  let root : Map[String, Json] = Map([])
  root.set("reusedInstances", j_arr([j_obj(item)]))
  j_obj(root).stringify()
}

///|
pub(all) struct DreamGuardError {
  blocked : Bool
  code : String
  status : Int
  message : String
}

///|
#export_name("mapDreamProposalGuardErrorMbt")
pub fn map_dream_proposal_guard_error(guard_verdict : String) -> DreamGuardError {
  if guard_verdict == "block_unauthorized" {
    {
      blocked: true,
      code: "dream_proposal_unauthorized",
      status: 403,
      message: "You do not have edit access to this page.",
    }
  } else if guard_verdict == "block_privacy_boundary" {
    {
      blocked: true,
      code: "dream_proposal_privacy_blocked",
      status: 403,
      message: "Blocked by Memory privacy boundary.",
    }
  } else if guard_verdict == "block_destructive_precondition" {
    {
      blocked: true,
      code: "dream_proposal_precondition_failed",
      status: 409,
      message: "Page is no longer empty, has child pages, or contains a Norn program.",
    }
  } else if guard_verdict == "require_agent_consolidation" {
    {
      blocked: true,
      code: "dream_proposal_requires_agent",
      status: 409,
      message: "This proposal requires Agent consolidation rather than direct overwrite.",
    }
  } else {
    { blocked: false, code: "", status: 200, message: "" }
  }
}

///|
#export_name("planApplyDreamProposalPrecheckJson")
pub fn plan_apply_dream_proposal_precheck_json(input_json : String) -> String {
  let input = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"code\":\"invalid_request\",\"status\":400}"
  }
  let target = obj_obj(input, "target").unwrap_or(Map([]))
  let proposal = obj_obj(input, "proposal").unwrap_or(Map([]))
  let tree_pages = obj_arr(input, "treePages").unwrap_or([])
  let dream_scope = obj_str_or(input, "dreamScope", "")

  let target_id = obj_str_or(target, "pageId", "")
  let target_is_restricted = obj_str_or(target, "accessMode", "") == "restricted"
  let mut target_has_children = false
  for item in tree_pages {
    match item {
      Object(p) if obj_str_or(p, "parentPageId", "") == target_id => {
        target_has_children = true
        break
      }
      _ => ()
    }
  }

  let kind = obj_str_or(proposal, "kind", "")
  let mut parent_access_widens = false
  if kind == "reparent_page" {
    match obj_str(proposal, "suggestedParentPageId") {
      Some(next_parent_id) if next_parent_id.length() > 0 => {
        let mut found : Map[String, Json]? = None
        for item in tree_pages {
          match item {
            Object(p) if obj_str_or(p, "pageId", "") == next_parent_id => {
              found = Some(p)
              break
            }
            _ => ()
          }
        }
        match found {
          None => {
            let err : Map[String, Json] = Map([])
            err.set("ok", j_bool(false))
            err.set("code", j_str("page_not_found"))
            err.set("status", j_int(404))
            err.set("message", j_str("Suggested parent page no longer exists."))
            return j_obj(err).stringify()
          }
          Some(np) =>
            parent_access_widens = target_is_restricted &&
              obj_str_or(np, "accessMode", "") == "open"
        }
      }
      _ => parent_access_widens = target_is_restricted
    }
  }

  let out : Map[String, Json] = Map([])
  out.set("ok", j_bool(true))
  out.set("targetHasChildren", j_bool(target_has_children))
  out.set("targetIsRestricted", j_bool(target_is_restricted))
  out.set("dreamScopeIsOpen", j_bool(dream_scope == SPACE_DREAM_OPEN_SCOPE_STR))
  out.set("parentAccessWidens", j_bool(parent_access_widens))
  let target_is_gov = match obj_get(target, "governance") {
    Some(Null) | None | Some(False) => false
    Some(String(s)) if s.length() == 0 => false
    _ => true
  }
  out.set("targetIsGovernance", j_bool(target_is_gov))
  j_obj(out).stringify()
}

///|
#export_name("buildDreamProposalResolutionJson")
pub fn build_dream_proposal_resolution_json(
  status : String,
  at : String,
  by_user_id : String,
  conversation_id : String,
  note : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("status", j_str(status))
  out.set("at", j_str(at))
  out.set("byUserId", j_str(by_user_id))
  if conversation_id.length() > 0 {
    out.set("conversationId", j_str(sub_str(conversation_id, 0, 120)))
  }
  if note.length() > 0 {
    out.set("note", j_str(sub_str(note, 0, 240)))
  }
  j_obj(out).stringify()
}

///|
#export_name("normalizeDreamRulesPageIdMbt")
pub fn normalize_dream_rules_page_id(raw : String) -> String {
  trim_str(raw)
}

///|
#export_name("buildDreamFlowLinkJson")
pub fn build_dream_flow_link_json(
  channel_id : String,
  channel_exists : Bool,
  active_agent_count : Int,
  baseline_prompt : String,
  rules_page_id : String,
  rules_page_title : String,
  can_manage_rules : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("channelId", j_str(channel_id))
  out.set("channelExists", j_bool(channel_exists))
  out.set("activeAgentCount", j_int(active_agent_count))
  out.set("baselinePrompt", j_str(baseline_prompt))
  out.set(
    "rulesPageId",
    if rules_page_id.length() > 0 { j_str(rules_page_id) } else { Json::null() },
  )
  out.set(
    "rulesPageTitle",
    if rules_page_title.length() > 0 {
      j_str(rules_page_title)
    } else {
      Json::null()
    },
  )
  out.set("canManageRules", j_bool(can_manage_rules))
  j_obj(out).stringify()
}

///|
#export_name("validateDreamRulesPageOpenMbt")
pub fn validate_dream_rules_page_open(
  access_mode : String,
  effectively_restricted : Bool,
) -> Bool {
  access_mode == "open" && !effectively_restricted
}

///|
#export_name("findDreamProposalJson")
pub fn find_dream_proposal_json(
  dream_json : String,
  proposal_id : String,
) -> String {
  let dream = match parse_json_obj(dream_json) {
    Some(m) => m
    None => return "{\"ok\":false,\"code\":\"dream_not_found\",\"status\":404}"
  }
  if obj_str_or(dream, "state", "") != "done" {
    return "{\"ok\":false,\"code\":\"dream_not_found\",\"status\":404}"
  }
  let report = match obj_obj(dream, "report") {
    Some(r) => r
    None => return "{\"ok\":false,\"code\":\"dream_not_found\",\"status\":404}"
  }
  let proposals = obj_arr(report, "proposals").unwrap_or([])
  for item in proposals {
    match item {
      Object(pm) if obj_str_or(pm, "id", "") == proposal_id => {
        let out : Map[String, Json] = Map([])
        out.set("ok", j_bool(true))
        out.set("proposal", j_obj(pm))
        return j_obj(out).stringify()
      }
      _ => ()
    }
  }
  "{\"ok\":false,\"code\":\"dream_proposal_not_found\",\"status\":404}"
}

///|
#export_name("planDreamApplyMutationJson")
pub fn plan_dream_apply_mutation_json(
  kind : String,
  suggested_title : String,
  has_suggested_parent : Bool,
  suggested_parent : String,
) -> String {
  if kind == "delete_empty" {
    return "{\"ok\":true,\"action\":\"remove\",\"note\":\"Deleted empty page\"}"
  }
  if kind == "rename_page" {
    let title = trim_str(suggested_title)
    if title.length() == 0 {
      return "{\"ok\":false,\"code\":\"invalid_request\",\"status\":400,\"message\":\"Missing suggestedTitle\"}"
    }
    let out : Map[String, Json] = Map([])
    out.set("ok", j_bool(true))
    out.set("action", j_str("edit"))
    out.set("title", j_str(title))
    out.set("note", j_str("Renamed to \{title}"))
    return j_obj(out).stringify()
  }
  if kind == "reparent_page" {
    let out : Map[String, Json] = Map([])
    out.set("ok", j_bool(true))
    out.set("action", j_str("reparent"))
    out.set(
      "parentPageId",
      if has_suggested_parent && suggested_parent.length() > 0 {
        j_str(suggested_parent)
      } else {
        Json::null()
      },
    )
    out.set("note", j_str("Moved page in tree"))
    return j_obj(out).stringify()
  }
  "{\"ok\":true,\"action\":\"noop\",\"note\":\"\"}"
}
