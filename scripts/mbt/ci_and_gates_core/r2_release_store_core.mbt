///|
fn r2_ok(val : Json) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(true))
  obj.set("value", val)
  Json::object(obj).stringify()
}

///|
fn r2_err(msg : String) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(false))
  obj.set("error", Json::string(msg))
  Json::object(obj).stringify()
}

///|
fn r2_normalize_prefix_inner(value : String) -> Result[String, String] {
  let trimmed = trim_str(value)
  if trimmed.length() == 0 {
    return Err("Missing --prefix")
  }
  let mut start = 0
  let mut end = trimmed.length()
  while start < end && trimmed.code_unit_at(start).to_int() == 0x2F {
    start = start + 1
  }
  while end > start && trimmed.code_unit_at(end - 1).to_int() == 0x2F {
    end = end - 1
  }
  let prefix = slice_str(trimmed, start, end)
  if prefix.length() == 0 {
    return Err("Invalid R2 prefix: " + value)
  }
  for part in split_char(prefix, 0x2F) {
    if part.length() == 0 || part == "." || part == ".." {
      return Err("Invalid R2 prefix: " + value)
    }
  }
  Ok(prefix)
}

///|
pub fn r2_normalize_prefix_json(value : String) -> String {
  match r2_normalize_prefix_inner(value) {
    Ok(v) => r2_ok(Json::string(v))
    Err(e) => r2_err(e)
  }
}

///|
fn r2_normalize_object_name_inner(value : String) -> Result[String, String] {
  if value.length() == 0 || str_contains(value, "\\") {
    return Err("Invalid release object name: " + value)
  }
  for part in split_char(value, 0x2F) {
    if part.length() == 0 || part == "." || part == ".." {
      return Err("Invalid release object name: " + value)
    }
  }
  Ok(value)
}

///|
pub fn r2_normalize_relative_object_name_json(value : String) -> String {
  match r2_normalize_object_name_inner(value) {
    Ok(v) => r2_ok(Json::string(v))
    Err(e) => r2_err(e)
  }
}

///|
pub fn r2_content_type(name : String) -> String {
  if str_ends_with(name, ".json") {
    "application/json"
  } else if str_ends_with(name, ".txt") {
    "text/plain; charset=utf-8"
  } else if str_ends_with(name, ".yml") || str_ends_with(name, ".yaml") {
    "application/yaml"
  } else if str_ends_with(name, ".gz") {
    "application/gzip"
  } else if str_ends_with(name, ".zip") {
    "application/zip"
  } else if str_ends_with(name, ".dmg") {
    "application/x-apple-diskimage"
  } else if str_ends_with(name, ".exe") {
    "application/vnd.microsoft.portable-executable"
  } else if str_ends_with(name, ".apk") {
    "application/vnd.android.package-archive"
  } else {
    "application/octet-stream"
  }
}

///|
pub fn r2_is_missing_object_output(stdout : String, stderr : String) -> Bool {
  let combined = to_lower_ascii(stdout + "\n" + stderr)
  if str_contains(combined, "nosuchkey") ||
     str_contains(combined, "not found") ||
     str_contains(combined, "does not exist") ||
     str_contains(combined, "10007") {
    return true
  }
  let idx = str_index_of_from(combined, "specified key", 0)
  idx >= 0 && str_index_of_from(combined, "not exist", idx) >= 0
}

///|
fn r2_line_is_sensitive(line : String) -> Bool {
  let low = to_lower_ascii(line)
  if has_word(low, "authorization") ||
     has_word(low, "token") ||
     has_word(low, "cookie") ||
     str_contains(low, "x-amz-") ||
     str_contains(low, "secret") ||
     str_contains(low, "password") ||
     str_contains(low, "credential") ||
     str_contains(low, "aws_") ||
     str_contains(low, "aws-") ||
     str_contains(low, "api_key") ||
     str_contains(low, "api-key") ||
     str_contains(low, "apikey") ||
     str_contains(low, "r2_release_") ||
     str_contains(low, "cloudflare_") {
    return true
  }
  let b_idx = str_index_of_from(low, "bearer", 0)
  if b_idx >= 0 {
    let mut j = b_idx + 6
    let mut saw_ws = false
    while j < low.length() && is_ascii_ws(low.code_unit_at(j).to_int()) {
      saw_ws = true
      j = j + 1
    }
    if saw_ws && j < low.length() {
      return true
    }
  }
  false
}

