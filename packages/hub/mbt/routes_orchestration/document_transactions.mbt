///|
/// Effect-as-Data planners, error normalizers, span/page range edit appliers,
/// and response assemblers for `packages/hub/src/document-transactions.ts`.

///|
#export_name("statusForAnchorError")
pub fn status_for_anchor_error(code : String) -> Int {
  if code == "document_readonly" {
    403
  } else if code == "target_not_found" {
    404
  } else {
    409
  }
}

///|
#export_name("normalizeAuthorityFailureJson")
pub fn normalize_authority_failure_json(
  kind : String,
  status : Int,
  code : String,
  message : String,
) -> String {
  let (eff_status, readonly_code, conflict_code) = if kind == "page" {
    let st = if status == 409 || code == "page_revision_conflict" {
      409
    } else {
      status
    }
    let ro = if code == "page_agent_suggest_only" {
      "page_agent_suggest_only"
    } else {
      "document_readonly"
    }
    (st, ro, "revision_conflict")
  } else {
    let is_ro = status == 403 ||
      code == "message_not_editable" ||
      code == "forbidden"
    let st = if is_ro { 403 } else { status }
    let cf = if code == "idempotency_conflict" {
      "idempotency_conflict"
    } else if code == "window_mismatch" || code == "overlapping_spans" {
      code
    } else {
      "revision_conflict"
    }
    (st, "document_readonly", cf)
  }
  let (out_code, out_status) = if eff_status == 403 {
    (readonly_code, 403)
  } else if eff_status == 404 {
    ("target_not_found", 404)
  } else if eff_status == 503 {
    (if code.length() > 0 { code } else { "service_unavailable" }, 503)
  } else if eff_status == 409 {
    (conflict_code, 409)
  } else {
    (if code.length() > 0 { code } else { "invalid_request" }, 400)
  }
  let out : Map[String, Json] = Map([])
  out["code"] = Json::string(out_code)
  out["status"] = Json::number(out_status.to_double())
  out["message"] = Json::string(message)
  Json::object(out).stringify()
}

