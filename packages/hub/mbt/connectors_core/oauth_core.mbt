///|
/// Pure OAuth grant tables, authorize claims/URL construction, state claim
/// verification, token request planning, token field extraction, and refresh
/// eligibility/error classification for `packages/hub/src/connectors/oauth.ts`.

///|
const OAUTH_STATE_TTL_MS : Double = 600000.0

///|
const OAUTH_REFRESH_MARGIN_MS : Double = 120000.0

///|
const OAUTH_GOOGLE_PLAY_STORAGE_SCOPE : String = "https://www.googleapis.com/auth/devstorage.read_only"

///|
fn oauth_google_grant_pair(provider_id : String) -> (String, String)? {
  match provider_id {
    "google" => Some(("https://www.googleapis.com/auth/drive.file", "per-file"))
    "googlesearchconsole" =>
      Some(("https://www.googleapis.com/auth/webmasters", "Search Console"))
    "googleadsense" =>
      Some(("https://www.googleapis.com/auth/adsense.readonly", "AdSense"))
    "googleadmob" =>
      Some(("https://www.googleapis.com/auth/admob.readonly", "AdMob"))
    "googlecalendar" =>
      Some(
        ("https://www.googleapis.com/auth/calendar.events", "Google Calendar"),
      )
    "googleanalytics" =>
      Some(
        (
          "https://www.googleapis.com/auth/analytics.readonly",
          "Google Analytics",
        ),
      )
    "googleads" => Some(("https://www.googleapis.com/auth/adwords", "Google Ads"))
    "googlebusinessprofile" =>
      Some(
        (
          "https://www.googleapis.com/auth/business.manage",
          "Business Profile",
        ),
      )
    "gcp" =>
      Some(("https://www.googleapis.com/auth/cloud-platform", "Google Cloud"))
    "googleplay" =>
      Some(
        (
          "https://www.googleapis.com/auth/androidpublisher",
          "Google Play Console",
        ),
      )
    _ => None
  }
}

///|
pub fn oauth_google_grant_info(provider_id : String) -> PlanResult {
  match oauth_google_grant_pair(provider_id) {
    Some((scope, name)) =>
      plan_ok_obj(
        Map([("scope", Json::string(scope)), ("name", Json::string(name))]),
      )
    None => plan_err(404, "not a Google OAuth provider")
  }
}

///|
pub fn oauth_shared_client_prefix(provider_id : String) -> String {
  let shared = match provider_id {
    "googlecalendar"
    | "googlesearchconsole"
    | "googleadsense"
    | "googleadmob"
    | "googleanalytics"
    | "googleads"
    | "googlebusinessprofile"
    | "gcp"
    | "googleplay" => "google"
    _ => provider_id
  }
  "CONNECTOR_" + to_ascii_upper(shared)
}

///|
pub fn oauth_additional_scopes(
  provider_id : String,
  storage_scope : Bool,
  cf_zone_scope : Bool,
) -> FixedArray[String] {
  if provider_id == "googleplay" && storage_scope {
    [OAUTH_GOOGLE_PLAY_STORAGE_SCOPE]
  } else if provider_id == "cloudflare" && cf_zone_scope {
    ["zone-settings.read", "zone-settings.write"]
  } else {
    []
  }
}

///|
pub fn oauth_should_forget_on_disconnect(
  provider_id : String,
  flow : String,
) -> Bool {
  match oauth_google_grant_pair(provider_id) {
    Some(_) => true
    None => flow == "composio" || flow == "stripe-app"
  }
}

