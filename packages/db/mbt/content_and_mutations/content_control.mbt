///|
pub(all) struct ContentBasicScope {
  ok : Bool
  kind : String
  target_id : String
}

///|
#export_name("parseContentBasicScope")
pub fn parse_content_basic_scope(scope_id : String) -> ContentBasicScope {
  if str_starts_with(scope_id, "space:") && scope_id.length() > 6 {
    { ok: true, kind: "space", target_id: slice_str(scope_id, 6, scope_id.length()) }
  } else if str_starts_with(scope_id, "channel:") && scope_id.length() > 8 {
    { ok: true, kind: "channel", target_id: slice_str(scope_id, 8, scope_id.length()) }
  } else {
    { ok: false, kind: "", target_id: "" }
  }
}

///|
#export_name("validateCreateContentIntentWindow")
pub fn validate_create_content_intent_window(
  expires_ms : Double,
  now_ms : Double,
  max_ttl_ms : Double,
  purpose : String?,
  has_reader_user : Bool,
) -> GateError {
  if expires_ms <= now_ms || expires_ms > now_ms + max_ttl_ms {
    return gate_err("invalid_blob_intent", 400, "blob expiry is invalid")
  }
  match purpose {
    Some(p) =>
      if (p != "summon_decision" && p != "connector_result") || !has_reader_user {
        return gate_err(
          "invalid_decision_scope",
          400,
          "Private record upload requires a restricted scope",
        )
      }
    None => ()
  }
  gate_ok()
}

///|
#export_name("checkExistingContentIntentMatch")
pub fn check_existing_content_intent_match(
  row_space_id : String,
  expected_space_id : String,
  row_scope_id : String,
  expected_scope_id : String,
  row_content_hash : String,
  expected_content_hash : String,
  row_object_key : String,
  expected_object_key : String,
  row_purpose : String?,
  expected_purpose : String?,
  row_encoded_bytes : Double,
  expected_encoded_bytes : Double,
  row_status : String,
  row_expires_iso : String,
  expected_expires_iso : String,
) -> GateError {
  if row_space_id != expected_space_id ||
    row_scope_id != expected_scope_id ||
    row_content_hash != expected_content_hash ||
    row_object_key != expected_object_key ||
    row_purpose != expected_purpose ||
    row_encoded_bytes != expected_encoded_bytes ||
    row_status != "pending" ||
    row_expires_iso != expected_expires_iso {
    gate_err(
      "blob_intent_conflict",
      409,
      "intentId was reused with another payload",
    )
  } else {
    gate_ok()
  }
}

///|
#export_name("serializeContentIntentJson")
pub fn serialize_content_intent_json(
  row_json : String,
  created_at : String,
  expires_at : String,
  sha256_hex : String?,
) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["intentId"] = row.get("intent_id").unwrap_or(jnull())
  out["scopeId"] = row.get("scope_id").unwrap_or(jnull())
  out["contentHash"] = row.get("content_hash").unwrap_or(jnull())
  out["objectKey"] = row.get("object_key").unwrap_or(jnull())
  out["encodedBytes"] = jnum(json_as_num(row.get("encoded_bytes")).unwrap_or(0.0))
  out["checksum"] = row.get("checksum").unwrap_or(jnull())
  out["state"] = row.get("status").unwrap_or(jnull())
  out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  out["createdAt"] = jstr(created_at)
  out["expiresAt"] = jstr(expires_at)
  match json_is_truthy_str(row.get("multipart_upload_id")) {
    Some(upload_id) => {
      let mp : Map[String, Json] = Map([])
      mp["uploadId"] = jstr(upload_id)
      mp["partBytes"] = jnum(json_as_num(row.get("multipart_part_bytes")).unwrap_or(0.0))
      mp["etags"] = match row.get("multipart_etags") {
        Some(Array(a)) => jarr(a)
        _ => jarr([])
      }
      mp["sha256State"] = match sha256_hex {
        Some(h) => jstr(h)
        None => jnull()
      }
      match json_get_obj(row, "multipart_parts") {
        Some(raw_parts) => {
          let parts : Map[String, Json] = Map([])
          for k, v in raw_parts {
            match v {
              Object(pv) =>
                match (json_get_str(pv, "etag"), json_get_str(pv, "in"), json_get_str(pv, "out")) {
                  (Some(etag), Some(in_s), Some(out_s)) => {
                    let entry : Map[String, Json] = Map([])
                    entry["etag"] = jstr(etag)
                    entry["inState"] = jstr(in_s)
                    entry["outState"] = jstr(out_s)
                    parts[k] = jobj(entry)
                  }
                  _ => ()
                }
              _ => ()
            }
          }
          if !parts.is_empty() {
            mp["parts"] = jobj(parts)
          }
        }
        None => ()
      }
      out["multipart"] = jobj(mp)
    }
    None => ()
  }
  jobj(out).stringify()
}

