///|
/// Pure Better Auth error classification, configuration planning, session validation,
/// and login code email rendering (`packages/hub/src/better-auth.ts`).

///|
pub fn better_auth_is_social_callback_path(pathname : String) -> Bool {
  pathname == "/api/auth/callback/google" || pathname == "/api/auth/callback/github"
}

///|
pub fn better_auth_classify_error_json(
  kind : String,
  status : Int,
  message : String,
  code : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if kind == "email_config" {
    out["status"] = j_int(503)
    out["message"] = j_str(message)
    if code.length() > 0 { out["code"] = j_str(code) }
    return to_json_str(j_obj(out))
  }
  if kind == "api_error" {
    out["status"] = j_int(status)
    out["message"] = j_str(if message.length() > 0 { message } else { "Better Auth request failed" })
    if code.length() > 0 { out["code"] = j_str(code) }
    return to_json_str(j_obj(out))
  }
  out["status"] = j_int(503)
  out["message"] = j_str("Authentication service is temporarily unavailable.")
  to_json_str(j_obj(out))
}

///|
pub fn better_auth_normalize_http_error_json(status : Int, payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let code = json_str_opt(payload, "code").unwrap_or("")
  let message = if status >= 500 {
    "Authentication service is temporarily unavailable."
  } else {
    let m = json_str_opt(payload, "message").unwrap_or("")
    if m.length() > 0 {
      m
    } else {
      let e = json_str_opt(payload, "error").unwrap_or("")
      if e.length() > 0 { e } else { "Better Auth request failed" }
    }
  }
  let out : Map[String, Json] = Map([])
  out["status"] = j_int(status)
  out["message"] = j_str(message)
  if code.length() > 0 { out["code"] = j_str(code) }
  to_json_str(j_obj(out))
}

///|
pub fn better_auth_apple_hook_decision_json(
  path : String,
  provider : String,
  has_id_token : Bool,
  param_id : String,
  app_origin : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if (path == "/sign-in/social" || path == "/link-social") && provider == "apple" && !has_id_token {
    out["action"] = j_str("reject_bad_request")
    out["code"] = j_str("APPLE_REDIRECT_NOT_SUPPORTED")
    out["message"] = j_str("Sign in with Apple requires an identity token from the iOS app.")
    return to_json_str(j_obj(out))
  }
  if path == "/callback/:id" && param_id == "apple" {
    out["action"] = j_str("redirect")
    out["url"] = j_str(app_origin + "/login?error=oauth_provider_not_found")
    return to_json_str(j_obj(out))
  }
  out["action"] = j_str("allow")
  to_json_str(j_obj(out))
}

///|
pub fn better_auth_dedup_origins_json(
  app_origins_json : String,
  browser_auth_base : String,
  hub_auth_origins_json : String,
) -> String {
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  let add = fn(s : String) {
    if !seen.contains(s) {
      seen[s] = true
      out.push(j_str(s))
    }
  }
  for item in parse_json_arr(app_origins_json).unwrap_or([]) {
    match item { Json::String(s) => add(s); _ => () }
  }
  add(browser_auth_base)
  for item in parse_json_arr(hub_auth_origins_json).unwrap_or([]) {
    match item { Json::String(s) => add(s); _ => () }
  }
  to_json_str(j_arr(out))
}

///|
fn better_auth_user_obj(user : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  out["id"] = j_str(json_str_opt(user, "id").unwrap_or(""))
  out["email"] = j_str(json_str_opt(user, "email").unwrap_or(""))
  match json_str_opt(user, "name") {
    Some(n) if n.length() > 0 => out["name"] = j_str(n)
    _ => ()
  }
  match json_str_opt(user, "image") {
    Some(img) if img.length() > 0 => out["avatarUrl"] = j_str(img)
    _ => ()
  }
  out
}

