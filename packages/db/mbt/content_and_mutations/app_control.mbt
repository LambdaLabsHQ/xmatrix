///|
fn is_valid_vercel_scope(s : String) -> Bool {
  let rest = if str_starts_with(s, "team_") {
    slice_str(s, 5, s.length())
  } else if str_starts_with(s, "user_") {
    slice_str(s, 5, s.length())
  } else {
    return false
  }
  let len = rest.length()
  if len < 1 || len > 80 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ident_char(rest.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_valid_vercel_installation(s : String) -> Bool {
  if !str_starts_with(s, "icfg_") {
    return false
  }
  let rest = slice_str(s, 5, s.length())
  let len = rest.length()
  if len < 1 || len > 80 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_alnum(rest.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_valid_slack_installation(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ident_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_valid_chat_space(room_provider : String, chat_space : String) -> Bool {
  if room_provider == "teams" {
    str_starts_with(chat_space, "room-") &&
    is_hex_lower_n(slice_str(chat_space, 5, chat_space.length()), 64)
  } else if room_provider == "telegram" {
    if !str_starts_with(chat_space, "-") {
      return false
    }
    let digits = slice_str(chat_space, 1, chat_space.length())
    if !is_pos_int_digits(digits, 16) {
      return false
    }
    match parse_double_ascii(chat_space) {
      Some(n) => is_safe_int(n)
      None => false
    }
  } else if room_provider == "feishu" {
    let mut slash = -1
    let len = chat_space.length()
    for i = 0; i < len; i = i + 1 {
      if chat_space.code_unit_at(i).to_int() == 0x2F {
        if slash >= 0 {
          return false
        }
        slash = i
      }
    }
    if slash < 1 || slash > 64 {
      return false
    }
    for i = 0; i < slash; i = i + 1 {
      if !is_ident_char(chat_space.code_unit_at(i).to_int()) {
        return false
      }
    }
    let right = slice_str(chat_space, slash + 1, len)
    if !str_starts_with(right, "oc_") {
      return false
    }
    let tail = slice_str(right, 3, right.length())
    let tlen = tail.length()
    if tlen < 4 || tlen > 64 {
      return false
    }
    for i = 0; i < tlen; i = i + 1 {
      if !is_ascii_alnum(tail.code_unit_at(i).to_int()) {
        return false
      }
    }
    true
  } else {
    if !str_starts_with(chat_space, "spaces/") {
      return false
    }
    let rest = slice_str(chat_space, 7, chat_space.length())
    let len = rest.length()
    if len < 1 || len > 128 {
      return false
    }
    for i = 0; i < len; i = i + 1 {
      if !is_ident_char(rest.code_unit_at(i).to_int()) {
        return false
      }
    }
    true
  }
}

///|
fn is_valid_wecom_app_identity(s : String) -> Bool {
  if !str_starts_with(s, "wecom|") {
    return false
  }
  let rest = slice_str(s, 6, s.length())
  let mut bar = -1
  let rlen = rest.length()
  for i = 0; i < rlen; i = i + 1 {
    if rest.code_unit_at(i).to_int() == 0x7C {
      if bar >= 0 {
        return false
      }
      bar = i
    }
  }
  if bar < 10 {
    return false
  }
  let corp = slice_str(rest, 0, bar)
  if !str_starts_with(corp, "ww") && !str_starts_with(corp, "wx") {
    return false
  }
  let ctail = slice_str(corp, 2, corp.length())
  if ctail.length() < 8 || ctail.length() > 64 {
    return false
  }
  for i = 0; i < ctail.length(); i = i + 1 {
    if !is_ascii_alnum(ctail.code_unit_at(i).to_int()) {
      return false
    }
  }
  is_hex_lower_n(slice_str(rest, bar + 1, rlen), 64)
}

///|
fn is_valid_app_remedy(s : String) -> Bool {
  if s == "reconnect" {
    return true
  }
  if !str_starts_with(s, "credential:") {
    return false
  }
  let rest = slice_str(s, 11, s.length())
  if rest.length() < 1 || rest.length() > 80 {
    return false
  }
  for i = 0; i < rest.length(); i = i + 1 {
    if !is_word_char(rest.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("normalizeAppStringArrayJson")
pub fn normalize_app_string_array_json(
  raw_json : String,
  has_value : Bool,
  field : String,
  fallback_json : String,
) -> JsonGateResult {
  if !has_value {
    return jgate_ok(fallback_json)
  }
  match parse_json_arr(raw_json) {
    None => jgate_err("invalid_app_request", 400, field + " is invalid")
    Some(arr) => {
      if arr.length() > 200 {
        return jgate_err("invalid_app_request", 400, field + " is invalid")
      }
      let items : Array[String] = []
      for item in arr {
        match item {
          String(s) => {
            let trimmed = trim_js(s)
            if trimmed.length() == 0 || s.length() > 300 {
              return jgate_err("invalid_app_request", 400, field + " is invalid")
            }
            items.push(trimmed)
          }
          _ => return jgate_err("invalid_app_request", 400, field + " is invalid")
        }
      }
      let sorted = dedupe_sorted_strings(items)
      jgate_ok(jarr(sorted.map(jstr)).stringify())
    }
  }
}

///|
#export_name("appendAppMetadataListsJson")
pub fn append_app_metadata_lists_json(
  metadata_json : String,
  append_json : String,
  has_append : Bool,
) -> JsonGateResult {
  if !has_append {
    return jgate_ok(metadata_json)
  }
  let base = match parse_json_obj(metadata_json) {
    Some(m) => m
    None => Map([])
  }
  let append = match parse_json_obj(append_json) {
    Some(m) => m
    None => return jgate_err("invalid_app_request", 400, "metadataAppend is invalid")
  }
  let merged : Map[String, Json] = Map([])
  for k, v in base {
    merged[k] = v
  }
  for field, raw in append {
    let val = match raw {
      String(s) => trim_js(s)
      _ => ""
    }
    if val.length() == 0 || val.length() > 300 {
      return jgate_err("invalid_app_request", 400, "metadataAppend is invalid")
    }
    let list : Array[String] = match merged.get(field) {
      None => []
      Some(Array(existing)) => {
        let out : Array[String] = []
        for entry in existing {
          match entry {
            String(s) => out.push(s)
            _ => ()
          }
        }
        out
      }
      Some(_) =>
        return jgate_err(
          "invalid_app_request",
          400,
          "metadataAppend field is not a list",
        )
    }
    let mut exists = false
    for s in list {
      if s == val {
        exists = true
        break
      }
    }
    if !exists {
      list.push(val)
      merged[field] = jarr(list.map(jstr))
    }
  }
  jgate_ok(jobj(merged).stringify())
}

///|
#export_name("parseAppPageCursor")
pub fn parse_app_page_cursor(
  raw : String?,
  arity : Int32,
) -> FixedArray[String]? {
  match raw {
    None => None
    Some(s) => {
      if s.length() == 0 {
        return None
      }
      match parse_json_arr(s) {
        None => None
        Some(arr) => {
          if arr.length() != arity.to_int() {
            return None
          }
          let out : Array[String] = []
          for item in arr {
            match item {
              String(str) => out.push(str)
              _ => return None
            }
          }
          Some(FixedArray::from_array(out))
        }
      }
    }
  }
}

///|
#export_name("checkAppSpaceRole")
pub fn check_app_space_role(
  role : String?,
  write : Bool,
  use_app : Bool,
) -> Bool {
  match role {
    None => false
    Some(r) => {
      if write && r != "owner" && r != "admin" {
        return false
      }
      if use_app && (r == "viewer" || r == "participant") {
        return false
      }
      true
    }
  }
}

///|
#export_name("normalizeGithubSourceKind")
pub fn normalize_github_source_kind(kind : String?) -> String {
  match kind {
    Some("issue") => "issue"
    Some("workflow_run") => "workflow_run"
    _ => "repository"
  }
}

///|
#export_name("validateAppLimit")
pub fn validate_app_limit(limit : Double, max_limit : Int32) -> GateError {
  if !is_safe_int(limit) || limit < 1.0 || limit > max_limit.to_double() {
    gate_err("invalid_app_request", 400, "limit is invalid")
  } else {
    gate_ok()
  }
}

///|
#export_name("validateAppGithubCatalogInvalidation")
pub fn validate_app_github_catalog_invalidation(
  installation_id : String,
  limit : Double,
) -> GateError {
  if !is_pos_int_digits(installation_id, 20) ||
    !is_safe_int(limit) ||
    limit < 1.0 ||
    limit > 1000.0 {
    gate_err("invalid_app_request", 400, "Invalid GitHub catalog invalidation")
  } else {
    gate_ok()
  }
}

///|
#export_name("validateAppGithubLinksRecord")
pub fn validate_app_github_links_record(
  github_user_id : Double,
  installation_ids_json : String,
) -> JsonGateResult {
  if !is_safe_int(github_user_id) || github_user_id < 1.0 {
    return jgate_err(
      "invalid_app_request",
      400,
      "Invalid GitHub installation link record",
    )
  }
  match parse_json_arr(installation_ids_json) {
    None =>
      jgate_err(
        "invalid_app_request",
        400,
        "Invalid GitHub installation link record",
      )
    Some(arr) => {
      if arr.length() > 100 {
        return jgate_err(
          "invalid_app_request",
          400,
          "Invalid GitHub installation link record",
        )
      }
      let out : Array[String] = []
      for item in arr {
        match item {
          String(s) =>
            if !is_pos_int_digits(s, 20) {
              return jgate_err(
                "invalid_app_request",
                400,
                "Invalid GitHub installation link record",
              )
            } else {
              out.push(s)
            }
          _ =>
            return jgate_err(
              "invalid_app_request",
              400,
              "Invalid GitHub installation link record",
            )
        }
      }
      jgate_ok(jarr(dedupe_preserve_order(out).map(jstr)).stringify())
    }
  }
}

///|
#export_name("extractGithubInstallationIdsJson")
pub fn extract_github_installation_ids_json(metadata_json : String) -> FixedArray[String] {
  match parse_json_obj(metadata_json) {
    None => FixedArray::from_array([])
    Some(meta) => {
      let out : Array[String] = []
      match json_get_str(meta, "installationId") {
        Some(s) => if s.length() > 0 { out.push(s) }
        None => ()
      }
      match json_get_arr(meta, "installationIds") {
        Some(arr) =>
          for item in arr {
            match item {
              String(s) => if s.length() > 0 { out.push(s) }
              _ => ()
            }
          }
        None => ()
      }
      FixedArray::from_array(out)
    }
  }
}

///|
#export_name("collectGithubInstallationsTouched")
pub fn collect_github_installations_touched(
  provider_id : String,
  metadata_jsons : FixedArray[String],
) -> FixedArray[String] {
  if provider_id != "github" {
    return FixedArray::from_array([])
  }
  let all : Array[String] = []
  for raw in metadata_jsons {
    let ids = extract_github_installation_ids_json(raw)
    for id in ids {
      all.push(id)
    }
  }
  FixedArray::from_array(dedupe_preserve_order(all))
}

///|
#export_name("validateAppOauthEventRoute")
pub fn validate_app_oauth_event_route(
  provider_id : String,
  limit : Double,
) -> GateError {
  if (provider_id != "slack" && provider_id != "linear") ||
    !is_safe_int(limit) ||
    limit < 1.0 ||
    limit > 100.0 {
    gate_err("invalid_app_request", 400, "Invalid OAuth event route")
  } else {
    gate_ok()
  }
}

///|
#export_name("validateAppVercelEventRoute")
pub fn validate_app_vercel_event_route(
  scope : String,
  limit : Double,
) -> GateError {
  if !is_valid_vercel_scope(scope) ||
    !is_safe_int(limit) ||
    limit < 1.0 ||
    limit > 100.0 {
    gate_err("invalid_app_request", 400, "Invalid Vercel event route")
  } else {
    gate_ok()
  }
}

///|
#export_name("validateAppRetirement")
pub fn validate_app_retirement(
  kind : String,
  installation_id : String,
  limit : Double,
  event_scope_id : String?,
) -> GateError {
  let within_limit = is_safe_int(limit) && limit >= 1.0 && limit <= 100.0
  if kind == "vercel" {
    let scope_ok = match event_scope_id {
      Some(s) => is_valid_vercel_scope(s)
      None => false
    }
    if !is_valid_vercel_installation(installation_id) ||
      !within_limit ||
      !scope_ok {
      return gate_err("invalid_app_request", 400, "Invalid Vercel retirement")
    }
    gate_ok()
  } else {
    if !is_valid_slack_installation(installation_id) || !within_limit {
      return gate_err("invalid_app_request", 400, "Invalid Slack retirement")
    }
    gate_ok()
  }
}

///|
pub(all) struct ConnectorEventRoutePlan {
  ok : Bool
  code : String
  status : Int32
  message : String
  room_provider : String
  bounded : Bool
  has_chat : Bool
}

///|
#export_name("validateAppConnectorEventRouteJson")
pub fn validate_app_connector_event_route_json(
  connection_id : String,
  bindings_json : String,
) -> ConnectorEventRoutePlan {
  let fail = fn(msg : String) -> ConnectorEventRoutePlan {
    {
      ok: false,
      code: "invalid_app_request",
      status: 400,
      message: msg,
      room_provider: "googlechat",
      bounded: false,
      has_chat: false,
    }
  }
  let root = match parse_json_obj(bindings_json) {
    Some(m) => m
    None => return fail("Invalid connector route bindings")
  }
  let oauth = json_get_obj(root, "oauthBinding")
  let gchat = json_get_obj(root, "googleChatBinding")
  let feishu = json_get_obj(root, "feishuBinding")
  let teams = json_get_obj(root, "teamsBinding")
  let telegram = json_get_obj(root, "telegramBinding")
  let wecom = json_get_obj(root, "wecomBinding")
  let mut chat_count = 0
  if gchat is Some(_) { chat_count = chat_count + 1 }
  if feishu is Some(_) { chat_count = chat_count + 1 }
  if teams is Some(_) { chat_count = chat_count + 1 }
  if telegram is Some(_) { chat_count = chat_count + 1 }
  let room_provider = if teams is Some(_) {
    "teams"
  } else if telegram is Some(_) {
    "telegram"
  } else if feishu is Some(_) {
    "feishu"
  } else {
    "googlechat"
  }
  let chat = match teams {
    Some(c) => Some(c)
    None =>
      match gchat {
        Some(c) => Some(c)
        None =>
          match feishu {
            Some(c) => Some(c)
            None => telegram
          }
      }
  }
  match chat {
    Some(c) => {
      let app_id = json_get_str(c, "appIdentity").unwrap_or("")
      let chat_space = json_get_str(c, "chatSpace").unwrap_or("")
      let grant_gen = json_get_str(c, "grantGeneration").unwrap_or("")
      if oauth is Some(_) ||
        chat_count > 1 ||
        !str_ends_with(connection_id, ":" + room_provider) ||
        app_id.length() > 600 ||
        !is_valid_chat_space(room_provider, chat_space) ||
        !is_uuid_lower_36(grant_gen) {
        return fail("Invalid bot room route grant")
      }
    }
    None => ()
  }
  match wecom {
    Some(w) => {
      let app_id = json_get_str(w, "appIdentity").unwrap_or("")
      let digest = json_get_str(w, "companyDigest").unwrap_or("")
      let grant_gen = json_get_str(w, "grantGeneration").unwrap_or("")
      if chat is Some(_) ||
        oauth is Some(_) ||
        !str_ends_with(connection_id, ":wecom") ||
        !is_valid_wecom_app_identity(app_id) ||
        !is_hex_lower_n(digest, 64) ||
        !is_uuid_lower_36(grant_gen) {
        return fail("Invalid WeCom company route grant")
      }
    }
    None => ()
  }
  let mut oauth_bounded = false
  match oauth {
    Some(b) => {
      let pid = json_get_str(b, "providerId").unwrap_or("")
      let grant_gen = json_get_str(b, "grantGeneration").unwrap_or("")
      let cred_ver = json_get_num(b, "credentialVersion")
      let cred_ver_ok = match cred_ver {
        Some(v) => is_safe_int(v) && v >= 1.0
        None => false
      }
      if pid == "stripe" {
        oauth_bounded = true
        if !is_uuid_lower_36(grant_gen) {
          return fail("Stripe route requires its grant generation")
        }
      } else if pid == "vercel" {
        if !cred_ver_ok {
          return fail("Vercel route requires its credential version")
        }
      } else if pid == "sentry" {
        oauth_bounded = true
        if !cred_ver_ok || !is_uuid_lower_36(grant_gen) {
          return fail(
            "Sentry route requires its current grant generation and version",
          )
        }
      }
    }
    None => ()
  }
  let bounded = oauth_bounded || chat is Some(_) || wecom is Some(_)
  {
    ok: true,
    code: "",
    status: 200,
    message: "",
    room_provider,
    bounded,
    has_chat: chat is Some(_),
  }
}

///|
pub(all) struct SpaceFeedRefsPlan {
  refs : FixedArray[String]
  limit : Int32
}

///|
#export_name("normalizeAppSpaceFeedRefs")
pub fn normalize_app_space_feed_refs(
  refs : FixedArray[String],
  limit : Double,
) -> SpaceFeedRefsPlan {
  let out : Array[String] = []
  for r in refs {
    let t = ascii_to_lower(trim_js(r))
    if t.length() > 0 {
      out.push(t)
    }
  }
  let deduped = dedupe_preserve_order(out)
  let raw_limit = if limit == limit && limit != 0.0 {
    limit.trunc().to_int()
  } else {
    50
  }
  let clamped = if raw_limit < 1 {
    1
  } else if raw_limit > 200 {
    200
  } else {
    raw_limit
  }
  { refs: FixedArray::from_array(deduped), limit: clamped }
}

///|
#export_name("planAppUpsertJson")
pub fn plan_app_upsert_json(
  provider_json : String,
  body_json : String,
  current_json : String,
  has_current : Bool,
) -> JsonGateResult {
  let provider = match parse_json_obj(provider_json) {
    Some(m) => m
    None => return jgate_err("invalid_app_request", 400, "provider is invalid")
  }
  let body = match parse_json_obj(body_json) {
    Some(m) => m
    None => return jgate_err("invalid_app_request", 400, "body is invalid")
  }
  let current = if has_current {
    parse_json_obj(current_json)
  } else {
    None
  }
  match body.get("initializeOnly") {
    None => ()
    Some(True) =>
      if current is Some(_) {
        let out : Map[String, Json] = Map([])
        out["returnCurrent"] = jbool(true)
        return jgate_ok(jobj(out).stringify())
      }
    Some(False) => ()
    Some(_) =>
      return jgate_err("invalid_app_request", 400, "initializeOnly is invalid")
  }
  let current_status = match current {
    Some(c) => json_as_str(c.get("status"))
    None => "configured"
  }
  let status = match body.get("status") {
    None => if current_status.length() > 0 { current_status } else { "configured" }
    Some(String(s)) => s
    Some(_) => return jgate_err("invalid_app_request", 400, "status is invalid")
  }
  if status != "configured" && status != "disconnected" && status != "error" {
    return jgate_err("invalid_app_request", 400, "status is invalid")
  }
  let provider_auth_mode = json_get_str(provider, "authMode").unwrap_or("")
  let current_auth_mode = match current {
    Some(c) => {
      let s = json_as_str(c.get("auth_mode"))
      if s.length() > 0 { s } else { provider_auth_mode }
    }
    None => provider_auth_mode
  }
  let auth_mode = match body.get("authMode") {
    None => current_auth_mode
    Some(String(s)) => s
    Some(_) =>
      return jgate_err(
        "invalid_app_request",
        400,
        "authMode must be " + provider_auth_mode,
      )
  }
  if auth_mode != provider_auth_mode {
    return jgate_err(
      "invalid_app_request",
      400,
      "authMode must be " + provider_auth_mode,
    )
  }
  let current_scopes_json = match current {
    Some(c) =>
      match c.get("scopes_json") {
        Some(Array(a)) => jarr(a).stringify()
        _ => "[]"
      }
    None => "[]"
  }
  let scopes_res = match body.get("scopes") {
    None => normalize_app_string_array_json("", false, "scopes", current_scopes_json)
    Some(v) => normalize_app_string_array_json(v.stringify(), true, "scopes", current_scopes_json)
  }
  if !scopes_res.ok {
    return scopes_res
  }
  let scopes = parse_json_arr(scopes_res.json).unwrap_or([])
  let allowed_scopes : Map[String, Bool] = Map([])
  for item in json_get_arr(provider, "scopes").unwrap_or([]) {
    match item {
      String(s) => allowed_scopes[s] = true
      _ => ()
    }
  }
  let scope_set : Map[String, Bool] = Map([])
  for item in scopes {
    let s = json_as_str(Some(item))
    if !allowed_scopes.contains(s) {
      return jgate_err("invalid_app_request", 400, "Unsupported connector scope")
    }
    scope_set[s] = true
  }
  let current_secrets_json = match current {
    Some(c) =>
      match c.get("secret_refs_json") {
        Some(Array(a)) => jarr(a).stringify()
        _ => "[]"
      }
    None => "[]"
  }
  let secrets_res = match body.get("secretRefs") {
    None => normalize_app_string_array_json("", false, "secretRefs", current_secrets_json)
    Some(v) => normalize_app_string_array_json(v.stringify(), true, "secretRefs", current_secrets_json)
  }
  if !secrets_res.ok {
    return secrets_res
  }
  let secret_refs = parse_json_arr(secrets_res.json).unwrap_or([])
  let allowed_secrets : Map[String, Bool] = Map([])
  for item in json_get_arr(provider, "secretRefs").unwrap_or([]) {
    match item {
      String(s) => allowed_secrets[s] = true
      _ => ()
    }
  }
  for item in secret_refs {
    if !allowed_secrets.contains(json_as_str(Some(item))) {
      return jgate_err(
        "invalid_app_request",
        400,
        "Unsupported connector secret ref",
      )
    }
  }
  let allowed_caps : Map[String, Bool] = Map([])
  let derived_caps : Array[Json] = []
  for cap_val in json_get_arr(provider, "capabilities").unwrap_or([]) {
    match cap_val {
      Object(cap) => {
        let cap_id = json_get_str(cap, "id").unwrap_or("")
        allowed_caps[cap_id] = true
        let mut all_present = true
        for req_scope in json_get_arr(cap, "scopes").unwrap_or([]) {
          if !scope_set.contains(json_as_str(Some(req_scope))) {
            all_present = false
            break
          }
        }
        if all_present {
          derived_caps.push(jstr(cap_id))
        }
      }
      _ => ()
    }
  }
  let current_caps_json = match current {
    Some(c) =>
      match c.get("capabilities_json") {
        Some(Array(a)) => jarr(a).stringify()
        _ => jarr(derived_caps).stringify()
      }
    None => jarr(derived_caps).stringify()
  }
  let caps_res = match body.get("capabilities") {
    None => normalize_app_string_array_json("", false, "capabilities", current_caps_json)
    Some(v) => normalize_app_string_array_json(v.stringify(), true, "capabilities", current_caps_json)
  }
  if !caps_res.ok {
    return caps_res
  }
  let capabilities = parse_json_arr(caps_res.json).unwrap_or([])
  for item in capabilities {
    if !allowed_caps.contains(json_as_str(Some(item))) {
      return jgate_err(
        "invalid_app_request",
        400,
        "Unsupported connector capability",
      )
    }
  }
  let stored_meta : Map[String, Json] = match current {
    Some(c) => json_get_obj(c, "metadata_json").unwrap_or(Map([]))
    None => Map([])
  }
  let sent_meta : Map[String, Json] = match body.get("metadata") {
    None => stored_meta
    Some(Object(m)) => m
    Some(_) =>
      return jgate_err("invalid_app_request", 400, "metadata is invalid")
  }
  let base_meta : Map[String, Json] = Map([])
  for k, v in sent_meta {
    if k != "connectedAccount" {
      base_meta[k] = v
    }
  }
  match stored_meta.get("connectedAccount") {
    Some(String(acc)) => base_meta["connectedAccount"] = jstr(acc)
    _ => ()
  }
  let merged_meta_res = match body.get("metadataAppend") {
    None => jgate_ok(jobj(base_meta).stringify())
    Some(v) =>
      append_app_metadata_lists_json(jobj(base_meta).stringify(), v.stringify(), true)
  }
  if !merged_meta_res.ok {
    return merged_meta_res
  }
  let merged_meta = parse_json_obj(merged_meta_res.json).unwrap_or(Map([]))
  let allowed_meta : Map[String, Bool] = Map([])
  for item in json_get_arr(provider, "metadataFields").unwrap_or([]) {
    match item {
      String(s) => allowed_meta[s] = true
      _ => ()
    }
  }
  for k, _ in merged_meta {
    if k != "connectedAccount" && !allowed_meta.contains(k) {
      return jgate_err(
        "invalid_app_request",
        400,
        "Connector metadata contains an unsupported field",
      )
    }
  }
  match body.get("agentId") {
    None | Some(Null) => ()
    Some(_) =>
      return jgate_err(
        "invalid_app_request",
        400,
        "Connector connections are not bound to an Agent",
      )
  }
  let cur_ver = match current {
    Some(c) => json_as_num(c.get("version")).unwrap_or(0.0)
    None => 0.0
  }
  let err_val : Json = if status == "error" {
    match body.get("error") {
      Some(String(s)) => jstr(slice_str(s, 0, 240))
      _ => jnull()
    }
  } else {
    jnull()
  }
  let out : Map[String, Json] = Map([])
  out["returnCurrent"] = jbool(false)
  out["status"] = jstr(status)
  out["authMode"] = jstr(auth_mode)
  out["scopes"] = jarr(scopes)
  out["secretRefs"] = jarr(secret_refs)
  out["capabilities"] = jarr(capabilities)
  out["metadata"] = jobj(merged_meta)
  out["version"] = jnum(cur_ver + 1.0)
  out["error"] = err_val
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("planAppPutRelationJson")
pub fn plan_app_put_relation_json(
  connection_id : String,
  channel_id : String,
  source_kind : String,
  source_ref : String,
  features_json : String,
  has_features : Bool,
  existing_relation_id : String?,
  existing_features_json : String,
  existing_version : Double,
) -> JsonGateResult {
  if source_kind != "repository" &&
    source_kind != "issue" &&
    source_kind != "workflow_run" {
    return jgate_err("invalid_app_request", 400, "sourceKind is invalid")
  }
  let feat_res = normalize_app_string_array_json(
    features_json,
    has_features,
    "features",
    "[]",
  )
  if !feat_res.ok {
    return feat_res
  }
  let relation_id = match existing_relation_id {
    Some(id) => id
    None => connection_id + ":" + channel_id + ":" + source_kind + ":" + source_ref
  }
  if relation_id.length() > 300 {
    return jgate_err(
      "invalid_app_request",
      400,
      "relation identity is too large",
    )
  }
  let features : Array[String] = []
  for item in parse_json_arr(feat_res.json).unwrap_or([]) {
    features.push(json_as_str(Some(item)))
  }
  if source_kind == "issue" || source_kind == "workflow_run" {
    let preserved : Array[String] = []
    match parse_json_arr(existing_features_json) {
      Some(arr) =>
        for item in arr {
          match item {
            String(s) =>
              if str_starts_with(s, "subscriber:") {
                preserved.push(s)
              }
            _ => ()
          }
        }
      None => ()
    }
    if preserved.length() > 0 {
      for p in preserved {
        features.push(p)
      }
      let merged = dedupe_sorted_strings(features)
      let capped : Array[Json] = []
      let cap = if merged.length() > 200 { 200 } else { merged.length() }
      for i = 0; i < cap; i = i + 1 {
        capped.push(jstr(merged[i]))
      }
      let out : Map[String, Json] = Map([])
      out["relationId"] = jstr(relation_id)
      out["features"] = jarr(capped)
      out["version"] = jnum(existing_version + 1.0)
      return jgate_ok(jobj(out).stringify())
    }
  }
  let out : Map[String, Json] = Map([])
  out["relationId"] = jstr(relation_id)
  out["features"] = jarr(features.map(jstr))
  out["version"] = jnum(existing_version + 1.0)
  jgate_ok(jobj(out).stringify())
}

///|
#export_name("validateAppFinalizeExecution")
pub fn validate_app_finalize_execution(
  expected_version : Double,
  current_version : Double,
  dispatch_state : String,
  status : String,
  remedy : String?,
) -> GateError {
  if !is_safe_int(expected_version) ||
    current_version != expected_version ||
    dispatch_state != "pending" {
    return gate_err(
      "version_conflict",
      409,
      "App execution changed during provider I/O",
      retryable=true,
    )
  }
  if status != "completed" &&
    status != "failed" &&
    status != "blocked" &&
    status != "planned" {
    return gate_err(
      "invalid_app_request",
      400,
      "terminal execution status is invalid",
    )
  }
  match remedy {
    Some(r) =>
      if !is_valid_app_remedy(r) {
        return gate_err(
          "invalid_app_request",
          400,
          "execution remedy is invalid",
        )
      }
    None => ()
  }
  gate_ok()
}

///|
#export_name("validateAppExecutionVisibility")
pub fn validate_app_execution_visibility(value : String?) -> GateError {
  match value {
    Some("public") | Some("private") => gate_ok()
    _ =>
      gate_err(
        "invalid_app_request",
        400,
        "execution result visibility is invalid",
      )
  }
}

///|
#export_name("projectAppExecutionViewJson")
pub fn project_app_execution_view_json(
  row_json : String,
  id : String,
  created_at : String,
  updated_at : String,
) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["id"] = jstr(id)
  out["spaceId"] = jstr(json_as_str(row.get("space_id")))
  out["channelId"] = jstr(json_as_str(row.get("channel_id")))
  out["messageId"] = jstr(json_as_str(row.get("message_id")))
  out["providerId"] = jstr(json_as_str(row.get("provider_id")))
  out["providerName"] = jstr(json_as_str(row.get("provider_name")))
  match json_is_truthy_str(row.get("action_id")) {
    Some(v) => out["actionId"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("action_label")) {
    Some(v) => out["actionLabel"] = jstr(v)
    None => ()
  }
  out["status"] = jstr(json_as_str(row.get("status")))
  match json_is_truthy_str(row.get("reason")) {
    Some(v) => out["reason"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("connection_id")) {
    Some(v) => out["connectionId"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("result_channel_id")) {
    Some(v) => out["resultChannelId"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("result_summary")) {
    Some(v) => out["resultSummary"] = jstr(v)
    None => ()
  }
  out["requestedBy"] = jstr(json_as_str(row.get("requested_by")))
  match json_is_truthy_str(row.get("requested_by_label")) {
    Some(v) => out["requestedByLabel"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("requested_by_agent")) {
    Some(v) => out["requestedByAgent"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("requested_by_harness")) {
    Some(v) => out["requestedByAgentHarness"] = jstr(v)
    None => ()
  }
  match json_is_truthy_str(row.get("remedy")) {
    Some(code) => {
      let rem : Map[String, Json] = Map([])
      if code == "reconnect" {
        rem["kind"] = jstr("reconnect")
      } else {
        rem["kind"] = jstr("credential")
        rem["field"] = jstr(slice_str(code, 11, code.length()))
      }
      out["remedy"] = jobj(rem)
    }
    None => ()
  }
  match json_is_truthy_str(row.get("retry_command")) {
    Some(_) => out["retryable"] = jbool(true)
    None => ()
  }
  match json_is_truthy_str(row.get("result_visibility")) {
    Some(v) => out["resultVisibility"] = jstr(v)
    None => ()
  }
  out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  out["createdAt"] = jstr(created_at)
  out["updatedAt"] = jstr(updated_at)
  jobj(out).stringify()
}

///|
#export_name("projectAppConnectionViewsJson")
pub fn project_app_connection_views_json(input_json : String) -> String {
  let root = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let rows = json_get_arr(root, "rows").unwrap_or([])
  let subs_map = json_get_obj(root, "subscriptions").unwrap_or(Map([]))
  let cred_meta_map = json_get_obj(root, "credentialMeta").unwrap_or(Map([]))
  let native_stripe_ids : Map[String, Bool] = Map([])
  for item in json_get_arr(root, "nativeStripeIds").unwrap_or([]) {
    native_stripe_ids[json_as_str(Some(item))] = true
  }
  let gh_links_map = json_get_obj(root, "githubLinks").unwrap_or(Map([]))
  let channel_id = json_get_str(root, "channelId")
  let out : Array[Json] = []
  for row_val in rows {
    let row = match row_val {
      Object(m) => m
      _ => continue
    }
    let id = json_as_str(row.get("connection_id"))
    let provider_id = json_as_str(row.get("provider_id"))
    let item : Map[String, Json] = Map([])
    item["id"] = jstr(id)
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["providerId"] = jstr(provider_id)
    item["providerName"] = jstr(json_as_str(row.get("provider_name")))
    item["status"] = jstr(json_as_str(row.get("status")))
    item["authMode"] = jstr(json_as_str(row.get("auth_mode")))
    item["scopes"] = row.get("scopes_json").unwrap_or(jnull())
    item["secretRefs"] = row.get("secret_refs_json").unwrap_or(jnull())
    item["capabilities"] = row.get("capabilities_json").unwrap_or(jnull())
    item["channelIds"] = jarr([])
    let cred_meta = json_get_obj(cred_meta_map, id)
    if native_stripe_ids.contains(id) {
      item["credentialFields"] = jarr([jstr("stripeAccounts")])
    } else {
      match cred_meta {
        Some(cm) =>
          item["credentialFields"] = cm.get("fields").unwrap_or(jarr([]))
        None => item["credentialFields"] = jarr([])
      }
    }
    match cred_meta {
      Some(cm) => {
        match json_is_truthy_str(cm.get("updatedAt")) {
          Some(u) => item["credentialUpdatedAt"] = jstr(u)
          None => ()
        }
        match json_get_num(cm, "version") {
          Some(v) => item["credentialVersion"] = jnum(v)
          None => ()
        }
      }
      None => ()
    }
    item["createdBy"] = jstr(json_as_str(row.get("created_by")))
    item["createdAt"] = jstr(json_as_str(row.get("created_at")))
    item["updatedAt"] = jstr(json_as_str(row.get("updated_at")))
    match json_is_truthy_str(row.get("last_checked_at")) {
      Some(v) => item["lastCheckedAt"] = jstr(v)
      None => ()
    }
    match json_is_truthy_str(row.get("error")) {
      Some(v) => item["error"] = jstr(v)
      None => ()
    }
    match row.get("metadata_json") {
      Some(Null) | None => ()
      Some(m) => item["metadata"] = m
    }
    item["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
    if provider_id == "github" {
      item["githubLinks"] = gh_links_map.get(id).unwrap_or(jarr([]))
    }
    match channel_id {
      Some(cid) => {
        let subscribed = json_get_arr(subs_map, id).unwrap_or([])
        let cs : Map[String, Json] = Map([])
        cs["channelId"] = jstr(cid)
        cs["enabled"] = jbool(true)
        cs["bound"] = jbool(subscribed.length() > 0)
        cs["subscriptions"] = jarr(subscribed)
        item["channelState"] = jobj(cs)
      }
      None => ()
    }
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectAppRelationJson")
pub fn project_app_relation_json(
  row_json : String,
  created_at : String,
  updated_at : String,
) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let out : Map[String, Json] = Map([])
  out["id"] = jstr(json_as_str(row.get("relation_id")))
  out["connectionId"] = jstr(json_as_str(row.get("connection_id")))
  out["spaceId"] = jstr(json_as_str(row.get("space_id")))
  out["channelId"] = jstr(json_as_str(row.get("channel_id")))
  out["kind"] = jstr(json_as_str(row.get("source_kind")))
  out["source"] = jstr(json_as_str(row.get("source_ref")))
  out["features"] = row.get("features_json").unwrap_or(jnull())
  out["version"] = jnum(json_as_num(row.get("version")).unwrap_or(0.0))
  out["createdBy"] = jstr(json_as_str(row.get("created_by")))
  out["createdAt"] = jstr(created_at)
  out["updatedAt"] = jstr(updated_at)
  jobj(out).stringify()
}

///|
#export_name("projectAppGithubSubscriptionRoutesJson")
pub fn project_app_github_subscription_routes_json(
  rows_json : String,
  installation_id : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let feats : Array[Json] = []
    for f in json_get_arr(row, "features_json").unwrap_or([]) {
      feats.push(jstr(json_as_str(Some(f))))
    }
    let item : Map[String, Json] = Map([])
    item["relationId"] = jstr(json_as_str(row.get("relation_id")))
    item["installationId"] = jstr(installation_id)
    item["sourceRef"] = jstr(json_as_str(row.get("source_ref")))
    item["sourceKind"] = jstr(normalize_github_source_kind(json_get_str(row, "source_kind")))
    item["createdAt"] = jstr(json_as_str(row.get("created_at")))
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["connectionId"] = jstr(json_as_str(row.get("connection_id")))
    item["authorityRootUserId"] = jstr(json_as_str(row.get("created_by")))
    item["features"] = jarr(feats)
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectAppOauthEventConnectionsJson")
pub fn project_app_oauth_event_connections_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    if !json_get_bool(row, "owned") || json_get_str(row, "status") != Some("configured") {
      continue
    }
    let item : Map[String, Json] = Map([])
    item["connectionId"] = jstr(json_as_str(row.get("connection_id")))
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["credentialVersion"] = jnum(json_as_num(row.get("credential_version")).unwrap_or(0.0))
    item["grantGeneration"] = match row.get("grant_generation") {
      None | Some(Null) => jnull()
      Some(v) => jstr(json_as_str(Some(v)))
    }
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("projectAppConnectorEventRoutesJson")
pub fn project_app_connector_event_routes_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for val in rows {
    let row = match val {
      Object(o) => o
      _ => continue
    }
    let feats : Array[Json] = []
    for f in json_get_arr(row, "features_json").unwrap_or([]) {
      feats.push(jstr(json_as_str(Some(f))))
    }
    let item : Map[String, Json] = Map([])
    item["spaceId"] = jstr(json_as_str(row.get("space_id")))
    item["channelId"] = jstr(json_as_str(row.get("channel_id")))
    item["authorityRootUserId"] = jstr(json_as_str(row.get("created_by")))
    item["spaceMetadata"] = match row.get("space_metadata_json") {
      Some(Object(m)) => jobj(m)
      _ => jobj(Map([]))
    }
    item["features"] = jarr(feats)
    out.push(jobj(item))
  }
  jarr(out).stringify()
}
