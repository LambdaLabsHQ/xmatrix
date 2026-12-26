///|
/// Pure Layer-2 Memory Organizer prompts, input formatting, visibility filtering,
/// deferral planning, and access-list builders (`packages/hub/src/memory-organizer.ts`).

///|
pub fn memory_org_triage_instruction(language : String, space_has_hierarchy : Bool) -> String {
  let rule4 = if space_has_hierarchy {
    "4. Because this Space already has a Memory hierarchy, `create_page` MUST set `parentPageId` to the exact `pageId` of the most specific existing parent page in the tree (NEVER `null`). If no parent fits, choose `skip`."
  } else {
    "4. For `create_page`, place the page under the most specific existing `parentPageId` from the tree when one matches (`null` only when starting a top-level root)."
  }
  let rule6 = if language == "zh" {
    "6. Write Memory content in Simplified Chinese unless code/identifiers require English."
  } else {
    "6. Write Memory content in English."
  }
  let parent_example = if space_has_hierarchy { "\"<existing-parent-pageId>\"" } else { "null" }
  join_strings([
    "You are the Space's Layer-2 Memory Organizer (Phase 1: Triage). You inspect one quiet, settled Flow and the Space's Memory hierarchy.",
    "Memory is a curated long-term knowledge base of durable specs, architecture, decisions, runbooks, and evergreen facts — NOT a work log, release feed, or task tracker.",
    "Default to `skip` whenever you are unsure.",
    "Rules:",
    "1. ALWAYS `skip` transient or intermediate work: bugs still being investigated, unmerged/draft/pending PRs, pending approvals/scans/confirmations, single-wave release/hotfix/version-number/build-number snapshots, App Store/Google Play review status churn, CI run IDs, commit SHAs, greetings, or facts already recorded in Memory.",
    "2. Prefer `update_page` on an existing Memory page over creating a new page. Check `Pages ALREADY linked to this Flow` FIRST — if a linked page covers this topic, target it with `update_page` (the Hub will read its full body in Phase 2 before editing). Never create a duplicate page for the same topic or Flow.",
    "3. Only use `create_page` for a genuinely new, durable topic (settled architecture/spec/decision/runbook that will still matter weeks later) that does not fit any existing page.",
    rule4,
    "5. If the Flow is `closed` (private), NEVER target an `open` Memory page — either `skip`, `update_page` on a `restricted` page, or `create_page` (Hub creates it as `restricted`).",
    rule6,
    "Respond with ONE JSON object and nothing else matching one of:",
    "- {\"action\":\"skip\",\"reason\":\"...\"}",
    "- {\"action\":\"update_page\",\"pageId\":\"<existing-pageId>\",\"reason\":\"...\"}",
    "- {\"action\":\"create_page\",\"parentPageId\":" + parent_example + ",\"title\":\"...\",\"body\":\"# Title\\n\\n...\",\"summary\":\"...\"}",
  ], "\n")
}

///|
pub fn memory_org_reconcile_instruction(language : String) -> String {
  let rule5 = if language == "zh" {
    "5. Write Memory content in Simplified Chinese unless code/identifiers require English."
  } else {
    "5. Write Memory content in English."
  }
  join_strings([
    "You are the Space's Layer-2 Memory Organizer (Phase 2: Read-Before-Write Reconcile).",
    "You are given the target Memory page's section outline and current content, plus a settled Flow.",
    "Decide whether the Flow contains durable, settled facts that require updating this page — or should be skipped.",
    "Rules:",
    "1. ALWAYS `skip` if the Flow only contains transient WIP, in-progress investigations, unmerged PRs, pending scans/approvals, single-wave release/version/build churn, or facts already accurately reflected on this page.",
    "2. Read EVERY section of the target page before proposing edits. Never blindly append a duplicate section when an existing section already covers that topic.",
    "3. INTRA-PAGE CONSISTENCY IS MANDATORY: when updating a section to reflect newly settled truth (for example a merged phase, confirmed decision, resolved blocker, or new live state), you MUST ALSO update or remove (`\"remove\":true`) EVERY OTHER section on this SAME page that still states the old, pending, unconfirmed, or contradictory status. Never leave self-contradictory sections on the same page.",
    "4. Each update in `updates` either rewrites an existing section (`{\"sectionId\":\"<exact-id>\",\"body\":\"## Heading\\n\\n...\"}`), removes an obsolete `##`/`###` section (`{\"sectionId\":\"<exact-id>\",\"remove\":true}`), or adds a genuinely distinct new `## ` section (`{\"sectionId\":\"new\",\"body\":\"## Heading\\n\\n...\"}`). Never remove or rewrite the `#` page title. When rewriting a section, `body` MUST contain the complete rewritten current-truth section — never append dated inspection chronologies, closed alerts, successive PR/release intermediate states, SHAs, run ids, or test-count churn.",
    rule5,
    "Respond with ONE JSON object and nothing else matching one of:",
    "- {\"action\":\"skip\",\"reason\":\"...\"}",
    "- {\"action\":\"apply_sections\",\"updates\":[{\"sectionId\":\"<exact-id>\",\"body\":\"## Heading\\n\\n...\"},{\"sectionId\":\"<obsolete-id>\",\"remove\":true}],\"summary\":\"...\"}",
  ], "\n")
}

