///|
priv struct T3ThreadBucket {
  id : String
  title : String
  project_id : String?
  project_name : String?
  messages : Array[NormalizedChatMessage]
  seen_message_ids : Map[String, Bool]
}

///|
fn is_sqlite_db_ext(path : String) -> Bool {
  ends_with_ci(path, ".sqlite") ||
  ends_with_ci(path, ".sqlite3") ||
  ends_with_ci(path, ".db")
}

///|
fn get_first_nonempty_sqlite_table(
  tables : Map[String, Array[Map[String, Json]]],
  candidates : Array[String],
) -> Array[Map[String, Json]] {
  for name in candidates {
    match tables.get(name) {
      Some(hit) => if hit.length() > 0 { return hit }
      None => ()
    }
  }
  []
}

///|
fn parse_row_json_col(
  row : Map[String, Json],
  col_name : String,
) -> Map[String, Json]? {
  match row.get(col_name) {
    Some(String(s)) =>
      match safe_json_parse(s) {
        Some(j) => as_json_object(j)
        None => None
      }
    _ => None
  }
}

///|
fn extract_order_index_from_row(
  row : Map[String, Json],
  fallback_idx : Int,
) -> (Int, Int) {
  for key in ["sequence", "turn_index", "_rowid"] {
    match row.get(key) {
      Some(Number(n, ..)) =>
        if !n.is_nan() && !n.is_inf() {
          return (n.to_int(), fallback_idx)
        }
      Some(String(s)) => {
        let parsed = try Ok(@string.parse_double(trim_js(s)[:])) catch {
          _ => Err(())
        }
        match parsed {
          Ok(n) =>
            if !n.is_nan() && !n.is_inf() {
              return (n.to_int(), fallback_idx)
            }
          Err(_) => ()
        }
      }
      _ => ()
    }
  }
  (fallback_idx, fallback_idx + 1)
}

