///| Channel & Space route key derivation, entity token base-36 encoding,
/// snapshot tagging, internal path parsing, and route resolution for `@xmatrix/web`.

///|
pub(all) struct MbtEffectiveShareState {
  publicId : String?
  publicSlug : String?
  published : Bool
  mode : String
}

///|
pub(all) struct MbtRouteChannelTarget {
  found : Bool
  channelId : String?
  routeToken : String?
}

///|
pub(all) struct MbtInternalPathTarget {
  matched : Bool
  spaceKey : String?
  channelKey : String
}

///|
let base36_chars : String = "0123456789abcdefghijklmnopqrstuvwxyz"

///|
fn hex_val(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else {
    c - 0x41 + 10
  }
}

///|
fn hex_to_base36(hex : String) -> String {
  let digits : Array[Int] = []
  let len = hex.length()
  for i = 0; i < len; i = i + 1 {
    digits.push(hex_val(hex.code_unit_at(i).to_int()))
  }
  let mut start = 0
  while start < digits.length() && digits[start] == 0 {
    start += 1
  }
  if start >= digits.length() {
    return "0"
  }
  let rev : Array[Int] = []
  while start < digits.length() {
    let mut rem = 0
    for i = start; i < digits.length(); i = i + 1 {
      let cur = rem * 16 + digits[i]
      digits[i] = cur / 36
      rem = cur % 36
    }
    rev.push(rem)
    while start < digits.length() && digits[start] == 0 {
      start += 1
    }
  }
  let buf = StringBuilder()
  for i = rev.length() - 1; i >= 0; i = i - 1 {
    let d = rev[i]
    buf.write_string(vw_slice(base36_chars, d, d + 1))
  }
  buf.to_string()
}

///|
#export_name("clShareSnapshotTag")
pub fn cl_share_snapshot_tag(
  version_str : String,
  updated_at : String,
  mode : String,
  published : Bool,
  has_public_slug : Bool,
  public_slug : String,
) -> String {
  let slug = if !has_public_slug { "null" } else { "s:" + public_slug }
  let pub_flag = if published { "1" } else { "0" }
  version_str + "|" + updated_at + "|" + mode + "|" + pub_flag + "|" + slug
}

///|
#export_name("clEffectiveShareState")
pub fn cl_effective_share_state(
  has_overlay : Bool,
  overlay_has_public_id : Bool,
  overlay_public_id : String,
  overlay_has_public_slug : Bool,
  overlay_public_slug_is_null : Bool,
  overlay_public_slug : String,
  overlay_has_published : Bool,
  overlay_published : Bool,
  overlay_has_mode : Bool,
  overlay_mode : String,
  base_has_public_id : Bool,
  base_public_id : String,
  base_has_public_slug : Bool,
  base_public_slug : String,
  base_published : Bool,
  base_mode : String,
) -> MbtEffectiveShareState {
  let public_id : String? = if has_overlay && overlay_has_public_id {
    Some(overlay_public_id)
  } else if base_has_public_id {
    Some(base_public_id)
  } else {
    None
  }
  let public_slug : String? = if has_overlay && overlay_has_public_slug {
    if overlay_public_slug_is_null { None } else { Some(overlay_public_slug) }
  } else if base_has_public_slug {
    Some(base_public_slug)
  } else {
    None
  }
  let mode = if has_overlay && overlay_has_mode { overlay_mode } else { base_mode }
  let raw_pub = if has_overlay && overlay_has_published {
    overlay_published
  } else {
    base_published
  }
  { publicId: public_id, publicSlug: public_slug, published: raw_pub && mode == "open", mode }
}

///|
#export_name("clEntityToken")
pub fn cl_entity_token(id : String, prefix : String) -> String {
  let buf = StringBuilder()
  let mut all_hex = true
  let len = id.length()
  for i = 0; i < len; i = i + 1 {
    let c = id.code_unit_at(i).to_int()
    if vw_is_alnum(c) {
      let lower = if c >= 0x41 && c <= 0x5A { c + 32 } else { c }
      if !vw_is_hex(lower) {
        all_hex = false
      }
      buf.write_char(Int::unsafe_to_char(lower))
    }
  }
  let compact = buf.to_string()
  if compact.length() == 0 {
    return prefix + "unknown"
  }
  if !all_hex {
    return prefix + vw_slice(compact, 0, 10)
  }
  prefix + vw_slice(hex_to_base36(compact), 0, 10)
}

