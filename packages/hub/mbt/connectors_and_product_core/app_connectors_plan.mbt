///|
/// Pure GitHub app-connector request/response builders and authorization evaluators
/// (`packages/hub/src/app-connectors.ts`).

///|
pub fn app_conn_sender_snapshot_json(provider_id : String, provider_name : String) -> String {
  let out : Map[String, Json] = Map([])
  out["identityId"] = j_str("app:" + provider_id)
  out["kind"] = j_str("app")
  out["label"] = j_str(provider_name)
  out["name"] = j_str(provider_name)
  out["userId"] = j_str("")
  out["email"] = j_str("")
  out["avatarUrl"] = j_str("/app-connectors/" + encode_uri_component_ascii(provider_id) + ".svg")
  to_json_str(j_obj(out))
}

///|
pub fn app_conn_repo_path(owner : String, repo : String) -> String {
  "/repos/" + encode_uri_component_ascii(owner) + "/" + encode_uri_component_ascii(repo)
}

///|
pub fn app_conn_contents_path(
  owner : String,
  repo : String,
  file_path : String,
  has_ref : Bool,
  ref_str : String,
) -> String {
  let segs = split_char(file_path, 0x2F)
  let encoded : Array[String] = []
  for s in segs { encoded.push(encode_uri_component_ascii(s)) }
  app_conn_repo_path(owner, repo) + "/contents/" + join_strings(encoded, "/") +
  (if has_ref && ref_str.length() > 0 { "?ref=" + encode_uri_component_ascii(ref_str) } else { "" })
}

///|
pub fn app_conn_build_fetch_url(api_base : String, path : String) -> String {
  if str_starts_with(path, "http") {
    return path
  }
  let raw_base = if api_base.length() > 0 { api_base } else { "https://api.github.com" }
  let mut end = raw_base.length()
  while end > 0 && raw_base.code_unit_at(end - 1).to_int() == 0x2F {
    end = end - 1
  }
  let base = slice_str(raw_base, 0, end)
  if str_starts_with(path, "/") { base + path } else { base + "/" + path }
}

///|
pub fn app_conn_extract_installation_id(payload_json : String) -> String {
  let obj = parse_json_obj(payload_json).unwrap_or(Map([]))
  match obj.get("id") {
    Some(Json::String(s)) if trim_js(s).length() > 0 => trim_js(s)
    Some(Json::Number(n, ..)) if n == n =>
      if is_safe_integer_d(n) { n.to_int64().to_string() } else { n.to_string() }
    _ => ""
  }
}

///|
pub fn app_conn_extract_target_id(payload_json : String) -> String {
  let obj = parse_json_obj(payload_json).unwrap_or(Map([]))
  let acc = json_obj_or_empty(obj.get("account"))
  match acc.get("id") {
    Some(Json::Number(n, ..)) if n == n =>
      if is_safe_integer_d(n) { n.to_int64().to_string() } else { n.to_string() }
    _ => ""
  }
}

///|
pub fn app_conn_parse_access_token_json(payload_json : String) -> String {
  let obj = parse_json_obj(payload_json).unwrap_or(Map([]))
  let token = json_nonempty_str(obj, "token").unwrap_or("")
  if token.length() == 0 {
    return err_json("github_installation_token_missing")
  }
  let out : Map[String, Json] = Map([])
  out["token"] = j_str(token)
  match json_nonempty_str(obj, "expires_at") {
    Some(exp) => out["expiresAt"] = j_str(exp)
    None => ()
  }
  match json_arr_opt(obj, "repositories") {
    Some(repos) => {
      let names : Array[Json] = []
      for item in repos {
        match json_nonempty_str(json_obj_or_empty(Some(item)), "full_name") {
          Some(fn_name) => names.push(j_str(fn_name))
          None => ()
        }
      }
      out["repositories"] = j_arr(names)
    }
    None => ()
  }
  ok_json(out)
}

///|
pub fn app_conn_check_linker_admin(perm_json : String, github_user_id : Double) -> Bool {
  let perm = parse_json_obj(perm_json).unwrap_or(Map([]))
  let uid = json_num_opt(json_obj_or_empty(perm.get("user")), "id").unwrap_or(-1.0)
  uid == github_user_id && json_str_opt(perm, "permission") == Some("admin")
}

