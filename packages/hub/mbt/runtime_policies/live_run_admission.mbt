///|
pub(all) struct MbtLiveRunFieldEntry {
  field : String
  snapshotPresent : Bool
  proofPresent : Bool
  equal : Bool
  statusValue : String
}

///|
#export_name("isLiveRunStatus")
pub fn is_live_run_status(status : String) -> Bool {
  status == "starting" || status == "running"
}

///|
#export_name("liveRunAdmissionMismatches")
pub fn live_run_admission_mismatches(
  entries : FixedArray[MbtLiveRunFieldEntry],
) -> FixedArray[String] {
  let mismatches : Array[String] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    if e.field == "status" {
      if !is_live_run_status(e.statusValue) {
        let label = if e.statusValue.length() > 0 {
          e.statusValue
        } else {
          "missing"
        }
        mismatches.push("status=" + label)
      }
      continue
    }
    if e.field == "instanceId" && !e.proofPresent {
      continue
    }
    if !e.equal {
      mismatches.push(e.field)
    }
  }
  FixedArray::from_array(mismatches)
}

///|
#export_name("formatLiveRunAdmissionMismatch")
pub fn format_live_run_admission_mismatch(
  prefix : String,
  entries : FixedArray[MbtLiveRunFieldEntry],
) -> String? {
  let mismatches = live_run_admission_mismatches(entries)
  if mismatches.length() == 0 {
    return None
  }
  let arr : Array[String] = []
  for i = 0; i < mismatches.length(); i = i + 1 {
    arr.push(mismatches[i])
  }
  Some(prefix + " (" + join_strs(arr, ", ") + ")")
}

///|
fn is_identity_delim(c : Int) -> Bool {
  is_js_ws(c) || c == 0x2C || c == 0x28 || c == 0x29
}

///|
fn has_delimited_identity_token(text : String, token : String) -> Bool {
  let tlen = token.length()
  let len = text.length()
  let mut pos = 0
  while pos <= len - tlen {
    let idx = str_index_of_from(text, token, pos)
    if idx < 0 {
      return false
    }
    let before_ok = idx == 0 || is_identity_delim(cu_at(text, idx - 1))
    let after_idx = idx + tlen
    let after_ok = after_idx == len ||
      is_js_ws(cu_at(text, after_idx)) ||
      cu_at(text, after_idx) == 0x2C ||
      cu_at(text, after_idx) == 0x29
    if before_ok && after_ok {
      return true
    }
    pos = idx + 1
  }
  false
}

///|
fn has_status_50x(text : String) -> Bool {
  let needle = "status 50"
  let nlen = needle.length()
  let len = text.length()
  let mut pos = 0
  while pos + nlen < len {
    let idx = str_index_of_from(text, needle, pos)
    if idx < 0 || idx + nlen >= len {
      return false
    }
    let digit = cu_at(text, idx + nlen)
    let before_ok = idx == 0 || !is_ascii_word(cu_at(text, idx - 1))
    let after_idx = idx + nlen + 1
    let after_ok = after_idx == len || !is_ascii_word(cu_at(text, after_idx))
    if before_ok && after_ok && (digit == 0x32 || digit == 0x33 || digit == 0x34) {
      return true
    }
    pos = idx + 1
  }
  false
}

///|
#export_name("isRecoverableLaunchFailure")
pub fn is_recoverable_launch_failure(detail : String) -> Bool {
  let text = ascii_to_lower(trim_js(detail))
  if text.length() == 0 {
    return false
  }
  if str_contains(text, "does not match the live authority run") {
    let has_identity = has_delimited_identity_token(text, "agentid") ||
      has_delimited_identity_token(text, "channelid") ||
      has_delimited_identity_token(text, "executionkey")
    return !has_identity
  }
  str_contains(text, "connection epoch") ||
  str_contains(text, "allocation_daemon_reconnected") ||
  has_status_50x(text) ||
  str_contains(text, "authority is unavailable") ||
  str_contains(text, "postgresql is unavailable") ||
  str_contains(text, "error reading a body from connection") ||
  str_contains(text, "lease renewal") ||
  (str_contains(text, "lease") && str_contains(text, "stale")) ||
  str_contains(text, "command lease") ||
  str_contains(text, "control connection is offline") ||
  str_contains(text, "control connection is closed") ||
  str_contains(text, "relaytransient")
}
