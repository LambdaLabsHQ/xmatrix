///| Public Page/Flow metadata helpers, prose summarization, language detection,
/// OG image resolution, canonical/media route construction, and JSON-LD generation.

///|
pub(all) struct MbtMarkdownImageMatch {
  alt : String
  rawUrl : String
}

///|
pub(all) struct MbtPublicPageAuthor {
  kind : String
  label : String
}

///|
fn is_trailing_summary_punct(c : UInt16) -> Bool {
  c == 0xFF0C || // ，
  c == 44 || // ,
  c == 0x3001 || // 、
  c == 0xFF1B || // ；
  c == 59 || // ;
  c == 0xFF1A || // ：
  c == 58 || // :
  c == 45 || // -
  c == 0x2013 || // –
  c == 0x2014 // —
}

///|
fn trim_trailing_summary_punctuation(text : String) -> String {
  let mut end = text.length()
  while end > 0 && is_trailing_summary_punct(text.code_unit_at(end - 1)) {
    end -= 1
  }
  trim_str(text.unsafe_substring(start=0, end~))
}

///|
fn is_horizontal_rule_line(part : String) -> Bool {
  let len = part.length()
  if len < 3 {
    return false
  }
  for i in 0..<len {
    let c = part.code_unit_at(i)
    if c != 45 && c != 42 && c != 95 {
      return false
    }
  }
  true
}

///|
fn split_paragraph_blocks(body : String) -> Array[String] {
  let out : Array[String] = []
  let len = body.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    if body.code_unit_at(i) == 10 &&
      i + 1 < len &&
      body.code_unit_at(i + 1) == 10 {
      out.push(trim_str(body.unsafe_substring(start~, end=i)))
      while i < len && body.code_unit_at(i) == 10 {
        i += 1
      }
      start = i
    } else {
      i += 1
    }
  }
  out.push(trim_str(body.unsafe_substring(start~, end=len)))
  out
}

///|
#export_name("extractPublicPageSummaryCandidates")
pub fn extract_public_page_summary_candidates(
  body : String,
) -> FixedArray[String] {
  let out : Array[String] = []
  for part in split_paragraph_blocks(body) {
    if part.length() == 0 {
      continue
    }
    if starts_with_str(part, "#") ||
      starts_with_str(part, "|") ||
      starts_with_str(part, "```") ||
      starts_with_str(part, "~~~") ||
      starts_with_str(part, "<!--") ||
      is_horizontal_rule_line(part) {
      continue
    }
    out.push(part)
  }
  FixedArray::from_array(out)
}

///|
/// Unwraps Markdown links `[label](url "opt title")` to `label`.
fn unwrap_summary_markdown_links(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    if s.code_unit_at(i) == 91 {
      // Find matching `]` without nested `[`, `]`, or `\n`
      let mut j = i + 1
      let mut valid_label = true
      while j < len {
        let c = s.code_unit_at(j)
        if c == 93 {
          break
        }
        if c == 91 || c == 10 {
          valid_label = false
          break
        }
        j += 1
      }
      if valid_label &&
        j > i + 1 &&
        j + 1 < len &&
        s.code_unit_at(j) == 93 &&
        s.code_unit_at(j + 1) == 40 {
        let url_start = j + 2
        let mut k = url_start
        while k < len {
          let c = s.code_unit_at(k)
          if c == 41 || is_ws_code(c) {
            break
          }
          k += 1
        }
        if k > url_start && k < len {
          let mut close_paren = -1
          if s.code_unit_at(k) == 41 {
            close_paren = k
          } else {
            // Optional `\s+"[^"]*"`
            let mut m = k
            while m < len && is_ws_code(s.code_unit_at(m)) {
              m += 1
            }
            if m < len && s.code_unit_at(m) == 34 {
              let q_end = index_of_char_from(s, 34, m + 1)
              if q_end > m && q_end + 1 < len && s.code_unit_at(q_end + 1) == 41 {
                close_paren = q_end + 1
              }
            }
          }
          if close_paren >= 0 {
            buf.write_string(s.unsafe_substring(start=i + 1, end=j))
            i = close_paren + 1
            continue
          }
        }
      }
    }
    buf.write_char(Int::unsafe_to_char(s.code_unit_at(i).to_int()))
    i += 1
  }
  buf.to_string()
}

