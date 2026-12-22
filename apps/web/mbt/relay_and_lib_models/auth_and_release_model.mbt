///| Pure auth URL/session/OAuth models and GitHub release SemVer/wave/notes
///| models for `auth-client.ts` and `github-release.ts`.

///|
pub fn ar_resolve_account_url(
  hub_url : String,
  auth_origin : String,
  through_app : Bool,
  has_window : Bool,
  window_origin : String,
  shares_site : Bool,
  native_auth_route : String,
  browser_auth_route : String,
) -> String {
  let prefix = auth_origin + "/api/auth/"
  if !rlm_starts_with(hub_url, prefix) {
    return hub_url
  }
  let suffix = hub_url.unsafe_substring(start=prefix.length(), end=hub_url.length())
  if through_app {
    native_auth_route + "/" + suffix
  } else if has_window && shares_site {
    window_origin + browser_auth_route + "/" + suffix
  } else {
    hub_url
  }
}

///|
pub fn ar_sign_in_step(two_factor_redirect : Bool) -> String {
  if two_factor_redirect { "two_factor" } else { "signed_in" }
}

///|
pub fn ar_is_passkey_cancel_code(code : String) -> Bool {
  code == "AUTH_CANCELLED" || code == "ERROR_CEREMONY_ABORTED"
}

///|
pub fn ar_emails_match(a : String, b : String) -> Bool {
  rlm_lower(rlm_trim(a)) == rlm_lower(rlm_trim(b))
}

///|
pub fn ar_expires_at_seconds(epoch_ms : Double) -> Double {
  if epoch_ms.is_nan() || epoch_ms.is_inf() {
    return -1.0
  }
  (epoch_ms / 1000.0).floor()
}

///|
pub fn ar_classify_session_check(
  has_user_id : Bool,
  has_user_email : Bool,
  has_jwt : Bool,
  through_app : Bool,
) -> String {
  if !has_user_id || !has_user_email {
    "empty_user"
  } else if !has_jwt {
    if through_app { "missing_jwt_app" } else { "missing_jwt_throw" }
  } else {
    "ok"
  }
}

///|
pub fn ar_filter_oauth_prompt(raw_prompt : String) -> String {
  let parts = rlm_split_cu(raw_prompt, 32)
  let kept : Array[String] = []
  for i = 0; i < parts.length(); i = i + 1 {
    let tok = parts[i]
    if tok.length() > 0 && tok != "login" {
      kept.push(tok)
    }
  }
  let buf = StringBuilder()
  for i = 0; i < kept.length(); i = i + 1 {
    if i > 0 {
      buf.write_char(' ')
    }
    buf.write_string(kept[i])
  }
  buf.to_string()
}

///|
pub fn ar_split_oauth_scopes(raw : String) -> FixedArray[String] {
  let out : Array[String] = []
  let n = raw.length()
  let mut start = 0
  for i = 0; i < n; i = i + 1 {
    let cu = raw.code_unit_at(i).to_int()
    if cu == 32 || cu == 44 {
      if i > start {
        out.push(raw.unsafe_substring(start~, end=i))
      }
      start = i + 1
    }
  }
  if n > start {
    out.push(raw.unsafe_substring(start~, end=n))
  }
  rlm_to_fixed_str(out)
}

///|
priv struct ParsedSemver {
  valid : Bool
  parts : Array[Int]
  prerelease : String
}

///|
fn parse_semver_str(raw : String) -> ParsedSemver {
  let trimmed = rlm_trim(raw)
  let s = if rlm_starts_with(trimmed, "v") || rlm_starts_with(trimmed, "V") {
    trimmed.unsafe_substring(start=1, end=trimmed.length())
  } else {
    trimmed
  }
  let plus = rlm_index_of(s, "+", 0)
  let no_build = if plus >= 0 { s.unsafe_substring(start=0, end=plus) } else { s }
  let dash = rlm_index_of(no_build, "-", 0)
  let core = if dash >= 0 { no_build.unsafe_substring(start=0, end=dash) } else { no_build }
  let prerelease = if dash >= 0 {
    no_build.unsafe_substring(start=dash + 1, end=no_build.length())
  } else {
    ""
  }
  let raw_parts = rlm_split_cu(core, 46)
  if raw_parts.length() < 2 {
    return { valid: false, parts: [], prerelease: "" }
  }
  let parts : Array[Int] = []
  for i = 0; i < raw_parts.length(); i = i + 1 {
    let n = rlm_parse_uint_str(raw_parts[i])
    if n < 0 {
      return { valid: false, parts: [], prerelease: "" }
    }
    parts.push(n)
  }
  { valid: true, parts, prerelease }
}

