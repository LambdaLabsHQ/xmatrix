///|
priv struct SemverParts {
  major : Int64
  minor : Int64
  patch : Int64
  is_beta : Bool
  beta_num : Int64
}

///|
fn rt_parse_u64_strict(s : String) -> Int64 {
  let len = s.length()
  if len == 0 || (len > 1 && s.code_unit_at(0).to_int() == 0x30) {
    return -1L
  }
  let mut acc = 0L
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_ascii_digit(c) {
      return -1L
    }
    acc = acc * 10L + (c - 0x30).to_int64()
  }
  acc
}

///|
fn rt_parse_semver(version : String) -> SemverParts? {
  let hyphen = str_index_of_from(version, "-", 0)
  let (core_str, pre_str) = if hyphen >= 0 {
    (
      slice_str(version, 0, hyphen),
      slice_str(version, hyphen + 1, version.length()),
    )
  } else {
    (version, "")
  }
  let parts = split_char(core_str, 0x2E)
  if parts.length() != 3 {
    return None
  }
  let maj = rt_parse_u64_strict(parts[0])
  let min = rt_parse_u64_strict(parts[1])
  let pat = rt_parse_u64_strict(parts[2])
  if maj < 0L || min < 0L || pat < 0L {
    return None
  }
  if hyphen < 0 {
    return Some({ major: maj, minor: min, patch: pat, is_beta: false, beta_num: 0L })
  }
  if !str_starts_with(pre_str, "beta.") {
    return None
  }
  let bn = rt_parse_u64_strict(slice_str(pre_str, 5, pre_str.length()))
  if bn < 1L {
    return None
  }
  Some({ major: maj, minor: min, patch: pat, is_beta: true, beta_num: bn })
}

///|
fn rt_compare_semver_parts(a : SemverParts, b : SemverParts) -> Int {
  if a.major != b.major {
    return if a.major < b.major { -1 } else { 1 }
  }
  if a.minor != b.minor {
    return if a.minor < b.minor { -1 } else { 1 }
  }
  if a.patch != b.patch {
    return if a.patch < b.patch { -1 } else { 1 }
  }
  if a.is_beta != b.is_beta {
    return if a.is_beta { -1 } else { 1 }
  }
  if a.beta_num != b.beta_num {
    return if a.beta_num < b.beta_num { -1 } else { 1 }
  }
  0
}

///|
fn rt_compare_semver_str(a : String, b : String) -> Int {
  match (rt_parse_semver(a), rt_parse_semver(b)) {
    (Some(pa), Some(pb)) => rt_compare_semver_parts(pa, pb)
    _ => a.compare(b)
  }
}

///|
fn rt_semver_core(p : SemverParts) -> String {
  p.major.to_string() + "." + p.minor.to_string() + "." + p.patch.to_string()
}

///|
priv struct ParsedReleaseTag {
  tag : String
  version : String
  channel : String
  wave : Int
}

///|
fn rt_parse_release_tag(tag : String) -> ParsedReleaseTag? {
  if !str_starts_with(tag, "xmatrix-v") {
    return None
  }
  let rest = slice_str(tag, 9, tag.length())
  let plus_idx = str_index_of_from(rest, "+wave.", 0)
  let (ver_str, wave) = if plus_idx >= 0 {
    let w_str = slice_str(rest, plus_idx + 6, rest.length())
    let w = parse_nonneg_int(w_str)
    if w < 2 || (w_str.length() > 1 && w_str.code_unit_at(0).to_int() == 0x30) {
      return None
    }
    (slice_str(rest, 0, plus_idx), w)
  } else {
    (rest, 1)
  }
  let sv = match rt_parse_semver(ver_str) {
    Some(v) => v
    None => return None
  }
  if sv.is_beta && wave != 1 {
    return None
  }
  Some({
    tag,
    version: ver_str,
    channel: if sv.is_beta { "beta" } else { "stable" },
    wave,
  })
}

///|
fn rt_tag_for_version(version : String, wave : Int) -> String {
  if wave <= 1 {
    "xmatrix-v" + version
  } else {
    "xmatrix-v" + version + "+wave." + wave.to_string()
  }
}

///|
fn rt_is_beta_tag(tag : String) -> Bool {
  match rt_parse_release_tag(tag) {
    Some(p) => p.channel == "beta"
    None => false
  }
}

///|
fn rt_is_valid_run_id(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < s.length(); i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn rt_is_hex40(s : String) -> Bool {
  if s.length() != 40 {
    return false
  }
  for i = 0; i < 40; i = i + 1 {
    if !is_hex_lower_or_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn rt_valid_baseline(value : String) -> Bool {
  if value == "none" {
    return true
  }
  match rt_parse_release_tag(value) {
    Some(p) => p.channel == "stable"
    None => false
  }
}

///|
fn rt_ok_json(val : Json) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(true))
  obj.set("value", val)
  Json::object(obj).stringify()
}

///|
fn rt_err_json(msg : String) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(false))
  obj.set("error", Json::string(msg))
  Json::object(obj).stringify()
}

