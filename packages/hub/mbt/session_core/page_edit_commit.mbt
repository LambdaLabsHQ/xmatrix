///|
/// Page Session: Program-guard & bloat-budget error/warning formatters,
/// commit/submitEdit/reload planners, and Page notice builders.

///|
pub const SCHEDULE_LINE_PROBLEM : String = "Schedule lines no longer run. Write this as a program: a code block tagged `norn run <name>` (https://xmatrix.page/docs/programs)"

///|
/// Agents and Layer-2 Memory Organizer (which may commit as `kind: "user"`) hit the write budget.
#export_name("principalSubjectToWriteBudget")
pub fn principal_subject_to_write_budget(
  kind : String,
  label : String,
) -> Bool {
  if kind == "agent" {
    return true
  }
  starts_with_str(label, "Memory Organizer")
}

///|
/// Format the user-facing refusal message for running Norn program guard violations.
/// Input JSON: array of `{ name: string, reason: "removed"|"broken", detail?: string }`
#export_name("formatProgramGuardMessageJson")
pub fn format_program_guard_message_json(violations_json : String) -> String {
  let arr = match parse_json_opt(violations_json) {
    Some(Array(a)) => a
    _ => return "Edit refused: ."
  }
  let removed_names : Array[String] = []
  let removed_flags : Array[String] = []
  let broken_items : Array[String] = []
  for raw in arr {
    let v = match j_obj(raw) {
      Some(m) => m
      None => continue
    }
    let reason = j_get_str(v, "reason").unwrap_or("")
    let name = j_get_str(v, "name").unwrap_or("")
    if reason == "removed" {
      removed_names.push("`" + name + "`")
      removed_flags.push("--remove-program " + name)
    } else if reason == "broken" {
      let detail = j_get_str(v, "detail").unwrap_or("")
      broken_items.push("`" + name + "`: " + detail)
    }
  }
  let parts : Array[String] = []
  if removed_names.length() > 0 {
    let plural = removed_names.length() > 1
    let names_s = join_strings(removed_names, ", ")
    let flags_s = join_strings(removed_flags, " ")
    let s_suffix = if plural { "s" } else { "" }
    let pronoun = if plural { "them" } else { "it" }
    parts.push(
      "running program" +
      s_suffix +
      " " +
      names_s +
      " would be removed from the page (keep the `norn run` block" +
      s_suffix +
      ", or pass " +
      flags_s +
      " to stop " +
      pronoun +
      " explicitly)",
    )
  }
  if broken_items.length() > 0 {
    let s_suffix = if broken_items.length() > 1 { "s" } else { "" }
    parts.push(
      "running program" +
      s_suffix +
      " would no longer check (" +
      join_strings(broken_items, "; ") +
      ")",
    )
  }
  "Edit refused: " + join_strings(parts, "; ") + "."
}

///|
/// Format the user-facing error message for `PageSessionBloatGrowthError`.
/// Input JSON: `{ sectionTitle?, beforeChars, afterChars, pageBeforeChars, pageAfterChars }`
#export_name("formatBloatGrowthErrorMessageJson")
pub fn format_bloat_growth_error_message_json(detail_json : String) -> String {
  let obj = match parse_json_obj_opt(detail_json) {
    Some(m) => m
    None =>
      return "Memory write budget blocked agent growth (page 0\u{2192}0 prose chars). Rewrite the overweight section in place to current truth only, or split into a child page; shrink/flat edits always pass."
  }
  let before_chars = j_get_int(obj, "beforeChars").unwrap_or(0)
  let after_chars = j_get_int(obj, "afterChars").unwrap_or(0)
  let page_before = j_get_int(obj, "pageBeforeChars").unwrap_or(0)
  let page_after = j_get_int(obj, "pageAfterChars").unwrap_or(0)
  let section_desc = match j_get_str(obj, "sectionTitle") {
    Some(title) =>
      if title.length() > 0 {
        "section \"" +
        title +
        "\" " +
        before_chars.to_string() +
        "\u{2192}" +
        after_chars.to_string() +
        " prose chars"
      } else {
        "page " +
        page_before.to_string() +
        "\u{2192}" +
        page_after.to_string() +
        " prose chars"
      }
    None =>
      "page " +
      page_before.to_string() +
      "\u{2192}" +
      page_after.to_string() +
      " prose chars"
  }
  "Memory write budget blocked agent growth (" +
  section_desc +
  "). Rewrite the overweight section in place to current truth only, or split into a child page; shrink/flat edits always pass."
}

