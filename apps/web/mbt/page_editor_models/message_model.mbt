///| Pure message provenance, system-notice tone, and identity helpers.

///|
pub fn system_notice_tone(body : String) -> String {
  let text = pem_trim(body)
  if pem_starts_with_ci(text, "xMatrix could not start") ||
    pem_starts_with_ci(text, "Couldn't start @") {
    if pem_contains_ci(text, "queued") ||
      pem_contains_ci(text, "live control session") ||
      pem_contains_ci(text, "no live daemon") {
      return "warning"
    }
    return "error"
  }
  if pem_starts_with_ci(text, "Agent launch failed:") {
    return "error"
  }
  if pem_starts_with_ci(text, "xMatrix could not complete this ") {
    return "fact"
  }
  if pem_contains_ci(text, "management overlay unavailable") ||
    pem_contains_ci(text, "usage limit") {
    return "error"
  }
  "fact"
}

///|
pub fn message_provenance(value : String?) -> String? {
  match value {
    Some("system_fact") => Some("system_fact")
    Some("management_judgment") => Some("management_judgment")
    Some("approved_action_result") => Some("approved_action_result")
    _ => None
  }
}

///|
pub fn timeline_item_id(
  clientMessageId : String?,
  messageId : String?,
) -> String {
  match clientMessageId {
    Some(value) if value.length() > 0 => return "client:" + value
    _ => ()
  }
  match messageId {
    Some(value) if value.length() > 0 => return "message:" + value
    _ => ()
  }
  "message:unknown"
}

///|
pub fn short_id(id : String) -> String {
  if id.length() <= 8 {
    id
  } else {
    id.unsafe_substring(start=0, end=8)
  }
}