///|
fn rt_all_components() -> Array[String] {
  ["hub", "web", "cli", "desktop", "android", "ios"]
}

///|
fn rt_stable_components() -> Array[String] {
  ["web", "cli", "desktop", "android", "ios"]
}

///|
fn rt_normalize_scope_inner(
  requested : String,
  channel : String,
) -> Result[Array[String], String] {
  let allowed = if channel == "stable" {
    rt_stable_components()
  } else {
    rt_all_components()
  }
  let items : Array[String] = if requested == "all" {
    allowed
  } else {
    split_char(requested, 0x2C)
  }
  let seen : Map[String, Bool] = Map([])
  let mut has_desktop = false
  let mut has_cli = false
  let mut invalid = items.length() == 0
  for item in items {
    let mut is_allowed = false
    for a in allowed {
      if a == item {
        is_allowed = true
        break
      }
    }
    if !is_allowed || seen.get(item) == Some(true) {
      invalid = true
      break
    }
    seen.set(item, true)
    if item == "desktop" {
      has_desktop = true
    }
    if item == "cli" {
      has_cli = true
    }
  }
  if invalid || (has_desktop && !has_cli) {
    return Err(
      if channel == "stable" {
        "a stable release names unique components among web, cli, desktop, android and ios; the hub ships with every beta; desktop requires cli"
      } else {
        "release_components must name unique supported components; desktop requires cli"
      },
    )
  }
  let out : Array[String] = []
  for comp in rt_all_components() {
    if seen.get(comp) == Some(true) {
      out.push(comp)
    }
  }
  Ok(out)
}

///|
pub fn release_train_normalize_scope_json(
  requested : String,
  channel : String,
) -> String {
  match rt_normalize_scope_inner(requested, channel) {
    Ok(scope) => rt_ok_json(json_str_array(scope))
    Err(e) => rt_err_json(e)
  }
}

///|
fn rt_codeql_lang_for(comp : String) -> String {
  if comp == "cli" {
    "rust"
  } else if comp == "android" {
    "java-kotlin"
  } else if comp == "ios" {
    "swift"
  } else {
    "javascript-typescript"
  }
}