///|
/// Build bloat hygiene warnings array when `memoryPageWriteBudgetDecision` returns `"allow_with_warning"`.
/// Input JSON: `{ softSections: [{ title, chars }], pageNetGrew, afterPageChars, sectionSoftBudget, pageSoftBudget }`
/// Output JSON: string array of warnings.
#export_name("buildBloatHygieneWarningsJson")
pub fn build_bloat_hygiene_warnings_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let section_soft = j_get_int(root, "sectionSoftBudget").unwrap_or(0)
  let page_soft = j_get_int(root, "pageSoftBudget").unwrap_or(0)
  let warnings : Array[String] = []
  match j_get_arr(root, "softSections") {
    Some(secs) =>
      for raw in secs {
        let s = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let title = j_get_str(s, "title").unwrap_or("")
        let chars = j_get_int(s, "chars").unwrap_or(0)
        warnings.push(
          "Section \"" +
          title +
          "\" is " +
          chars.to_string() +
          " prose chars (soft budget " +
          section_soft.to_string() +
          "); rewrite in place instead of appending.",
        )
      }
    None => ()
  }
  let page_net_grew = j_get_bool(root, "pageNetGrew").unwrap_or(false)
  let after_page = j_get_int(root, "afterPageChars").unwrap_or(0)
  if page_net_grew && after_page > page_soft {
    warnings.push(
      "Page is " +
      after_page.to_string() +
      " prose chars (soft budget " +
      page_soft.to_string() +
      "); keep current truth only.",
    )
  }
  j_str_array(warnings).stringify()
}

///|
/// Effect-as-Data planner for `PageSession.commitNow` pre-commit checks and author/coAuthor attribution.
/// Input JSON: `{ snapshot, baseBody, maxBytes, snapshotSeq, editors: [{ principal: { kind, id, label, ownerUserId?, conversationId? }, seq }] }`
/// Output JSON: `{ action: "settled_unchanged"|"too_large"|"no_author"|"commit", authorIndex, authorKey, conversationIds, coAuthors }`
#export_name("planPageCommitAttributionJson")
pub fn plan_page_commit_attribution_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"action\":\"settled_unchanged\"}"
  }
  let snapshot = j_get_str(root, "snapshot").unwrap_or("")
  let base_body = j_get_str(root, "baseBody").unwrap_or("")
  if snapshot == base_body {
    return "{\"action\":\"settled_unchanged\"}"
  }
  let max_bytes = j_get_int(root, "maxBytes").unwrap_or(1048576)
  if utf8_byte_length(snapshot) > max_bytes {
    return "{\"action\":\"too_large\"}"
  }
  let snapshot_seq = j_get_int(root, "snapshotSeq").unwrap_or(0)
  let raw_editors = j_get_arr(root, "editors").unwrap_or([])
  let eligible : Array[(Int, Int, Map[String, Json])] = []
  for i = 0; i < raw_editors.length(); i = i + 1 {
    match j_obj(raw_editors[i]) {
      Some(ed) => {
        let seq = j_get_int(ed, "seq").unwrap_or(0)
        if seq <= snapshot_seq {
          match j_get_obj(ed, "principal") {
            Some(p) => eligible.push((i, seq, p))
            None => ()
          }
        }
      }
      None => ()
    }
  }
  if eligible.length() == 0 {
    return "{\"action\":\"no_author\"}"
  }
  eligible.sort_by(fn(a, b) { a.1.compare(b.1) })
  let (author_orig_idx, _, author_p) = eligible[eligible.length() - 1]
  let author_key = page_principal_key(
    j_get_str(author_p, "kind").unwrap_or("user"),
    j_get_str(author_p, "id").unwrap_or(""),
  )
  let conv_seen : Map[String, Bool] = Map([])
  let conv_ids : Array[String] = []
  let co_authors : Array[Json] = []
  for entry in eligible {
    let p = entry.2
    match j_get_str(p, "conversationId") {
      Some(cid) =>
        if cid.length() > 0 && !conv_seen.contains(cid) {
          conv_seen[cid] = true
          conv_ids.push(cid)
        }
      None => ()
    }
    let pk = page_principal_key(
      j_get_str(p, "kind").unwrap_or("user"),
      j_get_str(p, "id").unwrap_or(""),
    )
    if pk != author_key {
      let ca : Map[String, Json] = Map([])
      ca["kind"] = Json::string(j_get_str(p, "kind").unwrap_or("user"))
      ca["id"] = Json::string(j_get_str(p, "id").unwrap_or(""))
      ca["label"] = Json::string(j_get_str(p, "label").unwrap_or(""))
      match j_get_str(p, "ownerUserId") {
        Some(oid) => if oid.length() > 0 { ca["ownerUserId"] = Json::string(oid) }
        None => ()
      }
      co_authors.push(Json::object(ca))
    }
  }
  let res : Map[String, Json] = Map([])
  res["action"] = Json::string("commit")
  res["authorIndex"] = j_int_val(author_orig_idx)
  res["authorKey"] = Json::string(author_key)
  res["conversationIds"] = j_str_array(conv_ids)
  res["coAuthors"] = Json::array(co_authors)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `PageSession.reload`: decides `redact` (with pre-computed scrub),
