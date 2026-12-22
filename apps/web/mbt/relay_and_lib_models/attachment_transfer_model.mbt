///| Pure upload/download planning, range slicing, progress, header parsing, and
///| error classification models for `message-attachment-upload-client.ts` and
///| `product-message-attachment-media.ts`.

///|
pub fn at_web_proxy_path(hub_path : String) -> String {
  if !rlm_starts_with(hub_path, "/api/") {
    return ""
  }
  "/api/xmatrix/" + hub_path.unsafe_substring(start=5, end=hub_path.length())
}

///|
pub(all) struct MbtApiErrorPlan {
  message : String
  status : Int
  has_code : Bool
  code : String
  retryable : Bool
}

///|
pub fn at_classify_error_payload(
  has_error_msg : Bool,
  error_msg : String,
  has_code : Bool,
  code : String,
  has_retryable : Bool,
  retryable_val : Bool,
  fallback : String,
  status : Int,
) -> MbtApiErrorPlan {
  let retryable = if has_retryable {
    retryable_val
  } else {
    status == 502 || status == 503 || status == 504
  }
  {
    message: if has_error_msg { error_msg } else { fallback },
    status,
    has_code,
    code: if has_code { code } else { "" },
    retryable,
  }
}

///|
pub fn at_should_fallback_direct_put(
  is_api_error : Bool,
  status : Int,
  code : String,
  direct_confirmed : Bool,
) -> Bool {
  let is_auth_or_upgrade = is_api_error && (status == 401 || status == 426)
  let is_unconfirmed_cors = !direct_confirmed && is_api_error && code == "network_error"
  is_auth_or_upgrade || is_unconfirmed_cors
}

///|
pub fn at_hash_progress_percent(raw_percent : Double) -> Int {
  let scaled = (raw_percent * 0.08).round().to_int()
  if scaled < 1 { 1 } else if scaled > 8 { 8 } else { scaled }
}

///|
pub fn at_upload_progress_percent(loaded_bytes : Double, total_bytes : Double) -> Int {
  if total_bytes <= 0.0 {
    return 8
  }
  let clamped = if loaded_bytes > total_bytes { total_bytes } else if loaded_bytes < 0.0 { 0.0 } else { loaded_bytes }
  let pct = 8 + ((clamped / total_bytes) * 91.0).round().to_int()
  if pct < 8 { 8 } else if pct > 99 { 99 } else { pct }
}

///|
pub(all) struct MbtMultipartPlan {
  valid : Bool
  can_parallel : Bool
  initial_completed_bytes : Double
  pending_parts : FixedArray[Int]
  worker_count : Int
}

///|
pub fn at_plan_multipart_upload(
  file_size : Double,
  expected_part_bytes : Double,
  expected_part_count : Int,
  status_part_bytes : Double,
  status_part_count : Double,
  status_uploaded_parts : Double,
  has_uploaded_part_numbers : Bool,
  uploaded_part_numbers : FixedArray[Double],
  parallel_parts_flag : Bool,
  hash_part_bytes : Double,
  hash_part_states_len : Int,
  max_concurrency : Int,
) -> MbtMultipartPlan {
  if status_part_bytes != expected_part_bytes ||
    status_part_count != expected_part_count.to_double() ||
    !rlm_is_safe_count(status_uploaded_parts, 0.0) {
    return { valid: false, can_parallel: false, initial_completed_bytes: 0.0, pending_parts: [], worker_count: 0 }
  }
  let uploaded : Map[Int, Bool] = Map([])
  if has_uploaded_part_numbers {
    for i = 0; i < uploaded_part_numbers.length(); i = i + 1 {
      let n = uploaded_part_numbers[i]
      if rlm_is_safe_count(n, 1.0) && n <= expected_part_count.to_double() {
        uploaded[n.to_int()] = true
      }
    }
  } else {
    let upto = status_uploaded_parts.to_int()
    for p = 1; p <= upto; p = p + 1 {
      uploaded[p] = true
    }
  }
  let mut completed_bytes = 0.0
  let pending_all : Array[Int] = []
  for p = 1; p <= expected_part_count; p = p + 1 {
    if uploaded.contains(p) {
      let off = (p - 1).to_double() * expected_part_bytes
      let end = if off + expected_part_bytes < file_size { off + expected_part_bytes } else { file_size }
      completed_bytes += end - off
    } else {
      pending_all.push(p)
    }
  }
  let can_parallel = parallel_parts_flag &&
    hash_part_bytes == expected_part_bytes &&
    hash_part_states_len == expected_part_count - 1
  let pending = if can_parallel {
    pending_all
  } else {
    let seq : Array[Int] = []
    let start_p = status_uploaded_parts.to_int() + 1
    for p = start_p; p <= expected_part_count; p = p + 1 {
      seq.push(p)
    }
    seq
  }
  let workers = if can_parallel {
    if max_concurrency < pending.length() { max_concurrency } else { pending.length() }
  } else {
    1
  }
  {
    valid: true,
    can_parallel,
    initial_completed_bytes: completed_bytes,
    pending_parts: rlm_to_fixed_int(pending),
    worker_count: workers,
  }
}