///|
pub fn app_conn_check_admin_repos_page_json(payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let repos = json_arr_opt(payload, "repositories").unwrap_or([])
  let ids : Array[Json] = []
  for item in repos {
    let r = json_obj_or_empty(Some(item))
    let rid = match json_num_opt(r, "id") {
      Some(n) if n == n => n
      _ => return err_json("not_admin")
    }
    if !json_bool_or(json_obj_or_empty(r.get("permissions")), "admin", false) {
      return err_json("not_admin")
    }
    ids.push(j_num(rid))
  }
  let out : Map[String, Json] = Map([])
  out["count"] = j_int(repos.length())
  out["ids"] = j_arr(ids)
  ok_json(out)
}

///|
pub fn app_conn_check_repo_probe_match(
  covered_json : String,
  owner : String,
  repo : String,
) -> Bool {
  let target = ascii_lower(owner + "/" + repo)
  for item in parse_json_arr(covered_json).unwrap_or([]) {
    match item {
      Json::String(s) if ascii_lower(s) == target => return true
      _ => ()
    }
  }
  false
}

///|
pub fn app_conn_extract_pr_facts_json(pull_json : String) -> String {
  let pull = parse_json_obj(pull_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["headSha"] = j_str(json_nonempty_str(json_obj_or_empty(pull.get("head")), "sha").unwrap_or(""))
  out["title"] = j_str(json_nonempty_str(pull, "title").unwrap_or(""))
  out["isOpen"] = j_bool(json_nonempty_str(pull, "state") == Some("open"))
  out["isPullRequest"] = j_bool(json_obj_or_empty(pull.get("pull_request")).length() > 0)
  out["defaultBranch"] = j_str(json_nonempty_str(pull, "default_branch").unwrap_or("main"))
  out["description"] = j_str(json_nonempty_str(pull, "description").unwrap_or(""))
  to_json_str(j_obj(out))
}

///|
pub fn app_conn_build_action_http_json(plan_json : String) -> String {
  let plan = parse_json_obj(plan_json).unwrap_or(Map([]))
  let kind = json_str_opt(plan, "kind").unwrap_or("")
  let out : Map[String, Json] = Map([])
  if kind == "create_issue" {
    let repo = json_obj_or_empty(plan.get("repository"))
    let owner = json_str_opt(repo, "owner").unwrap_or("")
    let name = json_str_opt(repo, "repo").unwrap_or("")
    let body : Map[String, Json] = Map([])
    body["title"] = plan.get("title").unwrap_or(j_str(""))
    match json_nonempty_str(plan, "body") { Some(b) => body["body"] = j_str(b); None => () }
    out["capability"] = j_str("github.issues.write")
    out["method"] = j_str("POST")
    out["path"] = j_str(app_conn_repo_path(owner, name) + "/issues")
    out["body"] = j_str(to_json_str(j_obj(body)))
    return ok_json(out)
  }
  if kind == "rerun_failed_jobs" {
    let repo = json_obj_or_empty(plan.get("repository"))
    let owner = json_str_opt(repo, "owner").unwrap_or("")
    let name = json_str_opt(repo, "repo").unwrap_or("")
    let run_id = json_text(plan, "runId")
    out["capability"] = j_str("github.actions.write")
    out["method"] = j_str("POST")
    out["path"] = j_str(app_conn_repo_path(owner, name) + "/actions/runs/" + run_id + "/rerun-failed-jobs")
    return ok_json(out)
  }
  if kind == "dispatch_workflow" {
    let repo = json_obj_or_empty(plan.get("repository"))
    let owner = json_str_opt(repo, "owner").unwrap_or("")
    let name = json_str_opt(repo, "repo").unwrap_or("")
    let wf = json_str_opt(plan, "workflowId").unwrap_or("")
    let body : Map[String, Json] = Map([])
    body["ref"] = plan.get("ref").unwrap_or(j_str(""))
    let inputs = json_obj_or_empty(plan.get("inputs"))
    if inputs.length() > 0 { body["inputs"] = j_obj(inputs) }
    out["capability"] = j_str("github.actions.write")
    out["method"] = j_str("POST")
    out["path"] = j_str(app_conn_repo_path(owner, name) + "/actions/workflows/" + encode_uri_component_ascii(wf) + "/dispatches")
    out["body"] = j_str(to_json_str(j_obj(body)))
    return ok_json(out)
  }
  if kind == "merge" || kind == "review" || kind == "update_issue_state" || kind == "comment" {
    let iref = json_obj_or_empty(plan.get("issueRef"))
    let owner = json_str_opt(iref, "owner").unwrap_or("")
    let name = json_str_opt(iref, "repo").unwrap_or("")
    let num = json_text(iref, "issueNumber")
    let rpath = app_conn_repo_path(owner, name)
    if kind == "merge" {
      let body : Map[String, Json] = Map([])
      match json_nonempty_str(plan, "method") { Some(m) => body["merge_method"] = j_str(m); None => () }
      out["capability"] = j_str("github.pull_requests.write")
      out["method"] = j_str("PUT")
      out["path"] = j_str(rpath + "/pulls/" + num + "/merge")
      out["body"] = j_str(to_json_str(j_obj(body)))
      return ok_json(out)
    }
    if kind == "review" {
      let body : Map[String, Json] = Map([])
      body["event"] = plan.get("event").unwrap_or(j_str(""))
      match json_nonempty_str(plan, "body") { Some(b) => body["body"] = j_str(b); None => () }
      out["capability"] = j_str("github.pull_requests.write")
      out["method"] = j_str("POST")
      out["path"] = j_str(rpath + "/pulls/" + num + "/reviews")
      out["body"] = j_str(to_json_str(j_obj(body)))
      return ok_json(out)
    }
    if kind == "update_issue_state" {
      let body : Map[String, Json] = Map([])
      body["state"] = plan.get("state").unwrap_or(j_str(""))
      out["method"] = j_str("PATCH")
      out["path"] = j_str(rpath + "/issues/" + num)
      out["body"] = j_str(to_json_str(j_obj(body)))
      return ok_json(out)
    }
    let body : Map[String, Json] = Map([])
    body["body"] = plan.get("commentBody").unwrap_or(j_str(""))
    out["method"] = j_str("POST")
    out["path"] = j_str(rpath + "/issues/" + num + "/comments")
    out["body"] = j_str(to_json_str(j_obj(body)))
    return ok_json(out)
  }
  err_json("unsupported_kind")
}

///|
pub fn app_conn_build_jwt_parts_json(app_id : String, now_sec : Double) -> String {
  let hdr : Map[String, Json] = Map([])
  hdr["alg"] = j_str("RS256")
  hdr["typ"] = j_str("JWT")
  let claims : Map[String, Json] = Map([])
  claims["iat"] = j_num(now_sec - 60.0)
  claims["exp"] = j_num(now_sec + 540.0)
  claims["iss"] = j_str(app_id)
  let out : Map[String, Json] = Map([])
  out["header"] = j_str(to_json_str(j_obj(hdr)))
  out["payload"] = j_str(to_json_str(j_obj(claims)))
  to_json_str(j_obj(out))
}

///|
pub fn app_conn_validate_completion_source(
  provider_id : String,
  source : String,
  parent : String,
) -> String {
  if provider_id != "github" || (source != "github-organizations" && source != "github-repositories") {
    return "connector_completion_source_unsupported"
  }
  if source == "github-repositories" && trim_js(parent).length() == 0 {
    return "connector_completion_parent_required"
  }
  ""
}

///|
pub fn app_conn_build_token_request_json(repos_json : String, perms_json : String) -> String {
  let req : Map[String, Json] = Map([])
  let kept : Array[Json] = []
  for item in parse_json_arr(repos_json).unwrap_or([]) {
    match item {
      Json::String(s) if s.length() > 0 => kept.push(j_str(s))
      _ => ()
    }
  }
  if kept.length() > 0 { req["repositories"] = j_arr(kept) }
  let perms = parse_json_obj(perms_json).unwrap_or(Map([]))
  if perms.length() > 0 { req["permissions"] = j_obj(perms) }
  if req.length() > 0 { to_json_str(j_obj(req)) } else { "" }
}

///|
pub fn app_conn_build_delegated_perms_json(read_scope : String) -> String {
  let perms : Map[String, Json] = Map([])
  perms["metadata"] = j_str("read")
  if read_scope == "code-scanning" { perms["security_events"] = j_str("read") }
  to_json_str(j_obj(perms))
}