///|
pub fn r2_redact_release_evidence(text : String) -> String {
  let lines = split_char(normalize_lf(text), 0x0A)
  let out_lines : Array[String] = []
  for line in lines {
    if r2_line_is_sensitive(line) {
      out_lines.push("[redacted]")
    } else {
      out_lines.push(line)
    }
  }
  let cleaned = trim_str(join_strs(out_lines, "\n"))
  if cleaned.length() == 0 {
    return "(empty)"
  }
  if cleaned.length() <= 400 {
    return cleaned
  }
  slice_str(cleaned, 0, 140) +
  "\n…\n" +
  slice_str(cleaned, cleaned.length() - 140, cleaned.length())
}

///|
pub fn r2_format_download_failure(
  phase : String,
  bucket : String,
  key : String,
  stdout : String,
  stderr : String,
) -> String {
  let label = if phase == "probe" {
    "R2 probe download"
  } else if phase == "readback" {
    "R2 readback download"
  } else {
    "R2 download"
  }
  label +
  " " +
  bucket +
  "/" +
  key +
  " failed after 3 attempts: stdout=" +
  r2_redact_release_evidence(stdout) +
  "; stderr=" +
  r2_redact_release_evidence(stderr)
}

///|
pub fn r2_resolve_s3_config_json(
  account_id_raw : String,
  access_key_raw : String,
  secret_key_raw : String,
) -> String {
  let account_id = trim_str(account_id_raw)
  let access_key = trim_str(access_key_raw)
  let secret_key = trim_str(secret_key_raw)
  if access_key.length() == 0 && secret_key.length() == 0 {
    return r2_ok(Json::null())
  }
  if account_id.length() == 0 || access_key.length() == 0 || secret_key.length() == 0 {
    return r2_err(
      "R2 multipart upload requires CLOUDFLARE_ACCOUNT_ID, R2_RELEASE_ACCESS_KEY_ID, and R2_RELEASE_SECRET_ACCESS_KEY together",
    )
  }
  let creds : Map[String, Json] = Map([])
  creds.set("accessKeyId", Json::string(access_key))
  creds.set("secretAccessKey", Json::string(secret_key))
  let cfg : Map[String, Json] = Map([])
  cfg.set("region", Json::string("auto"))
  cfg.set("endpoint", Json::string("https://" + account_id + ".r2.cloudflarestorage.com"))
  cfg.set("credentials", Json::object(creds))
  cfg.set("maxAttempts", Json::number(5.0))
  r2_ok(Json::object(cfg))
}

///|
pub fn r2_upload_timeout_ms(size : Double) -> Double {
  if size != size || size < 0.0 || size > 9007199254740991.0 || size.floor() != size {
    return -1.0
  }
  let extra = (size / 524288.0 * 1000.0).ceil()
  180000.0 + extra
}

///|
pub fn r2_release_part_prefix_json(
  prefix : String,
  part_raw : String,
  run_id : String,
  attempt : String,
) -> String {
  let part = trim_str(part_raw)
  if part.length() == 0 {
    return r2_err("Missing --part")
  }
  let first = part.code_unit_at(0).to_int()
  let mut part_ok = is_ascii_lower(first) || is_ascii_digit(first)
  for i = 1; i < part.length(); i = i + 1 {
    let c = part.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2D) {
      part_ok = false
      break
    }
  }
  if !part_ok {
    return r2_err("Invalid release part: " + part)
  }
  let mut rid_ok = run_id.length() > 0
  for i = 0; i < run_id.length(); i = i + 1 {
    if !is_ascii_digit(run_id.code_unit_at(i).to_int()) {
      rid_ok = false
      break
    }
  }
  let att_num = parse_nonneg_int(attempt)
  if !rid_ok || att_num < 1 {
    return r2_err("Release parts require GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT")
  }
  match r2_normalize_prefix_inner(prefix) {
    Ok(norm_prefix) =>
      r2_ok(Json::string(norm_prefix + "/parts/" + part + "/" + run_id + "-" + attempt))
    Err(e) => r2_err(e)
  }
}

