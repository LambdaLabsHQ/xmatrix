///|
pub(all) struct PageSummaryValidation {
  ok : Bool
  text : String
  has_result : Bool
  result_kind : String
  result_text : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct PageRevisionValidation {
  ok : Bool
  revision : Double
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct GuestEmailBatchValidation {
  ok : Bool
  emails : FixedArray[String]
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct SharedReadAudiencePlan {
  audience : String
  shared_through_page_id : String?
  visible_page_ids : FixedArray[String]
}

///|
pub(all) struct PullRequestPagePlan {
  page_exists : Bool
  needs_body : Bool
  is_blocks : Bool
  restricted : Bool
  published : Bool
  public_id : String?
  public_slug : String?
  stored_title : String?
}

///|
pub(all) struct LinkReferenceFilterResult {
  direct_page_ids : FixedArray[String]
  short_page_ids : FixedArray[String]
}

///|
pub(all) struct CommentUpdateGuardPlan {
  needs_edit : Bool
  include_agent_reader : Bool
}

///|
pub(all) struct ResolvePublicIdDecision {
  ok : Bool
  audience : String
  published : Bool
  public_slug : String?
}

///|
pub(all) struct PageLinksQueryValidation {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("validateSetPageSummary")
pub fn validate_set_page_summary(
  summary : String,
  base_revision : Double,
) -> PageSummaryValidation {
  let text = collapse_ws(summary)
  if text.length() == 0 || code_point_count(text) > 240 {
    return {
      ok: false,
      text: "",
      has_result: false,
      result_kind: "",
      result_text: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("summary must be 1 to 240 characters"),
    }
  }
  if !is_safe_int(base_revision) || base_revision < 1.0 {
    return {
      ok: false,
      text: "",
      has_result: false,
      result_kind: "",
      result_text: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("baseRevision is invalid"),
    }
  }
  {
    ok: true,
    text,
    has_result: false,
    result_kind: "",
    result_text: "",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("validateRecordPageSummary")
pub fn validate_record_page_summary(
  summary : String,
  revision : Double,
  has_result : Bool,
  result_kind : String,
  result_text : String,
  allowed_kinds : FixedArray[String],
) -> PageSummaryValidation {
  let text = collapse_ws(summary)
  if text.length() == 0 ||
    code_point_count(text) > 240 ||
    !is_safe_int(revision) ||
    revision < 1.0 {
    return {
      ok: false,
      text: "",
      has_result: false,
      result_kind: "",
      result_text: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("summary is invalid"),
    }
  }
  if has_result {
    let norm_result = collapse_ws(result_text)
    if !fixed_str_contains(allowed_kinds, result_kind) ||
      norm_result.length() == 0 ||
      code_point_count(norm_result) > 240 {
      return {
        ok: false,
        text: "",
        has_result: false,
        result_kind: "",
        result_text: "",
        error_code: Some("invalid_request"),
        error_status: 400,
        error_message: Some("result is invalid"),
      }
    }
    return {
      ok: true,
      text,
      has_result: true,
      result_kind,
      result_text: norm_result,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  {
    ok: true,
    text,
    has_result: false,
    result_kind: "",
    result_text: "",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("computeSummaryResultFromRevision")
pub fn compute_summary_result_from_revision(
  previous_revision : String?,
  revision : Double,
) -> Double {
  match previous_revision {
    Some(s) =>
      if is_nonneg_digits(s) {
        parse_uint_str(s)
      } else {
        revision - 1.0
      }
    None => revision - 1.0
  }
}

///|
#export_name("clampPageListLimit")
pub fn clamp_page_list_limit(
  raw_limit : Double,
  has_limit : Bool,
  default_val : Int,
  min_val : Int,
  max_val : Int,
) -> Int {
  let base = if !has_limit || raw_limit != raw_limit {
    default_val
  } else {
    let t = raw_limit.trunc().to_int()
    if t == 0 { default_val } else { t }
  }
  clamp_int(base, min_val, max_val)
}

///|
#export_name("validateHumanRevisionAction")
pub fn validate_human_revision_action(
  principal_kind : String,
  human_error_code : String,
  revision : Double,
  trunc_first : Bool,
  invalid_msg : String,
) -> PageRevisionValidation {
  if principal_kind != "user" {
    return {
      ok: false,
      revision: 0.0,
      error_code: Some(human_error_code),
      error_status: 403,
      error_message: None,
    }
  }
  let v = if trunc_first { revision.trunc() } else { revision }
  if !is_safe_int(v) || v < 1.0 {
    return {
      ok: false,
      revision: 0.0,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some(invalid_msg),
    }
  }
  {
    ok: true,
    revision: v,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("filterPersonalRestrictedPagesJson")
pub fn filter_personal_restricted_pages_json(
  rows_json : String,
  cutoff_ms : Double,
  limit : Int,
  max_depth : Int,
  unnamed_title : String,
) -> String {
  let rows = match parse_json_arr(rows_json) {
    Some(a) => a
    None => return "[]"
  }
  let by_id : Map[String, Map[String, Json]] = Map([])
  let objs : Array[Map[String, Json]] = []
  for item in rows {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
          objs.push(m)
        }
      }
      _ => ()
    }
  }
  let filtered : Array[(Double, Map[String, Json])] = []
  for row in objs {
    let pid = j_str_or(row, "page_id", "")
    let updated_ms = j_num(row, "updated_ms").unwrap_or(0.0)
    if !is_open_to_every_member_map(by_id, pid, max_depth) &&
      updated_ms >= cutoff_ms {
      filtered.push((updated_ms, row))
    }
  }
  filtered.sort_by(fn(a, b) {
    if b.0 > a.0 {
      1
    } else if b.0 < a.0 {
      -1
    } else {
      0
    }
  })
  let cap = if filtered.length() < limit { filtered.length() } else { limit }
  let out : Array[Json] = []
  for i = 0; i < cap; i = i + 1 {
    let row = filtered[i].1
    let raw_title = trim_js(j_str_or(row, "title", ""))
    let raw_summary = trim_js(j_str_or(row, "summary", ""))
    let head_rev = j_num(row, "head_revision").unwrap_or(1.0)
    let entry : Map[String, Json] = Map([])
    entry["pageId"] = Json::string(j_str_or(row, "page_id", ""))
    entry["title"] = Json::string(
      if raw_title.length() > 0 { raw_title } else { unnamed_title },
    )
    entry["summary"] = if raw_summary.length() > 0 {
      Json::string(raw_summary)
    } else {
      Json::null()
    }
    entry["updatedAt"] = Json::string(j_str_or(row, "updated_at", ""))
    entry["headRevision"] = Json::number(
      if head_rev >= 1.0 { head_rev } else { 1.0 },
    )
    out.push(Json::object(entry))
  }
  json_stringify_arr(out)
}

///|
#export_name("planBriefingChangesJson")
pub fn plan_briefing_changes_json(
  tree_json : String,
  spans_json : String,
  allowed_page_ids : FixedArray[String],
  has_allowed_filter : Bool,
  unnamed_title : String,
) -> String {
  let tree_arr = match parse_json_arr(tree_json) {
    Some(a) => a
    None => return "{\"ends\":[],\"paths\":{},\"standing\":[]}"
  }
  let allowed_set = str_set_from_fixed(allowed_page_ids)
  let by_id : Map[String, Map[String, Json]] = Map([])
  let ordered : Array[Map[String, Json]] = []
  for item in tree_arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 && (!has_allowed_filter || allowed_set.contains(pid)) {
          by_id[pid] = m
          ordered.push(m)
        }
      }
      _ => ()
    }
  }
  fn build_path(pid : String) -> Array[Json] {
    let titles : Array[String] = []
    let mut cur = by_id.get(pid)
    let mut depth = 0
    while cur is Some(r) && depth < 64 {
      let t = match j_str(r, "title") {
        Some(s) => s
        None => unnamed_title
      }
      titles.push(t)
      depth = depth + 1
      cur = match j_str(r, "parent_page_id") {
        Some(parent_id) =>
          if parent_id.length() > 0 { by_id.get(parent_id) } else { None }
        None => None
      }
    }
    let rev : Array[Json] = []
    for i = titles.length() - 1; i >= 0; i = i - 1 {
      rev.push(Json::string(titles[i]))
    }
    rev
  }

  let paths_map : Map[String, Json] = Map([])
  let ends : Array[Json] = []
  let spans_arr = parse_json_arr(spans_json).unwrap_or([])
  for item in spans_arr {
    match item {
      Object(s) => {
        let pid = j_str_or(s, "page_id", "")
        let first = j_num(s, "first").unwrap_or(0.0)
        let last = j_num(s, "last").unwrap_or(0.0)
        let from_rev = first - 1.0
        if from_rev >= 1.0 {
          let e : Map[String, Json] = Map([])
          e["pageId"] = Json::string(pid)
          e["revision"] = Json::number(from_rev)
          ends.push(Json::object(e))
        }
        if last >= 1.0 {
          let e : Map[String, Json] = Map([])
          e["pageId"] = Json::string(pid)
          e["revision"] = Json::number(last)
          ends.push(Json::object(e))
        }
        if !paths_map.contains(pid) {
          paths_map[pid] = Json::array(build_path(pid))
        }
      }
      _ => ()
    }
  }
  let standing : Array[Json] = []
  for row in ordered {
    match j_str(row, "summary") {
      Some(summary) =>
        if summary.length() > 0 {
          let pid = j_str_or(row, "page_id", "")
          let st : Map[String, Json] = Map([])
          st["path"] = Json::array(build_path(pid))
          st["summary"] = Json::string(summary)
          standing.push(Json::object(st))
        }
      None => ()
    }
  }
  let res : Map[String, Json] = Map([])
  res["ends"] = Json::array(ends)
  res["paths"] = Json::object(paths_map)
  res["standing"] = Json::array(standing)
  json_stringify_obj(res)
}

///|
#export_name("planDreamSnapshotSelectionJson")
pub fn plan_dream_snapshot_selection_json(
  tree_json : String,
  max_pages : Int,
  max_depth : Int,
) -> String {
  let arr = match parse_json_arr(tree_json) {
    Some(a) => a
    None => return "{\"selectedIds\":[],\"parentIds\":[]}"
  }
  let by_id : Map[String, Map[String, Json]] = Map([])
  let objs : Array[Map[String, Json]] = []
  for item in arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
          objs.push(m)
        }
      }
      _ => ()
    }
  }
  let open_rows : Array[(Double, String)] = []
  let parent_seen : Map[String, Bool] = Map([])
  let parent_ids : Array[Json] = []
  for row in objs {
    let pid = j_str_or(row, "page_id", "")
    if is_open_to_every_member_map(by_id, pid, max_depth) {
      open_rows.push((j_num(row, "updated_ms").unwrap_or(0.0), pid))
      match j_str(row, "parent_page_id") {
        Some(parent) =>
          if parent.length() > 0 && !parent_seen.contains(parent) {
            parent_seen[parent] = true
            parent_ids.push(Json::string(parent))
          }
        None => ()
      }
    }
  }
  open_rows.sort_by(fn(a, b) {
    if b.0 > a.0 {
      1
    } else if b.0 < a.0 {
      -1
    } else {
      0
    }
  })
  let cap = if open_rows.length() < max_pages {
    open_rows.length()
  } else {
    max_pages
  }
  let selected_ids : Array[Json] = []
  for i = 0; i < cap; i = i + 1 {
    selected_ids.push(Json::string(open_rows[i].1))
  }
  let res : Map[String, Json] = Map([])
  res["selectedIds"] = Json::array(selected_ids)
  res["parentIds"] = Json::array(parent_ids)
  json_stringify_obj(res)
}

///|
#export_name("collectSpentOneShotPrograms")
pub fn collect_spent_one_shot_programs(
  terminal_names : FixedArray[String],
  present_names : FixedArray[String],
) -> FixedArray[String] {
  let present = str_set_from_fixed(present_names)
  let out : Array[String] = []
  for i = 0; i < terminal_names.length(); i = i + 1 {
    let name = terminal_names[i]
    if present.contains(name) {
      out.push(name)
    }
  }
  out.sort_by(fn(a, b) { a.compare(b) })
  fixed_from_array(out)
}

///|
#export_name("evaluatePullRequestPagePlan")
pub fn evaluate_pull_request_page_plan(
  pages_json : String,
  page_id : String,
  block_id : String?,
  max_depth : Int,
) -> PullRequestPagePlan {
  let arr = parse_json_arr(pages_json).unwrap_or([])
  let by_id : Map[String, Map[String, Json]] = Map([])
  for item in arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
        }
      }
      _ => ()
    }
  }
  let restricted = !is_open_to_every_member_map(by_id, page_id, max_depth)
  match by_id.get(page_id) {
    None =>
      {
        page_exists: false,
        needs_body: false,
        is_blocks: false,
        restricted,
        published: false,
        public_id: None,
        public_slug: None,
        stored_title: None,
      }
    Some(page) => {
      let is_blocks = j_str_or(page, "storage_mode", "") == "blocks"
      let stored_title = j_str(page, "title")
      let has_title = match stored_title {
        Some(t) => t.length() > 0
        None => false
      }
      let is_section_hash = match block_id {
        Some(b) => str_starts_with(b, "section:")
        None => false
      }
      let needs_body = is_section_hash || (!has_title && is_blocks)
      let has_published = match page.get("published_at") {
        Some(String(s)) => s.length() > 0
        _ => false
      }
      {
        page_exists: true,
        needs_body,
        is_blocks,
        restricted,
        published: has_published && !restricted,
        public_id: j_str(page, "public_id"),
        public_slug: j_str(page, "public_slug"),
        stored_title,
      }
    }
  }
}