///|
fn extract_t3_tables_into_store(
  tables : Map[String, Array[Map[String, Json]]],
  projects_by_id : Map[String, String],
  threads_by_id : Map[String, T3ThreadBucket],
  lookup : AssetLookup,
) -> Unit {
  let v2_project_rows : Array[Map[String, Json]] = []
  let v2_thread_rows : Array[Map[String, Json]] = []
  let v2_message_rows : Array[Map[String, Json]] = []

  for name, rows in tables {
    if starts_with_str(name, "orchestration_v2_projection_") {
      if ends_with_str(name, "_projects") {
        for r in rows {
          v2_project_rows.push(r)
        }
      }
      if ends_with_str(name, "_threads") ||
        name == "orchestration_v2_projection_threads" {
        for r in rows {
          v2_thread_rows.push(r)
        }
      }
      if contains_str(name, "message") || contains_str(name, "turn_item") {
        for r in rows {
          v2_message_rows.push(r)
        }
      }
    }
  }

  let v1_project_rows = get_first_nonempty_sqlite_table(
    tables,
    ["projection_projects", "projects"],
  )
  let v1_thread_rows = get_first_nonempty_sqlite_table(
    tables,
    ["projection_threads", "threads"],
  )
  let v1_message_rows = get_first_nonempty_sqlite_table(
    tables,
    ["projection_thread_messages", "thread_messages", "messages"],
  )

  let ingest_projects = fn(rows : Array[Map[String, Json]]) -> Unit {
    for row in rows {
      let payload = parse_row_json_col(row, "payload_json")
      let mut id = first_string(Some(row), ["project_id", "id"])
      if id.length() == 0 {
        id = first_string(payload, ["projectId", "project_id", "id"])
      }
      let mut name = first_string(Some(row), ["title", "name", "workspace_name"])
      if name.length() == 0 {
        name = first_string(payload, ["title", "name", "workspaceName"])
      }
      if name.length() == 0 {
        let mut root_p = first_string(
          Some(row),
          ["workspace_root", "cwd", "path"],
        )
        if root_p.length() == 0 {
          root_p = first_string(payload, ["workspaceRoot", "cwd", "path"])
        }
        name = basename_posix(root_p)
      }
      if id.length() > 0 && name.length() > 0 && !projects_by_id.contains(id) {
        projects_by_id[id] = name
      }
    }
  }

  let ingest_threads = fn(
    rows : Array[Map[String, Json]],
    skip_existing : Bool,
  ) -> Map[String, Bool] {
    let added : Map[String, Bool] = Map([])
    for row in rows {
      let payload = parse_row_json_col(row, "payload_json")
      let mut id = first_string(Some(row), ["thread_id", "id"])
      if id.length() == 0 {
        id = first_string(payload, ["threadId", "thread_id", "id"])
      }
      if id.length() == 0 {
        continue
      }
      if skip_existing && threads_by_id.contains(id) {
        continue
      }
      let mut title = first_string(Some(row), ["title", "name"])
      if title.length() == 0 {
        title = first_string(payload, ["title", "name"])
      }
      if title.length() == 0 {
        title = "Untitled Thread"
      }
      let mut proj_id_s = first_string(Some(row), ["project_id"])
      if proj_id_s.length() == 0 {
        proj_id_s = first_string(payload, ["projectId", "project_id"])
      }
      let project_id : String? = if proj_id_s.length() > 0 {
        Some(proj_id_s)
      } else {
        None
      }
      let mut proj_name_s = if proj_id_s.length() > 0 {
        match projects_by_id.get(proj_id_s) {
          Some(p) => p
          None => ""
        }
      } else {
        ""
      }
      if proj_name_s.length() == 0 {
        proj_name_s = first_string(
          Some(row),
          ["project_title", "project_name"],
        )
      }
      if proj_name_s.length() == 0 {
        proj_name_s = first_string(payload, ["projectTitle", "projectName"])
      }
      let project_name : String? = if proj_name_s.length() > 0 {
        Some(proj_name_s)
      } else {
        None
      }
      if !threads_by_id.contains(id) {
        threads_by_id[id] = {
          id,
          title,
          project_id,
          project_name,
          messages: [],
          seen_message_ids: Map([]),
        }
        added[id] = true
      }
    }
    added
  }

  let ingest_messages = fn(
    rows : Array[Map[String, Json]],
    allowed_thread_ids : Map[String, Bool]?,
  ) -> Unit {
    let mut idx = 0
    for row in rows {
      let payload = match parse_row_json_col(row, "payload_json") {
        Some(p) => Some(p)
        None => parse_row_json_col(row, "data_json")
      }
      let mut thread_id = first_string(Some(row), ["thread_id"])
      if thread_id.length() == 0 {
        thread_id = first_string(payload, ["threadId", "thread_id"])
      }
      if thread_id.length() == 0 {
        thread_id = "default"
      }
      match allowed_thread_ids {
        Some(allowed) => if !allowed.contains(thread_id) { continue }
        None => ()
      }

      let bucket = match threads_by_id.get(thread_id) {
        Some(b) => b
        None => {
          let raw_tt = first_string(payload, ["threadTitle"])
          let b : T3ThreadBucket = {
            id: thread_id,
            title: if raw_tt.length() > 0 {
              raw_tt
            } else {
              "Thread \{thread_id}"
            },
            project_id: None,
            project_name: None,
            messages: [],
            seen_message_ids: Map([]),
          }
          threads_by_id[thread_id] = b
          b
        }
      }

      let mut raw_kind = first_string(
        Some(row),
        ["kind", "type", "item_type"],
      )
      if raw_kind.length() == 0 {
        raw_kind = first_string(payload, ["kind", "type"])
      }
      let kind = to_lower_str(raw_kind)
      let has_role = json_is_truthy(json_get(Some(row), "role")) ||
        json_is_truthy(json_get(payload, "role"))
      if kind.length() > 0 &&
        !contains_str(kind, "message") &&
        !contains_str(kind, "user") &&
        !contains_str(kind, "assistant") &&
        !contains_str(kind, "prompt") &&
        !contains_str(kind, "response") &&
        !has_role {
        continue
      }

      let mut role_raw = first_string(Some(row), ["role", "sender", "author"])
      if role_raw.length() == 0 {
        role_raw = first_string(payload, ["role", "sender", "author"])
      }
      if role_raw.length() == 0 {
        role_raw = if contains_str(kind, "user") || contains_str(kind, "prompt") {
          "user"
        } else if contains_str(kind, "assistant") ||
          contains_str(kind, "response") {
          "assistant"
        } else {
          "message"
        }
      }

      let mut text = extract_text_content(
        json_first_present(Some(row), ["text", "content", "body"]),
      )
      if text.length() == 0 {
        text = extract_text_content(
          json_first_present(
            payload,
            ["text", "content", "message", "body", "parts"],
          ),
        )
      }
      let att_json = match json_get(payload, "attachments") {
        Null =>
          match row.get("attachments_json") {
            Some(String(s)) =>
              match safe_json_parse(s) {
                Some(j) => j
                None => @json.null
              }
            _ => @json.null
          }
        other => other
      }
      let attachments = format_attachment_markdown(att_json, "", lookup)
      if text.length() == 0 && attachments.length() == 0 {
        continue
      }

      let mut msg_id = first_string(
        Some(row),
        ["message_id", "item_id", "id"],
      )
      if msg_id.length() == 0 {
        msg_id = first_string(payload, ["messageId", "itemId", "id"])
      }
      if msg_id.length() == 0 {
        let rowid_s = first_string(Some(row), ["_rowid"])
        msg_id = if rowid_s.length() > 0 {
          "row-\{rowid_s}"
        } else {
          "row-\{idx}"
        }
      }
      if bucket.seen_message_ids.contains(msg_id) {
        continue
      }
      bucket.seen_message_ids[msg_id] = true

      let row_ts = json_first_present(
        Some(row),
        ["created_at", "occurred_at", "timestamp"],
      )
      let ts_raw = match row_ts {
        Null =>
          json_first_present(
            payload,
            ["createdAt", "created_at", "occurredAt", "timestamp"],
          )
        v => v
      }
      let mut parent_s = first_string(Some(row), ["parent_id", "reply_to"])
      if parent_s.length() == 0 {
        parent_s = first_string(payload, ["parentId", "replyTo"])
      }
      let parent_id : String? = if parent_s.length() > 0 {
        Some(parent_s)
      } else {
        None
      }
      let (order_idx, next_idx) = extract_order_index_from_row(row, idx)
      idx = next_idx
      bucket.messages.push({
        id: msg_id,
        author: capitalize_first(role_raw),
        text,
        timestamp_ms: parse_timestamp_ms_json(ts_raw),
        timestamp_label: format_utc_timestamp_json(ts_raw),
        parent_id,
        attachments,
        order_index: order_idx,
      })
    }
  }

  let prev_count = threads_by_id.length()
  let has_v2 = v2_thread_rows.length() > 0 || v2_message_rows.length() > 0
  ingest_projects(v2_project_rows)
  ingest_projects(v1_project_rows)

  if has_v2 {
    let added_v2_threads = ingest_threads(v2_thread_rows, true)
    let v2_allowed : Map[String, Bool]? = if prev_count > 0 {
      Some(added_v2_threads)
    } else {
      None
    }
    ingest_messages(v2_message_rows, v2_allowed)
    let extra_v1_threads = ingest_threads(v1_thread_rows, true)
    if extra_v1_threads.length() > 0 {
      ingest_messages(v1_message_rows, Some(extra_v1_threads))
    } else if v2_message_rows.length() == 0 &&
      v1_message_rows.length() > 0 &&
      added_v2_threads.length() > 0 {
      ingest_messages(v1_message_rows, Some(added_v2_threads))
    }
  } else {
    let added_v1_threads = ingest_threads(v1_thread_rows, true)
    if prev_count == 0 {
      ingest_messages(v1_message_rows, None)
    } else if added_v1_threads.length() > 0 {
      ingest_messages(v1_message_rows, Some(added_v1_threads))
    }
  }
}