///|
pub fn oauth_validate_bitbucket_grant(
  payload_json : String,
  initial : Bool,
) -> PlanResult {
  let payload = match parse_json_obj(payload_json) {
    Some(v) => v
    None =>
      return plan_err(
        502,
        "Bitbucket did not confirm an expiring account/pullrequest OAuth grant",
      )
  }
  let seconds = match payload.get("expires_in") {
    Some(Number(n, ..)) => {
      let ni = n.to_int()
      if ni.to_double() == n { ni } else { -1 }
    }
    Some(String(s)) => parse_uint_str(s).unwrap_or(-1)
    _ => -1
  }
  let token_type = to_ascii_lower(j_str(payload, "token_type"))
  let refresh = j_str(payload, "refresh_token")
  let has_scope_field = payload.contains("scope")
  let scope_words = split_ws(j_str(payload, "scope"))
  let mut has_account = false
  let mut has_pr = false
  for w in scope_words {
    if w == "account" {
      has_account = true
    } else if w == "pullrequest" {
      has_pr = true
    }
  }
  if seconds <= 0 ||
    seconds > 86400 ||
    token_type != "bearer" ||
    refresh.length() == 0 ||
    ((initial || has_scope_field) && (!has_account || !has_pr)) {
    return plan_err(
      502,
      "Bitbucket did not confirm an expiring account/pullrequest OAuth grant",
    )
  }
  plan_ok("{}")
}

///|
pub fn oauth_build_authorize_claims(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return "{}"
  }
  let provider_id = j_str(m, "providerId")
  let now = j_num_opt(m, "now").unwrap_or(0.0)
  let pkce = j_bool(m, "pkce")
  let claims : Map[String, Json] = Map([
    ("providerId", Json::string(provider_id)),
    ("spaceId", Json::string(j_str(m, "spaceId"))),
    ("userId", Json::string(j_str(m, "userId"))),
    ("nonce", Json::string(j_str(m, "nonce"))),
    ("expiresAt", Json::number(now + OAUTH_STATE_TTL_MS)),
  ])
  if pkce || provider_id == "discord" || provider_id == "stripe" {
    claims.set("clientId", Json::string(j_str(m, "clientId")))
    claims.set("redirectUri", Json::string(j_str(m, "redirectUri")))
  }
  if provider_id == "discord" || provider_id == "x" || provider_id == "stripe" {
    match m.get("connectionSnapshot") {
      Some(v) => claims.set("connectionSnapshot", v)
      None => ()
    }
  }
  let account_id = j_str(m, "accountId")
  if provider_id == "x" && account_id.length() > 0 {
    claims.set("accountId", Json::string(account_id))
  }
  if j_bool(m, "desktop") {
    claims.set("d", Json::number(1.0))
  }
  if j_bool(m, "beta") {
    claims.set("b", Json::number(1.0))
  }
  if provider_id == "googleplay" && j_bool(m, "storageScope") {
    claims.set("ss", Json::number(1.0))
  }
  if provider_id == "discord" || provider_id == "stripe" {
    claims.set("authorizationStartedAt", Json::number(now))
  }
  Json::object(claims).stringify()
}