///|
#export_name("resolveSharedReadAudience")
pub fn resolve_shared_read_audience(
  rows_json : String,
  page_id : String,
  member_page_ids : FixedArray[String],
  guest_page_ids : FixedArray[String],
  max_depth : Int,
) -> SharedReadAudiencePlan {
  let arr = parse_json_arr(rows_json).unwrap_or([])
  let by_id : Map[String, Map[String, Json]] = Map([])
  let all_ids : Array[String] = []
  for item in arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
          all_ids.push(pid)
        }
      }
      _ => ()
    }
  }
  let member_set = str_set_from_fixed(member_page_ids)
  let guest_set = str_set_from_fixed(guest_page_ids)
  let target_shared = shared_through_map(by_id, page_id, guest_set, max_depth)
  let audience = if is_public_map(by_id, page_id, max_depth) {
    "public"
  } else if member_set.contains(page_id) {
    "member"
  } else if target_shared is Some(_) {
    "guest"
  } else {
    "none"
  }
  let visible : Array[String] = []
  if audience != "none" {
    for pid in all_ids {
      if is_public_map(by_id, pid, max_depth) ||
        member_set.contains(pid) ||
        shared_through_map(by_id, pid, guest_set, max_depth) is Some(_) {
        visible.push(pid)
      }
    }
  }
  {
    audience,
    shared_through_page_id: target_shared,
    visible_page_ids: fixed_from_array(visible),
  }
}