///|
fn append_t3_json_message_to_bucket(
  bucket : T3ThreadBucket,
  m : Map[String, Json],
  fallback_id : String,
  order_index : Int,
  lookup : AssetLookup,
) -> Unit {
  let raw_role = first_string(Some(m), ["role", "author", "sender"])
  let role = if raw_role.length() > 0 { raw_role } else { "message" }
  let text = extract_text_content(
    json_first_present(Some(m), ["text", "content", "body", "parts"]),
  )
  let attachments = format_attachment_markdown(
    json_first_present(Some(m), ["attachments", "files"]),
    "",
    lookup,
  )
  if text.length() == 0 && attachments.length() == 0 {
    return
  }
  let raw_id = first_string(Some(m), ["id", "message_id", "messageId"])
  let msg_id = if raw_id.length() > 0 { raw_id } else { fallback_id }
  if bucket.seen_message_ids.contains(msg_id) {
    return
  }
  bucket.seen_message_ids[msg_id] = true
  let ts_raw = json_first_present(
    Some(m),
    ["created_at", "createdAt", "timestamp"],
  )
  let parent_s = first_string(
    Some(m),
    ["parent_id", "parentId", "reply_to", "replyTo"],
  )
  let parent_id : String? = if parent_s.length() > 0 {
    Some(parent_s)
  } else {
    None
  }
  bucket.messages.push({
    id: msg_id,
    author: capitalize_first(role),
    text,
    timestamp_ms: parse_timestamp_ms_json(ts_raw),
    timestamp_label: format_utc_timestamp_json(ts_raw),
    parent_id,
    attachments,
    order_index,
  })
}

