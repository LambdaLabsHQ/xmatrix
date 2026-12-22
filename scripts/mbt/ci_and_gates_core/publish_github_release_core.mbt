///|
pub fn pgr_normalize_asset_path(
  asset_path : String,
  is_win : Bool,
) -> String {
  if !is_win {
    return asset_path
  }
  if asset_path.length() >= 2 &&
     asset_path.code_unit_at(0).to_int() == 0x2F &&
     is_ascii_alpha(asset_path.code_unit_at(1).to_int()) &&
     (asset_path.length() == 2 || asset_path.code_unit_at(2).to_int() == 0x2F) {
    let drive = to_upper_ascii(slice_str(asset_path, 1, 2))
    let rest = slice_str(asset_path, 2, asset_path.length())
    return drive + ":" + rest
  }
  asset_path
}

///|
pub fn pgr_is_update_manifest_asset(name : String) -> Bool {
  let low = to_lower_ascii(name)
  let ext_len = if str_ends_with(low, ".yml") {
    4
  } else if str_ends_with(low, ".yaml") {
    5
  } else {
    return false
  }
  let stem = slice_str(low, 0, low.length() - ext_len)
  if stem == "latest" {
    return true
  }
  if !str_starts_with(stem, "latest-") || stem.length() <= 7 {
    return false
  }
  for i = 7; i < stem.length(); i = i + 1 {
    let c = stem.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c)) {
      return false
    }
  }
  true
}

///|
pub fn pgr_should_retry_status(status : Int) -> Bool {
  status == 408 || status == 409 || status == 425 || status == 429 || status >= 500
}

///|
pub fn pgr_should_retry_error(
  retryable : Bool,
  name : String,
  code : String,
  is_type_error : Bool,
  message : String,
) -> Bool {
  if retryable {
    return true
  }
  if name == "AbortError" ||
     name == "TimeoutError" ||
     code == "ECONNRESET" ||
     code == "ECONNREFUSED" ||
     code == "ETIMEDOUT" ||
     code == "EAI_AGAIN" ||
     code == "ENOTFOUND" ||
     code == "UND_ERR_CONNECT_TIMEOUT" ||
     code == "UND_ERR_HEADERS_TIMEOUT" ||
     code == "UND_ERR_BODY_TIMEOUT" ||
     code == "UND_ERR_SOCKET" {
    return true
  }
  is_type_error && str_contains(to_lower_ascii(message), "fetch failed")
}

///|
pub fn pgr_parse_curl_status_response_json(output : String) -> String {
  let mut last_nl = -1
  let mut i = output.length() - 1
  while i >= 0 {
    if output.code_unit_at(i).to_int() == 0x0A {
      last_nl = i
      break
    }
    i = i - 1
  }
  let text = if last_nl < 0 { "" } else { slice_str(output, 0, last_nl) }
  let status_str = if last_nl < 0 {
    output
  } else {
    slice_str(output, last_nl + 1, output.length())
  }
  let status = parse_nonneg_int(trim_str(status_str))
  if status < 0 {
    return ci_err("invalid curl status")
  }
  let out : Map[String, Json] = Map([])
  out.set("status", Json::number(status.to_double()))
  out.set("ok", Json::boolean(status >= 200 && status < 300))
  out.set("text", Json::string(if status == 204 { "" } else { text }))
  ci_ok(Json::object(out))
}

///|
pub fn pgr_build_curl_api_args_json(
  url : String,
  method_name : String,
  timeout_seconds : Int,
  headers_json : String,
  has_body : Bool,
  body : String,
) -> String {
  let eff_timeout = if timeout_seconds > 1 { timeout_seconds } else { 1 }
  let args : Array[String] = [
    "--silent",
    "--show-error",
    "--location",
    "--http1.1",
    "--connect-timeout",
    "20",
    "--max-time",
    eff_timeout.to_string(),
    "--request",
    method_name,
    "--write-out",
    "\n%{http_code}",
  ]
  match parse_json_safe(headers_json) {
    Some(Object(hm)) =>
      for entry in hm {
        match j_str(entry.1) {
          Some(v) if v.length() > 0 => {
            args.push("--header")
            args.push(entry.0 + ": " + v)
          }
          _ => ()
        }
      }
    _ => ()
  }
  if has_body && body.length() > 0 {
    args.push("--data-raw")
    args.push(body)
  }
  args.push(url)
  json_str_array(args).stringify()
}

///|
pub fn pgr_is_already_exists_422(status : Int, body : String) -> Bool {
  if status != 422 {
    return false
  }
  let low = to_lower_ascii(body)
  str_contains(low, "already_exists") || str_contains(low, "already exists")
}

