///|
let max_channel_document_revisions : Int = 100

///|
priv struct HistAuthor {
  kind : String
  id : String
  label : String
}

///|
priv struct HistMutation {
  block_id : String
  at_ms : Double
  created_at : String
  kind : String
  authors : Array[HistAuthor]
  body : String
  order_hint : Int
}

///|
fn hist_normalize_author_kind(kind : String?) -> String {
  match kind {
    Some("agent") => "agent"
    _ => "user"
  }
}

///|
fn hist_message_author_of(msg : Map[String, Json]) -> HistAuthor {
  let from_opt = j_get_obj(msg, "from")
  let kind = match from_opt {
    Some(f) => hist_normalize_author_kind(j_get_str(f, "kind"))
    None => "user"
  }
  let raw_id = match from_opt {
    Some(f) =>
      match j_get_str(f, "instanceId") {
        Some(s) => if s.length() > 0 { s } else { j_get_str(f, "id").unwrap_or("unknown") }
        None => j_get_str(f, "id").unwrap_or("unknown")
      }
    None => "unknown"
  }
  let trimmed_id = js_trim(if raw_id.length() > 0 { raw_id } else { "unknown" })
  let id = if trimmed_id.length() > 0 { trimmed_id } else { "unknown" }
  let raw_name = match from_opt {
    Some(f) => j_get_str(f, "name").unwrap_or("")
    None => ""
  }
  let trimmed_label = js_trim(if raw_name.length() > 0 { raw_name } else { id })
  let label = if trimmed_label.length() > 0 { trimmed_label } else { id }
  { kind, id, label }
}

///|
fn hist_block_rev_authors(
  rev : Map[String, Json],
  fallback : HistAuthor,
) -> Array[HistAuthor] {
  let arr = match j_get_arr(rev, "authors") {
    Some(a) => if a.length() == 0 { return [fallback] } else { a }
    None => return [fallback]
  }
  let out : Array[HistAuthor] = []
  for item in arr {
    if item is Object(am) {
      let kind = hist_normalize_author_kind(j_get_str(am, "kind"))
      let raw_id = j_get_str(am, "id").unwrap_or("")
      let id = if raw_id.length() > 0 { raw_id } else { fallback.id }
      let raw_label = match j_get_str(am, "label") {
        Some(s) => if s.length() > 0 { s } else { raw_id }
        None => raw_id
      }
      let trimmed = js_trim(
        if raw_label.length() > 0 { raw_label } else { fallback.label },
      )
      let label = if trimmed.length() > 0 { trimmed } else { fallback.label }
      out.push({ kind, id, label })
    }
  }
  if out.length() == 0 { [fallback] } else { out }
}

///|
fn hist_map_revision_kind(kind : String) -> String {
  if kind == "restore" {
    "restore"
  } else if kind == "purge" || kind == "recall" || kind == "delete" {
    "purge"
  } else {
    "edit"
  }
}

///|
fn hist_parse_time_ms(iso : String?, fallback : Double) -> Double {
  match iso {
    Some(s) =>
      if s.length() == 0 {
        fallback
      } else {
        match parse_iso_datetime_ms(s) {
          Some(ms) => ms
          None => fallback
        }
      }
    None => fallback
  }
}

///|
fn hist_join_ordered_bodies(
  ordered_ids : Array[String],
  state : Map[String, String],
) -> String {
  let parts : Array[String] = []
  for id in ordered_ids {
    match state.get(id) {
      Some(body) =>
        if js_trim(body).length() > 0 {
          parts.push(body)
        }
      None => ()
    }
  }
  join_strings(parts, "\n\n")
}

///|
fn hist_author_to_json(a : HistAuthor) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string(a.kind)
  m["id"] = Json::string(a.id)
  m["label"] = Json::string(a.label)
  Json::object(m)
}

