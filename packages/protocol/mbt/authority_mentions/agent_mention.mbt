///|
pub(all) struct GitHubRepoRefMbt {
  owner : String
  repo : String
}

///|
pub(all) struct ParsedHandoffInstanceMentionMbt {
  target : String
  sourceAgentName : String
  channelInstanceId : Double
  successorName : String
}

///|
fn is_mention_terminator(c : Int) -> Bool {
  is_js_ws(c) ||
  c == 0x5D ||
  c == 0x7D ||
  c == 0x29 ||
  c == 0x2A ||
  c == 0xFF0C ||
  c == 0x3002 ||
  c == 0xFF01 ||
  c == 0xFF1F ||
  c == 0xFF1B ||
  c == 0x3001 ||
  c == 0xFF09 ||
  c == 0x3011 ||
  c == 0x300B ||
  c == 0x300D ||
  c == 0x300F
}

///|
fn is_at_close_boundary(s : String, pos : Int) -> Bool {
  pos >= s.length() || is_mention_terminator(s.code_unit_at(pos).to_int())
}

///|
fn is_at_sign(c : Int) -> Bool {
  c == 0x40 || c == 0xFF20
}

///|
/// Preserve complete lifecycle tails, including quoted paths and dotted names.
/// Returns -1 when `tail` does not start with a valid invocation tail.
#export_name("agentInvocationTailLength")
pub fn agent_invocation_tail_length(tail : String) -> Int {
  let len = tail.length()
  if len == 0 || tail.code_unit_at(0).to_int() != 0x3A {
    return -1
  }
  // Pattern 1: :(?:new|once)!?(?::(?:"(?:[^"]|"")*"|[^MENTION_TERMINATOR]+))?(?=[MENTION_TERMINATOR]|$)
  let create_base = if starts_with_ascii_ci(tail, 0, ":new") {
    4
  } else if starts_with_ascii_ci(tail, 0, ":once") {
    5
  } else {
    -1
  }
  if create_base > 0 {
    let mut pos = create_base
    if pos < len && tail.code_unit_at(pos).to_int() == 0x21 {
      pos = pos + 1
    }
    if pos < len && tail.code_unit_at(pos).to_int() == 0x3A {
      let val_start = pos + 1
      // Try quoted workspace tail first: "(?:[^"]|"")*"
      if val_start < len && tail.code_unit_at(val_start).to_int() == 0x22 {
        let mut q = val_start + 1
        while q < len {
          if tail.code_unit_at(q).to_int() == 0x22 {
            if q + 1 < len && tail.code_unit_at(q + 1).to_int() == 0x22 {
              q = q + 2
              continue
            }
            let after_quote = q + 1
            if is_at_close_boundary(tail, after_quote) {
              return after_quote
            }
            break
          }
          q = q + 1
        }
      }
      // Fallback to unquoted workspace tail: [^MENTION_TERMINATOR]+
      let mut u = val_start
      while u < len && !is_mention_terminator(tail.code_unit_at(u).to_int()) {
        u = u + 1
      }
      if u > val_start && is_at_close_boundary(tail, u) {
        return u
      }
    }
    if is_at_close_boundary(tail, pos) {
      return pos
    }
  }
  // Patterns 2 & 3 start with :[1-9]\d*
  if len >= 2 {
    let d0 = tail.code_unit_at(1).to_int()
    if d0 >= 0x31 && d0 <= 0x39 {
      let mut pos = 2
      while pos < len && is_ascii_digit(tail.code_unit_at(pos).to_int()) {
        pos = pos + 1
      }
      // Pattern 2: :[1-9]\d*:reborn
      if starts_with_ascii_ci(tail, pos, ":reborn") {
        let end = pos + 7
        if is_at_close_boundary(tail, end) {
          return end
        }
      }
      // Pattern 3: :[1-9]\d*:handoff:[@＠][^MENTION_TERMINATOR]+
      if starts_with_ascii_ci(tail, pos, ":handoff:") {
        let at_pos = pos + 9
        if at_pos < len && is_at_sign(tail.code_unit_at(at_pos).to_int()) {
          let mut end = at_pos + 1
          while end < len &&
            !is_mention_terminator(tail.code_unit_at(end).to_int()) {
            end = end + 1
          }
          if end > at_pos + 1 && is_at_close_boundary(tail, end) {
            return end
          }
        }
      }
    }
  }
  -1
}