///|
#export_name("finalizePublicPageSummaryParagraph")
pub fn finalize_public_page_summary_paragraph(without_images : String) -> String {
  let unlinked = unwrap_summary_markdown_links(without_images)
  let buf = StringBuilder()
  let len = unlinked.length()
  let mut i = 0
  let mut at_line_start = true
  while i < len {
    let c = unlinked.code_unit_at(i)
    if at_line_start && c == 62 {
      i += 1
      if i < len && is_ws_code(unlinked.code_unit_at(i)) && unlinked.code_unit_at(i) != 10 {
        i += 1
      }
      at_line_start = false
      continue
    }
    at_line_start = c == 10
    if c == 42 || c == 95 || c == 96 || c == 126 {
      i += 1
      continue
    }
    buf.write_char(Int::unsafe_to_char(c.to_int()))
    i += 1
  }
  let cleaned = collapse_ws_trim(buf.to_string())
  if cleaned.length() == 0 {
    return ""
  }
  if cleaned.length() <= 180 {
    return cleaned
  }
  let sliced = cleaned.unsafe_substring(start=0, end=179)
  let mut sentence_end = last_index_of_char(sliced, 0x3002) // 。
  let e1 = last_index_of_char(sliced, 0xFF01) // ！
  if e1 > sentence_end {
    sentence_end = e1
  }
  let e2 = last_index_of_char(sliced, 0xFF1F) // ？
  if e2 > sentence_end {
    sentence_end = e2
  }
  let e3 = last_index_of_str(sliced, ". ")
  if e3 > sentence_end {
    sentence_end = e3
  }
  if sentence_end >= 90 {
    return trim_str(sliced.unsafe_substring(start=0, end=sentence_end + 1))
  }
  let space_break = last_index_of_char(sliced, 32)
  let cut = if space_break >= 120 {
    sliced.unsafe_substring(start=0, end=space_break)
  } else {
    sliced
  }
  trim_trailing_summary_punctuation(cut) + "…"
}

///|
#export_name("publicPageDescription")
pub fn public_page_description(
  has_summary : Bool,
  summary : String,
  fallback_summary : String,
) -> String {
  if has_summary {
    let explicit = collapse_ws_trim(summary)
    if explicit.length() > 0 {
      return if explicit.length() > 200 {
        explicit.unsafe_substring(start=0, end=200)
      } else {
        explicit
      }
    }
  }
  fallback_summary
}

///|
#export_name("publicPageLanguage")
pub fn public_page_language(title : String, body : String) -> String {
  let sample_body = if body.length() > 400 {
    body.unsafe_substring(start=0, end=400)
  } else {
    body
  }
  let combined = title + sample_body
  let len = combined.length()
  for i in 0..<len {
    let c = combined.code_unit_at(i).to_int()
    if c >= 0x3400 && c <= 0x9FFF {
      return "zh-CN"
    }
  }
  "en"
}

///|
#export_name("extractRequestHost")
pub fn extract_request_host(
  x_forwarded_host : String,
  host_header : String,
) -> String {
  let raw = if x_forwarded_host.length() > 0 {
    x_forwarded_host
  } else {
    host_header
  }
  let comma = index_of_char_from(raw, 44, 0)
  let first = if comma >= 0 {
    raw.unsafe_substring(start=0, end=comma)
  } else {
    raw
  }
  to_lower_ascii(trim_str(first))
}

///|
#export_name("shouldRedirectNonPublicReader")
pub fn should_redirect_non_public_reader(
  request_host_header : String,
  app_host : String,
  app_origin : String,
  site_host : String,
  site_origin : String,
  is_legacy : Bool,
) -> Bool {
  if request_host_header.length() == 0 {
    return false
  }
  let host = extract_request_host(request_host_header, "")
  if host.length() == 0 || host == to_lower_ascii(app_host) {
    return false
  }
  let is_site_only = site_origin != app_origin &&
    host == to_lower_ascii(site_host)
  is_site_only || is_legacy
}

