///|
fn hwp_message_repo_entries() -> Array[(String, Array[String])] {
  let ma = ["postgres-message-authority.ts"]
  [
    ("append", ma),
    ("edit", ma),
    ("prepareAppend", ma),
    ("reconcileAppend", ma),
    ("reserveAppendSequence", ma),
    ("updatePrepared", ma),
    ("applyDocumentPatchBatch", ma),
    ("applyDocumentPatchBatchInTx", ma),
    ("undoBlockRevision", ma),
    ("moveMessage", ma),
    ("revertMessageMove", ma),
    ("mutateCollection", ma),
    ("settleQuestionnaire", ma),
    ("annotateAsSystem", ma),
    ("patchSystemAnnotation", ma),
    ("repairSenderSnapshots", ma),
    ("tombstone", ma),
    ("acknowledge", ma),
    (
      "lockDocumentRevisionInTx",
      [
        "channel-document-comments-store.ts",
        "document-transactions.ts",
        "postgres-message-authority.ts",
      ],
    ),
  ]
}

///|
fn hwp_page_repo_entries() -> Array[(String, Array[String])] {
  let pd = ["page-session-do.ts"]
  let pr = ["index-routes-pages.ts"]
  let sd = ["space-dream.ts"]
  let pb = ["page-briefing.ts"]
  [
    ("edit", pd),
    ("remove", pd),
    ("reopenCoWriting", pd),
    ("editInTransaction", ["document-transactions.ts"]),
    ("importNotionPages", ["notion-migration.ts"]),
    ("create", ["index-routes-pages.ts", "index-routes-page-git.ts", "memory-organizer.ts"]),
    ("update", ["index-routes-pages.ts", "space-dream.ts"]),
    ("promote", pr),
    ("purge", pr),
    ("publish", pr),
    ("addGuests", pr),
    ("removeGuest", pr),
    ("unlink", pr),
    ("unlinkPage", pr),
    ("createComment", pr),
    ("replyComment", pr),
    ("updateComment", pr),
    ("endCoWriting", pr),
    ("setSummary", pr),
    ("markOverviewSeen", pr),
    ("markRead", pr),
    ("markResultHandled", pr),
    ("reviewSuggestions", pr),
    ("recordSummary", ["page-summary-answer.ts"]),
    ("recordCursorTrail", ["index-routes-pages.ts", "page-session-client.ts"]),
    ("startCoWriting", ["index-routes-pages.ts", "page-change-delivery.ts"]),
    ("startDream", sd),
    ("recordDream", sd),
    ("setDreamProposalState", sd),
    ("startBriefing", pb),
    ("recordBriefing", pb),
    ("noteBriefingReader", pb),
    ("takeBriefingReader", pb),
    ("briefingReaderDueAt", pb),
    ("linkReferences", ["product-message-post-commit.ts"]),
    (
      "link",
      [
        "github-pre-review.ts",
        "index-routes-pages.ts",
        "memory-organizer.ts",
        "norn-branches.ts",
        "norn-page-programs.ts",
        "page-change-delivery.ts",
        "space-dream.ts",
      ],
    ),
  ]
}

///|
pub fn hwp_get_write_port_policies_json() -> String {
  let msg : Array[Json] = []
  for e in hwp_message_repo_entries() {
    msg.push(Json::array([Json::string(e.0), json_str_array(e.1)]))
  }
  let page : Array[Json] = []
  for e in hwp_page_repo_entries() {
    page.push(Json::array([Json::string(e.0), json_str_array(e.1)]))
  }
  let out : Map[String, Json] = Map([])
  out.set("message", Json::array(msg))
  out.set("page", Json::array(page))
  Json::object(out).stringify()
}

///|
fn hwp_lookup_allowed(repo_class : String, member_name : String) -> Array[String]? {
  let entries = if repo_class == "PostgresMessageRepository" {
    hwp_message_repo_entries()
  } else if repo_class == "PostgresPageRepository" {
    hwp_page_repo_entries()
  } else {
    return None
  }
  for e in entries {
    if e.0 == member_name {
      return Some(e.1)
    }
  }
  None
}

