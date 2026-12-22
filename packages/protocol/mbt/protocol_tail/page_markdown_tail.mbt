///| Tail runtime logic for `packages/protocol/src/page-markdown.ts`:
/// - URL hash / section-slug resolution
/// - GitHub file reference parsing, canonicalization, URL generation & extraction
/// - Page/Channel media & file attachment resolution and extraction

///|
pub(all) struct MbtTailKv {
  key : String
  value : String
}

///|
pub(all) struct MbtTailPageMedia {
  file : String
  content_hash : String
  mime_type : String
  video : Bool
}

///|
pub(all) struct MbtTailGitHubFileRef {
  repository : String
  path : String
  ref_name : String?
}

///|
fn hex_nibble(c : Int) -> Int {
  if c >= 0x30 && c <= 0x39 {
    c - 0x30
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else {
    -1
  }
}

///| Strict RFC 3986 / JS `decodeURIComponent` UTF-8 decoder (rejects malformed %XX or invalid UTF-8).
fn decode_uri_component_strict(s : String) -> String? {
  let len = s.length()
  let mut has_pct = false
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == 0x25 {
      has_pct = true
      break
    }
  }
  if !has_pct {
    return Some(s)
  }
  let bytes : Array[Int] = []
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0x25 {
      if i + 2 >= len {
        return None
      }
      let hi = hex_nibble(s.code_unit_at(i + 1).to_int())
      let lo = hex_nibble(s.code_unit_at(i + 2).to_int())
      if hi < 0 || lo < 0 {
        return None
      }
      bytes.push((hi << 4) | lo)
      i += 3
    } else if cu < 0x80 {
      bytes.push(cu)
      i += 1
    } else if cu < 0x800 {
      bytes.push(0xC0 | (cu >> 6))
      bytes.push(0x80 | (cu & 0x3F))
      i += 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo_cu = s.code_unit_at(i + 1).to_int()
      if lo_cu >= 0xDC00 && lo_cu <= 0xDFFF {
        let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo_cu - 0xDC00)
        bytes.push(0xF0 | (cp >> 18))
        bytes.push(0x80 | ((cp >> 12) & 0x3F))
        bytes.push(0x80 | ((cp >> 6) & 0x3F))
        bytes.push(0x80 | (cp & 0x3F))
        i += 2
      } else {
        return None
      }
    } else if cu >= 0xD800 && cu <= 0xDFFF {
      return None
    } else {
      bytes.push(0xE0 | (cu >> 12))
      bytes.push(0x80 | ((cu >> 6) & 0x3F))
      bytes.push(0x80 | (cu & 0x3F))
      i += 1
    }
  }
  let out = StringBuilder(capacity=bytes.length())
  let blen = bytes.length()
  let mut p = 0
  while p < blen {
    let b0 = bytes[p]
    if b0 < 0x80 {
      out.write_char(b0.unsafe_to_char())
      p += 1
    } else if (b0 & 0xE0) == 0xC0 {
      if p + 1 >= blen {
        return None
      }
      let b1 = bytes[p + 1]
      if (b1 & 0xC0) != 0x80 {
        return None
      }
      let cp = ((b0 & 0x1F) << 6) | (b1 & 0x3F)
      if cp < 0x80 {
        return None
      }
      out.write_char(cp.unsafe_to_char())
      p += 2
    } else if (b0 & 0xF0) == 0xE0 {
      if p + 2 >= blen {
        return None
      }
      let b1 = bytes[p + 1]
      let b2 = bytes[p + 2]
      if (b1 & 0xC0) != 0x80 || (b2 & 0xC0) != 0x80 {
        return None
      }
      let cp = ((b0 & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F)
      if cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF) {
        return None
      }
      out.write_char(cp.unsafe_to_char())
      p += 3
    } else if (b0 & 0xF8) == 0xF0 {
      if p + 3 >= blen {
        return None
      }
      let b1 = bytes[p + 1]
      let b2 = bytes[p + 2]
      let b3 = bytes[p + 3]
      if (b1 & 0xC0) != 0x80 || (b2 & 0xC0) != 0x80 || (b3 & 0xC0) != 0x80 {
        return None
      }
      let cp = ((b0 & 0x07) << 18) |
        ((b1 & 0x3F) << 12) |
        ((b2 & 0x3F) << 6) |
        (b3 & 0x3F)
      if cp < 0x10000 || cp > 0x10FFFF {
        return None
      }
      out.write_char(cp.unsafe_to_char())
      p += 4
    } else {
      return None
    }
  }
  Some(out.to_string())
}