///|
fn release_version_from_tag_str(tag : String) -> String {
  let idx = rlm_index_of(tag, "-v", 0)
  if idx >= 0 {
    tag.unsafe_substring(start=idx + 2, end=tag.length())
  } else if rlm_starts_with(tag, "v") {
    tag.unsafe_substring(start=1, end=tag.length())
  } else {
    tag
  }
}

///|
pub fn ar_compare_release_versions(left : String, right : String) -> Int {
  let pl = parse_semver_str(left)
  let pr = parse_semver_str(right)
  if !pl.valid || !pr.valid {
    return rlm_cmp_str(left, right)
  }
  let max_len = if pl.parts.length() > pr.parts.length() {
    pl.parts.length()
  } else {
    pr.parts.length()
  }
  for i = 0; i < max_len; i = i + 1 {
    let lp = if i < pl.parts.length() { pl.parts[i] } else { 0 }
    let rp = if i < pr.parts.length() { pr.parts[i] } else { 0 }
    if lp != rp {
      return lp - rp
    }
  }
  let l_pre = pl.prerelease
  let r_pre = pr.prerelease
  if l_pre.length() > 0 && r_pre.length() == 0 {
    return -1
  }
  if l_pre.length() == 0 && r_pre.length() > 0 {
    return 1
  }
  if l_pre.length() == 0 && r_pre.length() == 0 {
    return 0
  }
  let l_ids = rlm_split_cu(l_pre, 46)
  let r_ids = rlm_split_cu(r_pre, 46)
  let min_ids = if l_ids.length() < r_ids.length() { l_ids.length() } else { r_ids.length() }
  for i = 0; i < min_ids; i = i + 1 {
    let li = l_ids[i]
    let ri = r_ids[i]
    if li == ri {
      continue
    }
    let ln = rlm_parse_uint_str(li)
    let rn = rlm_parse_uint_str(ri)
    if ln >= 0 && rn >= 0 {
      return ln - rn
    }
    if (ln >= 0) != (rn >= 0) {
      return if ln >= 0 { -1 } else { 1 }
    }
    return rlm_cmp_str(li, ri)
  }
  l_ids.length() - r_ids.length()
}

///|
pub fn ar_select_latest_published_release_index(
  tags : FixedArray[String],
  drafts : FixedArray[Bool],
  prereleases : FixedArray[Bool],
  eligibles : FixedArray[Bool],
  tag_prefix : String,
) -> Int {
  let mut best_idx = -1
  let mut best_ver = ""
  for i = 0; i < tags.length(); i = i + 1 {
    let tag = tags[i]
    if !rlm_starts_with(tag, tag_prefix) || drafts[i] || prereleases[i] || !eligibles[i] {
      continue
    }
    let ver = release_version_from_tag_str(tag)
    let parsed = parse_semver_str(ver)
    if parsed.valid && parsed.prerelease.length() > 0 {
      continue
    }
    if best_idx < 0 || ar_compare_release_versions(ver, best_ver) > 0 {
      best_idx = i
      best_ver = ver
    }
  }
  best_idx
}

///|
pub fn ar_parse_stable_wave_number(version : String, ref_str : String) -> Int {
  let prefix = "refs/tags/xmatrix-v" + version + "+wave."
  if !rlm_starts_with(ref_str, prefix) {
    return -1
  }
  let suffix = ref_str.unsafe_substring(start=prefix.length(), end=ref_str.length())
  if suffix.length() == 0 || suffix.code_unit_at(0).to_int() == 48 {
    return -1
  }
  let wave = rlm_parse_uint_str(suffix)
  if wave >= 2 { wave } else { -1 }
}

///|
pub fn ar_sort_stable_wave_tags(version : String, refs : FixedArray[String]) -> FixedArray[String] {
  let waves : Array[Int] = []
  for i = 0; i < refs.length(); i = i + 1 {
    let w = ar_parse_stable_wave_number(version, refs[i])
    if w >= 2 {
      waves.push(w)
    }
  }
  // Sort descending by wave number.
  for i = 1; i < waves.length(); i = i + 1 {
    let cur = waves[i]
    let mut j = i - 1
    while j >= 0 && waves[j] < cur {
      waves[j + 1] = waves[j]
      j -= 1
    }
    waves[j + 1] = cur
  }
  FixedArray::makei(waves.length(), fn(i) {
    "xmatrix-v" + version + "+wave." + waves[i].to_string()
  })
}

