///| Public X share attribution, tweet text budgeting, OG preview paths, and signup CTA links.

///|
let x_tweet_limit : Int = 280

///|
let x_url_budget : Int = 24

///|
fn count_code_points(s : String) -> Int {
  let len = s.length()
  let mut i = 0
  let mut count = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        i += 2
      } else {
        i += 1
      }
    } else {
      i += 1
    }
    count += 1
  }
  count
}

///|
fn slice_code_points(s : String, max_points : Int) -> String {
  let len = s.length()
  let mut i = 0
  let mut count = 0
  while i < len && count < max_points {
    let cu = s.code_unit_at(i).to_int()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        i += 2
      } else {
        i += 1
      }
    } else {
      i += 1
    }
    count += 1
  }
  s.unsafe_substring(start=0, end=i)
}

///|
fn clamp_for_x(text : String, max_chars : Int) -> String {
  let normalized = collapse_ws_trim(text)
  if count_code_points(normalized) <= max_chars {
    return normalized
  }
  let keep = if max_chars > 1 { max_chars - 1 } else { 1 }
  trim_end_str(slice_code_points(normalized, keep)) + "…"
}

///|
pub(all) struct MbtAttributedShareParams {
  source : String
  medium : String
  content : String
  cleanHash : String
}

///|
#export_name("computeAttributedShareParams")
pub fn compute_attributed_share_params(
  source : String,
  medium : String,
  content : String,
  section_hash : String,
) -> MbtAttributedShareParams {
  let eff_source = if source.length() > 0 { source } else { "x" }
  let eff_medium = if medium.length() > 0 { medium } else { "organic_social" }
  let clean_hash = if section_hash.length() == 0 {
    ""
  } else if starts_with_str(section_hash, "#") {
    section_hash
  } else {
    "#" + section_hash
  }
  {
    source: eff_source,
    medium: eff_medium,
    content,
    cleanHash: clean_hash,
  }
}

///|
pub(all) struct MbtXIntentPlan {
  text : String
  content : String
}

///|
#export_name("computeXIntentPlan")
pub fn compute_x_intent_plan(
  title : String,
  quote : String,
  explicit_content : String,
) -> MbtXIntentPlan {
  let max_text = x_tweet_limit - x_url_budget
  let clean_quote = collapse_ws_trim(quote)
  let clean_title = collapse_ws_trim(title)
  let text = if clean_quote.length() > 0 {
    let suffix = if clean_title.length() > 0 {
      " — " + clamp_for_x(clean_title, 64)
    } else {
      ""
    }
    let raw_budget = max_text - count_code_points(suffix) - 2
    let quote_budget = if raw_budget > 40 { raw_budget } else { 40 }
    "“" + clamp_for_x(clean_quote, quote_budget) + "”" + suffix
  } else {
    clamp_for_x(if clean_title.length() > 0 { clean_title } else { "xMatrix" }, max_text)
  }
  let content = if explicit_content.length() > 0 {
    explicit_content
  } else if quote.length() > 0 {
    "quote"
  } else {
    "share_button"
  }
  { text, content }
}

///|
#export_name("buildPublicOgPreviewPath")
pub fn build_public_og_preview_path(
  origin : String,
  kind : String,
  public_id : String,
) -> String? {
  if public_id.length() == 0 || origin.length() == 0 {
    return None
  }
  let prefix = if kind == "channel" { "f" } else { "p" }
  Some(origin + "/og/" + prefix + "/" + encode_uri_component_str(public_id) + ".png")
}

///|
#export_name("buildPublicSignupPath")
pub fn build_public_signup_path(
  kind : String,
  public_id_or_target_id : String,
) -> String {
  let lower = to_lower_ascii(public_id_or_target_id)
  let buf = StringBuilder()
  let mut kept = 0
  let len = lower.length()
  for i in 0..<len {
    if kept >= 48 {
      break
    }
    let c = lower.code_unit_at(i)
    if (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c == 46 ||
      c == 95 ||
      c == 45 {
      buf.write_char(Int::unsafe_to_char(c.to_int()))
      kept += 1
    }
  }
  let sanitized = buf.to_string()
  let content = if sanitized.length() > 0 {
    (if kind == "channel" { "flow_" } else { "page_" }) + sanitized
  } else {
    "public_doc"
  }
  "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=" +
  encode_form_component(content)
}
