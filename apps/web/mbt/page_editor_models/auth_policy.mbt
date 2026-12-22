///| Pure unverified JWT claims and auth session policy helpers.

///|
pub(all) struct JwtClaims {
  hasExp : Bool
  exp : Double
  hasSub : Bool
  sub : String
}

///|
fn pem_is_finite(x : Double) -> Bool {
  x == x && x <= 1.7976931348623157e308 && x >= -1.7976931348623157e308
}

///|
pub fn decode_unverified_jwt_claims(token : String) -> JwtClaims? {
  let trimmed = pem_trim(token)
  let first_dot = pem_index_of(trimmed, ".", 0)
  if first_dot < 0 {
    return None
  }
  let payload_start = first_dot + 1
  let second_dot = pem_index_of(trimmed, ".", payload_start)
  let payload_end = if second_dot < 0 { trimmed.length() } else { second_dot }
  if payload_end <= payload_start {
    return None
  }
  let segment = trimmed.unsafe_substring(start=payload_start, end=payload_end)
  let bytes = @base64.decode(segment, url_safe=true) catch { _ => return None }
  let json_text = @utf8.decode(bytes) catch { _ => return None }
  let parsed : Json = @json.parse(json_text) catch { _ => return None }
  match parsed {
    Object(map) => {
      let has_exp = match map.get("exp") {
        Some(Number(n, ..)) if pem_is_finite(n) => true
        _ => false
      }
      let exp = match map.get("exp") {
        Some(Number(n, ..)) if pem_is_finite(n) => n
        _ => 0.0
      }
      let has_sub = match map.get("sub") {
        Some(String(_)) => true
        _ => false
      }
      let sub = match map.get("sub") {
        Some(String(s)) => s
        _ => ""
      }
      Some({ hasExp: has_exp, exp, hasSub: has_sub, sub })
    }
    _ => None
  }
}

///|
pub(all) struct JwtSubjectExp {
  sub : String
  exp : Double
}

///|
pub fn jwt_subject_and_exp(token : String) -> JwtSubjectExp? {
  let trimmed = pem_trim(token)
  if trimmed.length() == 0 {
    return None
  }
  let claims = match decode_unverified_jwt_claims(trimmed) {
    Some(c) => c
    None => return None
  }
  if !claims.hasExp || !pem_is_finite(claims.exp) {
    return None
  }
  let sub = if claims.hasSub { pem_trim(claims.sub) } else { "" }
  if sub.length() == 0 {
    return None
  }
  Some({ sub, exp: claims.exp })
}

///|
pub fn same_subject_replacement_jwt(
  callerToken : String,
  candidateToken : String?,
  hasNow : Bool,
  nowSeconds : Double,
  requireStrictlyLaterExp : Bool,
) -> String? {
  let candidate = match candidateToken {
    Some(v) => pem_trim(v)
    None => ""
  }
  if candidate.length() == 0 || candidate == pem_trim(callerToken) {
    return None
  }
  let callerClaims = match jwt_subject_and_exp(callerToken) {
    Some(c) => c
    None => return None
  }
  let candidateClaims = match jwt_subject_and_exp(candidate) {
    Some(c) => c
    None => return None
  }
  if callerClaims.sub != candidateClaims.sub {
    return None
  }
  let now = if hasNow { nowSeconds } else { 0.0 }
  if candidateClaims.exp - now < 1.0 {
    return None
  }
  if requireStrictlyLaterExp {
    if candidateClaims.exp <= callerClaims.exp {
      return None
    }
  } else if candidateClaims.exp < callerClaims.exp {
    return None
  }
  Some(candidate)
}

///|
pub fn is_transient_auth_status(status : Int?) -> Bool {
  match status {
    Some(408) | Some(429) => true
    Some(v) => v >= 500
    None => false
  }
}

///|
pub(all) struct JwtExpiresAt {
  value : Double
}

///|
pub fn jwt_expires_at_seconds_result(token : String) -> JwtExpiresAt? {
  match jwt_expires_at_seconds(token) {
    Some(value) => Some({ value, })
    None => None
  }
}

///|
pub fn jwt_expires_at_seconds(token : String) -> Double? {
  match decode_unverified_jwt_claims(token) {
    Some(claims) if claims.hasExp && pem_is_finite(claims.exp) =>
      Some(claims.exp)
    _ => None
  }
}

///|
pub fn access_token_needs_refresh(
  token : String,
  nowSeconds : Double,
  refreshMarginSeconds : Double,
) -> Bool {
  match jwt_expires_at_seconds(token) {
    Some(expiresAt) => expiresAt - nowSeconds < refreshMarginSeconds
    None => false
  }
}

///|
pub fn should_refresh_auth_session_state(
  loading : Bool,
  hasSession : Bool,
  hasUser : Bool,
  hasAccessToken : Bool,
  hasExpiresAt : Bool,
  expiresAt : Double,
  nowSeconds : Double,
  refreshMarginSeconds : Double,
) -> Bool {
  if loading || !hasSession || !hasUser || !hasAccessToken {
    return true
  }
  if !hasExpiresAt {
    return false
  }
  expiresAt - nowSeconds < refreshMarginSeconds
}

///|
pub fn is_transient_network_session_error(
  name : String?,
  message : String?,
) -> Bool {
  match name {
    Some("AbortError") | Some("TimeoutError") => return true
    _ => ()
  }
  let lowered = pem_lower(message.unwrap_or(""))
  pem_contains(lowered, "failed to fetch") ||
  pem_contains(lowered, "load failed") ||
  pem_contains(lowered, "networkerror") ||
  pem_contains(lowered, "network request failed") ||
  pem_contains(lowered, "temporarily unavailable")
}

///|
pub fn should_apply_session_read(
  currentTruthy : Bool,
  nextTruthy : Bool,
) -> Bool {
  !(currentTruthy && !nextTruthy)
}
