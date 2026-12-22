///| Pure app-shell policies: error noise, onboarding device, channel revisions,
///| public site locales, stale-build reload, and command start predicates.

///|
fn wsm_contains_ci(haystack : String, needle : String) -> Bool {
  pem_contains(pem_lower(haystack), pem_lower(needle))
}

///|
fn wsm_starts_with_at(s : String, at : Int, prefix : String) -> Bool {
  if at < 0 || at + prefix.length() > s.length() {
    return false
  }
  for i = 0; i < prefix.length(); i = i + 1 {
    if s.code_unit_at(at + i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn wsm_loading_chunk_failed(lower : String) -> Bool {
  let n = lower.length()
  let mut from = 0
  while from < n {
    let idx = pem_index_of(lower, "loading ", from)
    if idx < 0 {
      return false
    }
    let mut p = idx + 8
    if wsm_starts_with_at(lower, p, "css ") {
      p += 4
    }
    if wsm_starts_with_at(lower, p, "chunk ") {
      p += 6
      let start = p
      while p < n {
        let cu = lower.code_unit_at(p).to_int()
        let ok = (cu >= 97 && cu <= 122) ||
          (cu >= 48 && cu <= 57) ||
          cu == 95 ||
          cu == 45
        if !ok {
          break
        }
        p += 1
      }
      if p > start && wsm_starts_with_at(lower, p, " failed") {
        return true
      }
    }
    from = idx + 1
  }
  false
}

///|
pub fn is_stale_build(
  errorName : String,
  message : String,
  isTypeError : Bool,
  stack : String,
) -> Bool {
  if errorName == "ChunkLoadError" {
    return true
  }
  let lower = pem_lower(message)
  if wsm_loading_chunk_failed(lower) ||
    pem_contains(lower, "failed to fetch dynamically imported module") ||
    pem_contains(lower, "importing a module script failed") ||
    pem_contains(lower, "error loading dynamically imported module") {
    return true
  }
  isTypeError &&
  pem_contains(message, "reading 'call'") &&
  pem_contains(stack, "/chunks/webpack-")
}

///|
pub fn is_browser_notice_message(message : String) -> Bool {
  pem_starts_with(message, "ResizeObserver loop limit exceeded") ||
  pem_starts_with(
    message,
    "ResizeObserver loop completed with undelivered notifications",
  )
}

///|
pub fn is_signed_in_app_route_path(path : String) -> Bool {
  path == "/app" || pem_starts_with(path, "/app/")
}

///|
fn wsm_strip_origin(location : String) -> String {
  let n = location.length()
  if n == 0 {
    return location
  }
  let first = location.code_unit_at(0).to_int()
  let starts_alpha = (first >= 65 && first <= 90) || (first >= 97 && first <= 122)
  if !starts_alpha {
    return location
  }
  let mut i = 1
  while i < n {
    let cu = location.code_unit_at(i).to_int()
    let is_scheme = (cu >= 65 && cu <= 90) ||
      (cu >= 97 && cu <= 122) ||
      (cu >= 48 && cu <= 57) ||
      cu == 43 ||
      cu == 45 ||
      cu == 46
    if is_scheme {
      i += 1
    } else {
      break
    }
  }
  if i + 2 < n &&
    location.code_unit_at(i).to_int() == 58 &&
    location.code_unit_at(i + 1).to_int() == 47 &&
    location.code_unit_at(i + 2).to_int() == 47 {
    let mut j = i + 3
    while j < n {
      let cu = location.code_unit_at(j).to_int()
      if cu == 47 || cu == 63 || cu == 35 {
        break
      }
      j += 1
    }
    return location.unsafe_substring(start=j, end=n)
  }
  location
}

///|
pub fn is_app_shell_route_location(location : String) -> Bool {
  let path = wsm_strip_origin(location)
  let route = path == "/app" || pem_starts_with(path, "/app/")
  if !route {
    return false
  }
  let lower = pem_lower(path)
  !(pem_ends_with(lower, ".js") || pem_ends_with(lower, ".mjs"))
}

///|
pub fn sanitize_script_filename(
  hasFilename : Bool,
  filename : String,
) -> String? {
  if !hasFilename {
    return None
  }
  let n = filename.length()
  let mut cut = n
  let q = pem_index_of(filename, "?", 0)
  if q >= 0 && q < cut {
    cut = q
  }
  let hash = pem_index_of(filename, "#", 0)
  if hash >= 0 && hash < cut {
    cut = hash
  }
  let limited = if cut > 300 { 300 } else { cut }
  if limited <= 0 {
    None
  } else {
    Some(filename.unsafe_substring(start=0, end=limited))
  }
}

///|
pub fn classify_onboarding_device(
  hasBridge : Bool,
  bridgeClient : String,
  bridgePlatform : String,
  platform : String,
  userAgent : String,
  maxTouchPoints : Int,
  narrowViewport : Bool,
  coarsePointer : Bool,
) -> String {
  if hasBridge {
    let client = pem_lower(bridgeClient)
    let bplatform = pem_lower(bridgePlatform)
    if client == "ios" ||
      client == "android" ||
      bplatform == "ios" ||
      bplatform == "android" {
      return "phone"
    }
    return "desktop_app"
  }
  let ua = userAgent
  if wsm_contains_ci(ua, "iphone") ||
    wsm_contains_ci(ua, "ipad") ||
    wsm_contains_ci(ua, "ipod") ||
    wsm_contains_ci(ua, "android") ||
    (platform == "MacIntel" && maxTouchPoints > 1) {
    return "phone"
  }
  if wsm_contains_ci(ua, "windows") ||
    wsm_contains_ci(ua, "macintosh") ||
    wsm_contains_ci(ua, "mac os x") {
    return "desktop_web"
  }
  if narrowViewport && coarsePointer {
    return "phone"
  }
  "desktop_web"
}

///|
pub(all) struct ChannelRevisionValue {
  value : Double
}

///|
pub fn parse_channel_revision(
  protocolVersionOk : Bool,
  hasRevision : Bool,
  revision : Double,
) -> ChannelRevisionValue? {
  if !protocolVersionOk || !hasRevision || revision != revision {
    return None
  }
  if revision < 0.0 ||
    revision > 9007199254740991.0 ||
    revision.floor() != revision {
    return None
  }
  Some({ value: revision })
}

///|
pub fn choose_incoming_authority(
  priorValid : Bool,
  priorRev : Double,
  incomingValid : Bool,
  incomingRev : Double,
) -> Bool {
  if !priorValid {
    incomingValid
  } else if !incomingValid {
    false
  } else {
    incomingRev >= priorRev
  }
}

///|
pub fn is_peer_channel_snapshot_stale(
  priorValid : Bool,
  priorRev : Double,
  incomingValid : Bool,
  incomingRev : Double,
  priorHead : Double,
  incomingHead : Double,
) -> Bool {
  if priorValid && (!incomingValid || incomingRev < priorRev) {
    return incomingHead <= priorHead
  }
  if priorValid == incomingValid &&
    (!priorValid || incomingRev == priorRev) &&
    incomingHead < priorHead {
    return true
  }
  false
}

///|
pub fn localized_site_path(locale : String, basePath : String) -> String {
  let clean = if pem_starts_with(basePath, "/") {
    basePath
  } else {
    "/" + basePath
  }
  if locale == "en" {
    return clean
  }
  let prefix = if locale == "zh" {
    "/zh"
  } else if locale == "zh-tw" {
    "/zh-tw"
  } else if locale == "ja" {
    "/ja"
  } else if locale == "ko" {
    "/ko"
  } else if locale == "es" {
    "/es"
  } else {
    ""
  }
  if prefix.length() == 0 {
    clean
  } else if clean == "/" {
    prefix
  } else {
    prefix + clean
  }
}

///|
pub fn may_start_command(body : String) -> Bool {
  if body.length() == 0 {
    return false
  }
  let cu = body.code_unit_at(0).to_int()
  if cu == 0x2F || cu == 0x60 || cu <= 0x20 || cu == 0x40 || cu == 0xFF20 {
    return true
  }
  let n = body.length()
  if n >= 8 {
    let prefix = body.unsafe_substring(start=0, end=7)
    if pem_lower(prefix) == "xmatrix" &&
      pem_is_space_cu(body.code_unit_at(7).to_int()) {
      return true
    }
  }
  false
}

///|
pub fn can_auto_reload_stale_build(
  hasPrevious : Bool,
  previousBuildId : String,
  previousAt : Double,
  buildId : String,
  now : Double,
  cooldownMs : Double,
) -> Bool {
  if !hasPrevious {
    return true
  }
  let elapsed = now - previousAt
  !(previousBuildId == buildId && elapsed >= 0.0 && elapsed < cooldownMs)
}