///|
fn is_positive_numeric_id(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len < 1 || len > max_len {
    return false
  }
  let first = cu_at(s, 0)
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
pub fn oauth_validate_verified_state_claims(input_json : String) -> PlanResult {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return plan_err(400, "invalid state")
  }
  let provider_id = j_str(m, "providerId")
  let now = j_num_opt(m, "now").unwrap_or(0.0)
  let claims = j_obj(m, "claims")
  if claims.contains("purpose") && claims.get("purpose") != Some(Json::null()) {
    return plan_err(400, "invalid purpose")
  }
  if j_str(claims, "providerId") != provider_id {
    return plan_err(400, "provider mismatch")
  }
  let space_id = match j_str_opt(claims, "spaceId") {
    Some(s) => s
    None => return plan_err(400, "missing spaceId")
  }
  let user_id = match j_str_opt(claims, "userId") {
    Some(s) => s
    None => return plan_err(400, "missing userId")
  }
  let needs_snapshot = provider_id == "discord" ||
    provider_id == "x" ||
    provider_id == "stripe"
  if needs_snapshot {
    let snap = match claims.get("connectionSnapshot") {
      Some(Object(o)) => o
      _ => return plan_err(400, "missing snapshot")
    }
    let conn_ver = match j_int_opt(snap, "connectionVersion") {
      Some(v) if v >= 1 => v
      _ => return plan_err(400, "invalid connectionVersion")
    }
    let cred_ver = match j_int_opt(snap, "credentialVersion") {
      Some(v) if v >= 0 => v
      _ => return plan_err(400, "invalid credentialVersion")
    }
    let gen = j_str(snap, "connectionGeneration")
    if gen.length() == 0 || gen.length() > 1024 || conn_ver < 1 || cred_ver < 0 {
      return plan_err(400, "invalid connectionGeneration")
    }
  }
  if provider_id == "x" {
    match claims.get("accountId") {
      None => ()
      Some(String(s)) if is_positive_numeric_id(s, 20) => ()
      _ => return plan_err(400, "invalid accountId")
    }
  }
  let mut started_at : Double = -1.0
  if provider_id == "stripe" {
    match j_num_opt(claims, "authorizationStartedAt") {
      Some(ts) if ts.floor() == ts &&
        ts <= now &&
        ts >= now - OAUTH_STATE_TTL_MS => started_at = ts
      _ => return plan_err(400, "invalid authorizationStartedAt")
    }
  }
  let out : Map[String, Json] = Map([
    ("spaceId", Json::string(space_id)),
    ("userId", Json::string(user_id)),
    ("desktop", Json::boolean(j_int_opt(claims, "d").unwrap_or(0) == 1)),
    ("beta", Json::boolean(j_int_opt(claims, "b").unwrap_or(0) == 1)),
    (
      "storageScope",
      Json::boolean(
        provider_id == "googleplay" && j_int_opt(claims, "ss").unwrap_or(0) == 1,
      ),
    ),
  ])
  if needs_snapshot {
    out.set("connectionSnapshot", Json::object(j_obj(claims, "connectionSnapshot")))
  }
  if started_at >= 0.0 {
    out.set("authorizationStartedAt", Json::number(started_at))
  }
  plan_ok_obj(out)
}

///|
pub fn oauth_describe_google_token_error(
  provider_id : String,
  payload_json : String,
) -> String {
  let (_, name) = match oauth_google_grant_pair(provider_id) {
    Some(pair) => pair
    None => return ""
  }
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let err = j_str(payload, "error")
  if err == "invalid_grant" {
    if j_str(payload, "error_subtype") == "invalid_rapt" {
      name +
      " session requires reauthentication (invalid_grant, invalid_rapt); reconnect this app"
    } else {
      name +
      " authorization expired or was revoked (invalid_grant); reconnect this app"
    }
  } else if err == "invalid_client" {
    name +
    " OAuth application credentials were rejected; a Space admin must check the company app configuration"
  } else {
    name + " OAuth token request failed"
  }
}

///|
pub fn oauth_build_token_fields(input_json : String) -> PlanResult {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return plan_err(400, "invalid input")
  }
  let provider_id = j_str(m, "providerId")
  let token_field = j_str(m, "tokenField")
  let managed_refresh = j_bool(m, "managedRefresh")
  let managed_expires = j_bool(m, "managedExpires")
  let now = j_num_opt(m, "now").unwrap_or(0.0)
  let payload = j_obj(m, "payload")
  let fields : Map[String, Json] = Map([
    (token_field, Json::string(j_str(payload, "access_token"))),
  ])
  if managed_refresh {
    let rt = j_str(payload, "refresh_token")
    if rt.length() > 0 {
      fields.set("oauthRefreshToken", Json::string(rt))
    } else {
      fields.set("oauthRefreshToken", Json::null())
    }
  }
  if managed_expires {
    let seconds = match payload.get("expires_in") {
      Some(Number(n, ..)) => Some(n)
      Some(String(s)) => parse_double_str(s)
      _ => None
    }
    match seconds {
      Some(s) if s > 0.0 && s - s == 0.0 =>
        fields.set(
          "oauthExpiresAt",
          Json::string((now + s * 1000.0).floor().to_int64().to_string()),
        )
      _ => fields.set("oauthExpiresAt", Json::null())
    }
  }
  if provider_id == "pagerduty" {
    fields.set("oauthScopes", Json::string(j_str(payload, "scope")))
  }
  if (provider_id == "googlesearchconsole" || provider_id == "googleplay") &&
    j_str_opt(payload, "scope") is Some(sc) {
    fields.set("oauthScopes", Json::string(sc))
  }
  plan_ok_obj(fields)
}