///|
#export_name("parseT3ExportMbt")
pub fn parse_t3_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let warnings : Array[String] = []
  let lookup = build_asset_lookup(files)
  let drafts : Array[DraftPage] = []
  let folder_by_lower : Map[String, String] = Map([])
  let group_keys : Map[String, String] = Map([])

  let projects_by_id : Map[String, String] = Map([])
  let threads_by_id : Map[String, T3ThreadBucket] = Map([])

  // 1. SQLite files (`statev2.sqlite` preferred over `state.sqlite`)
  let sqlite_files : Array[(String, Bytes)] = []
  for f in files {
    if is_sqlite_db_ext(f.path) {
      match f.bytes {
        Some(b) => sqlite_files.push((f.path, b))
        None => ()
      }
    }
  }
  sqlite_files.sort_by(fn(a, b) {
    let a_v2 = if contains_str(to_lower_str(a.0), "statev2.") { 0 } else { 1 }
    let b_v2 = if contains_str(to_lower_str(b.0), "statev2.") { 0 } else { 1 }
    if a_v2 != b_v2 {
      a_v2 - b_v2
    } else {
      compare_locale_like(a.0, b.0)
    }
  })

  for db_entry in sqlite_files {
    let (db_path, db_bytes) = db_entry
    match read_sqlite_database_tables(db_bytes) {
      None => warnings.push("Skipped invalid SQLite file \"\{db_path}\"")
      Some(tables) =>
        extract_t3_tables_into_store(
          tables, projects_by_id, threads_by_id, lookup,
        )
    }
  }

  // 2. JSON / JSONL exports
  for json_pair in sorted_json_text_files(files) {
    let (file_path, file_text) = json_pair
    let parsed_items = parse_json_or_jsonl(file_text)
    let flat_messages : Array[Map[String, Json]] = []

    for item in parsed_items {
      let rec = match as_json_object(item) {
        Some(m) => m
        None => continue
      }
      let mut handled_container = false
      match as_json_array(json_get(Some(rec), "projects")) {
        Some(projs) => {
          handled_container = true
          for p_raw in projs {
            let p = as_json_object(p_raw)
            let pid = first_string(p, ["id", "project_id", "projectId"])
            let pname = first_string(p, ["name", "title"])
            if pid.length() > 0 &&
              pname.length() > 0 &&
              !projects_by_id.contains(pid) {
              projects_by_id[pid] = pname
            }
          }
        }
        None => ()
      }
      match as_json_array(json_get(Some(rec), "threads")) {
        Some(threads_arr) => {
          handled_container = true
          for t = 0; t < threads_arr.length(); t = t + 1 {
            let thr = match as_json_object(threads_arr[t]) {
              Some(m) => m
              None => continue
            }
            let raw_id = first_string(
              Some(thr),
              ["id", "thread_id", "threadId"],
            )
            let id = if raw_id.length() > 0 {
              raw_id
            } else {
              "\{file_path}#\{t + 1}"
            }
            let bucket = match threads_by_id.get(id) {
              Some(b) => b
              None => {
                let pid_s = first_string(Some(thr), ["project_id", "projectId"])
                let project_id : String? = if pid_s.length() > 0 {
                  Some(pid_s)
                } else {
                  None
                }
                let mut pname_s = if pid_s.length() > 0 {
                  match projects_by_id.get(pid_s) {
                    Some(p) => p
                    None => ""
                  }
                } else {
                  ""
                }
                if pname_s.length() == 0 {
                  pname_s = first_string(Some(thr), ["project", "projectName"])
                }
                let project_name : String? = if pname_s.length() > 0 {
                  Some(pname_s)
                } else {
                  None
                }
                let raw_tt = first_string(Some(thr), ["title", "name"])
                let b : T3ThreadBucket = {
                  id,
                  title: if raw_tt.length() > 0 {
                    raw_tt
                  } else {
                    "Thread \{t + 1}"
                  },
                  project_id,
                  project_name,
                  messages: [],
                  seen_message_ids: Map([]),
                }
                threads_by_id[id] = b
                b
              }
            }
            let msgs = match as_json_array(json_get(Some(thr), "messages")) {
              Some(arr) => arr
              None => []
            }
            for m_idx = 0; m_idx < msgs.length(); m_idx = m_idx + 1 {
              match as_json_object(msgs[m_idx]) {
                Some(m) =>
                  append_t3_json_message_to_bucket(
                    bucket,
                    m,
                    "\{id}-m-\{m_idx}",
                    bucket.messages.length(),
                    lookup,
                  )
                None => ()
              }
            }
          }
        }
        None => ()
      }
      match as_json_array(json_get(Some(rec), "messages")) {
        Some(msgs_arr) => {
          handled_container = true
          for m_raw in msgs_arr {
            match as_json_object(m_raw) {
              Some(m) => flat_messages.push(m)
              None => ()
            }
          }
        }
        None =>
          if !handled_container &&
            (
              json_is_truthy(json_get(Some(rec), "role")) ||
              json_is_truthy(json_get(Some(rec), "text")) ||
              json_is_truthy(json_get(Some(rec), "content"))
            ) {
            flat_messages.push(rec)
          }
      }
    }

    if flat_messages.length() > 0 {
      let mut idx = 0
      let default_tid = strip_json_ext(basename_posix(file_path))
      for m in flat_messages {
        let raw_tid = first_string(
          Some(m),
          ["thread_id", "threadId", "conversation_id", "conversationId"],
        )
        let tid = if raw_tid.length() > 0 { raw_tid } else { default_tid }
        let bucket = match threads_by_id.get(tid) {
          Some(b) => b
          None => {
            let raw_tt = first_string(Some(m), ["thread_title", "title"])
            let pid_s = first_string(Some(m), ["project_id", "projectId"])
            let pname_s = first_string(Some(m), ["project", "project_name"])
            let b : T3ThreadBucket = {
              id: tid,
              title: if raw_tt.length() > 0 { raw_tt } else { tid },
              project_id: if pid_s.length() > 0 { Some(pid_s) } else { None },
              project_name: if pname_s.length() > 0 {
                Some(pname_s)
              } else {
                None
              },
              messages: [],
              seen_message_ids: Map([]),
            }
            threads_by_id[tid] = b
            b
          }
        }
        append_t3_json_message_to_bucket(
          bucket,
          m,
          "\{tid}-\{idx}",
          bucket.messages.length(),
          lookup,
        )
        idx = idx + 1
      }
    }
  }

  // 3. CSV exports
  for csv_pair in sorted_csv_text_files(files) {
    let (file_path, file_text) = csv_pair
    let rows = parse_csv_rows(file_text)
    if rows.length() < 2 {
      continue
    }
    let headers : Array[String] = []
    for h in rows[0] {
      headers.push(to_lower_str(trim_js(h)))
    }
    let role_col = find_csv_col_idx(headers, ["role", "sender", "author"])
    let text_col = find_csv_col_idx(
      headers,
      ["text", "content", "body", "message"],
    )
    let created_col = find_csv_col_idx(
      headers,
      ["created_at", "createdat", "timestamp"],
    )
    let thread_col = find_csv_col_idx(headers, ["thread_id", "threadid"])
    let title_col = find_csv_col_idx(headers, ["title", "thread_title"])
    let project_col = find_csv_col_idx(headers, ["project", "project_name"])
    if text_col < 0 {
      continue
    }
    let raw_base = basename_posix(file_path)
    let default_tid = if ends_with_ci(raw_base, ".csv") {
      substr(raw_base, 0, raw_base.length() - 4)
    } else {
      raw_base
    }
    for r = 1; r < rows.length(); r = r + 1 {
      let row = rows[r]
      let text = csv_cell_trimmed(row, text_col)
      if text.length() == 0 {
        continue
      }
      let raw_tid = csv_cell_trimmed(row, thread_col)
      let tid = if raw_tid.length() > 0 { raw_tid } else { default_tid }
      let bucket = match threads_by_id.get(tid) {
        Some(b) => b
        None => {
          let raw_tt = csv_cell_trimmed(row, title_col)
          let raw_proj = csv_cell_trimmed(row, project_col)
          let b : T3ThreadBucket = {
            id: tid,
            title: if raw_tt.length() > 0 { raw_tt } else { tid },
            project_id: None,
            project_name: if raw_proj.length() > 0 {
              Some(raw_proj)
            } else {
              None
            },
            messages: [],
            seen_message_ids: Map([]),
          }
          threads_by_id[tid] = b
          b
        }
      }
      let raw_role = csv_cell_trimmed(row, role_col)
      let role = if raw_role.length() > 0 { raw_role } else { "message" }
      let ts_raw = csv_cell_trimmed(row, created_col)
      bucket.messages.push({
        id: "\{tid}-csv-\{r}",
        author: capitalize_first(role),
        text,
        timestamp_ms: parse_timestamp_ms_str(ts_raw),
        timestamp_label: format_utc_timestamp_str(ts_raw),
        parent_id: None,
        attachments: [],
        order_index: r,
      })
    }
  }

  for _, bucket in threads_by_id {
    let project_name = match bucket.project_name {
      Some(pn) => if pn.length() > 0 { pn } else { "" }
      None =>
        match bucket.project_id {
          Some(pid) =>
            match projects_by_id.get(pid) {
              Some(pn) => pn
              None => ""
            }
          None => ""
        }
    }
    let parent_source_key = ensure_workspace_group(
      "t3", group_keys, drafts, project_name, None,
    )
    let export_path = "\{bucket.id}.md"
    let aliases : Array[String] = [export_path]
    if project_name.length() > 0 {
      aliases.push("\{project_name}/\{bucket.id}.md")
    }
    drafts.push({
      source_key: "t3:thread:\{bucket.id}",
      parent_source_key,
      export_path,
      title: bucket.title,
      raw_body: render_threaded_timeline_markdown(bucket.messages),
      source_kind: "page",
      alias_paths: aliases,
    })
  }

  append_markdown_files_as_pages("t3", files, drafts, folder_by_lower)
  finalize_workspace_import(
    "t3",
    default_workspace_name,
    drafts,
    lookup.asset_paths,
    warnings,
  )
}

