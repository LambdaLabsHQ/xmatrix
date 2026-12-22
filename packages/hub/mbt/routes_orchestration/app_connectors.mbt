///|
/// Effect-as-Data planners, parsers, capability policies, and response normalizers
/// for `packages/hub/src/app-connectors.ts`.

///|
fn is_zero_width_cu(cu : Int) -> Bool {
  (cu >= 0x200B && cu <= 0x200D) || cu == 0xFEFF
}

///|
fn is_word_boundary(s : String, pos : Int) -> Bool {
  let prev_w = pos > 0 && is_word_cu(cu_at(s, pos - 1))
  let next_w = pos < s.length() && is_word_cu(cu_at(s, pos))
  prev_w != next_w
}

///|
fn is_valid_gh_segment(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_gh_name_cu(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn parse_owner_repo_strict(s : String) -> (String, String)? {
  let slash = index_of_str(s, "/")
  if slash <= 0 || slash >= s.length() - 1 {
    return None
  }
  if index_of_str_from(s, "/", slash + 1) >= 0 {
    return None
  }
  let owner = sub_str(s, 0, slash)
  let repo = sub_str(s, slash + 1, s.length())
  if is_valid_gh_segment(owner) && is_valid_gh_segment(repo) {
    Some((owner, repo))
  } else {
    None
  }
}

///|
fn is_valid_workflow_id(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 128 {
    return false
  }
  match parse_safe_pos_int_double(s) {
    Some(_) => return true
    None => ()
  }
  let suffix_len = if ends_with_str(s, ".yaml") {
    5
  } else if ends_with_str(s, ".yml") {
    4
  } else {
    0
  }
  if suffix_len == 0 || len <= suffix_len {
    return false
  }
  for i = 0; i < len - suffix_len; i = i + 1 {
    if !is_gh_name_cu(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_bounded_github_ref(r : String) -> Bool {
  let len = r.length()
  if len == 0 || len > 200 {
    return false
  }
  if !is_ascii_alnum(cu_at(r, 0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = cu_at(r, i)
    if !is_gh_name_cu(cu) && cu != 0x2F {
      return false
    }
  }
  if index_of_str(r, "..") >= 0 ||
    index_of_str(r, "//") >= 0 ||
    index_of_str(r, "@{") >= 0 ||
    ends_with_str(r, "/") ||
    ends_with_str(r, ".") ||
    ends_with_str(r, ".lock") {
    return false
  }
  true
}

///|
fn is_valid_workflow_input_key(key : String) -> Bool {
  let len = key.length()
  if len == 0 || len > 64 {
    return false
  }
  let c0 = cu_at(key, 0)
  if !is_ascii_alpha(c0) && c0 != 0x5F {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = cu_at(key, i)
    if !is_ascii_alnum(cu) && cu != 0x5F && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn parse_github_workflow_inputs_obj(text : String) -> Map[String, Json]? {
  if text.length() > 8192 {
    return None
  }
  let obj = match parse_json_obj_opt(text) {
    Some(m) => m
    None => return None
  }
  if obj.length() > 10 {
    return None
  }
  let out : Map[String, Json] = Map([])
  for k, v in obj {
    if !is_valid_workflow_input_key(k) {
      return None
    }
    match v {
      String(s) => {
        if s.length() > 1024 {
          return None
        }
        out[k] = Json::string(s)
      }
      True => out[k] = Json::boolean(true)
      False => out[k] = Json::boolean(false)
      Number(n, ..) => {
        if n.is_nan() || n.is_inf() {
          return None
        }
        out[k] = Json::number(n)
      }
      _ => return None
    }
  }
  Some(out)
}

///|
fn gh_connection_repository(conn : Map[String, Json]?) -> (String, String)? {
  let meta = match conn {
    Some(c) => j_get_obj(c, "metadata")
    None => None
  }
  let raw = match meta {
    Some(m) =>
      match j_get_str(m, "repository") {
        Some(s) if s.length() > 0 => s
        _ =>
          match j_get_str(m, "githubRepository") {
            Some(s) if s.length() > 0 => s
            _ => ""
          }
      }
    None => ""
  }
  parse_owner_repo_strict(js_trim(raw))
}

///|
fn resolve_gh_repo_ref(
  input : String,
  conn : Map[String, Json]?,
) -> (String, String)? {
  if index_of_str(input, "/") >= 0 {
    parse_owner_repo_strict(input)
  } else {
    match gh_connection_repository(conn) {
      Some((owner, _)) => parse_owner_repo_strict(owner + "/" + js_trim(input))
      None => None
    }
  }
}

///|
fn make_gh_repo_json(owner : String, repo : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["owner"] = Json::string(owner)
  m["repo"] = Json::string(repo)
  m["htmlUrl"] = Json::string("https://github.com/" + owner + "/" + repo)
  Json::object(m)
}

///|
fn make_gh_issue_ref_json(
  owner : String,
  repo : String,
  issue_num : Double,
) -> Json {
  let m : Map[String, Json] = Map([])
  let num_str = issue_num.to_int64().to_string()
  m["owner"] = Json::string(owner)
  m["repo"] = Json::string(repo)
  m["issueNumber"] = Json::number(issue_num)
  m["htmlUrl"] = Json::string(
    "https://github.com/" + owner + "/" + repo + "/issues/" + num_str,
  )
  Json::object(m)
}

///|
fn find_gh_mention_after(body : String, start_from : Int) -> Int {
  let lower = to_ascii_lower(body)
  let len = lower.length()
  let mut i = start_from
  while i < len {
    let cu = cu_at(lower, i)
    if (cu == 0x40 || cu == 0xFF20) && (i == 0 || is_js_space(cu_at(lower, i - 1))) {
      let mut p = i + 1
      while p < len && is_zero_width_cu(cu_at(lower, p)) {
        p = p + 1
      }
      if starts_with_str(sub_str(lower, p, len), "github:") {
        return p + 7
      }
    }
    i = i + 1
  }
  -1
}

///|
fn scan_non_colon_space(s : String, start : Int) -> Int {
  let len = s.length()
  let mut i = start
  while i < len {
    let cu = cu_at(s, i)
    if cu == 0x3A || is_js_space(cu) {
      break
    }
    i = i + 1
  }
  i
}

///|
fn scan_gh_name_or_repo(s : String, start : Int) -> Int {
  let len = s.length()
  let mut i = start
  while i < len && is_gh_name_cu(cu_at(s, i)) {
    i = i + 1
  }
  if i == start {
    return start
  }
  if i < len && cu_at(s, i) == 0x2F {
    let mut j = i + 1
    while j < len && is_gh_name_cu(cu_at(s, j)) {
      j = j + 1
    }
    if j > i + 1 {
      return j
    }
  }
  i
}

///|
fn scan_pos_digits_boundary(s : String, start : Int) -> (String, Int)? {
  let len = s.length()
  if start >= len {
    return None
  }
  let c0 = cu_at(s, start)
  if c0 < 0x31 || c0 > 0x39 {
    return None
  }
  let mut i = start + 1
  while i < len && is_ascii_digit(cu_at(s, i)) {
    i = i + 1
  }
  if is_word_boundary(s, i) {
    Some((sub_str(s, start, i), i))
  } else {
    None
  }
}

///|
fn match_gh_issue_command(
  body : String,
  allowed_actions : Array[String],
) -> (String, String, Int)? {
  let lower = to_ascii_lower(body)
  let len = body.length()
  let mut search = 0
  while search < len {
    let pos = find_gh_mention_after(body, search)
    if pos < 0 {
      return None
    }
    for act in allowed_actions {
      let prefix = act + ":"
      if starts_with_str(sub_str(lower, pos, len), prefix) {
        let r_start = pos + prefix.length()
        let r_end = scan_non_colon_space(body, r_start)
        if r_end > r_start && r_end < len && cu_at(body, r_end) == 0x3A {
          let mut n_start = r_end + 1
          if n_start < len && cu_at(body, n_start) == 0x23 {
            n_start = n_start + 1
          }
          match scan_pos_digits_boundary(body, n_start) {
            Some((num_str, end_pos)) =>
              return Some((sub_str(body, r_start, r_end), num_str, end_pos))
            None => ()
          }
        }
      }
    }
    search = pos
  }
  None
}

///|
fn match_gh_issue_url(body : String) -> (String, String, String, Int)? {
  let lower = to_ascii_lower(body)
  let len = body.length()
  let mut search = 0
  while search < len {
    let idx = index_of_str_from(lower, "https://github.com/", search)
    if idx < 0 {
      return None
    }
    let o_start = idx + 19
    let mut o_end = o_start
    while o_end < len && is_gh_name_cu(cu_at(body, o_end)) {
      o_end = o_end + 1
    }
    if o_end > o_start && o_end < len && cu_at(body, o_end) == 0x2F {
      let r_start = o_end + 1
      let mut r_end = r_start
      while r_end < len && is_gh_name_cu(cu_at(body, r_end)) {
        r_end = r_end + 1
      }
      if r_end > r_start {
        let rest_lower = sub_str(lower, r_end, len)
        let kind_len = if starts_with_str(rest_lower, "/issues/") {
          8
        } else if starts_with_str(rest_lower, "/pull/") {
          6
        } else {
          0
        }
        if kind_len > 0 {
          match scan_pos_digits_boundary(body, r_end + kind_len) {
            Some((num_str, end_pos)) =>
              return Some((
                sub_str(body, o_start, o_end),
                sub_str(body, r_start, r_end),
                num_str,
                end_pos,
              ))
            None => ()
          }
        }
      }
    }
    search = idx + 19
  }
  None
}

///|
fn match_gh_full_ref(body : String) -> (String, String, String, Int)? {
  let len = body.length()
  let mut i = 0
  while i < len {
    if is_gh_name_cu(cu_at(body, i)) && is_word_boundary(body, i) {
      let mut o_end = i
      while o_end < len && is_gh_name_cu(cu_at(body, o_end)) {
        o_end = o_end + 1
      }
      if o_end > i && o_end < len && cu_at(body, o_end) == 0x2F {
        let r_start = o_end + 1
        let mut r_end = r_start
        while r_end < len && is_gh_name_cu(cu_at(body, r_end)) {
          r_end = r_end + 1
        }
        if r_end > r_start && r_end < len && cu_at(body, r_end) == 0x23 {
          match scan_pos_digits_boundary(body, r_end + 1) {
            Some((num_str, end_pos)) =>
              return Some((
                sub_str(body, i, o_end),
                sub_str(body, r_start, r_end),
                num_str,
                end_pos,
              ))
            None => ()
          }
        }
      }
    }
    i = i + 1
  }
  None
}

///|
fn match_gh_short_ref(body : String) -> (String, Int)? {
  let len = body.length()
  for i = 0; i < len; i = i + 1 {
    if cu_at(body, i) == 0x23 && (i == 0 || is_js_space(cu_at(body, i - 1))) {
      match scan_pos_digits_boundary(body, i + 1) {
        Some(res) => return Some(res)
        None => ()
      }
    }
  }
  None
}

///|
fn extract_gh_issue_ref(
  body : String,
  conn : Map[String, Json]?,
) -> (String, String, Double)? {
  let cmd_actions = [
    "subscribe", "unsubscribe", "comment", "close_issue", "reopen_issue", "review",
    "merge",
  ]
  match match_gh_issue_command(body, cmd_actions) {
    Some((repo_raw, num_str, _)) =>
      match (resolve_gh_repo_ref(repo_raw, conn), parse_safe_pos_int_double(num_str)) {
        (Some((owner, repo)), Some(n)) => return Some((owner, repo, n))
        _ => ()
      }
    None => ()
  }
  match match_gh_issue_url(body) {
    Some((owner, repo, num_str, _)) =>
      match parse_safe_pos_int_double(num_str) {
        Some(n) => return Some((owner, repo, n))
        None => ()
      }
    None => ()
  }
  match match_gh_full_ref(body) {
    Some((owner, repo, num_str, _)) =>
      match parse_safe_pos_int_double(num_str) {
        Some(n) => return Some((owner, repo, n))
        None => ()
      }
    None => ()
  }
  match (match_gh_short_ref(body), gh_connection_repository(conn)) {
    (Some((num_str, _)), Some((owner, repo))) =>
      match parse_safe_pos_int_double(num_str) {
        Some(n) => return Some((owner, repo, n))
        None => ()
      }
    _ => ()
  }
  None
}

///|
fn extract_gh_repository_ref(
  body : String,
  conn : Map[String, Json]?,
) -> (String, String)? {
  let lower = to_ascii_lower(body)
  let len = body.length()
  let mut search = 0
  while search < len {
    let idx = index_of_str_from(lower, "https://github.com/", search)
    if idx < 0 {
      break
    }
    let o_start = idx + 19
    let mut o_end = o_start
    while o_end < len && is_gh_name_cu(cu_at(body, o_end)) {
      o_end = o_end + 1
    }
    if o_end > o_start && o_end < len && cu_at(body, o_end) == 0x2F {
      let r_start = o_end + 1
      let mut r_end = r_start
      while r_end < len && is_gh_name_cu(cu_at(body, r_end)) {
        r_end = r_end + 1
      }
      if r_end > r_start {
        let ok_after = r_end == len ||
          is_js_space(cu_at(body, r_end)) ||
          cu_at(body, r_end) == 0x2F ||
          cu_at(body, r_end) == 0x23 ||
          cu_at(body, r_end) == 0x3F
        if ok_after {
          return Some((sub_str(body, o_start, o_end), sub_str(body, r_start, r_end)))
        }
      }
    }
    search = idx + 19
  }
  let mut m_search = 0
  while m_search < len {
    let pos = find_gh_mention_after(body, m_search)
    if pos < 0 {
      break
    }
    let rest_lower = sub_str(lower, pos, len)
    let act_len = if starts_with_str(rest_lower, "subscribe") {
      9
    } else if starts_with_str(rest_lower, "unsubscribe") {
      11
    } else {
      0
    }
    if act_len > 0 {
      let after_act = pos + act_len
      if after_act < len && cu_at(body, after_act) == 0x3A {
        let r_start = after_act + 1
        let r_end = scan_gh_name_or_repo(body, r_start)
        if r_end > r_start && (r_end == len || is_js_space(cu_at(body, r_end))) {
          return resolve_gh_repo_ref(sub_str(body, r_start, r_end), conn)
        }
      } else if after_act == len || is_js_space(cu_at(body, after_act)) {
        return gh_connection_repository(conn)
      }
    }
    m_search = pos
  }
  None
}

///|
fn extract_gh_comment_body(body : String) -> String {
  match match_gh_issue_command(body, ["comment"]) {
    Some((repo_raw, _, end_pos)) => {
      let r_end = scan_gh_name_or_repo(repo_raw, 0)
      if r_end == repo_raw.length() {
        return js_trim(sub_str(body, end_pos, body.length()))
      }
    }
    None => ()
  }
  match match_gh_issue_url(body) {
    Some((_, _, _, end_pos)) => return js_trim(sub_str(body, end_pos, body.length()))
    None => ()
  }
  match match_gh_full_ref(body) {
    Some((_, _, _, end_pos)) => return js_trim(sub_str(body, end_pos, body.length()))
    None => ()
  }
  match match_gh_short_ref(body) {
    Some((_, end_pos)) => return js_trim(sub_str(body, end_pos, body.length()))
    None => ""
  }
}

///|
fn extract_gh_create_issue(
  body : String,
  conn : Map[String, Json]?,
) -> ((String, String)?, String, String?) {
  let lower = to_ascii_lower(body)
  let len = body.length()
  let mut search = 0
  while search < len {
    let pos = find_gh_mention_after(body, search)
    if pos < 0 {
      return (gh_connection_repository(conn), "", None)
    }
    if starts_with_str(sub_str(lower, pos, len), "create_issue") {
      let after_act = pos + 12
      let mut repo_arg : String? = None
      let mut tail_start = after_act
      if after_act < len && cu_at(body, after_act) == 0x3A {
        let r_start = after_act + 1
        let r_end = scan_gh_name_or_repo(body, r_start)
        if r_end > r_start && is_word_boundary(body, r_end) {
          repo_arg = Some(sub_str(body, r_start, r_end))
          tail_start = r_end
        } else if is_word_boundary(body, after_act) {
          tail_start = after_act
        } else {
          search = pos
          continue
        }
      } else if !is_word_boundary(body, after_act) {
        search = pos
        continue
      }
      let repo = match repo_arg {
        Some(r) => resolve_gh_repo_ref(r, conn)
        None => gh_connection_repository(conn)
      }
      let content = js_trim(sub_str(body, tail_start, len))
      let nl = index_of_str(content, "\n")
      if nl < 0 {
        let cr = index_of_str(content, "\r")
        let title = if cr >= 0 { js_trim(sub_str(content, 0, cr)) } else { content }
        return (repo, title, None)
      }
      let first_end = if nl > 0 && cu_at(content, nl - 1) == 0x0D { nl - 1 } else { nl }
      let title = js_trim(sub_str(content, 0, first_end))
      let rest_raw = sub_str(content, nl + 1, content.length())
      let rest_norm = replace_all_str(rest_raw, "\r\n", "\n")
      let rest_trimmed = js_trim(rest_norm)
      let issue_body = if rest_trimmed.length() > 0 { Some(rest_trimmed) } else { None }
      return (repo, title, issue_body)
    }
    search = pos
  }
  (gh_connection_repository(conn), "", None)
}

///|
fn extract_gh_review_input(body : String) -> (String?, String?) {
  match match_gh_issue_command(body, ["review"]) {
    Some((repo_raw, _, end_pos)) => {
      if scan_gh_name_or_repo(repo_raw, 0) != repo_raw.length() {
        return (None, None)
      }
      let len = body.length()
      let mut i = end_pos
      let mut ws_count = 0
      while i < len && is_js_space(cu_at(body, i)) {
        i = i + 1
        ws_count = ws_count + 1
      }
      let mut tok = ""
      let mut tail_start = end_pos
      if ws_count > 0 {
        let t_start = i
        while i < len {
          let cu = cu_at(body, i)
          if is_ascii_alpha(cu) || cu == 0x5F || cu == 0x2D {
            i = i + 1
          } else {
            break
          }
        }
        if i > t_start {
          tok = sub_str(body, t_start, i)
          tail_start = i
        }
      }
      let norm = replace_all_str(to_ascii_lower(js_trim(tok)), "-", "_")
      let event = if norm == "approve" {
        Some("APPROVE")
      } else if norm == "request_changes" {
        Some("REQUEST_CHANGES")
      } else if norm == "comment" {
        Some("COMMENT")
      } else {
        None
      }
      let rest = js_trim(sub_str(body, tail_start, len))
      let review_body = if rest.length() > 0 { Some(rest) } else { None }
      (event, review_body)
    }
    None => (None, None)
  }
}

///|
fn extract_gh_merge_method(body : String) -> String? {
  match match_gh_issue_command(body, ["merge"]) {
    Some((repo_raw, _, end_pos)) => {
      if scan_gh_name_or_repo(repo_raw, 0) != repo_raw.length() {
        return None
      }
      let len = body.length()
      let mut i = end_pos
      while i < len && is_js_space(cu_at(body, i)) {
        i = i + 1
      }
      if i == end_pos {
        return None
      }
      let rest = to_ascii_lower(sub_str(body, i, len))
      if starts_with_str(rest, "merge") {
        Some("merge")
      } else if starts_with_str(rest, "squash") {
        Some("squash")
      } else if starts_with_str(rest, "rebase") {
        Some("rebase")
      } else {
        None
      }
    }
    None => None
  }
}

///|
fn extract_gh_rerun_input(
  body : String,
  conn : Map[String, Json]?,
) -> ((String, String)?, Double?) {
  let trimmed = js_trim_end(body)
  let lower = to_ascii_lower(trimmed)
  let len = trimmed.length()
  let mut search = 0
  while search < len {
    let pos = find_gh_mention_after(trimmed, search)
    if pos < 0 {
      return (None, None)
    }
    if starts_with_str(sub_str(lower, pos, len), "rerun_failed_jobs:") {
      let r_start = pos + 18
      let r_end = scan_non_colon_space(trimmed, r_start)
      if r_end > r_start && r_end < len && cu_at(trimmed, r_end) == 0x3A {
        let num_str = sub_str(trimmed, r_end + 1, len)
        match parse_safe_pos_int_double(num_str) {
          Some(run_id) => {
            let repo = resolve_gh_repo_ref(sub_str(trimmed, r_start, r_end), conn)
            return (repo, Some(run_id))
          }
          None => ()
        }
      }
    }
    search = pos
  }
  (None, None)
}

///|
fn gh_actions_workflow_ids(conn : Map[String, Json]?) -> Array[String] {
  let out : Array[String] = []
  let meta = match conn {
    Some(c) => j_get_obj(c, "metadata")
    None => None
  }
  let arr = match meta {
    Some(m) => j_get_arr(m, "actionsWorkflowIds")
    None => None
  }
  match arr {
    Some(items) =>
      for item in items {
        match j_str(item) {
          Some(s) if is_valid_workflow_id(s) && !str_array_contains(out, s) => {
            out.push(s)
            if out.length() >= 32 {
              break
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  out
}

///|
fn make_terminal_plan(status : String, reason : String) -> String {
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string("terminal")
  m["status"] = Json::string(status)
  m["reason"] = Json::string(reason)
  Json::object(m).stringify()
}

///|
#export_name("planGitHubConnectorActionJson")
pub fn plan_github_connector_action_json(input_json : String) -> String {
  let obj = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return make_terminal_plan("blocked", "unsupported_provider")
  }
  let has_provider = j_get_bool(obj, "hasProvider").unwrap_or(false)
  if !has_provider {
    return make_terminal_plan("blocked", "unsupported_provider")
  }
  let provider_status = j_get_str(obj, "providerStatus").unwrap_or("")
  if provider_status != "available" {
    return make_terminal_plan("planned", "planned_connector")
  }
  let provider_id = j_get_str(obj, "providerId").unwrap_or("")
  let app_id = j_get_str(obj, "appId").unwrap_or("")
  let raw_action = j_get_str(obj, "actionId").unwrap_or("")
  let action = if app_id == "github" {
    if raw_action.length() > 0 { raw_action } else { "subscribe" }
  } else if raw_action.length() > 0 {
    raw_action
  } else {
    "default"
  }
  let supported = [
    "issue_to_channel", "issue_to_thread", "subscribe", "unsubscribe", "comment",
    "create_issue", "close_issue", "reopen_issue", "review", "merge",
    "rerun_failed_jobs", "dispatch_workflow",
  ]
  if provider_id != "github" || !str_array_contains(supported, action) {
    return make_terminal_plan("blocked", "unsupported_action")
  }
  let body = j_get_str(obj, "messageBody").unwrap_or("")
  let conn = j_get_obj(obj, "connection")
  if action == "create_issue" {
    let (repo_opt, title, issue_body) = extract_gh_create_issue(body, conn)
    let (owner, repo) = match repo_opt {
      Some(r) => r
      None => return make_terminal_plan("failed", "missing_github_repository")
    }
    if title.length() == 0 {
      return make_terminal_plan("failed", "missing_github_issue_title")
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("create_issue")
    out["repository"] = make_gh_repo_json(owner, repo)
    out["title"] = Json::string(title)
    j_set_opt_str(out, "body", issue_body)
    return Json::object(out).stringify()
  }
  if action == "rerun_failed_jobs" {
    let (repo_opt, run_id_opt) = extract_gh_rerun_input(body, conn)
    let (owner, repo) = match repo_opt {
      Some(r) => r
      None => return make_terminal_plan("failed", "missing_github_repository")
    }
    let run_id = match run_id_opt {
      Some(id) => id
      None => return make_terminal_plan("failed", "invalid_github_actions_run_id")
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("rerun_failed_jobs")
    out["repository"] = make_gh_repo_json(owner, repo)
    out["runId"] = Json::number(run_id)
    return Json::object(out).stringify()
  }
  if action == "dispatch_workflow" {
    let trimmed = js_trim_end(body)
    let lower = to_ascii_lower(trimmed)
    let len = trimmed.length()
    let mut search = 0
    while search < len {
      let pos = find_gh_mention_after(trimmed, search)
      if pos < 0 {
        return make_terminal_plan("failed", "invalid_github_workflow_dispatch")
      }
      if starts_with_str(sub_str(lower, pos, len), "dispatch_workflow:") {
        let r_start = pos + 18
        let r_end = scan_non_colon_space(trimmed, r_start)
        if r_end > r_start && r_end < len && cu_at(trimmed, r_end) == 0x3A {
          let w_start = r_end + 1
          let w_end = scan_non_colon_space(trimmed, w_start)
          if w_end > w_start && w_end < len && cu_at(trimmed, w_end) == 0x3A {
            let ref_start = w_end + 1
            let ref_end = scan_non_colon_space(trimmed, ref_start)
            if ref_end > ref_start {
              let mut rest_start = ref_end
              while rest_start < len && is_js_space(cu_at(trimmed, rest_start)) {
                rest_start = rest_start + 1
              }
              if rest_start == len || rest_start > ref_end {
                let repo_raw = sub_str(trimmed, r_start, r_end)
                let wf_id = sub_str(trimmed, w_start, w_end)
                let ref_str = sub_str(trimmed, ref_start, ref_end)
                let (owner, repo) = match resolve_gh_repo_ref(repo_raw, conn) {
                  Some(r) => r
                  None => return make_terminal_plan("failed", "missing_github_repository")
                }
                if !is_valid_workflow_id(wf_id) {
                  return make_terminal_plan("failed", "invalid_github_workflow_id")
                }
                if !is_bounded_github_ref(ref_str) {
                  return make_terminal_plan("failed", "invalid_github_workflow_ref")
                }
                let input_text = js_trim(sub_str(trimmed, rest_start, len))
                let inputs = if input_text.length() > 0 {
                  match parse_github_workflow_inputs_obj(input_text) {
                    Some(m) => m
                    None => return make_terminal_plan("failed", "invalid_github_workflow_inputs")
                  }
                } else {
                  Map([])
                }
                let allowed_wfs = gh_actions_workflow_ids(conn)
                if !str_array_contains(allowed_wfs, wf_id) {
                  return make_terminal_plan("blocked", "github_workflow_not_allowed")
                }
                let out : Map[String, Json] = Map([])
                out["kind"] = Json::string("dispatch_workflow")
                out["repository"] = make_gh_repo_json(owner, repo)
                out["workflowId"] = Json::string(wf_id)
                out["ref"] = Json::string(ref_str)
                out["inputs"] = Json::object(inputs)
                return Json::object(out).stringify()
              }
            }
          }
        }
      }
      search = pos
    }
    return make_terminal_plan("failed", "invalid_github_workflow_dispatch")
  }

  let issue_ref_opt = extract_gh_issue_ref(body, conn)
  match issue_ref_opt {
    None =>
      if action == "subscribe" || action == "unsubscribe" {
        match extract_gh_repository_ref(body, conn) {
          Some((owner, repo)) => {
            let out : Map[String, Json] = Map([])
            out["kind"] = Json::string(
              if action == "subscribe" {
                "subscribe_repository"
              } else {
                "unsubscribe_repository"
              },
            )
            out["repository"] = make_gh_repo_json(owner, repo)
            return Json::object(out).stringify()
          }
          None => return make_terminal_plan("failed", "missing_github_issue_or_repository")
        }
      } else {
        return make_terminal_plan("failed", "missing_github_issue_url")
      }
    Some((owner, repo, issue_num)) => {
      let issue_ref_json = make_gh_issue_ref_json(owner, repo, issue_num)
      if action == "merge" {
        let out : Map[String, Json] = Map([])
        out["kind"] = Json::string("merge")
        out["issueRef"] = issue_ref_json
        j_set_opt_str(out, "method", extract_gh_merge_method(body))
        return Json::object(out).stringify()
      }
      if action == "review" {
        let (event_opt, review_body) = extract_gh_review_input(body)
        let event = match event_opt {
          Some(e) => e
          None => return make_terminal_plan("failed", "missing_github_review_event")
        }
        if (event == "REQUEST_CHANGES" || event == "COMMENT") && review_body is None {
          return make_terminal_plan("failed", "missing_github_review_body")
        }
        let out : Map[String, Json] = Map([])
        out["kind"] = Json::string("review")
        out["issueRef"] = issue_ref_json
        out["event"] = Json::string(event)
        j_set_opt_str(out, "body", review_body)
        return Json::object(out).stringify()
      }
      if action == "close_issue" || action == "reopen_issue" {
        let out : Map[String, Json] = Map([])
        out["kind"] = Json::string("update_issue_state")
        out["issueRef"] = issue_ref_json
        out["state"] = Json::string(if action == "close_issue" { "closed" } else { "open" })
        return Json::object(out).stringify()
      }
      if action == "comment" {
        let comment_body = extract_gh_comment_body(body)
        if js_trim(comment_body).length() == 0 {
          return make_terminal_plan("failed", "missing_github_comment_body")
        }
        let out : Map[String, Json] = Map([])
        out["kind"] = Json::string("comment")
        out["issueRef"] = issue_ref_json
        out["commentBody"] = Json::string(comment_body)
        return Json::object(out).stringify()
      }
      if action == "unsubscribe" {
        let out : Map[String, Json] = Map([])
        out["kind"] = Json::string("unsubscribe_issue")
        out["issueRef"] = issue_ref_json
        return Json::object(out).stringify()
      }
      let out : Map[String, Json] = Map([])
      out["kind"] = Json::string("fetch_issue")
      out["issueRef"] = issue_ref_json
      out["resultType"] = Json::string(
        if action == "subscribe" {
          "github_subscribe_issue"
        } else if action == "issue_to_thread" {
          "github_issue_to_thread"
        } else {
          "github_issue_to_channel"
        },
      )
      Json::object(out).stringify()
    }
  }
}

///|
#export_name("githubConnectionInstallationIds")
pub fn github_connection_installation_ids(
  metadata_json : String,
) -> FixedArray[String] {
  let ids : Array[String] = []
  let meta = match parse_json_obj_opt(metadata_json) {
    Some(m) => m
    None => return fixed_str_array(ids)
  }
  let push_id = fn(val : Json) -> Unit {
    match j_str(val) {
      Some(raw) => {
        let id = js_trim(raw)
        if id.length() > 0 && id.length() <= 80 && !str_array_contains(ids, id) {
          ids.push(id)
        }
      }
      None => ()
    }
  }
  match j_get_arr(meta, "installationIds") {
    Some(arr) =>
      for item in arr {
        push_id(item)
        if ids.length() >= 32 {
          break
        }
      }
    None => ()
  }
  if ids.length() < 32 {
    match meta.get("installationId") {
      Some(v) => push_id(v)
      None => ()
    }
  }
  fixed_str_array(ids)
}

///|
#export_name("githubConnectionHasInstallation")
pub fn github_connection_has_installation(
  metadata_json : String,
  installation_id : String,
) -> Bool {
  let needle = js_trim(installation_id)
  if needle.length() == 0 {
    return false
  }
  let ids = github_connection_installation_ids(metadata_json)
  for id in ids {
    if id == needle {
      return true
    }
  }
  false
}

///|
#export_name("githubInstallationCapabilities")
pub fn github_installation_capabilities(
  payload_json : String,
) -> FixedArray[String] {
  let out : Array[String] = []
  let payload = match parse_json_obj_opt(payload_json) {
    Some(m) => m
    None => return fixed_str_array(out)
  }
  let perms = match j_get_obj(payload, "permissions") {
    Some(m) => m
    None => return fixed_str_array(out)
  }
  let rules : Array[(String, String, String)] = [
    ("metadata", "read", "github.metadata.read"),
    ("contents", "read", "github.contents.read"),
    ("contents", "write", "github.contents.write"),
    ("issues", "read", "github.issues.read"),
    ("issues", "write", "github.issues.write"),
    ("pull_requests", "read", "github.pull_requests.read"),
    ("pull_requests", "write", "github.pull_requests.write"),
    ("checks", "read", "github.checks.read"),
    ("checks", "write", "github.checks.write"),
    ("security_events", "read", "github.code_scanning.read"),
    ("actions", "read", "github.actions.read"),
    ("actions", "write", "github.actions.write"),
    ("workflows", "write", "github.workflows.write"),
  ]
  for rule in rules {
    let (key, level, cap) = rule
    let actual = j_get_str(perms, key).unwrap_or("")
    if actual == "write" || (level == "read" && actual == "read") {
      out.push(cap)
    }
  }
  fixed_str_array(out)
}

///|
#export_name("githubAuthHasCapability")
pub fn github_auth_has_capability(
  auth_caps : FixedArray[String],
  conn_caps : FixedArray[String],
  conn_scopes : FixedArray[String],
  capability : String,
) -> Bool {
  for c in auth_caps {
    if c == capability {
      return true
    }
  }
  if capability == "github.actions.write" {
    return false
  }
  if conn_caps.length() > 0 {
    for c in conn_caps {
      if c == capability {
        return true
      }
    }
    return false
  }
  let legacy_scope = if capability == "github.metadata.read" {
    "metadata:read"
  } else if capability == "github.issues.read" {
    "issues:read"
  } else if capability == "github.issues.write" {
    "issues:write"
  } else if capability == "github.pull_requests.read" {
    "pull_requests:read"
  } else if capability == "github.pull_requests.write" {
    "pull_requests:write"
  } else if capability == "github.checks.read" {
    "checks:read"
  } else {
    ""
  }
  if legacy_scope.length() == 0 {
    return false
  }
  for s in conn_scopes {
    if s == legacy_scope {
      return true
    }
  }
  false
}

///|
#export_name("githubConnectorTerminalFailureJson")
pub fn github_connector_terminal_failure_json(
  error_message : String,
  has_error : Bool,
  has_repo : Bool,
  repo_owner : String,
  repo_name : String,
) -> String {
  let is_api_err = fn(msg : String) -> Bool {
    if !starts_with_str(msg, "github_api_") || msg.length() <= 11 {
      return false
    }
    for i = 11; i < msg.length(); i = i + 1 {
      if !is_ascii_digit(cu_at(msg, i)) {
        return false
      }
    }
    true
  }
  let reason = if has_error &&
    (
      starts_with_str(error_message, "missing_capabilities:") ||
      is_api_err(error_message) ||
      starts_with_str(error_message, "github_")
    ) {
    error_message
  } else {
    "github_issue_fetch_failed"
  }
  let out : Map[String, Json] = Map([])
  out["type"] = Json::string("terminal")
  out["status"] = Json::string(
    if starts_with_str(reason, "missing_capabilities:") {
      "blocked"
    } else {
      "failed"
    },
  )
  out["reason"] = Json::string(reason)
  if has_repo {
    let r : Map[String, Json] = Map([])
    r["owner"] = Json::string(repo_owner)
    r["repo"] = Json::string(repo_name)
    out["repository"] = Json::object(r)
  }
  Json::object(out).stringify()
}

///|
#export_name("isGitHubRateLimited")
pub fn is_github_rate_limited(
  ratelimit_remaining : String,
  has_retry_after : Bool,
  body_text : String,
) -> Bool {
  if ratelimit_remaining == "0" || has_retry_after {
    return true
  }
  let slice = to_ascii_lower(sub_str(body_text, 0, 2048))
  let mut search = 0
  while search < slice.length() {
    let idx = index_of_str_from(slice, "rate limit", search)
    if idx < 0 {
      return false
    }
    if is_word_boundary(slice, idx) && is_word_boundary(slice, idx + 10) {
      return true
    }
    search = idx + 10
  }
  false
}

///|
#export_name("classifyGitHubFileAuthError")
pub fn classify_github_file_auth_error(error_message : String) -> String {
  if error_message == "github_installation_missing" ||
    error_message == "github_repository_not_installed" ||
    error_message == "github_installation_not_linked_to_space" ||
    starts_with_str(error_message, "missing_capabilities:") {
    "github_repository_not_covered"
  } else {
    "github_read_failed"
  }
}

///|
#export_name("buildGitHubInstallUrlPlanJson")
pub fn build_github_install_url_plan_json(
  app_slug : String,
  state : String,
  mode : String,
  installation_id : String,
) -> String {
  let slug = js_trim(app_slug)
  let st = js_trim(state)
  let out : Map[String, Json] = Map([])
  if slug.length() == 0 || st.length() == 0 {
    out["ok"] = Json::boolean(false)
    out["error"] = Json::string("github_install_url_invalid")
    return Json::object(out).stringify()
  }
  let inst = js_trim(installation_id)
  let resolved_mode = if mode == "manage" || mode == "add" || mode == "install" {
    mode
  } else if inst.length() > 0 {
    "manage"
  } else {
    "install"
  }
  let base_url = "https://github.com/apps/" +
    encode_uri_component(slug) +
    "/installations/new?state=" +
    encode_uri_component(st)
  out["ok"] = Json::boolean(true)
  out["baseUrl"] = Json::string(base_url)
  out["mode"] = Json::string(resolved_mode)
  out["needsTargetLookup"] = Json::boolean(
    resolved_mode == "manage" && inst.length() > 0,
  )
  out["installationId"] = Json::string(inst)
  Json::object(out).stringify()
}

///|
#export_name("buildSpaceLaunchRepoCacheKeyUrl")
pub fn build_space_launch_repo_cache_key_url(
  hub_url : String,
  connection_id : String,
  metadata_json : String,
  github_links_json : String,
  version : Int,
) -> String? {
  let ids = github_connection_installation_ids(metadata_json)
  if ids.length() == 0 {
    return None
  }
  let raw_hub = js_trim(hub_url)
  let origin = if starts_with_str(raw_hub, "https://") ||
    starts_with_str(raw_hub, "http://") {
    let scheme_end = index_of_str(raw_hub, "://") + 3
    let mut end = scheme_end
    while end < raw_hub.length() {
      let cu = cu_at(raw_hub, end)
      if cu == 0x2F || cu == 0x3F || cu == 0x23 {
        break
      }
      end = end + 1
    }
    if end > scheme_end {
      sub_str(raw_hub, 0, end)
    } else {
      "https://xmatrix-hub.xmatrix.sh"
    }
  } else {
    "https://xmatrix-hub.xmatrix.sh"
  }
  let linkers : Array[String] = []
  match parse_json_opt(github_links_json) {
    Some(Array(items)) =>
      for item in items {
        match j_obj(item) {
          Some(m) =>
            match (j_get_str(m, "installationId"), j_get_num(m, "githubUserId")) {
              (Some(iid), Some(uid)) =>
                linkers.push(iid + "=" + uid.to_int64().to_string())
              _ => ()
            }
          None => ()
        }
      }
    _ => ()
  }
  linkers.sort_by(js_str_cmp)
  let id_list : Array[String] = []
  for id in ids {
    id_list.push(id)
  }
  Some(
    origin +
    "/__internal/launch-target-repositories/" +
    encode_uri_component(connection_id) +
    "/" +
    encode_uri_component(join_strings(id_list, ",")) +
    "/" +
    encode_uri_component(join_strings(linkers, ",")) +
    "/" +
    version.to_string(),
  )
}

///|
#export_name("normalizeGitHubInstallationAccountJson")
pub fn normalize_github_installation_account_json(
  payload_json : String,
) -> String? {
  let inst = match parse_json_obj_opt(payload_json) {
    Some(m) => m
    None => return None
  }
  let id = match j_get_num(inst, "id") {
    Some(n) if !n.is_nan() && !n.is_inf() => n
    _ => return None
  }
  let acct = match j_get_obj(inst, "account") {
    Some(m) => m
    None => return None
  }
  let login = match j_get_nonempty_str(acct, "login") {
    Some(s) => s
    None =>
      match j_get_nonempty_str(acct, "slug") {
        Some(s) => s
        None =>
          match j_get_nonempty_str(acct, "name") {
            Some(s) => s
            None => return None
          }
      }
  }
  let out : Map[String, Json] = Map([])
  out["installationId"] = Json::string(id.to_int64().to_string())
  out["login"] = Json::string(sub_str(login, 0, 160))
  out["type"] = Json::string(
    sub_str(j_get_nonempty_str(acct, "type").unwrap_or("User"), 0, 40),
  )
  match j_get_nonempty_str(acct, "avatar_url") {
    Some(u) if starts_with_str(u, "https://") => out["avatarUrl"] = Json::string(u)
    _ => ()
  }
  j_set_opt_str(out, "repositorySelection", j_get_nonempty_str(inst, "repository_selection"))
  Some(Json::object(out).stringify())
}

///|
fn gh_user_login(val : Json?) -> String? {
  match val {
    Some(Object(m)) => j_get_nonempty_str(m, "login")
    _ => None
  }
}

///|
fn gh_issue_labels(val : Json?) -> Array[String] {
  let out : Array[String] = []
  match val {
    Some(Array(items)) =>
      for item in items {
        let name = match item {
          String(s) => js_trim(s)
          Object(m) => j_get_nonempty_str(m, "name").unwrap_or("")
          _ => ""
        }
        if name.length() > 0 {
          out.push(name)
          if out.length() >= 20 {
            break
          }
        }
      }
    _ => ()
  }
  out
}

///|
#export_name("normalizeGitHubIssueSnapshotJson")
pub fn normalize_github_issue_snapshot_json(
  ref_json : String,
  issue_json : String,
  pull_json : String,
  files_json : String,
  comments_json : String,
) -> String {
  let ref_obj = parse_json_obj_opt(ref_json).unwrap_or(Map([]))
  let owner = j_get_str(ref_obj, "owner").unwrap_or("")
  let repo = j_get_str(ref_obj, "repo").unwrap_or("")
  let issue_num = j_get_num(ref_obj, "issueNumber").unwrap_or(0.0)
  let ref_url = j_get_str(ref_obj, "htmlUrl").unwrap_or("")
  let issue_obj = parse_json_obj_opt(issue_json).unwrap_or(Map([]))
  let is_pr = match j_get_obj(issue_obj, "pull_request") {
    Some(m) => m.length() > 0
    None => false
  }
  let mut pr_html_url : String? = None
  let pr_obj_out : Json? = if is_pr {
    let pull = parse_json_obj_opt(pull_json).unwrap_or(Map([]))
    pr_html_url = j_get_nonempty_str(pull, "html_url")
    let base = j_get_obj(pull, "base").unwrap_or(Map([]))
    let head = j_get_obj(pull, "head").unwrap_or(Map([]))
    let files_out : Array[Json] = []
    match parse_json_opt(files_json) {
      Some(Array(items)) => {
        let limit = if items.length() < 20 { items.length() } else { 20 }
        for i = 0; i < limit; i = i + 1 {
          let f = j_obj(items[i]).unwrap_or(Map([]))
          let fm : Map[String, Json] = Map([])
          fm["filename"] = Json::string(
            j_get_nonempty_str(f, "filename").unwrap_or("(unknown file)"),
          )
          j_set_opt_str(fm, "status", j_get_nonempty_str(f, "status"))
          j_set_opt_num(fm, "additions", j_get_num(f, "additions"))
          j_set_opt_num(fm, "deletions", j_get_num(f, "deletions"))
          j_set_opt_num(fm, "changes", j_get_num(f, "changes"))
          j_set_opt_str(fm, "blobUrl", j_get_nonempty_str(f, "blob_url"))
          files_out.push(Json::object(fm))
        }
      }
      _ => ()
    }
    let pm : Map[String, Json] = Map([])
    j_set_opt_str(pm, "htmlUrl", pr_html_url)
    j_set_opt_str(pm, "baseRef", j_get_nonempty_str(base, "ref"))
    j_set_opt_str(pm, "baseSha", j_get_nonempty_str(base, "sha"))
    j_set_opt_str(pm, "headRef", j_get_nonempty_str(head, "ref"))
    j_set_opt_str(pm, "headSha", j_get_nonempty_str(head, "sha"))
    j_set_opt_bool(pm, "draft", j_get_bool(pull, "draft"))
    j_set_opt_bool(pm, "merged", j_get_bool(pull, "merged"))
    j_set_opt_bool(pm, "mergeable", j_get_bool(pull, "mergeable"))
    j_set_opt_num(pm, "additions", j_get_num(pull, "additions"))
    j_set_opt_num(pm, "deletions", j_get_num(pull, "deletions"))
    j_set_opt_num(pm, "changedFiles", j_get_num(pull, "changed_files"))
    j_set_opt_num(pm, "commits", j_get_num(pull, "commits"))
    pm["files"] = Json::array(files_out)
    Some(Json::object(pm))
  } else {
    None
  }
  let comments_out : Array[Json] = []
  match parse_json_opt(comments_json) {
    Some(Array(items)) =>
      for item in items {
        let c = j_obj(item).unwrap_or(Map([]))
        let cm : Map[String, Json] = Map([])
        j_set_opt_str(cm, "author", gh_user_login(c.get("user")))
        j_set_opt_str(cm, "body", j_get_nonempty_str(c, "body"))
        j_set_opt_str(cm, "htmlUrl", j_get_nonempty_str(c, "html_url"))
        j_set_opt_str(cm, "createdAt", j_get_nonempty_str(c, "created_at"))
        comments_out.push(Json::object(cm))
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out["ref"] = Json::object(ref_obj)
  out["kind"] = Json::string(if is_pr { "pull_request" } else { "issue" })
  out["title"] = Json::string(
    j_get_nonempty_str(issue_obj, "title").unwrap_or(
      owner + "/" + repo + "#" + issue_num.to_int64().to_string(),
    ),
  )
  out["state"] = Json::string(
    j_get_nonempty_str(issue_obj, "state").unwrap_or("unknown"),
  )
  j_set_opt_str(out, "author", gh_user_login(issue_obj.get("user")))
  j_set_opt_str(out, "body", j_get_nonempty_str(issue_obj, "body"))
  out["htmlUrl"] = Json::string(
    match pr_html_url {
      Some(u) => u
      None => j_get_nonempty_str(issue_obj, "html_url").unwrap_or(ref_url)
    },
  )
  out["labels"] = j_str_array(gh_issue_labels(issue_obj.get("labels")))
  match pr_obj_out {
    Some(p) => out["pullRequest"] = p
    None => ()
  }
  out["comments"] = Json::array(comments_out)
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubCreatedIssueJson")
pub fn normalize_github_created_issue_json(
  owner : String,
  repo : String,
  fallback_title : String,
  payload_json : String,
) -> String {
  let issue_obj = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  let num = match j_get_num(issue_obj, "number") {
    Some(n) if n > 0.0 && n == n.floor() => n
    _ => {
      out["error"] = Json::string("github_issue_create_missing_number")
      return Json::object(out).stringify()
    }
  }
  let ref_json = make_gh_issue_ref_json(owner, repo, num)
  let html_fallback = "https://github.com/" +
    owner +
    "/" +
    repo +
    "/issues/" +
    num.to_int64().to_string()
  let issue : Map[String, Json] = Map([])
  issue["ref"] = ref_json
  issue["kind"] = Json::string("issue")
  issue["title"] = Json::string(
    j_get_nonempty_str(issue_obj, "title").unwrap_or(fallback_title),
  )
  issue["state"] = Json::string(
    j_get_nonempty_str(issue_obj, "state").unwrap_or("open"),
  )
  j_set_opt_str(issue, "author", gh_user_login(issue_obj.get("user")))
  j_set_opt_str(issue, "body", j_get_nonempty_str(issue_obj, "body"))
  issue["htmlUrl"] = Json::string(
    j_get_nonempty_str(issue_obj, "html_url").unwrap_or(html_fallback),
  )
  issue["labels"] = j_str_array(gh_issue_labels(issue_obj.get("labels")))
  issue["comments"] = Json::array([])
  out["issue"] = Json::object(issue)
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubUpdatedIssueJson")
pub fn normalize_github_updated_issue_json(
  fetched_issue_json : String,
  target_state : String,
  payload_json : String,
) -> String {
  let fetched = parse_json_obj_opt(fetched_issue_json).unwrap_or(Map([]))
  let patch = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  for k, v in fetched {
    out[k] = v
  }
  out["state"] = Json::string(
    j_get_nonempty_str(patch, "state").unwrap_or(target_state),
  )
  match j_get_nonempty_str(patch, "title") {
    Some(s) => out["title"] = Json::string(s)
    None => ()
  }
  match j_get_nonempty_str(patch, "body") {
    Some(s) => out["body"] = Json::string(s)
    None => ()
  }
  match j_get_nonempty_str(patch, "html_url") {
    Some(s) => out["htmlUrl"] = Json::string(s)
    None => ()
  }
  out["labels"] = j_str_array(gh_issue_labels(patch.get("labels")))
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubCommentJson")
pub fn normalize_github_comment_json(payload_json : String) -> String {
  let c = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  j_set_opt_str(out, "author", gh_user_login(c.get("user")))
  j_set_opt_str(out, "body", j_get_nonempty_str(c, "body"))
  j_set_opt_str(out, "htmlUrl", j_get_nonempty_str(c, "html_url"))
  j_set_opt_str(out, "createdAt", j_get_nonempty_str(c, "created_at"))
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubReviewJson")
pub fn normalize_github_review_json(payload_json : String) -> String {
  let r = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  j_set_opt_str(out, "author", gh_user_login(r.get("user")))
  j_set_opt_str(out, "body", j_get_nonempty_str(r, "body"))
  j_set_opt_str(out, "htmlUrl", j_get_nonempty_str(r, "html_url"))
  j_set_opt_str(out, "submittedAt", j_get_nonempty_str(r, "submitted_at"))
  j_set_opt_str(out, "state", j_get_nonempty_str(r, "state"))
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubMergeJson")
pub fn normalize_github_merge_json(
  fetched_issue_json : String,
  merge_method : String,
  payload_json : String,
) -> String {
  let payload = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let merged = j_get_bool(payload, "merged").unwrap_or(false)
  let msg = j_get_nonempty_str(payload, "message")
  let out : Map[String, Json] = Map([])
  if !merged {
    let err = match msg {
      Some(m) => "github_pull_request_not_merged:" + m
      None => "github_pull_request_not_merged"
    }
    out["error"] = Json::string(err)
    return Json::object(out).stringify()
  }
  let fetched = parse_json_obj_opt(fetched_issue_json).unwrap_or(Map([]))
  let issue : Map[String, Json] = Map([])
  for k, v in fetched {
    issue[k] = v
  }
  issue["state"] = Json::string("closed")
  match j_get_obj(fetched, "pullRequest") {
    Some(pr) => {
      let next_pr : Map[String, Json] = Map([])
      for k, v in pr {
        next_pr[k] = v
      }
      next_pr["merged"] = Json::boolean(true)
      issue["pullRequest"] = Json::object(next_pr)
    }
    None => ()
  }
  let merge : Map[String, Json] = Map([])
  merge["merged"] = Json::boolean(true)
  j_set_opt_str(merge, "sha", j_get_nonempty_str(payload, "sha"))
  j_set_opt_str(merge, "message", msg)
  if merge_method.length() > 0 {
    merge["method"] = Json::string(merge_method)
  }
  out["issue"] = Json::object(issue)
  out["merge"] = Json::object(merge)
  Json::object(out).stringify()
}

///|
#export_name("normalizeGitHubPullRequestForReviewJson")
pub fn normalize_github_pull_request_for_review_json(
  pr_number : Int,
  pull_json : String,
  files_json : String,
  checks_json : String,
  open_prs_json : String,
  repository_public : Bool,
) -> String {
  let pull = parse_json_obj_opt(pull_json).unwrap_or(Map([]))
  let head = j_get_obj(pull, "head").unwrap_or(Map([]))
  let head_sha = j_get_nonempty_str(head, "sha").unwrap_or("")
  let mut budget = 60000
  let files_out : Array[Json] = []
  match parse_json_opt(files_json) {
    Some(Array(items)) =>
      for item in items {
        let f = j_obj(item).unwrap_or(Map([]))
        let raw_patch = j_get_nonempty_str(f, "patch").unwrap_or("")
        let take = if budget > 0 { sub_str(raw_patch, 0, budget) } else { "" }
        budget = budget - take.length()
        let fm : Map[String, Json] = Map([])
        fm["filename"] = Json::string(j_get_nonempty_str(f, "filename").unwrap_or(""))
        fm["status"] = Json::string(j_get_nonempty_str(f, "status").unwrap_or(""))
        fm["additions"] = Json::number(j_get_num(f, "additions").unwrap_or(0.0))
        fm["deletions"] = Json::number(j_get_num(f, "deletions").unwrap_or(0.0))
        fm["patch"] = Json::string(take)
        files_out.push(Json::object(fm))
      }
    _ => ()
  }
  let checks_out : Array[Json] = []
  let checks_obj = parse_json_obj_opt(checks_json).unwrap_or(Map([]))
  match j_get_arr(checks_obj, "check_runs") {
    Some(runs) =>
      for item in runs {
        let r = j_obj(item).unwrap_or(Map([]))
        let name = j_get_nonempty_str(r, "name").unwrap_or("")
        if starts_with_str(name, "xmatrix/") {
          continue
        }
        let cm : Map[String, Json] = Map([])
        cm["name"] = Json::string(name)
        cm["status"] = Json::string(j_get_nonempty_str(r, "status").unwrap_or(""))
        cm["conclusion"] = match j_get_nonempty_str(r, "conclusion") {
          Some(s) => Json::string(s)
          None => Json::null()
        }
        checks_out.push(Json::object(cm))
      }
    None => ()
  }
  let open_out : Array[Json] = []
  match parse_json_opt(open_prs_json) {
    Some(Array(items)) =>
      for item in items {
        let p = j_obj(item).unwrap_or(Map([]))
        let num = j_get_num(p, "number").unwrap_or(0.0)
        if num == pr_number.to_double() {
          continue
        }
        let pm : Map[String, Json] = Map([])
        pm["number"] = Json::number(num)
        pm["title"] = Json::string(j_get_nonempty_str(p, "title").unwrap_or(""))
        pm["url"] = Json::string(j_get_nonempty_str(p, "html_url").unwrap_or(""))
        open_out.push(Json::object(pm))
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out["number"] = Json::number(pr_number.to_double())
  out["title"] = Json::string(j_get_nonempty_str(pull, "title").unwrap_or(""))
  out["body"] = Json::string(j_get_nonempty_str(pull, "body").unwrap_or(""))
  out["draft"] = Json::boolean(j_get_bool(pull, "draft").unwrap_or(false))
  out["headSha"] = Json::string(head_sha)
  out["repositoryPublic"] = Json::boolean(repository_public)
  out["author"] = Json::string(gh_user_login(pull.get("user")).unwrap_or(""))
  out["files"] = Json::array(files_out)
  out["checks"] = Json::array(checks_out)
  out["openPullRequests"] = Json::array(open_out)
  Json::object(out).stringify()
}

///|
fn build_workflow_run_state_map(run : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  out["status"] = Json::string(j_get_nonempty_str(run, "status").unwrap_or(""))
  out["conclusion"] = Json::string(j_get_nonempty_str(run, "conclusion").unwrap_or(""))
  let name = match j_get_nonempty_str(run, "display_title") {
    Some(s) => s
    None => j_get_nonempty_str(run, "name").unwrap_or("")
  }
  out["name"] = Json::string(name)
  out["runNumber"] = Json::number(j_get_num(run, "run_number").unwrap_or(0.0))
  match j_get_num(run, "run_attempt") {
    Some(a) if a > 1.0 && a == a.floor() => out["attempt"] = Json::number(a)
    _ => ()
  }
  out["url"] = Json::string(j_get_nonempty_str(run, "html_url").unwrap_or(""))
  j_set_opt_str(out, "headSha", j_get_nonempty_str(run, "head_sha"))
  j_set_opt_str(out, "headBranch", j_get_nonempty_str(run, "head_branch"))
  j_set_opt_str(out, "event", j_get_nonempty_str(run, "event"))
  let prs : Array[Json] = []
  match j_get_arr(run, "pull_requests") {
    Some(items) =>
      for item in items {
        match j_obj(item) {
          Some(m) =>
            match j_get_num(m, "number") {
              Some(n) if n > 0.0 && n == n.floor() => prs.push(Json::number(n))
              _ => ()
            }
          None => ()
        }
      }
    None => ()
  }
  if prs.length() > 0 {
    out["pullRequestNumbers"] = Json::array(prs)
  }
  let started = match j_get_nonempty_str(run, "run_started_at") {
    Some(s) => Some(s)
    None => j_get_nonempty_str(run, "created_at")
  }
  j_set_opt_str(out, "startedAt", started)
  out
}

///|
#export_name("normalizeGitHubWorkflowRunJson")
pub fn normalize_github_workflow_run_json(payload_json : String) -> String {
  let run = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  Json::object(build_workflow_run_state_map(run)).stringify()
}

///|
#export_name("normalizeGitHubWorkflowRunsListJson")
pub fn normalize_github_workflow_runs_list_json(payload_json : String) -> String {
  let listed = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Array[Json] = []
  match j_get_arr(listed, "workflow_runs") {
    Some(runs) =>
      for item in runs {
        let run = j_obj(item).unwrap_or(Map([]))
        match j_get_num(run, "id") {
          Some(id) if id > 0.0 && id == id.floor() => {
            let m = build_workflow_run_state_map(run)
            m["id"] = Json::number(id)
            out.push(Json::object(m))
          }
          _ => ()
        }
      }
    None => ()
  }
  Json::array(out).stringify()
}

///|
fn is_failed_check_conclusion(c : String) -> Bool {
  c == "failure" ||
  c == "timed_out" ||
  c == "cancelled" ||
  c == "action_required" ||
  c == "startup_failure"
}

///|
fn is_passed_check_conclusion(c : String) -> Bool {
  c == "success" || c == "neutral" || c == "skipped"
}

///|
#export_name("evaluateGitHubCommitCheckSuitesJson")
pub fn evaluate_github_commit_check_suites_json(
  head_sha : String,
  pull_json : String,
  suites_json : String,
) -> String {
  let pending = fn() -> String {
    let m : Map[String, Json] = Map([])
    m["state"] = Json::string("pending")
    Json::object(m).stringify()
  }
  let pull = parse_json_obj_opt(pull_json).unwrap_or(Map([]))
  let pull_head = j_get_obj(pull, "head").unwrap_or(Map([]))
  if j_get_str(pull_head, "sha").unwrap_or("") != head_sha {
    return pending()
  }
  let suite_res = parse_json_obj_opt(suites_json).unwrap_or(Map([]))
  let suites = match j_get_arr(suite_res, "check_suites") {
    Some(a) => a
    None => return pending()
  }
  if j_get_num(suite_res, "total_count").unwrap_or(-1.0) != suites.length().to_double() {
    return pending()
  }
  let mut settled_at = ""
  let failed : Array[Json] = []
  let lookup_suites : Array[Json] = []
  for item in suites {
    let suite = j_obj(item).unwrap_or(Map([]))
    let runs_count = j_get_num(suite, "latest_check_runs_count").unwrap_or(0.0)
    let app_slug = match j_get_obj(suite, "app") {
      Some(a) => j_get_str(a, "slug").unwrap_or("")
      None => ""
    }
    if runs_count == 0.0 && app_slug != "github-actions" {
      continue
    }
    if j_get_str(suite, "status").unwrap_or("") != "completed" {
      return pending()
    }
    let conclusion = j_get_nonempty_str(suite, "conclusion").unwrap_or("")
    if runs_count == 0.0 && is_failed_check_conclusion(conclusion) {
      let html_url = j_get_nonempty_str(suite, "html_url")
      match j_get_num(suite, "id") {
        Some(sid) if sid > 0.0 && sid == sid.floor() => {
          let lm : Map[String, Json] = Map([])
          lm["suiteId"] = Json::number(sid)
          j_set_opt_str(lm, "fallbackUrl", html_url)
          lookup_suites.push(Json::object(lm))
        }
        _ => {
          let fm : Map[String, Json] = Map([])
          fm["name"] = Json::string("GitHub Actions")
          j_set_opt_str(fm, "url", html_url)
          failed.push(Json::object(fm))
        }
      }
    }
    let updated = j_get_nonempty_str(suite, "updated_at").unwrap_or("")
    if js_str_cmp(updated, settled_at) > 0 {
      settled_at = updated
    }
  }
  let out : Map[String, Json] = Map([])
  out["state"] = Json::string("ready")
  out["settledAt"] = Json::string(settled_at)
  out["failed"] = Json::array(failed)
  out["lookupSuites"] = Json::array(lookup_suites)
  Json::object(out).stringify()
}

///|
#export_name("evaluateGitHubCommitCheckVerdictJson")
pub fn evaluate_github_commit_check_verdict_json(
  suite_eval_json : String,
  suite_runs_by_id_json : String,
  runs_json : String,
) -> String {
  let pending = fn() -> String {
    let m : Map[String, Json] = Map([])
    m["state"] = Json::string("pending")
    Json::object(m).stringify()
  }
  let se = parse_json_obj_opt(suite_eval_json).unwrap_or(Map([]))
  let settled_at = j_get_str(se, "settledAt").unwrap_or("")
  let failed : Array[Json] = []
  match j_get_arr(se, "failed") {
    Some(arr) =>
      for item in arr {
        failed.push(item)
      }
    None => ()
  }
  let runs_by_id = parse_json_obj_opt(suite_runs_by_id_json).unwrap_or(Map([]))
  match j_get_arr(se, "lookupSuites") {
    Some(lookups) =>
      for item in lookups {
        let lm = j_obj(item).unwrap_or(Map([]))
        let sid = j_get_num(lm, "suiteId").unwrap_or(0.0).to_int64().to_string()
        let mut fail_name = "GitHub Actions"
        let mut fail_url = j_get_nonempty_str(lm, "fallbackUrl")
        let mut ignore = false
        match j_get_obj(runs_by_id, sid) {
          Some(sr_obj) =>
            match j_get_arr(sr_obj, "workflow_runs") {
              Some(wfs) if wfs.length() > 0 => {
                let mut all_prt = true
                for wf in wfs {
                  let wfm = j_obj(wf).unwrap_or(Map([]))
                  if j_get_nonempty_str(wfm, "event").unwrap_or("") != "pull_request_target" {
                    all_prt = false
                    break
                  }
                }
                if all_prt {
                  ignore = true
                } else {
                  let first = j_obj(wfs[0]).unwrap_or(Map([]))
                  match j_get_nonempty_str(first, "name") {
                    Some(n) => fail_name = n
                    None => ()
                  }
                  match j_get_nonempty_str(first, "html_url") {
                    Some(u) => fail_url = Some(u)
                    None => ()
                  }
                }
              }
              _ => ()
            }
          None => ()
        }
        if !ignore {
          let fm : Map[String, Json] = Map([])
          fm["name"] = Json::string(fail_name)
          j_set_opt_str(fm, "url", fail_url)
          failed.push(Json::object(fm))
        }
      }
    None => ()
  }
  let run_res = parse_json_obj_opt(runs_json).unwrap_or(Map([]))
  let runs = match j_get_arr(run_res, "check_runs") {
    Some(a) => a
    None => return pending()
  }
  if j_get_num(run_res, "total_count").unwrap_or(-1.0) != runs.length().to_double() ||
    runs.length() == 0 ||
    settled_at.length() == 0 {
    return pending()
  }
  let mut has_success = false
  for item in runs {
    let r = j_obj(item).unwrap_or(Map([]))
    if j_get_str(r, "status").unwrap_or("") != "completed" {
      return pending()
    }
    let conclusion = j_get_nonempty_str(r, "conclusion").unwrap_or("")
    if conclusion == "success" {
      has_success = true
    }
    if is_passed_check_conclusion(conclusion) {
      continue
    }
    if !is_failed_check_conclusion(conclusion) {
      return pending()
    }
    let fm : Map[String, Json] = Map([])
    fm["name"] = Json::string(j_get_nonempty_str(r, "name").unwrap_or("check"))
    j_set_opt_str(fm, "url", j_get_nonempty_str(r, "html_url"))
    failed.push(Json::object(fm))
  }
  if failed.length() == 0 && !has_success {
    return pending()
  }
  let out : Map[String, Json] = Map([])
  out["state"] = Json::string(if failed.length() > 0 { "failed" } else { "passed" })
  out["failed"] = Json::array(failed)
  out["settledAt"] = Json::string(settled_at)
  Json::object(out).stringify()
}

///|
fn is_ignored_import_path(p : String) -> Bool {
  starts_with_str(p, "node_modules/") ||
  starts_with_str(p, "vendor/") ||
  starts_with_str(p, ".github/") ||
  index_of_str(p, "/node_modules/") >= 0 ||
  index_of_str(p, "/vendor/") >= 0 ||
  index_of_str(p, "/.github/") >= 0
}

///|
#export_name("selectGitHubImportMarkdownPaths")
pub fn select_github_import_markdown_paths(
  tree_json : String,
  readme_path : String,
) -> FixedArray[String] {
  let tree_obj = parse_json_obj_opt(tree_json).unwrap_or(Map([]))
  let paths : Array[String] = []
  match j_get_arr(tree_obj, "tree") {
    Some(entries) =>
      for entry in entries {
        let e = j_obj(entry).unwrap_or(Map([]))
        if j_get_str(e, "type").unwrap_or("") != "blob" {
          continue
        }
        let p = j_get_nonempty_str(e, "path").unwrap_or("")
        let lp = to_ascii_lower(p)
        if (ends_with_str(lp, ".md") || ends_with_str(lp, ".mdx")) &&
          p != readme_path &&
          !is_ignored_import_path(p) {
          paths.push(p)
        }
      }
    None => ()
  }
  paths.sort_by(fn(a, b) {
    let da = split_by_cu(a, 0x2F).length()
    let db = split_by_cu(b, 0x2F).length()
    if da != db { da - db } else { ascii_case_cmp(a, b) }
  })
  let limit = if paths.length() < 40 { paths.length() } else { 40 }
  FixedArray::makei(limit, fn(i) { paths[i] })
}

///|
#export_name("normalizeGitHubImportOpenIssuesJson")
pub fn normalize_github_import_open_issues_json(issues_json : String) -> String {
  let out : Array[Json] = []
  match parse_json_opt(issues_json) {
    Some(Array(items)) =>
      for item in items {
        let issue = j_obj(item).unwrap_or(Map([]))
        let m : Map[String, Json] = Map([])
        m["number"] = Json::number(j_get_num(issue, "number").unwrap_or(0.0))
        m["title"] = Json::string(j_get_nonempty_str(issue, "title").unwrap_or(""))
        m["url"] = Json::string(j_get_nonempty_str(issue, "html_url").unwrap_or(""))
        m["pullRequest"] = Json::boolean(
          match issue.get("pull_request") {
            Some(Null) | None | Some(False) => false
            _ => true
          },
        )
        m["labels"] = j_str_array(gh_issue_labels(issue.get("labels")))
        m["excerpt"] = Json::string(
          sub_str(j_get_nonempty_str(issue, "body").unwrap_or(""), 0, 300),
        )
        out.push(Json::object(m))
      }
    _ => ()
  }
  Json::array(out).stringify()
}

///|
#export_name("normalizeGitHubInstallationReposPageJson")
pub fn normalize_github_installation_repos_page_json(
  payload_json : String,
) -> String {
  let payload = parse_json_obj_opt(payload_json).unwrap_or(Map([]))
  let out : Array[Json] = []
  let raw_count = match j_get_arr(payload, "repositories") {
    Some(items) => {
      for item in items {
        let repo = j_obj(item).unwrap_or(Map([]))
        let owner_obj = j_get_obj(repo, "owner").unwrap_or(Map([]))
        let owner = sub_str(j_get_nonempty_str(owner_obj, "login").unwrap_or(""), 0, 160)
        let name = sub_str(j_get_nonempty_str(repo, "name").unwrap_or(""), 0, 160)
        if owner.length() == 0 || name.length() == 0 {
          continue
        }
        let full_name = sub_str(
          j_get_nonempty_str(repo, "full_name").unwrap_or(owner + "/" + name),
          0,
          321,
        )
        let id = match j_get_num(repo, "id") {
          Some(n) => n.to_int64().to_string()
          None => to_ascii_lower(full_name)
        }
        let pushed_ms = match j_get_nonempty_str(repo, "pushed_at") {
          Some(ts) => parse_iso_ms(ts).unwrap_or(0.0)
          None => 0.0
        }
        let activity_ms = if pushed_ms != 0.0 {
          pushed_ms
        } else {
          match j_get_nonempty_str(repo, "updated_at") {
            Some(ts) => parse_iso_ms(ts).unwrap_or(0.0)
            None => 0.0
          }
        }
        let rm : Map[String, Json] = Map([])
        rm["id"] = Json::string(id)
        rm["owner"] = Json::string(owner)
        if j_get_str(owner_obj, "type").unwrap_or("") == "User" {
          match j_get_num(owner_obj, "id") {
            Some(uid) if uid > 0.0 && uid == uid.floor() =>
              rm["ownerUserId"] = Json::number(uid)
            _ => ()
          }
        }
        rm["name"] = Json::string(name)
        rm["private"] = Json::boolean(j_get_bool(repo, "private").unwrap_or(false))
        rm["archived"] = Json::boolean(j_get_bool(repo, "archived").unwrap_or(false))
        match j_get_nonempty_str(repo, "description") {
          Some(d) => rm["description"] = Json::string(sub_str(d, 0, 500))
          None => ()
        }
        rm["activityAtMs"] = Json::number(activity_ms)
        out.push(Json::object(rm))
      }
      items.length()
    }
    None => 0
  }
  let res : Map[String, Json] = Map([])
  res["rawCount"] = Json::number(raw_count.to_double())
  res["repositories"] = Json::array(out)
  Json::object(res).stringify()
}

///|
fn cmp_repo_objects(a : Map[String, Json], b : Map[String, Json]) -> Int {
  let ta = j_get_num(a, "activityAtMs").unwrap_or(0.0)
  let tb = j_get_num(b, "activityAtMs").unwrap_or(0.0)
  if ta != tb {
    return if tb > ta { 1 } else { -1 }
  }
  let fa = j_get_str(a, "owner").unwrap_or("") + "/" + j_get_str(a, "name").unwrap_or("")
  let fb = j_get_str(b, "owner").unwrap_or("") + "/" + j_get_str(b, "name").unwrap_or("")
  ascii_case_cmp(fa, fb)
}

///|
#export_name("projectGitHubRepositoriesJson")
pub fn project_github_repositories_json(
  repos_json : String,
  mode : String,
  parent : String,
) -> String {
  let repos : Array[Map[String, Json]] = []
  match parse_json_opt(repos_json) {
    Some(Array(items)) =>
      for item in items {
        match j_obj(item) {
          Some(m) =>
            if !j_get_bool(m, "archived").unwrap_or(false) {
              repos.push(m)
            }
          None => ()
        }
      }
    _ => ()
  }
  if mode == "github-organizations" {
    let owners : Map[String, String] = Map([])
    let keys : Array[String] = []
    for r in repos {
      let owner = j_get_str(r, "owner").unwrap_or("")
      let key = to_ascii_lower(owner)
      if !owners.contains(key) {
        owners[key] = owner
        keys.push(key)
      }
    }
    keys.sort_by(fn(a, b) {
      ascii_case_cmp(owners.get(a).unwrap_or(""), owners.get(b).unwrap_or(""))
    })
    let out : Array[Json] = []
    for k in keys {
      let owner = owners.get(k).unwrap_or("")
      let m : Map[String, Json] = Map([])
      m["id"] = Json::string(k)
      m["value"] = Json::string(owner)
      m["label"] = Json::string(owner)
      out.push(Json::object(m))
    }
    return Json::array(out).stringify()
  }
  if mode == "github-repositories" {
    let needle = to_ascii_lower(js_trim(parent))
    let matched : Array[Map[String, Json]] = []
    for r in repos {
      if to_ascii_lower(j_get_str(r, "owner").unwrap_or("")) == needle {
        matched.push(r)
      }
    }
    matched.sort_by(cmp_repo_objects)
    let out : Array[Json] = []
    for r in matched {
      let m : Map[String, Json] = Map([])
      m["id"] = Json::string(j_get_str(r, "id").unwrap_or(""))
      let name = j_get_str(r, "name").unwrap_or("")
      m["value"] = Json::string(name)
      m["label"] = Json::string(name)
      m["description"] = Json::string(
        if j_get_bool(r, "private").unwrap_or(false) {
          "Private repository"
        } else {
          "Repository"
        },
      )
      out.push(Json::object(m))
    }
    return Json::array(out).stringify()
  }
  repos.sort_by(cmp_repo_objects)
  let out : Array[Json] = []
  for r in repos {
    let m : Map[String, Json] = Map([])
    m["value"] = Json::string(
      j_get_str(r, "owner").unwrap_or("") + "/" + j_get_str(r, "name").unwrap_or(""),
    )
    m["private"] = Json::boolean(j_get_bool(r, "private").unwrap_or(false))
    j_set_opt_str(m, "description", j_get_nonempty_str(r, "description"))
    out.push(Json::object(m))
  }
  Json::array(out).stringify()
}

///|
#export_name("extractPemKeySpecJson")
pub fn extract_pem_key_spec_json(pem : String) -> String {
  let normalized = js_trim(replace_all_str(pem, "\\n", "\n"))
  let extract_body = fn(label : String) -> String? {
    let begin = "-----BEGIN " + label + "-----"
    let end_marker = "-----END " + label + "-----"
    let start = index_of_str(normalized, begin)
    if start < 0 {
      return None
    }
    let body_start = start + begin.length()
    let end = index_of_str_from(normalized, end_marker, body_start)
    if end <= body_start {
      return None
    }
    let sb = StringBuilder()
    for i = body_start; i < end; i = i + 1 {
      let cu = cu_at(normalized, i)
      if !is_js_space(cu) {
        sb.write_string(sub_str(normalized, i, i + 1))
      }
    }
    let b = sb.to_string()
    if b.length() > 0 { Some(b) } else { None }
  }
  let out : Map[String, Json] = Map([])
  match extract_body("PRIVATE KEY") {
    Some(body) => {
      out["kind"] = Json::string("pkcs8")
      out["body"] = Json::string(body)
      return Json::object(out).stringify()
    }
    None => ()
  }
  match extract_body("RSA PRIVATE KEY") {
    Some(body) => {
      out["kind"] = Json::string("pkcs1")
      out["body"] = Json::string(body)
      return Json::object(out).stringify()
    }
    None => ()
  }
  out["kind"] = Json::string("invalid")
  Json::object(out).stringify()
}

///|
fn der_length_bytes(len : Int) -> Array[Byte] {
  if len < 0x80 {
    return [len.to_byte()]
  }
  let rev : Array[Byte] = []
  let mut v = len
  while v > 0 {
    rev.push((v & 0xFF).to_byte())
    v = v >> 8
  }
  let out : Array[Byte] = [(0x80 | rev.length()).to_byte()]
  let mut i = rev.length() - 1
  while i >= 0 {
    out.push(rev[i])
    i = i - 1
  }
  out
}

///|
#export_name("wrapPkcs1RsaPrivateKeyInPkcs8")
pub fn wrap_pkcs1_rsa_private_key_in_pkcs8(pkcs1 : Bytes) -> Bytes {
  let prefix : Array[Byte] = [
    b'\x02', b'\x01', b'\x00', b'\x30', b'\x0d', b'\x06', b'\x09', b'\x2a', b'\x86',
    b'\x48', b'\x86', b'\xf7', b'\x0d', b'\x01', b'\x01', b'\x01', b'\x05', b'\x00',
  ]
  let octet_len = der_length_bytes(pkcs1.length())
  let body_len = prefix.length() + 1 + octet_len.length() + pkcs1.length()
  let seq_len = der_length_bytes(body_len)
  let out : Array[Byte] = [b'\x30']
  for b in seq_len {
    out.push(b)
  }
  for b in prefix {
    out.push(b)
  }
  out.push(b'\x04')
  for b in octet_len {
    out.push(b)
  }
  for i = 0; i < pkcs1.length(); i = i + 1 {
    out.push(pkcs1[i])
  }
  Bytes::from_array(out)
}

///|
#export_name("buildGitHubCheckRunPayloadJson")
pub fn build_github_check_run_payload_json(
  name : String,
  head_sha : String,
  conclusion : String,
  title : String,
  summary : String,
  details_url : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out["name"] = Json::string(name)
  out["head_sha"] = Json::string(head_sha)
  out["status"] = Json::string("completed")
  out["conclusion"] = Json::string(conclusion)
  if details_url.length() > 0 {
    out["details_url"] = Json::string(details_url)
  }
  let output : Map[String, Json] = Map([])
  output["title"] = Json::string(sub_str(title, 0, 250))
  output["summary"] = Json::string(sub_str(summary, 0, 60000))
  out["output"] = Json::object(output)
  Json::object(out).stringify()
}

///|
#export_name("planGitHubAdministeredAccountsJson")
pub fn plan_github_administered_accounts_json(
  user_json : String,
  accounts_json : String,
) -> String {
  let user = parse_json_obj_opt(user_json).unwrap_or(Map([]))
  let viewer = to_ascii_lower(j_get_nonempty_str(user, "login").unwrap_or(""))
  let uid = j_get_num(user, "id").unwrap_or(0.0)
  let out : Map[String, Json] = Map([])
  if viewer.length() == 0 || uid < 1.0 {
    out["ok"] = Json::boolean(false)
    return Json::object(out).stringify()
  }
  let user_ids : Array[String] = []
  let org_ids : Array[String] = []
  match parse_json_opt(accounts_json) {
    Some(Array(items)) => {
      let lim = if items.length() < 30 { items.length() } else { 30 }
      for i = 0; i < lim; i = i + 1 {
        let a = j_obj(items[i]).unwrap_or(Map([]))
        let kind = j_get_str(a, "type").unwrap_or("")
        let iid = j_get_str(a, "installationId").unwrap_or("")
        if kind == "User" {
          if to_ascii_lower(j_get_str(a, "login").unwrap_or("")) == viewer {
            user_ids.push(iid)
          }
        } else if kind == "Organization" {
          org_ids.push(iid)
        }
      }
    }
    _ => ()
  }
  out["ok"] = Json::boolean(true)
  out["githubUserId"] = Json::number(uid)
  out["userInstallationIds"] = j_str_array(user_ids)
  out["orgInstallationIds"] = j_str_array(org_ids)
  Json::object(out).stringify()
}

///|
#export_name("mergeGitHubInstallationReposJson")
pub fn merge_github_installation_repos_json(lists_json : String) -> String {
  let by_id : Map[String, Map[String, Json]] = Map([])
  let order : Array[String] = []
  match parse_json_opt(lists_json) {
    Some(Array(lists)) =>
      for list_val in lists {
        match list_val {
          Array(repos) =>
            for item in repos {
              let r = j_obj(item).unwrap_or(Map([]))
              let id = j_get_str(r, "id").unwrap_or("")
              if id.length() == 0 {
                continue
              }
              match by_id.get(id) {
                Some(prev) =>
                  if j_get_num(prev, "activityAtMs").unwrap_or(0.0) <
                    j_get_num(r, "activityAtMs").unwrap_or(0.0) {
                    by_id[id] = r
                  }
                None => {
                  order.push(id)
                  by_id[id] = r
                }
              }
            }
          _ => ()
        }
      }
    _ => ()
  }
  let out : Array[Json] = []
  for id in order {
    match by_id.get(id) {
      Some(r) => out.push(Json::object(r))
      None => ()
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("normalizeGitHubFileResponseJson")
pub fn normalize_github_file_response_json(
  owner : String,
  repo : String,
  file_path : String,
  has_ref : Bool,
  ref_val : String,
  payload_json : String,
  has_text : Bool,
  decoded_text : String,
  text_limit : Int,
) -> String {
  let out : Map[String, Json] = Map([])
  let item = match parse_json_obj_opt(payload_json) {
    Some(m) => m
    None => {
      out["error"] = Json::string("github_file_not_a_file")
      return Json::object(out).stringify()
    }
  }
  if j_get_str(item, "type").unwrap_or("") != "file" {
    out["error"] = Json::string("github_file_not_a_file")
    return Json::object(out).stringify()
  }
  let truncated = has_text && decoded_text.length() > text_limit
  let final_text = if truncated { sub_str(decoded_text, 0, text_limit) } else { decoded_text }
  let res : Map[String, Json] = Map([])
  res["repository"] = Json::string(owner + "/" + repo)
  res["path"] = Json::string(file_path)
  res["ref"] = if has_ref { Json::string(ref_val) } else { Json::null() }
  res["sha"] = Json::string(j_get_nonempty_str(item, "sha").unwrap_or(""))
  res["size"] = Json::number(j_get_num(item, "size").unwrap_or(0.0))
  res["htmlUrl"] = match j_get_nonempty_str(item, "html_url") {
    Some(u) => Json::string(u)
    None => Json::null()
  }
  res["text"] = if has_text { Json::string(final_text) } else { Json::null() }
  res["truncated"] = Json::boolean(truncated)
  out["file"] = Json::object(res)
  Json::object(out).stringify()
}