///|
#export_name("clSanitizeRouteSlug")
pub fn cl_sanitize_route_slug(value : String) -> String {
  let lowered = vw_lower_ascii(vw_trim(value))
  let len = lowered.length()
  let mut i = 0
  while i < len && lowered.code_unit_at(i).to_int() == 0x23 {
    i += 1
  }
  let buf = StringBuilder()
  let mut in_dash = false
  while i < len {
    let c = lowered.code_unit_at(i).to_int()
    if vw_is_digit(c) || (c >= 0x61 && c <= 0x7A) {
      buf.write_char(Int::unsafe_to_char(c))
      in_dash = false
    } else if !in_dash {
      buf.write_char('-')
      in_dash = true
    }
    i += 1
  }
  buf.to_string()
}

///|
fn strip_outer_dash_and_default(s : String) -> String {
  let len = s.length()
  let mut a = 0
  while a < len && s.code_unit_at(a).to_int() == 0x2D {
    a += 1
  }
  let mut b = len
  while b > a && s.code_unit_at(b - 1).to_int() == 0x2D {
    b -= 1
  }
  if a >= b { "untitled" } else { vw_slice(s, a, b) }
}

///|
fn internal_slug_for_route(value : String) -> String {
  strip_outer_dash_and_default(cl_sanitize_route_slug(value))
}

///|
#export_name("clChannelTitle")
pub fn cl_channel_title(name : String, id : String) -> String {
  let base = if name.length() > 0 { name } else { vw_slice(id, 0, 10) }
  if base.length() > 0 && base.code_unit_at(0).to_int() == 0x23 {
    vw_slice(base, 1, base.length())
  } else {
    base
  }
}

///|
#export_name("clSpaceRouteKey")
pub fn cl_space_route_key(
  has_space : Bool,
  space_name : String,
  space_id : String,
  fallback_id : String,
) -> String {
  let name = if has_space && space_name.length() > 0 { space_name } else { "space" }
  let id = if has_space && space_id.length() > 0 { space_id } else { fallback_id }
  internal_slug_for_route(name) + "-" + cl_entity_token(id, "s")
}

///|
#export_name("clChannelRouteKey")
pub fn cl_channel_route_key(name : String, id : String) -> String {
  let title = cl_channel_title(name, id)
  let label = internal_slug_for_route(if title.length() > 0 { title } else { "channel" })
  label + "--" + id
}

///|
#export_name("clExactChannelIdFromDecodedKey")
pub fn cl_exact_channel_id_from_decoded_key(decoded : String) -> String? {
  let trimmed = vw_trim(decoded)
  let sep = vw_index_of(trimmed, "--", 0)
  if sep < 0 {
    return None
  }
  let rest = vw_trim(vw_slice(trimmed, sep + 2, trimmed.length()))
  if rest.length() == 0 { None } else { Some(rest) }
}

///|
fn is_uuid_shape(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !vw_is_hex(c) {
      return false
    }
  }
  true
}

///|
#export_name("clRouteEntityTokenFromKey")
pub fn cl_route_entity_token_from_key(key : String, prefix : String) -> String? {
  if prefix.length() != 1 {
    return None
  }
  let pcode = prefix.code_unit_at(0).to_int()
  let len = key.length()
  let last_dash = vw_last_index_of_cu(key, 0x2D, len - 1)
  let start = last_dash + 1
  let body_len = len - start - 1
  if body_len < 8 || body_len > 12 {
    return None
  }
  if key.code_unit_at(start).to_int() != pcode {
    return None
  }
  for i = start + 1; i < len; i = i + 1 {
    let c = key.code_unit_at(i).to_int()
    if !(vw_is_digit(c) || (c >= 0x61 && c <= 0x7A)) {
      return None
    }
  }
  Some(vw_slice(key, start, len))
}

///|
#export_name("clRouteChannelTarget")
pub fn cl_route_channel_target(raw_key : String, decoded_key : String) -> MbtRouteChannelTarget {
  let trimmed = vw_trim(raw_key)
  if trimmed.length() == 0 {
    return { found: false, channelId: None, routeToken: None }
  }
  match cl_exact_channel_id_from_decoded_key(decoded_key) {
    Some(exact) => return { found: true, channelId: Some(exact), routeToken: None }
    None => ()
  }
  if is_uuid_shape(trimmed) {
    return { found: true, channelId: Some(trimmed), routeToken: None }
  }
  match cl_route_entity_token_from_key(trimmed, "c") {
    Some(token) => { found: true, channelId: None, routeToken: Some(token) }
    None => { found: true, channelId: Some(trimmed), routeToken: None }
  }
}