///|
fn is_windows_drive_prefix(s : String) -> Bool {
  s.length() >= 3 &&
  is_ascii_alpha(s.code_unit_at(0).to_int()) &&
  s.code_unit_at(1).to_int() == 0x3A &&
  (
    s.code_unit_at(2).to_int() == 0x5C ||
    s.code_unit_at(2).to_int() == 0x2F
  )
}

///|
fn is_unc_path(s : String) -> Bool {
  let len = s.length()
  if len < 5 ||
    s.code_unit_at(0).to_int() != 0x5C ||
    s.code_unit_at(1).to_int() != 0x5C {
    return false
  }
  let mut pos = 2
  while pos < len {
    let c = s.code_unit_at(pos).to_int()
    if c == 0x5C || c == 0x2F {
      break
    }
    pos = pos + 1
  }
  if pos == 2 || pos + 1 >= len {
    return false
  }
  let next = s.code_unit_at(pos + 1).to_int()
  next != 0x5C && next != 0x2F
}

///|
#export_name("isAbsoluteLocalPath")
pub fn is_absolute_local_path(value : String) -> Bool {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 {
    return false
  }
  trimmed.code_unit_at(0).to_int() == 0x2F ||
  is_windows_drive_prefix(trimmed) ||
  is_unc_path(trimmed)
}

///|
fn is_local_filesystem_reference(value : String) -> Bool {
  value.has_prefix("file:") ||
  value.has_prefix("./") ||
  value.has_prefix("../") ||
  value == "." ||
  value == ".." ||
  value.has_prefix("/") ||
  value.has_prefix("~") ||
  is_windows_drive_prefix(value) ||
  value.has_prefix("\\\\") ||
  value.has_prefix("//")
}

///|
fn is_repo_owner_name(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2E || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_scp_ident_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x2E || c == 0x5F || c == 0x2D
}

///|
fn strip_git_suffix_ci(s : String) -> String {
  if ends_with_ascii_ci(s, ".git") {
    slice_str(s, 0, s.length() - 4)
  } else {
    s
  }
}

///|
fn non_empty_slash_segments(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || s.code_unit_at(i).to_int() == 0x2F {
      if i > start {
        out.push(slice_str(s, start, i))
      }
      start = i + 1
    }
  }
  out
}

///|
fn join_slash(segments : Array[String]) -> String {
  let buf = StringBuilder()
  for i = 0; i < segments.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('/')
    }
    buf.write_string(segments[i])
  }
  buf.to_string()
}

///|
fn has_scheme_prefix(s : String) -> Int {
  let len = s.length()
  if len < 4 || !is_ascii_alpha(s.code_unit_at(0).to_int()) {
    return -1
  }
  let mut pos = 1
  while pos < len {
    let c = s.code_unit_at(pos).to_int()
    if is_ascii_alnum(c) || c == 0x2B || c == 0x2E || c == 0x2D {
      pos = pos + 1
    } else {
      break
    }
  }
  if pos + 3 <= len &&
    s.code_unit_at(pos).to_int() == 0x3A &&
    s.code_unit_at(pos + 1).to_int() == 0x2F &&
    s.code_unit_at(pos + 2).to_int() == 0x2F {
    pos
  } else {
    -1
  }
}