///|
fn rt_codeql_languages_inner(
  scope : Array[String],
  channel : String,
) -> Result[Array[String], String] {
  if channel != "beta" && channel != "stable" {
    return Err("CodeQL channel must be beta or stable")
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = ["actions"]
  seen.set("actions", true)
  for comp in scope {
    let lang = rt_codeql_lang_for(comp)
    let is_stable_only = lang == "rust" || lang == "java-kotlin" || lang == "swift"
    if channel == "stable" || !is_stable_only {
      if seen.get(lang) != Some(true) {
        seen.set(lang, true)
        out.push(lang)
      }
    }
  }
  Ok(out)
}

///|
pub fn release_train_codeql_languages_json(
  scope : FixedArray[String],
  channel : String,
) -> String {
  let sc : Array[String] = []
  for s in scope {
    sc.push(s)
  }
  match rt_codeql_languages_inner(sc, channel) {
    Ok(langs) => rt_ok_json(json_str_array(langs))
    Err(e) => rt_err_json(e)
  }
}

///|
fn rt_codeql_config(paths : Array[String], ignore : Array[String]) -> String {
  let lines : Array[String] = []
  if paths.length() > 0 {
    lines.push("paths:")
    for p in paths {
      lines.push("  - " + Json::string(p).stringify())
    }
  }
  lines.push("paths-ignore:")
  for ig in ignore {
    lines.push("  - " + Json::string(ig).stringify())
  }
  let test_paths : Array[String] = [
    "**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**", "**/e2e/**",
    "**/__tests__/**",
  ]
  for tp in test_paths {
    lines.push("  - " + Json::string(tp).stringify())
  }
  join_strs(lines, "\n")
}

///|
pub fn release_train_codeql_analyses_json(
  scope : FixedArray[String],
  channel : String,
) -> String {
  let sc : Array[String] = []
  for s in scope {
    sc.push(s)
  }
  let langs = match rt_codeql_languages_inner(sc, channel) {
    Ok(v) => v
    Err(e) => return rt_err_json(e)
  }
  let out : Array[Json] = []
  for lang in langs {
    let queries = if lang == "javascript-typescript" {
      "security-extended,./.github/codeql/xmatrix-js-queries"
    } else {
      "security-extended"
    }
    if lang == "javascript-typescript" {
      let web_o : Map[String, Json] = Map([])
      web_o.set("language", Json::string(lang))
      web_o.set("part", Json::string("web"))
      web_o.set("category", Json::string("/language:" + lang + "/web"))
      web_o.set("queries", Json::string(queries))
      web_o.set("config", Json::string(rt_codeql_config(["apps/web"], [])))
      out.push(Json::object(web_o))

      let srv_o : Map[String, Json] = Map([])
      srv_o.set("language", Json::string(lang))
      srv_o.set("part", Json::string("server"))
      srv_o.set("category", Json::string("/language:" + lang + "/server"))
      srv_o.set("queries", Json::string(queries))
      srv_o.set("config", Json::string(rt_codeql_config([], ["apps/web"])))
      out.push(Json::object(srv_o))
    } else {
      let all_o : Map[String, Json] = Map([])
      all_o.set("language", Json::string(lang))
      all_o.set("part", Json::string("all"))
      all_o.set("category", Json::string("/language:" + lang))
      all_o.set("queries", Json::string(queries))
      all_o.set("config", Json::string(rt_codeql_config([], [])))
      out.push(Json::object(all_o))
    }
  }
  rt_ok_json(Json::array(out))
}

///|
fn rt_normalize_ios_release_type_inner(
  value : String,
  scope : Array[String],
) -> Result[String, String] {
  let normalized = if value.length() > 0 {
    to_upper_ascii(trim_str(value))
  } else {
    "AFTER_APPROVAL"
  }
  if normalized != "AFTER_APPROVAL" && normalized != "MANUAL" {
    return Err("ios_release_type must be one of AFTER_APPROVAL, MANUAL")
  }
  if normalized == "MANUAL" {
    let mut has_ios = false
    for c in scope {
      if c == "ios" {
        has_ios = true
        break
      }
    }
    if !has_ios {
      return Err("ios_release_type=MANUAL requires ios in release_components")
    }
  }
  Ok(normalized)
}

///|
pub fn release_train_normalize_ios_release_type_json(
  value : String,
  scope : FixedArray[String],
) -> String {
  let sc : Array[String] = []
  for s in scope {
    sc.push(s)
  }
  match rt_normalize_ios_release_type_inner(value, sc) {
    Ok(v) => rt_ok_json(Json::string(v))
    Err(e) => rt_err_json(e)
  }
}

///|
fn rt_is_valid_bump(bump : String) -> Bool {
  bump == "patch" || bump == "minor" || bump == "major" || bump == "same"
}

///|
fn rt_intent_ref_inner(
  run_id : String,
  scope : Array[String],
  stable_obj : Map[String, Json]?,
) -> Result[String, String] {
  if !rt_is_valid_run_id(run_id) {
    return Err("Invalid intent run id " + run_id)
  }
  let channel = match stable_obj {
    Some(_) => "stable"
    None => "beta"
  }
  let canonical = match rt_normalize_scope_inner(join_strs(scope, ","), channel) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let base_ref = "refs/release-intents/" + run_id + "/" + join_strs(canonical, "+")
  let st = match stable_obj {
    Some(m) => m
    None => return Ok(base_ref)
  }
  let bump = obj_get_str(st, "bump", "")
  if !rt_is_valid_bump(bump) {
    return Err("bump must be one of patch, minor, major, same")
  }
  let candidate = obj_get_str(st, "candidate", "")
  if !rt_is_beta_tag(candidate) {
    return Err(
      "A stable release ships a verified beta tag xmatrix-vX.Y.Z-beta.N, not '" +
      candidate +
      "'",
    )
  }
  let ios_rt = match
    rt_normalize_ios_release_type_inner(
      obj_get_str(st, "iosReleaseType", ""),
      canonical,
    ) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  let reviewed = base_ref +
    "/" +
    bump +
    "/" +
    candidate +
    (if ios_rt == "MANUAL" { "/manual" } else { "" })
  let has_baseline = st.contains("baseline") &&
    (match st.get("baseline") { Some(Null) => false; _ => true })
  let has_checked = st.contains("checkedSha") &&
    (match st.get("checkedSha") { Some(Null) => false; _ => true })
  if !has_baseline && !has_checked {
    return Ok(reviewed)
  }
  let baseline = obj_get_str(st, "baseline", "")
  if !has_baseline || !rt_valid_baseline(baseline) {
    return Err("Invalid stable baseline")
  }
  let pinned = reviewed + "/base-" + baseline
  if !has_checked {
    return Ok(pinned)
  }
  let checked_sha = obj_get_str(st, "checkedSha", "")
  if !rt_is_hex40(checked_sha) {
    return Err("Invalid checked revision")
  }
  Ok(pinned + "/checked-" + checked_sha)
}

///|
pub fn release_train_intent_ref_json(
  run_id : String,
  scope : FixedArray[String],
  stable_json : String,
) -> String {
  let sc : Array[String] = []
  for s in scope {
    sc.push(s)
  }
  let st_opt = if stable_json.length() == 0 || stable_json == "null" {
    None
  } else {
    match parse_json_safe(stable_json) {
      Some(Object(m)) => Some(m)
      _ => None
    }
  }
  match rt_intent_ref_inner(run_id, sc, st_opt) {
    Ok(r) => rt_ok_json(Json::string(r))
    Err(e) => rt_err_json(e)
  }
}

///|
pub fn release_train_inflight_ref_json(
  tag : String,
  run_id : String,
  scope : FixedArray[String],
  stable_json : String,
) -> String {
  let parsed_tag = match rt_parse_release_tag(tag) {
    Some(p) => p
    None => return rt_err_json("Invalid release tag " + tag)
  }
  let st_opt = if stable_json.length() == 0 || stable_json == "null" {
    None
  } else {
    match parse_json_safe(stable_json) {
      Some(Object(m)) => Some(m)
      _ => None
    }
  }
  match st_opt {
    Some(_) =>
      if parsed_tag.channel != "stable" {
        return rt_err_json("Stable intent cannot ship as " + tag)
      }
    None => ()
  }
  let sc : Array[String] = []
  for s in scope {
    sc.push(s)
  }
  match rt_intent_ref_inner(run_id, sc, st_opt) {
    Ok(open_ref) =>
      rt_ok_json(
        Json::string(
          "refs/release-inflight/" +
          tag +
          "/" +
          slice_str(open_ref, 21, open_ref.length()),
        ),
      )
    Err(e) => rt_err_json(e)
  }
}

///|
fn rt_parse_intent_ref_obj(ref_name : String, sha : String) -> Json? {
  let inflight = str_starts_with(ref_name, "refs/release-inflight/")
  if !inflight && !str_starts_with(ref_name, "refs/release-intents/") {
    return None
  }
  let suffix = slice_str(
    ref_name,
    if inflight { 22 } else { 21 },
    ref_name.length(),
  )
  let raw_parts = split_char(suffix, 0x2F)
  let parts : Array[String] = []
  for p in raw_parts {
    parts.push(p)
  }
  let tag = if inflight {
    if parts.length() == 0 {
      return None
    }
    let t = parts[0]
    let rest : Array[String] = []
    for i = 1; i < parts.length(); i = i + 1 {
      rest.push(parts[i])
    }
    parts.clear()
    for r in rest {
      parts.push(r)
    }
    t
  } else {
    ""
  }
  let mut checked_sha = ""
  let mut has_checked = false
  if parts.length() > 0 && str_starts_with(parts[parts.length() - 1], "checked-") {
    let last = parts.pop().unwrap_or("")
    checked_sha = slice_str(last, 8, last.length())
    has_checked = true
  }
  let mut baseline = ""
  let mut has_baseline = false
  if parts.length() >= 5 && str_starts_with(parts[parts.length() - 1], "base-") {
    let last = parts.pop().unwrap_or("")
    baseline = slice_str(last, 5, last.length())
    has_baseline = true
  }
  if has_checked && (!has_baseline || !rt_is_hex40(checked_sha)) {
    return None
  }
  if has_baseline && !rt_valid_baseline(baseline) {
    return None
  }
  if parts.length() != 2 && parts.length() != 4 && parts.length() != 5 {
    return None
  }
  let id = parts[0]
  let scope_text = parts[1]
  let is_stable = parts.length() >= 4
  let bump = if is_stable { parts[2] } else { "" }
  let candidate = if is_stable { parts[3] } else { "" }
  let has_mode = parts.length() == 5
  let mode = if has_mode { parts[4] } else { "" }
  if inflight {
    match rt_parse_release_tag(tag) {
      None => return None
      Some(pt) => if is_stable && pt.channel != "stable" { return None }
    }
  }
  if !rt_is_valid_run_id(id) {
    return None
  }
  if is_stable && (!rt_is_valid_bump(bump) || !rt_is_beta_tag(candidate)) {
    return None
  }
  if has_mode && mode != "manual" {
    return None
  }
  let scope_csv = join_strs(split_char(scope_text, 0x2B), ",")
  let scope = match
    rt_normalize_scope_inner(scope_csv, if is_stable { "stable" } else { "beta" }) {
    Ok(v) => v
    Err(_) => return None
  }
  if join_strs(scope, "+") != scope_text {
    return None
  }
  if has_mode && mode == "manual" {
    let mut has_ios = false
    for c in scope {
      if c == "ios" {
        has_ios = true
        break
      }
    }
    if !has_ios {
      return None
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("ref", Json::string(ref_name))
  out.set("sha", Json::string(sha))
  out.set("id", Json::string(id))
  out.set("scope", json_str_array(scope))
  if inflight {
    out.set("tag", Json::string(tag))
    out.set("state", Json::string("inflight"))
  } else {
    out.set("state", Json::string("open"))
  }
  if is_stable {
    let st : Map[String, Json] = Map([])
    st.set("bump", Json::string(bump))
    st.set("candidate", Json::string(candidate))
    if has_baseline {
      st.set("baseline", Json::string(baseline))
    }
    if has_checked {
      st.set("checkedSha", Json::string(checked_sha))
    }
    if has_mode && mode == "manual" {
      st.set("iosReleaseType", Json::string("MANUAL"))
    }
    out.set("stable", Json::object(st))
  }
  Some(Json::object(out))
}

///|
pub fn release_train_parse_intent_ref_json(
  ref_name : String,
  sha : String,
) -> String {
  match rt_parse_intent_ref_obj(ref_name, sha) {
    Some(obj) => obj.stringify()
    None => "null"
  }
}

///|
fn rt_bump_version_inner(version : String, bump : String) -> Result[String, String] {
  let sv = match rt_parse_semver(version) {
    Some(v) => v
    None => return Err("Invalid version: " + version)
  }
  if bump == "major" {
    Ok((sv.major + 1L).to_string() + ".0.0")
  } else if bump == "minor" {
    Ok(sv.major.to_string() + "." + (sv.minor + 1L).to_string() + ".0")
  } else if bump == "patch" {
    Ok(
      sv.major.to_string() +
      "." +
      sv.minor.to_string() +
      "." +
      (sv.patch + 1L).to_string(),
    )
  } else {
    Err("bump must be one of patch, minor, major, same")
  }
}

///|
pub fn release_train_bump_version_json(version : String, bump : String) -> String {
  match rt_bump_version_inner(version, bump) {
    Ok(v) => rt_ok_json(Json::string(v))
    Err(e) => rt_err_json(e)
  }
}

///|
fn rt_extract_release_versions(tag_names : FixedArray[String]) -> Array[String] {
  let versions : Array[String] = []
  for tag in tag_names {
    if str_starts_with(tag, "xmatrix-v") {
      match rt_parse_release_tag(tag) {
        Some(p) => versions.push(p.version)
        None => ()
      }
    } else {
      let rest = if str_starts_with(tag, "cli-v") {
        slice_str(tag, 5, tag.length())
      } else if str_starts_with(tag, "desktop-v") {
        slice_str(tag, 9, tag.length())
      } else if str_starts_with(tag, "android-v") {
        slice_str(tag, 9, tag.length())
      } else {
        ""
      }
      if rest.length() > 0 {
        match rt_parse_semver(rest) {
          Some(_) => versions.push(rest)
          None => ()
        }
      }
    }
  }
  versions.sort_by(fn(a, b) { rt_compare_semver_str(b, a) })
  versions
}

///|
fn rt_is_stable_version(version : String) -> Bool {
  match rt_parse_semver(version) {
    Some(p) => !p.is_beta
    None => false
  }
}

///|
fn rt_stable_wave_tags_inner(
  tag_names : FixedArray[String],
  version : String,
) -> Result[Array[ParsedReleaseTag], String] {
  if !rt_is_stable_version(version) {
    return Err("Expected stable version, got '" + version + "'")
  }
  let waves : Array[ParsedReleaseTag] = []
  for tag in tag_names {
    match rt_parse_release_tag(tag) {
      Some(p) if p.channel == "stable" && p.version == version => waves.push(p)
      _ => ()
    }
  }
  waves.sort_by(fn(a, b) { a.wave - b.wave })
  Ok(waves)
}

///|
pub fn release_train_stable_wave_tags_json(
  tag_names : FixedArray[String],
  version : String,
) -> String {
  match rt_stable_wave_tags_inner(tag_names, version) {
    Ok(waves) => {
      let arr : Array[Json] = []
      for w in waves {
        let o : Map[String, Json] = Map([])
        o.set("tag", Json::string(w.tag))
        o.set("version", Json::string(w.version))
        o.set("channel", Json::string(w.channel))
        o.set("wave", Json::number(w.wave.to_double()))
        arr.push(Json::object(o))
      }
      rt_ok_json(Json::array(arr))
    }
    Err(e) => rt_err_json(e)
  }
}

///|
pub fn release_train_next_beta_version(
  tag_names : FixedArray[String],
  main_version : String,
) -> String {
  let versions = rt_extract_release_versions(tag_names)
  let mut highest_stable = ""
  for v in versions {
    if rt_is_stable_version(v) {
      highest_stable = v
      break
    }
  }
  let mut core = if highest_stable.length() > 0 {
    match rt_bump_version_inner(highest_stable, "patch") {
      Ok(v) => v
      Err(_) => "0.0.1"
    }
  } else {
    "0.0.1"
  }
  let candidates : Array[String] = [main_version]
  for v in versions {
    if !rt_is_stable_version(v) {
      candidates.push(v)
    }
  }
  for v in candidates {
    match rt_parse_semver(v) {
      Some(p) => {
        let planned = rt_semver_core(p)
        if rt_compare_semver_str(planned, core) > 0 {
          core = planned
        }
      }
      None => ()
    }
  }
  let mut next_num = 1L
  for v in versions {
    match rt_parse_semver(v) {
      Some(p) if p.is_beta && rt_semver_core(p) == core => {
        next_num = p.beta_num + 1L
        break
      }
      _ => ()
    }
  }
  core + "-beta." + next_num.to_string()
}

///|
fn rt_stable_version_inner(
  tag_names : FixedArray[String],
  candidate : String,
  bump : String,
) -> Result[String, String] {
  let versions = rt_extract_release_versions(tag_names)
  let cand_parsed = match rt_parse_release_tag(candidate) {
    Some(p) => p
    None => return Err("Invalid candidate tag: " + candidate)
  }
  let core = match rt_parse_semver(cand_parsed.version) {
    Some(sv) => rt_semver_core(sv)
    None => return Err("Invalid candidate version: " + cand_parsed.version)
  }
  let mut highest_stable = ""
  for v in versions {
    if rt_is_stable_version(v) {
      highest_stable = v
      break
    }
  }
  let version = if highest_stable.length() > 0 {
    match rt_bump_version_inner(highest_stable, bump) {
      Ok(v) => v
      Err(e) => return Err(e)
    }
  } else {
    core
  }
  if rt_compare_semver_str(version, core) < 0 {
    return Err(
      "A " +
      bump +
      " bump of " +
      highest_stable +
      " is " +
      version +
      ", which does not reach " +
      candidate +
      "; choose a larger bump",
    )
  }
  if versions.length() > 0 && rt_compare_semver_str(version, versions[0]) <= 0 {
    return Err(
      version + " must be newer than every release, and " + versions[0] + " exists",
    )
  }
  Ok(version)
}

///|
pub fn release_train_stable_version_json(
  tag_names : FixedArray[String],
  candidate : String,
  bump : String,
) -> String {
  match rt_stable_version_inner(tag_names, candidate, bump) {
    Ok(v) => rt_ok_json(Json::string(v))
    Err(e) => rt_err_json(e)
  }
}

///|
pub fn release_train_stable_wave_target_json(
  tag_names : FixedArray[String],
  candidate : String,
  bump : String,
  scope : FixedArray[String],
  existing_waves_json : String,
) -> String {
  if bump != "same" {
    match rt_stable_version_inner(tag_names, candidate, bump) {
      Ok(ver) => {
        let o : Map[String, Json] = Map([])
        o.set("version", Json::string(ver))
        o.set("wave", Json::number(1.0))
        o.set("tag", Json::string(rt_tag_for_version(ver, 1)))
        return rt_ok_json(Json::object(o))
      }
      Err(e) => return rt_err_json(e)
    }
  }
  let versions = rt_extract_release_versions(tag_names)
  let mut highest_stable = ""
  for v in versions {
    if rt_is_stable_version(v) {
      highest_stable = v
      break
    }
  }
  if highest_stable.length() == 0 {
    return rt_err_json(
      "Cannot use bump=same before any stable release exists; choose patch, minor or major",
    )
  }
  let existing = match parse_json_safe(existing_waves_json) {
    Some(Array(a)) => a
    _ => []
  }
  if existing.length() == 0 {
    return rt_err_json(
      "Cannot extend stable " +
      highest_stable +
      ": no existing wave tags found for " +
      highest_stable,
    )
  }
  let shipped : Map[String, Bool] = Map([])
  let mut max_wave = 0
  for item in existing {
    let wm = match j_obj(item) {
      Some(m) => m
      None => continue
    }
    let w_scope = obj_get_str_array(wm, "scope")
    if w_scope.length() == 0 {
      return rt_err_json(
        "Cannot extend stable " +
        highest_stable +
        ": " +
        obj_get_str(wm, "tag", "") +
        " does not record its shipped scope",
      )
    }
    if obj_get_str(wm, "state", "") != "failed" {
      for c in w_scope {
        shipped.set(c, true)
      }
    }
    let w_num = obj_get_int(wm, "wave", 0)
    if w_num > max_wave {
      max_wave = w_num
    }
  }
  let overlap : Array[String] = []
  for c in scope {
    if shipped.get(c) == Some(true) {
      overlap.push(c)
    }
  }
  if overlap.length() > 0 {
    return rt_err_json(
      "Stable " +
      highest_stable +
      " already includes " +
      join_strs(overlap, ",") +
      "; bump patch, minor or major to ship them again",
    )
  }
  let next_wave = max_wave + 1
  let o : Map[String, Json] = Map([])
  o.set("version", Json::string(highest_stable))
  o.set("wave", Json::number(next_wave.to_double()))
  o.set("tag", Json::string(rt_tag_for_version(highest_stable, next_wave)))
  rt_ok_json(Json::object(o))
}

///|
pub fn release_train_stable_baseline(tag_names : FixedArray[String]) -> String {
  let versions = rt_extract_release_versions(tag_names)
  let mut prev = ""
  for v in versions {
    if rt_is_stable_version(v) {
      prev = v
      break
    }
  }
  if prev.length() == 0 {
    return "none"
  }
  match rt_stable_wave_tags_inner(tag_names, prev) {
    Ok(waves) if waves.length() > 0 => waves[waves.length() - 1].tag
    _ => rt_tag_for_version(prev, 1)
  }
}

///|
pub fn release_train_ship_hub_alone_json(eligible_json : String) -> String {
  let items = match parse_json_safe(eligible_json) {
    Some(Array(a)) => a
    _ => []
  }
  let mut has_fast = false
  let mut has_slow = false
  for item in items {
    match j_obj(item) {
      Some(m) =>
        for c in obj_get_str_array(m, "scope") {
          if c == "hub" || c == "web" {
            has_fast = true
          } else {
            has_slow = true
          }
        }
      None => ()
    }
  }
  if !has_fast || !has_slow {
    let out : Map[String, Json] = Map([])
    out.set("eligible", Json::array(items))
    out.set("waiting", Json::boolean(false))
    return Json::object(out).stringify()
  }
  let fast : Array[Json] = []
  for item in items {
    match j_obj(item) {
      Some(m) => {
        let sc = obj_get_str_array(m, "scope")
        let ride : Array[String] = []
        let rest : Array[String] = []
        for c in sc {
          if c == "hub" || c == "web" {
            ride.push(c)
          } else {
            rest.push(c)
          }
        }
        if ride.length() == 0 {
          continue
        }
        if rest.length() == 0 {
          fast.push(item)
        } else {
          let next_m : Map[String, Json] = Map([])
          for entry in m {
            next_m.set(entry.0, entry.1)
          }
          next_m.set("scope", json_str_array(ride))
          next_m.set("rest", json_str_array(rest))
          fast.push(Json::object(next_m))
        }
      }
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("eligible", Json::array(fast))
  out.set("waiting", Json::boolean(true))
  Json::object(out).stringify()
}

///|
pub fn release_train_parse_tag_annotation_json(
  tag : String,
  commit : String,
  message : String,
) -> String {
  let fields : Map[String, String] = Map([])
  for line in split_char(normalize_lf(message), 0x0A) {
    let colon = str_index_of_from(line, ": ", 0)
    if colon > 0 {
      let key = slice_str(line, 0, colon)
      let val = trim_str(slice_str(line, colon + 2, line.length()))
      if val.length() > 0 && !str_contains(val, " ") && !fields.contains(key) {
        fields.set(key, val)
      }
    }
  }
  let scope_raw = fields.get("scope").unwrap_or("")
  let scope : Array[String] = []
  if scope_raw.length() > 0 {
    for part in split_char(scope_raw, 0x2C) {
      if part.length() > 0 {
        scope.push(part)
      }
    }
  }
  let wave = match rt_parse_release_tag(tag) {
    Some(p) => p.wave
    None => 1
  }
  let out : Map[String, Json] = Map([])
  out.set("commit", Json::string(commit))
  out.set("scope", json_str_array(scope))
  for kv in [
    ("source", "source"),
    ("requestRef", "request_ref"),
    ("channel", "channel"),
    ("workflow", "workflow"),
    ("run", "run"),
  ] {
    match fields.get(kv.1) {
      Some(v) => out.set(kv.0, Json::string(v))
      None => out.set(kv.0, Json::null())
    }
  }
  out.set(
    "iosReleaseType",
    Json::string(fields.get("ios_release_type").unwrap_or("AFTER_APPROVAL")),
  )
  out.set("wave", Json::number(wave.to_double()))
  Json::object(out).stringify()
}

///|
fn rt_superseded(
  stables : Array[(String, Array[String])],
  intent_tag : String,
  intent_scope : Array[String],
) -> Bool {
  let version = match rt_parse_release_tag(intent_tag) {
    Some(p) => p.version
    None => return false
  }
  for st in stables {
    let (s_tag, s_scope) = st
    let s_ver = match rt_parse_release_tag(s_tag) {
      Some(p) => p.version
      None => continue
    }
    if rt_compare_semver_str(s_ver, version) <= 0 {
      continue
    }
    let mut covers_all = true
    for c in intent_scope {
      let mut found = false
      for sc in s_scope {
        if sc == c {
          found = true
          break
        }
      }
      if !found {
        covers_all = false
        break
      }
    }
    if covers_all {
      return true
    }
  }
  false
}

///|
pub fn release_train_reconcile_json(input_json : String) -> String {
  let root = match parse_json_safe(input_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let intents : Array[Map[String, Json]] = []
  match root.get("intents") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => intents.push(m)
          None => ()
        }
      }
    _ => ()
  }
  let tag_states : Map[String, String] = Map([])
  match root.get("tagStates") {
    Some(Object(m)) =>
      for entry in m {
        match j_str(entry.1) {
          Some(s) => tag_states.set(entry.0, s)
          None => ()
        }
      }
    _ => ()
  }
  let ancestors : Map[String, Bool] = Map([])
  match root.get("ancestors") {
    Some(Object(m)) =>
      for entry in m {
        match j_bool(entry.1) {
          Some(b) => ancestors.set(entry.0, b)
          None => ()
        }
      }
    _ => ()
  }
  let stables : Array[(String, Array[String])] = []
  match root.get("stables") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) =>
            stables.push((obj_get_str(m, "tag", ""), obj_get_str_array(m, "scope")))
          None => ()
        }
      }
    _ => ()
  }

  let inflight_parts : Map[String, Bool] = Map([])
  for intent in intents {
    if obj_get_str(intent, "state", "") == "inflight" {
      let part = obj_get_str(intent, "id", "") +
        "/" +
        join_strs(obj_get_str_array(intent, "scope"), "+")
      inflight_parts.set(part, true)
    }
  }

  let updates : Array[Json] = []
  let open_list : Array[Map[String, Json]] = []
  let pending : Array[Json] = []

  for intent in intents {
    if obj_get_str(intent, "state", "") != "inflight" {
      continue
    }
    let tag = obj_get_str(intent, "tag", "")
    let state = tag_states.get(tag).unwrap_or("untagged")
    let ref_name = obj_get_str(intent, "ref", "")
    let has_stable = intent.contains("stable")
    if state == "success" {
      let u : Map[String, Json] = Map([])
      u.set("delete", Json::string(ref_name))
      updates.push(Json::object(u))
    } else if state == "active" {
      ()
    } else if !has_stable {
      let id = obj_get_str(intent, "id", "")
      let scope = obj_get_str_array(intent, "scope")
      let sha = obj_get_str(intent, "sha", "")
      let reopened = match rt_intent_ref_inner(id, scope, None) {
        Ok(v) => v
        Err(_) => ""
      }
      let del_u : Map[String, Json] = Map([])
      del_u.set("delete", Json::string(ref_name))
      updates.push(Json::object(del_u))
      let cre_u : Map[String, Json] = Map([])
      cre_u.set("create", Json::string(reopened))
      cre_u.set("sha", Json::string(sha))
      updates.push(Json::object(cre_u))

      let next_intent : Map[String, Json] = Map([])
      for entry in intent {
        if entry.0 != "tag" {
          next_intent.set(entry.0, entry.1)
        }
      }
      next_intent.set("ref", Json::string(reopened))
      next_intent.set("state", Json::string("open"))
      open_list.push(next_intent)
    } else if state == "untagged" ||
              rt_superseded(stables, tag, obj_get_str_array(intent, "scope")) {
      let del_u : Map[String, Json] = Map([])
      del_u.set("delete", Json::string(ref_name))
      updates.push(Json::object(del_u))
    } else {
      pending.push(Json::object(intent))
    }
  }

  for intent in intents {
    if obj_get_str(intent, "state", "") != "open" {
      continue
    }
    let part = obj_get_str(intent, "id", "") +
      "/" +
      join_strs(obj_get_str_array(intent, "scope"), "+")
    if inflight_parts.get(part) == Some(true) {
      let del_u : Map[String, Json] = Map([])
      del_u.set("delete", Json::string(obj_get_str(intent, "ref", "")))
      updates.push(Json::object(del_u))
    } else {
      open_list.push(intent)
    }
  }

  let stable_ready : Array[Map[String, Json]] = []
  let eligible_list : Array[Map[String, Json]] = []
  let selected_set : Map[String, Bool] = Map([])
  for intent in open_list {
    match intent.get("stable") {
      Some(Object(st)) => {
        let chk = obj_get_str(st, "checkedSha", "")
        if chk.length() == 0 || ancestors.get(chk) == Some(true) {
          stable_ready.push(intent)
        }
      }
      _ => {
        let sha = obj_get_str(intent, "sha", "")
        if ancestors.get(sha) == Some(true) {
          eligible_list.push(intent)
          for c in obj_get_str_array(intent, "scope") {
            selected_set.set(c, true)
          }
        }
      }
    }
  }
  fn cmp_by_id(a : Map[String, Json], b : Map[String, Json]) -> Int {
    let ai = rt_parse_u64_strict(obj_get_str(a, "id", "0"))
    let bi = rt_parse_u64_strict(obj_get_str(b, "id", "0"))
    if ai < bi { -1 } else if ai > bi { 1 } else { 0 }
  }
  stable_ready.sort_by(cmp_by_id)
  eligible_list.sort_by(cmp_by_id)

  let stable_json : Array[Json] = []
  for s in stable_ready {
    stable_json.push(Json::object(s))
  }
  let elig_json : Array[Json] = []
  for e in eligible_list {
    elig_json.push(Json::object(e))
  }
  let scope_out : Array[String] = []
  for c in rt_all_components() {
    if selected_set.get(c) == Some(true) {
      scope_out.push(c)
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("updates", Json::array(updates))
  out.set("pending", Json::array(pending))
  out.set("stable", Json::array(stable_json))
  out.set("eligible", Json::array(elig_json))
  out.set("scope", json_str_array(scope_out))
  Json::object(out).stringify()
}