///|
#export_name("buildChannelDocumentHistoryJson")
pub fn build_channel_document_history_json(
  visible_messages_json : String,
  block_revisions_json : String,
) -> String {
  let visible = match parse_json_opt(visible_messages_json) {
    Some(Array(a)) => a
    _ => []
  }
  if visible.length() == 0 {
    return "{\"headRevision\":0,\"revisions\":[],\"snapshots\":[]}"
  }
  let block_revs_map = match parse_json_opt(block_revisions_json) {
    Some(Object(m)) => m
    _ => Map([])
  }

  let ordered_ids : Array[String] = []
  let mutations : Array[HistMutation] = []

  for idx = 0; idx < visible.length(); idx = idx + 1 {
    let msg = match visible[idx] {
      Object(m) => m
      _ => continue
    }
    let message_id = j_get_str(msg, "messageId").unwrap_or("")
    let msg_body = j_get_str(msg, "body").unwrap_or("")
    ordered_ids.push(message_id)
    let fallback_author = hist_message_author_of(msg)
    let sent_at = j_get_str(msg, "sentAt").unwrap_or("")
    let created_iso = if sent_at.length() > 0 {
      sent_at
    } else {
      "1970-01-01T00:00:00.000Z"
    }
    let created_ms = hist_parse_time_ms(Some(created_iso), idx.to_double())

    let block_revs : Array[Map[String, Json]] = []
    match j_get_arr(block_revs_map, message_id) {
      Some(arr) =>
        for item in arr {
          if item is Object(rm) {
            block_revs.push(rm)
          }
        }
      None => ()
    }

    if block_revs.length() > 0 {
      block_revs.sort_by(fn(a, b) {
        let ra = j_get_num(a, "revision").unwrap_or(0.0)
        let rb = j_get_num(b, "revision").unwrap_or(0.0)
        if ra < rb { -1 } else if ra > rb { 1 } else { 0 }
      })
      for rev in block_revs {
        let rev_body = match j_get_str(rev, "body") {
          Some(b) => b
          None => continue
        }
        let rev_num = j_get_num(rev, "revision").unwrap_or(0.0).to_int()
        let updated_at = j_get_str(rev, "updatedAt").unwrap_or("")
        let rev_created = j_get_str(rev, "createdAt").unwrap_or("")
        let ts = if updated_at.length() > 0 {
          updated_at
        } else if rev_created.length() > 0 {
          rev_created
        } else {
          created_iso
        }
        mutations.push({
          block_id: message_id,
          at_ms: hist_parse_time_ms(Some(ts), created_ms + rev_num.to_double()),
          created_at: ts,
          kind: hist_map_revision_kind(j_get_str(rev, "kind").unwrap_or("")),
          authors: hist_block_rev_authors(rev, fallback_author),
          body: rev_body,
          order_hint: idx * 1000 + rev_num,
        })
      }
      let last_rev = block_revs[block_revs.length() - 1]
      let last_recorded_body = j_get_str(last_rev, "body")
      if last_recorded_body != Some(msg_body) {
        let edited_at = j_get_str(msg, "editedAt").unwrap_or("")
        let ts = if edited_at.length() > 0 { edited_at } else { created_iso }
        mutations.push({
          block_id: message_id,
          at_ms: hist_parse_time_ms(Some(ts), created_ms + 999.0),
          created_at: ts,
          kind: "edit",
          authors: [fallback_author],
          body: msg_body,
          order_hint: idx * 1000 + 999,
        })
      }
    } else {
      mutations.push({
        block_id: message_id,
        at_ms: created_ms,
        created_at: created_iso,
        kind: "edit",
        authors: [fallback_author],
        body: msg_body,
        order_hint: idx * 1000,
      })
    }
  }

  mutations.sort_by(fn(a, b) {
    if a.at_ms < b.at_ms {
      -1
    } else if a.at_ms > b.at_ms {
      1
    } else if a.order_hint < b.order_hint {
      -1
    } else if a.order_hint > b.order_hint {
      1
    } else {
      0
    }
  })

  let running : Map[String, String] = Map([])
  let mut start_idx = 0
  if mutations.length() > max_channel_document_revisions {
    start_idx = mutations.length() - max_channel_document_revisions
    for i = 0; i < start_idx; i = i + 1 {
      let m = mutations[i]
      running[m.block_id] = m.body
    }
  }

  let snapshots : Array[Json] = []
  let revisions_asc : Array[Json] = []

  for i = start_idx; i < mutations.length(); i = i + 1 {
    let m = mutations[i]
    running[m.block_id] = m.body
    let rev_number = revisions_asc.length() + 1
    let body = hist_join_ordered_bodies(ordered_ids, running)
    let snap : Map[String, Json] = Map([])
    snap["body"] = Json::string(body)
    snap["createdAt"] = Json::string(m.created_at)
    snapshots.push(Json::object(snap))

    let authors_json : Array[Json] = []
    for a in m.authors {
      authors_json.push(hist_author_to_json(a))
    }
    let rev_obj : Map[String, Json] = Map([])
    rev_obj["revision"] = Json::number(rev_number.to_double())
    rev_obj["kind"] = Json::string(m.kind)
    rev_obj["basedOnRevision"] = if rev_number > 1 {
      Json::number((rev_number - 1).to_double())
    } else {
      Json::null()
    }
    rev_obj["authors"] = Json::array(authors_json)
    rev_obj["createdAt"] = Json::string(m.created_at)
    rev_obj["conversationIds"] = Json::array([])
    revisions_asc.push(Json::object(rev_obj))
  }

  let revisions_desc : Array[Json] = []
  let mut r = revisions_asc.length() - 1
  while r >= 0 {
    revisions_desc.push(revisions_asc[r])
    r = r - 1
  }

  let out : Map[String, Json] = Map([])
  out["headRevision"] = Json::number(revisions_asc.length().to_double())
  out["revisions"] = Json::array(revisions_desc)
  out["snapshots"] = Json::array(snapshots)
  Json::object(out).stringify()
}