///|
pub fn at_dedupe_attachment_indices(attachment_ids : FixedArray[String]) -> FixedArray[Int] {
  let kept : Array[Int] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < attachment_ids.length(); i = i + 1 {
    let id = attachment_ids[i]
    if !seen.contains(id) {
      seen[id] = true
      kept.push(i)
    }
  }
  rlm_to_fixed_int(kept)
}

///|
pub fn at_media_cache_key(channel_id : String, message_id : String, attachment_id : String) -> String {
  "/xmatrix-product-media/" +
  rlm_encode_uri_component(channel_id) +
  "/" +
  rlm_encode_uri_component(message_id) +
  "/" +
  rlm_encode_uri_component(attachment_id)
}

///|
pub(all) struct MbtMediaCacheLimits {
  cache_max_bytes : Int
  cache_max_entries : Int
  parallel_max_bytes : Int
}

///|
pub fn at_media_cache_limits(is_coarse_mobile : Bool) -> MbtMediaCacheLimits {
  if is_coarse_mobile {
    {
      cache_max_bytes: 16 * 1024 * 1024,
      cache_max_entries: 60,
      parallel_max_bytes: 48 * 1024 * 1024,
    }
  } else {
    {
      cache_max_bytes: 64 * 1024 * 1024,
      cache_max_entries: 160,
      parallel_max_bytes: 128 * 1024 * 1024,
    }
  }
}

///|
pub fn at_should_use_parallel_download(expected_size : Double, is_coarse_mobile : Bool) -> Bool {
  let limits = at_media_cache_limits(is_coarse_mobile)
  rlm_is_safe_count(expected_size, 1.0) &&
  expected_size > 4194304.0 &&
  expected_size <= limits.parallel_max_bytes.to_double()
}

///|
pub fn at_resolve_stream_url(
  has_direct_origin : Bool,
  direct_origin : String,
  is_ios : Bool,
  hub_stream_path : String,
  web_stream_path : String,
  ticket : String,
) -> String {
  let base = if has_direct_origin && !is_ios {
    direct_origin + hub_stream_path
  } else {
    web_stream_path
  }
  base + "?ticket=" + rlm_encode_uri_component(ticket)
}

///|
pub(all) struct MbtRangeSlice {
  index : Int
  start : Double
  end : Double
  expected : Double
}

///|
pub(all) struct MbtRangeDownloadPlan {
  valid : Bool
  ranges : FixedArray[MbtRangeSlice]
  concurrency : Int
  is_direct : Bool
}

///|
pub fn at_plan_parallel_ranges(
  url : String,
  expected_size : Double,
  chunk_bytes_in : Double,
  concurrency_in : Int,
) -> MbtRangeDownloadPlan {
  if !rlm_is_safe_count(expected_size, 1.0) {
    return { valid: false, ranges: [], concurrency: 0, is_direct: false }
  }
  let chunk = if chunk_bytes_in >= 1.0 { chunk_bytes_in.floor() } else { 1.0 }
  let out : Array[MbtRangeSlice] = []
  let mut start = 0.0
  let mut idx = 0
  while start < expected_size {
    let end_cand = start + chunk - 1.0
    let end = if end_cand < expected_size - 1.0 { end_cand } else { expected_size - 1.0 }
    out.push({ index: idx, start, end, expected: end - start + 1.0 })
    start += chunk
    idx += 1
  }
  let raw_c = if concurrency_in < 1 { 1 } else { concurrency_in }
  let conc = if raw_c < out.length() { raw_c } else { out.length() }
  let lower_url = rlm_lower(url)
  let is_direct = rlm_starts_with(lower_url, "http://") || rlm_starts_with(lower_url, "https://")
  {
    valid: true,
    ranges: FixedArray::makei(out.length(), fn(i) { out[i] }),
    concurrency: conc,
    is_direct,
  }
}

