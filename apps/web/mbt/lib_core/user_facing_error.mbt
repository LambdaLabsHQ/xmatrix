///| Pure user-facing error classification, sentence formatting, and IPC unwrapping.

///|
let session_ended_reason : String = "Your session has ended. Sign in again."

///|
let offline_reason : String = "Check your connection and try again."

///|
let busy_reason : String = "xMatrix is busy right now. Try again in a moment."

///|
let still_offline_reason : String = "xMatrix still can't be reached after several tries. Check your connection."

///|
let still_unavailable_reason : String = "xMatrix is still unavailable after several tries. Try again later, and report it if it keeps happening."

///|
let defect_reason : String = "Something went wrong on our side. Try again, and report it if it keeps happening."

///|
let client_defect_reason : String = "Something went wrong. Try again, and report it if it keeps happening."

///|
let timeout_reason : String = "xMatrix took too long to answer. Try again."

///|
pub(all) struct MbtUserFacingError {
  message : String
  retryable : Bool
  requiresSignIn : Bool
  reference : String?
  report : String?
}

///|
pub(all) struct MbtNonApiErrorDecision {
  isDefect : Bool
  error : MbtUserFacingError
}

///|
#export_name("isAbortErrorName")
pub fn is_abort_error_name(name : String) -> Bool {
  name == "AbortError" || name == "CancelledError"
}

///|
#export_name("isSessionEndedMessage")
pub fn is_session_ended_message(message : String) -> Bool {
  index_of_str_from(message, session_ended_reason, 0) >= 0
}

///|
fn is_sentence_terminator(c : UInt16) -> Bool {
  c == 46 || // .
  c == 33 || // !
  c == 63 || // ?
  c == 0x3002 || // 。
  c == 0xFF01 || // ！
  c == 0xFF1F // ？
}

///|
fn format_sentence(text : String) -> String {
  let trimmed = trim_str(text)
  let len = trimmed.length()
  if len == 0 {
    return ""
  }
  let first = trimmed.code_unit_at(0)
  let capital = if first >= 97 && first <= 122 {
    Int::unsafe_to_char(first.to_int() - 32).to_string() +
    trimmed.unsafe_substring(start=1, end=len)
  } else {
    trimmed
  }
  let last = capital.code_unit_at(capital.length() - 1)
  if is_sentence_terminator(last) {
    capital
  } else {
    capital + "."
  }
}

///|
fn is_generic_api_code(code : String) -> Bool {
  match code {
    "forbidden"
    | "not_authenticated"
    | "conflict"
    | "version_conflict"
    | "idempotency_conflict"
    | "idempotency_mismatch"
    | "not_found"
    | "internal_error" => true
    _ => false
  }
}

