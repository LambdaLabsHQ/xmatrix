///|
#export_name("parseSlackExportMbt")
pub fn parse_slack_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let warnings : Array[String] = []
  let lookup = build_asset_lookup(files)
  let drafts : Array[DraftPage] = []

  let normalized : Array[MbtWorkspaceImportRawFile] = []
  let top_dirs : Map[String, Bool] = Map([])
  let mut sole_top = ""
  let mut all_have_slash = true
  for f in files {
    let clean = normalize_posix_path(f.path)
    if clean.length() == 0 {
      continue
    }
    let first_seg = split_char(clean, 0x2F)[0]
    if !top_dirs.contains(first_seg) {
      top_dirs[first_seg] = true
      sole_top = first_seg
    }
    if !contains_str(clean, "/") {
      all_have_slash = false
    }
    normalized.push({ path: clean, text: f.text, bytes: f.bytes })
  }
  let strip_root = top_dirs.length() == 1 &&
    normalized.length() > 0 &&
    all_have_slash
  let root_name = if strip_root { sole_top } else { "" }
  let workspace_name = if root_name.length() > 0 &&
    !starts_with_ci_at(root_name, "slack", 0) {
    root_name
  } else {
    default_workspace_name
  }

  let user_name_by_id : Map[String, String] = Map([])
  let channel_meta_by_name : Map[String, SlackChannelMeta] = Map([])
  let daily_files_by_channel : Map[String, SlackChannelBucket] = Map([])

  for file in normalized {
    if !ends_with_ci(file.path, ".json") {
      continue
    }
    let file_text = match file.text {
      Some(t) => t
      None => continue
    }
    let rel = if strip_root {
      slice_from(file.path, root_name.length() + 1)
    } else {
      file.path
    }
    let lower_rel = to_lower_str(rel)
    let parsed_opt = safe_json_parse(file_text)
    let parsed_arr_opt = match parsed_opt {
      Some(j) => as_json_array(j)
      None => None
    }
    match parsed_arr_opt {
      None => continue
      Some(arr) => {
        if lower_rel == "users.json" {
          for entry in arr {
            match as_json_object(entry) {
              None => ()
              Some(rec) => {
                let id = first_string(Some(rec), ["id"])
                if id.length() > 0 {
                  let profile = as_json_object(json_get(Some(rec), "profile"))
                  let mut name = first_string(
                    profile,
                    ["display_name", "real_name"],
                  )
                  if name.length() == 0 {
                    name = first_string(Some(rec), ["real_name", "name"])
                  }
                  if name.length() == 0 {
                    name = id
                  }
                  user_name_by_id[id] = name
                }
              }
            }
          }
          continue
        }
        if lower_rel == "channels.json" ||
          lower_rel == "groups.json" ||
          lower_rel == "dms.json" ||
          lower_rel == "mpims.json" {
          for entry in arr {
            match as_json_object(entry) {
              None => ()
              Some(rec) => {
                let id = first_string(Some(rec), ["id"])
                let raw_name = first_string(Some(rec), ["name"])
                let name = if raw_name.length() > 0 { raw_name } else { id }
                if name.length() > 0 {
                  let topic = first_string(
                    as_json_object(json_get(Some(rec), "topic")),
                    ["value"],
                  )
                  let purpose = first_string(
                    as_json_object(json_get(Some(rec), "purpose")),
                    ["value"],
                  )
                  let meta_id = if id.length() > 0 { id } else { name }
                  channel_meta_by_name[to_lower_str(name)] = {
                    id: meta_id,
                    name,
                    topic,
                    purpose,
                  }
                }
              }
            }
          }
          continue
        }
        let slash_idx = last_index_of_char(rel, 0x2F)
        if slash_idx > 0 {
          let channel_dir = substr(rel, 0, slash_idx)
          let key = to_lower_str(channel_dir)
          match daily_files_by_channel.get(key) {
            Some(b) => b.files.push((file.path, file_text))
            None =>
              daily_files_by_channel[key] = {
                dir: channel_dir,
                files: [(file.path, file_text)],
              }
          }
        } else if slash_idx < 0 {
          let base = strip_json_ext(rel)
          let key = to_lower_str(base)
          match daily_files_by_channel.get(key) {
            Some(b) => b.files.push((file.path, file_text))
            None =>
              daily_files_by_channel[key] = {
                dir: base,
                files: [(file.path, file_text)],
              }
          }
        }
      }
    }
  }

  let channel_link_by_id : Map[String, (String, String)] = Map([])
  for _, bucket in daily_files_by_channel {
    let channel_name = basename_posix(bucket.dir)
    match channel_meta_by_name.get(to_lower_str(channel_name)) {
      Some(meta) =>
        if meta.id.length() > 0 {
          channel_link_by_id[meta.id] = (meta.name, "\{bucket.dir}.md")
        }
      None => ()
    }
  }

  let sorted_channels : Array[(String, SlackChannelBucket)] = []
  for k, b in daily_files_by_channel {
    sorted_channels.push((k, b))
  }
  sorted_channels.sort_by(fn(a, b) { compare_locale_like(a.0, b.0) })

  for pair in sorted_channels {
    let bucket = pair.1
    let channel_name = basename_posix(bucket.dir)
    let meta_opt = channel_meta_by_name.get(to_lower_str(channel_name))
    let page_export_path = "\{bucket.dir}.md"
    let page_dir = dirname_posix(page_export_path)

    let by_ts : Map[String, NormalizedChatMessage] = Map([])
    let mut order_counter = 0
    let sorted_days : Array[(String, String)] = []
    for df in bucket.files {
      sorted_days.push(df)
    }
    sorted_days.sort_by(fn(a, b) { compare_locale_like(a.0, b.0) })

    for day_file in sorted_days {
      let rows = match safe_json_parse(day_file.1) {
        Some(Array(arr)) => arr
        _ => continue
      }
      for raw_msg in rows {
        let msg = match as_json_object(raw_msg) {
          Some(m) => m
          None => continue
        }
        let ts = first_string(Some(msg), ["ts", "client_msg_id"])
        if ts.length() == 0 {
          continue
        }
        let user_id = first_string(Some(msg), ["user", "bot_id"])
        let user_profile = as_json_object(json_get(Some(msg), "user_profile"))
        let mut author = if user_id.length() > 0 {
          match user_name_by_id.get(user_id) {
            Some(u) => u
            None => ""
          }
        } else {
          ""
        }
        if author.length() == 0 {
          author = first_string(
            user_profile,
            ["display_name", "real_name", "name"],
          )
        }
        if author.length() == 0 {
          author = first_string(Some(msg), ["username"])
        }
        if author.length() == 0 {
          author = if user_id.length() > 0 { user_id } else { "Unknown" }
        }
        let raw_text = first_string(Some(msg), ["text"])
        let formatted_text = if raw_text.length() > 0 {
          format_slack_mrkdwn(raw_text, user_name_by_id, channel_link_by_id)
        } else {
          ""
        }
        let thread_ts = first_string(Some(msg), ["thread_ts"])
        let parent_id : String? = if thread_ts.length() > 0 && thread_ts != ts {
          Some(thread_ts)
        } else {
          None
        }
        let attachments = format_attachment_markdown(
          json_get(Some(msg), "files"),
          page_dir,
          lookup,
        )
        if formatted_text.length() == 0 && attachments.length() == 0 {
          continue
        }
        let cur_order = order_counter
        order_counter = order_counter + 1
        if !by_ts.contains(ts) {
          by_ts[ts] = {
            id: ts,
            author,
            text: formatted_text,
            timestamp_ms: parse_timestamp_ms_str(ts),
            timestamp_label: format_utc_timestamp_str(ts),
            parent_id,
            attachments,
            order_index: cur_order,
          }
        }
      }
    }

    let body_parts : Array[String] = []
    match meta_opt {
      Some(meta) => {
        if meta.purpose.length() > 0 {
          body_parts.push("> \{meta.purpose}")
        }
        if meta.topic.length() > 0 && meta.topic != meta.purpose {
          body_parts.push("Topic: \{meta.topic}")
        }
      }
      None => ()
    }
    let msg_list : Array[NormalizedChatMessage] = []
    for _, m in by_ts {
      msg_list.push(m)
    }
    let timeline_md = render_threaded_timeline_markdown(msg_list)
    if timeline_md.length() > 0 {
      body_parts.push(timeline_md)
    }
    let ch_key_id = match meta_opt {
      Some(meta) =>
        if meta.id.length() > 0 {
          meta.id
        } else {
          to_lower_str(bucket.dir)
        }
      None => to_lower_str(bucket.dir)
    }
    let ch_display = match meta_opt {
      Some(meta) => if meta.name.length() > 0 { meta.name } else { channel_name }
      None => channel_name
    }
    drafts.push({
      source_key: "slack:channel:\{ch_key_id}",
      parent_source_key: None,
      export_path: page_export_path,
      title: "#\{ch_display}",
      raw_body: join_strs(body_parts, "\n\n"),
      source_kind: "page",
      alias_paths: [page_export_path, "\{channel_name}.md"],
    })
  }

  finalize_workspace_import(
    "slack",
    workspace_name,
    drafts,
    lookup.asset_paths,
    warnings,
  )
}