///|
pub fn oauth_extract_provider_context(
  provider_id : String,
  response_json : String,
) -> String {
  let m = parse_json_obj(response_json).unwrap_or(Map([]))
  let items = j_arr(m, "items")
  if provider_id == "sentry" {
    if items.length() == 1 {
      match items[0] {
        Object(o) =>
          match j_str_opt(o, "slug") {
            Some(slug) =>
              return Json::object(Map([("organization", Json::string(slug))])).stringify()
            None => ()
          }
        _ => ()
      }
    }
  } else if provider_id == "jira" {
    if items.length() > 0 {
      match items[0] {
        Object(site) =>
          match j_str_opt(site, "id") {
            Some(id) => {
              let out : Map[String, Json] = Map([("cloudId", Json::string(id))])
              match j_str_opt(site, "url") {
                Some(url) => out.set("siteUrl", Json::string(url))
                None => ()
              }
              return Json::object(out).stringify()
            }
            None => ()
          }
        _ => ()
      }
    }
  }
  "{}"
}

///|
fn is_oauth_install_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
pub fn oauth_validate_routed_installation(
  provider_id : String,
  payload_json : String,
) -> PlanResult {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let install_id = if provider_id == "slack" {
    if j_bool(payload, "is_enterprise_install") {
      return plan_err(400, "Connect a Slack workspace")
    }
    j_str(j_obj(payload, "team"), "id")
  } else {
    if j_arr(payload, "errors").length() > 0 {
      return plan_err(400, "Linear did not confirm the OAuth workspace")
    }
    j_str(j_obj(j_obj(payload, "data"), "organization"), "id")
  }
  if !is_oauth_install_id(install_id) {
    return plan_err(400, "Provider did not confirm the OAuth workspace")
  }
  plan_ok(install_id)
}