/// `replace`, or `rebase`.
/// Input JSON: `{ loaded, hasRedact, needle, replacement, replace, currentMarkdown }`
/// Output JSON: `{ mode: "noop"|"redact"|"replace"|"rebase", scrubbedChanged, scrubbedMarkdown }`
#export_name("planPageReloadJson")
pub fn plan_page_reload_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"mode\":\"noop\",\"scrubbedChanged\":false,\"scrubbedMarkdown\":\"\"}"
  }
  if !j_get_bool(root, "loaded").unwrap_or(false) {
    return "{\"mode\":\"noop\",\"scrubbedChanged\":false,\"scrubbedMarkdown\":\"\"}"
  }
  let has_redact = j_get_bool(root, "hasRedact").unwrap_or(false)
  let needle = j_get_str(root, "needle").unwrap_or("")
  if has_redact && needle.length() > 0 {
    let current = j_get_str(root, "currentMarkdown").unwrap_or("")
    let replacement = j_get_str(root, "replacement").unwrap_or("")
    let scrubbed = replace_all_str(current, needle, replacement)
    let res : Map[String, Json] = Map([])
    res["mode"] = Json::string("redact")
    res["scrubbedChanged"] = Json::boolean(scrubbed != current)
    res["scrubbedMarkdown"] = Json::string(scrubbed)
    return Json::object(res).stringify()
  }
  let is_replace = j_get_bool(root, "replace").unwrap_or(false)
  let mode = if is_replace { "replace" } else { "rebase" }
  let res : Map[String, Json] = Map([])
  res["mode"] = Json::string(mode)
  res["scrubbedChanged"] = Json::boolean(false)
  res["scrubbedMarkdown"] = Json::string("")
  Json::object(res).stringify()
}

