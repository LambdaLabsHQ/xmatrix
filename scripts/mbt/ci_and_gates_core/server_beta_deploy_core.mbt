///|
fn sbd_parse_scope_inner(requested : String) -> Result[Array[String], String] {
  let raw : Array[String] = []
  for part in split_char(requested, 0x2C) {
    let t = trim_str(part)
    if t.length() > 0 {
      raw.push(t)
    }
  }
  let seen : Map[String, Bool] = Map([])
  let mut invalid = raw.length() == 0
  for item in raw {
    if (item != "hub" && item != "web") || seen.get(item) == Some(true) {
      invalid = true
      break
    }
    seen.set(item, true)
  }
  if invalid {
    return Err(
      "server beta components must be a unique subset of hub,web; got " +
      Json::string(requested).stringify(),
    )
  }
  let out : Array[String] = []
  if seen.get("hub") == Some(true) {
    out.push("hub")
  }
  if seen.get("web") == Some(true) {
    out.push("web")
  }
  Ok(out)
}

///|
pub fn sbd_parse_server_beta_scope_json(requested : String) -> String {
  match sbd_parse_scope_inner(requested) {
    Ok(v) => ci_ok(json_str_array(v))
    Err(e) => ci_err(e)
  }
}

///|
pub fn sbd_required_ledger_jobs_json(
  requested : String,
  hub_suite_job : String,
) -> String {
  match sbd_parse_scope_inner(requested) {
    Ok(scope) => {
      let has_hub = ci_str_in_array(scope, "hub")
      let jobs : Array[String] = if has_hub {
        ["node-checks", hub_suite_job]
      } else {
        ["node-checks"]
      }
      ci_ok(json_str_array(jobs))
    }
    Err(e) => ci_err(e)
  }
}

///|
pub fn sbd_server_beta_tag_message_json(
  tag : String,
  scope_csv : String,
  sha : String,
  run_id : String,
  request_ref : String,
) -> String {
  let scope = match sbd_parse_scope_inner(scope_csv) {
    Ok(v) => v
    Err(e) => return ci_err(e)
  }
  let lines : Array[String] = [
    "xMatrix production beta release " + tag,
    "",
    "scope: " + join_strs(scope, ","),
    "source: " + sha,
    "request_ref: " + request_ref,
    "channel: beta",
    "workflow: deploy-server-beta.yml",
    "run: " + run_id,
    "",
  ]
  ci_ok(Json::string(join_strs(lines, "\n")))
}

///|
pub fn sbd_build_receipt_json(input_json : String) -> String {
  let m = match parse_json_safe(input_json) {
    Some(Object(o)) => o
    _ => return ci_err("Invalid receipt input")
  }
  let scope_csv = obj_get_str(m, "scopeCsv", "")
  let components = match sbd_parse_scope_inner(scope_csv) {
    Ok(v) => v
    Err(e) => return ci_err(e)
  }
  let tag = obj_get_str(m, "tag", "")
  let version = obj_get_str(m, "version", "")
  let deploy_sha = obj_get_str(m, "deploySha", "")
  let run_id = obj_get_int64(m, "runId", 0L)
  let run_attempt = obj_get_int(m, "runAttempt", 1)
  let server_url = obj_get_str(m, "serverUrl", "")
  let repository = obj_get_str(m, "repository", "")
  let hub_url = obj_get_str(m, "hubUrl", "")
  let web_url = obj_get_str(m, "webUrl", "")
  let recorded_at = obj_get_str(m, "recordedAt", "")

  let out : Map[String, Json] = Map([])
  out.set("schemaVersion", Json::number(1.0))
  out.set("scope", Json::string(join_strs(components, ",")))
  out.set("components", json_str_array(components))
  out.set("releaseTag", Json::string(tag))
  out.set("version", Json::string(version))
  out.set("channel", Json::string("beta"))
  out.set("deploySha", Json::string(deploy_sha))
  if ci_str_in_array(components, "hub") {
    out.set("hubUrl", Json::string(hub_url))
  }
  if ci_str_in_array(components, "web") {
    out.set("webUrl", Json::string(web_url))
  }
  out.set("runId", Json::number(run_id.to_double()))
  out.set("runAttempt", Json::number(run_attempt.to_double()))
  out.set(
    "runUrl",
    Json::string(server_url + "/" + repository + "/actions/runs/" + run_id.to_string()),
  )
  out.set("recordedAt", Json::string(recorded_at))
  ci_ok(Json::object(out))
}

///|
pub fn sbd_is_valid_sentry_dsn(dsn : String) -> Bool {
  if !str_starts_with(dsn, "https://") {
    return false
  }
  let rest = slice_str(dsn, 8, dsn.length())
  let at = str_index_of_from(rest, "@", 0)
  if at <= 0 {
    return false
  }
  let key = slice_str(rest, 0, at)
  for i = 0; i < key.length(); i = i + 1 {
    if !is_hex_lower_or_digit(key.code_unit_at(i).to_int()) {
      return false
    }
  }
  let after_at = slice_str(rest, at + 1, rest.length())
  let slash = str_index_of_from(after_at, "/", 0)
  if slash <= 0 || slash >= after_at.length() - 1 {
    return false
  }
  let host = slice_str(after_at, 0, slash)
  for i = 0; i < host.length(); i = i + 1 {
    let c = host.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x2E || c == 0x2D) {
      return false
    }
  }
  let project = slice_str(after_at, slash + 1, after_at.length())
  for i = 0; i < project.length(); i = i + 1 {
    if !is_ascii_digit(project.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
pub fn sbd_is_claim_race_error(msg : String) -> Bool {
  let low = to_lower_ascii(msg)
  str_contains(low, "lost the race") ||
  str_contains(low, "held by running request") ||
  str_contains(low, "already exists")
}

///|
pub fn sbd_format_release_notes(
  scope_text : String,
  deploy_sha : String,
  tag : String,
  server_url : String,
  repository : String,
  run_id : String,
) -> String {
  join_strs(
    [
      "Production beta " +
      scope_text +
      " release completed from `" +
      deploy_sha +
      "` via single-VM fast path.",
      "",
      "- Scope: `" + scope_text + "`",
      "- Deployment receipt: R2 `xmatrix-release-receipts/production/" +
      tag +
      "/deployment`",
      "- Authoritative run: `" +
      server_url +
      "/" +
      repository +
      "/actions/runs/" +
      run_id +
      "`",
    ],
    "\n",
  )
}

///|
pub fn sbd_format_step_summary(
  tag : String,
  deploy_sha : String,
  scope_csv : String,
  timings_json : String,
) -> String {
  let rows : Array[String] = []
  match parse_json_safe(timings_json) {
    Some(Object(m)) =>
      for entry in m {
        match j_num(entry.1) {
          Some(ms) => {
            let tenths = (ms / 100.0 + 0.5).floor().to_int()
            let whole = tenths / 10
            let frac = tenths % 10
            rows.push(
              "| " +
              entry.0 +
              " | " +
              whole.to_string() +
              "." +
              frac.to_string() +
              "s |",
            )
          }
          None => ()
        }
      }
    _ => ()
  }
  "### Server Beta Deploy: `" +
  tag +
  "`\n\n- **Commit**: `" +
  deploy_sha +
  "`\n- **Scope**: `" +
  scope_csv +
  "`\n\n| Phase | Duration |\n| --- | --- |\n" +
  join_strs(rows, "\n") +
  "\n"
}