///|
fn r2_is_hex64_lower(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !is_hex_lower_or_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn r2_is_release_object_key(key : String, prefix : String, name : String) -> Bool {
  if key == prefix + "/" + name {
    return true
  }
  let parts_prefix = prefix + "/parts/"
  if !str_starts_with(key, parts_prefix) {
    return false
  }
  let tail = slice_str(key, parts_prefix.length(), key.length())
  let suffix = "/" + name
  if !str_ends_with(tail, suffix) {
    return false
  }
  let mid = slice_str(tail, 0, tail.length() - suffix.length())
  let segs = split_char(mid, 0x2F)
  if segs.length() != 2 {
    return false
  }
  let part = segs[0]
  let run_att = segs[1]
  if part.length() == 0 {
    return false
  }
  let p0 = part.code_unit_at(0).to_int()
  if !(is_ascii_lower(p0) || is_ascii_digit(p0)) {
    return false
  }
  for i = 1; i < part.length(); i = i + 1 {
    let c = part.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2D) {
      return false
    }
  }
  let dash = str_index_of_from(run_att, "-", 0)
  if dash <= 0 || dash >= run_att.length() - 1 {
    return false
  }
  let left = slice_str(run_att, 0, dash)
  let right = slice_str(run_att, dash + 1, run_att.length())
  for i = 0; i < left.length(); i = i + 1 {
    if !is_ascii_digit(left.code_unit_at(i).to_int()) {
      return false
    }
  }
  parse_nonneg_int(right) >= 1
}

///|
pub fn r2_validate_manifest_json(
  manifest_json : String,
  bucket : String,
  prefix : String,
) -> String {
  let m = match parse_json_safe(manifest_json) {
    Some(Object(obj)) => obj
    _ => return r2_err("Invalid R2 release manifest for " + bucket + "/" + prefix)
  }
  let files = match m.get("files") {
    Some(Array(a)) if a.length() > 0 => a
    _ => return r2_err("Invalid R2 release manifest for " + bucket + "/" + prefix)
  }
  if obj_get_int(m, "schemaVersion", -1) != 1 ||
     obj_get_str(m, "bucket", "") != bucket ||
     obj_get_str(m, "prefix", "") != prefix {
    return r2_err("Invalid R2 release manifest for " + bucket + "/" + prefix)
  }
  let seen : Map[String, Bool] = Map([])
  for fval in files {
    let fm = match j_obj(fval) {
      Some(o) => o
      None => return r2_err("Invalid R2 release manifest file: " + fval.stringify())
    }
    let name = match r2_normalize_object_name_inner(obj_get_str(fm, "name", "")) {
      Ok(n) => n
      Err(e) => return r2_err(e)
    }
    let key = obj_get_str(fm, "key", "")
    let size_ok = match fm.get("size") {
      Some(Number(sz, ..)) => sz >= 0.0 && sz <= 9007199254740991.0 && sz.floor() == sz
      _ => false
    }
    let sha = obj_get_str(fm, "sha256", "")
    if seen.get(name) == Some(true) ||
       !r2_is_release_object_key(key, prefix, name) ||
       !size_ok ||
       !r2_is_hex64_lower(sha) {
      return r2_err("Invalid R2 release manifest file: " + fval.stringify())
    }
    seen.set(name, true)
  }
  r2_ok(Json::boolean(true))
}

