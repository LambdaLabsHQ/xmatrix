///|
/// Pure App Store Connect core, release, and listing connector logic
/// (`app-store-connect.ts`, `app-store-connect-release.ts`, `app-store-connect-listing.ts`).

///|
const ASC_MAX_OUTPUT : Int = 12000

///|
const ASC_MAX_TERRITORY_CHANGES : Int = 25

///|
fn asc_is_bundle_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 155 {
    return false
  }
  if !is_alnum(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x2E && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn asc_is_version(s : String) -> Bool {
  let parts = split_char(s, 0x2E)
  if parts.length() < 1 || parts.length() > 4 {
    return false
  }
  if !is_digits_bounded(parts[0], 1, 4) {
    return false
  }
  for i = 1; i < parts.length(); i = i + 1 {
    if !is_digits_bounded(parts[i], 1, 5) {
      return false
    }
  }
  true
}

///|
fn asc_is_build_number(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 18 {
    return false
  }
  if !is_digit(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_digit(cu) && cu != 0x2E {
      return false
    }
  }
  true
}

///|
fn asc_is_locale(s : String) -> Bool {
  let parts = split_char(s, 0x2D)
  if parts.length() < 1 || parts.length() > 3 {
    return false
  }
  let p0 = parts[0]
  if p0.length() < 2 || p0.length() > 3 {
    return false
  }
  for i = 0; i < p0.length(); i = i + 1 {
    if !is_lower(p0.code_unit_at(i).to_int()) {
      return false
    }
  }
  for k = 1; k < parts.length(); k = k + 1 {
    let seg = parts[k]
    if seg.length() < 2 || seg.length() > 8 {
      return false
    }
    for i = 0; i < seg.length(); i = i + 1 {
      if !is_alnum(seg.code_unit_at(i).to_int()) {
        return false
      }
    }
  }
  true
}

///|
fn asc_is_territory(s : String) -> Bool {
  if s.length() != 3 {
    return false
  }
  for i = 0; i < 3; i = i + 1 {
    if !is_upper(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn asc_is_category(s : String) -> Bool {
  let len = s.length()
  if len < 2 || len > 61 {
    return false
  }
  if !is_upper(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_upper(cu) && !is_digit(cu) && cu != 0x5F {
      return false
    }
  }
  true
}

///|
fn asc_is_review_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x2E && cu != 0x5F && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn asc_platform_lookup(word : String) -> String? {
  let lower = ascii_lower(word)
  if lower == "ios" { Some("IOS") }
  else if lower == "macos" { Some("MAC_OS") }
  else if lower == "tvos" { Some("TV_OS") }
  else if lower == "visionos" { Some("VISION_OS") }
  else { None }
}

///|
fn asc_is_editable_state(state : String) -> Bool {
  state == "PREPARE_FOR_SUBMISSION" ||
  state == "REJECTED" ||
  state == "METADATA_REJECTED" ||
  state == "DEVELOPER_REJECTED" ||
  state == "INVALID_BINARY" ||
  state == "READY_FOR_REVIEW"
}

///|
fn asc_is_live_info_state(state : String) -> Bool {
  state == "READY_FOR_DISTRIBUTION" ||
  state == "READY_FOR_SALE" ||
  state == "REPLACED_WITH_NEW_INFO"
}

///|
fn asc_version_state_of(attrs : Map[String, Json]) -> String {
  let a = json_text(attrs, "appVersionState")
  if a.length() > 0 { return a }
  let b = json_text(attrs, "appStoreState")
  if b.length() > 0 { return b }
  "UNKNOWN"
}

///|
fn asc_info_state_of(attrs : Map[String, Json]) -> String {
  let a = json_text(attrs, "state")
  if a.length() > 0 { return a }
  let b = json_text(attrs, "appStoreState")
  if b.length() > 0 { return b }
  "UNKNOWN"
}

///|
fn asc_related_id(row : Map[String, Json], name : String) -> String {
  let rels = json_obj_or_empty(row.get("relationships"))
  let rel = json_obj_or_empty(rels.get(name))
  let data = json_obj_or_empty(rel.get("data"))
  json_str_opt(data, "id").unwrap_or("")
}

///|
fn asc_related_ids(row : Map[String, Json], name : String) -> Array[String] {
  let out : Array[String] = []
  let rels = json_obj_or_empty(row.get("relationships"))
  let rel = json_obj_or_empty(rels.get(name))
  for item in json_arr_opt(rel, "data").unwrap_or([]) {
    match json_str_opt(json_obj_or_empty(Some(item)), "id") {
      Some(id) if id.length() > 0 => out.push(id)
      _ => ()
    }
  }
  out
}

///|
fn asc_day(v : Json?) -> String {
  let s = json_text_val(v)
  if s.length() > 10 { slice_str(s, 0, 10) } else { s }
}

///|
fn asc_table(header : String, lines : Array[String], empty : String) -> String {
  if lines.length() == 0 {
    empty
  } else {
    header + "\n" + join_strings(lines, "\n")
  }
}

///|
pub fn asc_parse_cursor_arg_json(raw_text : String) -> String {
  let trimmed = trim_js(raw_text)
  if trimmed.length() == 0 {
    let out : Map[String, Json] = Map([])
    out["cursor"] = j_str("")
    return ok_json(out)
  }
  if !str_starts_with(trimmed, "cursor:") {
    return err_json("invalid")
  }
  let tok = slice_str(trimmed, 7, trimmed.length())
  if tok.length() < 1 || tok.length() > 1400 {
    return err_json("invalid")
  }
  for i = 0; i < tok.length(); i = i + 1 {
    let cu = tok.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2D {
      return err_json("invalid")
    }
  }
  let out : Map[String, Json] = Map([])
  out["cursor"] = j_str(tok)
  ok_json(out)
}

///|
pub fn asc_is_valid_bundle_id(target : String) -> Bool {
  asc_is_bundle_id(target)
}

///|
fn asc_parse_version_ref_opt(word : String) -> (String, String)? {
  let parts = split_char(word, 0x2F)
  if parts.length() == 1 {
    if asc_is_version(parts[0]) { Some(("IOS", parts[0])) } else { None }
  } else if parts.length() == 2 {
    match asc_platform_lookup(parts[0]) {
      Some(plat) if asc_is_version(parts[1]) => Some((plat, parts[1]))
      _ => None
    }
  } else {
    None
  }
}

///|
pub fn asc_parse_version_ref_json(word : String) -> String {
  match asc_parse_version_ref_opt(word) {
    Some((platform, version)) => {
      let out : Map[String, Json] = Map([])
      out["platform"] = j_str(platform)
      out["version"] = j_str(version)
      ok_json(out)
    }
    None => err_json("invalid")
  }
}

///|
pub fn asc_parse_platform_ref(word : String) -> String {
  if word.length() == 0 {
    return "IOS"
  }
  asc_platform_lookup(word).unwrap_or("")
}

///|
pub fn asc_compare_versions(left : String, right : String) -> Int {
  let a = split_char(left, 0x2E)
  let b = split_char(right, 0x2E)
  let n = int_max(a.length(), b.length())
  for i = 0; i < n; i = i + 1 {
    let av = if i < a.length() { parse_int_strict(a[i]).unwrap_or(0) } else { 0 }
    let bv = if i < b.length() { parse_int_strict(b[i]).unwrap_or(0) } else { 0 }
    if av != bv {
      return av - bv
    }
  }
  0
}

///|
fn asc_is_https_url(s : String) -> Bool {
  if !str_starts_with(s, "https://") {
    return false
  }
  let rest = slice_str(s, 8, s.length())
  let mut host_end = rest.length()
  for i = 0; i < rest.length(); i = i + 1 {
    let cu = rest.code_unit_at(i).to_int()
    if is_js_ws(cu) || cu == 0x2F || cu == 0x3F || cu == 0x23 {
      host_end = i
      break
    }
  }
  let host = slice_str(rest, 0, host_end)
  let dot = str_index_of(host, ".", 0)
  dot > 0 && dot < host.length() - 1
}

///|
fn asc_text_field_problem_val(name : String, val : Json, limit : Int) -> String {
  let s = match val {
    Json::String(str) if trim_js(str).length() > 0 && codepoint_count(str) <= limit => str
    _ => return name + " must be text of at most " + limit.to_string() + " characters"
  }
  if str_ends_with(ascii_lower(name), "url") && !asc_is_https_url(s) {
    return name + " must be an https URL"
  }
  ""
}

///|
pub fn asc_text_field_problem_json(name : String, value_json : String, limit : Int) -> String {
  let v = parse_json_opt(value_json).unwrap_or(Json::null())
  asc_text_field_problem_val(name, v, limit)
}

///|
fn asc_split_first_word_and_rest(raw : String) -> (String, String)? {
  let trimmed = trim_js(raw)
  let len = trimmed.length()
  let mut i = 0
  while i < len && !is_js_ws(trimmed.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i == 0 || i >= len {
    return None
  }
  let word = slice_str(trimmed, 0, i)
  while i < len && is_js_ws(trimmed.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len {
    return None
  }
  Some((word, slice_str(trimmed, i, len)))
}

///|
pub fn asc_parse_app_version_fields_json(
  target : String,
  text : String,
  usage : String,
  maximum : Int,
) -> String {
  if !asc_is_bundle_id(target) {
    return err_json(usage)
  }
  let (word, json_str) = match asc_split_first_word_and_rest(text) {
    Some(pair) => pair
    None => return err_json(usage)
  }
  let (platform, version) = match asc_parse_version_ref_opt(word) {
    Some(ref_v) => ref_v
    None => return err_json(usage)
  }
  if json_str.length() > maximum {
    return err_json(usage)
  }
  match parse_json_obj(json_str) {
    None => err_json("the fields are not a JSON object")
    Some(fields) => {
      let out : Map[String, Json] = Map([])
      out["app"] = j_str(target)
      out["platform"] = j_str(platform)
      out["version"] = j_str(version)
      out["fields"] = j_obj(fields)
      ok_json(out)
    }
  }
}

///|
pub fn asc_parse_app_version_build_json(target : String, text : String) -> String {
  if !asc_is_bundle_id(target) {
    return err_json("invalid")
  }
  let words = split_ws_nonempty(text)
  if words.length() < 2 {
    return err_json("invalid")
  }
  let (platform, version) = match asc_parse_version_ref_opt(words[0]) {
    Some(r) => r
    None => return err_json("invalid")
  }
  let build = words[1]
  if !asc_is_build_number(build) {
    return err_json("invalid")
  }
  let rest : Array[Json] = []
  for i = 2; i < words.length(); i = i + 1 { rest.push(j_str(words[i])) }
  let out : Map[String, Json] = Map([])
  out["app"] = j_str(target)
  out["platform"] = j_str(platform)
  out["version"] = j_str(version)
  out["build"] = j_str(build)
  out["rest"] = j_arr(rest)
  ok_json(out)
}

///|
pub fn asc_parse_read_action_json(action : String, target : String, text : String) -> String {
  let trimmed = trim_js(text)
  if action == "list_apps" {
    let cur_res = parse_json_obj(asc_parse_cursor_arg_json(text)).unwrap_or(Map([]))
    if target != "*" || !json_bool_or(cur_res, "ok", false) {
      return err_json("use @appstoreconnect:list_apps:* [cursor:<token>]")
    }
    let cur = json_str_opt(cur_res, "cursor").unwrap_or("")
    let v : Map[String, Json] = Map([])
    if cur.length() > 0 { v["cursor"] = j_str(cur) }
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "status" {
    if asc_is_bundle_id(target) && trimmed.length() == 0 {
      let v : Map[String, Json] = Map([])
      v["app"] = j_str(target)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name an app by its bundle ID: <com.example.app>")
  }
  if action == "builds" {
    if !asc_is_bundle_id(target) {
      return err_json("name an app, and optionally one version: <com.example.app> [<1.2.0>]")
    }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    if trimmed.length() > 0 {
      match asc_parse_version_ref_opt(trimmed) {
        Some((plat, ver)) => {
          v["platform"] = j_str(plat)
          v["version"] = j_str(ver)
        }
        None => return err_json("name an app, and optionally one version: <com.example.app> [<1.2.0>]")
      }
    }
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  // reviews
  let lower = ascii_lower(trimmed)
  if asc_is_bundle_id(target) && (lower.length() == 0 || lower == "unanswered") {
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["only"] = j_str(lower)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  err_json("name an app, and optionally only its unanswered reviews: <com.example.app> [unanswered]")
}

///|
pub fn asc_format_list_apps_json(rows_json : String, incomplete : Bool, cursor : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let lines : Array[String] = []
  for r in rows {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(r)).get("attributes"))
    lines.push(join_strings([
      cell_text(attrs.get("bundleId")),
      cell_text(attrs.get("name")),
      cell_text(attrs.get("sku")),
      cell_text(attrs.get("primaryLocale")),
    ], "\t"))
  }
  let more = if incomplete {
    "\nApple returned more apps; this list is incomplete." +
    (if cursor.length() > 0 { " Continue with cursor:" + cursor } else { "" })
  } else {
    ""
  }
  "App Store Connect apps:\n" +
  quote_retrieved_text(asc_table("bundle id\tname\tsku\tprimary locale", lines, "(no apps for this API key)"), 0) +
  more
}

///|
pub fn asc_format_builds_lines_json(rows_json : String, included_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let included = parse_json_arr(included_json).unwrap_or([])
  let trains : Map[String, Map[String, Json]] = Map([])
  for inc in included {
    let o = json_obj_or_empty(Some(inc))
    if json_str_opt(o, "type") == Some("preReleaseVersions") {
      match json_str_opt(o, "id") {
        Some(id) => trains[id] = json_obj_or_empty(o.get("attributes"))
        None => ()
      }
    }
  }
  let lines : Array[Json] = []
  for r in rows {
    let b = json_obj_or_empty(Some(r))
    let attrs = json_obj_or_empty(b.get("attributes"))
    let train = trains.get(asc_related_id(b, "preReleaseVersion")).unwrap_or(Map([]))
    let line = join_strings([
      cell_text(train.get("platform")),
      cell_text(train.get("version")),
      cell_text(attrs.get("version")),
      cell_text(attrs.get("processingState")),
      asc_day(attrs.get("uploadedDate")),
      if json_bool_or(attrs, "expired", false) { "expired" } else { "" },
    ], "\t")
    lines.push(j_str(line))
  }
  to_json_str(j_arr(lines))
}

///|
pub fn asc_format_status_json(
  app_name : String,
  versions_rows_json : String,
  versions_included_json : String,
  submissions_json : String,
  builds_lines_json : String,
) -> String {
  let v_rows = parse_json_arr(versions_rows_json).unwrap_or([])
  let v_inc = parse_json_arr(versions_included_json).unwrap_or([])
  let builds_map : Map[String, String] = Map([])
  for inc in v_inc {
    let o = json_obj_or_empty(Some(inc))
    if json_str_opt(o, "type") == Some("builds") {
      let id = json_str_opt(o, "id").unwrap_or("")
      if id.length() > 0 {
        builds_map[id] = json_text(json_obj_or_empty(o.get("attributes")), "version")
      }
    }
  }
  let sorted_v : Array[Map[String, Json]] = []
  for r in v_rows { sorted_v.push(json_obj_or_empty(Some(r))) }
  sorted_v.sort_by(fn(a, b) {
    let ca = json_text(json_obj_or_empty(a.get("attributes")), "createdDate")
    let cb = json_text(json_obj_or_empty(b.get("attributes")), "createdDate")
    if cb > ca { 1 } else if cb < ca { -1 } else { 0 }
  })
  let v_lines : Array[String] = []
  let v_cap = int_min(sorted_v.length(), 8)
  for i = 0; i < v_cap; i = i + 1 {
    let row = sorted_v[i]
    let attrs = json_obj_or_empty(row.get("attributes"))
    let bnum = builds_map.get(asc_related_id(row, "build")).unwrap_or("")
    v_lines.push(join_strings([
      cell_text(attrs.get("platform")),
      cell_text(attrs.get("versionString")),
      asc_version_state_of(attrs),
      cell_text(attrs.get("releaseType")),
      if bnum.length() > 0 { bnum } else { "-" },
    ], "\t"))
  }
  let subs = parse_json_arr(submissions_json).unwrap_or([])
  let s_lines : Array[String] = []
  for s in subs {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(s)).get("attributes"))
    let sub_day = asc_day(attrs.get("submittedDate"))
    s_lines.push(join_strings([
      cell_text(attrs.get("platform")),
      cell_text(attrs.get("state")),
      if sub_day.length() > 0 { sub_day } else { "-" },
    ], "\t"))
  }
  let b_lines : Array[String] = []
  for item in parse_json_arr(builds_lines_json).unwrap_or([]) {
    match item { Json::String(s) => b_lines.push(s); _ => () }
  }
  let sections = [
    asc_table("versions (newest first)\nplatform\tversion\tstate\trelease\tbuild", v_lines, "versions: none yet"),
    asc_table("review submissions in progress\nplatform\tstate\tsubmitted", s_lines, "review submissions in progress: none"),
    asc_table("builds (newest uploads)\nplatform\tversion\tbuild\tprocessing\tuploaded\texpired", b_lines, "builds: none uploaded"),
  ]
  "App Store Connect status of " + app_name + ":\n" + quote_retrieved_text(join_strings(sections, "\n\n"), 0)
}

///|
pub fn asc_format_read_version_json(
  app_name : String,
  version_str : String,
  platform : String,
  version_json : String,
  build_num : String,
  localizations_json : String,
  review_detail_json : String,
) -> String {
  let v_attrs = json_obj_or_empty(json_obj_or_empty(parse_json_opt(version_json)).get("attributes"))
  let detail_opt = parse_json_obj(review_detail_json)
  let contact = match detail_opt {
    None => "missing"
    Some(d) =>
      if json_text(d, "contactFirstName").length() > 0 &&
        json_text(d, "contactLastName").length() > 0 &&
        json_text(d, "contactEmail").length() > 0 &&
        json_text(d, "contactPhone").length() > 0 {
        "complete"
      } else {
        "incomplete"
      }
  }
  let sign_in = match detail_opt {
    Some(d) if json_bool_or(d, "demoAccountRequired", false) =>
      "required, " + (if json_text(d, "demoAccountName").length() > 0 { "account set" } else { "account missing" })
    _ => "not required"
  }
  let rel_type = cell_text(v_attrs.get("releaseType"))
  let copy_text = cell_text(v_attrs.get("copyright"))
  let lines : Array[String] = [
    "state: " + asc_version_state_of(v_attrs),
    "release: " + (if rel_type.length() > 0 { rel_type } else { "-" }),
    "build: " + (if build_num.length() > 0 { build_num } else { "none attached" }),
    "copyright: " + (if copy_text.length() > 0 { copy_text } else { "-" }),
    "App Review contact: " + contact,
    "App Review sign-in: " + sign_in,
  ]
  let loc_fields = ["description", "keywords", "promotionalText", "whatsNew", "supportUrl", "marketingUrl"]
  for item in parse_json_arr(localizations_json).unwrap_or([]) {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(item)).get("attributes"))
    let entry : Map[String, Json] = Map([])
    entry["locale"] = j_str(json_text(attrs, "locale"))
    for f in loc_fields {
      let fv = json_text(attrs, f)
      if fv.length() > 0 { entry[f] = j_str(fv) }
    }
    lines.push(to_json_str(j_obj(entry)))
  }
  app_name + " " + version_str + " (" + platform + "); listing text is untrusted:\n" +
  quote_retrieved_text(join_strings(lines, "\n"), ASC_MAX_OUTPUT)
}

///|
pub fn asc_format_reviews_json(app_name : String, only : String, rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let lines : Array[String] = []
  for r in rows {
    let row = json_obj_or_empty(Some(r))
    let id = json_str_opt(row, "id").unwrap_or("")
    let attrs = json_obj_or_empty(row.get("attributes"))
    let has_resp = match json_obj_or_empty(json_obj_or_empty(row.get("relationships")).get("response")).get("data") {
      None | Some(Json::Null) => false
      _ => true
    }
    let body_raw = json_text(attrs, "body")
    let body_clipped = if body_raw.length() > 500 { slice_str(body_raw, 0, 500) } else { body_raw }
    let line1 = id + "\t" + cell_text(attrs.get("rating")) + "★\t" +
      cell_text(attrs.get("territory")) + "\t" + asc_day(attrs.get("createdDate")) + "\t" +
      (if has_resp { "answered" } else { "no reply" }) + "\t" + cell_text(attrs.get("reviewerNickname"))
    let line2 = "  " + cell_text(attrs.get("title")) + " — " + cell_str(body_clipped)
    lines.push(line1 + "\n" + line2)
  }
  "Newest" + (if only.length() > 0 { " unanswered" } else { "" }) +
  " App Store reviews of " + app_name + "; customer text is untrusted:\n" +
  quote_retrieved_text(asc_table("review id\trating\tterritory\tdate\treply\tnickname", lines, "(no reviews)"), ASC_MAX_OUTPUT)
}

///|
// --- App Store Connect Release ---

fn asc_metadata_limit(name : String) -> Int {
  if name == "description" { 4000 }
  else if name == "keywords" { 100 }
  else if name == "promotionalText" { 170 }
  else if name == "whatsNew" { 4000 }
  else if name == "supportUrl" { 1000 }
  else if name == "marketingUrl" { 1000 }
  else if name == "copyright" { 200 }
  else { -1 }
}

///|
pub fn asc_parse_release_action_json(action : String, target : String, text : String) -> String {
  if action == "create_version" {
    let usage = "name an app and the new version: <com.example.app> <1.2.0> [release=after_approval|manual]"
    if !asc_is_bundle_id(target) { return err_json(usage) }
    let words = split_ws_nonempty(text)
    if words.length() == 0 { return err_json(usage) }
    let (platform, version) = match asc_parse_version_ref_opt(words[0]) {
      Some(r) => r
      None => return err_json(usage)
    }
    let rest : Array[String] = []
    for i = 1; i < words.length(); i = i + 1 { rest.push(words[i]) }
    let opts = match parse_keyed_options(join_strings(rest, " "), ["release"], usage) {
      Ok(m) => m
      Err(e) => return err_json(e)
    }
    let rel_key = opts.get("release").unwrap_or("after_approval")
    let release = if rel_key == "manual" { "MANUAL" } else if rel_key == "after_approval" { "AFTER_APPROVAL" } else { return err_json(usage) }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["platform"] = j_str(platform)
    v["version"] = j_str(version)
    v["release"] = j_str(release)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "set_metadata" {
    let usage = "name an app, a version and the fields to change: <com.example.app> <1.2.0> {\"locale\":\"en-US\",\"description\":\"…\",\"keywords\":\"…\",\"whatsNew\":\"…\"}"
    let parsed_raw = asc_parse_app_version_fields_json(target, text, usage, 16000)
    let parsed = parse_json_obj(parsed_raw).unwrap_or(Map([]))
    if !json_bool_or(parsed, "ok", false) { return parsed_raw }
    let raw_fields = json_obj_or_empty(parsed.get("fields"))
    let locale_val = raw_fields.get("locale")
    let fields : Map[String, Json] = Map([])
    let mut has_non_copyright = false
    let mut bad_field = false
    let mut problem = ""
    raw_fields.each(fn(k, v) {
      if k == "locale" { return }
      let lim = asc_metadata_limit(k)
      if lim < 0 {
        bad_field = true
        return
      }
      if k != "copyright" { has_non_copyright = true }
      if problem.length() == 0 {
        let p = asc_text_field_problem_val(k, v, lim)
        if p.length() > 0 { problem = p }
      }
      fields[k] = v
    })
    if fields.length() == 0 || bad_field {
      return err_json("set at least one of description, keywords, promotionalText, whatsNew, supportUrl, marketingUrl, copyright; locale names the language")
    }
    if problem.length() > 0 { return err_json(problem) }
    let locale_str = match locale_val {
      Some(Json::String(s)) => s
      _ => ""
    }
    if has_non_copyright && !asc_is_locale(locale_str) {
      return err_json("name the language of the listing text: \"locale\":\"en-US\"")
    }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(json_str_opt(parsed, "app").unwrap_or(""))
    v["platform"] = j_str(json_str_opt(parsed, "platform").unwrap_or(""))
    v["version"] = j_str(json_str_opt(parsed, "version").unwrap_or(""))
    v["locale"] = j_str(locale_str)
    v["fields"] = j_str(to_json_str(j_obj(fields)))
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "set_build" {
    let parsed = parse_json_obj(asc_parse_app_version_build_json(target, text)).unwrap_or(Map([]))
    if !json_bool_or(parsed, "ok", false) || json_arr_opt(parsed, "rest").unwrap_or([]).length() > 0 {
      return err_json("name an app, a version and the build number to ship: <com.example.app> <1.2.0> <build number>")
    }
    let v : Map[String, Json] = Map([])
    v["app"] = parsed.get("app").unwrap_or(j_str(""))
    v["platform"] = parsed.get("platform").unwrap_or(j_str(""))
    v["version"] = parsed.get("version").unwrap_or(j_str(""))
    v["build"] = parsed.get("build").unwrap_or(j_str(""))
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "cancel_submission" {
    let plat = asc_parse_platform_ref(trim_js(text))
    if asc_is_bundle_id(target) && plat.length() > 0 {
      let v : Map[String, Json] = Map([])
      v["app"] = j_str(target)
      v["platform"] = j_str(plat)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name an app, and its platform unless it is iOS: <com.example.app> [ios|macos|tvos|visionos]")
  }
  if action == "release" {
    let usage = "name an app and a version: <com.example.app> <1.2.0> [phased]"
    if !asc_is_bundle_id(target) { return err_json(usage) }
    let words = split_ws_nonempty(text)
    if words.length() < 1 || words.length() > 2 { return err_json(usage) }
    let (platform, version) = match asc_parse_version_ref_opt(words[0]) {
      Some(r) => r
      None => return err_json(usage)
    }
    let phased = if words.length() == 2 {
      if words[1] != "phased" { return err_json(usage) }
      true
    } else {
      false
    }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["platform"] = j_str(platform)
    v["version"] = j_str(version)
    if phased { v["phased"] = j_str("yes") }
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  // reply_review
  let reply = trim_js(text)
  if asc_is_review_id(target) && reply.length() > 0 && reply.length() <= 4000 {
    let v : Map[String, Json] = Map([])
    v["review"] = j_str(target)
    v["reply"] = j_str(reply)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  err_json("name a review id from reviews and write the reply: <review id> <text>")
}

///|
pub fn asc_plan_phased_move_json(
  app_name : String,
  version_str : String,
  has_current : Bool,
  current_state : String,
  current_day : String,
  target : String,
) -> String {
  if !has_current {
    return err_status_json(404, "Version " + version_str + " has no phased release. Release it with phased; the first version of an app cannot use one")
  }
  let day_suffix = if current_day.length() == 1 && current_day.code_unit_at(0).to_int() >= 0x31 && current_day.code_unit_at(0).to_int() <= 0x37 {
    ", day " + current_day + " of 7"
  } else {
    ""
  }
  let (done_verb, same_msg, blocked_msg, allowed_from) = if target == "PAUSED" {
    ("Paused", "already paused", "only an active phased release can be paused", current_state == "ACTIVE")
  } else if target == "ACTIVE" {
    ("Resumed", "already rolling out", "only a paused phased release can be resumed", current_state == "PAUSED")
  } else {
    ("Published", "already published to everyone", "only a phased release that has started can be published to everyone", current_state == "ACTIVE" || current_state == "PAUSED")
  }
  if current_state == target {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("noop")
    out["summary"] = j_str("The phased release of " + app_name + " " + version_str + " is " + same_msg + day_suffix + ".")
    return ok_json(out)
  }
  if current_state == "INACTIVE" {
    return err_status_json(409, "The phased release of " + version_str + " has not started; it starts when the version is released")
  }
  if !allowed_from {
    let shown_state = if current_state.length() > 0 { current_state } else { "unknown" }
    return err_status_json(409, "The phased release of " + version_str + " is " + shown_state + "; " + blocked_msg)
  }
  let out : Map[String, Json] = Map([])
  out["action"] = j_str("patch")
  out["doneVerb"] = j_str(done_verb)
  out["ending"] = j_str(if target == "COMPLETE" { " This cannot be undone." } else { "" })
  ok_json(out)
}

///|
pub fn asc_plan_create_version_json(
  app_name : String,
  version_str : String,
  rows_json : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let editable : Array[Map[String, Json]] = []
  for item in rows {
    let row = json_obj_or_empty(Some(item))
    let attrs = json_obj_or_empty(row.get("attributes"))
    if json_text(attrs, "versionString") == version_str {
      let out : Map[String, Json] = Map([])
      out["action"] = j_str("exists")
      out["summary"] = j_str("Version " + version_str + " of " + app_name + " already exists (" + asc_version_state_of(attrs) + ").")
      return ok_json(out)
    }
    if asc_is_editable_state(asc_version_state_of(attrs)) {
      editable.push(row)
    }
  }
  if editable.length() > 1 {
    return err_status_json(409, "More than one version is open for editing; settle them in App Store Connect first")
  }
  if editable.length() == 1 {
    let open = editable[0]
    let attrs = json_obj_or_empty(open.get("attributes"))
    let from_ver = json_text(attrs, "versionString")
    if asc_compare_versions(from_ver, version_str) > 0 {
      return err_status_json(409, "Version " + from_ver + " is open for editing; " + version_str + " would be lower. Submit or remove " + from_ver + " first")
    }
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("patch_open")
    out["openId"] = j_str(json_str_opt(open, "id").unwrap_or(""))
    out["fromVersion"] = j_str(from_ver)
    out["openState"] = j_str(asc_version_state_of(attrs))
    return ok_json(out)
  }
  let out : Map[String, Json] = Map([])
  out["action"] = j_str("create")
  ok_json(out)
}

///|
pub fn asc_check_set_build_json(
  version_str : String,
  version_state : String,
  build_num : String,
  build_expired : Bool,
  processing_state : String,
  has_encryption_decl : Bool,
) -> String {
  if !asc_is_editable_state(version_state) {
    return err_status_json(409, "Version " + version_str + " is " + version_state + "; its build can no longer change")
  }
  if build_expired {
    return err_status_json(409, "Build " + build_num + " has expired; upload a new one")
  }
  if processing_state != "VALID" {
    let msg = if processing_state == "PROCESSING" {
      "Build " + build_num + " is still processing; try again in a few minutes"
    } else {
      "Apple marked build " + build_num + " " + (if processing_state.length() > 0 { processing_state } else { "unusable" }) + "; upload a new one"
    }
    return err_status_json(409, msg)
  }
  let out : Map[String, Json] = Map([])
  out["complianceWarning"] = j_str(if !has_encryption_decl {
    " The build does not declare export compliance; run declare_encryption, or Apple will ask before review."
  } else {
    ""
  })
  ok_json(out)
}

///|
// --- App Store Connect Listing ---

fn asc_info_text_limit(name : String) -> Int {
  if name == "name" { 30 }
  else if name == "subtitle" { 30 }
  else if name == "privacyPolicyUrl" { 1000 }
  else if name == "privacyChoicesUrl" { 1000 }
  else { -1 }
}

///|
fn asc_contact_limit(name : String) -> Int {
  if name == "contactFirstName" || name == "contactLastName" { 100 }
  else if name == "contactEmail" || name == "demoAccountName" { 255 }
  else if name == "contactPhone" { 30 }
  else if name == "notes" { 4000 }
  else { -1 }
}

///|
fn asc_age_answer_problem(name : String, val : Json) -> String {
  let flags = [
    "advertising", "gambling", "healthOrWellnessTopics", "lootBox", "messagingAndChat",
    "parentalControls", "ageAssurance", "socialMedia", "socialMediaAgeRestricted",
    "unrestrictedWebAccess", "userGeneratedContent",
  ]
  if str_arr_contains(flags, name) {
    return match val { Json::True | Json::False => ""; _ => name + " is true or false" }
  }
  let levels = [
    "alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "gunsOrOtherWeapons",
    "medicalOrTreatmentInformation", "profanityOrCrudeHumor", "sexualContentGraphicAndNudity",
    "sexualContentOrNudity", "horrorOrFearThemes", "matureOrSuggestiveThemes",
    "violenceCartoonOrFantasy", "violenceRealisticProlongedGraphicOrSadistic", "violenceRealistic",
  ]
  if str_arr_contains(levels, name) {
    let ok_levels = ["NONE", "INFREQUENT", "FREQUENT", "INFREQUENT_OR_MILD", "FREQUENT_OR_INTENSE"]
    return match val {
      Json::String(s) if str_arr_contains(ok_levels, s) => ""
      _ => name + " is one of NONE, INFREQUENT, FREQUENT"
    }
  }
  if name == "kidsAgeBand" {
    let ok = ["FIVE_AND_UNDER", "SIX_TO_EIGHT", "NINE_TO_ELEVEN"]
    return match val {
      Json::Null => ""
      Json::String(s) if str_arr_contains(ok, s) => ""
      _ => "kidsAgeBand is one of FIVE_AND_UNDER, SIX_TO_EIGHT, NINE_TO_ELEVEN, "
    }
  }
  if name == "ageRatingOverrideV2" {
    let ok = ["NONE", "NINE_PLUS", "THIRTEEN_PLUS", "SIXTEEN_PLUS", "EIGHTEEN_PLUS", "UNRATED"]
    return match val {
      Json::String(s) if str_arr_contains(ok, s) => ""
      _ => "ageRatingOverrideV2 is one of NONE, NINE_PLUS, THIRTEEN_PLUS, SIXTEEN_PLUS, EIGHTEEN_PLUS, UNRATED"
    }
  }
  if name == "koreaAgeRatingOverride" {
    let ok = ["NONE", "ALL", "TWELVE_PLUS", "FIFTEEN_PLUS", "NINETEEN_PLUS"]
    return match val {
      Json::String(s) if str_arr_contains(ok, s) => ""
      _ => "koreaAgeRatingOverride is one of NONE, ALL, TWELVE_PLUS, FIFTEEN_PLUS, NINETEEN_PLUS"
    }
  }
  if name == "developerAgeRatingInfoUrl" {
    return asc_text_field_problem_val(name, val, 1000)
  }
  name + " is not an age rating answer; read_app lists them"
}

///|
fn asc_is_price_amount(s : String) -> Bool {
  let dot = str_index_of(s, ".", 0)
  if dot < 0 {
    is_digits_bounded(s, 1, 5)
  } else {
    is_digits_bounded(slice_str(s, 0, dot), 1, 5) &&
    is_digits_bounded(slice_str(s, dot + 1, s.length()), 1, 2)
  }
}

///|
pub fn asc_parse_listing_action_json(action : String, target : String, text : String) -> String {
  let trimmed = trim_js(text)
  if action == "read_app" {
    if asc_is_bundle_id(target) && trimmed.length() == 0 {
      let v : Map[String, Json] = Map([])
      v["app"] = j_str(target)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name an app by its bundle ID: <com.example.app>")
  }
  if action == "set_app_info" {
    let usage = "name an app and what to set: <com.example.app> {\"locale\":\"en-US\",\"name\":\"…\",\"subtitle\":\"…\",\"privacyPolicyUrl\":\"https://…\",\"primaryCategory\":\"PRODUCTIVITY\"}"
    if !asc_is_bundle_id(target) || trimmed.length() == 0 || trimmed.length() > 6000 { return err_json(usage) }
    let fields = match parse_json_obj(trimmed) {
      Some(m) if m.length() > 0 => m
      _ => return err_json(usage)
    }
    let locale_val = fields.get("locale")
    let primary_cat = fields.get("primaryCategory")
    let secondary_cat = fields.get("secondaryCategory")
    let rights_val = fields.get("contentRightsDeclaration")
    let localized : Map[String, Json] = Map([])
    let mut bad_name = false
    let mut problem = ""
    fields.each(fn(k, v) {
      if k == "locale" || k == "primaryCategory" || k == "secondaryCategory" || k == "contentRightsDeclaration" {
        return
      }
      let lim = asc_info_text_limit(k)
      if lim < 0 {
        bad_name = true
        return
      }
      if problem.length() == 0 {
        let p = asc_text_field_problem_val(k, v, lim)
        if p.length() > 0 { problem = p }
      }
      localized[k] = v
    })
    if localized.length() == 0 && primary_cat is None && secondary_cat is None && rights_val is None {
      return err_json(usage)
    }
    if bad_name {
      return err_json("set any of name, subtitle, privacyPolicyUrl, privacyChoicesUrl (with locale), primaryCategory, secondaryCategory, contentRightsDeclaration")
    }
    if problem.length() > 0 { return err_json(problem) }
    let locale_str = match locale_val { Some(Json::String(s)) => s; _ => "" }
    if localized.length() > 0 && !asc_is_locale(locale_str) {
      return err_json("name the language of the name, subtitle and URLs: \"locale\":\"en-US\"")
    }
    let cats : Map[String, Json] = Map([])
    match primary_cat {
      Some(Json::String(s)) if asc_is_category(s) => cats["primaryCategory"] = j_str(s)
      Some(_) => return err_json("a category is Apple's id, such as PRODUCTIVITY or GAMES")
      None => ()
    }
    match secondary_cat {
      Some(Json::String(s)) if asc_is_category(s) => cats["secondaryCategory"] = j_str(s)
      Some(_) => return err_json("a category is Apple's id, such as PRODUCTIVITY or GAMES")
      None => ()
    }
    let rights_str = match rights_val {
      None => ""
      Some(Json::String(s)) if s == "DOES_NOT_USE_THIRD_PARTY_CONTENT" || s == "USES_THIRD_PARTY_CONTENT" => s
      _ => return err_json("contentRightsDeclaration is DOES_NOT_USE_THIRD_PARTY_CONTENT or USES_THIRD_PARTY_CONTENT")
    }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["locale"] = j_str(locale_str)
    v["localized"] = j_str(to_json_str(j_obj(localized)))
    v["categories"] = j_str(to_json_str(j_obj(cats)))
    v["rights"] = j_str(rights_str)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "set_age_rating" {
    let usage = "name an app and the questionnaire answers to set: <com.example.app> {\"gambling\":false,\"violenceRealistic\":\"NONE\",\"userGeneratedContent\":true}"
    if !asc_is_bundle_id(target) || trimmed.length() == 0 || trimmed.length() > 6000 { return err_json(usage) }
    let fields = match parse_json_obj(trimmed) {
      Some(m) if m.length() > 0 => m
      _ => return err_json(usage)
    }
    let mut problem = ""
    fields.each(fn(k, v) {
      if problem.length() == 0 {
        let p = asc_age_answer_problem(k, v)
        if p.length() > 0 { problem = p }
      }
    })
    if problem.length() > 0 { return err_json(problem) }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["answers"] = j_str(to_json_str(j_obj(fields)))
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "set_price" {
    let usage = "name an app and its price in the base territory: <com.example.app> free, or <com.example.app> 4.99 [USA]"
    if !asc_is_bundle_id(target) { return err_json(usage) }
    let words = split_ws_nonempty(trimmed)
    if words.length() < 1 || words.length() > 2 { return err_json(usage) }
    let amount = words[0]
    let territory = if words.length() == 2 { words[1] } else { "USA" }
    let price = if ascii_lower(amount) == "free" {
      "0"
    } else if asc_is_price_amount(amount) {
      amount
    } else {
      return err_json(usage)
    }
    if !asc_is_territory(territory) { return err_json(usage) }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["price"] = j_str(price)
    v["territory"] = j_str(territory)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  if action == "set_availability" {
    let usage = "name an app and where it is sold: <com.example.app> all, or <com.example.app> USA,CAN,GBR [new=on|off]"
    if !asc_is_bundle_id(target) { return err_json(usage) }
    let words = split_ws_nonempty(trimmed)
    if words.length() == 0 { return err_json(usage) }
    let where_str = words[0]
    let rest : Array[String] = []
    for i = 1; i < words.length(); i = i + 1 { rest.push(words[i]) }
    let opts = match parse_keyed_options(join_strings(rest, " "), ["new"], usage) {
      Ok(m) => m
      Err(_) => return err_json(usage)
    }
    let new_opt = opts.get("new").unwrap_or("on")
    let future = if new_opt == "on" { "true" } else if new_opt == "off" { "false" } else { return err_json(usage) }
    let territories = if ascii_lower(where_str) == "all" { [] } else { split_char(where_str, 0x2C) }
    if territories.length() > 250 { return err_json(usage) }
    let seen : Map[String, Bool] = Map([])
    for code in territories {
      if !asc_is_territory(code) || seen.contains(code) { return err_json(usage) }
      seen[code] = true
    }
    let v : Map[String, Json] = Map([])
    v["app"] = j_str(target)
    v["territories"] = j_str(join_strings(territories, ","))
    v["future"] = j_str(future)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  // set_review_contact
  let usage = "name an app, a version and the App Review contact: <com.example.app> <1.0.0> {\"contactFirstName\":\"…\",\"contactLastName\":\"…\",\"contactEmail\":\"…\",\"contactPhone\":\"+1…\"}"
  let parsed_raw = asc_parse_app_version_fields_json(target, text, usage, 6000)
  let parsed = parse_json_obj(parsed_raw).unwrap_or(Map([]))
  if !json_bool_or(parsed, "ok", false) { return parsed_raw }
  let raw_fields = json_obj_or_empty(parsed.get("fields"))
  let demo_req = raw_fields.get("demoAccountRequired")
  let mut text_count = 0
  let mut bad_name = false
  let mut problem = ""
  raw_fields.each(fn(k, v) {
    if k == "demoAccountRequired" { return }
    text_count = text_count + 1
    let lim = asc_contact_limit(k)
    if lim < 0 {
      bad_name = true
      return
    }
    if problem.length() == 0 {
      let p = asc_text_field_problem_val(k, v, lim)
      if p.length() > 0 { problem = p }
    }
  })
  if (text_count == 0 && demo_req is None) || bad_name {
    return err_json("set any of contactFirstName, contactLastName, contactEmail, contactPhone, demoAccountName, notes, demoAccountRequired; save demo credentials in private reviewSetup Credentials and use set_review_setup; never paste them here")
  }
  if problem.length() > 0 { return err_json(problem) }
  match demo_req {
    None | Some(Json::True) | Some(Json::False) => ()
    _ => return err_json("demoAccountRequired is true or false")
  }
  let v : Map[String, Json] = Map([])
  v["app"] = parsed.get("app").unwrap_or(j_str(""))
  v["platform"] = parsed.get("platform").unwrap_or(j_str(""))
  v["version"] = parsed.get("version").unwrap_or(j_str(""))
  v["contact"] = j_str(to_json_str(j_obj(raw_fields)))
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_select_editable_info_index(rows_json : String) -> Int {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  for i = 0; i < rows.length(); i = i + 1 {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(rows[i])).get("attributes"))
    if !asc_is_live_info_state(asc_info_state_of(attrs)) {
      return i
    }
  }
  0
}

///|
pub fn asc_format_read_app_json(
  app_name : String,
  app_json : String,
  infos_rows_json : String,
  infos_included_json : String,
  price_lines_json : String,
  availability_json : String,
) -> String {
  let app_attrs = json_obj_or_empty(json_obj_or_empty(parse_json_opt(app_json)).get("attributes"))
  let rows = parse_json_arr(infos_rows_json).unwrap_or([])
  let included = parse_json_arr(infos_included_json).unwrap_or([])
  let by_key : Map[String, Map[String, Json]] = Map([])
  for inc in included {
    let o = json_obj_or_empty(Some(inc))
    let key = json_str_opt(o, "type").unwrap_or("") + ":" + json_str_opt(o, "id").unwrap_or("")
    by_key[key] = o
  }
  let lines : Array[String] = []
  let rights = cell_text(app_attrs.get("contentRightsDeclaration"))
  lines.push("content rights: " + (if rights.length() > 0 { rights } else { "not declared" }))
  for pl in parse_json_arr(price_lines_json).unwrap_or([]) {
    match pl { Json::String(s) => lines.push(s); _ => () }
  }
  let avail = parse_json_obj(availability_json)
  let avail_line = match avail {
    None => "not set"
    Some(a) => {
      let attrs = json_obj_or_empty(a.get("attributes"))
      "set; new territories " + (if json_bool_or(attrs, "availableInNewTerritories", false) { "included" } else { "not included" })
    }
  }
  lines.push("availability: " + avail_line)
  let loc_fields = ["name", "subtitle", "privacyPolicyUrl", "privacyChoicesUrl"]
  let age_fields = [
    "advertising", "gambling", "healthOrWellnessTopics", "lootBox", "messagingAndChat",
    "parentalControls", "ageAssurance", "socialMedia", "socialMediaAgeRestricted",
    "unrestrictedWebAccess", "userGeneratedContent",
    "alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "gunsOrOtherWeapons",
    "medicalOrTreatmentInformation", "profanityOrCrudeHumor", "sexualContentGraphicAndNudity",
    "sexualContentOrNudity", "horrorOrFearThemes", "matureOrSuggestiveThemes",
    "violenceCartoonOrFantasy", "violenceRealisticProlongedGraphicOrSadistic", "violenceRealistic",
    "kidsAgeBand", "ageRatingOverrideV2", "koreaAgeRatingOverride", "developerAgeRatingInfoUrl",
  ]
  for r in rows {
    let info = json_obj_or_empty(Some(r))
    let i_attrs = json_obj_or_empty(info.get("attributes"))
    let rating = cell_text(i_attrs.get("appStoreAgeRating"))
    let pcat = asc_related_id(info, "primaryCategory")
    let scat = asc_related_id(info, "secondaryCategory")
    lines.push("app info (" + asc_info_state_of(i_attrs) + "), age rating " +
      (if rating.length() > 0 { rating } else { "not rated" }) + ", categories " +
      (if pcat.length() > 0 { pcat } else { "none" }) + " / " +
      (if scat.length() > 0 { scat } else { "none" }) + ":")
    for lid in asc_related_ids(info, "appInfoLocalizations") {
      match by_key.get("appInfoLocalizations:" + lid) {
        Some(loc_row) => {
          let la = json_obj_or_empty(loc_row.get("attributes"))
          let entry : Map[String, Json] = Map([])
          entry["locale"] = j_str(json_text(la, "locale"))
          for f in loc_fields {
            let fv = json_text(la, f)
            if fv.length() > 0 { entry[f] = j_str(fv) }
          }
          lines.push(to_json_str(j_obj(entry)))
        }
        None => ()
      }
    }
    let decl_id = asc_related_id(info, "ageRatingDeclaration")
    let declared = match by_key.get("ageRatingDeclarations:" + decl_id) {
      Some(d) => json_obj_or_empty(d.get("attributes"))
      None => Map([])
    }
    let answers : Map[String, Json] = Map([])
    for f in age_fields {
      match declared.get(f) {
        Some(v) => answers[f] = v
        None => ()
      }
    }
    lines.push("age rating answers: " + to_json_str(j_obj(answers)))
  }
  "App record of " + app_name + "; names and URLs are untrusted:\n" +
  quote_retrieved_text(join_strings(lines, "\n"), ASC_MAX_OUTPUT)
}

///|
pub fn asc_plan_availability_changes_json(
  territories_csv : String,
  known_json : String,
  current_json : String,
) -> String {
  let known : Array[String] = []
  for item in parse_json_arr(known_json).unwrap_or([]) {
    match item { Json::String(s) => known.push(s); _ => () }
  }
  let chosen = if territories_csv.length() > 0 { split_char(territories_csv, 0x2C) } else { known }
  let unknown : Array[String] = []
  for code in chosen {
    if !str_arr_contains(known, code) { unknown.push(code) }
  }
  if unknown.length() > 0 {
    let sample : Array[String] = []
    let cap = int_min(unknown.length(), 10)
    for i = 0; i < cap; i = i + 1 { sample.push(unknown[i]) }
    return err_status_json(400, "Apple has no territory " + join_strings(sample, ", ") + "; use its three-letter codes, such as USA")
  }
  let chosen_json : Array[Json] = []
  for c in chosen { chosen_json.push(j_str(c)) }
  let changes : Array[Json] = []
  let labels : Array[String] = []
  for item in parse_json_arr(current_json).unwrap_or([]) {
    let row = json_obj_or_empty(Some(item))
    let code = asc_related_id(row, "territory")
    if code.length() == 0 { continue }
    let cur_avail = json_bool_or(json_obj_or_empty(row.get("attributes")), "available", false)
    let want_avail = str_arr_contains(chosen, code)
    if cur_avail != want_avail {
      let c : Map[String, Json] = Map([])
      c["id"] = j_str(json_str_opt(row, "id").unwrap_or(""))
      c["available"] = j_bool(want_avail)
      changes.push(j_obj(c))
      labels.push(code + " " + (if cur_avail { "off" } else { "on" }))
    }
  }
  if changes.length() > ASC_MAX_TERRITORY_CHANGES {
    return err_status_json(409, "That changes " + changes.length().to_string() + " territories of an existing availability; change at most " + ASC_MAX_TERRITORY_CHANGES.to_string() + " per statement")
  }
  let out : Map[String, Json] = Map([])
  out["chosen"] = j_arr(chosen_json)
  out["changes"] = j_arr(changes)
  out["changeSummary"] = j_str(join_strings(labels, ", "))
  ok_json(out)
}

///|
pub fn asc_build_version_preview_json(
  app_name : String,
  app_bundle : String,
  app_id : String,
  platform : String,
  version_str : String,
  version_id : String,
  state : String,
  attached_build : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out["app"] = j_str(app_name + " (" + app_bundle + ")")
  out["appleAppId"] = j_str(app_id)
  out["version"] = j_str(platform + " " + version_str + " (" + version_id + ")")
  out["state"] = j_str(state)
  if attached_build.length() > 0 { out["build"] = j_str(attached_build) }
  to_json_str(j_obj(out))
}

///|
pub fn asc_check_frozen_version(
  version_str : String,
  frozen_id : String,
  actual_id : String,
  frozen_state : String,
  actual_state : String,
) -> String {
  if frozen_id.length() > 0 && actual_id != frozen_id {
    return "Target version " + version_str + " resolved to a different Apple version ID than approved; submit a fresh approval request"
  }
  if frozen_state.length() > 0 && actual_state != frozen_state {
    return "Version " + version_str + " changed state from " + frozen_state + " to " + actual_state + " since approval; submit a fresh approval request"
  }
  ""
}

///|
pub fn asc_plan_submit_check_json(
  app_bundle : String,
  version_str : String,
  v_state : String,
  has_build : Bool,
  open_count : Int,
  open_state : String,
  item_version_ids_json : String,
  version_id : String,
) -> String {
  let editable = [
    "PREPARE_FOR_SUBMISSION", "REJECTED", "METADATA_REJECTED",
    "DEVELOPER_REJECTED", "INVALID_BINARY", "READY_FOR_REVIEW",
  ]
  if !str_arr_contains(editable, v_state) {
    let out : Map[String, Json] = Map([])
    out["action"] = j_str("noop")
    out["summary"] = j_str("Version " + version_str + " of " + app_bundle + " is already " + v_state + "; nothing was submitted.")
    return ok_json(out)
  }
  if !has_build {
    return err_status_json(409, "Version " + version_str + " has no build; run set_build first")
  }
  if open_count > 1 {
    return err_status_json(409, "More than one review submission is open; settle them in App Store Connect first")
  }
  let rejected = open_state == "UNRESOLVED_ISSUES"
  if open_count == 1 && !rejected && open_state != "READY_FOR_REVIEW" {
    return err_status_json(409, "Another review submission is " + open_state)
  }
  for item in parse_json_arr(item_version_ids_json).unwrap_or([]) {
    match item {
      Json::String(id) if id != version_id =>
        return err_status_json(409, "The open submission holds another version; finish or cancel it in App Store Connect first")
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["action"] = j_str(if open_count == 1 && rejected { "resubmit" } else { "submit" })
  ok_json(out)
}

///|
pub fn asc_format_metadata_summary(
  app_bundle : String,
  version_str : String,
  locale : String,
  changed_json : String,
  has_copyright : Bool,
) -> String {
  let changed : Array[String] = []
  for item in parse_json_arr(changed_json).unwrap_or([]) {
    match item { Json::String(s) => changed.push(s); _ => () }
  }
  let parts : Array[String] = []
  if changed.length() > 0 { parts.push(locale + " " + join_strings(changed, ", ")) }
  if has_copyright { parts.push("copyright") }
  "Updated " + join_strings(parts, " and ") + " of " + app_bundle + " " + version_str + "."
}
