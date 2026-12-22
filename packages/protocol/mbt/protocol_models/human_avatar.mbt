///| Pure Human avatar format, path, and bytes signature helpers.

///|
pub fn human_avatar_mime_type(value : String?) -> String? {
  let raw = match value {
    Some(v) => v
    None => return None
  }
  if raw.length() == 0 {
    return None
  }
  let semicolon = pm_index_of(raw, ";", 0)
  let base_raw = if semicolon < 0 {
    raw
  } else {
    raw.unsafe_substring(start=0, end=semicolon)
  }
  let base = pm_lower_ascii(pm_trim(base_raw))
  if base == "image/webp" || base == "image/png" || base == "image/jpeg" {
    Some(base)
  } else {
    None
  }
}

///|
fn pm_index_of(haystack : String, needle : String, from : Int) -> Int {
  let hlen = haystack.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= hlen { start } else { hlen }
  }
  if start + nlen > hlen {
    return -1
  }
  let first = needle.code_unit_at(0)
  for i = start; i <= hlen - nlen; i = i + 1 {
    if haystack.code_unit_at(i) == first {
      let mut ok = true
      for j = 1; j < nlen; j = j + 1 {
        if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
          ok = false
          break
        }
      }
      if ok {
        return i
      }
    }
  }
  -1
}

///|
pub fn human_avatar_extension(mime_type : String) -> String {
  if mime_type == "image/png" {
    "png"
  } else if mime_type == "image/jpeg" {
    "jpg"
  } else if mime_type == "image/webp" {
    "webp"
  } else {
    ""
  }
}

///|
pub fn human_avatar_mime_type_for_object_key(key : String) -> String? {
  let dot = pm_last_index_of(key, ".")
  if dot < 0 {
    return None
  }
  let extension = pm_lower_ascii(
    key.unsafe_substring(start=dot + 1, end=key.length()),
  )
  if extension == "webp" {
    Some("image/webp")
  } else if extension == "png" {
    Some("image/png")
  } else if extension == "jpg" {
    Some("image/jpeg")
  } else {
    None
  }
}

///|
fn pm_last_index_of(haystack : String, needle : String) -> Int {
  let hlen = haystack.length()
  let nlen = needle.length()
  if nlen == 0 {
    return hlen
  }
  for i = hlen - nlen; i >= 0; i = i - 1 {
    let mut ok = true
    for j = 0; j < nlen; j = j + 1 {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        ok = false
        break
      }
    }
    if ok {
      return i
    }
  }
  -1
}

///|
pub fn human_avatar_object_key(
  user_id : String,
  content_hash : String,
  mime_type : String,
) -> String {
  "avatars/" + user_id + "/" + content_hash + "." +
  human_avatar_extension(mime_type)
}

///|
pub fn is_human_avatar_object_path(value : String) -> Bool {
  let n = value.length()
  let slash = pm_index_of(value, "/", 0)
  if slash <= 0 || slash > 128 {
    return false
  }
  for i = 0; i < slash; i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    let ok = (cu >= 65 && cu <= 90) ||
      (cu >= 97 && cu <= 122) ||
      pm_is_digit(cu) ||
      cu == 95 ||
      cu == 126 ||
      cu == 45
    if !ok {
      return false
    }
  }
  let rest = value.unsafe_substring(start=slash + 1, end=n)
  let dot = pm_last_index_of(rest, ".")
  if dot != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    if !pm_is_hex_lower(rest.code_unit_at(i).to_int()) {
      return false
    }
  }
  let ext = rest.unsafe_substring(start=dot + 1, end=rest.length())
  ext == "webp" || ext == "png" || ext == "jpg"
}

///|
fn pm_starts_with_bytes(bytes : Bytes, start : Int, signature : FixedArray[Int]) -> Bool {
  if bytes.length() < start + signature.length() {
    return false
  }
  for i = 0; i < signature.length(); i = i + 1 {
    if bytes[start + i].to_int() != signature[i] {
      return false
    }
  }
  true
}

///|
pub fn human_avatar_bytes_match_mime_type(
  bytes : Bytes,
  mime_type : String,
) -> Bool {
  if mime_type == "image/png" {
    return pm_starts_with_bytes(
      bytes,
      0,
      [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A],
    )
  }
  if mime_type == "image/jpeg" {
    return pm_starts_with_bytes(bytes, 0, [0xFF, 0xD8, 0xFF])
  }
  if mime_type == "image/webp" {
    return pm_starts_with_bytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
      bytes.length() >= 12 &&
      pm_starts_with_bytes(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  }
  false
}