///|
#export_name("serializeContentRefJson")
pub fn serialize_content_ref_json(row_json : String, created_at : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["refId"] = row.get("ref_id").unwrap_or(jnull())
  out["scopeId"] = row.get("root_set_id").unwrap_or(jnull())
  out["ownerKind"] = row.get("owner_kind").unwrap_or(jnull())
  out["ownerId"] = row.get("owner_id").unwrap_or(jnull())
  out["contentHash"] = row.get("checksum").unwrap_or(jnull())
  out["objectKey"] = row.get("storage_key").unwrap_or(jnull())
  out["encodedBytes"] = jnum(json_as_num(row.get("byte_length")).unwrap_or(0.0))
  out["checksum"] = row.get("checksum").unwrap_or(jnull())
  out["version"] = jnum(1.0)
  out["createdAt"] = jstr(created_at)
  jobj(out).stringify()
}

///|
#export_name("checkHeldOwnerRefJson")
pub fn check_held_owner_ref_json(
  row_count : Int32,
  row_json : String,
  created_at : String,
  expected_scope_id : String,
  expected_object_key : String,
  expected_checksum : String,
  expected_bytes : Double,
) -> JsonGateResult {
  if row_count != 1 {
    let msg = if row_count > 1 {
      "owner already holds this object more than once"
    } else {
      "blob reference changed during commit"
    }
    return jgate_err("blob_ref_conflict", 409, msg)
  }
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  if json_as_str(row.get("root_set_id")) != expected_scope_id ||
    json_as_str(row.get("storage_key")) != expected_object_key ||
    json_as_str(row.get("checksum")) != expected_checksum ||
    json_as_num(row.get("byte_length")).unwrap_or(-1.0) != expected_bytes {
    return jgate_err(
      "blob_ref_conflict",
      409,
      "owner already holds this object differently",
    )
  }
  jgate_ok(serialize_content_ref_json(row_json, created_at))
}

///|
#export_name("checkPrivateRecordAccess")
pub fn check_private_record_access(
  kind : String,
  is_intent : Bool,
) -> GateError {
  if is_intent {
    if kind == "summon_decision" {
      return gate_err(
        "decision_writer_required",
        403,
        "Private records require their internal writer",
      )
    }
    if kind == "connector_result" {
      return gate_err(
        "private_record_writer_required",
        403,
        "Private records require their internal writer",
      )
    }
  } else {
    if kind == "summon_decision" {
      return gate_err(
        "decision_reader_required",
        403,
        "Private records require their dedicated reader",
      )
    }
    if kind == "connector_result" || kind == "document_comment" {
      return gate_err(
        "private_record_reader_required",
        403,
        "Private records require their dedicated reader",
      )
    }
  }
  gate_ok()
}

///|
#export_name("validateMultipartBegin")
pub fn validate_multipart_begin(
  part_bytes : Double,
  min_part_bytes : Double,
  encoded_bytes : Double,
  max_parts : Double,
) -> GateError {
  if part_bytes < min_part_bytes || part_bytes.to_int64() % 64L != 0L {
    return gate_err("invalid_command", 400, "partBytes is invalid")
  }
  let needed = (encoded_bytes / part_bytes).ceil()
  if needed > max_parts {
    return gate_err(
      "invalid_command",
      400,
      "the upload needs more parts than storage takes",
    )
  }
  gate_ok()
}

///|
pub(all) struct MultipartPartDecision {
  ok : Bool
  noop : Bool
  code : String
  status : Int32
  message : String
  retryable : Bool
}

///|
#export_name("decideMultipartPartParallel")
pub fn decide_multipart_part_parallel(
  row_upload_id : String?,
  upload_id : String,
  encoded_bytes : Double,
  part_bytes : Double,
  part_number : Double,
  existing_parts_json : String,
  etag : String,
  in_state : String,
  sha256_state : String,
) -> MultipartPartDecision {
  if row_upload_id != Some(upload_id) {
    return {
      ok: false,
      noop: false,
      code: "multipart_upload_conflict",
      status: 409,
      message: "the intent's multipart upload changed",
      retryable: false,
    }
  }
  let raw_max = (encoded_bytes / part_bytes).ceil()
  let max_parts = if raw_max < 1.0 { 1.0 } else { raw_max }
  if part_number > max_parts {
    return {
      ok: false,
      noop: false,
      code: "invalid_command",
      status: 400,
      message: "partNumber must be from 1 to " + max_parts.to_int64().to_string(),
      retryable: false,
    }
  }
  let key = part_number.to_int64().to_string()
  let is_noop = match parse_json_obj(existing_parts_json) {
    Some(parts) =>
      match json_get_obj(parts, key) {
        Some(ex) =>
          json_get_str(ex, "etag") == Some(etag) &&
          json_get_str(ex, "in") == Some(in_state) &&
          json_get_str(ex, "out") == Some(sha256_state)
        None => false
      }
    None => false
  }
  { ok: true, noop: is_noop, code: "", status: 200, message: "", retryable: false }
}

