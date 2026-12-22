///|
pub(all) struct BlockRevisionRetentionPolicyData {
  skip_work_activity_updates : Bool
  copy_on_first_edit : Bool
  coalesce_same_execution : Bool
  coalesce_window_seconds : Int
  max_fact_block_revisions : Int
}

///|
#export_name("defaultBlockRevisionRetentionPolicy")
pub fn default_block_revision_retention_policy() -> BlockRevisionRetentionPolicyData {
  {
    skip_work_activity_updates: true,
    copy_on_first_edit: true,
    coalesce_same_execution: true,
    coalesce_window_seconds: 60,
    max_fact_block_revisions: 50,
  }
}

///|
let max_body_preview_characters : Int = 1000

///|
let max_stored_preview_bytes : Int = 40960

///|
pub(all) struct StoredMessagePreviewResult {
  ok : Bool
  error_kind : String
  stored_json : String
}

///|
fn sanitize_preview_json(j : Json, replace_pua_surrogates : Bool) -> Json {
  match j {
    String(s) => Json::string(postgres_json_text(s, replace_pua_surrogates))
    Array(arr) => {
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        let elem = arr[i]
        if json_is_sentinel_undefined(elem) {
          out.push(Json::null())
        } else {
          out.push(sanitize_preview_json(elem, replace_pua_surrogates))
        }
      }
      Json::array(out)
    }
    Object(m) => {
      let out : Map[String, Json] = Map([])
      m.each(fn(k, v) {
        if !json_is_sentinel_undefined(v) {
          let clean_k = postgres_json_text(k, replace_pua_surrogates)
          out[clean_k] = sanitize_preview_json(v, replace_pua_surrogates)
        }
      })
      Json::object(out)
    }
    _ => j
  }
}

///|
#export_name("encodeStoredMessagePreview")
pub fn encode_stored_message_preview(
  body_preview : String,
  snapshot_sentinel_json : String,
  has_shielded_surrogates : Bool,
) -> StoredMessagePreviewResult {
  if body_preview.length() > max_body_preview_characters {
    return { ok: false, error_kind: "invalid", stored_json: "" }
  }
  let root = match json_unwrap_envelope(snapshot_sentinel_json) {
    Some(v) => v
    None => return { ok: false, error_kind: "invalid", stored_json: "" }
  }
  match json_as_plain_object(root) {
    Some(_) => ()
    None => return { ok: false, error_kind: "invalid", stored_json: "" }
  }
  let clean_body = postgres_json_text(body_preview, false)
  let clean_snapshot = sanitize_preview_json(root, has_shielded_surrogates)
  let wrapper : Map[String, Json] = Map([])
  wrapper["bodyPreview"] = Json::string(clean_body)
  wrapper["senderSnapshot"] = clean_snapshot
  let stored = Json::object(wrapper).stringify()
  if utf8_byte_length(stored) > max_stored_preview_bytes {
    return { ok: false, error_kind: "too_large", stored_json: "" }
  }
  { ok: true, error_kind: "", stored_json: stored }
}

///|
#export_name("classifyReadMessagePreview")
pub fn classify_read_message_preview(
  is_nullish : Bool,
  is_plain_obj : Bool,
  has_string_body : Bool,
  has_plain_snapshot : Bool,
) -> Int {
  if is_nullish {
    return 0
  }
  if is_plain_obj && has_string_body && has_plain_snapshot {
    return 1
  }
  2
}

///|
pub(all) struct MessageRowScalars {
  sequence : Double
  position : String?
  parent_message_id : String?
  entity_version : Double
  has_record_encoded_bytes : Bool
  record_encoded_bytes : Double
}

///|
#export_name("resolveMessageRowScalars")
pub fn resolve_message_row_scalars(
  timeline_seq_num : Double,
  position : String?,
  parent_message_id : String?,
  entity_version_num : Double,
  has_record_encoded_bytes : Bool,
  record_encoded_bytes_num : Double,
) -> MessageRowScalars {
  let resolved_position : String? = match position {
    Some(p) if p.length() > 0 => Some(p)
    _ =>
      if is_safe_int_double(timeline_seq_num) && timeline_seq_num >= 1.0 {
        Some(pad_left_zeros(timeline_seq_num.to_int64().to_string(), 19))
      } else {
        None
      }
  }
  let resolved_parent : String? = match parent_message_id {
    Some(p) if p.length() > 0 => Some(p)
    _ => None
  }
  {
    sequence: timeline_seq_num,
    position: resolved_position,
    parent_message_id: resolved_parent,
    entity_version: entity_version_num,
    has_record_encoded_bytes,
    record_encoded_bytes: if has_record_encoded_bytes {
      record_encoded_bytes_num
    } else {
      0.0
    },
  }
}

///|
#export_name("resolveChannelCreator")
pub fn resolve_channel_creator(
  xmatrix_created_by : String?,
  created_by : String?,
  fallback : String?,
) -> String? {
  match xmatrix_created_by {
    Some(v) => Some(v)
    None =>
      match created_by {
        Some(v) => Some(v)
        None => fallback
      }
  }
}

///|
#export_name("resolveChannelPublished")
pub fn resolve_channel_published(mode : String, has_published_at : Bool) -> Bool {
  mode == "open" && has_published_at
}

///|
let default_page_recent_changes_limit : Int = 12

///|
let max_page_recent_changes_limit : Int = 25

///|
#export_name("clampRecentChangesLimit")
pub fn clamp_recent_changes_limit(has_raw : Bool, raw : Double) -> Int {
  if !has_raw || !is_finite_double(raw) {
    return default_page_recent_changes_limit
  }
  let truncated = raw.trunc()
  if truncated < 1.0 {
    1
  } else if truncated > max_page_recent_changes_limit.to_double() {
    max_page_recent_changes_limit
  } else {
    truncated.to_int()
  }
}

///|
pub(all) struct BaseRevisionResult {
  has_base : Bool
  base_revision : Int
}

///|
#export_name("baseRevisionForChange")
pub fn base_revision_for_change(
  revision : Int,
  has_based_on : Bool,
  based_on : Int,
) -> BaseRevisionResult {
  if has_based_on && based_on > 0 {
    return { has_base: true, base_revision: based_on }
  }
  if revision > 1 {
    return { has_base: true, base_revision: revision - 1 }
  }
  { has_base: false, base_revision: 0 }
}

///|
pub(all) struct PageChangeGlimpseSummary {
  added_lines : Int
  removed_lines : Int
  keep_count : Int
  truncated_glimpses : Int
}

///|
#export_name("summarizePageChangeGlimpses")
pub fn summarize_page_change_glimpses(
  kinds : FixedArray[String],
  max_glimpses : Int,
) -> PageChangeGlimpseSummary {
  let total = kinds.length()
  let mut added = 0
  let mut removed = 0
  for i = 0; i < total; i = i + 1 {
    let k = kinds[i]
    if k != "removed" {
      added = added + 1
    }
    if k != "added" {
      removed = removed + 1
    }
  }
  let capped_max = if max_glimpses < 0 { 0 } else { max_glimpses }
  if total > capped_max {
    {
      added_lines: added,
      removed_lines: removed,
      keep_count: capped_max,
      truncated_glimpses: total - capped_max,
    }
  } else {
    {
      added_lines: added,
      removed_lines: removed,
      keep_count: total,
      truncated_glimpses: 0,
    }
  }
}
