///|
/// Pure Linear, Google Docs/Drive, and Google Analytics connector logic
/// (`connectors/actions/linear.ts`, `google.ts`, `google-analytics.ts`).

///|
const LINEAR_ISSUE_FIELDS : String = "id identifier url title priority estimate dueDate labelIds updatedAt archivedAt\n  state { id name type } team { id key } assignee { id name } project { id name } cycle { id number }\n  parent { id identifier } projectMilestone { id name }"

///|
fn linear_is_team(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 16 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_alnum(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn linear_is_issue(s : String) -> Bool {
  let dash = str_index_of(s, "-", 0)
  if dash <= 0 || dash > 16 {
    return false
  }
  let prefix = slice_str(s, 0, dash)
  let num = slice_str(s, dash + 1, s.length())
  if !linear_is_team(prefix) || num.length() < 1 || num.length() > 9 {
    return false
  }
  let first = num.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  is_digits_bounded(num, 1, 9)
}

///|
fn linear_is_issue_ref(s : String) -> Bool {
  is_uuid_ci(s) || linear_is_issue(s)
}

///|
fn linear_norm_target(target : String, kind : String) -> String? {
  if (kind == "all" || kind == "teamOrAll") && target == "*" {
    return Some(target)
  }
  if kind == "issue" && linear_is_issue_ref(target) {
    return Some(if linear_is_issue(target) { ascii_upper(target) } else { ascii_lower(target) })
  }
  if (kind == "team" || kind == "teamOrAll") && (is_uuid_ci(target) || linear_is_team(target)) {
    return Some(if is_uuid_ci(target) { ascii_lower(target) } else { ascii_upper(target) })
  }
  None
}

///|
fn linear_validate_ids(v : Json) -> Bool {
  match v {
    Json::Array(arr) => {
      if arr.length() > 50 {
        return false
      }
      let seen : Map[String, Bool] = Map([])
      for item in arr {
        match item {
          Json::String(s) if is_uuid_ci(s) => {
            if seen.contains(s) { return false }
            seen[s] = true
          }
          _ => return false
        }
      }
      true
    }
    _ => false
  }
}

///|
fn linear_validate_int(v : Json, min_v : Int, max_v : Int) -> Bool {
  match v {
    Json::Number(n, ..) =>
      is_safe_integer_d(n) && n >= min_v.to_double() && n <= max_v.to_double()
    _ => false
  }
}

///|
fn linear_validate_field(mode : String, key : String, v : Json) -> Bool {
  if mode == "search" {
    if key == "limit" { return linear_validate_int(v, 1, 50) }
    if key == "after" { return match v { Json::String(s) => s.length() <= 512; _ => false } }
    if key == "includeArchived" { return match v { Json::True | Json::False => true; _ => false } }
    if key == "query" { return match v { Json::String(s) => s.length() <= 250; _ => false } }
    if key == "stateId" || key == "assigneeId" || key == "projectId" || key == "cycleId" || key == "labelId" {
      return match v { Json::String(s) => is_uuid_ci(s); _ => false }
    }
    if key == "priority" { return linear_validate_int(v, 0, 4) }
    return false
  }
  // edit or create
  if mode == "create" && (key == "teamId" || key == "addedLabelIds" || key == "removedLabelIds") {
    return false
  }
  if key == "title" {
    return match v { Json::String(s) => trim_js(s).length() > 0 && s.length() <= 250; _ => false }
  }
  if key == "description" {
    return match v { Json::String(s) => s.length() <= 12000; _ => false }
  }
  if key == "priority" { return linear_validate_int(v, 0, 4) }
  if key == "stateId" || key == "teamId" {
    return match v { Json::String(s) => is_uuid_ci(s); _ => false }
  }
  if key == "assigneeId" || key == "projectId" || key == "cycleId" || key == "projectMilestoneId" {
    return match v { Json::Null => true; Json::String(s) => is_uuid_ci(s); _ => false }
  }
  if key == "parentId" {
    return match v { Json::Null => true; Json::String(s) => linear_is_issue_ref(s); _ => false }
  }
  if key == "labelIds" || key == "addedLabelIds" || key == "removedLabelIds" {
    return linear_validate_ids(v)
  }
  if key == "dueDate" {
    return match v { Json::Null => true; Json::String(s) => is_valid_iso_date(s); _ => false }
  }
  if key == "estimate" {
    return match v { Json::Null => true; _ => linear_validate_int(v, 0, 1000) }
  }
  false
}

///|
fn linear_allowed_keys_str(mode : String) -> String {
  if mode == "search" {
    "limit, after, includeArchived, query, stateId, assigneeId, projectId, cycleId, labelId, priority"
  } else if mode == "create" {
    "title, description, priority, stateId, assigneeId, projectId, cycleId, parentId, projectMilestoneId, labelIds, dueDate, estimate"
  } else {
    "title, description, priority, stateId, assigneeId, projectId, cycleId, parentId, projectMilestoneId, teamId, labelIds, addedLabelIds, removedLabelIds, dueDate, estimate"
  }
}

///|
fn linear_parse_fields(text : String, mode : String, require_title : Bool, optional : Bool) -> Result[Map[String, Json], String] {
  if trim_js(text).length() == 0 && optional {
    return Ok(Map([]))
  }
  if text.length() > 16000 {
    return Err("Linear JSON is limited to 16,000 characters")
  }
  let record = match parse_json_opt(text) {
    Some(Json::Object(o)) => o
    Some(_) => return Err("provide a JSON object")
    None => return Err("provide a JSON object with the documented fields")
  }
  if record.length() == 0 && !optional {
    return Err("provide at least one field")
  }
  let mut bad_key = ""
  record.each(fn(k, v) {
    if bad_key.length() == 0 && !linear_validate_field(mode, k, v) {
      bad_key = k
    }
  })
  if bad_key.length() > 0 {
    return Err("invalid Linear field: " + bad_key + "; allowed fields: " + linear_allowed_keys_str(mode))
  }
  if require_title {
    match record.get("title") {
      None | Some(Json::Null) => return Err("Linear field title is required")
      _ => ()
    }
  }
  Ok(record)
}

///|
pub fn linear_parse_action_json(action : String, target : String, text : String) -> String {
  if action == "workspace" {
    if target == "*" && trim_js(text).length() == 0 {
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(Map([]))
      return ok_json(out)
    }
    return err_json("use @linear:workspace:*")
  }
  if action == "search_issues" {
    let norm = match linear_norm_target(target, "teamOrAll") {
      Some(t) => t
      None => return err_json("name a Linear team key or * as documented")
    }
    match linear_parse_fields(text, "search", false, true) {
      Err(e) => return err_json(e)
      Ok(data) => {
        let v : Map[String, Json] = Map([])
        v["target"] = j_str(norm)
        v["data"] = j_str(to_json_str(j_obj(data)))
        let out : Map[String, Json] = Map([])
        out["value"] = j_obj(v)
        return ok_json(out)
      }
    }
  }
  if action == "read_issue" {
    if linear_is_issue_ref(target) && trim_js(text).length() == 0 {
      let issue = if is_uuid_ci(target) { ascii_lower(target) } else { ascii_upper(target) }
      let v : Map[String, Json] = Map([])
      v["issue"] = j_str(issue)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name one issue identifier or UUID: @linear:read_issue:ENG-42")
  }
  if action == "create_issue" {
    let norm = match linear_norm_target(target, "team") {
      Some(t) => t
      None => return err_json("name a Linear team key or UUID")
    }
    let json_text = if !str_starts_with(trim_start_js(text), "{") {
      let trimmed = trim_js(text)
      if trimmed.length() == 0 || trimmed.length() > 4000 {
        return err_json("write a title and description, or a JSON issue object")
      }
      let lines = split_lines(trimmed)
      let title_raw = trim_js(lines[0])
      let title = if title_raw.length() > 250 { slice_str(title_raw, 0, 250) } else { title_raw }
      let rest : Array[String] = []
      for i = 1; i < lines.length(); i = i + 1 { rest.push(lines[i]) }
      let body = trim_js(join_strings(rest, "\n"))
      let obj : Map[String, Json] = Map([])
      obj["title"] = j_str(title)
      obj["description"] = j_str(body)
      to_json_str(j_obj(obj))
    } else {
      text
    }
    match linear_parse_fields(json_text, "create", true, false) {
      Err(e) => return err_json(e)
      Ok(data) => {
        let v : Map[String, Json] = Map([])
        v["target"] = j_str(norm)
        v["data"] = j_str(to_json_str(j_obj(data)))
        let out : Map[String, Json] = Map([])
        out["value"] = j_obj(v)
        return ok_json(out)
      }
    }
  }
  if action == "update_issue" {
    let norm = match linear_norm_target(target, "issue") {
      Some(t) => t
      None => return err_json("name a Linear issue identifier or UUID")
    }
    match linear_parse_fields(text, "edit", false, false) {
      Err(e) => return err_json(e)
      Ok(data) => {
        if data.contains("labelIds") && (data.contains("addedLabelIds") || data.contains("removedLabelIds")) {
          return err_json("use labelIds to replace labels, or addedLabelIds/removedLabelIds to edit them, not both")
        }
        let v : Map[String, Json] = Map([])
        v["target"] = j_str(norm)
        v["data"] = j_str(to_json_str(j_obj(data)))
        let out : Map[String, Json] = Map([])
        out["value"] = j_obj(v)
        return ok_json(out)
      }
    }
  }
  // comment
  let norm = match linear_norm_target(target, "issue") {
    Some(t) => t
    None => return err_json("name a Linear issue identifier or UUID")
  }
  let body = trim_js(text)
  if body.length() == 0 || body.length() > 4000 {
    return err_json("write the comment after the issue")
  }
  let data_obj : Map[String, Json] = Map([])
  data_obj["body"] = j_str(body)
  let v : Map[String, Json] = Map([])
  v["target"] = j_str(norm)
  v["data"] = j_str(to_json_str(j_obj(data_obj)))
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn linear_build_search_query_json(target : String, options_json : String) -> String {
  let options = parse_json_obj(options_json).unwrap_or(Map([]))
  let filter : Map[String, Json] = Map([])
  if target != "*" {
    let team_key = if is_uuid_ci(target) { "id" } else { "key" }
    let eq_obj : Map[String, Json] = Map([])
    eq_obj["eq"] = j_str(target)
    let team_obj : Map[String, Json] = Map([])
    team_obj[team_key] = j_obj(eq_obj)
    filter["team"] = j_obj(team_obj)
  }
  for key in ["state", "assignee", "project", "cycle"] {
    match json_nonempty_str(options, key + "Id") {
      Some(id) => {
        let eq_obj : Map[String, Json] = Map([])
        eq_obj["eq"] = j_str(id)
        let id_obj : Map[String, Json] = Map([])
        id_obj["id"] = j_obj(eq_obj)
        filter[key] = j_obj(id_obj)
      }
      None => ()
    }
  }
  match json_nonempty_str(options, "labelId") {
    Some(id) => {
      let eq_obj : Map[String, Json] = Map([])
      eq_obj["eq"] = j_str(id)
      let id_obj : Map[String, Json] = Map([])
      id_obj["id"] = j_obj(eq_obj)
      let some_obj : Map[String, Json] = Map([])
      some_obj["some"] = j_obj(id_obj)
      filter["labels"] = j_obj(some_obj)
    }
    None => ()
  }
  match options.get("priority") {
    Some(Json::Number(p, ..)) => {
      let eq_obj : Map[String, Json] = Map([])
      eq_obj["eq"] = j_num(p)
      filter["priority"] = j_obj(eq_obj)
    }
    _ => ()
  }
  let term = match json_str_opt(options, "query") {
    Some(q) => trim_js(q)
    None => ""
  }
  let field = if term.length() > 0 { "searchIssues" } else { "issues" }
  let query = "query($first: Int!, $after: String, $archived: Boolean, $filter: IssueFilter" +
    (if term.length() > 0 { ", $term: String!" } else { "" }) + ") {\n        " +
    field + "(first: $first, after: $after, includeArchived: $archived, filter: $filter" +
    (if term.length() > 0 { ", term: $term" } else { "" }) + ") {\n          nodes { " +
    LINEAR_ISSUE_FIELDS + " } pageInfo { hasNextPage endCursor } } }"
  let limit = match json_num_opt(options, "limit") {
    Some(n) => n
    None => 25.0
  }
  let vars : Map[String, Json] = Map([])
  vars["first"] = j_num(limit)
  vars["after"] = options.get("after").unwrap_or(Json::null())
  vars["archived"] = options.get("includeArchived").unwrap_or(j_bool(false))
  if term.length() > 0 {
    vars["term"] = j_str(term)
  }
  vars["filter"] = j_obj(filter)
  let out : Map[String, Json] = Map([])
  out["field"] = j_str(field)
  out["query"] = j_str(query)
  out["variables"] = j_obj(vars)
  out["limit"] = j_num(limit)
  to_json_str(j_obj(out))
}

///|
pub fn linear_format_read_issue_json(input_issue : String, data_json : String) -> String {
  let data = parse_json_obj(data_json).unwrap_or(Map([]))
  let issue = match json_obj_opt(data, "issue") {
    Some(o) => o
    None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let id = json_str_opt(issue, "id").unwrap_or("")
  let identifier = json_str_opt(issue, "identifier").unwrap_or("")
  let id_ok = if is_uuid_ci(input_issue) {
    ascii_lower(id) == ascii_lower(input_issue)
  } else {
    identifier == input_issue
  }
  let title = match json_str_opt(issue, "title") {
    Some(t) => t
    None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let desc_str = match issue.get("description") {
    Some(Json::Null) => ""
    Some(Json::String(s)) => s
    _ => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let state_name = match json_obj_opt(issue, "state") {
    Some(st) => match json_str_opt(st, "name") {
      Some(n) => n
      None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
    }
    None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let comments = match json_obj_opt(issue, "comments") {
    Some(c) => c
    None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let nodes = match json_arr_opt(comments, "nodes") {
    Some(n) if n.length() <= 20 => n
    _ => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let has_next_page = match json_obj_opt(comments, "pageInfo") {
    Some(pi) => match json_bool_opt(pi, "hasNextPage") {
      Some(b) => b
      None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
    }
    None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  if id.length() == 0 || !id_ok {
    return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
  }
  let comment_lines : Array[String] = []
  for i = 0; i < nodes.length(); i = i + 1 {
    match nodes[i] {
      Json::Object(o) => match json_str_opt(o, "body") {
        Some(b) => comment_lines.push((i + 1).to_string() + ". " + b)
        None => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
      }
      _ => return err_status_json(502, "Linear did not confirm the requested issue and comment excerpt")
    }
  }
  let raw_url = json_text(issue, "url")
  let metadata : Map[String, Json] = Map([])
  for k in ["priority", "estimate", "dueDate", "labelIds", "archivedAt"] {
    match issue.get(k) {
      Some(v) => metadata[k] = v
      None => ()
    }
  }
  for field in ["team", "assignee", "project", "cycle", "parent", "projectMilestone"] {
    match issue.get(field) {
      Some(Json::Null) => metadata[field] = Json::null()
      Some(Json::Object(val)) => {
        let sub : Map[String, Json] = Map([])
        for k in ["id", "name", "key", "number", "identifier"] {
          match val.get(k) {
            Some(v) => sub[k] = v
            None => ()
          }
        }
        metadata[field] = j_obj(sub)
      }
      _ => metadata[field] = j_obj(Map([]))
    }
  }
  let text = "Issue: " + identifier + "\nTitle: " + title + "\nState: " + state_name +
    "\nMetadata: " + to_json_str(j_obj(metadata)) + "\nDescription:\n" + desc_str +
    "\nComments (first provider page, up to 20):\n" + join_strings(comment_lines, "\n")
  let out : Map[String, Json] = Map([])
  out["text"] = j_str(text)
  out["hasNextPage"] = j_bool(has_next_page)
  out["rawUrl"] = j_str(raw_url)
  out["identifier"] = j_str(identifier)
  ok_json(out)
}

///|
// --- Google Docs & Drive ---

const GOOGLE_MAX_EXCERPT : Int = 12000

///|
const GOOGLE_MAX_NODES : Int = 10000

///|
fn google_is_file_id(s : String) -> Bool {
  let len = s.length()
  if len < 10 || len > 200 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn google_is_tab_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 100 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2E && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn google_unsupported_text(value : String, is_title : Bool) -> Bool {
  let len = value.length()
  let mut i = 0
  while i < len {
    let point = value.code_unit_at(i).to_int()
    if point >= 0xD800 && point <= 0xDBFF && i + 1 < len {
      let next = value.code_unit_at(i + 1).to_int()
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 2
        continue
      }
    }
    if point == 127 ||
      (point >= 0xE000 && point <= 0xF8FF) ||
      (point < 32 && (is_title || (point != 9 && point != 10 && point != 13))) {
      return true
    }
    i = i + 1
  }
  false
}

///|
fn google_extract_query_param(qs : String, name : String) -> String? {
  if qs.length() == 0 {
    return None
  }
  let pairs = split_char(qs, 0x26)
  for pair in pairs {
    let eq = str_index_of(pair, "=", 0)
    let k = if eq >= 0 { slice_str(pair, 0, eq) } else { pair }
    if k == name {
      return Some(if eq >= 0 { slice_str(pair, eq + 1, pair.length()) } else { "" })
    }
  }
  None
}

///|
pub fn google_parse_document_target_json(target : String) -> String {
  let mut doc = ""
  let mut tab : String? = None
  if str_starts_with(target, "https://") {
    let prefix = "https://docs.google.com/document/d/"
    if !str_starts_with(target, prefix) {
      return err_json("invalid")
    }
    let after = slice_str(target, prefix.length(), target.length())
    let q_idx = str_index_of(after, "?", 0)
    let h_idx = str_index_of(after, "#", 0)
    let path_end = if q_idx >= 0 && (h_idx < 0 || q_idx < h_idx) {
      q_idx
    } else if h_idx >= 0 {
      h_idx
    } else {
      after.length()
    }
    let path_tail = slice_str(after, 0, path_end)
    let segs = split_char(path_tail, 0x2F)
    if segs.length() == 1 {
      doc = segs[0]
    } else if segs.length() == 2 && (segs[1] == "" || segs[1] == "edit" || segs[1] == "view" || segs[1] == "preview") {
      doc = segs[0]
    } else if segs.length() == 3 && (segs[1] == "edit" || segs[1] == "view" || segs[1] == "preview") && segs[2] == "" {
      doc = segs[0]
    } else {
      return err_json("invalid")
    }
    let search_str = if q_idx >= 0 {
      let s_end = if h_idx >= 0 && h_idx > q_idx { h_idx } else { after.length() }
      slice_str(after, q_idx + 1, s_end)
    } else {
      ""
    }
    let hash_str = if h_idx >= 0 { slice_str(after, h_idx + 1, after.length()) } else { "" }
    tab = match google_extract_query_param(search_str, "tab") {
      Some(v) => Some(v)
      None => google_extract_query_param(hash_str, "tab")
    }
  } else {
    let idx = str_index_of(target, "#tab=", 0)
    if idx >= 0 {
      if str_index_of(target, "#tab=", idx + 5) >= 0 {
        return err_json("invalid")
      }
      doc = slice_str(target, 0, idx)
      tab = Some(slice_str(target, idx + 5, target.length()))
    } else {
      doc = target
    }
  }
  if !google_is_file_id(doc) {
    return err_json("invalid")
  }
  match tab {
    Some(t) =>
      if !google_is_tab_id(t) {
        return err_json("invalid")
      } else {
        let out : Map[String, Json] = Map([])
        out["document"] = j_str(doc)
        if t.length() > 0 { out["tab"] = j_str(t) }
        return ok_json(out)
      }
    None => {
      let out : Map[String, Json] = Map([])
      out["document"] = j_str(doc)
      ok_json(out)
    }
  }
}

///|
pub fn google_parse_action_json(action : String, target : String, text : String) -> String {
  let trimmed = trim_js(text)
  if action == "list_files" {
    if target == "*" && trimmed.length() == 0 {
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(Map([]))
      return ok_json(out)
    }
    return err_json("use @google:list_files:*")
  }
  if action == "create_doc" {
    if target == "new" && trimmed.length() > 0 && trimmed.length() <= 250 && !google_unsupported_text(trimmed, true) {
      let v : Map[String, Json] = Map([])
      v["title"] = j_str(trimmed)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("use @google:create_doc:new <title on one line, up to 250 characters>")
  }
  let parsed_target = parse_json_obj(google_parse_document_target_json(target)).unwrap_or(Map([]))
  let target_ok = json_bool_or(parsed_target, "ok", false)
  if action == "read_doc" {
    if target_ok && trimmed.length() == 0 {
      let v : Map[String, Json] = Map([])
      v["document"] = j_str(json_str_opt(parsed_target, "document").unwrap_or(""))
      match json_str_opt(parsed_target, "tab") {
        Some(t) => v["tab"] = j_str(t)
        None => ()
      }
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name an app-authorized document id or official Docs URL")
  }
  // append_doc
  if target_ok && trimmed.length() > 0 && trimmed.length() <= 4000 && !google_unsupported_text(trimmed, false) {
    let v : Map[String, Json] = Map([])
    v["document"] = j_str(json_str_opt(parsed_target, "document").unwrap_or(""))
    match json_str_opt(parsed_target, "tab") {
      Some(t) => v["tab"] = j_str(t)
      None => ()
    }
    v["text"] = j_str(trimmed)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  err_json("name an app-authorized Doc and plain text (up to 4,000 characters)")
}

///|
priv struct GoogleDocWalk {
  buf : StringBuilder
  mut text_len : Int
  mut truncated : Bool
  mut nodes : Int
  mut found_tab : Bool
  mut found_body : Bool
  mut error_status : Int
  mut error_msg : String
}

///|
fn google_walk_emit(st : GoogleDocWalk, value : String) -> Unit {
  let remaining = GOOGLE_MAX_EXCERPT - st.text_len
  if value.length() > remaining {
    st.truncated = true
  }
  if remaining > 0 {
    let take = int_min(value.length(), remaining)
    st.buf.write_string(slice_str(value, 0, take))
    st.text_len = st.text_len + take
  }
}

///|
fn google_walk_visit(st : GoogleDocWalk, val : Json, depth : Int) -> Unit {
  st.nodes = st.nodes + 1
  if st.nodes > GOOGLE_MAX_NODES || depth > 40 || st.text_len >= GOOGLE_MAX_EXCERPT {
    st.truncated = true
    return
  }
  let block = json_obj_or_empty(Some(val))
  let paragraph = json_obj_or_empty(block.get("paragraph"))
  match json_arr_opt(paragraph, "elements") {
    Some(elements) =>
      for el in elements {
        let tr = json_obj_or_empty(json_obj_or_empty(Some(el)).get("textRun"))
        match json_str_opt(tr, "content") {
          Some(c) => google_walk_emit(st, c)
          None => ()
        }
      }
    None => ()
  }
  let table = json_obj_or_empty(block.get("table"))
  match json_arr_opt(table, "tableRows") {
    Some(rows) =>
      for row in rows {
        match json_arr_opt(json_obj_or_empty(Some(row)), "tableCells") {
          Some(cells) =>
            for cell in cells {
              match json_arr_opt(json_obj_or_empty(Some(cell)), "content") {
                Some(content) =>
                  for child in content {
                    google_walk_visit(st, child, depth + 1)
                  }
                None => ()
              }
              google_walk_emit(st, "\t")
            }
          None => ()
        }
        google_walk_emit(st, "\n")
      }
    None => ()
  }
  let toc = json_obj_or_empty(block.get("tableOfContents"))
  match json_arr_opt(toc, "content") {
    Some(content) =>
      for child in content {
        google_walk_visit(st, child, depth + 1)
      }
    None => ()
  }
}

///|
fn google_walk_body(st : GoogleDocWalk, val : Json?) -> Unit {
  if st.error_status != 0 { return }
  match json_arr_opt(json_obj_or_empty(val), "content") {
    None => {
      st.error_status = 502
      st.error_msg = "Google returned no readable document body"
    }
    Some(content) => {
      st.found_body = true
      for el in content {
        google_walk_visit(st, el, 0)
      }
    }
  }
}

///|
fn google_walk_tabs(st : GoogleDocWalk, values : Array[Json], depth : Int, has_tab : Bool, tab_id : String) -> Unit {
  if st.error_status != 0 { return }
  if depth > 40 {
    st.truncated = true
    return
  }
  for val in values {
    st.nodes = st.nodes + 1
    if st.nodes > GOOGLE_MAX_NODES {
      st.truncated = true
      return
    }
    let tab = json_obj_or_empty(Some(val))
    let props = json_obj_or_empty(tab.get("tabProperties"))
    let props_tab_id = json_str_opt(props, "tabId")
    if !has_tab || props_tab_id == Some(tab_id) {
      st.found_tab = true
      let title = match json_str_opt(props, "title") {
        Some(t) => if t.length() > 250 { slice_str(t, 0, 250) } else { t }
        None => "Document tab"
      }
      let tab_suffix = match props_tab_id {
        Some(id) => "; tab=" + (if id.length() > 100 { slice_str(id, 0, 100) } else { id })
        None => ""
      }
      google_walk_emit(st, "\n[" + title + tab_suffix + "]\n")
      google_walk_body(st, json_obj_or_empty(tab.get("documentTab")).get("body"))
      if st.error_status != 0 { return }
    }
    match json_arr_opt(tab, "childTabs") {
      Some(children) => google_walk_tabs(st, children, depth + 1, has_tab, tab_id)
      None => ()
    }
  }
}

///|
pub fn google_document_excerpt_json(doc_json : String, has_tab : Bool, tab_id : String) -> String {
  let doc = parse_json_obj(doc_json).unwrap_or(Map([]))
  let st : GoogleDocWalk = {
    buf: StringBuilder(),
    text_len: 0,
    truncated: false,
    nodes: 0,
    found_tab: false,
    found_body: false,
    error_status: 0,
    error_msg: "",
  }
  match json_arr_opt(doc, "tabs") {
    Some(tabs) if tabs.length() > 0 => google_walk_tabs(st, tabs, 0, has_tab, tab_id)
    _ => if !has_tab { google_walk_body(st, doc.get("body")) }
  }
  if st.error_status != 0 {
    return err_status_json(st.error_status, st.error_msg)
  }
  if has_tab && !st.found_tab {
    return err_status_json(404, "Google did not return the requested document tab")
  }
  if !st.found_body {
    return err_status_json(502, "Google returned no readable document body")
  }
  let out : Map[String, Json] = Map([])
  out["text"] = j_str(st.buf.to_string())
  out["truncated"] = j_bool(st.truncated)
  ok_json(out)
}

///|
pub fn google_format_list_files_json(result_json : String, is_mcp : Bool) -> String {
  let result = parse_json_obj(result_json).unwrap_or(Map([]))
  let files : Array[Json] = match result.get("files") {
    None => if is_mcp { [] } else { return err_status_json(502, "Google did not return an authorized file list") }
    Some(Json::Array(a)) => a
    _ => return err_status_json(502, "Google did not return an authorized file list")
  }
  let title_field = if is_mcp { "title" } else { "name" }
  let limit = int_min(files.length(), 20)
  let lines : Array[String] = []
  for i = 0; i < limit; i = i + 1 {
    let file = json_obj_or_empty(Some(files[i]))
    let id = match json_str_opt(file, "id") {
      Some(s) if google_is_file_id(s) => s
      _ => return err_status_json(502, "Google returned an invalid file identity")
    }
    let title = match json_str_opt(file, title_field) {
      Some(s) => s
      None => return err_status_json(502, "Google returned an invalid file identity")
    }
    let safe_title = cell_str(if title.length() > 250 { slice_str(title, 0, 250) } else { title })
    let mime_raw = json_text(file, "mimeType")
    let mime = if mime_raw.length() > 120 { slice_str(mime_raw, 0, 120) } else { mime_raw }
    lines.push(id + "\t" + safe_title + "\t" + mime)
  }
  let has_next = match result.get("nextPageToken") {
    Some(Json::String(s)) => s.length() > 0
    _ => false
  }
  let body = join_strings(lines, "\n")
  let summary = "App-authorized Drive files (up to 20; " +
    (if has_next { "more available" } else { "end of list" }) + "):\n" +
    quote_retrieved_text(if body.length() > 0 { body } else { "(no files authorized to xMatrix)" }, 0)
  let out : Map[String, Json] = Map([])
  out["summary"] = j_str(summary)
  ok_json(out)
}

///|
pub fn google_verify_append_confirmed(result_json : String, doc_id : String, is_mcp : Bool) -> Bool {
  let result = parse_json_obj(result_json).unwrap_or(Map([]))
  if is_mcp {
    let replies = json_arr_opt(result, "replies").unwrap_or([])
    let mut applied_count = 0
    for r in replies {
      let ro = json_obj_or_empty(Some(r))
      match json_arr_opt(ro, "errors") {
        Some(errs) if errs.length() > 0 => return false
        _ => ()
      }
      match json_arr_opt(ro, "api_replies") {
        Some(arr) => applied_count = applied_count + arr.length()
        None => ()
      }
    }
    applied_count == 1
  } else {
    let replies_ok = match json_arr_opt(result, "replies") {
      Some(arr) => arr.length() == 1
      None => false
    }
    json_str_opt(result, "documentId") == Some(doc_id) && replies_ok
  }
}

///|
pub fn google_is_valid_file_id(value : String) -> Bool {
  google_is_file_id(value)
}

///|
// --- Google Analytics 4 ---

fn ga_dim_api_name(choice : String) -> String? {
  if choice == "date" { Some("date") }
  else if choice == "month" { Some("yearMonth") }
  else if choice == "page" { Some("landingPagePlusQueryString") }
  else if choice == "channel" { Some("sessionDefaultChannelGroup") }
  else if choice == "source" { Some("sessionSource") }
  else if choice == "medium" { Some("sessionMedium") }
  else if choice == "country" { Some("country") }
  else if choice == "device" { Some("deviceCategory") }
  else if choice == "platform" { Some("platform") }
  else if choice == "os" { Some("operatingSystem") }
  else if choice == "version" { Some("appVersion") }
  else if choice == "event" { Some("eventName") }
  else if choice == "stream" { Some("streamName") }
  else { None }
}

///|
fn ga_channel_name(choice : String) -> String? {
  if choice == "organic" { Some("Organic Search") }
  else if choice == "direct" { Some("Direct") }
  else if choice == "referral" { Some("Referral") }
  else if choice == "social" { Some("Organic Social") }
  else if choice == "paid" { Some("Paid Search") }
  else if choice == "email" { Some("Email") }
  else { None }
}

///|
fn ga_metric_set(name : String) -> Array[String]? {
  if name == "traffic" {
    Some(["sessions", "totalUsers", "engagedSessions", "engagementRate", "keyEvents"])
  } else if name == "app" {
    Some(["activeUsers", "newUsers", "sessions", "eventCount", "userEngagementDuration"])
  } else if name == "search" {
    Some(["organicGoogleSearchClicks", "organicGoogleSearchImpressions", "organicGoogleSearchClickThroughRate", "organicGoogleSearchAveragePosition"])
  } else {
    None
  }
}

///|
pub fn ga_parse_property(target : String) -> String {
  let num = if str_starts_with(target, "properties/") {
    slice_str(target, 11, target.length())
  } else {
    target
  }
  if is_digits_bounded(num, 1, 20) { "properties/" + num } else { "" }
}

///|
pub fn ga_is_data_path(path : String) -> Bool {
  str_ends_with(path, "/metadata") ||
  str_ends_with(path, ":runReport") ||
  str_ends_with(path, ":runRealtimeReport") ||
  str_ends_with(path, ":runPivotReport") ||
  str_ends_with(path, ":batchRunReports") ||
  str_ends_with(path, ":checkCompatibility")
}

///|
pub fn ga_parse_report_options_json(input : String, now_ms : Double) -> String {
  let usage = "use by=<date,page,…|none> days=<1-1095> limit=<1-250> channel=<organic,…> metrics=<traffic|app|search>"
  let options = match parse_keyed_options(input, ["by", "days", "limit", "channel", "metrics"], usage) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let set_name = options.get("metrics").unwrap_or("traffic")
  let metric_list = match ga_metric_set(set_name) {
    Some(m) => m
    None => return err_json("metrics is one of traffic, app, search")
  }
  let by = options.get("by").unwrap_or(if set_name == "search" { "page" } else { "date" })
  let by_choices = if by == "none" { [] } else { split_char(by, 0x2C) }
  if set_name == "search" {
    for c in by_choices {
      if c != "page" && c != "country" && c != "device" {
        return err_json("metrics=search supports by=none or up to three of page, country, device")
      }
    }
  }
  if by_choices.length() > 3 {
    return err_json("by is none or up to three of date, month, page, channel, source, medium, country, device, platform, os, version, event, stream")
  }
  let dims : Array[Json] = []
  let seen_dims : Map[String, Bool] = Map([])
  for c in by_choices {
    if seen_dims.contains(c) {
      return err_json("by is none or up to three of date, month, page, channel, source, medium, country, device, platform, os, version, event, stream")
    }
    seen_dims[c] = true
    match ga_dim_api_name(c) {
      Some(api) => dims.push(j_str(api))
      None => return err_json("by is none or up to three of date, month, page, channel, source, medium, country, device, platform, os, version, event, stream")
    }
  }
  let days = match parse_int_strict(options.get("days").unwrap_or("28")) {
    Some(d) if d >= 1 && d <= 1095 => d
    _ => return err_json("days is a whole number from 1 to 1095")
  }
  let limit = match parse_int_strict(options.get("limit").unwrap_or("50")) {
    Some(l) if l >= 1 && l <= 250 => l
    _ => return err_json("limit is a whole number from 1 to 250")
  }
  let channel : String? = match options.get("channel") {
    Some(ch) => match ga_channel_name(ch) {
      Some(mapped) => Some(mapped)
      None => return err_json("channel is one of organic, direct, referral, social, paid, email")
    }
    None => None
  }
  if set_name == "search" && channel is Some(_) {
    return err_json("metrics=search reads linked Search Console organic data and cannot be combined with channel=")
  }
  let end_ms = (now_ms / DAY_MS_D).floor() * DAY_MS_D
  let start_ms = end_ms - (days - 1).to_double() * DAY_MS_D
  let val : Map[String, Json] = Map([])
  val["dimensions"] = j_arr(dims)
  val["startDate"] = j_str(iso_date_utc(start_ms))
  val["endDate"] = j_str(iso_date_utc(end_ms))
  val["limit"] = j_int(limit)
  match channel {
    Some(ch) => val["channel"] = j_str(ch)
    None => ()
  }
  if set_name != "traffic" {
    let m_arr : Array[Json] = []
    for m in metric_list { m_arr.push(j_str(m)) }
    val["metrics"] = j_arr(m_arr)
  }
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(val)
  ok_json(out)
}

///|
pub fn ga_build_report_body_json(options_json : String) -> String {
  let opts = parse_json_obj(options_json).unwrap_or(Map([]))
  let dims = json_arr_opt(opts, "dimensions").unwrap_or([])
  let metrics : Array[String] = match json_arr_opt(opts, "metrics") {
    Some(arr) => {
      let out : Array[String] = []
      for item in arr {
        match item { Json::String(s) => out.push(s); _ => () }
      }
      out
    }
    None => ["sessions", "totalUsers", "engagedSessions", "engagementRate", "keyEvents"]
  }
  let dr : Map[String, Json] = Map([])
  dr["startDate"] = j_str(json_str_opt(opts, "startDate").unwrap_or(""))
  dr["endDate"] = j_str(json_str_opt(opts, "endDate").unwrap_or(""))
  let dim_objs : Array[Json] = []
  let mut first_dim = ""
  for i = 0; i < dims.length(); i = i + 1 {
    match dims[i] {
      Json::String(name) => {
        if i == 0 { first_dim = name }
        let d : Map[String, Json] = Map([])
        d["name"] = j_str(name)
        dim_objs.push(j_obj(d))
      }
      _ => ()
    }
  }
  let met_objs : Array[Json] = []
  for name in metrics {
    let m : Map[String, Json] = Map([])
    m["name"] = j_str(name)
    met_objs.push(j_obj(m))
  }
  let order : Map[String, Json] = Map([])
  if first_dim == "date" {
    let d : Map[String, Json] = Map([])
    d["dimensionName"] = j_str("date")
    order["dimension"] = j_obj(d)
  } else {
    let m : Map[String, Json] = Map([])
    m["metricName"] = j_str(if metrics.length() > 0 { metrics[0] } else { "" })
    order["metric"] = j_obj(m)
  }
  order["desc"] = j_bool(true)
  let body : Map[String, Json] = Map([])
  body["dateRanges"] = j_arr([j_obj(dr)])
  body["dimensions"] = j_arr(dim_objs)
  body["metrics"] = j_arr(met_objs)
  body["orderBys"] = j_arr([j_obj(order)])
  body["limit"] = opts.get("limit").unwrap_or(j_int(50))
  body["metricAggregations"] = j_arr([j_str("TOTAL")])
  match json_nonempty_str(opts, "channel") {
    Some(ch) => {
      let sf : Map[String, Json] = Map([])
      sf["matchType"] = j_str("EXACT")
      sf["value"] = j_str(ch)
      let f : Map[String, Json] = Map([])
      f["fieldName"] = j_str("sessionDefaultChannelGroup")
      f["stringFilter"] = j_obj(sf)
      let df : Map[String, Json] = Map([])
      df["filter"] = j_obj(f)
      body["dimensionFilter"] = j_obj(df)
    }
    None => ()
  }
  to_json_str(j_obj(body))
}

///|
fn ga_extract_row_values(row : Json?, field : String) -> Array[String] {
  let out : Array[String] = []
  match json_arr_opt(json_obj_or_empty(row), field) {
    Some(cells) =>
      for c in cells {
        out.push(cell_text(json_obj_or_empty(Some(c)).get("value")))
      }
    None => ()
  }
  out
}

///|
fn ga_is_long_fraction(s : String) -> Bool {
  let start = if str_starts_with(s, "-") { 1 } else { 0 }
  let dot = str_index_of(s, ".", start)
  if dot <= start {
    return false
  }
  let int_part = slice_str(s, start, dot)
  let frac_part = slice_str(s, dot + 1, s.length())
  is_digits_bounded(int_part, 1, 20) && frac_part.length() >= 3 && is_digits_bounded(frac_part, 3, 40)
}

///|
fn ga_readable_row(dims : Array[String], row : Array[String]) -> Array[String] {
  let out : Array[String] = []
  for i = 0; i < row.length(); i = i + 1 {
    let val = row[i]
    if i < dims.length() {
      let dim = dims[i]
      if dim == "date" && is_digits_bounded(val, 8, 8) {
        out.push(slice_str(val, 0, 4) + "-" + slice_str(val, 4, 6) + "-" + slice_str(val, 6, 8))
      } else if dim == "yearMonth" && is_digits_bounded(val, 6, 6) {
        out.push(slice_str(val, 0, 4) + "-" + slice_str(val, 4, 6))
      } else {
        out.push(val)
      }
    } else if ga_is_long_fraction(val) {
      out.push(format_fixed_digits(parse_number_or_zero(val), 2))
    } else {
      out.push(val)
    }
  }
  out
}

///|
pub fn ga_format_properties_json(result_json : String) -> String {
  let result = parse_json_obj(result_json).unwrap_or(Map([]))
  let summaries : Array[Json] = match result.get("accountSummaries") {
    None => []
    Some(Json::Array(a)) => a
    _ => return err_status_json(502, "Google did not return a Google Analytics account list")
  }
  let lines : Array[String] = []
  for item in summaries {
    let account = json_obj_or_empty(Some(item))
    let acc_name = cell_text(account.get("displayName"))
    let props = json_arr_opt(account, "propertySummaries").unwrap_or([])
    for prop in props {
      let s = json_obj_or_empty(Some(prop))
      lines.push(join_strings([
        cell_text(s.get("property")),
        cell_text(s.get("displayName")),
        cell_text(s.get("propertyType")),
        acc_name,
      ], "\t"))
    }
  }
  let shown : Array[String] = []
  let cap = int_min(lines.length(), 250)
  for i = 0; i < cap; i = i + 1 { shown.push(lines[i]) }
  let body = join_strings(shown, "\n")
  let summary = "Google Analytics properties (" + lines.length().to_string() +
    (if lines.length() > 250 { "; first 250 shown" } else { "" }) +
    "; property, name, type, account):\n" +
    quote_retrieved_text(if body.length() > 0 { body } else { "(no Google Analytics properties for the connected Google account)" }, 0)
  let out : Map[String, Json] = Map([])
  out["summary"] = j_str(summary)
  ok_json(out)
}

///|
pub fn ga_format_report_json(property : String, options_json : String, result_json : String) -> String {
  let opts = parse_json_obj(options_json).unwrap_or(Map([]))
  let result = parse_json_obj(result_json).unwrap_or(Map([]))
  let metric_headers = match json_arr_opt(result, "metricHeaders") {
    Some(a) => a
    None => return err_status_json(502, "Google did not return a Google Analytics report")
  }
  let raw_rows : Array[Json] = match result.get("rows") {
    None => []
    Some(Json::Array(a)) => a
    _ => return err_status_json(502, "Google did not return a Google Analytics report")
  }
  let dims : Array[String] = []
  for item in json_arr_opt(opts, "dimensions").unwrap_or([]) {
    match item { Json::String(s) => dims.push(s); _ => () }
  }
  let header : Array[String] = []
  for d in dims { header.push(d) }
  for mh in metric_headers {
    header.push(cell_text(json_obj_or_empty(Some(mh)).get("name")))
  }
  let lines : Array[String] = [join_strings(header, "\t")]
  for row in raw_rows {
    let vals : Array[String] = []
    for v in ga_extract_row_values(Some(row), "dimensionValues") { vals.push(v) }
    for v in ga_extract_row_values(Some(row), "metricValues") { vals.push(v) }
    lines.push(join_strings(ga_readable_row(dims, vals), "\t"))
  }
  match json_arr_opt(result, "totals") {
    Some(tots) => {
      let first_tot = if tots.length() > 0 { Some(tots[0]) } else { None }
      let tot_vals = ga_readable_row([], ga_extract_row_values(first_tot, "metricValues"))
      if tot_vals.length() > 0 {
        lines.push("TOTAL\t" + join_strings(tot_vals, "\t"))
      }
    }
    None => ()
  }
  let metrics_arr = json_arr_opt(opts, "metrics")
  let kind = match metrics_arr {
    Some(a) if a.length() > 0 && a[0] == Json::string("organicGoogleSearchClicks") =>
      "linked Search Console organic search"
    Some(_) => "app activity (newUsers counts first opens)"
    None => "traffic"
  }
  let channel = json_str_opt(opts, "channel").unwrap_or("")
  let start_date = json_str_opt(opts, "startDate").unwrap_or("")
  let end_date = json_str_opt(opts, "endDate").unwrap_or("")
  let summary = "Google Analytics " + kind + " for " + property +
    (if channel.length() > 0 { " (" + channel + " sessions)" } else { "" }) + ", " +
    start_date + " to " + end_date + " in the property time zone (recent days are still being processed):\n" +
    quote_retrieved_text(if raw_rows.length() > 0 { join_strings(lines, "\n") } else { "(no data for this range)" }, 0)
  let out : Map[String, Json] = Map([])
  out["summary"] = j_str(summary)
  ok_json(out)
}