///|
#export_name("publicPageLegacyCanonicalPath")
pub fn public_page_legacy_canonical_path(
  space_id : String,
  page_id : String,
  kind : String,
) -> String {
  let prefix = if kind == "channel" { "f" } else { "p" }
  "/" +
  prefix +
  "/" +
  encode_uri_component_str(space_id) +
  "/" +
  encode_uri_component_str(page_id)
}

///|
#export_name("publicPageMediaRoute")
pub fn public_page_media_route(
  space_id : String,
  page_id : String,
  public_id : String,
  file : String,
) -> String {
  if public_id.length() > 0 {
    "/api/public/pages/" +
    encode_uri_component_str(public_id) +
    "/media/" +
    encode_uri_component_str(file)
  } else {
    "/api/public/spaces/" +
    encode_uri_component_str(space_id) +
    "/pages/" +
    encode_uri_component_str(page_id) +
    "/media/" +
    encode_uri_component_str(file)
  }
}

///|
#export_name("buildPublicPageOgCardPath")
pub fn build_public_page_og_card_path(
  kind : String,
  public_id : String,
  head_revision : Double,
  has_updated_ms : Bool,
  updated_ms : Double,
) -> String {
  let prefix = if kind == "channel" { "f" } else { "p" }
  let rev = if is_finite_double(head_revision) {
    let f = head_revision.floor().to_int()
    if f > 0 { f } else { 0 }
  } else {
    0
  }
  let version = if has_updated_ms && is_finite_double(updated_ms) {
    let secs = (updated_ms / 1000.0).floor().to_int64()
    rev.to_string() + "-" + int64_to_base36(secs)
  } else {
    rev.to_string()
  }
  "/og/" +
  prefix +
  "/" +
  encode_uri_component_str(public_id) +
  ".png?v=" +
  encode_uri_component_str(version)
}

///|
/// Extracts Markdown images matching `/!\[([^[\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu`.
#export_name("extractPublicPageImageMatches")
pub fn extract_public_page_image_matches(
  body : String,
) -> FixedArray[MbtMarkdownImageMatch] {
  let out : Array[MbtMarkdownImageMatch] = []
  let len = body.length()
  let mut i = 0
  while i + 4 < len {
    if body.code_unit_at(i) == 33 && body.code_unit_at(i + 1) == 91 {
      let mut j = i + 2
      let mut valid_alt = true
      while j < len {
        let c = body.code_unit_at(j)
        if c == 93 {
          break
        }
        if c == 91 {
          valid_alt = false
          break
        }
        j += 1
      }
      if valid_alt &&
        j + 1 < len &&
        body.code_unit_at(j) == 93 &&
        body.code_unit_at(j + 1) == 40 {
        let url_start = j + 2
        let mut k = url_start
        while k < len {
          let c = body.code_unit_at(k)
          if c == 41 || is_ws_code(c) {
            break
          }
          k += 1
        }
        if k > url_start && k < len {
          let mut close_paren = -1
          if body.code_unit_at(k) == 41 {
            close_paren = k
          } else {
            let mut m = k
            while m < len && is_ws_code(body.code_unit_at(m)) {
              m += 1
            }
            if m < len && body.code_unit_at(m) == 34 {
              let q_end = index_of_char_from(body, 34, m + 1)
              if q_end > m && q_end + 1 < len && body.code_unit_at(q_end + 1) == 41 {
                close_paren = q_end + 1
              }
            }
          }
          if close_paren >= 0 {
            out.push({
              alt: trim_str(body.unsafe_substring(start=i + 2, end=j)),
              rawUrl: trim_str(body.unsafe_substring(start=url_start, end=k)),
            })
            i = close_paren + 1
            continue
          }
        }
      }
    }
    i += 1
  }
  FixedArray::from_array(out)
}

