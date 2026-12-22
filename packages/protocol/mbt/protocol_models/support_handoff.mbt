///| Support handoff request and log excerpt validation.

///|
fn sh_is_control(cu : Int) -> Bool {
  (cu >= 0 && cu < 0x20) || cu == 0x7f
}

///|
fn sh_clean_log_text(value : String, max_len : Int) -> Bool {
  if pm_trim(value).length() == 0 || value.length() > max_len {
    return false
  }
  for i = 0; i < value.length(); i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    if cu != 10 && cu != 9 && sh_is_control(cu) {
      return false
    }
  }
  true
}

///|
pub fn support_handoff_request_problem_json(raw : String) -> String? {
  let parsed : Json = @json.parse(raw) catch {
    _ => return Some("The request must be an object")
  }
  match parsed {
    Object(input) => {
      for key, _ in input {
        if !(key == "line" ||
          key == "parts" ||
          key == "logExcerpt" ||
          key == "consent") {
          return Some("Unknown field " + key)
        }
      }
      match input.get("consent") {
        Some(True) => ()
        _ => return Some("Tick the agreement before anything is sent")
      }
      match input.get("line") {
        Some(String(line)) => {
          if pm_trim(line).length() == 0 || line.length() > 500 {
            return Some("Say what went wrong in at most 500 characters")
          }
        }
        _ => return Some("Say what went wrong in at most 500 characters")
      }
      let mut has_logs = false
      match input.get("parts") {
        Some(Array(parts)) => {
          if parts.length() > 3 {
            return Some("parts must name messages, diagnostics or logs at most once each")
          }
          let mut seen_messages = false
          let mut seen_diagnostics = false
          let mut seen_logs = false
          for part in parts {
            match part {
              String(name) => {
                if name == "messages" && !seen_messages {
                  seen_messages = true
                } else if name == "diagnostics" && !seen_diagnostics {
                  seen_diagnostics = true
                } else if name == "logs" && !seen_logs {
                  seen_logs = true
                  has_logs = true
                } else {
                  return Some("parts must name messages, diagnostics or logs at most once each")
                }
              }
              _ => return Some("parts must name messages, diagnostics or logs at most once each")
            }
          }
        }
        _ => return Some("parts must name messages, diagnostics or logs at most once each")
      }
      let excerpt = input.get("logExcerpt")
      let has_excerpt = match excerpt {
        None => false
        Some(_) => true
      }
      if has_logs != has_excerpt {
        return Some("Daemon logs go with the logs part, and only with it")
      }
      if has_logs {
        match excerpt {
          Some(String(text)) => {
            if !sh_clean_log_text(text, 16000) {
              return Some("The log excerpt must be at most 16000 characters")
            }
          }
          _ => return Some("The log excerpt must be at most 16000 characters")
        }
      }
      None
    }
    _ => Some("The request must be an object")
  }
}

///|
pub fn log_excerpt_request_id_valid(request_id : String) -> Bool {
  if !request_id.has_prefix("logs:") || request_id.length() != 41 {
    return false
  }
  for i = 5; i < 41; i = i + 1 {
    let cu = request_id.code_unit_at(i).to_int()
    let ok = (cu >= 48 && cu <= 57) || (cu >= 97 && cu <= 102) || cu == 45
    if !ok {
      return false
    }
  }
  true
}

///|
pub fn log_excerpt_result_problem_json(raw : String) -> String? {
  let parsed : Json = @json.parse(raw) catch {
    _ => return Some("Log excerpt result is invalid")
  }
  match parsed {
    Object(input) => {
      for key, _ in input {
        if !(key == "status" || key == "excerpt" || key == "error") {
          return Some("Log excerpt result is invalid")
        }
      }
      match input.get("status") {
        Some(String(status)) => {
          if status == "succeeded" {
            match input.get("excerpt") {
              Some(String(excerpt)) => {
                if sh_clean_log_text(excerpt, 16000) && input.get("error") is None {
                  None
                } else {
                  Some("Log excerpt result is invalid")
                }
              }
              _ => Some("Log excerpt result is invalid")
            }
          } else if status == "failed" {
            match input.get("error") {
              Some(String(error)) => {
                if input.get("excerpt") is None && sh_clean_log_text(error, 1024) {
                  None
                } else {
                  Some("Log excerpt result is invalid")
                }
              }
              _ => Some("Log excerpt result is invalid")
            }
          } else {
            Some("Log excerpt result is invalid")
          }
        }
        _ => Some("Log excerpt result is invalid")
      }
    }
    _ => Some("Log excerpt result is invalid")
  }
}