///|
#export_name("documentActorSnapshotJson")
pub fn document_actor_snapshot_json(actor_json : String) -> String {
  let actor = parse_json_obj_opt(actor_json).unwrap_or(Map([]))
  let principal = j_get_obj(actor, "principal").unwrap_or(Map([]))
  let from = j_get_obj(actor, "from").unwrap_or(Map([]))
  let kind = j_get_str(principal, "kind").unwrap_or("")
  let id = j_get_str(principal, "id").unwrap_or("")
  let label = match j_get_str(from, "label") {
    Some(s) => s
    None =>
      match j_get_str(from, "name") {
        Some(s) => s
        None => id
      }
  }
  let name = match j_get_str(from, "name") {
    Some(s) => s
    None => label
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string(kind)
  out["id"] = Json::string(id)
  out["name"] = Json::string(name)
  out["label"] = Json::string(label)
  if kind == "user" {
    out["userId"] = Json::string(id)
  } else {
    out["identityId"] = Json::string(id)
  }
  match j_get_obj(actor, "run") {
    Some(run) =>
      match j_get_nonempty_str(run, "instanceId") {
        Some(iid) => out["instanceId"] = Json::string(iid)
        None => ()
      }
    None => ()
  }
  Json::object(out).stringify()
}

///|
fn doc_source_key(source : Map[String, Json]) -> String {
  if j_get_str(source, "kind").unwrap_or("") == "flow" {
    "0:flow:" + j_get_str(source, "channelId").unwrap_or("")
  } else {
    "1:page:" +
    j_get_str(source, "spaceId").unwrap_or("") +
    ":" +
    j_get_str(source, "pageId").unwrap_or("")
  }
}

///|
fn tx_http_error_json(
  code : String,
  status : Int,
  message : String,
  details : Map[String, Json]?,
) -> String {
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(false)
  out["code"] = Json::string(code)
  out["status"] = Json::number(status.to_double())
  out["message"] = Json::string(message)
  match details {
    Some(d) => out["details"] = Json::object(d)
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("planDocumentTransactionPrepJson")
pub fn plan_document_transaction_prep_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let host_channel_id = j_get_str(obj, "hostChannelId").unwrap_or("")
  let has_patch = j_get_bool(obj, "hasPatch").unwrap_or(false)
  let spans = j_get_arr(obj, "spans").unwrap_or([])
  let span_media_refs = j_get_arr(obj, "spanMediaRefs").unwrap_or([])

  let group_order : Array[String] = []
  let group_sources : Map[String, Map[String, Json]] = Map([])
  let group_edits : Map[String, Array[Map[String, Json]]] = Map([])
  let all_entries : Array[Map[String, Json]] = []

  for item in spans {
    let entry = j_obj(item).unwrap_or(Map([]))
    let span = j_get_obj(entry, "span").unwrap_or(Map([]))
    let source = j_get_obj(span, "source").unwrap_or(Map([]))
    if j_get_str(source, "kind").unwrap_or("") == "flow" &&
      j_get_str(source, "channelId").unwrap_or("") != host_channel_id {
      return tx_http_error_json(
        "cross_flow_transaction_unsupported",
        400,
        "Flow spans inside a Channel document transaction must target the host Flow.",
        None,
      )
    }
    let key = doc_source_key(source)
    if !group_sources.contains(key) {
      group_order.push(key)
      group_sources[key] = source
      group_edits[key] = []
    }
    group_edits[key].push(entry)
    all_entries.push(entry)
  }

  if has_patch {
    let flow_src : Map[String, Json] = Map([])
    flow_src["kind"] = Json::string("flow")
    flow_src["channelId"] = Json::string(host_channel_id)
    let key = doc_source_key(flow_src)
    if !group_sources.contains(key) {
      group_order.push(key)
    }
    group_sources[key] = flow_src
    group_edits[key] = []
  }

  let ordered_keys : Array[String] = []
  for k in group_order {
    ordered_keys.push(k)
  }
  ordered_keys.sort_by(js_str_cmp)
  let has_multiple = ordered_keys.length() > 1

  let transfers : Array[Json] = []
  if has_multiple {
    for k in group_order {
      let dest = group_sources.get(k).unwrap_or(Map([]))
      let dest_kind = j_get_str(dest, "kind").unwrap_or("")
      let to_page = dest_kind == "page"
      let edits = group_edits.get(k).unwrap_or([])
      for idx = 0; idx < edits.length(); idx = idx + 1 {
        let entry = edits[idx]
        let span_idx = j_get_int(entry, "spanIndex").unwrap_or(-1)
        let orig_text = j_get_str(entry, "insertText").unwrap_or("")
        if orig_text.length() == 0 || span_idx < 0 || span_idx >= span_media_refs.length() {
          continue
        }
        let ref_obj = j_obj(span_media_refs[span_idx]).unwrap_or(Map([]))
        let media_files = j_read_str_array(ref_obj.get("media"))
        let file_files = j_read_str_array(ref_obj.get("file"))
        let mut text = orig_text
        let pairs : Array[(String, Array[String])] = [
          ("media", media_files),
          ("file", file_files),
        ]
        for pair in pairs {
          let (kind_name, files) = pair
          for file in files {
            let src_prefix = if to_page { "channel" } else { "page" }
            let dst_prefix = if to_page { "page" } else { "channel" }
            let needle = "xmatrix:" + src_prefix + "-" + kind_name + "/" + file
            let mut found_src : Map[String, Json]? = None
            for cand in all_entries {
              let cspan = j_get_obj(cand, "span").unwrap_or(Map([]))
              let csrc = j_get_obj(cspan, "source").unwrap_or(Map([]))
              if j_get_str(csrc, "kind").unwrap_or("") != dest_kind {
                let exp = j_get_str(cspan, "expectedText").unwrap_or("")
                if index_of_str(exp, needle) >= 0 {
                  found_src = Some(csrc)
                  break
                }
              }
            }
            let page_src = if to_page { Some(dest) } else { found_src }
            match (found_src, page_src) {
              (Some(_), Some(ps)) if j_get_str(ps, "kind").unwrap_or("") == "page" => {
                let tm : Map[String, Json] = Map([])
                tm["pageId"] = Json::string(j_get_str(ps, "pageId").unwrap_or(""))
                tm["hash"] = Json::string(sub_str(file, 0, 64))
                tm["toPage"] = Json::boolean(to_page)
                transfers.push(Json::object(tm))
                text = replace_all_str(
                  text,
                  needle,
                  "xmatrix:" + dst_prefix + "-" + kind_name + "/" + file,
                )
              }
              _ => ()
            }
          }
        }
        if text != orig_text {
          let next_entry : Map[String, Json] = Map([])
          for ek, ev in entry {
            next_entry[ek] = ev
          }
          next_entry["insertText"] = Json::string(text)
          edits[idx] = next_entry
        }
      }
    }
  }

  let placements : Array[Json] = []
  let incoming : Array[Json] = []
  for entry in all_entries {
    let span = j_get_obj(entry, "span").unwrap_or(Map([]))
    let source = j_get_obj(span, "source").unwrap_or(Map([]))
    if j_get_str(source, "kind").unwrap_or("") == "page" {
      match j_get_obj(span, "placement") {
        Some(pl) => {
          let pm : Map[String, Json] = Map([])
          for pk, pv in pl {
            pm[pk] = pv
          }
          pm["pageId"] = Json::string(j_get_str(source, "pageId").unwrap_or(""))
          placements.push(Json::object(pm))
        }
        None => ()
      }
    }
    match j_get_arr(entry, "restoreAttachments") {
      Some(atts) if atts.length() > 0 =>
        incoming.push(
          Json::array([
            Json::object(source),
            span.get("expectedRevision").unwrap_or(Json::number(0.0)),
            Json::array(atts),
          ]),
        )
      _ => ()
    }
  }

  let groups_out : Map[String, Json] = Map([])
  for k in group_order {
    let gm : Map[String, Json] = Map([])
    gm["source"] = Json::object(group_sources.get(k).unwrap_or(Map([])))
    let edits_arr : Array[Json] = []
    for e in group_edits.get(k).unwrap_or([]) {
      edits_arr.push(Json::object(e))
    }
    gm["edits"] = Json::array(edits_arr)
    groups_out[k] = Json::object(gm)
  }

  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["groupOrder"] = j_str_array(group_order)
  out["orderedSourceKeys"] = j_str_array(ordered_keys)
  out["hasMultipleSources"] = Json::boolean(has_multiple)
  out["groups"] = Json::object(groups_out)
  out["transfers"] = Json::array(transfers)
  out["placements"] = Json::array(placements)
  out["incomingRestoreProofs"] = Json::array(incoming)
  Json::object(out).stringify()
}

///|
#export_name("validateFlowSpanOffsetsJson")
pub fn validate_flow_span_offsets_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let actual_rev = j_get_num(obj, "actualRevision").unwrap_or(0.0)
  let expected_rev = j_get_num(obj, "expectedRevision").unwrap_or(0.0)
  if actual_rev != expected_rev {
    let det : Map[String, Json] = Map([])
    det["currentRevision"] = Json::number(actual_rev)
    det["expectedRevision"] = Json::number(expected_rev)
    return tx_http_error_json(
      "revision_conflict",
      409,
      "Flow revision changed (expected " +
      expected_rev.to_int64().to_string() +
      ", current " +
      actual_rev.to_int64().to_string() +
      ").",
      Some(det),
    )
  }
  let has_token = j_get_bool(obj, "hasWindowToken").unwrap_or(false)
  let from = j_get_num(obj, "from").unwrap_or(0.0)
  let to = j_get_num(obj, "to").unwrap_or(0.0)
  let has_start_block = j_get_bool(obj, "hasStartBlockId").unwrap_or(false)

  if has_token {
    let token_rev = j_get_num(obj, "tokenContentRevision").unwrap_or(-1.0)
    if token_rev != expected_rev {
      return tx_http_error_json(
        "window_mismatch",
        409,
        "Span windowToken revision does not match expectedRevision.",
        None,
      )
    }
    let chunk_count = j_get_int(obj, "chunkCount").unwrap_or(0)
    let first_block_null = j_get_bool(obj, "tokenFirstBlockNull").unwrap_or(false)
    if chunk_count == 0 && first_block_null && from == 0.0 && to == 0.0 {
      let ok : Map[String, Json] = Map([])
      ok["ok"] = Json::boolean(true)
      ok["from"] = Json::number(0.0)
      ok["to"] = Json::number(0.0)
      return Json::object(ok).stringify()
    }
    if !j_get_bool(obj, "alignedOk").unwrap_or(false) {
      return tx_http_error_json(
        j_get_str(obj, "alignedCode").unwrap_or("window_mismatch"),
        409,
        j_get_str(obj, "alignedError").unwrap_or("Window alignment failed."),
        None,
      )
    }
    let offset_shift = j_get_num(obj, "alignedOffsetShift").unwrap_or(0.0)
    let sub_end = j_get_num(obj, "alignedSubEnd").unwrap_or(0.0)
    let abs_from = offset_shift + from
    let abs_to = offset_shift + to
    if abs_from < offset_shift || abs_to > sub_end || abs_to < abs_from {
      return tx_http_error_json(
        "window_mismatch",
        409,
        "Flow span offsets fall outside the provided windowToken.",
        None,
      )
    }
    if has_start_block {
      if !j_get_bool(obj, "locatedOk").unwrap_or(false) {
        let lcode = j_get_str(obj, "locatedCode").unwrap_or("window_mismatch")
        return tx_http_error_json(
          lcode,
          status_for_anchor_error(lcode),
          j_get_str(obj, "locatedError").unwrap_or("Anchor location failed."),
          None,
        )
      }
      let doc_start = j_get_num(obj, "locatedDocStart").unwrap_or(-1.0)
      let doc_end = j_get_num(obj, "locatedDocEnd").unwrap_or(-1.0)
      if doc_start != abs_from || doc_end != abs_to {
        return tx_http_error_json(
          "window_mismatch",
          409,
          "Block endpoint offsets disagree with windowToken document offsets.",
          None,
        )
      }
    }
    let ok : Map[String, Json] = Map([])
    ok["ok"] = Json::boolean(true)
    ok["from"] = Json::number(abs_from)
    ok["to"] = Json::number(abs_to)
    return Json::object(ok).stringify()
  }

  if has_start_block {
    if !j_get_bool(obj, "locatedOk").unwrap_or(false) {
      let lcode = j_get_str(obj, "locatedCode").unwrap_or("window_mismatch")
      return tx_http_error_json(
        lcode,
        status_for_anchor_error(lcode),
        j_get_str(obj, "locatedError").unwrap_or("Anchor location failed."),
        None,
      )
    }
    let ok : Map[String, Json] = Map([])
    ok["ok"] = Json::boolean(true)
    ok["from"] = Json::number(j_get_num(obj, "locatedDocStart").unwrap_or(0.0))
    ok["to"] = Json::number(j_get_num(obj, "locatedDocEnd").unwrap_or(0.0))
    return Json::object(ok).stringify()
  }

  if j_get_bool(obj, "hasOlder").unwrap_or(false) {
    return tx_http_error_json(
      "window_mismatch",
      409,
      "Paginated Flow spans require windowToken or block endpoints.",
      None,
    )
  }
  let total_chars = j_get_num(obj, "totalChars").unwrap_or(0.0)
  if from < 0.0 || to < from || to > total_chars {
    return tx_http_error_json(
      "window_mismatch",
      409,
      "Flow span offsets exceed document length.",
      None,
    )
  }
  let ok : Map[String, Json] = Map([])
  ok["ok"] = Json::boolean(true)
  ok["from"] = Json::number(from)
  ok["to"] = Json::number(to)
  Json::object(ok).stringify()
}

///|
#export_name("applyPageRangeEditsJson")
pub fn apply_page_range_edits_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let head_body = j_get_str(obj, "headBody").unwrap_or("")
  let head_rev = j_get_num(obj, "headRevision").unwrap_or(0.0)
  let is_agent = j_get_bool(obj, "isAgent").unwrap_or(false)
  let suggest_only = j_get_bool(obj, "agentSuggestOnly").unwrap_or(false)
  let has_multiple = j_get_bool(obj, "hasMultipleSources").unwrap_or(false)
  let raw_edits = j_get_arr(obj, "edits").unwrap_or([])
  if raw_edits.length() == 0 {
    return tx_http_error_json("invalid_request", 400, "No page edits provided.", None)
  }

  let edits : Array[(Int, Int, Int, String, String, Double)] = []
  let first_exp_rev = j_get_num(
    j_get_obj(j_obj(raw_edits[0]).unwrap_or(Map([])), "span").unwrap_or(Map([])),
    "expectedRevision",
  ).unwrap_or(0.0)
  for item in raw_edits {
    let e = j_obj(item).unwrap_or(Map([]))
    let sp = j_get_obj(e, "span").unwrap_or(Map([]))
    let exp_rev = j_get_num(sp, "expectedRevision").unwrap_or(0.0)
    if exp_rev != first_exp_rev {
      return tx_http_error_json(
        "revision_conflict",
        409,
        "Conflicting expectedRevision values for the same Page in one transaction.",
        None,
      )
    }
    edits.push((
      j_get_int(e, "spanIndex").unwrap_or(0),
      j_get_int(sp, "from").unwrap_or(-1),
      j_get_int(sp, "to").unwrap_or(-1),
      j_get_str(sp, "expectedText").unwrap_or(""),
      j_get_str(e, "insertText").unwrap_or(""),
      exp_rev,
    ))
  }

  if is_agent && suggest_only && (has_multiple || edits.length() > 0) {
    return tx_http_error_json(
      "document_readonly",
      403,
      "Direct document range transactions cannot mutate an agent-suggest-only page.",
      None,
    )
  }
  if head_rev != first_exp_rev {
    let det : Map[String, Json] = Map([])
    det["currentRevision"] = Json::number(head_rev)
    det["expectedRevision"] = Json::number(first_exp_rev)
    return tx_http_error_json(
      "revision_conflict",
      409,
      "Page revision changed (expected " +
      first_exp_rev.to_int64().to_string() +
      ", current " +
      head_rev.to_int64().to_string() +
      ").",
      Some(det),
    )
  }

  edits.sort_by(fn(a, b) {
    if a.1 != b.1 {
      a.1 - b.1
    } else if a.2 != b.2 {
      a.2 - b.2
    } else {
      a.0 - b.0
    }
  })

  let body_len = head_body.length()
  let mut cursor = 0
  let mut out_len = 0
  let sb = StringBuilder()
  let source_edits_out : Array[Json] = []
  let inverses_out : Array[Json] = []

  for ed in edits {
    let (span_index, from, to, expected_text, insert_text, _) = ed
    if from < 0 || to < from || to > body_len {
      return tx_http_error_json(
        "window_mismatch",
        409,
        "Page span offsets exceed the current page length.",
        None,
      )
    }
    if from < cursor {
      return tx_http_error_json(
        "overlapping_spans",
        409,
        "Overlapping edit spans on the same Page are refused.",
        None,
      )
    }
    let actual_slice = sub_str(head_body, from, to)
    if actual_slice != expected_text {
      return tx_http_error_json(
        "revision_conflict",
        409,
        "Page text changed inside the selected range.",
        None,
      )
    }
    let keep = sub_str(head_body, cursor, from)
    sb.write_string(keep)
    sb.write_string(insert_text)
    out_len = out_len + keep.length()
    let inv : Map[String, Json] = Map([])
    inv["spanIndex"] = Json::number(span_index.to_double())
    inv["from"] = Json::number(out_len.to_double())
    inv["to"] = Json::number((out_len + insert_text.length()).to_double())
    inv["expectedText"] = Json::string(insert_text)
    inv["restoreText"] = Json::string(actual_slice)
    inverses_out.push(Json::object(inv))
    let se : Map[String, Json] = Map([])
    se["from"] = Json::number(from.to_double())
    se["to"] = Json::number(to.to_double())
    se["insert"] = Json::string(insert_text)
    source_edits_out.push(Json::object(se))
    out_len = out_len + insert_text.length()
    cursor = to
  }
  sb.write_string(sub_str(head_body, cursor, body_len))

  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["expectedRevision"] = Json::number(first_exp_rev)
  out["nextPageBody"] = Json::string(sb.to_string())
  out["sourceEdits"] = Json::array(source_edits_out)
  out["pendingInverses"] = Json::array(inverses_out)
  Json::object(out).stringify()
}