///|
fn is_bare_code_token(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i in 0..<len {
    let c = s.code_unit_at(i)
    let ok = (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c == 95 ||
      c == 46 ||
      c == 45
    if !ok {
      return false
    }
  }
  true
}

///|
fn is_request_failed_placeholder(s : String) -> Bool {
  let prefix = "Request failed ("
  if !starts_with_str(s, prefix) || !ends_with_str(s, ")") {
    return false
  }
  let start = prefix.length()
  let end = s.length() - 1
  if end <= start {
    return false
  }
  for i in start..<end {
    if !is_ascii_digit(s.code_unit_at(i)) {
      return false
    }
  }
  true
}

///|
fn is_readable_api_message(message : String, code : String) -> Bool {
  let trimmed = trim_str(message)
  trimmed.length() > 0 &&
  trimmed != code &&
  !is_bare_code_token(trimmed) &&
  !is_request_failed_placeholder(trimmed)
}

///|
#export_name("classifyApiError")
pub fn classify_api_error(
  status : Int,
  code : String,
  message : String,
  persistent : Bool,
  transient : Bool,
  hub_reference : String,
  specific : String,
) -> MbtUserFacingError {
  let headline = format_sentence(specific)
  let (reason, retryable, requires_sign_in) = if persistent && transient {
    (
      if status == 0 { still_offline_reason } else { still_unavailable_reason },
      true,
      false,
    )
  } else if status == 0 {
    (offline_reason, true, false)
  } else if status == 504 {
    (timeout_reason, true, false)
  } else if transient {
    (busy_reason, true, false)
  } else if status >= 500 {
    (defect_reason, true, false)
  } else if status == 401 {
    (session_ended_reason, false, true)
  } else if !is_generic_api_code(code) && is_readable_api_message(message, code) {
    (format_sentence(message), status == 409, false)
  } else if status == 403 {
    ("You don't have permission to do this.", false, false)
  } else if status == 404 {
    ("It may have been deleted, or you no longer have access.", false, false)
  } else if status == 409 {
    ("It changed in the meantime. Refresh and try again.", true, false)
  } else if status == 413 {
    ("It is too large.", false, false)
  } else if is_readable_api_message(message, code) {
    (format_sentence(message), false, false)
  } else {
    (defect_reason, false, false)
  }
  let reference : String? = if code != "request_failed" && code.length() > 0 {
    Some(code)
  } else if status != 0 {
    Some("HTTP " + status.to_string())
  } else {
    None
  }
  let report : String? = if hub_reference.length() > 0 {
    Some(hub_reference)
  } else {
    None
  }
  {
    message: headline + " " + reason,
    retryable,
    requiresSignIn: requires_sign_in,
    reference,
    report,
  }
}

///|
#export_name("formatUserFacingProblem")
pub fn format_user_facing_problem(
  problem_message : String,
  specific : String,
  retryable : Bool,
  requires_sign_in : Bool,
) -> MbtUserFacingError {
  let headline = format_sentence(specific)
  let body = format_sentence(problem_message)
  let message = if starts_with_str(body, headline) {
    body
  } else {
    headline + " " + body
  }
  {
    message,
    retryable,
    requiresSignIn: requires_sign_in,
    reference: None,
    report: None,
  }
}

///|
fn extract_desktop_ipc_error(message : String) -> String? {
  let prefix = "Error invoking remote method '"
  if !starts_with_str(message, prefix) {
    return None
  }
  let quote_idx = index_of_char_from(message, 39, prefix.length())
  if quote_idx <= prefix.length() {
    return None
  }
  let sep = "': "
  if quote_idx + sep.length() > message.length() {
    return None
  }
  for i in 0..<sep.length() {
    if message.code_unit_at(quote_idx + i) != sep.code_unit_at(i) {
      return None
    }
  }
  let mut rest_start = quote_idx + sep.length()
  // Optional `[A-Za-z]*Error: ` prefix
  let mut scan = rest_start
  let len = message.length()
  while scan < len && is_ascii_alpha(message.code_unit_at(scan)) {
    scan += 1
  }
  let err_suffix = "Error: "
  if scan >= rest_start + 5 &&
    scan + 2 <= len &&
    message.code_unit_at(scan) == 58 &&
    message.code_unit_at(scan + 1) == 32 {
    let before_colon = message.unsafe_substring(start=rest_start, end=scan + 2)
    if ends_with_str(before_colon, err_suffix) {
      rest_start = scan + 2
    }
  }
  if rest_start >= len {
    return None
  }
  Some(message.unsafe_substring(start=rest_start, end=len))
}

///|
fn is_ios_purchase_binding_refusal(message : String) -> Bool {
  message ==
  "Your App Store subscription is bound to another Space. Rebinding is not supported." ||
  message ==
  "This App Store purchase history belongs to another Space. Restore it there; rebinding is not supported."
}

///|
#export_name("classifyNonApiError")
pub fn classify_non_api_error(
  action : String,
  specific : String,
  is_ios_client : Bool,
  is_error_instance : Bool,
  error_name : String,
  error_message : String,
  is_send_deadline : Bool,
) -> MbtNonApiErrorDecision {
  let headline = format_sentence(specific)
  if action == "Couldn't complete the purchase" &&
    is_ios_client &&
    is_error_instance &&
    is_ios_purchase_binding_refusal(error_message) {
    return {
      isDefect: false,
      error: {
        message: headline +
        " Your App Store subscription belongs to another Space. Open the original Space to manage or restore it. Purchases cannot be moved between Spaces.",
        retryable: false,
        requiresSignIn: false,
        reference: None,
        report: None,
      },
    }
  }
  if is_error_instance && error_name == "TimeoutError" {
    return {
      isDefect: false,
      error: {
        message: headline + " " + timeout_reason,
        retryable: true,
        requiresSignIn: false,
        reference: None,
        report: None,
      },
    }
  }
  if is_error_instance {
    match extract_desktop_ipc_error(error_message) {
      Some(desktop_msg) =>
        return {
          isDefect: false,
          error: {
            message: headline + " " + format_sentence(desktop_msg),
            retryable: true,
            requiresSignIn: false,
            reference: None,
            report: None,
          },
        }
      None => ()
    }
  }
  if is_send_deadline {
    return {
      isDefect: false,
      error: {
        message: "Couldn't confirm the message was sent. It may or may not have been written; sending it again is safe.",
        retryable: true,
        requiresSignIn: false,
        reference: None,
        report: None,
      },
    }
  }
  {
    isDefect: true,
    error: {
      message: headline + " " + client_defect_reason,
      retryable: true,
      requiresSignIn: false,
      reference: None,
      report: None,
    },
  }
}