///|
/// Build schedule line problems from parsed schedule items (`status !== "done"`).
/// Input JSON: array of `{ source: string, status: string }`
/// Output JSON: array of `{ source: string, problem: string }`
#export_name("buildPageScheduleProblemsJson")
pub fn build_page_schedule_problems_json(schedules_json : String) -> String {
  let arr = match parse_json_opt(schedules_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  let out : Array[Json] = []
  for raw in arr {
    let item = match j_obj(raw) {
      Some(m) => m
      None => continue
    }
    if j_get_str(item, "status").unwrap_or("") == "done" {
      continue
    }
    let m : Map[String, Json] = Map([])
    m["source"] = Json::string(j_get_str(item, "source").unwrap_or(""))
    m["problem"] = Json::string(SCHEDULE_LINE_PROBLEM)
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
/// Build a PageSession notice payload JSON string (`session`, `session-reset`, `access`,
/// `committed`, `suggestion`, `error`).
#export_name("buildPageNoticeJson")
pub fn build_page_notice_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let kind = j_get_str(root, "type").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string(kind)
  match kind {
    "session" => {
      out["headRevision"] = match j_get_int(root, "headRevision") {
        Some(r) => j_int_val(r)
        None => Json::null()
      }
      out["canEdit"] = Json::boolean(j_get_bool(root, "canEdit").unwrap_or(false))
      match j_get_str(root, "docEpoch") {
        Some(e) => if e.length() > 0 { out["docEpoch"] = Json::string(e) }
        None => ()
      }
    }
    "session-reset" => {
      out["reason"] = Json::string(
        j_get_str(root, "reason").unwrap_or("crdt_lineage_mismatch"),
      )
      match j_get_str(root, "docEpoch") {
        Some(e) => if e.length() > 0 { out["docEpoch"] = Json::string(e) }
        None => ()
      }
    }
    "access" =>
      out["canEdit"] = Json::boolean(j_get_bool(root, "canEdit").unwrap_or(false))
    "committed" => {
      out["revision"] = j_int_val(j_get_int(root, "revision").unwrap_or(0))
      out["headRevision"] = j_int_val(
        j_get_int(root, "headRevision").unwrap_or(0),
      )
      match j_get_str(root, "author") {
        Some(a) => out["author"] = Json::string(a)
        None => ()
      }
    }
    "suggestion" => {
      out["revision"] = j_int_val(j_get_int(root, "revision").unwrap_or(0))
      out["author"] = Json::string(j_get_str(root, "author").unwrap_or(""))
    }
    "error" =>
      out["code"] = Json::string(j_get_str(root, "code").unwrap_or("error"))
    _ => ()
  }
  Json::object(out).stringify()
}

///|
/// Combine `memoryPageWriteBudgetDecision` result with measured metrics into structured
/// bloat-error detail or hygiene warnings.
#export_name("planPageSubmitEditBloatJson")
pub fn plan_page_submit_edit_bloat_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"action\":\"allow\"}"
  }
  let decision = j_get_str(root, "decision").unwrap_or("allow")
  let before_page = j_get_int(root, "beforePageChars").unwrap_or(0)
  let after_page = j_get_int(root, "afterPageChars").unwrap_or(0)
  if decision == "block_growth" {
    let detail : Map[String, Json] = Map([])
    match j_get_obj(root, "hardSection") {
      Some(hs) => {
        detail["sectionId"] = hs.get("id").unwrap_or(Json::string(""))
        detail["sectionTitle"] = hs.get("title").unwrap_or(Json::string(""))
        detail["beforeChars"] = hs.get("before").unwrap_or(j_int_val(0))
        detail["afterChars"] = hs.get("after").unwrap_or(j_int_val(0))
      }
      None => {
        detail["beforeChars"] = j_int_val(before_page)
        detail["afterChars"] = j_int_val(after_page)
      }
    }
    detail["pageBeforeChars"] = j_int_val(before_page)
    detail["pageAfterChars"] = j_int_val(after_page)
    let res : Map[String, Json] = Map([])
    res["action"] = Json::string("block")
    res["detail"] = Json::object(detail)
    return Json::object(res).stringify()
  }
  if decision == "allow_with_warning" {
    let warnings_json = build_bloat_hygiene_warnings_json(input_json)
    let warnings = parse_json_opt(warnings_json).unwrap_or(Json::array([]))
    let res : Map[String, Json] = Map([])
    res["action"] = Json::string("warn")
    res["warnings"] = warnings
    return Json::object(res).stringify()
  }
  "{\"action\":\"allow\"}"
}