///|
#export_name("planFlowPostCommitRawMessagesJson")
pub fn plan_flow_post_commit_raw_messages_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let raw_messages = j_get_arr(obj, "rawMessages").unwrap_or([])
  let edited_entries = j_get_arr(obj, "editedMessages").unwrap_or([])
  let removed_ids = j_read_str_array(obj.get("removedBlockIds"))
  let fallback_now = j_get_str(obj, "fallbackNowIso").unwrap_or("")
  let committed_at = j_get_nonempty_str(obj, "committedAt").unwrap_or(fallback_now)

  let edited_by_id : Map[String, Map[String, Json]] = Map([])
  let updated_blocks : Array[Json] = []
  for item in edited_entries {
    let entry = j_obj(item).unwrap_or(Map([]))
    let msg = j_get_obj(entry, "message").unwrap_or(Map([]))
    let block_id = j_get_str(msg, "messageId").unwrap_or("")
    if block_id.length() == 0 {
      continue
    }
    edited_by_id[block_id] = msg
    let ub : Map[String, Json] = Map([])
    ub["blockId"] = Json::string(block_id)
    ub["entityVersion"] = Json::number(j_get_num(msg, "entityVersion").unwrap_or(1.0))
    ub["body"] = Json::string(j_get_str(msg, "body").unwrap_or(""))
    j_set_opt_num(ub, "sequence", j_get_num(msg, "sequence"))
    j_set_opt_str(ub, "position", j_get_str(msg, "position"))
    ub["editedAt"] = Json::string(j_get_str(msg, "editedAt").unwrap_or(fallback_now))
    ub["message"] = Json::object(msg)
    updated_blocks.push(Json::object(ub))
  }

  let next_raw : Array[Json] = []
  for item in raw_messages {
    let msg = j_obj(item).unwrap_or(Map([]))
    let mid = j_get_str(msg, "messageId").unwrap_or("")
    if str_array_contains(removed_ids, mid) {
      let m : Map[String, Json] = Map([])
      for k, v in msg {
        m[k] = v
      }
      m["body"] = Json::string("")
      m["attachments"] = Json::array([])
      m["hasAttachments"] = Json::boolean(false)
      m["recalledAt"] = Json::string(committed_at)
      next_raw.push(Json::object(m))
    } else {
      match edited_by_id.get(mid) {
        Some(updated) => {
          let m : Map[String, Json] = Map([])
          for k, v in msg {
            m[k] = v
          }
          m["recalledAt"] = Json::null()
          m["body"] = Json::string(
            match j_get_str(updated, "body") {
              Some(b) => b
              None => j_get_str(msg, "body").unwrap_or("")
            },
          )
          m["entityVersion"] = Json::number(
            match j_get_num(updated, "entityVersion") {
              Some(v) => v
              None => j_get_num(msg, "entityVersion").unwrap_or(1.0)
            },
          )
          match updated.get("attachments") {
            Some(Array(atts)) => {
              m["attachments"] = Json::array(atts)
              m["hasAttachments"] = Json::boolean(atts.length() > 0)
            }
            _ =>
              match msg.get("attachments") {
                Some(Array(atts)) => {
                  m["attachments"] = Json::array(atts)
                  m["hasAttachments"] = Json::boolean(atts.length() > 0)
                }
                Some(Null) => {
                  m["attachments"] = Json::null()
                  m["hasAttachments"] = Json::boolean(false)
                }
                _ => ()
              }
          }
          next_raw.push(Json::object(m))
        }
        None => next_raw.push(Json::object(msg))
      }
    }
  }

  let out : Map[String, Json] = Map([])
  out["updatedBlocks"] = Json::array(updated_blocks)
  out["nextRawMessages"] = Json::array(next_raw)
  Json::object(out).stringify()
}