///| Encode URI component and also percent-encode `(` and `)` for Markdown links.
fn encode_md_segment(segment : String) -> String {
  let encoded = @authority_mentions.encode_uri_component(segment)
  let len = encoded.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = encoded.code_unit_at(i).to_int()
    if c == 0x28 {
      buf.write_string("%28")
    } else if c == 0x29 {
      buf.write_string("%29")
    } else {
      buf.write_string(tail_slice(encoded, i, i + 1))
    }
  }
  buf.to_string()
}

///| Split a string by single ASCII delimiter char.
fn split_by_char(s : String, delim : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == delim {
      out.push(tail_slice(s, start, i))
      start = i + 1
    }
  }
  out.push(tail_slice(s, start, len))
  out
}

///| Decode a `+`-as-space query string component (`application/x-www-form-urlencoded`).
fn decode_form_component(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder(capacity=len)
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x2B {
      buf.write_char(' ')
    } else {
      buf.write_string(tail_slice(s, i, i + 1))
    }
  }
  let replaced = buf.to_string()
  match decode_uri_component_strict(replaced) {
    Some(d) => d
    None => replaced
  }
}

///| Validate GitHub ref via `@page_diff_cards.validate_github_file_ref_mbt`.
fn validate_gh_ref(
  owner : String,
  repo : String,
  path : Array[String],
  ref_name : String?,
) -> MbtTailGitHubFileRef? {
  let fixed_path = FixedArray::from_array(path)
  match @page_diff_cards.validate_github_file_ref_mbt(owner, repo, fixed_path, ref_name) {
    Some(r) => Some({ repository: r.repository, path: r.path, ref_name: r.ref_name })
    None => None
  }
}

///| Parse `xmatrix:github-file/<owner>/<repo>/<path>[?ref=<ref>]`.
pub fn page_md_parse_github_file_reference(href : String) -> MbtTailGitHubFileRef? {
  let scheme = "xmatrix:github-file/"
  if !href.has_prefix(scheme) {
    return None
  }
  let rest = tail_slice(href, scheme.length(), href.length())
  let mut query_at = -1
  for i = 0; i < rest.length(); i = i + 1 {
    if rest.code_unit_at(i).to_int() == 0x3F {
      query_at = i
      break
    }
  }
  let location = if query_at < 0 { rest } else { tail_slice(rest, 0, query_at) }
  let mut ref_name : String? = None
  if query_at >= 0 {
    let qstr = tail_slice(rest, query_at + 1, rest.length())
    if qstr.length() > 0 {
      let pairs = split_by_char(qstr, 0x26)
      for p = 0; p < pairs.length(); p = p + 1 {
        let pair = pairs[p]
        if pair.length() == 0 {
          continue
        }
        let mut eq = -1
        for k = 0; k < pair.length(); k = k + 1 {
          if pair.code_unit_at(k).to_int() == 0x3D {
            eq = k
            break
          }
        }
        let raw_k = if eq < 0 { pair } else { tail_slice(pair, 0, eq) }
        let raw_v = if eq < 0 { "" } else { tail_slice(pair, eq + 1, pair.length()) }
        let k = decode_form_component(raw_k)
        if k != "ref" {
          return None
        }
        if ref_name is None {
          let v = decode_form_component(raw_v)
          if v.length() > 0 {
            ref_name = Some(v)
          }
        }
      }
    }
  }
  let raw_parts = split_by_char(location, 0x2F)
  if raw_parts.length() < 3 {
    return None
  }
  let decoded : Array[String] = []
  for i = 0; i < raw_parts.length(); i = i + 1 {
    match decode_uri_component_strict(raw_parts[i]) {
      Some(seg) => decoded.push(seg)
      None => return None
    }
  }
  let path_parts : Array[String] = []
  for i = 2; i < decoded.length(); i = i + 1 {
    path_parts.push(decoded[i])
  }
  validate_gh_ref(decoded[0], decoded[1], path_parts, ref_name)
}

