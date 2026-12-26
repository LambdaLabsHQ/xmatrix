///|
/// Effect-as-Data planners for block access authorization, message edits &
/// merges, collection mutations (reactions/comments/annotations/attachments),
/// document patch batches, moves/reverts, work-activity / system-notice /
/// app-fact updates, sender snapshot repairs, questionnaire routing, and
/// block undo validation in `postgres-message-authority.ts`.

///|
const MAX_EDIT_BODY_BYTES : Int = 65536

///|
/// Evaluates Channel & block access gates for `loadAuthorizedChannelBlockBundle`
/// and `postgresReadCollaborativeChannelBlock`.
pub fn evaluate_block_access_json(input_json : String) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "block access input is invalid")
  }
  let require_write = obj_get_bool_or(inp, "requireWrite", false)
  let actor_kind = match obj_get_str(inp, "actorKind") {
    Some(k) => k
    None => ""
  }
  let allow_agent = obj_get_bool_or(inp, "allowAgent", false)
  let can_write = obj_get_bool_or(inp, "canWrite", false)
  let can_read = obj_get_bool_or(inp, "canRead", false)
  if require_write {
    let permitted = actor_kind == "user" || (allow_agent && actor_kind == "agent")
    if !permitted || !can_write {
      return err_decision(
        "channel_write_forbidden",
        403,
        "Channel write permission is required to co-edit blocks",
      )
    }
  } else if !can_read {
    return err_decision(
      "channel_read_forbidden",
      403,
      "Channel read permission is required",
    )
  }
  if obj_get_bool_or(inp, "checkCandidate", false) {
    if obj_get_bool_or(inp, "recalled", false) {
      return err_decision(
        "message_recalled",
        409,
        "Recalled blocks cannot be accessed",
      )
    }
    if obj_get_bool_or(inp, "deleted", false) {
      return err_decision(
        "message_deleted",
        409,
        "Deleted blocks cannot be accessed",
      )
    }
    if !obj_get_bool_or(inp, "hasPayloadBundle", false) {
      return err_decision(
        "message_payload_not_local",
        409,
        "Archived block content must be restored before access",
      )
    }
  }
  if obj_get_bool_or(inp, "checkCoedit", false) {
    let app_meta = obj_get_obj(inp, "appMetadata")
    match app_meta {
      Some(m) =>
        if is_streaming_block_meta_map(m) {
          return err_decision(
            "block_streaming",
            409,
            "Cannot co-edit a block while it is streaming",
          )
        }
      None => ()
    }
    let block_id = match obj_get_str(inp, "blockId") {
      Some(s) => s
      None => ""
    }
    let sender_kind = match obj_get_str(inp, "senderKind") {
      Some(s) => s
      None => ""
    }
    let message_kind = match obj_get_str(inp, "messageKind") {
      Some(s) => s
      None => ""
    }
    if !is_collaboratively_editable_internal(
      block_id,
      sender_kind,
      message_kind,
      app_meta,
    ) {
      return err_decision(
        "message_not_editable",
        409,
        "System, app, and card blocks cannot be edited collaboratively",
      )
    }
  }
  ok_decision("{\"ok\":true}")
}

///|
/// Evaluates `sameLastWriter` for 3-way merge strategy selection in
/// `prepareEditedCandidate`.
fn check_same_last_writer_map(
  last_edited_by : Map[String, Json]?,
  actor_kind : String,
  actor_id : String,
  is_original_author : Bool,
) -> Bool {
  match last_edited_by {
    Some(rec) => {
      let rec_kind = match obj_get_str(rec, "kind") {
        Some(k) => k
        None => ""
      }
      if actor_kind == "user" {
        if rec_kind != "user" {
          return false
        }
        let uid = match obj_get_str(rec, "userId") {
          Some(s) => s
          None => ""
        }
        let iid = match obj_get_str(rec, "identityId") {
          Some(s) => s
          None => ""
        }
        uid == actor_id || iid == "user:" + actor_id
      } else if actor_kind == "agent" {
        if rec_kind != "agent" {
          return false
        }
        let aid = match obj_get_str(rec, "agentId") {
          Some(s) => s
          None => ""
        }
        let inst = match obj_get_str(rec, "instanceId") {
          Some(s) => s
          None => ""
        }
        let iid = match obj_get_str(rec, "identityId") {
          Some(s) => s
          None => ""
        }
        aid == actor_id || inst == actor_id || iid == actor_id
      } else {
        false
      }
    }
    None => is_original_author
  }
}