///|
#export_name("planFlowChangedChunksJson")
pub fn plan_flow_changed_chunks_json(
  prior_chunks_json : String,
  next_chunks_json : String,
  forward_edits_json : String,
) -> String {
  let by_block : Map[String, Map[String, Json]] = Map([])
  match parse_json_opt(prior_chunks_json) {
    Some(Array(chunks)) =>
      for item in chunks {
        match j_obj(item) {
          Some(c) => {
            let cid = j_get_str(c, "chunkId").unwrap_or("")
            if cid.length() > 0 {
              by_block[cid] = c
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  let fwd_edits = match parse_json_opt(forward_edits_json) {
    Some(Array(a)) => a
    _ => []
  }
  let out : Array[Json] = []
  match parse_json_opt(next_chunks_json) {
    Some(Array(next_chunks)) =>
      for item in next_chunks {
        let chunk = j_obj(item).unwrap_or(Map([]))
        let cid = j_get_str(chunk, "chunkId").unwrap_or("")
        let next_body = j_get_str(chunk, "body").unwrap_or("")
        match by_block.get(cid) {
          Some(prior) => {
            let prior_body = j_get_str(prior, "body").unwrap_or("")
            if prior_body == next_body {
              continue
            }
            let p_start = j_get_num(prior, "start").unwrap_or(0.0)
            let p_end = j_get_num(prior, "end").unwrap_or(0.0)
            let local_edits : Array[Json] = []
            for fe in fwd_edits {
              let fm = j_obj(fe).unwrap_or(Map([]))
              let ef = j_get_num(fm, "from").unwrap_or(-1.0)
              let et = j_get_num(fm, "to").unwrap_or(-1.0)
              if ef >= p_start && et <= p_end {
                let le : Map[String, Json] = Map([])
                le["from"] = Json::number(ef - p_start)
                le["to"] = Json::number(et - p_start)
                le["insert"] = Json::string(j_get_str(fm, "insertText").unwrap_or(""))
                local_edits.push(Json::object(le))
              }
            }
            let cm : Map[String, Json] = Map([])
            cm["blockId"] = Json::string(cid)
            cm["priorBody"] = Json::string(prior_body)
            cm["nextBody"] = Json::string(next_body)
            cm["localEdits"] = Json::array(local_edits)
            out.push(Json::object(cm))
          }
          None => ()
        }
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("normalizeUndoTransactionSpansJson")
pub fn normalize_undo_transaction_spans_json(request_json : String) -> String {
  let req = parse_json_obj_opt(request_json).unwrap_or(Map([]))
  let undo = j_get_obj(req, "undo").unwrap_or(Map([]))
  let group_id = j_get_str(undo, "transactionGroupId").unwrap_or("")
  let invs = j_get_arr(undo, "inverseSpans").unwrap_or([])
  let spans_out : Array[Json] = []
  for idx = 0; idx < invs.length(); idx = idx + 1 {
    let inv = j_obj(invs[idx]).unwrap_or(Map([]))
    let sp : Map[String, Json] = Map([])
    match inv.get("source") {
      Some(s) => sp["source"] = s
      None => ()
    }
    match inv.get("expectedRevision") {
      Some(r) => sp["expectedRevision"] = r
      None => ()
    }
    match inv.get("from") {
      Some(f) => sp["from"] = f
      None => ()
    }
    match inv.get("to") {
      Some(t) => sp["to"] = t
      None => ()
    }
    match inv.get("windowToken") {
      Some(wt) if !(wt is Null) => sp["windowToken"] = wt
      _ => ()
    }
    match j_get_nonempty_str(inv, "startBlockId") {
      Some(sb) => {
        sp["startBlockId"] = Json::string(sb)
        sp["startCharOffset"] = Json::number(
          j_get_num(inv, "startCharOffset").unwrap_or(0.0),
        )
      }
      None => ()
    }
    match j_get_nonempty_str(inv, "endBlockId") {
      Some(eb) => {
        sp["endBlockId"] = Json::string(eb)
        sp["endCharOffset"] = Json::number(
          j_get_num(inv, "endCharOffset").unwrap_or(0.0),
        )
      }
      None => ()
    }
    match inv.get("expectedText") {
      Some(et) => sp["expectedText"] = et
      None => ()
    }
    match j_get_arr(inv, "removeAttachmentIds") {
      Some(ids) if ids.length() > 0 => sp["removeAttachmentIds"] = Json::array(ids)
      _ => ()
    }
    let entry : Map[String, Json] = Map([])
    entry["spanIndex"] = Json::number(idx.to_double())
    entry["span"] = Json::object(sp)
    entry["insertText"] = Json::string(j_get_str(inv, "restoreText").unwrap_or(""))
    match inv.get("restoreAttachments") {
      Some(ra) if !(ra is Null) => entry["restoreAttachments"] = ra
      _ => ()
    }
    spans_out.push(Json::object(entry))
  }
  let out : Map[String, Json] = Map([])
  out["spans"] = Json::array(spans_out)
  out["incomingClearProofPrefix"] = Json::string("tx-clear:" + group_id)
  Json::object(out).stringify()
}

///|
#export_name("formatUnifiedPatchResponseJson")
pub fn format_unified_patch_response_json(
  mode : String,
  tx_response_json : String,
) -> String {
  let tx = parse_json_obj_opt(tx_response_json).unwrap_or(Map([]))
  let results = j_get_arr(tx, "results").unwrap_or([])
  let first = if results.length() > 0 {
    j_obj(results[0]).unwrap_or(Map([]))
  } else {
    Map([])
  }
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["mode"] = Json::string(mode)
  for k, v in first {
    if k != "source" && k != "appliedFrom" && k != "appliedTo" && k != "newRevision" {
      out[k] = v
    }
  }
  out["appliedStart"] = first.get("appliedFrom").unwrap_or(Json::number(0.0))
  out["appliedEnd"] = first.get("appliedTo").unwrap_or(Json::number(0.0))
  let evict_len = match j_get_arr(first, "evictBlockIds") {
    Some(a) => a.length()
    None => 0
  }
  out["mutatedChunks"] = Json::number(evict_len.to_double())
  out["contentRevision"] = first.get("newRevision").unwrap_or(Json::number(0.0))
  match tx.get("undo") {
    Some(u) => out["undo"] = u
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("buildFlowReceiptAndInversesJson")
pub fn build_flow_receipt_and_inverses_json(input_json : String) -> String {
  let obj = parse_json_obj_opt(input_json).unwrap_or(Map([]))
  let source = obj.get("source").unwrap_or(Json::object(Map([])))
  let new_rev = j_get_num(obj, "newRevision").unwrap_or(0.0)
  let updated_blocks = j_get_arr(obj, "updatedBlocks").unwrap_or([])
  let removed_ids = j_read_str_array(obj.get("removedBlockIds"))
  let evict : Array[String] = []
  for b in updated_blocks {
    let bid = j_get_str(j_obj(b).unwrap_or(Map([])), "blockId").unwrap_or("")
    if bid.length() > 0 && !str_array_contains(evict, bid) {
      evict.push(bid)
    }
  }
  for r in removed_ids {
    if !str_array_contains(evict, r) {
      evict.push(r)
    }
  }
  let receipt : Map[String, Json] = Map([])
  receipt["source"] = source
  receipt["newRevision"] = Json::number(new_rev)
  receipt["appliedFrom"] = obj.get("appliedFrom").unwrap_or(Json::number(0.0))
  receipt["appliedTo"] = obj.get("appliedTo").unwrap_or(Json::number(0.0))
  receipt["totalChars"] = obj.get("totalChars").unwrap_or(Json::number(0.0))
  match obj.get("windowToken") {
    Some(wt) if !(wt is Null) => receipt["windowToken"] = wt
    _ => ()
  }
  receipt["blocks"] = obj.get("blocks").unwrap_or(Json::array([]))
  receipt["updatedBlocks"] = Json::array(updated_blocks)
  receipt["removedBlockIds"] = j_str_array(removed_ids)
  receipt["evictBlockIds"] = j_str_array(evict)
  match j_get_nonempty_str(obj, "appendedBlockId") {
    Some(ab) => {
      receipt["focusBlockId"] = Json::string(ab)
      receipt["focusCharOffset"] = obj.get("appendedBodyLength").unwrap_or(Json::number(0.0))
    }
    None =>
      match j_get_obj(obj, "cursorAnchor") {
        Some(ca) => {
          receipt["focusBlockId"] = ca.get("startChunkId").unwrap_or(Json::string(""))
          receipt["focusCharOffset"] = ca.get("startCharOffset").unwrap_or(Json::number(0.0))
        }
        None => ()
      }
  }

  let inverses_out : Array[Json] = []
  let inv_edits = j_get_arr(obj, "inverseEdits").unwrap_or([])
  let span_indices = j_get_arr(obj, "spanIndices").unwrap_or([])
  let is_patch = j_get_bool(obj, "isPatch").unwrap_or(false)
  let clears_all = j_get_bool(obj, "clearsEntireWindow").unwrap_or(false)
  let anchor_id = j_get_nonempty_str(obj, "clearedAnchorBlockId")
  for i = 0; i < inv_edits.length(); i = i + 1 {
    let inv = j_obj(inv_edits[i]).unwrap_or(Map([]))
    let idx = if is_patch {
      i.to_double()
    } else if i < span_indices.length() {
      match span_indices[i] {
        Number(n, ..) => n
        _ => i.to_double()
      }
    } else {
      i.to_double()
    }
    let m : Map[String, Json] = Map([])
    m["source"] = source
    m["expectedRevision"] = Json::number(new_rev)
    match obj.get("windowToken") {
      Some(wt) if !(wt is Null) => m["windowToken"] = wt
      _ => ()
    }
    if clears_all {
      match anchor_id {
        Some(aid) => {
          m["startBlockId"] = Json::string(aid)
          m["startCharOffset"] = Json::number(0.0)
        }
        None => ()
      }
    }
    for k, v in inv {
      m[k] = v
    }
    let wrap : Map[String, Json] = Map([])
    wrap["spanIndex"] = Json::number(idx)
    wrap["inverse"] = Json::object(m)
    inverses_out.push(Json::object(wrap))
  }

  let out : Map[String, Json] = Map([])
  out["receipt"] = Json::object(receipt)
  out["inverses"] = Json::array(inverses_out)
  Json::object(out).stringify()
}