///| Canonical `xmatrix:github-file/...` href from a `GitHubFileReference`.
pub fn page_md_github_file_reference_href(
  repository : String,
  path : String,
  ref_name : String?,
) -> String {
  let parts = split_by_char(path, 0x2F)
  let buf = StringBuilder()
  buf.write_string("xmatrix:github-file/")
  buf.write_string(repository)
  buf.write_char('/')
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('/')
    }
    buf.write_string(encode_md_segment(parts[i]))
  }
  match ref_name {
    Some(r) =>
      if r.length() > 0 {
        buf.write_string("?ref=")
        buf.write_string(@authority_mentions.encode_uri_component(r))
      }
    None => ()
  }
  buf.to_string()
}

///| Canonical `https://github.com/<repo>/blob/<ref>/<path>` URL.
pub fn page_md_github_file_url(
  repository : String,
  path : String,
  ref_name : String?,
) -> String {
  let buf = StringBuilder()
  buf.write_string("https://github.com/")
  buf.write_string(repository)
  buf.write_string("/blob/")
  match ref_name {
    Some(r) =>
      if r.length() > 0 {
        let rparts = split_by_char(r, 0x2F)
        for i = 0; i < rparts.length(); i = i + 1 {
          if i > 0 {
            buf.write_char('/')
          }
          buf.write_string(encode_md_segment(rparts[i]))
        }
      } else {
        buf.write_string("HEAD")
      }
    None => buf.write_string("HEAD")
  }
  buf.write_char('/')
  let pparts = split_by_char(path, 0x2F)
  for i = 0; i < pparts.length(); i = i + 1 {
    if i > 0 {
      buf.write_char('/')
    }
    buf.write_string(encode_md_segment(pparts[i]))
  }
  buf.to_string()
}

///| Parse GitHub blob URL parts (caller trims outer `/` via `@xmatrix/core-mbt`'s `trimOuterChar`).
pub fn page_md_github_file_from_url_parts(
  protocol : String,
  hostname : String,
  trimmed_pathname : String,
) -> MbtTailGitHubFileRef? {
  if protocol != "https:" || (hostname != "github.com" && hostname != "www.github.com") {
    return None
  }
  let raw_parts = split_by_char(trimmed_pathname, 0x2F)
  if raw_parts.length() < 5 {
    return None
  }
  let decoded : Array[String] = []
  for i = 0; i < raw_parts.length(); i = i + 1 {
    match decode_uri_component_strict(raw_parts[i]) {
      Some(seg) => decoded.push(seg)
      None => return None
    }
  }
  if decoded[2] != "blob" {
    return None
  }
  let path_parts : Array[String] = []
  for i = 4; i < decoded.length(); i = i + 1 {
    path_parts.push(decoded[i])
  }
  validate_gh_ref(decoded[0], decoded[1], path_parts, Some(decoded[3]))
}

///| Extract canonical deduplicated `xmatrix:github-file/...` links from markdown.
pub fn page_md_github_file_references(markdown : String) -> FixedArray[String] {
  let raw_links = @page_diff_cards.extract_github_file_raw_links_mbt(markdown)
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < raw_links.length(); i = i + 1 {
    match page_md_parse_github_file_reference(raw_links[i]) {
      Some(r) => {
        let href = page_md_github_file_reference_href(r.repository, r.path, r.ref_name)
        if seen.get(href) is None {
          seen[href] = true
          out.push(href)
        }
      }
      None => ()
    }
  }
  FixedArray::from_array(out)
}

///| Lookup an extension in the media types KV table.
fn lookup_kv(table : FixedArray[MbtTailKv], key : String) -> String? {
  for i = 0; i < table.length(); i = i + 1 {
    if table[i].key == key {
      return Some(table[i].value)
    }
  }
  None
}

///| Parse `<sha-256>.<ext>` against allowed page media types.
pub fn page_md_media_file(
  file : String,
  media_types : FixedArray[MbtTailKv],
) -> MbtTailPageMedia? {
  match @page_diff_cards.parse_hash_dot_ext_mbt(file) {
    None => None
    Some(parsed) =>
      match lookup_kv(media_types, parsed.mime_type) {
        None => None
        Some(mime) =>
          Some({
            file,
            content_hash: parsed.content_hash,
            mime_type: mime,
            video: mime.has_prefix("video/"),
          })
      }
  }
}