///|
pub fn r2_build_checksums_text(files_json : String) -> String {
  let files = match parse_json_safe(files_json) {
    Some(Array(a)) => a
    _ => return ""
  }
  let buf = StringBuilder()
  for fval in files {
    match j_obj(fval) {
      Some(fm) => {
        let name = obj_get_str(fm, "name", "")
        if name != "checksums.txt" {
          buf.write_string(obj_get_str(fm, "sha256", ""))
          buf.write_string("  ")
          buf.write_string(name)
          buf.write_char('\n')
        }
      }
      None => ()
    }
  }
  buf.to_string()
}

///|
fn r2_extract_client_tag_version(tag : String) -> String {
  if str_starts_with(tag, "cli-v") {
    slice_str(tag, 5, tag.length())
  } else if str_starts_with(tag, "desktop-v") {
    slice_str(tag, 9, tag.length())
  } else if str_starts_with(tag, "android-v") {
    slice_str(tag, 9, tag.length())
  } else {
    ""
  }
}

///|
pub fn r2_release_channel_of(tag : String) -> String {
  let ver = r2_extract_client_tag_version(tag)
  if ver.length() == 0 {
    return ""
  }
  match rt_parse_semver(ver) {
    Some(sv) => if sv.is_beta { "dev" } else { "stable" }
    None => ""
  }
}

///|
pub fn r2_validate_channel_publish_json(
  manifest_component : String,
  manifest_tag : String,
  component : String,
  channel : String,
  has_current : Bool,
  current_tag : String,
) -> String {
  if manifest_component.length() > 0 && manifest_component != component {
    return r2_err(
      "Manifest component " + manifest_component + " does not match " + component,
    )
  }
  let ver = r2_extract_client_tag_version(manifest_tag)
  let sv = match rt_parse_semver(ver) {
    Some(v) => v
    None => return r2_err("Release tag has no release version: " + manifest_tag)
  }
  let owner = if sv.is_beta { "dev" } else { "stable" }
  if channel != owner {
    return r2_err(
      manifest_tag + " belongs on the " + owner + " channel, not " + channel,
    )
  }
  if has_current {
    let cur_ver = r2_extract_client_tag_version(current_tag)
    match rt_parse_semver(cur_ver) {
      None => return r2_err("Release tag has no release version: " + current_tag)
      Some(cur_sv) =>
        if rt_compare_semver_parts(sv, cur_sv) < 0 {
          return r2_err(
            component +
            " " +
            channel +
            " already names " +
            current_tag +
            "; refusing to move it back to " +
            manifest_tag,
          )
        }
    }
  }
  r2_ok(Json::boolean(true))
}

///|
fn r2_camel_case_flag(flag : String) -> String {
  let buf = StringBuilder()
  let len = flag.length()
  let mut i = 0
  while i < len {
    let c = flag.code_unit_at(i).to_int()
    if c == 0x2D && i + 1 < len && is_ascii_lower(flag.code_unit_at(i + 1).to_int()) {
      buf.write_char(Int::unsafe_to_char(flag.code_unit_at(i + 1).to_int() - 32))
      i = i + 2
    } else {
      buf.write_string(slice_str(flag, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
pub fn r2_parse_cli_args_json(argv : FixedArray[String]) -> String {
  let command = if argv.length() > 0 { argv[0] } else { "" }
  let options : Map[String, Json] = Map([])
  let mut i = 1
  while i < argv.length() {
    let key = argv[i]
    if !str_starts_with(key, "--") {
      return r2_err("Unexpected argument: " + key)
    }
    if key == "--allow-missing" {
      options.set("allowMissing", Json::boolean(true))
    } else if key == "--exclude-manifest" {
      options.set("excludeManifest", Json::boolean(true))
    } else if key == "--checksums" {
      options.set("checksums", Json::boolean(true))
    } else {
      let camel = r2_camel_case_flag(slice_str(key, 2, key.length()))
      i = i + 1
      if i < argv.length() {
        options.set(camel, Json::string(argv[i]))
      }
    }
    i = i + 1
  }
  let out : Map[String, Json] = Map([])
  out.set("command", Json::string(command))
  out.set("options", Json::object(options))
  r2_ok(Json::object(out))
}