///|
#export_name("isEligibleExternalOgImageUrl")
pub fn is_eligible_external_og_image_url(raw_url : String) -> Bool {
  if !starts_with_ci(raw_url, "https://") {
    return false
  }
  let mut path_end = raw_url.length()
  let q_idx = index_of_char_from(raw_url, 63, 0)
  if q_idx >= 0 && q_idx < path_end {
    path_end = q_idx
  }
  let h_idx = index_of_char_from(raw_url, 35, 0)
  if h_idx >= 0 && h_idx < path_end {
    path_end = h_idx
  }
  let clean = to_lower_ascii(raw_url.unsafe_substring(start=0, end=path_end))
  !(ends_with_str(clean, ".mp4") ||
  ends_with_str(clean, ".webm") ||
  ends_with_str(clean, ".mov") ||
  ends_with_str(clean, ".svg"))
}

///|
fn escape_json_lt(raw : String) -> String {
  if index_of_char_from(raw, 60, 0) < 0 {
    return raw
  }
  let buf = StringBuilder()
  let len = raw.length()
  for i in 0..<len {
    let c = raw.code_unit_at(i)
    if c == 60 {
      buf.write_string("\\u003c")
    } else {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
    }
  }
  buf.to_string()
}

///|
#export_name("buildPublicPageJsonLd")
pub fn build_public_page_json_ld(
  title : String,
  description : String,
  canonical_url : String,
  published_at : String,
  updated_at : String,
  language : String,
  og_image_url : String,
  authors : FixedArray[MbtPublicPageAuthor],
  site_origin : String,
  body : String,
) -> String {
  let article_map : Map[String, Json] = Map([])
  article_map.set("@type", Json::string("Article"))
  article_map.set("headline", Json::string(title))
  article_map.set("description", Json::string(description))
  article_map.set("url", Json::string(canonical_url))
  article_map.set(
    "datePublished",
    Json::string(if published_at.length() > 0 { published_at } else { updated_at }),
  )
  article_map.set("dateModified", Json::string(updated_at))
  article_map.set("inLanguage", Json::string(language))
  article_map.set("image", Json::string(og_image_url))
  if authors.length() > 0 {
    let author_arr : Array[Json] = []
    for author in authors {
      let am : Map[String, Json] = Map([])
      am.set(
        "@type",
        Json::string(
          if author.kind == "agent" { "SoftwareApplication" } else { "Person" },
        ),
      )
      am.set("name", Json::string(author.label))
      author_arr.push(Json::object(am))
    }
    article_map.set("author", Json::array(author_arr))
  }
  let pub_map : Map[String, Json] = Map([])
  pub_map.set("@type", Json::string("Organization"))
  pub_map.set("name", Json::string("xMatrix"))
  pub_map.set("url", Json::string(site_origin))
  article_map.set("publisher", Json::object(pub_map))

  let faqs = extract_public_page_faqs(body)
  let root_map : Map[String, Json] = Map([])
  root_map.set("@context", Json::string("https://schema.org"))
  if faqs.length() > 0 {
    let main_entity : Array[Json] = []
    for item in faqs {
      let ans : Map[String, Json] = Map([])
      ans.set("@type", Json::string("Answer"))
      ans.set("text", Json::string(item.answer))
      let q : Map[String, Json] = Map([])
      q.set("@type", Json::string("Question"))
      q.set("name", Json::string(item.question))
      q.set("acceptedAnswer", Json::object(ans))
      main_entity.push(Json::object(q))
    }
    let faq_node : Map[String, Json] = Map([])
    faq_node.set("@type", Json::string("FAQPage"))
    faq_node.set("mainEntity", Json::array(main_entity))
    root_map.set(
      "@graph",
      Json::array([Json::object(article_map), Json::object(faq_node)]),
    )
  } else {
    article_map.each(fn(k, v) { root_map.set(k, v) })
  }
  escape_json_lt(Json::object(root_map).stringify())
}