///|
fn parse_url_repo_reference(trimmed : String, scheme_colon : Int) -> String? {
  let protocol = to_ascii_lower(slice_str(trimmed, 0, scheme_colon + 1))
  if protocol != "http:" && protocol != "https:" && protocol != "ssh:" {
    return None
  }
  let is_special = protocol == "http:" || protocol == "https:"
  let len = trimmed.length()
  let auth_start = scheme_colon + 3
  let mut auth_end = auth_start
  while auth_end < len {
    let c = trimmed.code_unit_at(auth_end).to_int()
    if c == 0x2F || c == 0x3F || c == 0x23 || (is_special && c == 0x5C) {
      break
    }
    auth_end = auth_end + 1
  }
  let authority = slice_str(trimmed, auth_start, auth_end)
  // Split authority at last '@' for userinfo
  let mut last_at = -1
  for i = 0; i < authority.length(); i = i + 1 {
    if authority.code_unit_at(i).to_int() == 0x40 {
      last_at = i
    }
  }
  let (userinfo, hostport) = if last_at >= 0 {
    (
      slice_str(authority, 0, last_at),
      slice_str(authority, last_at + 1, authority.length()),
    )
  } else {
    ("", authority)
  }
  if hostport.length() == 0 {
    return None
  }
  // Safe user for ssh only (non-empty username, no password / colon)
  let safe_user = if protocol == "ssh:" && userinfo.length() > 0 {
    let mut has_colon = false
    for i = 0; i < userinfo.length(); i = i + 1 {
      if userinfo.code_unit_at(i).to_int() == 0x3A {
        has_colon = true
        break
      }
    }
    if has_colon {
      ""
    } else {
      userinfo + "@"
    }
  } else {
    ""
  }
  // Parse host and optional port (supporting IPv6 bracketed hosts)
  let (raw_host, raw_port) = if hostport.code_unit_at(0).to_int() == 0x5B {
    let mut close_b = -1
    for i = 1; i < hostport.length(); i = i + 1 {
      if hostport.code_unit_at(i).to_int() == 0x5D {
        close_b = i
        break
      }
    }
    if close_b < 0 {
      return None
    }
    let h = slice_str(hostport, 0, close_b + 1)
    if close_b + 1 == hostport.length() {
      (h, "")
    } else if hostport.code_unit_at(close_b + 1).to_int() == 0x3A {
      (h, slice_str(hostport, close_b + 2, hostport.length()))
    } else {
      return None
    }
  } else {
    let mut colon = -1
    for i = 0; i < hostport.length(); i = i + 1 {
      if hostport.code_unit_at(i).to_int() == 0x3A {
        if colon >= 0 {
          return None
        }
        colon = i
      }
    }
    if colon >= 0 {
      (
        slice_str(hostport, 0, colon),
        slice_str(hostport, colon + 1, hostport.length()),
      )
    } else {
      (hostport, "")
    }
  }
  if raw_host.length() == 0 {
    return None
  }
  let host = to_ascii_lower(raw_host)
  let port = if raw_port.length() == 0 {
    ""
  } else {
    let mut pval = 0
    for i = 0; i < raw_port.length(); i = i + 1 {
      let c = raw_port.code_unit_at(i).to_int()
      if !is_ascii_digit(c) {
        return None
      }
      pval = pval * 10 + (c - 0x30)
      if pval > 65535 {
        return None
      }
    }
    if (protocol == "http:" && pval == 80) ||
      (protocol == "https:" && pval == 443) {
      ""
    } else {
      ":" + pval.to_string()
    }
  }
  // Extract pathname up to '?' or '#'
  let mut path_end = auth_end
  while path_end < len {
    let c = trimmed.code_unit_at(path_end).to_int()
    if c == 0x3F || c == 0x23 {
      break
    }
    path_end = path_end + 1
  }
  let raw_pathname = slice_str(trimmed, auth_end, path_end)
  let normalized_pathname = if is_special {
    // Normalize backslashes in special URL pathnames to '/'
    let buf = StringBuilder()
    for i = 0; i < raw_pathname.length(); i = i + 1 {
      let c = raw_pathname.code_unit_at(i).to_int()
      if c == 0x5C {
        buf.write_char('/')
      } else {
        buf.write_string(slice_str(raw_pathname, i, i + 1))
      }
    }
    buf.to_string()
  } else {
    raw_pathname
  }
  let path_part = strip_git_suffix_ci(trim_end_char(normalized_pathname, 0x2F))
  let segments = non_empty_slash_segments(path_part)
  if segments.length() < 2 {
    return None
  }
  if host == "github.com" || host == "www.github.com" {
    return Some(segments[0] + "/" + segments[1])
  }
  if protocol == "ssh:" {
    return Some("ssh://" + safe_user + host + port + "/" + join_slash(segments))
  }
  Some(protocol + "//" + host + port + "/" + join_slash(segments))
}