///|
#export_name("decideMultipartPartSequential")
pub fn decide_multipart_part_sequential(
  row_upload_id : String?,
  upload_id : String,
  etags : FixedArray[String],
  part_number : Double,
  etag : String,
) -> MultipartPartDecision {
  if row_upload_id != Some(upload_id) {
    return {
      ok: false,
      noop: false,
      code: "multipart_upload_conflict",
      status: 409,
      message: "the intent's multipart upload changed",
      retryable: false,
    }
  }
  let pn = part_number.to_int()
  let len = etags.length()
  if len >= pn && etags[pn - 1] == etag {
    return { ok: true, noop: true, code: "", status: 200, message: "", retryable: false }
  }
  if len != pn - 1 {
    return {
      ok: false,
      noop: false,
      code: "multipart_part_conflict",
      status: 409,
      message: "part " + pn.to_string() + " is out of order; " + len.to_string() + " parts are recorded",
      retryable: true,
    }
  }
  { ok: true, noop: false, code: "", status: 200, message: "", retryable: false }
}

///|
#export_name("validateCommitRefPreflight")
pub fn validate_commit_ref_preflight(
  verified_ms : Double,
  now_ms : Double,
  object_key : String,
  canonical_key : String,
) -> GateError {
  if verified_ms > now_ms + 60_000.0 || verified_ms < now_ms - 300_000.0 {
    return gate_err(
      "stale_blob_verification",
      409,
      "gateway verification is stale",
    )
  }
  if object_key != canonical_key {
    return gate_err(
      "blob_object_mismatch",
      409,
      "verified object metadata is not canonical",
    )
  }
  gate_ok()
}

///|
#export_name("validateCommitRefIntentAndObject")
pub fn validate_commit_ref_intent_and_object(
  has_intent : Bool,
  intent_status : String,
  intent_expires_ms : Double,
  now_ms : Double,
  intent_version : Double,
  expected_intent_version : Double,
  scope_covers : Bool,
  intent_object_key : String,
  expected_object_key : String,
  intent_checksum : String,
  expected_checksum : String,
  intent_bytes : Double,
  expected_bytes : Double,
) -> GateError {
  if !has_intent || intent_status != "pending" || intent_expires_ms <= now_ms {
    return gate_err(
      "blob_intent_unavailable",
      409,
      "live pending upload intent is required",
    )
  }
  if intent_version != expected_intent_version {
    return gate_err(
      "blob_intent_version_conflict",
      409,
      "upload intent version changed",
    )
  }
  if !scope_covers ||
    intent_object_key != expected_object_key ||
    intent_checksum != expected_checksum ||
    intent_bytes != expected_bytes {
    return gate_err(
      "blob_object_mismatch",
      409,
      "verified object metadata does not match intent",
    )
  }
  gate_ok()
}

///|
#export_name("validateContentObjectImmutability")
pub fn validate_content_object_immutability(
  has_row : Bool,
  object_kind : String,
  storage_key : String,
  expected_key : String,
  checksum : String,
  expected_checksum : String,
  byte_length : Double,
  expected_bytes : Double,
  direct_child_count : Double,
) -> GateError {
  if !has_row ||
    object_kind != "xmatrix.blob.v1" ||
    storage_key != expected_key ||
    checksum != expected_checksum ||
    byte_length != expected_bytes ||
    direct_child_count != 0.0 {
    gate_err(
      "blob_object_mismatch",
      409,
      "content object identity is immutable",
    )
  } else {
    gate_ok()
  }
}

///|
pub(all) struct ClaimDecisionKeyParts {
  ok : Bool
  encoded_scope : String
  checksum : String
}

///|
#export_name("parseClaimDecisionObjectKey")
pub fn parse_claim_decision_object_key(object_key : String) -> ClaimDecisionKeyParts {
  if !str_starts_with(object_key, "restricted/") {
    return { ok: false, encoded_scope: "", checksum: "" }
  }
  let rest = slice_str(object_key, 11, object_key.length())
  let mut slash = -1
  for i = 0; i < rest.length(); i = i + 1 {
    if rest.code_unit_at(i).to_int() == 0x2F {
      slash = i
      break
    }
  }
  if slash <= 0 {
    return { ok: false, encoded_scope: "", checksum: "" }
  }
  let encoded_scope = slice_str(rest, 0, slash)
  let after = slice_str(rest, slash + 1, rest.length())
  if !str_starts_with(after, "objects/") {
    return { ok: false, encoded_scope: "", checksum: "" }
  }
  let checksum = slice_str(after, 8, after.length())
  if !is_hex_lower_n(checksum, 64) {
    return { ok: false, encoded_scope: "", checksum: "" }
  }
  { ok: true, encoded_scope, checksum }
}