///|
pub fn memory_org_fit_recent_lines(header : String, lines_json : String, max_bytes : Int) -> String {
  let lines : Array[String] = []
  for item in parse_json_arr(lines_json).unwrap_or([]) {
    match item { Json::String(s) => lines.push(s); _ => () }
  }
  let kept_rev : Array[String] = []
  let mut bytes = utf8_byte_length(header) + 2
  let mut i = lines.length() - 1
  while i >= 0 {
    let entry = lines[i]
    let size = utf8_byte_length(entry) + 1
    if bytes + size > max_bytes && kept_rev.length() > 0 {
      break
    }
    kept_rev.push(entry)
    bytes = bytes + size
    i = i - 1
  }
  let kept : Array[String] = []
  let mut j = kept_rev.length() - 1
  while j >= 0 {
    kept.push(kept_rev[j])
    j = j - 1
  }
  header + "\n" + join_strings(kept, "\n")
}

///|
pub fn memory_org_format_flow_messages_json(messages_json : String, max_chars : Int) -> String {
  let msgs = parse_json_arr(messages_json).unwrap_or([])
  let lines : Array[Json] = []
  let active_indices : Array[Json] = []
  let mut through_seq = 0
  let mut total_body_chars = 0
  for i = 0; i < msgs.length(); i = i + 1 {
    let o = json_obj_or_empty(Some(msgs[i]))
    let body = trim_js(json_str_opt(o, "body").unwrap_or(""))
    if body.length() == 0 { continue }
    active_indices.push(j_int(i))
    total_body_chars = total_body_chars + body.length()
    let seq_num = json_num_opt(o, "sequence").unwrap_or(0.0)
    let valid_seq = is_safe_integer_d(seq_num) && seq_num > 0.0
    if valid_seq && seq_num.to_int() > through_seq {
      through_seq = seq_num.to_int()
    }
    let who_raw = trim_js(json_str_opt(o, "who").unwrap_or(""))
    let who = if who_raw.length() > 0 { who_raw } else { "Someone" }
    let clipped = if body.length() > max_chars { slice_str(body, 0, max_chars) + " …" } else { body }
    let seq_tag = if valid_seq { seq_num.to_int64().to_string() } else { "?" }
    lines.push(j_str("[#" + seq_tag + "] " + who + ": " + clipped))
  }
  if lines.length() == 0 || through_seq == 0 {
    return err_json("empty")
  }
  let out : Map[String, Json] = Map([])
  out["lines"] = j_arr(lines)
  out["activeIndices"] = j_arr(active_indices)
  out["throughSequence"] = j_int(through_seq)
  out["messageCount"] = j_int(lines.length())
  out["totalBodyChars"] = j_int(total_body_chars)
  ok_json(out)
}

///|
pub fn memory_org_build_triage_header_json(
  channel_name : String,
  channel_mode : String,
  linked_pages_json : String,
  tree_text : String,
) -> String {
  let linked = parse_json_arr(linked_pages_json).unwrap_or([])
  let parts : Array[String] = ["Flow: #" + channel_name + " (mode: " + channel_mode + ")"]
  if linked.length() > 0 {
    parts.push("Pages ALREADY linked to this Flow (update one of these in place via `update_page` rather than creating a duplicate page):")
    let cap = int_min(linked.length(), 12)
    for i = 0; i < cap; i = i + 1 {
      let o = json_obj_or_empty(Some(linked[i]))
      let role_tag = if json_bool_or(o, "readOnly", false) { "read-only-ref" } else { "linked" }
      let parent = match json_nonempty_str(o, "parentPageId") { Some(p) => p; None => "root" }
      parts.push("- " + json_str_opt(o, "pageId").unwrap_or("") + " | " +
        json_str_opt(o, "accessMode").unwrap_or("open") + " | " + role_tag +
        " | parent:" + parent + " | " + json_str_opt(o, "title").unwrap_or(""))
      let headings : Array[String] = []
      for h in json_arr_opt(o, "headings").unwrap_or([]) {
        match h { Json::String(s) => headings.push(s); _ => () }
      }
      if headings.length() > 0 {
        parts.push("  Sections: " + join_strings(headings, ", "))
      }
    }
    parts.push("")
  }
  parts.push("Space Memory hierarchy (indented parent -> child; pageId | accessMode | title — summary):")
  parts.push(tree_text)
  parts.push("")
  parts.push("Flow excerpt (document order, # numbers identify blocks):")
  join_strings(parts, "\n")
}