///|
#export_name("decideResolveByPublicId")
pub fn decide_resolve_by_public_id(
  rows_json : String,
  target_id : String,
  route_public_id : String,
  is_member_reader : Bool,
  guest_page_ids : FixedArray[String],
  max_depth : Int,
) -> ResolvePublicIdDecision {
  let arr = parse_json_arr(rows_json).unwrap_or([])
  let by_id : Map[String, Map[String, Json]] = Map([])
  for item in arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
        }
      }
      _ => ()
    }
  }
  let target = match by_id.get(target_id) {
    Some(r) => r
    None =>
      return { ok: false, audience: "", published: false, public_slug: None }
  }
  match j_str(target, "public_id") {
    Some(pid) =>
      if pid.length() > 0 && pid != route_public_id {
        return { ok: false, audience: "", published: false, public_slug: None }
      }
    None => ()
  }
  let published = is_public_map(by_id, target_id, max_depth)
  let public_slug = j_str(target, "public_slug")
  if is_member_reader {
    return { ok: true, audience: "member", published, public_slug }
  }
  let guest_set = str_set_from_fixed(guest_page_ids)
  if shared_through_map(by_id, target_id, guest_set, max_depth) is Some(_) {
    return { ok: true, audience: "guest", published, public_slug }
  }
  if published {
    return { ok: true, audience: "public", published: true, public_slug }
  }
  { ok: false, audience: "", published: false, public_slug: None }
}