///|
/// Preflight validation for `prepareEditedCandidate`: validates `incomingBody`
/// type & 64 KiB UTF-8 limit, enforces non-author streaming/co-edit gates,
/// and determines `isOriginalAuthor` and `sameLastWriter`.
pub fn plan_edit_candidate_preflight_json(
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "body is invalid")
  }
  let family = match obj_get_str(inp, "family") {
    Some(f) => f
    None => "edit-message"
  }
  let bundle_body = match obj_get_str(inp, "bundleBody") {
    Some(b) => b
    None => ""
  }
  let incoming_body = if family == "edit-message" {
    let has_incoming = obj_get_bool_or(inp, "hasIncomingBody", false)
    let has_fold = obj_get_bool_or(inp, "hasFold", false)
    if !has_incoming && has_fold {
      bundle_body
    } else if !obj_get_bool_or(inp, "incomingBodyIsString", false) {
      return err_decision("invalid_command", 400, "body is invalid")
    } else {
      match obj_get_str(inp, "incomingBody") {
        Some(s) => s
        None => return err_decision("invalid_command", 400, "body is invalid")
      }
    }
  } else {
    bundle_body
  }
  if utf8_byte_len(incoming_body) > MAX_EDIT_BODY_BYTES {
    return err_decision("invalid_command", 400, "body is invalid")
  }
  let actor_kind = match obj_get_str(inp, "actorKind") {
    Some(k) => k
    None => ""
  }
  let actor_id = match obj_get_str(inp, "actorId") {
    Some(id) => id
    None => ""
  }
  let sender_kind = match obj_get_str(inp, "senderKind") {
    Some(k) => k
    None => ""
  }
  let sender_id = match obj_get_str(inp, "senderId") {
    Some(id) => id
    None => ""
  }
  let message_id = match obj_get_str(inp, "messageId") {
    Some(id) => id
    None => ""
  }
  let message_kind = match obj_get_str(inp, "messageKind") {
    Some(k) => k
    None => ""
  }
  let is_original_author = sender_kind == actor_kind && sender_id == actor_id
  let app_meta = obj_get_obj(inp, "existingAppMetadata")
  if family == "edit-message" && !is_original_author {
    match app_meta {
      Some(m) =>
        if is_streaming_block_meta_map(m) {
          return err_decision(
            "block_streaming",
            409,
            "Cannot co-edit a block while it is streaming",
          )
        }
      None => ()
    }
    if !is_collaboratively_editable_internal(
      message_id,
      sender_kind,
      message_kind,
      app_meta,
    ) {
      return err_decision(
        "message_not_editable",
        409,
        "System, app, and card blocks cannot be edited collaboratively",
      )
    }
  }
  let last_edited_by = match app_meta {
    Some(m) => obj_get_obj(m, LAST_EDITED_BY_METADATA_KEY)
    None => None
  }
  let same_last_writer = check_same_last_writer_map(
    last_edited_by,
    actor_kind,
    actor_id,
    is_original_author,
  )
  let out : Map[String, Json] = Map([])
  out.set("incomingBody", json_str(incoming_body))
  out.set("isOriginalAuthor", json_bool(is_original_author))
  out.set("sameLastWriter", json_bool(same_last_writer))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Persist only the display identity, never the whole actor snapshot (email,
/// runtime or work context). The creator is already in the sender snapshot.
fn retain_paragraph_author(
  authors : Array[Json],
  actor : Map[String, Json],
) -> Unit {
  let kind = obj_get_str(actor, "kind").unwrap_or("")
  if kind != "user" && kind != "agent" { return }
  let field = if kind == "agent" { "instanceId" } else { "userId" }
  let id = obj_get_trimmed_str(actor, field).unwrap_or("")
  let label = obj_get_trimmed_str(actor, "label").unwrap_or("")
  if id == "" || label == "" { return }
  let author : Map[String, Json] = Map([])
  author.set("kind", json_str(kind))
  author.set("label", json_str(label))
  author.set(field, json_str(id))
  for i = 0; i < authors.length(); i = i + 1 {
    match authors[i] {
      Object(prior) =>
        if obj_get_str(prior, "kind") == Some(kind) &&
          obj_get_str(prior, field) == Some(id) {
          authors[i] = json_obj(author)
          return
        }
      _ => ()
    }
  }
  authors.push(json_obj(author))
}

///|
/// Plans `residual`, `appMetadata`, `recordBlockRevision`, and `editedBy` for
/// `prepareEditedCandidate` once the merged body & `editStart` have been computed.
pub fn plan_edit_metadata_and_residual_json(
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "edit metadata input is invalid")
  }
  let family = match obj_get_str(inp, "family") {
    Some(f) => f
    None => "edit-message"
  }
  let body = match obj_get_str(inp, "body") {
    Some(b) => b
    None => ""
  }
  if family == "edit-message" && utf8_byte_len(body) > MAX_EDIT_BODY_BYTES {
    return err_decision("invalid_command", 400, "body is invalid")
  }
  let is_original_author = obj_get_bool_or(inp, "isOriginalAuthor", false)
  let existing_app_meta = obj_get_obj(inp, "existingAppMetadata")
  let bundle_residual = obj_get_obj(inp, "bundleResidual")
  let has_bundle_residual = obj_get_bool_or(inp, "hasBundleResidual", false)
  let actor_snapshot = obj_get_obj(inp, "actorSnapshot")
  let candidate_from = obj_get_obj(inp, "candidateFrom")
  let out : Map[String, Json] = Map([])
  if family == "message-rich-reply-app-metadata" {
    let next_res : Map[String, Json] = if has_bundle_residual {
      match bundle_residual {
        Some(br) => copy_obj_map(br)
        None => Map([])
      }
    } else {
      Map([])
    }
    if obj_get_bool_or(inp, "hasReplyToMessageId", false) {
      match inp.get("replyToMessageId") {
        Some(v) => next_res.set("replyToMessageId", v)
        None => ()
      }
    }
    if obj_get_bool_or(inp, "hasAppMetadata", false) {
      match inp.get("sanitizedIncomingAppMetadata") {
        Some(Object(sim)) => {
          let merged = copy_obj_map(sim)
          match existing_app_meta {
            Some(em) =>
              match obj_get_str(em, WORK_TARGET_INSTANCE_KEY) {
                Some(wt) => merged.set(WORK_TARGET_INSTANCE_KEY, json_str(wt))
                None => ()
              }
            None => ()
          }
          next_res.set("appMetadata", json_obj(merged))
        }
        Some(other) => next_res.set("appMetadata", other)
        None => ()
      }
    }
    out.set("hasResidual", json_bool(true))
    out.set("residual", json_obj(next_res))
  } else {
    let mut next_meta : Map[String, Json]? = match existing_app_meta {
      Some(em) => Some(copy_obj_map(em))
      None => None
    }
    if !is_original_author {
      match actor_snapshot {
        Some(snap) => {
          let m = match next_meta {
            Some(cur) => cur
            None => Map([])
          }
          m.set(LAST_EDITED_BY_METADATA_KEY, json_obj(snap))
          next_meta = Some(m)
        }
        None => ()
      }
    } else {
      match next_meta {
        Some(m) =>
          if obj_has_key(m, LAST_EDITED_BY_METADATA_KEY) {
            m.remove(LAST_EDITED_BY_METADATA_KEY)
            next_meta = if m.length() > 0 { Some(m) } else { None }
          }
        None => ()
      }
    }
    let fold_action = match obj_get_str(inp, "foldAction") {
      Some(s) => s
      None => "keep"
    }
    if fold_action == "clear" {
      match next_meta {
        Some(m) =>
          if obj_has_key(m, BLOCK_FOLD_METADATA_KEY) {
            m.remove(BLOCK_FOLD_METADATA_KEY)
            next_meta = if m.length() > 0 { Some(m) } else { None }
          }
        None => ()
      }
    } else if fold_action == "invalid" {
      return err_decision("invalid_command", 400, "fold is invalid")
    } else if fold_action == "set" {
      match inp.get("normalizedFold") {
        Some(nf) => {
          let m = match next_meta {
            Some(cur) => cur
            None => Map([])
          }
          m.set(BLOCK_FOLD_METADATA_KEY, nf)
          next_meta = Some(m)
        }
        None => return err_decision("invalid_command", 400, "fold is invalid")
      }
    }
    let next_res : Map[String, Json] = match bundle_residual {
      Some(br) => copy_obj_map(br)
      None => Map([])
    }
    if obj_get_bool_or(inp, "bodyChanged", false) {
      // Seed older paragraphs once from the only previously retained editor.
      let authors = match obj_get_arr(next_res, "paragraphCoauthors") {
        Some(saved) => saved.copy()
        None => {
          let initial : Array[Json] = []
          match edited_by_from_meta_map(existing_app_meta) {
            Some(editor) => retain_paragraph_author(initial, editor)
            None => ()
          }
          initial
        }
      }
      let live_authors = obj_get_arr(inp, "liveAuthors").unwrap_or([])
      if live_authors.length() > 0 {
        for editor in live_authors {
          match editor {
            Object(writer) =>
              if obj_get_str(inp, "senderKind") != Some("user") ||
                obj_get_str(writer, "userId") != obj_get_str(inp, "senderId") {
                retain_paragraph_author(authors, writer)
              }
            _ => ()
          }
        }
      } else if !is_original_author {
        match actor_snapshot {
          Some(editor) => retain_paragraph_author(authors, editor)
          None => ()
        }
      }
      if authors.length() > 0 {
        next_res.set("paragraphCoauthors", json_arr(authors))
      }
      match inp.get("editStart") {
        Some(es) => next_res.set("editStart", es)
        None => ()
      }
    } else {
      next_res.remove("editStart")
    }
    match next_meta {
      Some(m) => next_res.set("appMetadata", json_obj(m))
      None => next_res.remove("appMetadata")
    }
    if next_res.length() > 0 {
      out.set("hasResidual", json_bool(true))
      out.set("residual", json_obj(next_res))
    } else {
      out.set("hasResidual", json_bool(false))
    }
  }
  let revisions_enabled = obj_get_bool_or(inp, "revisionsFlagEnabled", false)
  let record_block_revision = family == "edit-message" &&
    (revisions_enabled || !is_original_author)
  out.set("recordBlockRevision", json_bool(record_block_revision))
  match actor_snapshot {
    Some(s) => out.set("editedBy", json_obj(s))
    None =>
      match candidate_from {
        Some(f) => out.set("editedBy", json_obj(f))
        None => ()
      }
  }
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Validates voice-transcript checkpoint edit guards and plans edit-dispatch flags.
pub fn plan_edit_update_dispatch_json(
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "edit dispatch input is invalid")
  }
  let actor_kind = match obj_get_str(inp, "actorKind") {
    Some(k) => k
    None => ""
  }
  let actor_id = match obj_get_str(inp, "actorId") {
    Some(id) => id
    None => ""
  }
  let sender_kind = match obj_get_str(inp, "senderKind") {
    Some(k) => k
    None => ""
  }
  let sender_id = match obj_get_str(inp, "senderId") {
    Some(id) => id
    None => ""
  }
  let bundle_body = match obj_get_str(inp, "bundleBody") {
    Some(b) => b
    None => ""
  }
  let body = match obj_get_str(inp, "body") {
    Some(b) => b
    None => ""
  }
  let incoming_body = match obj_get_str(inp, "incomingBody") {
    Some(b) => b
    None => ""
  }
  let explicit_expected = obj_get_bool_or(inp, "explicitExpectedVersion", false)
  let base_matches_bundle = obj_get_bool_or(inp, "baseBodyMatchesBundle", false)
  let has_input_body = obj_get_bool_or(inp, "hasInputBody", false)
  let has_voice_transcript = obj_get_bool_or(inp, "hasVoiceTranscript", false)
  if has_voice_transcript {
    let prefix = "**Voice transcript**"
    if actor_kind != "user" ||
      sender_kind != "user" ||
      sender_id != actor_id ||
      !explicit_expected ||
      !base_matches_bundle ||
      has_input_body ||
      !starts_with_str(bundle_body, prefix) ||
      !starts_with_str(body, prefix) {
      return err_decision(
        "message_edit_conflict",
        409,
        "Voice transcript has changed",
      )
    }
  }
  let family = match obj_get_str(inp, "family") {
    Some(f) => f
    None => "edit-message"
  }
  let diff_base = match obj_get_str(inp, "diffPreviousBody") {
    Some(dpb) => if base_matches_bundle { dpb } else { bundle_body }
    None => bundle_body
  }
  let has_invocations = obj_get_bool_or(inp, "hasInvocationSelections", false)
  let should_compute_edit_scope = family == "edit-message" &&
    obj_get_bool_or(inp, "inputBodyIsString", false) &&
    (actor_kind == "user" || actor_kind == "agent") &&
    (body != diff_base || has_invocations)
  let launch_on_edit = should_compute_edit_scope && actor_kind == "user"
  let selection_matches_body = body == incoming_body
  let merge_dropped = obj_get_bool_or(inp, "mergeDroppedIncoming", false)
  let settle_recovery_op_ids = !merge_dropped && body != bundle_body
  let pass_tree_edits = obj_get_bool_or(inp, "hasLiveEdits", false) &&
    base_matches_bundle &&
    selection_matches_body
  let source_exec_id : String? = match obj_get_trimmed_str(inp, "sourceExecutionId") {
    Some(s) => Some(slice_str(s, 0, 300))
    None => None
  }
  let out : Map[String, Json] = Map([])
  out.set("diffBase", json_str(diff_base))
  out.set("shouldComputeEditScope", json_bool(should_compute_edit_scope))
  out.set("launchOnEdit", json_bool(launch_on_edit))
  out.set("selectionMatchesBody", json_bool(selection_matches_body))
  out.set("settleRecoveryOpIds", json_bool(settle_recovery_op_ids))
  out.set("passTreeEdits", json_bool(pass_tree_edits))
  out.set("bodyChanged", json_bool(bundle_body != body))
  out.set("diffBaseChanged", json_bool(diff_base != body))
  match source_exec_id {
    Some(s) => out.set("sourceExecutionId", json_str(s))
    None => ()
  }
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Validates and builds the `messages.mutateCollection(...)` parameters for
/// `message-reaction`, `document-comment-annotation`, `message-annotation`,
/// and `message-attachment`.
pub fn plan_collection_mutation_json(
  family : String,
  actor_kind : String,
  actor_id : String,
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "mutation input is invalid")
  }
  let out : Map[String, Json] = Map([])
  if family == "message-reaction" {
    if actor_kind == "user" {
      match inp.get("actorUserId") {
        None | Some(Null) => ()
        Some(String(auid)) =>
          if auid != actor_id {
            return err_decision("forbidden", 403, "Reaction actor is invalid")
          }
        Some(_) =>
          return err_decision("forbidden", 403, "Reaction actor is invalid")
      }
    }
    let emoji = match validate_bounded_text_opt(inp.get("emoji"), "emoji", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    let raw_label : Json? = match inp.get("reactorLabel") {
      Some(Null) | None => Some(json_str(actor_id))
      Some(v) => Some(v)
    }
    let reactor_label = match
      validate_bounded_text_opt(raw_label, "reactorLabel", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    out.set("kind", json_str("reaction"))
    out.set("emoji", json_str(emoji))
    out.set("reactorLabel", json_str(reactor_label))
    return ok_decision(stringify_json(json_obj(out)))
  }
  if family == "document-comment-annotation" {
    let ann_id = match
      validate_bounded_text_opt(inp.get("annotationId"), "annotationId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    let payload_obj = match inp.get("payload") {
      None | Some(Null) => Map([])
      Some(Object(m)) => m
      Some(_) =>
        return err_decision("invalid_command", 400, "payload is invalid")
    }
    let raw_author : Json? = match inp.get("authorLabel") {
      Some(Null) | None => Some(json_str(actor_id))
      Some(v) => Some(v)
    }
    let author_label = match
      validate_bounded_text_opt(raw_author, "authorLabel", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    let expected_ver = match obj_get_num(inp, "expectedAnnotationVersion") {
      Some(n) => n
      None => 0.0
    }
    out.set("kind", json_str("document-comment"))
    if obj_get_str(inp, "action") == Some("remove") {
      out.set("action", json_str("remove"))
    }
    out.set("expectedAnnotationVersion", json_num(expected_ver))
    out.set("annotationId", json_str(ann_id))
    out.set("payload", json_obj(payload_obj))
    out.set("authorLabel", json_str(author_label))
    return ok_decision(stringify_json(json_obj(out)))
  }
  if family == "message-annotation" {
    if actor_kind != "user" {
      return err_decision("forbidden", 403, "Annotation actor is invalid")
    }
    match inp.get("actorUserId") {
      None | Some(Null) => ()
      Some(String(auid)) =>
        if auid != actor_id {
          return err_decision("forbidden", 403, "Annotation actor is invalid")
        }
      Some(_) =>
        return err_decision("forbidden", 403, "Annotation actor is invalid")
    }
    let action = if obj_get_str(inp, "action") == Some("remove") {
      "remove"
    } else {
      "upsert"
    }
    let ann_id = match
      validate_bounded_text_opt(inp.get("annotationId"), "annotationId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    out.set("kind", json_str("annotation"))
    out.set("action", json_str(action))
    out.set("annotationId", json_str(ann_id))
    if action != "remove" {
      let ns = match
        validate_bounded_text_opt(inp.get("namespace"), "namespace", 300) {
        Ok(v) => v
        Err(e) => return e
      }
      let payload_obj = match inp.get("payload") {
        None | Some(Null) => Map([])
        Some(Object(m)) => m
        Some(_) =>
          return err_decision("invalid_command", 400, "payload is invalid")
      }
      let raw_author : Json? = match inp.get("authorLabel") {
        Some(Null) | None => Some(json_str(actor_id))
        Some(v) => Some(v)
      }
      let author_label = match
        validate_bounded_text_opt(raw_author, "authorLabel", 300) {
        Ok(v) => v
        Err(e) => return e
      }
      out.set("namespace", json_str(ns))
      out.set("payload", json_obj(payload_obj))
      out.set("authorLabel", json_str(author_label))
    }
    return ok_decision(stringify_json(json_obj(out)))
  }
  // message-attachment
  let action = if obj_get_str(inp, "action") == Some("remove") {
    "remove"
  } else {
    "add"
  }
  out.set("kind", json_str("attachment"))
  out.set("action", json_str(action))
  if action == "remove" {
    let att_id = match
      validate_bounded_text_opt(inp.get("attachmentId"), "attachmentId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    out.set("attachmentId", json_str(att_id))
  } else {
    let raw_owner : Json? = match inp.get("actorUserId") {
      Some(Null) | None =>
        match inp.get("authorityRootUserId") {
          Some(Null) | None => Some(json_str(actor_id))
          Some(v) => Some(v)
        }
      Some(v) => Some(v)
    }
    let owner = match
      validate_bounded_text_opt(raw_owner, "attachmentOwnerUserId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    out.set("attachmentOwnerUserId", json_str(owner))
  }
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Validates and normalizes `postgresMessageMove` (`move-message` /
/// `revert-message-move`) inputs and digest payload.
pub fn plan_message_move_json(
  kind : String,
  channel_id : String,
  actor_json : String,
  input_json : String,
) -> MbtAuthorityDecision {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "messageId is invalid")
  }
  let actor = match parse_json_obj(actor_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "principal is invalid")
  }
  let message_id = match
    validate_bounded_text_opt(inp.get("messageId"), "messageId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let actor_snapshot = obj_get_obj(inp, "actorSnapshot")
  let expected_ver : Int? = match obj_get_num(inp, "expectedEntityVersion") {
    Some(n) =>
      if is_safe_int_double(n) && n >= 1.0 {
        Some(n.to_int())
      } else {
        None
      }
    None => None
  }
  let after_id = obj_get_str(inp, "afterMessageId")
  let under_id = obj_get_str(inp, "underMessageId")
  let digest : Map[String, Json] = Map([])
  digest.set("kind", json_str(kind))
  digest.set("channelId", json_str(channel_id))
  digest.set("messageId", json_str(message_id))
  digest.set("principal", json_obj(actor))
  match expected_ver {
    Some(v) => digest.set("expectedEntityVersion", json_int(v))
    None => ()
  }
  match after_id {
    Some(a) => digest.set("afterMessageId", json_str(a))
    None => ()
  }
  match under_id {
    Some(u) => digest.set("underMessageId", json_str(u))
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("messageId", json_str(message_id))
  match actor_snapshot {
    Some(snap) => out.set("actorSnapshot", json_obj(snap))
    None => ()
  }
  match expected_ver {
    Some(v) => out.set("expectedEntityVersion", json_int(v))
    None => ()
  }
  match after_id {
    Some(a) => out.set("afterMessageId", json_str(a))
    None => ()
  }
  match under_id {
    Some(u) => out.set("underMessageId", json_str(u))
    None => ()
  }
  out.set("digestPayload", json_obj(digest))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Plans `prepareDocumentPatchOperations` targets: validates each `chunkId` as
/// bounded `messageId` and maps `op.kind` to repository mutation family.
pub fn plan_document_patch_targets_json(
  operations_json : String,
) -> MbtAuthorityDecision {
  let ops = match parse_json_arr(operations_json) {
    Some(a) => a
    None => return ok_decision("[]")
  }
  let out : Array[Json] = []
  for i = 0; i < ops.length(); i = i + 1 {
    let op = match ops[i] {
      Object(m) => m
      _ => return err_decision("invalid_command", 400, "messageId is invalid")
    }
    let message_id = match
      validate_bounded_text_opt(op.get("chunkId"), "messageId", 300) {
      Ok(v) => v
      Err(e) => return e
    }
    let kind = match obj_get_str(op, "kind") {
      Some(k) => k
      None => "recall"
    }
    let family = if kind == "edit" {
      "edit-message"
    } else if kind == "restore" {
      "block-undo"
    } else {
      "recall-message"
    }
    let entry : Map[String, Json] = Map([])
    entry.set("messageId", json_str(message_id))
    entry.set("family", json_str(family))
    out.push(json_obj(entry))
  }
  ok_decision(stringify_json(json_arr(out)))
}

///|
/// Validates and plans `postgresMessageUpdateWorkActivity` in-place updates.
pub fn plan_work_activity_update_json(
  candidate_message_kind : String,
  candidate_recalled : Bool,
  existing_activity_json : String,
  next_activity_json : String,
  bundle_residual_json : String,
  has_bundle_residual : Bool,
) -> MbtAuthorityDecision {
  if candidate_message_kind != CHANNEL_ACTIVITY_MESSAGE_KIND ||
    candidate_recalled {
    return err_decision(
      "message_not_editable",
      409,
      "Block is not an editable work activity",
    )
  }
  let existing = match parse_json_obj(existing_activity_json) {
    Some(m) => m
    None =>
      return err_decision(
        "message_not_editable",
        409,
        "Block is not a work activity",
      )
  }
  if obj_get_str(existing, "kind") != Some("work") {
    return err_decision(
      "message_not_editable",
      409,
      "Block is not a work activity",
    )
  }
  let next_act = match parse_json_obj(next_activity_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "work activity is invalid")
  }
  let existing_in_progress = obj_get_bool_or(existing, "inProgress", false)
  let next_in_progress = obj_get_bool_or(next_act, "inProgress", false)
  let existing_steps = match obj_get_arr(existing, "steps") {
    Some(a) => a.length()
    None => 0
  }
  let next_steps = match obj_get_arr(next_act, "steps") {
    Some(a) => a.length()
    None => 0
  }
  let out : Map[String, Json] = Map([])
  if !existing_in_progress ||
    (next_in_progress && next_steps < existing_steps) ||
    canonical_json_str(json_obj(existing)) ==
    canonical_json_str(json_obj(next_act)) {
    out.set("unchanged", json_bool(true))
    return ok_decision(stringify_json(json_obj(out)))
  }
  let residual : Map[String, Json] = if has_bundle_residual {
    match parse_json_obj(bundle_residual_json) {
      Some(m) => copy_obj_map(m)
      None => Map([])
    }
  } else {
    Map([])
  }
  let app_meta : Map[String, Json] = Map([])
  app_meta.set("xmatrixProvenance", json_str(CHANNEL_ACTIVITY_PROVENANCE))
  app_meta.set("xmatrixActivity", json_obj(next_act))
  residual.set("appMetadata", json_obj(app_meta))
  out.set("unchanged", json_bool(false))
  out.set("residual", json_obj(residual))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Validates and plans `postgresMessageUpdateSystemNotice` in-place updates.
pub fn plan_system_notice_update_json(
  candidate_message_kind : String,
  candidate_recalled : Bool,
  bundle_body : String,
  bundle_residual_json : String,
  has_bundle_residual : Bool,
  source : String,
  instance_id : String,
  next_body : String,
  incoming_app_metadata_json : String,
) -> MbtAuthorityDecision {
  if candidate_message_kind != "xmatrix.system.runtime-failure" ||
    candidate_recalled {
    return err_decision(
      "message_not_editable",
      409,
      "Block is not an editable system notice",
    )
  }
  let bundle_res = parse_json_obj(bundle_residual_json)
  let existing_meta = match bundle_res {
    Some(r) => obj_get_obj(r, "appMetadata")
    None => None
  }
  let meta_matches = match existing_meta {
    Some(m) =>
      obj_get_str(m, "source") == Some(source) &&
      obj_get_str(m, "instanceId") == Some(instance_id)
    None => false
  }
  if !meta_matches {
    return err_decision(
      "message_not_editable",
      409,
      "System notice does not match target instance",
    )
  }
  let next_meta = match existing_meta {
    Some(m) => copy_obj_map(m)
    None => Map([])
  }
  next_meta.set("xmatrixProvenance", json_str("system_fact"))
  next_meta.set("xmatrixSystemNotice", json_bool(true))
  match parse_json_obj(incoming_app_metadata_json) {
    Some(inc) => inc.each(fn(k, v) { next_meta.set(k, v) })
    None => ()
  }
  let out : Map[String, Json] = Map([])
  let prev_canon = match existing_meta {
    Some(m) => canonical_json_str(json_obj(m))
    None => "{}"
  }
  if bundle_body == next_body &&
    prev_canon == canonical_json_str(json_obj(next_meta)) {
    out.set("unchanged", json_bool(true))
    return ok_decision(stringify_json(json_obj(out)))
  }
  let residual : Map[String, Json] = if has_bundle_residual {
    match bundle_res {
      Some(m) => copy_obj_map(m)
      None => Map([])
    }
  } else {
    Map([])
  }
  residual.set("appMetadata", json_obj(next_meta))
  out.set("unchanged", json_bool(false))
  out.set("body", json_str(next_body))
  out.set("appMetadata", json_obj(next_meta))
  out.set("residual", json_obj(residual))
  ok_decision(stringify_json(json_obj(out)))
}

///|
/// Validates candidate ownership and builds merged metadata/residual for
/// `postgresMessageUpdateAppFact`.
pub fn validate_app_fact_candidate(
  is_xmatrix_author : Bool,
  expected_app_author_id : String,
  candidate_sender_kind : String,
  candidate_sender_id : String,
  candidate_recalled : Bool,
) -> MbtAuthorityDecision {
  if is_xmatrix_author {
    if candidate_sender_kind != "system" ||
      candidate_sender_id != XMATRIX_SYSTEM_AUTHOR_ID ||
      candidate_recalled {
      return err_decision(
        "message_not_editable",
        409,
        "Block is not an editable xMatrix fact block",
      )
    }
    return ok_decision("{\"ok\":true}")
  }
  if candidate_sender_kind != "app" ||
    candidate_sender_id != expected_app_author_id ||
    candidate_recalled {
    return err_decision(
      "message_not_editable",
      409,
      "Block is not an editable " + expected_app_author_id + " fact block",
    )
  }
  ok_decision("{\"ok\":true}")
}

///|
/// Extracts `{ targetInstanceId, requestKey }` for `questionnaireRoute`.
pub fn extract_questionnaire_route_json(
  metadata_json : String,
  sender_snapshot_json : String,
  from_ledger : Bool,
) -> String {
  let meta = match parse_json_obj(metadata_json) {
    Some(m) => m
    None => return "null"
  }
  if obj_get_str(meta, "kind") != Some(HARNESS_QUESTIONNAIRE_KIND) {
    return "null"
  }
  if obj_is_truthy(meta, "nornRequest") && !from_ledger {
    return "null"
  }
  let target_instance_id = match parse_json_obj(sender_snapshot_json) {
    Some(snap) =>
      match obj_get_trimmed_str(snap, "instanceId") {
        Some(s) => s
        None => ""
      }
    None => ""
  }
  let request_key = match obj_get_trimmed_str(meta, "requestKey") {
    Some(s) => s
    None =>
      match obj_get_trimmed_str(meta, "toolUseId") {
        Some(s) => s
        None => ""
      }
  }
  if target_instance_id.length() == 0 || request_key.length() == 0 {
    return "null"
  }
  let out : Map[String, Json] = Map([])
  out.set("targetInstanceId", json_str(target_instance_id))
  out.set("requestKey", json_str(request_key))
  stringify_json(json_obj(out))
}

///|
/// Validates `postgresMessageRepairSenderSnapshots` request shape, identity
/// prefix, repair count (1..64), and unique messageIds.
pub fn plan_sender_repair_request_json(
  actor_kind : String,
  input_json : String,
) -> MbtAuthorityDecision {
  if actor_kind != "user" {
    return err_decision("invalid_command", 400, "Repair principal is invalid")
  }
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "identity is invalid")
  }
  let identity = match obj_get_obj(inp, "identity") {
    Some(m) => m
    None =>
      return err_decision("invalid_command", 400, "identity is invalid")
  }
  let agent_id = match
    validate_bounded_text_opt(identity.get("agentId"), "identity.agentId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let agent_name = match
    validate_bounded_text_opt(
      identity.get("agentName"),
      "identity.agentName",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let instance_id = match
    validate_bounded_text_opt(
      identity.get("instanceId"),
      "identity.instanceId",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let channel_instance_id = match
    validate_bounded_text_opt(
      identity.get("channelInstanceId"),
      "identity.channelInstanceId",
      300,
    ) {
    Ok(v) => v
    Err(e) => return e
  }
  let owner_user_id = match
    validate_bounded_text_opt(identity.get("userId"), "identity.userId", 300) {
    Ok(v) => v
    Err(e) => return e
  }
  let repairs_arr = match obj_get_arr(inp, "repairs") {
    Some(a) => a
    None =>
      return err_decision(
        "invalid_command",
        400,
        "Agent identity repair is invalid",
      )
  }
  if !starts_with_str(agent_id, "agent:" + owner_user_id + ":") ||
    repairs_arr.length() < 1 ||
    repairs_arr.length() > 64 {
    return err_decision(
      "invalid_command",
      400,
      "Agent identity repair is invalid",
    )
  }
  let seen : Map[String, Bool] = Map([])
  let requested : Array[Json] = []
  for i = 0; i < repairs_arr.length(); i = i + 1 {
    let idx_str = i.to_string()
    let repair = match repairs_arr[i] {
      Object(m) => m
      _ =>
        return err_decision(
          "invalid_command",
          400,
          "repairs[" + idx_str + "] is invalid",
        )
    }
    let msg_id = match
      validate_bounded_text_opt(
        repair.get("messageId"),
        "repairs[" + idx_str + "].messageId",
        300,
      ) {
      Ok(v) => v
      Err(e) => return e
    }
    let expected_digest = match
      validate_bounded_text_opt(
        repair.get("expectedRecordDigest"),
        "repairs[" + idx_str + "].expectedRecordDigest",
        300,
      ) {
      Ok(v) => v
      Err(e) => return e
    }
    if seen.contains(msg_id) {
      return err_decision(
        "invalid_command",
        400,
        "Repair block IDs must be unique",
      )
    }
    seen.set(msg_id, true)
    let r_out : Map[String, Json] = Map([])
    r_out.set("messageId", json_str(msg_id))
    r_out.set("expectedRecordDigest", json_str(expected_digest))
    requested.push(json_obj(r_out))
  }
  let id_out : Map[String, Json] = Map([])
  id_out.set("agentId", json_str(agent_id))
  id_out.set("agentName", json_str(agent_name))
  id_out.set("instanceId", json_str(instance_id))
  id_out.set("channelInstanceId", json_str(channel_instance_id))
  id_out.set("userId", json_str(owner_user_id))
  let out : Map[String, Json] = Map([])
  out.set("identity", json_obj(id_out))
  out.set("instanceLabel", json_str(agent_name + ":" + channel_instance_id))
  out.set("requested", json_arr(requested))
  ok_decision(stringify_json(json_obj(out)))
}

///|
fn repair_field_compatible(
  existing : Map[String, Json],
  key : String,
  expected : String,
  unknown_allowed : Bool,
) -> Bool {
  match existing.get(key) {
    None => true
    Some(String(cur)) =>
      cur == expected || (unknown_allowed && cur == "Unknown agent")
    Some(_) => false
  }
}

///|
/// Validates one sender-repair candidate against canonical block authorship
/// and existing snapshot identity facts, returning the repaired `senderSnapshot`.
pub fn validate_sender_repair_candidate_json(
  candidate_sender_kind : String,
  candidate_sender_id : String,
  candidate_record_digest : String,
  has_payload_bundle : Bool,
  existing_snapshot_json : String,
  expected_json : String,
) -> MbtAuthorityDecision {
  let exp = match parse_json_obj(expected_json) {
    Some(m) => m
    None =>
      return err_decision(
        "sender_snapshot_repair_conflict",
        409,
        "Agent sender repair no longer matches canonical block authorship",
      )
  }
  let agent_id = match obj_get_str(exp, "agentId") { Some(s) => s; None => "" }
  let expected_digest = match obj_get_str(exp, "expectedRecordDigest") {
    Some(s) => s
    None => ""
  }
  if candidate_sender_kind != "agent" ||
    candidate_sender_id != agent_id ||
    candidate_record_digest != expected_digest ||
    !has_payload_bundle {
    return err_decision(
      "sender_snapshot_repair_conflict",
      409,
      "Agent sender repair no longer matches canonical block authorship",
    )
  }
  let existing = match parse_json_obj(existing_snapshot_json) {
    Some(m) => m
    None => Map([])
  }
  let agent_name = match obj_get_str(exp, "agentName") { Some(s) => s; None => "" }
  let instance_id = match obj_get_str(exp, "instanceId") { Some(s) => s; None => "" }
  let channel_instance_id = match obj_get_str(exp, "channelInstanceId") {
    Some(s) => s
    None => ""
  }
  let instance_label = match obj_get_str(exp, "instanceLabel") {
    Some(s) => s
    None => ""
  }
  let owner_user_id = match obj_get_str(exp, "userId") { Some(s) => s; None => "" }
  if !repair_field_compatible(existing, "identityId", agent_id, false) ||
    !repair_field_compatible(existing, "agentId", agent_id, false) ||
    !repair_field_compatible(existing, "kind", "agent", false) ||
    !repair_field_compatible(existing, "agentName", agent_name, true) ||
    !repair_field_compatible(existing, "name", agent_name, true) ||
    !repair_field_compatible(existing, "instanceId", instance_id, false) ||
    !repair_field_compatible(existing, "channelInstanceId", channel_instance_id, false) ||
    !repair_field_compatible(existing, "instanceLabel", instance_label, false) ||
    !repair_field_compatible(existing, "label", instance_label, true) ||
    !repair_field_compatible(existing, "userId", owner_user_id, false) {
    return err_decision(
      "sender_snapshot_repair_conflict",
      409,
      "Agent sender snapshot already carries different identity facts",
    )
  }
  let repaired = copy_obj_map(existing)
  repaired.set("identityId", json_str(agent_id))
  repaired.set("kind", json_str("agent"))
  repaired.set("agentId", json_str(agent_id))
  repaired.set("agentName", json_str(agent_name))
  repaired.set("name", json_str(agent_name))
  repaired.set("label", json_str(instance_label))
  repaired.set("userId", json_str(owner_user_id))
  repaired.set("instanceId", json_str(instance_id))
  repaired.set("channelInstanceId", json_str(channel_instance_id))
  repaired.set("instanceLabel", json_str(instance_label))
  ok_decision(stringify_json(json_obj(repaired)))
}

///|
/// Validates `postgresBlockUndo` preflight conditions and returns exact
/// `MessageAuthorityError` codes/messages on conflict or unrestorable targets.
pub fn validate_block_undo_preflight(
  block_id : String,
  revisions_enabled : Bool,
  has_expected_version : Bool,
  expected_version : Int,
  current_version : Int,
  has_requested_target_rev : Bool,
  requested_target_rev : Int,
  has_target : Bool,
  target_rev : Int,
  has_current_rev : Bool,
  current_rev : Int,
  target_has_payload : Bool,
) -> MbtAuthorityDecision {
  if !revisions_enabled {
    return err_decision(
      "block_revisions_disabled",
      403,
      "Block revision history is disabled for this Space",
    )
  }
  if has_expected_version && current_version != expected_version {
    return err_decision(
      "block_undo_conflict",
      409,
      "Block " +
      block_id +
      " was concurrently modified (current v" +
      current_version.to_string() +
      ", expected v" +
      expected_version.to_string() +
      ")",
    )
  }
  if !has_target {
    let msg = if has_requested_target_rev {
      "Revision v" +
      requested_target_rev.to_string() +
      " is not available for block " +
      block_id
    } else {
      "Block " + block_id + " has no earlier revision to undo to"
    }
    return err_decision("block_undo_unavailable", 409, msg)
  }
  if has_current_rev && target_rev == current_rev {
    return err_decision(
      "block_undo_unavailable",
      409,
      "Block " +
      block_id +
      " is already at revision v" +
      target_rev.to_string(),
    )
  }
  if !target_has_payload {
    return err_decision(
      "block_revision_unrestorable",
      409,
      "Revision v" +
      target_rev.to_string() +
      " of block " +
      block_id +
      " is a redacted tombstone and cannot be restored",
    )
  }
  ok_decision("{\"ok\":true}")
}