///|
fn render_orca_ordered_entries(
  entries : Array[Json],
  limited : Bool,
  dir : String,
  lookup : AssetLookup,
) -> String {
  let blocks : Array[String] = []
  for entry_raw in entries {
    let entry = match as_json_object(entry_raw) {
      Some(m) => m
      None => continue
    }
    let raw_role = first_string(
      Some(entry),
      ["role", "author", "sender", "kind", "type"],
    )
    let role = if raw_role.length() > 0 { raw_role } else { "entry" }
    let text = extract_text_content(
      json_first_present(
        Some(entry),
        ["text", "content", "body", "output", "message"],
      ),
    )
    let attachments = format_attachment_markdown(
      json_first_present(Some(entry), ["attachments", "files"]),
      dir,
      lookup,
    )
    if text.length() == 0 && attachments.length() == 0 {
      continue
    }
    let ts_raw = json_first_present(
      Some(entry),
      ["timestamp", "createdAt", "created_at"],
    )
    let ts_label = format_utc_timestamp_json(ts_raw)
    let header = if ts_label.length() > 0 {
      "**\{role}** (\{ts_label})"
    } else {
      "**\{role}**"
    }
    let lines : Array[String] = [header]
    if text.length() > 0 {
      lines.push(text)
    }
    for att in attachments {
      lines.push(att)
    }
    blocks.push(join_strs(lines, "\n"))
  }
  if limited {
    blocks.push(
      "> Note: Source Orca export was truncated (`limited: true`); only partial entries are included.",
    )
  }
  join_strs(blocks, "\n\n")
}