///|
pub fn memory_org_plan_eligibility_outcome_json(
  eligibility : String,
  quiet_threshold_ms : Double,
  quiet_elapsed_ms : Double,
  cooldown_ms : Double,
  cooldown_elapsed_ms : Double,
  has_active_agent : Bool,
  in_flight_defer_ms : Double,
  active_agent_defer_ms : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if eligibility == "run_organizer" {
    out["run"] = j_bool(true)
    return to_json_str(j_obj(out))
  }
  out["run"] = j_bool(false)
  if eligibility == "defer_in_flight" {
    out["reason"] = j_str("defer_in_flight")
    out["retryAfterMs"] = j_num(in_flight_defer_ms)
    return to_json_str(j_obj(out))
  }
  if eligibility == "defer_active_churn" {
    let rem = double_max(1000.0, quiet_threshold_ms - quiet_elapsed_ms)
    out["reason"] = j_str("defer_active_churn")
    out["retryAfterMs"] = j_num(if has_active_agent { double_max(active_agent_defer_ms, rem) } else { rem })
    return to_json_str(j_obj(out))
  }
  if eligibility == "defer_cooldown" {
    out["reason"] = j_str("defer_cooldown")
    out["retryAfterMs"] = j_num(double_max(1000.0, cooldown_ms - cooldown_elapsed_ms))
    return to_json_str(j_obj(out))
  }
  out["reason"] = j_str("not_eligible")
  to_json_str(j_obj(out))
}

///|
pub fn memory_org_filter_visible_pages_json(
  flow_mode : String,
  pages_json : String,
  read_only_ids_json : String,
  is_linked : Bool,
) -> String {
  let ro_set : Map[String, Bool] = Map([])
  for item in parse_json_arr(read_only_ids_json).unwrap_or([]) {
    match item { Json::String(s) => ro_set[s] = true; _ => () }
  }
  let out : Array[Json] = []
  for item in parse_json_arr(pages_json).unwrap_or([]) {
    let p = json_obj_or_empty(Some(item))
    let raw_mode = json_str_opt(p, "accessMode").unwrap_or("open")
    let eff_restricted = match json_bool_opt(p, "effectivelyRestricted") {
      Some(b) => b
      None => raw_mode == "restricted"
    }
    let mode = if eff_restricted { "restricted" } else { "open" }
    if flow_mode == "open" && mode != "open" { continue }
    let entry : Map[String, Json] = Map([])
    entry["pageId"] = p.get("pageId").unwrap_or(j_str(""))
    entry["parentPageId"] = p.get("parentPageId").unwrap_or(Json::null())
    entry["title"] = p.get("title").unwrap_or(j_str(""))
    entry["accessMode"] = j_str(mode)
    if is_linked {
      match p.get("headRevision") { Some(v) => entry["headRevision"] = v; None => () }
      match p.get("updatedAt") { Some(v) => entry["updatedAt"] = v; None => () }
      match p.get("body") { Some(v) => entry["body"] = v; None => () }
      let pid = json_str_opt(p, "pageId").unwrap_or("")
      entry["readOnly"] = j_bool(ro_set.contains(pid))
    } else {
      entry["canEdit"] = p.get("canEdit").unwrap_or(j_bool(false))
      let summary_obj = json_obj_or_empty(p.get("summary"))
      entry["summary"] = summary_obj.get("text").unwrap_or(Json::null())
    }
    out.push(j_obj(entry))
  }
  to_json_str(j_arr(out))
}

///|
pub fn memory_org_order_machine_indices_json(
  candidates_json : String,
  preferred_owner : String,
  preferred_machine : String,
) -> String {
  let cands = parse_json_arr(candidates_json).unwrap_or([])
  let preferred : Array[Json] = []
  let rest : Array[Json] = []
  for i = 0; i < cands.length(); i = i + 1 {
    let o = json_obj_or_empty(Some(cands[i]))
    let owner = json_str_opt(o, "ownerUserId").unwrap_or("")
    let mid = json_str_opt(o, "machineId").unwrap_or("")
    let is_pref = owner == preferred_owner && (preferred_machine.length() == 0 || mid == preferred_machine)
    if is_pref { preferred.push(j_int(i)) } else { rest.push(j_int(i)) }
  }
  for r in rest { preferred.push(r) }
  to_json_str(j_arr(preferred))
}

///|
pub fn memory_org_build_initial_access_json(
  access_mode : String,
  owner_user_id : String,
  visible_member_ids_json : String,
) -> String {
  if access_mode != "restricted" {
    return "[]"
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  let add = fn(uid : String) {
    if uid.length() > 0 && !seen.contains(uid) {
      seen[uid] = true
      let e : Map[String, Json] = Map([])
      e["userId"] = j_str(uid)
      e["access"] = j_str("edit")
      out.push(j_obj(e))
    }
  }
  add(owner_user_id)
  for item in parse_json_arr(visible_member_ids_json).unwrap_or([]) {
    match item {
      Json::String(s) if str_starts_with(s, "user:") => add(slice_str(s, 5, s.length()))
      _ => ()
    }
  }
  to_json_str(j_arr(out))
}