///|
pub fn ar_has_complete_desktop_mac_assets(tag_name : String, asset_names : FixedArray[String]) -> Bool {
  if !rlm_starts_with(tag_name, "desktop-v") {
    return false
  }
  let version = tag_name.unsafe_substring(start=9, end=tag_name.length())
  if version.length() == 0 {
    return false
  }
  let present : Map[String, Bool] = Map([])
  for i = 0; i < asset_names.length(); i = i + 1 {
    present[asset_names[i]] = true
  }
  let required : FixedArray[String] = [
    "latest-mac.yml",
    "xMatrix-" + version + "-arm64.dmg",
    "xMatrix-" + version + "-arm64.zip",
    "xMatrix-" + version + "-arm64.dmg.blockmap",
    "xMatrix-" + version + "-arm64.zip.blockmap",
  ]
  for i = 0; i < required.length(); i = i + 1 {
    if !present.contains(required[i]) {
      return false
    }
  }
  true
}

///|
fn normalize_crlf(s : String) -> String {
  if rlm_index_of(s, "\r\n", 0) < 0 {
    return s
  }
  let n = s.length()
  let buf = StringBuilder(capacity=n)
  let mut i = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    if cu == 13 && i + 1 < n && s.code_unit_at(i + 1).to_int() == 10 {
      buf.write_char('\n')
      i += 2
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
      i += 1
    }
  }
  buf.to_string()
}

///|
fn has_release_marker_comment(s : String) -> Bool {
  let mut pos = 0
  while true {
    let idx = rlm_index_of(s, "<!--", pos)
    if idx < 0 {
      return false
    }
    let mut j = idx + 4
    while j < s.length() && is_ws_cu(s.code_unit_at(j).to_int()) {
      j += 1
    }
    if rlm_starts_with(s.unsafe_substring(start=j, end=s.length()), "xmatrix-release-") {
      return true
    }
    pos = idx + 4
  }
  false
}

///|
fn starts_with_heading_level(body : String, hashes : Int) -> Bool {
  if body.length() <= hashes {
    return false
  }
  for i = 0; i < hashes; i = i + 1 {
    if body.code_unit_at(i).to_int() != 35 {
      return false
    }
  }
  is_ws_cu(body.code_unit_at(hashes).to_int())
}

///|
pub fn ar_ordered_release_note_files(present_files : FixedArray[String]) -> FixedArray[String] {
  let present : Map[String, Bool] = Map([])
  for i = 0; i < present_files.length(); i = i + 1 {
    present[present_files[i]] = true
  }
  let canonical : FixedArray[String] = [
    "summary.md", "ios.md", "android.md", "web.md", "desktop.md", "cli.md", "hub.md", "notes.md",
  ]
  let out : Array[String] = []
  for i = 0; i < canonical.length(); i = i + 1 {
    if present.contains(canonical[i]) {
      out.push(canonical[i])
    }
  }
  rlm_to_fixed_str(out)
}

///|
fn heading_for_note_file(file : String) -> String {
  if file == "ios.md" {
    "iOS"
  } else if file == "android.md" {
    "Android"
  } else if file == "web.md" {
    "Website"
  } else if file == "desktop.md" {
    "Desktop"
  } else if file == "cli.md" {
    "CLI and daemon"
  } else if file == "hub.md" {
    "Hub and automation"
  } else if file == "notes.md" {
    "Compatibility and notes"
  } else {
    ""
  }
}

///|
pub fn ar_assemble_authored_release_notes(
  part_files : FixedArray[String],
  part_texts : FixedArray[String],
) -> String {
  let n = part_files.length()
  if n == 0 || n != part_texts.length() {
    return ""
  }
  let mut total_bytes = 0
  let sections : Array[String] = []
  for i = 0; i < n; i = i + 1 {
    let text = normalize_crlf(part_texts[i])
    total_bytes += rlm_utf8_byte_len(text)
    if total_bytes > 32768 {
      return ""
    }
    let body = rlm_trim(text)
    if body.length() == 0 || starts_with_heading_level(body, 1) || has_release_marker_comment(text) {
      return ""
    }
    let heading = heading_for_note_file(part_files[i])
    if heading.length() > 0 && !starts_with_heading_level(body, 2) {
      sections.push("## " + heading + "\n\n" + body)
    } else {
      sections.push(body)
    }
  }
  let buf = StringBuilder()
  for i = 0; i < sections.length(); i = i + 1 {
    if i > 0 {
      buf.write_string("\n\n")
    }
    buf.write_string(sections[i])
  }
  buf.to_string()
}