///|
pub fn better_auth_validate_otp_response_json(payload_json : String, two_factor_code : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  if json_bool_or(payload, "twoFactorRedirect", false) {
    let out : Map[String, Json] = Map([])
    out["ok"] = j_bool(false)
    out["status"] = j_int(403)
    out["code"] = j_str(two_factor_code)
    out["error"] = j_str("Two-step verification is on for this account. Sign in in your browser.")
    return to_json_str(j_obj(out))
  }
  let token = json_str_opt(payload, "token").unwrap_or("")
  let user = json_obj_or_empty(payload.get("user"))
  let uid = json_str_opt(user, "id").unwrap_or("")
  let email = json_str_opt(user, "email").unwrap_or("")
  if token.length() == 0 || uid.length() == 0 || email.length() == 0 {
    return err_status_json(503, "Authentication service returned an incomplete session.")
  }
  let out : Map[String, Json] = Map([])
  out["token"] = j_str(token)
  out["user"] = j_obj(better_auth_user_obj(user))
  ok_json(out)
}

///|
pub fn better_auth_validate_refresh_response_json(payload_json : String, fallback_token : String) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => return err_status_json(401, "Invalid or expired auth token")
  }
  let user = json_obj_or_empty(payload.get("user"))
  let uid = json_str_opt(user, "id").unwrap_or("")
  let email = json_str_opt(user, "email").unwrap_or("")
  if uid.length() == 0 || email.length() == 0 {
    return err_status_json(401, "Invalid or expired auth token")
  }
  let sess_token = json_str_opt(json_obj_or_empty(payload.get("session")), "token").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["sessionToken"] = j_str(if sess_token.length() > 0 { sess_token } else { fallback_token })
  out["user"] = j_obj(better_auth_user_obj(user))
  ok_json(out)
}

///|
pub fn better_auth_validate_cookie_session_json(payload_json : String) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => return err_json("empty")
  }
  let user = json_obj_or_empty(payload.get("user"))
  let uid = json_str_opt(user, "id").unwrap_or("")
  let email = json_str_opt(user, "email").unwrap_or("")
  if uid.length() == 0 || email.length() == 0 {
    return err_json("empty")
  }
  let out : Map[String, Json] = Map([])
  out["user"] = j_obj(better_auth_user_obj(user))
  match json_str_opt(user, "createdAt") {
    Some(ts) if ts.length() > 0 => out["createdAtRaw"] = j_str(ts)
    _ => ()
  }
  ok_json(out)
}

///|
pub fn better_auth_resolve_exchanged_user_json(
  user_json : String,
  has_existing : Bool,
  existing_json : String,
) -> String {
  let user = parse_json_obj(user_json).unwrap_or(Map([]))
  let expected_id = json_str_opt(user, "id").unwrap_or("")
  let session_user = if has_existing {
    better_auth_user_obj(parse_json_obj(existing_json).unwrap_or(Map([])))
  } else {
    user
  }
  let resolved_id = json_str_opt(session_user, "id").unwrap_or("")
  if resolved_id != expected_id {
    return err_json("mismatch")
  }
  let out : Map[String, Json] = Map([])
  out["user"] = j_obj(session_user)
  ok_json(out)
}

