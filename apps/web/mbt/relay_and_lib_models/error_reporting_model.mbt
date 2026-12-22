///| Pure error classification, static asset probing, resource throttling, and
///| diagnostic normalization models for `browser-error-reporting.ts`.

///|
pub fn er_is_versioned_static_asset_path(pathname : String) -> Bool {
  rlm_starts_with(pathname, "/assets/") ||
  rlm_starts_with(pathname, "/_astro/") ||
  rlm_starts_with(pathname, "/static/mermaid/")
}

///|
pub fn er_has_expected_static_asset_mime(pathname : String, content_type : String) -> Bool {
  let semi = rlm_index_of(content_type, ";", 0)
  let base = if semi >= 0 { content_type.unsafe_substring(start=0, end=semi) } else { content_type }
  let mime = rlm_lower(rlm_trim(base))
  if rlm_ends_with(pathname, ".css") {
    mime == "text/css"
  } else if rlm_ends_with(pathname, ".js") || rlm_ends_with(pathname, ".mjs") {
    mime == "text/javascript" || mime == "application/javascript" || mime == "application/x-javascript"
  } else {
    mime != "text/html"
  }
}

///|
pub(all) struct MbtProbeAssetDecision {
  status : String
  http_status : Int
}

///|
pub fn er_classify_asset_probe_response(
  http_status : Int,
  response_ok : Bool,
  current_build_id : String,
  response_build_id : String,
  pathname : String,
  content_type : String,
) -> MbtProbeAssetDecision {
  let clean_resp_build = rlm_trim(response_build_id)
  if http_status == 404 &&
    current_build_id.length() > 0 &&
    clean_resp_build.length() > 0 &&
    clean_resp_build != current_build_id {
    return { status: "stale", http_status: 0 }
  }
  if !response_ok {
    return { status: "http_error", http_status }
  }
  if !er_has_expected_static_asset_mime(pathname, content_type) {
    return { status: "bad_mime", http_status }
  }
  { status: "ok", http_status: 0 }
}

///|
pub fn er_classify_live_build_payload(current_build_id : String, latest_build_id : String) -> String {
  let latest = rlm_trim(latest_build_id)
  if latest.length() > 0 && latest != current_build_id {
    "stale"
  } else {
    "current"
  }
}

///|
pub(all) struct MbtResourceFailureSpec {
  valid : Bool
  tag : String
  code : String
}

///|
pub fn er_classify_resource_tag(raw_tag : String) -> MbtResourceFailureSpec {
  let tag = rlm_upper(raw_tag)
  if tag == "SCRIPT" {
    { valid: true, tag, code: "resource_script_load_failed" }
  } else if tag == "LINK" {
    { valid: true, tag, code: "resource_link_load_failed" }
  } else {
    { valid: false, tag: "", code: "" }
  }
}

///|
pub fn er_is_screen_boundary_event(has_boundary_mechanism : Bool, operation_tag : String) -> Bool {
  has_boundary_mechanism ||
  operation_tag == "screen.route_error" ||
  operation_tag == "screen.global_error"
}

///|
pub fn er_should_drop_resource_by_build(build_status : String, versioned_asset : Bool) -> Bool {
  build_status == "network_error" || (build_status == "stale" && versioned_asset)
}

///|
pub fn er_classify_resource_probe_outcome(probe_status : String) -> String {
  if probe_status == "stale" {
    "drop_and_mark_stale"
  } else if probe_status == "ok" || probe_status == "network_error" {
    "drop"
  } else {
    "report"
  }
}

///|
pub fn er_should_accept_resource_error(
  unloading : Bool,
  is_signed_in : Bool,
  is_online : Bool,
  report_count : Int,
  has_last_sent : Bool,
  last_sent_at : Double,
  now_ms : Double,
) -> Bool {
  if unloading || !is_signed_in || !is_online || report_count >= 5 {
    return false
  }
  if has_last_sent && now_ms - last_sent_at < 60000.0 {
    return false
  }
  true
}

///|
fn is_valid_diagnostic_code(s : String) -> Bool {
  let n = s.length()
  if n < 2 || n > 64 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if c0 < 97 || c0 > 122 {
    return false
  }
  for i = 1; i < n; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !((cu >= 97 && cu <= 122) || (cu >= 48 && cu <= 57) || cu == 95) {
      return false
    }
  }
  true
}

///|
pub(all) struct MbtSwErrorNormalized {
  code : String
  stripped_path : String
}

///|
pub fn er_normalize_service_worker_error(raw_kind : String, raw_path : String) -> MbtSwErrorNormalized {
  let code = if is_valid_diagnostic_code(raw_kind) { raw_kind } else { "sw_fetch_failed" }
  let q_idx = rlm_index_of(raw_path, "?", 0)
  let h_idx = rlm_index_of(raw_path, "#", 0)
  let cut = if q_idx >= 0 && h_idx >= 0 {
    if q_idx < h_idx { q_idx } else { h_idx }
  } else if q_idx >= 0 {
    q_idx
  } else if h_idx >= 0 {
    h_idx
  } else {
    raw_path.length()
  }
  let limit = if cut > 300 { 300 } else { cut }
  { code, stripped_path: raw_path.unsafe_substring(start=0, end=limit) }
}

///|
pub fn er_classify_delivery_status(has_status : Bool, status_code : Int) -> String {
  if has_status && status_code >= 200 && status_code < 300 {
    "sent"
  } else {
    "failed"
  }
}

///|
pub fn er_clamp_stack_frames(count : Int) -> Int {
  if count <= 0 { 0 } else if count > 50 { 50 } else { count }
}

///|
pub fn er_is_recent_window(recorded_at : Double, now_ms : Double, window_ms : Double) -> Bool {
  now_ms - recorded_at < window_ms
}

///|
pub fn er_decide_boundary_delivery(outcome : String) -> String {
  if outcome == "sent" {
    "return_id"
  } else if outcome == "policy-dropped" {
    "drop_null"
  } else {
    "fallback"
  }
}