///|
#export_name("repoSummonReference")
pub fn repo_summon_reference(value : String) -> String? {
  let trimmed = trim_js(value)
  let len = trimmed.length()
  if len == 0 {
    return None
  }
  for i = 0; i < len; i = i + 1 {
    if is_js_ws(trimmed.code_unit_at(i).to_int()) {
      return None
    }
  }
  if is_local_filesystem_reference(trimmed) {
    return None
  }
  // URL forms: ^[a-z][a-z0-9+.-]*://
  let scheme_colon = has_scheme_prefix(trimmed)
  if scheme_colon > 0 {
    return parse_url_repo_reference(trimmed, scheme_colon)
  }
  // scp-like: ^([A-Za-z0-9._-]+@)?([A-Za-z0-9._-]+):([^/][^:\s]*)$
  let mut first_colon = -1
  for i = 0; i < len; i = i + 1 {
    if trimmed.code_unit_at(i).to_int() == 0x3A {
      first_colon = i
      break
    }
  }
  if first_colon > 0 && first_colon + 1 < len {
    let mut path_ok = trimmed.code_unit_at(first_colon + 1).to_int() != 0x2F
    for i = first_colon + 1; i < len; i = i + 1 {
      if trimmed.code_unit_at(i).to_int() == 0x3A {
        path_ok = false
        break
      }
    }
    if path_ok {
      let left = slice_str(trimmed, 0, first_colon)
      let mut at_idx = -1
      let mut left_ok = true
      for i = 0; i < left.length(); i = i + 1 {
        let c = left.code_unit_at(i).to_int()
        if c == 0x40 {
          if at_idx >= 0 {
            left_ok = false
            break
          }
          at_idx = i
        } else if !is_scp_ident_char(c) {
          left_ok = false
          break
        }
      }
      let (user, host) = if at_idx >= 0 {
        (
          slice_str(left, 0, at_idx + 1),
          slice_str(left, at_idx + 1, left.length()),
        )
      } else {
        ("", left)
      }
      if left_ok &&
        host.length() > 0 &&
        (at_idx < 0 || at_idx > 0) {
        let raw_path = slice_str(trimmed, first_colon + 1, len)
        let path_part = trim_end_char(strip_git_suffix_ci(raw_path), 0x2F)
        if path_part.length() == 0 {
          return None
        }
        let mut has_slash = false
        for i = 0; i < path_part.length(); i = i + 1 {
          let c = path_part.code_unit_at(i).to_int()
          if c == 0x40 || c == 0x3F || c == 0x23 {
            return None
          }
          if c == 0x2F {
            has_slash = true
          }
        }
        let mut host_has_dot = false
        for i = 0; i < host.length(); i = i + 1 {
          if host.code_unit_at(i).to_int() == 0x2E {
            host_has_dot = true
            break
          }
        }
        if !has_slash || (user.length() == 0 && !host_has_dot) {
          return None
        }
        if to_ascii_lower(host) == "github.com" {
          let segments = non_empty_slash_segments(path_part)
          if segments.length() >= 2 {
            return Some(segments[0] + "/" + segments[1])
          }
          return None
        }
        return Some(user + host + ":" + path_part)
      }
    }
  }
  // Bare owner/repo shorthand
  let cleaned = strip_git_suffix_ci(trim_end_char(trimmed, 0x2F))
  let segments = non_empty_slash_segments(cleaned)
  if segments.length() == 2 &&
    is_repo_owner_name(segments[0]) &&
    is_repo_owner_name(segments[1]) {
    return Some(segments[0] + "/" + segments[1])
  }
  None
}