///| Parse `<scheme><sha-256>.<ext>` media reference.
pub fn page_md_parse_scheme_media(
  src : String,
  scheme : String,
  media_types : FixedArray[MbtTailKv],
) -> MbtTailPageMedia? {
  if !src.has_prefix(scheme) {
    return None
  }
  page_md_media_file(tail_slice(src, scheme.length(), src.length()), media_types)
}

///| Format `<scheme><sha-256>.<ext>` if extension is allowed and hash is valid SHA-256.
pub fn page_md_media_reference(
  scheme : String,
  content_hash : String,
  extension : String?,
  media_types : FixedArray[MbtTailKv],
) -> String? {
  match extension {
    None => None
    Some(ext) =>
      if ext.length() > 0 &&
        lookup_kv(media_types, ext) is Some(_) &&
        @page_diff_cards.is_sha256_hex_mbt(content_hash) {
        Some(scheme + content_hash + "." + ext)
      } else {
        None
      }
  }
}

///| Extract all valid media `<sha-256>.<ext>` references for a scheme from markdown.
pub fn page_md_media_references(
  markdown : String,
  scheme : String,
  media_types : FixedArray[MbtTailKv],
) -> FixedArray[String] {
  let raw = @page_diff_cards.extract_scheme_hash_files_mbt(markdown, scheme)
  let out : Array[String] = []
  for i = 0; i < raw.length(); i = i + 1 {
    if page_md_media_file(raw[i], media_types) is Some(_) {
      out.push(raw[i])
    }
  }
  FixedArray::from_array(out)
}

///| Parse `<scheme><sha-256>.<ext>` downloadable file attachment.
pub fn page_md_parse_scheme_file(
  src : String,
  scheme : String,
) -> @page_diff_cards.RawPageFileAttachment? {
  if !src.has_prefix(scheme) {
    return None
  }
  @page_diff_cards.page_file_entry_mbt(tail_slice(src, scheme.length(), src.length()))
}

///| Extract all valid downloadable file `<sha-256>.<ext>` references for a scheme from markdown.
pub fn page_md_file_references(
  markdown : String,
  scheme : String,
) -> FixedArray[String] {
  let raw = @page_diff_cards.extract_scheme_hash_files_mbt(markdown, scheme)
  let out : Array[String] = []
  for i = 0; i < raw.length(); i = i + 1 {
    if @page_diff_cards.page_file_entry_mbt(raw[i]) is Some(_) {
      out.push(raw[i])
    }
  }
  FixedArray::from_array(out)
}

///| Build `<prefix>:<ownerId>:<contentHash>` reference ID.
pub fn page_md_media_ref_id(
  prefix : String,
  owner_id : String,
  content_hash : String,
) -> String {
  prefix + ":" + owner_id + ":" + content_hash
}

///| Resolve section-slug or plain block-id hash against outline slugs and block IDs.
pub fn page_md_resolve_block_id(
  cleaned_fragment : String,
  is_section : Bool,
  target_slug : String,
  target_occurrence : Int32,
  outline_ids : FixedArray[String],
  raw_slugs : FixedArray[String],
  raw_occurrences : FixedArray[Int32],
  plain_slugs : FixedArray[String],
  plain_occurrences : FixedArray[Int32],
  all_block_ids : FixedArray[String],
) -> String {
  if is_section {
    for i = 0; i < outline_ids.length(); i = i + 1 {
      if raw_slugs[i] == target_slug && raw_occurrences[i] == target_occurrence {
        return outline_ids[i]
      }
    }
    for i = 0; i < outline_ids.length(); i = i + 1 {
      if plain_slugs[i] == target_slug && plain_occurrences[i] == target_occurrence {
        return outline_ids[i]
      }
    }
    for i = 0; i < outline_ids.length(); i = i + 1 {
      if raw_slugs[i] == target_slug {
        return outline_ids[i]
      }
    }
    for i = 0; i < outline_ids.length(); i = i + 1 {
      if plain_slugs[i] == target_slug {
        return outline_ids[i]
      }
    }
    return target_slug
  }
  let lowered = ascii_lower(cleaned_fragment)
  for i = 0; i < all_block_ids.length(); i = i + 1 {
    if ascii_lower(all_block_ids[i]) == lowered {
      return all_block_ids[i]
    }
  }
  cleaned_fragment
}