///|
pub fn hwp_evaluate_access_events_json(events_json : String) -> String {
  let events = match parse_json_safe(events_json) {
    Some(Array(a)) => a
    _ => []
  }
  let violations : Array[Json] = []
  for ev_val in events {
    let ev = match j_obj(ev_val) {
      Some(m) => m
      None => continue
    }
    let kind = obj_get_str(ev, "kind", "")
    let rel = obj_get_str(ev, "rel", "")
    let line = obj_get_int(ev, "line", 1)
    let repo_class = obj_get_str(ev, "repoClass", "")
    let member_name = obj_get_str(ev, "member", "")
    let file = "packages/hub/src/" + rel
    if kind == "member" {
      match hwp_lookup_allowed(repo_class, member_name) {
        Some(allowed) =>
          if !ci_str_in_array(allowed, rel) {
            let v : Map[String, Json] = Map([])
            v.set("file", Json::string(file))
            v.set("line", Json::number(line.to_double()))
            v.set("rule", Json::string("unauthorized-write-port"))
            v.set(
              "message",
              Json::string(
                repo_class +
                "." +
                member_name +
                " is closed to [" +
                join_strs(allowed, ", ") +
                "]; unauthorized access in " +
                rel +
                ".",
              ),
            )
            violations.push(Json::object(v))
          }
        None => ()
      }
    } else if kind == "dynamic-bracket" {
      let v : Map[String, Json] = Map([])
      v.set("file", Json::string(file))
      v.set("line", Json::number(line.to_double()))
      v.set("rule", Json::string("dynamic-write-port-access"))
      v.set(
        "message",
        Json::string(
          "Dynamic bracket access on " +
          repo_class +
          " is forbidden (bypasses static write-port closure).",
        ),
      )
      violations.push(Json::object(v))
    } else if kind == "rest-destructure" {
      let v : Map[String, Json] = Map([])
      v.set("file", Json::string(file))
      v.set("line", Json::number(line.to_double()))
      v.set("rule", Json::string("rest-destructure-write-port"))
      v.set(
        "message",
        Json::string(
          "Rest-destructuring " +
          repo_class +
          " is forbidden (bypasses static write-port closure).",
        ),
      )
      violations.push(Json::object(v))
    } else if kind == "cast-escape" {
      let v : Map[String, Json] = Map([])
      v.set("file", Json::string(file))
      v.set("line", Json::number(line.to_double()))
      v.set("rule", Json::string("repository-cast-escape"))
      v.set(
        "message",
        Json::string(
          "Casting " +
          repo_class +
          " to any/unknown is forbidden (bypasses static write-port closure).",
        ),
      )
      violations.push(Json::object(v))
    }
  }
  Json::array(violations).stringify()
}

///|
pub fn hwp_resolve_cache_dir_json(raw_val : String, home : String) -> String {
  let raw = trim_str(raw_val)
  if raw.length() == 0 {
    return ci_ok(Json::null())
  }
  if raw == "/.cache" || str_starts_with(raw, "/.cache/") {
    let gha_expr = StringBuilder()
    gha_expr.write_char('$')
    gha_expr.write_string("{{ env.HOME }}")
    return ci_err(
      "Refusing root-relative XMATRIX_HUB_TYPECHECK_CACHE_DIR=" +
      Json::string(raw).stringify() +
      " (likely caused by an empty GitHub Actions `" +
      gha_expr.to_string() +
      "` expression; expand $HOME in bash or use ~/.cache/...)",
    )
  }
  if raw == "~" {
    return ci_ok(Json::string(home))
  }
  if str_starts_with(raw, "~/") {
    let sep = if str_contains(home, "\\") { "\\" } else { "/" }
    let base = if str_ends_with(home, "/") || str_ends_with(home, "\\") {
      home
    } else {
      home + sep
    }
    return ci_ok(Json::string(base + slice_str(raw, 2, raw.length())))
  }
  ci_ok(Json::string(raw))
}

///|
pub fn hwp_resolve_cache_mode_json(raw_val : String) -> String {
  let raw = to_lower_ascii(trim_str(raw_val))
  if raw.length() == 0 || raw == "read-write" {
    return ci_ok(Json::string("read-write"))
  }
  if raw == "write-only" || raw == "off" {
    return ci_ok(Json::string(raw))
  }
  ci_err(
    "Unsupported XMATRIX_HUB_TYPECHECK_CACHE_MODE=" +
    Json::string(raw_val).stringify() +
    " (expected read-write, write-only, or off)",
  )
}

///|
pub fn hwp_evaluate_cache_meta_json(
  cache_mode : String,
  has_build_info : Bool,
  has_meta : Bool,
  raw_meta : String,
  schema_version : Int,
  ts_version : String,
  hub_dir : String,
  cache_dir : String,
  config_fingerprint : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if cache_mode == "write-only" {
    out.set("cacheStatus", Json::string("write-only"))
    out.set("invalidationReason", Json::null())
    out.set("clearCache", Json::boolean(true))
    return Json::object(out).stringify()
  }
  if !has_build_info || !has_meta {
    out.set("cacheStatus", Json::string("miss"))
    out.set("invalidationReason", Json::null())
    out.set("clearCache", Json::boolean(true))
    return Json::object(out).stringify()
  }
  let reason = match parse_json_safe(raw_meta) {
    Some(Object(meta)) =>
      if obj_get_int(meta, "schemaVersion", -1) != schema_version {
        "schema-mismatch"
      } else if obj_get_str(meta, "tsVersion", "") != ts_version {
        "ts-version-mismatch"
      } else if obj_get_str(meta, "hubDir", "") != hub_dir {
        "hub-dir-mismatch"
      } else if obj_get_str(meta, "cacheDir", "") != cache_dir {
        "cache-dir-mismatch"
      } else if obj_get_str(meta, "configFingerprint", "") != config_fingerprint {
        "config-fingerprint-mismatch"
      } else {
        ""
      }
    _ => "corrupt-meta"
  }
  if reason.length() > 0 {
    out.set("cacheStatus", Json::string("invalidated"))
    out.set("invalidationReason", Json::string(reason))
    out.set("clearCache", Json::boolean(true))
  } else {
    out.set("cacheStatus", Json::string("warm"))
    out.set("invalidationReason", Json::null())
    out.set("clearCache", Json::boolean(false))
  }
  Json::object(out).stringify()
}