///|
#export_name("clParseInternalPath")
pub fn cl_parse_internal_path(
  segments : FixedArray[String],
  search_channel : String,
) -> MbtInternalPathTarget {
  let len = segments.length()
  if len == 0 {
    return { matched: false, spaceKey: None, channelKey: "" }
  }
  let first = segments[0]
  if (first == "channels" || first == "c") && len == 2 {
    let channel_key = vw_trim(segments[1])
    if channel_key.length() == 0 {
      return { matched: false, spaceKey: None, channelKey: "" }
    }
    return { matched: true, spaceKey: None, channelKey: channel_key }
  }
  if first != "app" {
    return { matched: false, spaceKey: None, channelKey: "" }
  }
  let space_key : String? = if len > 1 && segments[1].length() > 0 {
    Some(segments[1])
  } else {
    None
  }
  let ch_seg = if len > 2 { segments[2] } else { "" }
  let raw_ch_key = if ch_seg == "channels" || ch_seg == "c" {
    if len > 3 { segments[3] } else { "" }
  } else {
    search_channel
  }
  let channel_key = vw_trim(raw_ch_key)
  if channel_key.length() == 0 {
    return { matched: false, spaceKey: None, channelKey: "" }
  }
  { matched: true, spaceKey: space_key, channelKey: channel_key }
}

///|
#export_name("clResolveSpaceRouteKey")
pub fn cl_resolve_space_route_key(
  space_ids : FixedArray[String],
  space_names : FixedArray[String],
  space_norm_ids : FixedArray[String],
  space_norm_keys : FixedArray[String],
  raw_key : String,
  normalized_key : String,
) -> String? {
  let n = space_ids.length()
  if raw_key.length() == 0 || n == 0 {
    return None
  }
  for i = 0; i < n; i = i + 1 {
    if space_ids[i] == raw_key || space_norm_ids[i] == normalized_key {
      return Some(space_ids[i])
    }
  }
  for i = 0; i < n; i = i + 1 {
    if space_norm_keys[i] == normalized_key {
      return Some(space_ids[i])
    }
  }
  let _ = space_names
  match cl_route_entity_token_from_key(normalized_key, "s") {
    None => None
    Some(token) => {
      for i = 0; i < n; i = i + 1 {
        if cl_entity_token(space_ids[i], "s") == token {
          return Some(space_ids[i])
        }
      }
      None
    }
  }
}

///|
#export_name("clResolveCachedSpaceId")
pub fn cl_resolve_cached_space_id(
  channel_space_ids : FixedArray[String],
  channel_norm_space_ids : FixedArray[String],
  raw_key : String,
  normalized_key : String,
) -> String? {
  let n = channel_space_ids.length()
  if raw_key.length() == 0 || n == 0 {
    return None
  }
  for i = 0; i < n; i = i + 1 {
    if channel_space_ids[i] == raw_key || channel_norm_space_ids[i] == normalized_key {
      return Some(channel_space_ids[i])
    }
  }
  match cl_route_entity_token_from_key(normalized_key, "s") {
    None => None
    Some(token) => {
      for i = 0; i < n; i = i + 1 {
        if cl_entity_token(channel_space_ids[i], "s") == token {
          return Some(channel_space_ids[i])
        }
      }
      None
    }
  }
}

///|
#export_name("clResolveChannelRouteIndex")
pub fn cl_resolve_channel_route_index(
  channel_ids : FixedArray[String],
  channel_space_ids : FixedArray[String],
  channel_norm_ids : FixedArray[String],
  channel_norm_public_ids : FixedArray[String],
  channel_norm_route_keys : FixedArray[String],
  raw_key : String,
  decoded_key : String,
  normalized_key : String,
  filter_space_id : String,
) -> Int {
  let n = channel_ids.length()
  if raw_key.length() == 0 || n == 0 {
    return -1
  }
  let scoped = filter_space_id.length() > 0
  for i = 0; i < n; i = i + 1 {
    if scoped && channel_space_ids[i] != filter_space_id {
      continue
    }
    let norm_pub = channel_norm_public_ids[i]
    if channel_ids[i] == raw_key ||
      channel_norm_ids[i] == normalized_key ||
      (norm_pub.length() > 0 && norm_pub == normalized_key) {
      return i
    }
  }
  match cl_exact_channel_id_from_decoded_key(decoded_key) {
    Some(exact_id) =>
      for i = 0; i < n; i = i + 1 {
        if scoped && channel_space_ids[i] != filter_space_id {
          continue
        }
        if channel_ids[i] == exact_id {
          return i
        }
      }
    None => ()
  }
  for i = 0; i < n; i = i + 1 {
    if scoped && channel_space_ids[i] != filter_space_id {
      continue
    }
    if channel_norm_route_keys[i] == normalized_key {
      return i
    }
  }
  match cl_route_entity_token_from_key(normalized_key, "c") {
    None => -1
    Some(token) => {
      for i = 0; i < n; i = i + 1 {
        if scoped && channel_space_ids[i] != filter_space_id {
          continue
        }
        if cl_entity_token(channel_ids[i], "c") == token {
          return i
        }
      }
      -1
    }
  }
}