///|
#export_name("projectPageSharingJson")
pub fn project_page_sharing_json(
  tree_json : String,
  page_id : String,
  people_json : String,
  guests_json : String,
  max_depth : Int,
  unnamed_title : String,
) -> String? {
  let arr = match parse_json_arr(tree_json) {
    Some(a) => a
    None => return None
  }
  let by_id : Map[String, Map[String, Json]] = Map([])
  for item in arr {
    match item {
      Object(m) => {
        let pid = j_str_or(m, "page_id", "")
        if pid.length() > 0 {
          by_id[pid] = m
        }
      }
      _ => ()
    }
  }
  let row = match by_id.get(page_id) {
    Some(r) => r
    None => return None
  }
  let mut restricted_by : Json = Json::null()
  let mut cur = match j_str(row, "parent_page_id") {
    Some(pid) => if pid.length() > 0 { by_id.get(pid) } else { None }
    None => None
  }
  let mut depth = 0
  while cur is Some(r) && depth <= max_depth {
    if j_str_or(r, "access_mode", "") == "restricted" {
      let rb : Map[String, Json] = Map([])
      rb["pageId"] = Json::string(j_str_or(r, "page_id", ""))
      rb["title"] = Json::string(j_str(r, "title").unwrap_or(unnamed_title))
      restricted_by = Json::object(rb)
      break
    }
    depth = depth + 1
    cur = match j_str(r, "parent_page_id") {
      Some(pid) => if pid.length() > 0 { by_id.get(pid) } else { None }
      None => None
    }
  }
  let people_out : Array[Json] = []
  for item in parse_json_arr(people_json).unwrap_or([]) {
    match item {
      Object(p) => {
        let uid = j_str_or(p, "user_id", "")
        let disp = j_str_or(p, "display_name", "")
        let email = j_str(p, "email")
        let name = if disp.length() > 0 {
          disp
        } else {
          match email {
            Some(e) => if e.length() > 0 { e } else { uid }
            None => uid
          }
        }
        let po : Map[String, Json] = Map([])
        po["userId"] = Json::string(uid)
        po["access"] = Json::string(j_str_or(p, "access", "read"))
        po["name"] = Json::string(name)
        po["email"] = match email {
          Some(e) => Json::string(e)
          None => Json::null()
        }
        people_out.push(Json::object(po))
      }
      _ => ()
    }
  }
  let guests_out : Array[Json] = []
  for item in parse_json_arr(guests_json).unwrap_or([]) {
    match item {
      Object(g) => {
        let go : Map[String, Json] = Map([])
        go["email"] = Json::string(j_str_or(g, "email", ""))
        go["invitedAt"] = Json::string(j_str_or(g, "created_at", ""))
        go["openedAt"] = match j_str(g, "opened_at") {
          Some(s) => Json::string(s)
          None => Json::null()
        }
        guests_out.push(Json::object(go))
      }
      _ => ()
    }
  }
  let open_to_all = j_bool(row, "openToAll")
  let has_published = match row.get("published_at") {
    Some(String(s)) => s.length() > 0
    _ => false
  }
  let published = has_published && open_to_all
  let out : Map[String, Json] = Map([])
  out["accessMode"] = Json::string(j_str_or(row, "access_mode", "open"))
  out["restrictedBy"] = restricted_by
  out["people"] = Json::array(people_out)
  out["guests"] = Json::array(guests_out)
  out["published"] = Json::boolean(published)
  out["publicId"] = match j_str(row, "public_id") {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["publicSlug"] = match j_str(row, "public_slug") {
    Some(s) => Json::string(s)
    None => Json::null()
  }
  out["publicHistoryEnabled"] = Json::boolean(
    published && j_bool(row, "public_history_enabled"),
  )
  Some(json_stringify_obj(out))
}

///|
#export_name("validateGuestEmailsBatch")
pub fn validate_guest_emails_batch(
  raw_emails : FixedArray[String],
  is_array : Bool,
  max_per_request : Int,
) -> GuestEmailBatchValidation {
  if !is_array ||
    raw_emails.length() == 0 ||
    raw_emails.length() > max_per_request {
    return {
      ok: false,
      emails: [],
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some(
        "share with 1 to " +
        max_per_request.to_string() +
        " addresses at once",
      ),
    }
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < raw_emails.length(); i = i + 1 {
    let raw = raw_emails[i]
    match is_valid_guest_email(raw) {
      None =>
        return {
          ok: false,
          emails: [],
          error_code: Some("invalid_guest_email"),
          error_status: 400,
          error_message: Some(slice_str(raw, 0, 320) + " is not an email address"),
        }
      Some(email) =>
        if !seen.contains(email) {
          seen[email] = true
          out.push(email)
        }
    }
  }
  {
    ok: true,
    emails: fixed_from_array(out),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("isValidPageLinkSource")
pub fn is_valid_page_link_source(source : String) -> Bool {
  source == "jev" ||
  source == "reference" ||
  source == "manual" ||
  source == "migration"
}

///|
#export_name("filterLinkReferenceIds")
pub fn filter_link_reference_ids(
  page_ids : FixedArray[String],
  short_page_ids : FixedArray[String],
) -> LinkReferenceFilterResult {
  let direct_dedup = dedupe_strings(page_ids)
  let direct : Array[String] = []
  for id in direct_dedup {
    if is_uuid_lower_or_dash_36(id) {
      direct.push(id)
    }
  }
  let short_dedup = dedupe_strings(short_page_ids)
  let short_cap = if short_dedup.length() < 10 { short_dedup.length() } else { 10 }
  let short_out : Array[String] = []
  for i = 0; i < short_cap; i = i + 1 {
    short_out.push(short_dedup[i])
  }
  {
    direct_page_ids: fixed_from_array(direct),
    short_page_ids: fixed_from_array(short_out),
  }
}

///|
#export_name("mergeUniqueCappedIds")
pub fn merge_unique_capped_ids(
  first : FixedArray[String],
  second : FixedArray[String],
  cap : Int,
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < first.length() && out.length() < cap; i = i + 1 {
    let id = first[i]
    if !seen.contains(id) {
      seen[id] = true
      out.push(id)
    }
  }
  for i = 0; i < second.length() && out.length() < cap; i = i + 1 {
    let id = second[i]
    if !seen.contains(id) {
      seen[id] = true
      out.push(id)
    }
  }
  fixed_from_array(out)
}

///|
#export_name("validatePageLinksQuery")
pub fn validate_page_links_query(
  has_page_id : Bool,
  has_conversation_id : Bool,
) -> PageLinksQueryValidation {
  if has_page_id == has_conversation_id {
    return {
      ok: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("name exactly one of pageId or conversationId"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("planCommentUpdateGuard")
pub fn plan_comment_update_guard(
  has_status : Bool,
  principal_kind : String,
  has_run_proof : Bool,
) -> CommentUpdateGuardPlan {
  {
    needs_edit: has_status,
    include_agent_reader: principal_kind == "agent" && has_run_proof,
  }
}

///|
#export_name("projectPublicHistoryRevisionsJson")
pub fn project_public_history_revisions_json(
  head_revision : Double,
  rows_json : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for item in rows {
    match item {
      Object(row) => {
        let authors_out : Array[Json] = []
        match j_arr(row, "authors_json") {
          Some(authors) =>
            for a in authors {
              match a {
                Object(am) => {
                  let kind = j_str_or(am, "kind", "")
                  let label = j_str_or(am, "label", "")
                  let ao : Map[String, Json] = Map([])
                  ao["kind"] = Json::string(kind)
                  ao["id"] = Json::string(kind + ":" + label)
                  ao["label"] = Json::string(label)
                  authors_out.push(Json::object(ao))
                }
                _ => ()
              }
            }
          None => ()
        }
        let ro : Map[String, Json] = Map([])
        ro["revision"] = Json::number(j_num(row, "revision").unwrap_or(0.0))
        ro["kind"] = Json::string(j_str_or(row, "kind", "edit"))
        ro["authors"] = Json::array(authors_out)
        ro["conversationIds"] = Json::array([])
        ro["basedOnRevision"] = match j_num(row, "based_on_revision") {
          Some(n) => Json::number(n)
          None => Json::null()
        }
        ro["createdAt"] = Json::string(j_str_or(row, "created_at", ""))
        out.push(Json::object(ro))
      }
      _ => ()
    }
  }
  let res : Map[String, Json] = Map([])
  res["headRevision"] = Json::number(head_revision)
  res["revisions"] = Json::array(out)
  json_stringify_obj(res)
}

///|
#export_name("assembleAgentsOnPagesJson")
pub fn assemble_agents_on_pages_json(
  rows_json : String,
  open_discussions_json : String,
  readable_ids : FixedArray[String],
  presence_json : String,
) -> String {
  let readable = str_set_from_fixed(readable_ids)
  let discussions_by_page : Map[String, Array[Json]] = Map([])
  let page_order : Array[String] = []
  let page_seen : Map[String, Bool] = Map([])
  fn track_page(pid : String) -> Unit {
    if !page_seen.contains(pid) {
      page_seen[pid] = true
      page_order.push(pid)
    }
  }

  for item in parse_json_arr(open_discussions_json).unwrap_or([]) {
    match item {
      Object(row) => {
        let pid = j_str_or(row, "page_id", "")
        if readable.contains(pid) {
          let cid = j_str_or(row, "conversation_id", "")
          let list = match discussions_by_page.get(pid) {
            Some(l) => l
            None => {
              let l : Array[Json] = []
              discussions_by_page[pid] = l
              l
            }
          }
          list.push(Json::string(cid))
        }
      }
      _ => ()
    }
  }
  let presence_map = parse_json_obj(presence_json).unwrap_or(Map([]))
  let agents_by_page : Map[String, Array[Json]] = Map([])
  let sectioned_set : Map[String, Bool] = Map([])
  let sectioned_ids : Array[Json] = []
  for item in parse_json_arr(rows_json).unwrap_or([]) {
    match item {
      Object(row) => {
        let pid = j_str_or(row, "page_id", "")
        if !readable.contains(pid) {
          continue
        }
        let cid = j_str_or(row, "conversation_id", "")
        let seen_ms = j_num(row, "last_seen_ms").unwrap_or(0.0)
        let block_id = j_str_or(row, "block_id", "")
        let activity = if j_str_or(row, "source", "") == "edit" {
          "editing"
        } else {
          "viewing"
        }
        match j_arr(presence_map, cid) {
          Some(p_list) =>
            for p_item in p_list {
              match p_item {
                Object(pm) => {
                  let conn_ms = j_num(pm, "connectedAtMs").unwrap_or(0.0)
                  if conn_ms > seen_ms {
                    continue
                  }
                  let agent : Map[String, Json] = Map([])
                  for k, v in pm {
                    if k != "connectedAt" && k != "connectedAtMs" {
                      agent[k] = v
                    }
                  }
                  agent["conversationId"] = Json::string(cid)
                  agent["activity"] = Json::string(activity)
                  agent["blockId"] = Json::string(block_id)
                  let list = match agents_by_page.get(pid) {
                    Some(l) => l
                    None => {
                      let l : Array[Json] = []
                      agents_by_page[pid] = l
                      l
                    }
                  }
                  list.push(Json::object(agent))
                  track_page(pid)
                  if block_id.length() > 0 && !sectioned_set.contains(pid) {
                    sectioned_set[pid] = true
                    sectioned_ids.push(Json::string(pid))
                  }
                }
                _ => ()
              }
            }
          None => ()
        }
      }
      _ => ()
    }
  }
  for pid, _ in discussions_by_page {
    track_page(pid)
  }
  let pages_out : Array[Json] = []
  let all_discussions_seen : Map[String, Bool] = Map([])
  let all_discussions : Array[Json] = []
  for pid in page_order {
    let po : Map[String, Json] = Map([])
    po["pageId"] = Json::string(pid)
    po["agents"] = Json::array(agents_by_page.get(pid).unwrap_or([]))
    let discs = discussions_by_page.get(pid).unwrap_or([])
    po["discussions"] = Json::array(discs)
    for d in discs {
      match d {
        String(s) =>
          if !all_discussions_seen.contains(s) {
            all_discussions_seen[s] = true
            all_discussions.push(Json::string(s))
          }
        _ => ()
      }
    }
    pages_out.push(Json::object(po))
  }
  let res : Map[String, Json] = Map([])
  res["pages"] = Json::array(pages_out)
  res["sectionedPageIds"] = Json::array(sectioned_ids)
  res["allDiscussions"] = Json::array(all_discussions)
  json_stringify_obj(res)
}