///|
#export_name("computeGcNotBeforeMs")
pub fn compute_gc_not_before_ms(
  requested_ms : Double,
  now_ms : Double,
  gc_safety_ms : Double,
  row_gc_not_before_ms : Double,
) -> Double {
  let safety = now_ms + gc_safety_ms
  let m1 = if requested_ms > safety { requested_ms } else { safety }
  if row_gc_not_before_ms > m1 { row_gc_not_before_ms } else { m1 }
}

///|
#export_name("computeNextAppResultsExpiryMs")
pub fn compute_next_app_results_expiry_ms(
  now_ms : Double,
  cutoff_ms : Double,
  oldest_ms : Double,
) -> Double {
  let due = oldest_ms + (now_ms - cutoff_ms)
  if due > now_ms { due } else { now_ms }
}

///|
#export_name("classifyAttachmentKind")
pub fn classify_attachment_kind(mime_type : String) -> String {
  if str_starts_with(mime_type, "image/") {
    "image"
  } else if str_starts_with(mime_type, "video/") {
    "video"
  } else if str_starts_with(mime_type, "audio/") {
    "audio"
  } else {
    "file"
  }
}

///|
#export_name("validateSealedAttachmentDescriptorJson")
pub fn validate_sealed_attachment_descriptor_json(
  existing_json : String,
  attachment_id : String,
  channel_id : String,
  message_id : String,
  actor_user_id : String,
  name : String,
  mime_type : String,
) -> GateError {
  let existing = match parse_json_obj(existing_json) {
    Some(o) => o
    None =>
      return gate_err(
        "attachment_authority_conflict",
        409,
        "Attachment ownership descriptor is invalid",
      )
  }
  if json_get_str(existing, "attachmentId") != Some(attachment_id) ||
    json_get_str(existing, "channelId") != Some(channel_id) ||
    json_get_str(existing, "messageId") != Some(message_id) ||
    json_get_str(existing, "ownerUserId") != Some(actor_user_id) ||
    json_get_str(existing, "name") != Some(name) ||
    json_get_str(existing, "mimeType") != Some(mime_type) {
    gate_err(
      "attachment_authority_conflict",
      409,
      "Attachment ownership is already bound differently",
    )
  } else {
    gate_ok()
  }
}

///|
#export_name("validateExistingRefForCommit")
pub fn validate_existing_ref_for_commit(
  row_count : Int32,
  row_root_set_id : String,
  expected_scope_id : String,
  row_owner_kind : String,
  expected_owner_kind : String,
  row_owner_id : String,
  expected_owner_id : String,
  row_storage_key : String,
  expected_object_key : String,
  row_checksum : String,
  expected_checksum : String,
  row_bytes : Double,
  expected_bytes : Double,
) -> GateError {
  if row_count > 1 {
    return gate_err("blob_ref_conflict", 409, "refId is ambiguous")
  }
  if row_count == 1 &&
    (row_root_set_id != expected_scope_id ||
      row_owner_kind != expected_owner_kind ||
      row_owner_id != expected_owner_id ||
      row_storage_key != expected_object_key ||
      row_checksum != expected_checksum ||
      row_bytes != expected_bytes) {
    return gate_err(
      "blob_ref_conflict",
      409,
      "refId was reused with another object",
    )
  }
  gate_ok()
}

///|
#export_name("buildExpireRestrictedRefsTargetsJson")
pub fn build_expire_restricted_refs_targets_json(
  rows_json : String,
  now_iso : String,
  now_ms : Double,
  gc_safety_ms : Double,
  is_decision : Bool,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let item : Map[String, Json] = Map([])
    item["root_set_id"] = jstr(json_as_str(row.get("root_set_id")))
    item["ref_id"] = jstr(json_as_str(row.get("ref_id")))
    item["child_object_id"] = jstr(json_as_str(row.get("child_object_id")))
    item["storage_key"] = jstr(json_as_str(row.get("storage_key")))
    item["checksum"] = jstr(json_as_str(row.get("checksum")))
    item["byte_length"] = jnum(json_as_num(row.get("byte_length")).unwrap_or(0.0))
    if is_decision {
      let row_gc_ms = json_as_num(row.get("gc_not_before_ms")).unwrap_or(0.0)
      let safety = now_ms + gc_safety_ms
      item["not_before_ms"] = jnum(if row_gc_ms > safety { row_gc_ms } else { safety })
    } else {
      item["not_before"] = jstr(now_iso)
    }
    out.push(jobj(item))
  }
  jarr(out).stringify()
}