///|
#export_name("parseRaftExportMbt")
pub fn parse_raft_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let warnings : Array[String] = []
  let lookup = build_asset_lookup(files)
  let drafts : Array[DraftPage] = []
  let folder_by_lower : Map[String, String] = Map([])
  let mut workspace_name = default_workspace_name
  let histories : Map[String, RaftHistoryBucket] = Map([])

  for entry in parsed_json_files(files) {
    let clean = entry.clean
    let dir = entry.dir
    let file_title = strip_json_ext(basename_posix(clean))

    for item in entry.parsed_items {
      let mut rec = match as_json_object(item) {
        Some(m) => m
        None => continue
      }
      if json_is_false(json_get(Some(rec), "ok")) {
        let mut err_msg = first_string(
          as_json_object(json_get(Some(rec), "error")),
          ["message"],
        )
        if err_msg.length() == 0 {
          err_msg = first_string(Some(rec), ["error"])
        }
        if err_msg.length() > 0 {
          warnings.push(
            "Skipped failed Raft output in \"\{clean}\": \{err_msg}",
          )
        }
        continue
      }
      let next_kind = first_string(
        as_json_object(json_get(Some(rec), "next")),
        ["kind"],
      )
      match as_json_object(json_get(Some(rec), "data")) {
        Some(data_rec) => {
          let has_envelope_payload = as_json_array(
              json_get(Some(data_rec), "messages"),
            )
            is Some(_) ||
            data_rec.contains("target") ||
            as_json_array(json_get(Some(data_rec), "channels")) is Some(_) ||
            as_json_array(json_get(Some(data_rec), "notes")) is Some(_) ||
            as_json_array(json_get(Some(data_rec), "memories")) is Some(_) ||
            as_json_array(json_get(Some(data_rec), "memory")) is Some(_)
          if has_envelope_payload {
            rec = data_rec
          }
        }
        None => ()
      }

      let mut ws = first_string(
        as_json_object(json_get(Some(rec), "workspace")),
        ["name"],
      )
      if ws.length() == 0 {
        ws = first_string(Some(rec), ["workspaceName", "spaceName"])
      }
      if ws.length() > 0 {
        workspace_name = ws
      }

      let target_val = json_get(Some(rec), "target")
      let target_rec = as_json_object(target_val)
      let mut target_name = first_string(target_rec, ["name", "title", "slug"])
      if target_name.length() == 0 {
        match target_val {
          String(s) => target_name = s
          _ => ()
        }
      }
      let mut target_id = first_string(target_rec, ["id", "slug"])
      if target_id.length() == 0 {
        target_id = target_name
      }

      let mut handled_container = false
      let dir_prefix = if dir.length() > 0 { "\{dir}/" } else { "" }

      match as_json_array(json_get(Some(rec), "channels")) {
        Some(channels_arr) => {
          handled_container = true
          for ch_raw in channels_arr {
            let ch = match as_json_object(ch_raw) {
              Some(m) => m
              None => continue
            }
            let raw_ch_id = first_string(Some(ch), ["id", "slug", "name"])
            let ch_id = if raw_ch_id.length() > 0 {
              raw_ch_id
            } else {
              "channel-\{drafts.length() + 1}"
            }
            let raw_ch_name = first_string(Some(ch), ["name", "title"])
            let ch_name = if raw_ch_name.length() > 0 {
              raw_ch_name
            } else {
              ch_id
            }
            let msgs = match as_json_array(json_get(Some(ch), "messages")) {
              Some(arr) => arr
              None => []
            }
            let normalized_msgs = normalize_raft_messages(msgs, dir, lookup)
            let parent_key = ensure_workspace_folder(
              "raft", folder_by_lower, drafts, dir,
            )
            let exp_path = "\{dir_prefix}\{ch_name}.md"
            drafts.push({
              source_key: "raft:channel:\{ch_id}",
              parent_source_key: parent_key,
              export_path: exp_path,
              title: ch_name,
              raw_body: render_threaded_timeline_markdown(normalized_msgs),
              source_kind: "page",
              alias_paths: [exp_path],
            })
          }
        }
        None => ()
      }

      for doc_spec in [
        ("note", json_get(Some(rec), "notes")),
        ("memory", json_first_present(Some(rec), ["memories", "memory"])),
      ] {
        let (kind, list_val) = doc_spec
        match as_json_array(list_val) {
          Some(doc_list) => {
            handled_container = true
            for doc_raw in doc_list {
              let doc = match as_json_object(doc_raw) {
                Some(m) => m
                None => continue
              }
              let raw_doc_id = first_string(Some(doc), ["id", "slug"])
              let doc_id = if raw_doc_id.length() > 0 {
                raw_doc_id
              } else {
                "\{kind}-\{drafts.length() + 1}"
              }
              let raw_doc_title = first_string(
                Some(doc),
                ["title", "name", "key"],
              )
              let doc_title = if raw_doc_title.length() > 0 {
                raw_doc_title
              } else if kind == "memory" {
                "Memory"
              } else {
                "Untitled Note"
              }
              let doc_body = extract_text_content(
                json_first_present(
                  Some(doc),
                  ["content", "body", "markdown", "text", "summary"],
                ),
              )
              let parent_key = ensure_workspace_folder(
                "raft", folder_by_lower, drafts, dir,
              )
              drafts.push({
                source_key: "raft:\{kind}:\{doc_id}",
                parent_source_key: parent_key,
                export_path: "\{dir_prefix}\{doc_id}.md",
                title: doc_title,
                raw_body: doc_body,
                source_kind: "page",
                alias_paths: [],
              })
            }
          }
          None => ()
        }
      }

      let messages_opt = as_json_array(json_get(Some(rec), "messages"))
      let is_flat_msg = json_is_truthy(json_get(Some(rec), "sender")) ||
        json_is_truthy(json_get(Some(rec), "text")) ||
        json_is_truthy(json_get(Some(rec), "content")) ||
        json_is_truthy(json_get(Some(rec), "body"))
      if messages_opt is None && (handled_container || !is_flat_msg) {
        continue
      }
      let container_id = if messages_opt is Some(_) && target_id.length() > 0 {
        target_id
      } else {
        to_lower_str(clean)
      }
      let ws_id_raw = first_string(
        as_json_object(json_get(Some(rec), "workspace")),
        ["id"],
      )
      let ws_key = if ws_id_raw.length() > 0 { ws_id_raw } else { ws }
      let hist_key = "\{dir.length()}:\{dir}|\{ws_key.length()}:\{ws_key}|\{container_id}"
      let history = match histories.get(hist_key) {
        Some(h) => h
        None => {
          let h : RaftHistoryBucket = {
            dir,
            container_id,
            container_title: if target_name.length() > 0 {
              target_name
            } else {
              file_title
            },
            raw_messages: [],
            paginated: false,
          }
          histories[hist_key] = h
          h
        }
      }
      match messages_opt {
        Some(messages) => {
          if json_is_true(json_get(Some(rec), "hasOlder")) ||
            json_is_true(json_get(Some(rec), "hasNewer")) ||
            json_is_true(json_get(Some(rec), "has_older")) ||
            json_is_true(json_get(Some(rec), "has_newer")) ||
            next_kind == "read_older" ||
            next_kind == "read_newer" {
            history.paginated = true
          }
          for message in messages {
            match as_json_object(message) {
              Some(row) => history.raw_messages.push(row)
              None => ()
            }
          }
        }
        None => history.raw_messages.push(rec)
      }
    }
  }

  let target_keys : Map[String, Bool] = Map([])
  for _, history in histories {
    if history.paginated {
      warnings.push(
        "Raft returned a page of history for \"\{history.container_title}\". Only messages in the selected files will be imported.",
      )
    }
    if history.raw_messages.length() > 0 {
      let dir = history.dir
      let dir_prefix = if dir.length() > 0 { "\{dir}/" } else { "" }
      let parent_source_key = ensure_workspace_folder(
        "raft", folder_by_lower, drafts, dir,
      )
      let by_thread : Map[String, RaftThreadBucket] = Map([])
      let channel_root_msgs : Array[Json] = []
      for msg in history.raw_messages {
        let thread_rec = as_json_object(json_get(Some(msg), "thread"))
        let mut thread_id = first_string(thread_rec, ["id"])
        if thread_id.length() == 0 {
          thread_id = first_string(Some(msg), ["threadId", "thread_id"])
        }
        let thread_title = first_string(thread_rec, ["title", "name"])
        if thread_id.length() > 0 {
          let bucket = match by_thread.get(thread_id) {
            Some(b) => b
            None => {
              let b : RaftThreadBucket = {
                title: if thread_title.length() > 0 {
                  thread_title
                } else {
                  "Thread \{thread_id}"
                },
                msgs: [],
              }
              by_thread[thread_id] = b
              b
            }
          }
          if thread_title.length() > 0 &&
            starts_with_str(bucket.title, "Thread ") {
            bucket.title = thread_title
          }
          bucket.msgs.push(Json::object(msg))
        } else {
          channel_root_msgs.push(Json::object(msg))
        }
      }

      let export_path = "\{dir_prefix}\{history.container_title}.md"
      let normalized_root = normalize_raft_messages(
        channel_root_msgs, dir, lookup,
      )
      if by_thread.length() == 1 && normalized_root.length() == 0 {
        for only_id, only_thread in by_thread {
          drafts.push({
            source_key: "raft:thread:\{history.container_id}:\{only_id}",
            parent_source_key,
            export_path,
            title: if history.container_title != "messages" {
              history.container_title
            } else {
              only_thread.title
            },
            raw_body: render_threaded_timeline_markdown(
              normalize_raft_messages(only_thread.msgs, dir, lookup),
            ),
            source_kind: "page",
            alias_paths: [export_path],
          })
        }
      } else {
        let channel_key = claim_source_key(
          target_keys,
          "raft:target:\{history.container_id}",
        )
        drafts.push({
          source_key: channel_key,
          parent_source_key,
          export_path,
          title: history.container_title,
          raw_body: render_threaded_timeline_markdown(normalized_root),
          source_kind: if by_thread.length() > 0 &&
            normalized_root.length() == 0 {
            "folder"
          } else {
            "page"
          },
          alias_paths: [export_path],
        })
        for thread_id, bucket in by_thread {
          let thread_export_path = "\{dir_prefix}\{history.container_title}/\{thread_id}.md"
          drafts.push({
            source_key: "raft:thread:\{history.container_id}:\{thread_id}",
            parent_source_key: Some(channel_key),
            export_path: thread_export_path,
            title: bucket.title,
            raw_body: render_threaded_timeline_markdown(
              normalize_raft_messages(
                bucket.msgs,
                dirname_posix(thread_export_path),
                lookup,
              ),
            ),
            source_kind: "page",
            alias_paths: [thread_export_path],
          })
        }
      }
    }
  }

  append_markdown_files_as_pages("raft", files, drafts, folder_by_lower)
  finalize_workspace_import(
    "raft",
    workspace_name,
    drafts,
    lookup.asset_paths,
    warnings,
  )
}

