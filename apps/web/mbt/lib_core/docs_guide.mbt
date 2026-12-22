///| User guide front-matter parsing, slug resolution, base paths, and Markdown link rewriting.

///|
pub(all) struct MbtGuideFrontMatter {
  title : String
  description : String
  markdown : String
}

///|
pub(all) struct MbtGuideLinkRewrite {
  basePath : String
  hash : String
}

///|
#export_name("guideBasePath")
pub fn guide_base_path(file : String) -> String {
  if file == "index" {
    "/docs"
  } else {
    "/docs/" + file
  }
}

///|
/// Parses front matter matching `/^---\ntitle: "([^"\n]+)"\ndescription: "([^"\n]+)"\n---\n+/u`.
#export_name("parseGuideFrontMatter")
pub fn parse_guide_front_matter(raw : String) -> MbtGuideFrontMatter? {
  let source = normalize_crlf(raw)
  let title_prefix = "---\ntitle: \""
  if !starts_with_str(source, title_prefix) {
    return None
  }
  let len = source.length()
  let mut i = title_prefix.length()
  let title_start = i
  while i < len {
    let c = source.code_unit_at(i)
    if c == 34 || c == 10 {
      break
    }
    i += 1
  }
  if i == title_start || i >= len || source.code_unit_at(i) != 34 {
    return None
  }
  let title = source.unsafe_substring(start=title_start, end=i)
  let desc_sep = "\"\ndescription: \""
  if i + desc_sep.length() > len {
    return None
  }
  for k in 0..<desc_sep.length() {
    if source.code_unit_at(i + k) != desc_sep.code_unit_at(k) {
      return None
    }
  }
  i += desc_sep.length()
  let desc_start = i
  while i < len {
    let c = source.code_unit_at(i)
    if c == 34 || c == 10 {
      break
    }
    i += 1
  }
  if i == desc_start || i >= len || source.code_unit_at(i) != 34 {
    return None
  }
  let description = source.unsafe_substring(start=desc_start, end=i)
  let close_sep = "\"\n---\n"
  if i + close_sep.length() > len {
    return None
  }
  for k in 0..<close_sep.length() {
    if source.code_unit_at(i + k) != close_sep.code_unit_at(k) {
      return None
    }
  }
  i += close_sep.length()
  while i < len && source.code_unit_at(i) == 10 {
    i += 1
  }
  Some({
    title,
    description,
    markdown: source.unsafe_substring(start=i, end=len),
  })
}

///|
#export_name("extractGuideBodyAfterHeading")
pub fn extract_guide_body_after_heading(
  markdown : String,
  title_start : Int,
) -> String {
  let clamped_start = if title_start < 0 {
    0
  } else if title_start > markdown.length() {
    markdown.length()
  } else {
    title_start
  }
  let nl = index_of_char_from(markdown, 10, clamped_start)
  let body_start = nl + 1
  markdown.unsafe_substring(start=body_start, end=markdown.length())
}

///|
#export_name("resolveGuideSlugFile")
pub fn resolve_guide_slug_file(slug : FixedArray[String]) -> String? {
  if slug.length() > 1 {
    return None
  }
  if slug.length() == 0 {
    return Some("index")
  }
  let first = slug[0]
  if first == "index" {
    return None
  }
  Some(first)
}

///|
/// Matches `/^([a-z-]+)\.md(#.*)?$/u` and returns `{ basePath, hash }`.
#export_name("rewriteGuideLinkHref")
pub fn rewrite_guide_link_href(href : String) -> MbtGuideLinkRewrite? {
  let len = href.length()
  let mut i = 0
  while i < len {
    let c = href.code_unit_at(i)
    if (c >= 97 && c <= 122) || c == 45 {
      i += 1
    } else {
      break
    }
  }
  if i == 0 {
    return None
  }
  if i + 3 > len {
    return None
  }
  if href.code_unit_at(i) != 46 ||
    href.code_unit_at(i + 1) != 109 ||
    href.code_unit_at(i + 2) != 100 {
    return None
  }
  let file = href.unsafe_substring(start=0, end=i)
  let after_md = i + 3
  let hash = if after_md == len {
    ""
  } else if href.code_unit_at(after_md) == 35 {
    // `#.*` without newline
    for k in after_md..<len {
      if href.code_unit_at(k) == 10 || href.code_unit_at(k) == 13 {
        return None
      }
    }
    href.unsafe_substring(start=after_md, end=len)
  } else {
    return None
  }
  Some({ basePath: guide_base_path(file), hash })
}