///|
pub fn oauth_plan_refresh_check(input_json : String) -> PlanResult {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return plan_err(400, "invalid refresh check input")
  }
  let provider_id = j_str(m, "providerId")
  let values = j_obj(m, "values")
  let now = j_num_opt(m, "now").unwrap_or(0.0)
  let unauthorized = j_bool(m, "unauthorized")
  let has_client = j_bool(m, "hasClient")
  let oauth_token = j_str(values, "oauthToken")
  let refresh_token = j_str(values, "oauthRefreshToken")
  let expires_raw = j_str(values, "oauthExpiresAt")
  let expires_num = parse_double_str(expires_raw)
  let expires_is_safe_pos = match expires_num {
    Some(v) => v > 0.0 && v.floor() == v && v <= 9007199254740991.0
    None => false
  }
  let complete_google = provider_id == "gcp" ||
    provider_id == "googleads" ||
    provider_id == "googlecalendar" ||
    provider_id == "googleplay"
  if complete_google &&
    oauth_token.length() > 0 &&
    (refresh_token.length() == 0 || !expires_is_safe_pos) {
    let (_, name) = oauth_google_grant_pair(provider_id).unwrap_or(("", ""))
    return plan_err(
      401,
      name + " OAuth requires a complete expiring grant; reconnect",
      code="remedy_reconnect",
    )
  }
  if provider_id == "bitbucket" &&
    oauth_token.length() > 0 &&
    (refresh_token.length() == 0 || !expires_is_safe_pos) {
    return plan_err(
      401,
      "Bitbucket OAuth requires a complete expiring grant; reconnect",
      code="remedy_reconnect",
    )
  }
  if provider_id == "stripe" &&
    oauth_token.length() > 0 &&
    (refresh_token.length() == 0 ||
    j_str(values, "stripeUserId").length() == 0 ||
    !expires_is_safe_pos) {
    return plan_err(
      401,
      "Stripe OAuth requires a complete expiring grant; reconnect",
      code="remedy_reconnect",
    )
  }
  let after_notion_unauth = provider_id == "notion" && unauthorized
  let needs_refresh = if refresh_token.length() == 0 {
    false
  } else if after_notion_unauth {
    true
  } else {
    match expires_num {
      Some(exp) => exp - now <= OAUTH_REFRESH_MARGIN_MS
      None => false
    }
  }
  if !needs_refresh {
    return plan_ok_obj(Map([("action", Json::string("skip"))]))
  }
  if !has_client {
    if complete_google {
      let (_, name) = oauth_google_grant_pair(provider_id).unwrap_or(("", ""))
      return plan_err(
        503,
        name + " OAuth application is unavailable for refresh; reconnect",
      )
    }
    if provider_id == "bitbucket" {
      return plan_err(503, "Bitbucket OAuth consumer is unavailable for refresh")
    }
    if provider_id == "stripe" {
      return plan_err(
        503,
        "Stripe OAuth application is unavailable for refresh; reconnect",
        code="remedy_reconnect",
      )
    }
    if provider_id == "sentry" {
      return plan_err(503, "Sentry user OAuth is unavailable for refresh; reconnect")
    }
    return plan_ok_obj(Map([("action", Json::string("skip"))]))
  }
  plan_ok_obj(
    Map([
      ("action", Json::string("refresh")),
      ("refreshToken", Json::string(refresh_token)),
    ]),
  )
}

///|
pub fn oauth_build_authorize_params(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let flow = j_str(m, "flow")
  let state = j_str(m, "state")
  let params : Array[Json] = []
  let push_kv = fn(k : String, v : String) {
    params.push(Json::array([Json::string(k), Json::string(v)]))
  }
  if flow == "vercel-integration" {
    push_kv("state", state)
    return Json::array(params).stringify()
  }
  push_kv("client_id", j_str(m, "clientId"))
  push_kv("redirect_uri", j_str(m, "redirectUri"))
  if flow == "stripe-app" {
    push_kv("state", state)
    return Json::array(params).stringify()
  }
  push_kv("response_type", "code")
  push_kv("state", state)
  let scopes = json_to_str_array(j_arr(m, "scopes"))
  if scopes.length() > 0 {
    let sep = j_str(m, "scopeSeparator")
    push_kv("scope", join_strings(scopes, if sep.length() > 0 { sep } else { " " }))
  }
  for k, v in j_obj(m, "extraAuthorizeParams") {
    match v {
      String(s) => push_kv(k, s)
      _ => ()
    }
  }
  let challenge = j_str(m, "codeChallenge")
  if challenge.length() > 0 {
    push_kv("code_challenge", challenge)
    push_kv("code_challenge_method", "S256")
  }
  Json::array(params).stringify()
}

///|
pub fn oauth_check_token_payload(
  provider_id : String,
  provider_name : String,
  payload_json : String,
) -> PlanResult {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let ok_false = j_bool_opt(payload, "ok") == Some(false)
  let token = j_str(payload, "access_token")
  if !ok_false && token.length() > 0 {
    return plan_ok("{}")
  }
  let redacted = provider_id == "pagerduty" ||
    provider_id == "discord" ||
    provider_id == "x"
  let suffix = if redacted {
    ""
  } else {
    let err = match payload.get("error") {
      Some(v) => {
        let s = json_val_to_raw_str(v)
        if s.length() > 0 { s } else { "unknown" }
      }
      None => "unknown"
    }
    ": " + err
  }
  plan_err(400, provider_name + " did not issue a token" + suffix)
}