///|
pub fn pgr_find_missing_assets(
  expected_names : FixedArray[String],
  actual_names : FixedArray[String],
) -> FixedArray[String] {
  let actual_set : Map[String, Bool] = Map([])
  for a in actual_names {
    actual_set.set(a, true)
  }
  let missing : Array[String] = []
  for name in expected_names {
    if actual_set.get(name) != Some(true) {
      missing.push(name)
    }
  }
  FixedArray::makei(missing.length(), fn(i) { missing[i] })
}

///|
pub fn pgr_parse_env_config_json(
  env_json : String,
  is_win : Bool,
  immutable_tag : Bool,
) -> String {
  let env = match parse_json_safe(env_json) {
    Some(Object(m)) => m
    _ => return ci_err("Missing required environment variable: GITHUB_REPOSITORY")
  }
  let required : Array[String] = [
    "GITHUB_REPOSITORY", "GITHUB_SHA", "GITHUB_TOKEN", "RELEASE_TAG",
    "RELEASE_TITLE", "RELEASE_NOTES", "RELEASE_PRERELEASE",
  ]
  for name in required {
    if obj_get_str(env, name, "").length() == 0 {
      return ci_err("Missing required environment variable: " + name)
    }
  }
  let allow_empty = obj_get_str(env, "RELEASE_ALLOW_EMPTY_ASSETS", "") == "true"
  let raw_assets = obj_get_str(env, "RELEASE_ASSETS", "")
  if !allow_empty && raw_assets.length() == 0 {
    return ci_err("Missing required environment variable: RELEASE_ASSETS")
  }
  let repo_full = obj_get_str(env, "GITHUB_REPOSITORY", "")
  let repo_parts = split_char(repo_full, 0x2F)
  let owner = if repo_parts.length() > 0 { repo_parts[0] } else { "" }
  let repo = if repo_parts.length() > 1 { repo_parts[1] } else { "" }
  let tag = obj_get_str(env, "RELEASE_TAG", "")
  let force_tag = obj_get_str(env, "RELEASE_FORCE_TAG", "") == "true"
  let keep_stale = obj_get_str(env, "RELEASE_KEEP_STALE_ASSETS", "") == "true"
  let draft_release = obj_get_str(env, "RELEASE_DRAFT", "") == "true"
  let immutable_version = immutable_tag ||
    obj_get_str(env, "RELEASE_IMMUTABLE_VERSION", "") == "true"
  let tx_id = obj_get_str(env, "RELEASE_TRANSACTION_ID", "")
  let update_meta = obj_get_str(env, "RELEASE_UPDATE_METADATA", "") != "false"
  let publish_after = obj_get_str(env, "RELEASE_PUBLISH_AFTER_UPLOAD", "") ==
    "true" ||
    (immutable_version && !draft_release)

  let asset_paths : Array[String] = []
  for line in split_char(raw_assets, 0x0A) {
    if line.length() > 0 {
      asset_paths.push(pgr_normalize_asset_path(line, is_win))
    }
  }
  let required_asset_names : Array[String] = []
  for line in split_char(obj_get_str(env, "RELEASE_REQUIRED_ASSET_NAMES", ""), 0x0A) {
    let t = trim_str(line)
    if t.length() > 0 {
      required_asset_names.push(t)
    }
  }
  let delete_asset_names : Array[String] = []
  for line in split_char(obj_get_str(env, "RELEASE_DELETE_ASSET_NAMES", ""), 0x0A) {
    if line.length() > 0 {
      delete_asset_names.push(line)
    }
  }
  if immutable_version {
    if force_tag {
      return ci_err(
        "RELEASE_FORCE_TAG cannot be used for an immutable versioned release.",
      )
    }
    if delete_asset_names.length() > 0 {
      return ci_err(
        "RELEASE_DELETE_ASSET_NAMES cannot be used for an immutable versioned release.",
      )
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("owner", Json::string(owner))
  out.set("repo", Json::string(repo))
  out.set("tag", Json::string(tag))
  out.set("assetPaths", json_str_array(asset_paths))
  out.set("requiredAssetNames", json_str_array(required_asset_names))
  out.set("deleteAssetNames", json_str_array(delete_asset_names))
  out.set("forceTag", Json::boolean(force_tag))
  out.set("keepStaleAssets", Json::boolean(keep_stale))
  out.set("draftRelease", Json::boolean(draft_release))
  out.set("immutableVersion", Json::boolean(immutable_version))
  out.set("releaseTransactionId", Json::string(tx_id))
  out.set("updateMetadata", Json::boolean(update_meta))
  out.set("publishAfterUpload", Json::boolean(publish_after))
  ci_ok(Json::object(out))
}