///|
pub fn better_auth_build_login_code_email_json(
  email : String,
  code : String,
  login_url : String,
) -> String {
  let safe_email = escape_html(email)
  let safe_code = escape_html(code)
  let safe_url = escape_html(login_url)
  let text = join_strings([
    "Use this code to sign in to xMatrix:",
    "",
    code,
    "",
    "Return to sign in: " + login_url,
    "",
    "This code works for 5 minutes. If you did not request it, you can ignore this email. Need help? Contact support@xmatrix.page.",
  ], "\n")
  let html = "<!doctype html>\n<html>\n  <body style=\"margin:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#172033;\">\n" +
    "    <div style=\"display:none;max-height:0;overflow:hidden;\">Your xMatrix sign-in code is " + safe_code + ".</div>\n" +
    "    <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f6f7f9;padding:32px 16px;\">\n" +
    "      <tr>\n        <td align=\"center\">\n" +
    "          <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:520px;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden;\">\n" +
    "            <tr>\n              <td style=\"padding:28px 32px 18px;border-bottom:1px solid #eef0f3;\">\n" +
    "                <div style=\"font-size:15px;font-weight:700;color:#111827;\">xMatrix</div>\n" +
    "              </td>\n            </tr>\n            <tr>\n              <td style=\"padding:32px;\">\n" +
    "                <h1 style=\"margin:0 0 14px;font-size:24px;line-height:1.25;color:#111827;\">Sign in to xMatrix</h1>\n" +
    "                <p style=\"margin:0 0 20px;font-size:15px;line-height:1.6;color:#344054;\">Use this code for " + safe_email + ":</p>\n" +
    "                <div style=\"display:inline-block;letter-spacing:6px;font-size:30px;line-height:1;font-weight:700;color:#111827;background:#f2f4f7;border:1px solid #e4e7ec;border-radius:10px;padding:16px 18px;\">" + safe_code + "</div>\n" +
    "                <p style=\"margin:20px 0 0;font-size:14px;line-height:1.6;color:#344054;\"><a href=\"" + safe_url + "\" style=\"color:#111827;text-decoration:underline;\">Return to xMatrix sign in</a></p>\n" +
    "                <p style=\"margin:18px 0 0;font-size:13px;line-height:1.6;color:#667085;\">This code works for 5 minutes. If you did not request it, you can ignore this email. Need help? Contact <a href=\"mailto:support@xmatrix.page\" style=\"color:#667085;\">support@xmatrix.page</a>.</p>\n" +
    "              </td>\n            </tr>\n          </table>\n        </td>\n      </tr>\n    </table>\n  </body>\n</html>"
  let out : Map[String, Json] = Map([])
  out["subject"] = j_str("Your xMatrix sign-in code")
  out["text"] = j_str(text)
  out["html"] = j_str(html)
  to_json_str(j_obj(out))
}

///|
pub fn better_auth_build_social_providers_json(
  google_id : String,
  google_secret : String,
  github_id : String,
  github_secret : String,
  apple_bundle_id : String,
) -> String {
  let out : Map[String, Json] = Map([])
  if google_id.length() > 0 && google_secret.length() > 0 {
    let g : Map[String, Json] = Map([])
    g["clientId"] = j_str(google_id)
    g["clientSecret"] = j_str(google_secret)
    g["prompt"] = j_str("select_account")
    out["google"] = j_obj(g)
  }
  if github_id.length() > 0 && github_secret.length() > 0 {
    let gh : Map[String, Json] = Map([])
    gh["clientId"] = j_str(github_id)
    gh["clientSecret"] = j_str(github_secret)
    gh["prompt"] = j_str("select_account")
    out["github"] = j_obj(gh)
  }
  let a : Map[String, Json] = Map([])
  a["clientId"] = j_str(apple_bundle_id)
  a["clientSecret"] = j_str("")
  a["appBundleIdentifier"] = j_str(apple_bundle_id)
  out["apple"] = j_obj(a)
  to_json_str(j_obj(out))
}

///|
pub fn better_auth_validate_redirect_url(payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  json_str_opt(payload, "url").unwrap_or("")
}

///|
pub fn better_auth_validate_jwt_token(payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  json_str_opt(payload, "token").unwrap_or("")
}

///|
pub fn better_auth_session_exchange_meta_json(
  now_ms : Double,
  user_name : String,
  user_email : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out["expiresAtMs"] = j_num(now_ms + 30.0 * 24.0 * 60.0 * 60.0 * 1000.0)
  out["name"] = j_str(if user_name.length() > 0 { user_name } else { user_email })
  to_json_str(j_obj(out))
}