///|
fn find_csv_col_idx(headers : Array[String], names : Array[String]) -> Int {
  for idx = 0; idx < headers.length(); idx = idx + 1 {
    let h = headers[idx]
    for name in names {
      if h == name {
        return idx
      }
    }
  }
  -1
}

///|
fn csv_cell_trimmed(row : Array[String], col : Int) -> String {
  if col >= 0 && col < row.length() {
    trim_js(row[col])
  } else {
    ""
  }
}

///|
#export_name("parseMulticaExportMbt")
pub fn parse_multica_export_mbt(
  files : FixedArray[MbtWorkspaceImportRawFile],
  default_workspace_name : String,
) -> MbtWorkspaceImportResult {
  let warnings : Array[String] = []
  let lookup = build_asset_lookup(files)
  let drafts : Array[DraftPage] = []
  let folder_by_lower : Map[String, String] = Map([])
  let group_keys : Map[String, String] = Map([])
  let mut workspace_name = default_workspace_name

  for csv_pair in sorted_csv_text_files(files) {
    let clean = normalize_posix_path(csv_pair.0)
    let dir = dirname_posix(clean)
    let dir_prefix = if dir.length() > 0 { "\{dir}/" } else { "" }
    let rows = parse_csv_rows(csv_pair.1)
    if rows.length() == 0 {
      continue
    }
    let headers : Array[String] = []
    for h in rows[0] {
      headers.push(to_lower_str(trim_js(h)))
    }
    let id_col = find_csv_col_idx(
      headers,
      ["id", "identifier", "key", "issue_id", "number"],
    )
    let title_col = find_csv_col_idx(
      headers,
      ["title", "name", "subject", "summary"],
    )
    let desc_col = find_csv_col_idx(
      headers,
      ["description", "body", "content", "details"],
    )
    let status_col = find_csv_col_idx(headers, ["status", "state"])
    let priority_col = find_csv_col_idx(headers, ["priority"])
    let project_col = find_csv_col_idx(
      headers,
      ["project", "project_name", "team", "workspace"],
    )
    let assignee_col = find_csv_col_idx(
      headers,
      ["assignee", "assignee_name", "owner"],
    )
    let labels_col = find_csv_col_idx(headers, ["labels", "tags"])
    let created_col = find_csv_col_idx(
      headers,
      ["created_at", "created", "createdat"],
    )

    let raw_base = basename_posix(clean)
    let base_title = if ends_with_ci(raw_base, ".csv") {
      substr(raw_base, 0, raw_base.length() - 4)
    } else {
      raw_base
    }
    let table_key = "multica:csv-index:\{to_lower_str(clean)}"
    let table_export = if ends_with_ci(clean, ".csv") {
      substr(clean, 0, clean.length() - 4) + ".md"
    } else {
      clean
    }
    drafts.push({
      source_key: table_key,
      parent_source_key: ensure_workspace_folder(
        "multica", folder_by_lower, drafts, dir,
      ),
      export_path: table_export,
      title: base_title,
      raw_body: csv_to_markdown_table(csv_pair.1),
      source_kind: "page",
      alias_paths: [clean],
    })

    if title_col < 0 {
      continue
    }
    for r = 1; r < rows.length(); r = r + 1 {
      let row = rows[r]
      let raw_title = csv_cell_trimmed(row, title_col)
      let raw_id = csv_cell_trimmed(row, id_col)
      let issue_id = if raw_id.length() > 0 { raw_id } else { "row-\{r}" }
      if raw_title.length() == 0 && issue_id.length() == 0 {
        continue
      }
      let project = csv_cell_trimmed(row, project_col)
      let parent_source_key = if project.length() > 0 {
        ensure_workspace_group(
          "multica",
          group_keys,
          drafts,
          project,
          Some(table_key),
        )
      } else {
        Some(table_key)
      }
      let meta_lines : Array[String] = []
      if raw_id.length() > 0 {
        meta_lines.push("- **ID**: \{raw_id}")
      }
      let st = csv_cell_trimmed(row, status_col)
      if st.length() > 0 {
        meta_lines.push("- **Status**: \{st}")
      }
      let pr = csv_cell_trimmed(row, priority_col)
      if pr.length() > 0 {
        meta_lines.push("- **Priority**: \{pr}")
      }
      let asg = csv_cell_trimmed(row, assignee_col)
      if asg.length() > 0 {
        meta_lines.push("- **Assignee**: \{asg}")
      }
      let lbl = csv_cell_trimmed(row, labels_col)
      if lbl.length() > 0 {
        meta_lines.push("- **Labels**: \{lbl}")
      }
      let cr = csv_cell_trimmed(row, created_col)
      if cr.length() > 0 {
        meta_lines.push("- **Created**: \{format_utc_timestamp_str(cr)}")
      }
      let desc = csv_cell_trimmed(row, desc_col)
      let body_parts : Array[String] = []
      let meta_joined = join_strs(meta_lines, "\n")
      if meta_joined.length() > 0 {
        body_parts.push(meta_joined)
      }
      if desc.length() > 0 {
        body_parts.push(desc)
      }
      drafts.push({
        source_key: "multica:issue:\{to_lower_str(clean)}:\{issue_id}:\{r}",
        parent_source_key,
        export_path: "\{dir_prefix}\{issue_id}.md",
        title: if raw_title.length() > 0 { raw_title } else { issue_id },
        raw_body: join_strs(body_parts, "\n\n"),
        source_kind: "page",
        alias_paths: [],
      })
    }
  }

  let projects_by_id : Map[String, String] = Map([])
  let parsed_multica_json = parsed_json_files(files)
  for entry in parsed_multica_json {
    for item in entry.parsed_items {
      let rec = match as_json_object(item) {
        Some(m) => m
        None => continue
      }
      match as_json_array(json_get(Some(rec), "projects")) {
        Some(projs) =>
          for proj_raw in projs {
            match as_json_object(proj_raw) {
              Some(proj) => {
                let pid = first_string(
                  Some(proj),
                  ["id", "project_id", "projectId", "slug"],
                )
                let pname = first_string(Some(proj), ["name", "title"])
                if pid.length() > 0 &&
                  pname.length() > 0 &&
                  !projects_by_id.contains(pid) {
                  projects_by_id[pid] = pname
                }
              }
              None => ()
            }
          }
        None => ()
      }
    }
  }

  for entry in parsed_multica_json {
    let clean = entry.clean
    let dir = entry.dir
    let dir_prefix = if dir.length() > 0 { "\{dir}/" } else { "" }
    let items : Array[Map[String, Json]] = []

    for item in entry.parsed_items {
      let rec = match as_json_object(item) {
        Some(m) => m
        None => continue
      }
      let mut ws = first_string(
        as_json_object(json_get(Some(rec), "workspace")),
        ["name"],
      )
      if ws.length() == 0 {
        ws = first_string(Some(rec), ["workspaceName"])
      }
      if ws.length() > 0 {
        workspace_name = ws
      }
      let mut handled_container = as_json_array(json_get(Some(rec), "projects"))
        is Some(_)
      match as_json_array(json_get(Some(rec), "issues")) {
        Some(arr) => {
          handled_container = true
          for row in arr {
            match as_json_object(row) {
              Some(r) => items.push(r)
              None => ()
            }
          }
        }
        None => ()
      }
      match as_json_array(json_get(Some(rec), "items")) {
        Some(arr) => {
          handled_container = true
          for row in arr {
            match as_json_object(row) {
              Some(r) => items.push(r)
              None => ()
            }
          }
        }
        None => ()
      }
      match as_json_array(json_get(Some(rec), "agents")) {
        Some(arr) => {
          handled_container = true
          let agent_lines : Array[String] = []
          for a_raw in arr {
            match as_json_object(a_raw) {
              Some(a) => {
                let raw_aname = first_string(Some(a), ["name", "id"])
                let aname = if raw_aname.length() > 0 {
                  raw_aname
                } else {
                  "Agent"
                }
                let raw_arole = first_string(
                  Some(a),
                  ["role", "model", "status"],
                )
                let arole = if raw_arole.length() > 0 {
                  raw_arole
                } else {
                  "agent"
                }
                agent_lines.push("- **\{aname}** (\{arole})")
              }
              None => ()
            }
          }
          if agent_lines.length() > 0 {
            let agent_exp = if ends_with_ci(clean, ".json") {
              substr(clean, 0, clean.length() - 5) + ".md"
            } else {
              clean
            }
            drafts.push({
              source_key: "multica:agents:\{to_lower_str(clean)}",
              parent_source_key: ensure_workspace_folder(
                "multica", folder_by_lower, drafts, dir,
              ),
              export_path: agent_exp,
              title: "Agents",
              raw_body: join_strs(agent_lines, "\n"),
              source_kind: "page",
              alias_paths: [],
            })
          }
        }
        None => ()
      }
      if !handled_container {
        items.push(rec)
      }
    }

    for i = 0; i < items.length(); i = i + 1 {
      let rec = items[i]
      let raw_id = first_string(Some(rec), ["id", "identifier", "key"])
      let id = if raw_id.length() > 0 { raw_id } else { "\{clean}-\{i + 1}" }
      let raw_title = first_string(Some(rec), ["title", "name", "subject"])
      let title = if raw_title.length() > 0 { raw_title } else { id }
      let project_val = json_get(Some(rec), "project")
      let project_rec = as_json_object(project_val)
      let mut project_id = first_string(
        project_rec,
        ["id", "project_id", "projectId"],
      )
      if project_id.length() == 0 {
        project_id = first_string(Some(rec), ["project_id", "projectId"])
      }
      let raw_project_field = match project_val {
        String(s) => trim_js(s)
        _ => ""
      }
      let mut project = first_string(project_rec, ["name", "title"])
      if project.length() == 0 {
        project = first_string(Some(rec), ["projectName", "project_name"])
      }
      if project.length() == 0 && project_id.length() > 0 {
        project = match projects_by_id.get(project_id) {
          Some(p) => p
          None => ""
        }
      }
      if project.length() == 0 && raw_project_field.length() > 0 {
        project = match projects_by_id.get(raw_project_field) {
          Some(p) => p
          None => raw_project_field
        }
      }
      if project.length() == 0 {
        project = project_id
      }

      let dir_parent = ensure_workspace_folder(
        "multica", folder_by_lower, drafts, dir,
      )
      let parent_source_key = ensure_workspace_group(
        "multica", group_keys, drafts, project, dir_parent,
      )
      let meta : Array[String] = []
      let status = first_string(Some(rec), ["status", "state"])
      let priority = first_string(Some(rec), ["priority"])
      let mut assignee = first_string(
        as_json_object(json_get(Some(rec), "assignee")),
        ["name"],
      )
      if assignee.length() == 0 {
        assignee = first_string(Some(rec), ["assignee"])
      }
      if status.length() > 0 {
        meta.push("- **Status**: \{status}")
      }
      if priority.length() > 0 {
        meta.push("- **Priority**: \{priority}")
      }
      if assignee.length() > 0 {
        meta.push("- **Assignee**: \{assignee}")
      }
      let desc = extract_text_content(
        json_first_present(
          Some(rec),
          ["description", "body", "content", "markdown"],
        ),
      )
      let attachments = format_attachment_markdown(
        json_first_present(Some(rec), ["attachments", "files"]),
        dir,
        lookup,
      )
      let comments_raw = match as_json_array(json_get(Some(rec), "comments")) {
        Some(arr) => arr
        None =>
          match as_json_array(json_get(Some(rec), "messages")) {
            Some(arr) => arr
            None => []
          }
      }
      let comments_md = if comments_raw.length() > 0 {
        "## Comments\n\n" +
        render_threaded_timeline_markdown(
          normalize_raft_messages(comments_raw, dir, lookup),
        )
      } else {
        ""
      }
      let body_parts : Array[String] = []
      let meta_s = join_strs(meta, "\n")
      let att_s = join_strs(attachments, "\n")
      if meta_s.length() > 0 {
        body_parts.push(meta_s)
      }
      if desc.length() > 0 {
        body_parts.push(desc)
      }
      if att_s.length() > 0 {
        body_parts.push(att_s)
      }
      if comments_md.length() > 0 {
        body_parts.push(comments_md)
      }
      drafts.push({
        source_key: "multica:json:\{id}:\{i}",
        parent_source_key,
        export_path: "\{dir_prefix}\{id}.md",
        title,
        raw_body: join_strs(body_parts, "\n\n"),
        source_kind: "page",
        alias_paths: [],
      })
    }
  }

  append_markdown_files_as_pages("multica", files, drafts, folder_by_lower)
  finalize_workspace_import(
    "multica",
    workspace_name,
    drafts,
    lookup.asset_paths,
    warnings,
  )
}
