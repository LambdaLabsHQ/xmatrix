///|
pub(all) struct PatchBatchOrderPlan {
  ok : Bool
  lock_order_indices : FixedArray[Int]
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct LockedPatchCandidateCheck {
  ok : Bool
  needs_clear_proof : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ReactionMutationPlan {
  added : Bool
  identity_id : String
  collection_json : String
  result_json : String
}

///|
pub(all) struct AnnotationMutationPlan {
  ok : Bool
  is_remove : Bool
  existing_index : Int
  collection_json : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct AttachmentMutationPlan {
  ok : Bool
  is_remove : Bool
  collection_json : String
  upserts_json : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct QuestionnaireSettleDecision {
  action : String
}

///|
pub(all) struct SenderRepairPlan {
  ok : Bool
  sorted_indices : FixedArray[Int]
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct AcknowledgeSequencePlan {
  ok : Bool
  sequence : Double
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct AttachmentAuthorityValidation {
  ok : Bool
  encoded_bytes : Double
  version : Double
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct MessageHistoryQueryPlan {
  ok : Bool
  order : String
  limit : Int
  forward : Bool
  direction : String
  expand_fold_cap : Int
  use_single_query_fold_expand : Bool
  cursor_kind : String
  query_name : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct SearchCandidatesValidation {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("planDocumentPatchBatchOrder")
pub fn plan_document_patch_batch_order(
  message_ids : FixedArray[String],
) -> PatchBatchOrderPlan {
  if message_ids.length() == 0 {
    return {
      ok: false,
      lock_order_indices: [],
      error_code: Some("invalid_command"),
      error_status: 400,
      error_message: Some("Document patch requires at least one operation"),
    }
  }
  let seen : Map[String, Bool] = Map([])
  let pairs : Array[(String, Int)] = []
  for i = 0; i < message_ids.length(); i = i + 1 {
    let mid = message_ids[i]
    if seen.contains(mid) {
      return {
        ok: false,
        lock_order_indices: [],
        error_code: Some("invalid_command"),
        error_status: 400,
        error_message: Some(
          "Document patch operations must target distinct messages",
        ),
      }
    }
    seen[mid] = true
    pairs.push((mid, i))
  }
  pairs.sort_by(fn(a, b) { a.0.compare(b.0) })
  let indices : Array[Int] = []
  for pair in pairs {
    indices.push(pair.1)
  }
  {
    ok: true,
    lock_order_indices: fixed_int_from_array(indices),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("checkLockedPatchCandidate")
pub fn check_locked_patch_candidate(
  op_kind : String,
  candidate_version : Double,
  expected_version : Double,
  has_recalled_at : Bool,
  has_payload_bundle : Bool,
) -> LockedPatchCandidateCheck {
  if candidate_version != expected_version {
    return {
      ok: false,
      needs_clear_proof: false,
      error_code: Some("message_version_conflict"),
      error_status: 409,
      error_message: Some("Message version changed"),
    }
  }
  if op_kind == "edit" && (has_recalled_at || !has_payload_bundle) {
    return {
      ok: false,
      needs_clear_proof: false,
      error_code: Some("message_not_editable"),
      error_status: 409,
      error_message: Some("Message cannot be edited"),
    }
  }
  if op_kind == "restore" {
    if !has_recalled_at {
      return {
        ok: false,
        needs_clear_proof: false,
        error_code: Some("message_not_editable"),
        error_status: 409,
        error_message: Some("Block is not in a cleared state"),
      }
    }
    return {
      ok: true,
      needs_clear_proof: true,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  {
    ok: true,
    needs_clear_proof: false,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("planReactionMutationJson")
pub fn plan_reaction_mutation_json(
  reactions_json : String,
  emoji : String,
  reactor_label : String,
  principal_kind : String,
  principal_id : String,
  message_id : String,
  channel_id : String,
) -> ReactionMutationPlan {
  let identity_id = if principal_kind == "user" {
    "user:" + principal_id
  } else {
    principal_id
  }
  let groups = parse_json_arr(reactions_json).unwrap_or([])
  let mut found_group_idx = -1
  for i = 0; i < groups.length(); i = i + 1 {
    match groups[i] {
      Object(g) =>
        if j_str_or(g, "emoji", "") == emoji {
          found_group_idx = i
          break
        }
      _ => ()
    }
  }
  let out_groups : Array[Json] = []
  let mut added = true
  if found_group_idx >= 0 {
    for i = 0; i < groups.length(); i = i + 1 {
      if i != found_group_idx {
        out_groups.push(groups[i])
        continue
      }
      match groups[i] {
        Object(g) => {
          let reactors = j_arr(g, "reactors").unwrap_or([])
          let mut found_reactor = -1
          for j = 0; j < reactors.length(); j = j + 1 {
            match reactors[j] {
              Object(r) =>
                if j_str_or(r, "identityId", "") == identity_id {
                  found_reactor = j
                  break
                }
              _ => ()
            }
          }
          let next_reactors : Array[Json] = []
          if found_reactor >= 0 {
            added = false
            for j = 0; j < reactors.length(); j = j + 1 {
              if j != found_reactor {
                next_reactors.push(reactors[j])
              }
            }
          } else {
            for r in reactors {
              next_reactors.push(r)
            }
            let nr : Map[String, Json] = Map([])
            nr["identityId"] = Json::string(identity_id)
            nr["label"] = Json::string(reactor_label)
            next_reactors.push(Json::object(nr))
          }
          if next_reactors.length() > 0 {
            let ng : Map[String, Json] = Map([])
            for k, v in g {
              ng[k] = v
            }
            ng["reactors"] = Json::array(next_reactors)
            out_groups.push(Json::object(ng))
          }
        }
        _ => ()
      }
    }
  } else {
    for g in groups {
      out_groups.push(g)
    }
    let nr : Map[String, Json] = Map([])
    nr["identityId"] = Json::string(identity_id)
    nr["label"] = Json::string(reactor_label)
    let ng : Map[String, Json] = Map([])
    ng["emoji"] = Json::string(emoji)
    ng["reactors"] = Json::array([Json::object(nr)])
    out_groups.push(Json::object(ng))
  }
  let collection_json = json_stringify_arr(out_groups)
  let res : Map[String, Json] = Map([])
  res["messageId"] = Json::string(message_id)
  res["channelId"] = Json::string(channel_id)
  res["reactions"] = Json::array(out_groups)
  {
    added,
    identity_id,
    collection_json,
    result_json: json_stringify_obj(res),
  }
}

///|
#export_name("planAnnotationMutationJson")
pub fn plan_annotation_mutation_json(
  kind : String,
  action : String,
  principal_kind : String,
  annotations_json : String,
  annotation_id : String,
  expected_annotation_version : Double,
  doc_comment_namespace : String,
  existing_ns_reserved : Bool,
  incoming_ns_reserved : Bool,
) -> AnnotationMutationPlan {
  let items = parse_json_arr(annotations_json).unwrap_or([])
  let mut idx = -1
  let mut existing_ns = ""
  let mut existing_ver = 0.0
  for i = 0; i < items.length(); i = i + 1 {
    match items[i] {
      Object(m) =>
        if j_str_or(m, "id", "") == annotation_id {
          idx = i
          existing_ns = j_str_or(m, "namespace", "")
          existing_ver = j_num(m, "version").unwrap_or(0.0)
          break
        }
      _ => ()
    }
  }
  if kind == "document-comment" {
    if idx >= 0 && existing_ns != doc_comment_namespace {
      return {
        ok: false,
        is_remove: false,
        existing_index: idx,
        collection_json: "[]",
        error_code: Some("forbidden"),
        error_status: 403,
        error_message: Some("Annotation belongs to another namespace"),
      }
    }
    let ver = if idx < 0 { 0.0 } else { existing_ver }
    if ver != expected_annotation_version {
      return {
        ok: false,
        is_remove: false,
        existing_index: idx,
        collection_json: "[]",
        error_code: Some("revision_conflict"),
        error_status: 409,
        error_message: Some("Document comment changed. Refresh and retry."),
      }
    }
    if action == "remove" && (principal_kind != "user" || ver < 1.0) {
      return {
        ok: false,
        is_remove: true,
        existing_index: idx,
        collection_json: "[]",
        error_code: Some("forbidden"),
        error_status: 403,
        error_message: Some("Cannot delete this document comment"),
      }
    }
  } else {
    if principal_kind != "user" {
      return {
        ok: false,
        is_remove: false,
        existing_index: idx,
        collection_json: "[]",
        error_code: Some("forbidden"),
        error_status: 403,
        error_message: Some("Annotation actor is invalid"),
      }
    }
    if (idx >= 0 && existing_ns_reserved) ||
      (action != "remove" && incoming_ns_reserved) {
      return {
        ok: false,
        is_remove: false,
        existing_index: idx,
        collection_json: "[]",
        error_code: Some("forbidden"),
        error_status: 403,
        error_message: Some("Annotation namespace is reserved"),
      }
    }
  }
  if action == "remove" {
    if idx < 0 {
      return {
        ok: false,
        is_remove: true,
        existing_index: -1,
        collection_json: "[]",
        error_code: Some("annotation_not_found"),
        error_status: 404,
        error_message: Some("Annotation not found"),
      }
    }
    let out : Array[Json] = []
    for i = 0; i < items.length(); i = i + 1 {
      if i != idx {
        out.push(items[i])
      }
    }
    return {
      ok: true,
      is_remove: true,
      existing_index: idx,
      collection_json: json_stringify_arr(out),
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  {
    ok: true,
    is_remove: false,
    existing_index: idx,
    collection_json: annotations_json,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("planAttachmentMutationJson")
pub fn plan_attachment_mutation_json(
  action : String,
  attachments_json : String,
  remove_attachment_id : String,
  sealed_json : String,
  sealed_is_array : Bool,
) -> AttachmentMutationPlan {
  let items = parse_json_arr(attachments_json).unwrap_or([])
  if action == "remove" {
    let mut idx = -1
    for i = 0; i < items.length(); i = i + 1 {
      match items[i] {
        Object(m) =>
          if j_str_or(m, "id", "") == remove_attachment_id {
            idx = i
            break
          }
        _ => ()
      }
    }
    if idx < 0 {
      return {
        ok: false,
        is_remove: true,
        collection_json: "[]",
        upserts_json: "[]",
        error_code: Some("message_attachment_not_found"),
        error_status: 404,
        error_message: Some("Attachment not found"),
      }
    }
    let out : Array[Json] = []
    for i = 0; i < items.length(); i = i + 1 {
      if i != idx {
        out.push(items[i])
      }
    }
    return {
      ok: true,
      is_remove: true,
      collection_json: json_stringify_arr(out),
      upserts_json: "[]",
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  let sealed_list = match parse_json_arr(sealed_json) {
    Some(a) => a
    None => []
  }
  if !sealed_is_array || sealed_list.length() < 1 || sealed_list.length() > 10 {
    return {
      ok: false,
      is_remove: false,
      collection_json: "[]",
      upserts_json: "[]",
      error_code: Some("attachment_authority_invalid"),
      error_status: 400,
      error_message: Some("Verified attachment receipts are required"),
    }
  }
  let existing : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for item in items {
    match item {
      Object(m) => existing[j_str_or(m, "id", "")] = true
      _ => ()
    }
    out.push(item)
  }
  let upserts : Array[Json] = []
  let residual_keys = ["durationMs", "width", "height", "transcodingStatus"]
  for item in sealed_list {
    match item {
      Object(att) => {
        let aid = j_str_or(att, "id", "")
        if existing.contains(aid) {
          return {
            ok: false,
            is_remove: false,
            collection_json: "[]",
            upserts_json: "[]",
            error_code: Some("message_attachment_conflict"),
            error_status: 409,
            error_message: Some("Attachment is already bound"),
          }
        }
        existing[aid] = true
        let residual : Map[String, Json] = Map([])
        for rk in residual_keys {
          match att.get(rk) {
            Some(v) =>
              match v {
                Null => ()
                _ => residual[rk] = v
              }
            None => ()
          }
        }
        let u : Map[String, Json] = Map([])
        u["id"] = Json::string(aid)
        u["residualJson"] = if residual.length() > 0 {
          Json::string(json_stringify_obj(residual))
        } else {
          Json::null()
        }
        upserts.push(Json::object(u))
        out.push(item)
      }
      _ => ()
    }
  }
  {
    ok: true,
    is_remove: false,
    collection_json: json_stringify_arr(out),
    upserts_json: json_stringify_arr(upserts),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideQuestionnaireSettlement")
pub fn decide_questionnaire_settlement(
  has_candidate : Bool,
  has_asked_by : Bool,
  asked_by_instance_id : String,
  author_kind : String,
  author_id : String,
  already_settled : Bool,
  settlement_state : String,
  has_route : Bool,
) -> QuestionnaireSettleDecision {
  if !has_candidate {
    return { action: "null" }
  }
  if has_asked_by && (author_kind != "agent" || author_id != asked_by_instance_id) {
    return { action: "null" }
  }
  if already_settled {
    return { action: "settled" }
  }
  if settlement_state == "answered" && !has_route {
    return { action: "null" }
  }
  { action: "apply" }
}

///|
#export_name("planSenderSnapshotRepairs")
pub fn plan_sender_snapshot_repairs(
  principal_kind : String,
  message_ids : FixedArray[String],
) -> SenderRepairPlan {
  if principal_kind != "user" ||
    message_ids.length() < 1 ||
    message_ids.length() > 64 {
    return {
      ok: false,
      sorted_indices: [],
      error_code: Some("invalid_command"),
      error_status: 400,
      error_message: Some("Sender repair is invalid"),
    }
  }
  let seen : Map[String, Bool] = Map([])
  let pairs : Array[(String, Int)] = []
  for i = 0; i < message_ids.length(); i = i + 1 {
    let mid = message_ids[i]
    if seen.contains(mid) {
      return {
        ok: false,
        sorted_indices: [],
        error_code: Some("invalid_command"),
        error_status: 400,
        error_message: Some("Repair message ids must be unique"),
      }
    }
    seen[mid] = true
    pairs.push((mid, i))
  }
  pairs.sort_by(fn(a, b) { a.0.compare(b.0) })
  let indices : Array[Int] = []
  for pair in pairs {
    indices.push(pair.1)
  }
  {
    ok: true,
    sorted_indices: fixed_int_from_array(indices),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("verifyLockedSenderRepairCandidatesJson")
pub fn verify_locked_sender_repair_candidates_json(
  repairs_json : String,
  rows_json : String,
  agent_id : String,
) -> Bool {
  let repairs = parse_json_arr(repairs_json).unwrap_or([])
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let by_id : Map[String, Map[String, Json]] = Map([])
  for item in rows {
    match item {
      Object(m) => by_id[j_str_or(m, "message_id", "")] = m
      _ => ()
    }
  }
  for item in repairs {
    match item {
      Object(rep) => {
        let mid = j_str_or(rep, "messageId", "")
        let exp_ver = j_num(rep, "expectedEntityVersion").unwrap_or(-1.0)
        let exp_dig = j_str_or(rep, "expectedRecordDigest", "")
        match by_id.get(mid) {
          None => return false
          Some(row) => {
            if j_str_or(row, "author_kind", "") != "agent" ||
              j_str_or(row, "author_id", "") != agent_id ||
              j_num(row, "entity_version").unwrap_or(-2.0) != exp_ver ||
              j_str_or(row, "record_digest", "") != exp_dig ||
              !j_bool(row, "has_payload_bundle") {
              return false
            }
          }
        }
      }
      _ => return false
    }
  }
  true
}

///|
#export_name("planAcknowledgeSequence")
pub fn plan_acknowledge_sequence(
  has_sequence : Bool,
  requested_sequence : Double,
  has_message_id : Bool,
  message_found : Bool,
  message_sequence : Double,
  has_fresh_ink_update : Bool,
  committed_sequence : Double,
) -> AcknowledgeSequencePlan {
  if has_message_id {
    if !message_found {
      return {
        ok: false,
        sequence: 0.0,
        error_code: Some("message_not_found"),
        error_status: 404,
        error_message: Some("Acknowledged message does not exist in this channel"),
      }
    }
    if has_sequence && requested_sequence != message_sequence {
      return {
        ok: false,
        sequence: 0.0,
        error_code: Some("invalid_command"),
        error_status: 400,
        error_message: Some("sequence does not match messageId"),
      }
    }
  }
  let seq = if has_sequence {
    requested_sequence
  } else if has_message_id {
    message_sequence
  } else if has_fresh_ink_update {
    0.0
  } else {
    committed_sequence
  }
  if seq > committed_sequence {
    return {
      ok: false,
      sequence: 0.0,
      error_code: Some("ack_ahead_of_commit"),
      error_status: 409,
      error_message: Some("Cursor cannot exceed committed sequence"),
    }
  }
  {
    ok: true,
    sequence: seq,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("filterValidSha256Hashes")
pub fn filter_valid_sha256_hashes(
  hashes : FixedArray[String],
  cap : Int,
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < hashes.length() && out.length() < cap; i = i + 1 {
    let h = hashes[i]
    if is_hex_lower_64(h) && !seen.contains(h) {
      seen[h] = true
      out.push(h)
    }
  }
  fixed_from_array(out)
}

///|
#export_name("projectInlineMediaSizesJson")
pub fn project_inline_media_sizes_json(rows_json : String) -> String {
  let out : Array[Json] = []
  for item in parse_json_arr(rows_json).unwrap_or([]) {
    match item {
      Object(row) => {
        let hash = j_str_or(row, "checksum", "")
        let key = j_str_or(row, "storage_key", "")
        let bytes = j_num(row, "byte_length").unwrap_or(-1.0)
        if is_hex_lower_64(hash) &&
          key == "objects/" + hash &&
          is_safe_int(bytes) &&
          bytes >= 1.0 {
          let pair : Map[String, Json] = Map([])
          pair["hash"] = Json::string(hash)
          pair["bytes"] = Json::number(bytes)
          out.push(Json::object(pair))
        }
      }
      _ => ()
    }
  }
  json_stringify_arr(out)
}

///|
#export_name("validateAttachmentAuthorityRow")
pub fn validate_attachment_authority_row(
  source_channel_id : String?,
  source_mode : String?,
  object_key : String?,
  content_hash : String?,
  has_encoded_bytes : Bool,
  encoded_bytes : Double,
  is_inline_media : Bool,
  expected_inline_hash : String,
  has_mime_and_name : Bool,
  has_version : Bool,
  version : Double,
  channel_id : String,
  message_id : String,
  channel_metadata_json : String,
) -> AttachmentAuthorityValidation {
  let src_ch = match source_channel_id {
    Some(s) => if s.length() > 0 { s } else { "" }
    None => ""
  }
  let src_mode = match source_mode {
    Some(s) => if s.length() > 0 { s } else { "" }
    None => ""
  }
  let obj_key = match object_key {
    Some(s) => if s.length() > 0 { s } else { "" }
    None => ""
  }
  let c_hash = match content_hash {
    Some(s) => if s.length() > 0 { s } else { "" }
    None => ""
  }
  if src_ch.length() == 0 ||
    src_mode.length() == 0 ||
    obj_key.length() == 0 ||
    c_hash.length() == 0 ||
    !has_encoded_bytes ||
    (!is_inline_media && (!has_mime_and_name || !has_version)) {
    return {
      ok: false,
      encoded_bytes: 0.0,
      version: 0.0,
      error_code: Some("message_attachment_not_found"),
      error_status: 404,
      error_message: Some("Message attachment is not available"),
    }
  }
  if src_ch != channel_id {
    let meta = parse_json_obj(channel_metadata_json).unwrap_or(Map([]))
    if j_str_or(meta, "kind", "") != "thread" ||
      j_str_or(meta, "threadRootMessageId", "") != message_id ||
      j_str_or(meta, "threadRootChannelId", "") != src_ch {
      return {
        ok: false,
        encoded_bytes: 0.0,
        version: 0.0,
        error_code: Some("message_attachment_not_found"),
        error_status: 404,
        error_message: Some("Message attachment is not available"),
      }
    }
  }
  let hash_ok = if is_inline_media {
    obj_key == "objects/" + expected_inline_hash &&
    c_hash == expected_inline_hash
  } else {
    obj_key == "objects/" + c_hash && is_hex_lower_64(c_hash)
  }
  let ver_ok = is_inline_media || (is_safe_int(version) && version >= 1.0)
  if !hash_ok || !is_safe_int(encoded_bytes) || encoded_bytes < 1.0 || !ver_ok {
    return {
      ok: false,
      encoded_bytes: 0.0,
      version: 0.0,
      error_code: Some("postgres_fact_invalid"),
      error_status: 500,
      error_message: Some("Message attachment authority is corrupt"),
    }
  }
  {
    ok: true,
    encoded_bytes,
    version: if is_inline_media { 1.0 } else { version },
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("validateSearchCandidatesInput")
pub fn validate_search_candidates_input(
  principal_kind : String,
  limit : Double,
  max_limit : Int,
  has_author_kind : Bool,
  author_kind : String,
) -> SearchCandidatesValidation {
  if principal_kind != "user" && principal_kind != "agent" {
    return {
      ok: false,
      error_code: Some("invalid_principal"),
      error_status: 400,
      error_message: Some("principal is invalid"),
    }
  }
  if !is_safe_int(limit) || limit < 1.0 || limit > max_limit.to_double() {
    return {
      ok: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("Search candidate limit is invalid"),
    }
  }
  if has_author_kind && author_kind != "user" && author_kind != "agent" {
    return {
      ok: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("Search author is invalid"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("planMessageHistoryQuery")
pub fn plan_message_history_query(
  order : String,
  raw_limit : Double,
  max_history_page : Int,
  has_before : Bool,
  before_time_valid : Bool,
  has_before_seq : Bool,
  has_after_seq : Bool,
  has_before_pos : Bool,
  has_after_pos : Bool,
  has_before_msg_id : Bool,
  has_after_msg_id : Bool,
  has_message_id : Bool,
  has_doc_endpoints : Bool,
  has_author_kind : Bool,
  author_kind : String,
  has_expand_folded_to : Bool,
  expand_folded_to : Double,
  positions_valid : Bool,
) -> MessageHistoryQueryPlan {
  fn err(msg : String) -> MessageHistoryQueryPlan {
    {
      ok: false,
      order: "",
      limit: 0,
      forward: false,
      direction: "",
      expand_fold_cap: 0,
      use_single_query_fold_expand: false,
      cursor_kind: "",
      query_name: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some(msg),
    }
  }

  if order != "sequence" && order != "position" {
    return err("History order is invalid")
  }
  let capped_limit = if raw_limit > max_history_page.to_double() {
    max_history_page.to_double()
  } else {
    raw_limit
  }
  let mut selected_bounds = 0
  if has_before {
    selected_bounds = selected_bounds + 1
  }
  if has_before_seq {
    selected_bounds = selected_bounds + 1
  }
  if has_after_seq {
    selected_bounds = selected_bounds + 1
  }
  if has_before_pos {
    selected_bounds = selected_bounds + 1
  }
  if has_after_pos {
    selected_bounds = selected_bounds + 1
  }
  if has_message_id {
    selected_bounds = selected_bounds + 1
  }
  if has_doc_endpoints {
    selected_bounds = selected_bounds + 1
  }
  if !is_safe_int(capped_limit) || capped_limit < 1.0 || selected_bounds > 1 {
    return err("History bounds are invalid")
  }
  if order == "position" && (has_before || has_before_seq || has_after_seq) {
    return err("Position order requires position cursors")
  }
  if order == "sequence" &&
    (has_doc_endpoints ||
    has_before_pos ||
    has_after_pos ||
    has_before_msg_id ||
    has_after_msg_id) {
    return err("Position cursors require order=position")
  }
  if (has_before_msg_id && !has_before_pos) ||
    (has_after_msg_id && !has_after_pos) {
    return err("Position tie-breaker requires matching position cursor")
  }
  if has_author_kind &&
    author_kind != "user" &&
    author_kind != "agent" &&
    author_kind != "app" {
    return err("History author is invalid")
  }
  if has_before && !before_time_valid {
    return err("History before timestamp is invalid")
  }
  if !positions_valid {
    return err("History position cursor is invalid")
  }
  let limit = capped_limit.to_int()
  let forward = if order == "position" { has_after_pos } else { has_after_seq }
  let direction = if forward { "ASC" } else { "DESC" }
  let expand_fold_cap_f = if !forward &&
    order == "position" &&
    has_expand_folded_to {
    let lo = if expand_folded_to > capped_limit {
      expand_folded_to
    } else {
      capped_limit
    }
    if lo < max_history_page.to_double() {
      lo
    } else {
      max_history_page.to_double()
    }
  } else {
    capped_limit
  }
  if !is_safe_int(expand_fold_cap_f) ||
    expand_fold_cap_f < capped_limit ||
    expand_fold_cap_f > max_history_page.to_double() {
    return err("History fold scan limit is invalid")
  }
  let expand_fold_cap = expand_fold_cap_f.to_int()
  let use_fold = expand_fold_cap > limit
  let author_suffix = if has_author_kind { "_author" } else { "" }
  let (cursor_kind, base_name) = if order == "position" {
    if has_doc_endpoints {
      ("doc_endpoints", "message_history_document_ends" + author_suffix + "_v1")
    } else if has_before_pos && has_before_msg_id {
      (
        "pos_before_pair",
        "message_history_position_before_pair" + author_suffix + "_v3",
      )
    } else if has_before_pos {
      (
        "pos_before_pos",
        "message_history_position_before_pos" + author_suffix + "_v3",
      )
    } else if has_after_pos && has_after_msg_id {
      (
        "pos_after_pair",
        "message_history_position_after_pair" + author_suffix + "_v3",
      )
    } else if has_after_pos {
      (
        "pos_after_pos",
        "message_history_position_after_pos" + author_suffix + "_v3",
      )
    } else {
      ("pos_tail", "message_history_position_tail" + author_suffix + "_v3")
    }
  } else if has_before_seq {
    ("seq_before", "message_history_sequence_before" + author_suffix + "_v7")
  } else if has_after_seq {
    ("seq_after", "message_history_sequence_after" + author_suffix + "_v7")
  } else if has_before {
    (
      "seq_before_time",
      "message_history_sequence_before_time" + author_suffix + "_v7",
    )
  } else {
    ("seq_tail", "message_history_sequence_tail" + author_suffix + "_v7")
  }
  let mut query_name = base_name
  if has_message_id {
    query_name = query_name + "_by_id"
  }
  if use_fold {
    query_name = query_name + "_fold_v4"
  }
  {
    ok: true,
    order,
    limit,
    forward,
    direction,
    expand_fold_cap,
    use_single_query_fold_expand: use_fold,
    cursor_kind,
    query_name,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}