///|
#export_name("githubRepositoryReference")
pub fn github_repository_reference(value : String) -> GitHubRepoRefMbt? {
  let reference = match repo_summon_reference(value) {
    Some(r) => r
    None => return None
  }
  let parts = split_slash(reference)
  if parts.length() != 2 {
    return None
  }
  let owner = parts[0]
  let repo = parts[1]
  if !is_repo_owner_name(owner) || !is_repo_owner_name(repo) {
    return None
  }
  Some({ owner, repo })
}

///|
#export_name("isAgentName")
pub fn is_agent_name(value : String) -> Bool {
  let len = value.length()
  if len < 1 || len > 128 {
    return false
  }
  if !is_ascii_alnum(value.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = value.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) ||
      c == 0x2E ||
      c == 0x5F ||
      c == 0x3A ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn ends_with_ordinal_suffix(s : String) -> Bool {
  let len = s.length()
  let mut pos = len
  while pos > 0 && is_ascii_digit(s.code_unit_at(pos - 1).to_int()) {
    pos = pos - 1
  }
  if pos == len || pos == 0 {
    return false
  }
  s.code_unit_at(pos).to_int() != 0x30 &&
  s.code_unit_at(pos - 1).to_int() == 0x3A
}

///|
#export_name("isHandoffSuccessorName")
pub fn is_handoff_successor_name(value : String) -> Bool {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 || !is_agent_name(trimmed) {
    return false
  }
  if to_ascii_lower(trimmed) == "xmatrix" {
    return false
  }
  !ends_with_ordinal_suffix(trimmed)
}

///|
#export_name("isAutoHandoffSuccessor")
pub fn is_auto_handoff_successor(value : String) -> Bool {
  to_ascii_lower(trim_js(value)) == "auto"
}

///|
fn parse_safe_positive_int(s : String, start : Int, end : Int) -> Double? {
  let max_safe : Int64 = 9007199254740991L
  let mut acc : Int64 = 0L
  for i = start; i < end; i = i + 1 {
    let d = (s.code_unit_at(i).to_int() - 0x30).to_int64()
    if acc > (max_safe - d) / 10L {
      return None
    }
    acc = acc * 10L + d
  }
  Some(acc.to_double())
}

///|
#export_name("parseHandoffInstanceTarget")
pub fn parse_handoff_instance_target(
  raw : String,
) -> ParsedHandoffInstanceMentionMbt? {
  let normalized = trim_js(raw)
  let len = normalized.length()
  for i = 0; i < len; i = i + 1 {
    let c = normalized.code_unit_at(i).to_int()
    if c == 0x0A || c == 0x0D || c == 0x2028 || c == 0x2029 {
      return None
    }
  }
  let marker_len = 9
  let mut at = len - marker_len
  while at >= 0 {
    if starts_with_ascii_ci(normalized, at, ":handoff:") {
      let successor_start = at + marker_len
      if successor_start + 1 < len &&
        is_at_sign(normalized.code_unit_at(successor_start).to_int()) {
        let mut digits = at
        while digits > 0 &&
          is_ascii_digit(normalized.code_unit_at(digits - 1).to_int()) {
          digits = digits - 1
        }
        if digits < at &&
          normalized.code_unit_at(digits).to_int() != 0x30 &&
          digits > 0 &&
          normalized.code_unit_at(digits - 1).to_int() == 0x3A {
          let source_agent_name = trim_js(slice_str(normalized, 0, digits - 1))
          let successor_name = trim_js(
            slice_str(normalized, successor_start + 1, len),
          )
          if !is_agent_name(source_agent_name) ||
            to_ascii_lower(source_agent_name) == "xmatrix" {
            return None
          }
          let channel_instance_id = match
            parse_safe_positive_int(normalized, digits, at) {
            Some(id) => id
            None => return None
          }
          if !is_handoff_successor_name(successor_name) {
            return None
          }
          return Some({
            target: normalized,
            sourceAgentName: source_agent_name,
            channelInstanceId: channel_instance_id,
            successorName: successor_name,
          })
        }
      }
    }
    at = at - 1
  }
  None
}