///|
#export_name("parseOrcaExportMbt")
pub fn parse_orca_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let warnings : Array[String] = []
  let lookup = build_asset_lookup(files)
  let drafts : Array[DraftPage] = []
  let folder_by_lower : Map[String, String] = Map([])
  let group_keys : Map[String, String] = Map([])

  for json_pair in sorted_json_text_files(files) {
    let clean = normalize_posix_path(json_pair.0)
    let dir = dirname_posix(clean)
    let dir_prefix = if dir.length() > 0 { "\{dir}/" } else { "" }
    let parsed_items = parse_json_or_jsonl(json_pair.1)

    let ingest_agent_read_result = fn(
      read_rec : Map[String, Json],
      fallback_idx : Int,
      fallback_project : String,
    ) -> Unit {
      let entries = match as_json_array(json_get(Some(read_rec), "entries")) {
        Some(arr) => arr
        None => []
      }
      let raw_sess_id = first_string(
        Some(read_rec),
        ["orcaSessionId", "sessionId", "session_id", "conversationId", "id"],
      )
      let session_id = if raw_sess_id.length() > 0 {
        raw_sess_id
      } else {
        "\{clean}-entries-\{fallback_idx}"
      }
      let mut title = first_string(
        Some(read_rec),
        ["title", "name", "sessionName", "summary", "agentName", "agent"],
      )
      if title.length() == 0 {
        title = strip_json_ext(basename_posix(clean))
      }
      if title.length() == 0 {
        title = session_id
      }
      let wt_obj = as_json_object(json_get(Some(read_rec), "worktree"))
      let mut group = first_string(
        as_json_object(json_get(Some(read_rec), "project")),
        ["name"],
      )
      if group.length() == 0 {
        group = first_string(
          wt_obj,
          ["repoName", "repo", "project", "name", "branch"],
        )
      }
      if group.length() == 0 {
        group = first_string(
          Some(read_rec),
          ["project", "repoName", "repo", "repository", "worktree"],
        )
      }
      if group.length() == 0 {
        group = fallback_project
      }
      let limited = json_is_true(json_get(Some(read_rec), "limited"))
      if limited {
        warnings.push(
          "Orca session \"\{title}\" (\{session_id}) was truncated in the source export (limited: true); only partial entries are included.",
        )
      }
      let dir_parent = ensure_workspace_folder(
        "orca", folder_by_lower, drafts, dir,
      )
      let parent_source_key = ensure_workspace_group(
        "orca", group_keys, drafts, group, dir_parent,
      )
      drafts.push({
        source_key: "orca:session:\{session_id}",
        parent_source_key,
        export_path: "\{dir_prefix}\{session_id}.md",
        title,
        raw_body: render_orca_ordered_entries(entries, limited, dir, lookup),
        source_kind: "page",
        alias_paths: [],
      })
    }

    let ingest_conversation_list = fn(
      list : Array[Json],
      container_project : String,
      key_suffix : String,
    ) -> Unit {
      for i = 0; i < list.length(); i = i + 1 {
        let conv = match as_json_object(list[i]) {
          Some(m) => m
          None => continue
        }
        if as_json_array(json_get(Some(conv), "entries")) is Some(_) {
          ingest_agent_read_result(conv, i, container_project)
          continue
        }
        let raw_cid = first_string(
          Some(conv),
          ["orcaSessionId", "id", "sessionId", "session_id", "conversationId"],
        )
        let conv_id = if raw_cid.length() > 0 {
          raw_cid
        } else {
          "\{clean}-\{key_suffix}-\{i + 1}"
        }
        let raw_ctitle = first_string(Some(conv), ["title", "name", "summary"])
        let conv_title = if raw_ctitle.length() > 0 {
          raw_ctitle
        } else {
          "Conversation \{i + 1}"
        }
        let mut group = first_string(
          as_json_object(json_get(Some(conv), "project")),
          ["name"],
        )
        if group.length() == 0 {
          group = first_string(
            Some(conv),
            ["project", "repoName", "repo", "worktree", "branch"],
          )
        }
        if group.length() == 0 {
          group = container_project
        }
        let dir_parent = ensure_workspace_folder(
          "orca", folder_by_lower, drafts, dir,
        )
        let parent_source_key = ensure_workspace_group(
          "orca", group_keys, drafts, group, dir_parent,
        )
        let msgs = match as_json_array(json_get(Some(conv), "messages")) {
          Some(arr) => arr
          None =>
            match as_json_array(json_get(Some(conv), "turns")) {
              Some(arr) => arr
              None => []
            }
        }
        drafts.push({
          source_key: "orca:conv:\{conv_id}",
          parent_source_key,
          export_path: "\{dir_prefix}\{conv_id}.md",
          title: conv_title,
          raw_body: render_threaded_timeline_markdown(
            normalize_raft_messages(msgs, dir, lookup),
          ),
          source_kind: "page",
          alias_paths: [],
        })
      }
    }

    let ingest_worktree = fn(
      wt_rec : Map[String, Json],
      wt_idx : Int,
      fallback_project : String,
    ) -> Unit {
      let raw_wt_id = first_string(
        Some(wt_rec),
        ["worktreeId", "id", "name", "displayName", "branch"],
      )
      let base_no_json = if ends_with_ci(basename_posix(clean), ".json") {
        let b = basename_posix(clean)
        substr(b, 0, b.length() - 5)
      } else {
        basename_posix(clean)
      }
      let wt_id = if raw_wt_id.length() > 0 {
        raw_wt_id
      } else {
        "\{base_no_json}-\{wt_idx}"
      }
      let raw_wt_title = first_string(
        Some(wt_rec),
        ["title", "displayName", "name", "branch"],
      )
      let wt_title = if raw_wt_title.length() > 0 { raw_wt_title } else { wt_id }
      let mut project = first_string(
        as_json_object(json_get(Some(wt_rec), "project")),
        ["name"],
      )
      if project.length() == 0 {
        project = first_string(
          Some(wt_rec),
          ["repoName", "repo", "project", "repository"],
        )
      }
      if project.length() == 0 {
        project = fallback_project
      }
      let dir_parent = ensure_workspace_folder(
        "orca", folder_by_lower, drafts, dir,
      )
      let parent_source_key = ensure_workspace_group(
        "orca", group_keys, drafts, project, dir_parent,
      )

      let sections : Array[String] = []
      let meta : Array[String] = []
      let branch = first_string(Some(wt_rec), ["branch"])
      let base_branch = first_string(
        Some(wt_rec),
        ["baseBranch", "base_branch"],
      )
      let wt_path = first_string(
        Some(wt_rec),
        ["path", "worktreePath", "rootPath"],
      )
      let status = first_string(Some(wt_rec), ["status", "state"])
      let mut pr_url = first_string(Some(wt_rec), ["prUrl", "pr_url"])
      if pr_url.length() == 0 {
        pr_url = first_string(
          as_json_object(json_get(Some(wt_rec), "pr")),
          ["url"],
        )
      }
      if branch.length() > 0 {
        meta.push("- **Branch**: `\{branch}`")
      }
      if base_branch.length() > 0 {
        meta.push("- **Base branch**: `\{base_branch}`")
      }
      if wt_path.length() > 0 {
        meta.push("- **Path**: `\{wt_path}`")
      }
      if status.length() > 0 {
        meta.push("- **Status**: \{status}")
      }
      if pr_url.length() > 0 {
        meta.push("- **PR**: \{pr_url}")
      }
      if meta.length() > 0 {
        sections.push(join_strs(meta, "\n"))
      }

      let review_comments = match
        as_json_array(json_get(Some(wt_rec), "diffComments")) {
        Some(arr) => arr
        None =>
          match as_json_array(json_get(Some(wt_rec), "reviewComments")) {
            Some(arr) => arr
            None =>
              match as_json_array(json_get(Some(wt_rec), "comments")) {
                Some(arr) => arr
                None => []
              }
          }
      }
      if review_comments.length() > 0 {
        let comment_blocks : Array[String] = ["## Review notes"]
        for c_raw in review_comments {
          let c = match as_json_object(c_raw) {
            Some(m) => m
            None => continue
          }
          let file_ref = first_string(Some(c), ["file", "path", "filePath"])
          let line_ref = first_string(
            Some(c),
            ["line", "lineRange", "startLine"],
          )
          let mut author = first_string(
            as_json_object(json_get(Some(c), "author")),
            ["name"],
          )
          if author.length() == 0 {
            author = first_string(Some(c), ["author", "sender"])
          }
          if author.length() == 0 {
            author = "Reviewer"
          }
          let body = extract_text_content(
            json_first_present(
              Some(c),
              ["body", "comment", "text", "content"],
            ),
          )
          let loc = if file_ref.length() > 0 {
            if line_ref.length() > 0 {
              " `\{file_ref}:\{line_ref}`"
            } else {
              " `\{file_ref}`"
            }
          } else {
            ""
          }
          comment_blocks.push("- **\{author}**\{loc}: \{body}")
          match as_json_array(json_get(Some(c), "replies")) {
            Some(replies) =>
              for r_raw in replies {
                match as_json_object(r_raw) {
                  Some(r) => {
                    let mut r_author = first_string(
                      as_json_object(json_get(Some(r), "author")),
                      ["name"],
                    )
                    if r_author.length() == 0 {
                      r_author = first_string(Some(r), ["author", "sender"])
                    }
                    if r_author.length() == 0 {
                      r_author = "Reply"
                    }
                    let r_body = extract_text_content(
                      json_first_present(Some(r), ["body", "text", "content"]),
                    )
                    comment_blocks.push("  - **\{r_author}**: \{r_body}")
                  }
                  None => ()
                }
              }
            None => ()
          }
        }
        sections.push(join_strs(comment_blocks, "\n"))
      }

      match as_json_array(json_get(Some(wt_rec), "messages")) {
        Some(msgs) =>
          if msgs.length() > 0 {
            sections.push(
              "## Conversation\n\n" +
              render_threaded_timeline_markdown(
                normalize_raft_messages(msgs, dir, lookup),
              ),
            )
          }
        None => ()
      }
      match as_json_array(json_get(Some(wt_rec), "entries")) {
        Some(ents) =>
          if ents.length() > 0 {
            sections.push(
              "## Entries\n\n" +
              render_orca_ordered_entries(
                ents,
                json_is_true(json_get(Some(wt_rec), "limited")),
                dir,
                lookup,
              ),
            )
          }
        None => ()
      }

      let nested_convs : Array[Json]? = match
        as_json_array(json_get(Some(wt_rec), "conversations")) {
        Some(arr) => Some(arr)
        None =>
          match as_json_array(json_get(Some(wt_rec), "sessions")) {
            Some(arr) => Some(arr)
            None => as_json_array(json_get(Some(wt_rec), "threads"))
          }
      }

      if sections.length() > 0 || nested_convs is None {
        drafts.push({
          source_key: "orca:worktree:\{wt_id}:\{wt_idx}",
          parent_source_key,
          export_path: "\{dir_prefix}\{wt_id}.md",
          title: wt_title,
          raw_body: join_strs(sections, "\n\n"),
          source_kind: "page",
          alias_paths: [],
        })
      }
      match nested_convs {
        Some(convs) => {
          let nested_proj = if project.length() > 0 { project } else { wt_title }
          ingest_conversation_list(convs, nested_proj, "wt-\{wt_idx}")
        }
        None => ()
      }
    }

    let unwrapped_items : Array[Map[String, Json]] = []
    for raw_item in parsed_items {
      let item_rec = match as_json_object(raw_item) {
        Some(m) => m
        None => continue
      }
      if json_is_false(json_get(Some(item_rec), "ok")) {
        let mut err_msg = first_string(
          as_json_object(json_get(Some(item_rec), "error")),
          ["message"],
        )
        if err_msg.length() == 0 {
          err_msg = first_string(Some(item_rec), ["error"])
        }
        if err_msg.length() > 0 {
          warnings.push(
            "Skipped failed Orca command output in \"\{clean}\": \{err_msg}",
          )
        }
        continue
      }
      if json_is_true(json_get(Some(item_rec), "ok")) &&
        item_rec.contains("result") {
        let res_val = json_get(Some(item_rec), "result")
        match as_json_array(res_val) {
          Some(sub_arr) =>
            for sub in sub_arr {
              match as_json_object(sub) {
                Some(sub_rec) => unwrapped_items.push(sub_rec)
                None => ()
              }
            }
          None =>
            match as_json_object(res_val) {
              Some(res_rec) => unwrapped_items.push(res_rec)
              None => ()
            }
        }
        continue
      }
      unwrapped_items.push(item_rec)
    }

    for idx = 0; idx < unwrapped_items.length(); idx = idx + 1 {
      let rec = unwrapped_items[idx]
      let mut handled = false
      let mut container_project = first_string(
        as_json_object(json_get(Some(rec), "project")),
        ["name"],
      )
      if container_project.length() == 0 {
        container_project = first_string(
          Some(rec),
          ["project", "repoName", "repo", "repository", "worktree"],
        )
      }

      if as_json_array(json_get(Some(rec), "entries")) is Some(_) {
        handled = true
        ingest_agent_read_result(rec, idx, container_project)
      }

      match as_json_array(json_get(Some(rec), "worktrees")) {
        Some(wts) => {
          handled = true
          for w = 0; w < wts.length(); w = w + 1 {
            match as_json_object(wts[w]) {
              Some(wt) => ingest_worktree(wt, idx * 100 + w, container_project)
              None => ()
            }
          }
        }
        None => ()
      }

      let explicit_wt = as_json_object(json_get(Some(rec), "worktree"))
      let is_top_level_wt = explicit_wt is None &&
        as_json_array(json_get(Some(rec), "worktrees")) is None &&
        as_json_array(json_get(Some(rec), "entries")) is None &&
        (
          json_is_truthy(json_get(Some(rec), "branch")) ||
          json_is_truthy(json_get(Some(rec), "diffComments")) ||
          json_is_truthy(json_get(Some(rec), "reviewComments")) ||
          json_is_truthy(json_get(Some(rec), "worktreePath")) ||
          json_is_truthy(json_get(Some(rec), "rootPath"))
        )
      match explicit_wt {
        Some(ewt) => {
          handled = true
          ingest_worktree(ewt, idx, container_project)
        }
        None =>
          if is_top_level_wt {
            handled = true
            ingest_worktree(rec, idx, container_project)
          }
      }

      if !is_top_level_wt {
        let list_opt : Array[Json]? = match
          as_json_array(json_get(Some(rec), "conversations")) {
          Some(arr) => Some(arr)
          None =>
            match as_json_array(json_get(Some(rec), "sessions")) {
              Some(arr) => Some(arr)
              None => as_json_array(json_get(Some(rec), "threads"))
            }
        }
        match list_opt {
          Some(list) => {
            handled = true
            ingest_conversation_list(list, container_project, "c-\{idx}")
          }
          None => ()
        }
      }

      if !handled &&
        (
          as_json_array(json_get(Some(rec), "messages")) is Some(_) ||
          as_json_array(json_get(Some(rec), "turns")) is Some(_)
        ) {
        ingest_conversation_list([Json::object(rec)], container_project, "single-\{idx}")
      }
    }
  }

  append_markdown_files_as_pages("orca", files, drafts, folder_by_lower)
  finalize_workspace_import(
    "orca",
    default_workspace_name,
    drafts,
    lookup.asset_paths,
    warnings,
  )
}