///|
pub fn at_classify_range_status(
  status : Int,
  total_ranges : Int,
  attempt : Int,
  max_attempts : Int,
) -> String {
  if status == 206 || (total_ranges == 1 && status == 200) {
    "ok"
  } else if status >= 500 && attempt < max_attempts {
    "retry"
  } else {
    "fail"
  }
}

///|
pub(all) struct MbtParsedMediaHeaders {
  ok : Bool
  error_message : String
  id : String
  name_encoded : String
  mime_type : String
  version : Int
  size : Double
}

///|
pub fn at_parse_product_media_headers(
  hdr_id : String,
  hdr_name : String,
  hdr_content_type : String,
  hdr_version : Double,
  hdr_attachment_size : Double,
  hdr_content_length : Double,
  request_attachment_id : String,
  body_type : String,
  body_size : Double,
) -> MbtParsedMediaHeaders {
  let trimmed_id = rlm_trim(hdr_id)
  let id = if trimmed_id.length() > 0 { trimmed_id } else { request_attachment_id }
  let semi = rlm_index_of(hdr_content_type, ";", 0)
  let ct_base = rlm_trim(if semi >= 0 { hdr_content_type.unsafe_substring(start=0, end=semi) } else { hdr_content_type })
  let mime_type = if ct_base.length() > 0 {
    ct_base
  } else if body_type.length() > 0 {
    body_type
  } else {
    "application/octet-stream"
  }
  let version = if rlm_is_safe_count(hdr_version, 1.0) { hdr_version.to_int() } else { 1 }
  let declared = if rlm_is_safe_count(hdr_attachment_size, 1.0) {
    hdr_attachment_size
  } else if rlm_is_safe_count(hdr_content_length, 1.0) {
    hdr_content_length
  } else {
    body_size
  }
  if id.length() == 0 || declared < 1.0 {
    return {
      ok: false,
      error_message: "Message attachment product media response is incomplete",
      id: "",
      name_encoded: "",
      mime_type: "",
      version: 1,
      size: 0.0,
    }
  }
  if declared != body_size {
    return {
      ok: false,
      error_message: "Message attachment response length does not match authority",
      id: "",
      name_encoded: "",
      mime_type: "",
      version: 1,
      size: 0.0,
    }
  }
  {
    ok: true,
    error_message: "",
    id,
    name_encoded: rlm_trim(hdr_name),
    mime_type,
    version,
    size: declared,
  }
}

///|
pub fn at_cache_eviction_excess_count(key_count : Int, is_coarse_mobile : Bool) -> Int {
  let max_entries = at_media_cache_limits(is_coarse_mobile).cache_max_entries
  if key_count > max_entries { key_count - max_entries } else { 0 }
}

///|
pub(all) struct MbtStreamTicketValidation {
  valid : Bool
  ticket : String
}

///|
pub fn at_validate_stream_ticket(
  raw_ticket : String,
  expires_at_ms : Double,
  has_att_id : Bool,
  has_att_mime : Bool,
  att_size : Double,
) -> MbtStreamTicketValidation {
  let ticket = rlm_trim(raw_ticket)
  let ok = ticket.length() > 0 &&
    !expires_at_ms.is_nan() &&
    !expires_at_ms.is_inf() &&
    has_att_id &&
    has_att_mime &&
    rlm_is_safe_count(att_size, 1.0)
  { valid: ok, ticket: if ok { ticket } else { "" } }
}

///|
pub fn at_is_client_http_status(has_status : Bool, status : Int) -> Bool {
  has_status && status >= 400 && status < 500
}
