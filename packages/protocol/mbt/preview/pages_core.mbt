///|
pub(all) struct PageScheduleProblem {
  mut source : String
  mut problem : String
}

///|
pub(all) struct PageBriefingPage {
  mut pageId : String
  mut title : String
  mut at : String
}

///|
pub(all) struct PageRevisionMoment {
  mut conversationId : String
  mut messageId : String
  mut sequence : Double
}

///|
pub(all) struct PageMigrationReport {
  mut pages : Double
  mut links : Double
  mut restrictedPages : Double
}

///|
pub(all) struct PageMigrationSource {
  mut conversationId : String
  mut name : String
  mut closed : Bool
}

///|
pub(all) struct SpaceDreamMetrics {
  mut pageCount : Double
  mut totalChars : Double
  mut bloatedPages : Double
  mut emptyOrphanPages : Double
  mut untitledPages : Double
  mut missingSummaryPages : Double
  mut duplicateTitleClusters : Double
  mut stalePages : Double
  mut spentOneShotPrograms : Double
}

///|
pub(all) struct PageEditCursorAnchor {
  blockId : String
  charOffset : Double?
  paragraphExcerpt : String?
}

///|
pub(all) struct PageBriefingWindowRange {
  from : String
  to : String
}

///|
pub(all) struct PageBriefingWindowSpec {
  key : String
  hours : Int32
  everyMs : Double
}

///|
pub(all) struct RawNornNamedBlock {
  name : String
  edition : String?
  problem : String?
}

///|
pub(all) struct RawNornFactsBlock {
  typeName : String
  edition : String?
  problem : String?
}

///|
pub(all) struct NornMessageProgramRef {
  messageId : String
  blockIndex : Double
}

///|
let page_author_colors : FixedArray[String] = [
  "#b85a3b", "#2f6f5e", "#4b6382", "#7a5389", "#a54960", "#5c6a2e", "#8a5a2b",
]

///|
let hour_ms : Double = 3600000.0

///|
let norn_message_block_delimiter : String = "#norn:"

///|
#export_name("pageBodySafetyMaxMib")
pub fn page_body_safety_max_mib() -> Int32 {
  16
}

///|
#export_name("pageBodySafetyMaxBytes")
pub fn page_body_safety_max_bytes() -> Int32 {
  16 * 1024 * 1024
}

///|
#export_name("isWithinPageBodySafetyCeiling")
pub fn is_within_page_body_safety_ceiling(utf8_byte_length : Double) -> Bool {
  utf8_byte_length >= 0.0 && utf8_byte_length <= 16777216.0
}

///|
#export_name("pageBriefingMaxDays")
pub fn page_briefing_max_days() -> Int32 {
  365
}

///|
#export_name("pageDocumentFragment")
pub fn page_document_fragment() -> String {
  "prosemirror"
}

///|
#export_name("maxMessageNornPrograms")
pub fn max_message_norn_programs() -> Int32 {
  20
}

///|
#export_name("spaceDreamChannelCreatedBy")
pub fn space_dream_channel_created_by() -> String {
  "space-dream"
}

///|
#export_name("spaceDreamChannelTitle")
pub fn space_dream_channel_title() -> String {
  "Memory Dream"
}

///|
#export_name("pageResultKinds")
pub fn page_result_kinds() -> FixedArray[String] {
  ["shipped", "decided", "problem", "fixed", "number"]
}

///|
#export_name("isPageResultKind")
pub fn is_page_result_kind(kind : String) -> Bool {
  kind == "shipped" ||
  kind == "decided" ||
  kind == "problem" ||
  kind == "fixed" ||
  kind == "number"
}

///|
#export_name("pageBriefingTones")
pub fn page_briefing_tones() -> FixedArray[String] {
  ["risk", "shift", "win", "note"]
}

///|
#export_name("isPageBriefingTone")
pub fn is_page_briefing_tone(tone : String) -> Bool {
  tone == "risk" || tone == "shift" || tone == "win" || tone == "note"
}

///|
#export_name("pageBriefingWindowSpecs")
pub fn page_briefing_window_specs() -> FixedArray[PageBriefingWindowSpec] {
  [
    { key: "day", hours: 24, everyMs: hour_ms, },
    { key: "week", hours: 7 * 24, everyMs: 3.0 * hour_ms, },
    { key: "month", hours: 30 * 24, everyMs: 12.0 * hour_ms, },
    { key: "year", hours: 365 * 24, everyMs: 24.0 * hour_ms, },
  ]
}

///|
#export_name("pageCursorTrailVerbs")
pub fn page_cursor_trail_verbs() -> FixedArray[String] {
  ["reading", "editing"]
}

///|
#export_name("isPageCursorTrailVerb")
pub fn is_page_cursor_trail_verb(verb : String) -> Bool {
  verb == "reading" || verb == "editing"
}

///|
#export_name("pageCursorTrailScopes")
pub fn page_cursor_trail_scopes() -> FixedArray[String] {
  ["section", "full", "outline", "changes", "search", "block", "injected"]
}

///|
#export_name("isPageCursorTrailScope")
pub fn is_page_cursor_trail_scope(scope : String) -> Bool {
  scope == "section" ||
  scope == "full" ||
  scope == "outline" ||
  scope == "changes" ||
  scope == "search" ||
  scope == "block" ||
  scope == "injected"
}

///|
#export_name("spaceDreamFindingKinds")
pub fn space_dream_finding_kinds() -> FixedArray[String] {
  ["contradiction", "stale", "duplicate", "bloat", "orphan", "structure"]
}

///|
#export_name("isSpaceDreamFindingKind")
pub fn is_space_dream_finding_kind(kind : String) -> Bool {
  kind == "contradiction" ||
  kind == "stale" ||
  kind == "duplicate" ||
  kind == "bloat" ||
  kind == "orphan" ||
  kind == "structure"
}

///|
#export_name("spaceDreamSeverities")
pub fn space_dream_severities() -> FixedArray[String] {
  ["high", "medium", "low"]
}

///|
#export_name("isSpaceDreamSeverity")
pub fn is_space_dream_severity(severity : String) -> Bool {
  severity == "high" || severity == "medium" || severity == "low"
}

///|
#export_name("spaceDreamProposalKinds")
pub fn space_dream_proposal_kinds() -> FixedArray[String] {
  [
    "delete_empty", "rename_page", "reparent_page", "merge_pages", "prune_page",
    "resolve_contradiction", "update_stale", "organize_structure",
  ]
}

///|
#export_name("isSpaceDreamProposalKind")
pub fn is_space_dream_proposal_kind(kind : String) -> Bool {
  kind == "delete_empty" ||
  kind == "rename_page" ||
  kind == "reparent_page" ||
  kind == "merge_pages" ||
  kind == "prune_page" ||
  kind == "resolve_contradiction" ||
  kind == "update_stale" ||
  kind == "organize_structure"
}

///|
#export_name("formatPageAuthorLabel")
pub fn format_page_author_label(
  label : String,
  client_id : String?,
  app_name : String?,
) -> String {
  match (client_id, app_name) {
    (Some(cid), Some(name)) =>
      if cid.length() > 0 &&
        cid.length() <= 300 &&
        name.length() > 0 &&
        name.length() <= 80 {
        label + " via " + name
      } else {
        label
      }
    _ => label
  }
}

///|
#export_name("computePageAuthorColor")
pub fn compute_page_author_color(kind : String, id : String) -> String {
  let combined = kind + ":" + id
  let len = combined.length()
  let mut hash : UInt32 = 0U
  let mut i = 0
  while i < len {
    let cu = cu_at(combined, i)
    hash = hash * 31U + cu.reinterpret_as_uint()
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let next = cu_at(combined, i + 1)
      if next >= 0xDC00 && next <= 0xDFFF {
        i = i + 2
      } else {
        i = i + 1
      }
    } else {
      i = i + 1
    }
  }
  let idx = (hash % 7U).reinterpret_as_int()
  page_author_colors[idx]
}

///|
fn write_zero_padded(sb : StringBuilder, value : Int32, width : Int32) -> Unit {
  let digits : Array[Int32] = []
  let mut v = value
  let mut k = 0
  while k < width {
    digits.push(v % 10)
    v = v / 10
    k = k + 1
  }
  let mut idx = width - 1
  while idx >= 0 {
    sb.write_char((48 + digits[idx]).unsafe_to_char())
    idx = idx - 1
  }
}

///|
fn epoch_ms_to_iso_string(ms : Double) -> String {
  if !(ms >= -8.64e15 && ms <= 8.64e15) {
    abort("Invalid time value")
  }
  let total_ms = ms.to_int64()
  let day_ms = 86400000L
  let mut day = total_ms / day_ms
  let mut rem = total_ms % day_ms
  if rem < 0L {
    rem = rem + day_ms
    day = day - 1L
  }
  let hour = (rem / 3600000L).to_int()
  let rem2 = rem % 3600000L
  let minute = (rem2 / 60000L).to_int()
  let rem3 = rem2 % 60000L
  let second = (rem3 / 1000L).to_int()
  let millis = (rem3 % 1000L).to_int()

  let z = day + 719468L
  let era = (if z >= 0L { z } else { z - 146096L }) / 146097L
  let doe = z - era * 146097L
  let yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
  let y = yoe + era * 400L
  let doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
  let mp = (5L * doy + 2L) / 153L
  let d = (doy - (153L * mp + 2L) / 5L + 1L).to_int()
  let m = (mp + (if mp < 10L { 3L } else { -9L })).to_int()
  let year = (y + (if m <= 2 { 1L } else { 0L })).to_int()

  let sb = StringBuilder()
  if year >= 0 && year <= 9999 {
    write_zero_padded(sb, year, 4)
  } else if year < 0 {
    sb.write_char('-')
    write_zero_padded(sb, -year, 6)
  } else {
    sb.write_char('+')
    write_zero_padded(sb, year, 6)
  }
  sb.write_char('-')
  write_zero_padded(sb, m, 2)
  sb.write_char('-')
  write_zero_padded(sb, d, 2)
  sb.write_char('T')
  write_zero_padded(sb, hour, 2)
  sb.write_char(':')
  write_zero_padded(sb, minute, 2)
  sb.write_char(':')
  write_zero_padded(sb, second, 2)
  sb.write_char('.')
  write_zero_padded(sb, millis, 3)
  sb.write_char('Z')
  sb.to_string()
}

///|
fn briefing_window_hours(key : String) -> Double {
  if key == "day" {
    24.0
  } else if key == "week" {
    168.0
  } else if key == "month" {
    720.0
  } else if key == "year" {
    8760.0
  } else {
    abort("Unknown briefing window key: " + key)
  }
}

///|
#export_name("computePageBriefingWindow")
pub fn compute_page_briefing_window(
  now : Double,
  key : String,
) -> PageBriefingWindowRange {
  let hours = briefing_window_hours(key)
  let to_ms = (now / hour_ms).floor() * hour_ms + hour_ms
  let from_ms = to_ms - hours * hour_ms
  { from: epoch_ms_to_iso_string(from_ms), to: epoch_ms_to_iso_string(to_ms), }
}

///|
#export_name("isSupportedNornEdition")
pub fn is_supported_norn_edition(edition : String) -> Bool {
  edition == "1"
}

///|
fn is_ascii_digit(cu : Int32) -> Bool {
  cu >= 48 && cu <= 57
}

///|
fn is_ascii_upper(cu : Int32) -> Bool {
  cu >= 65 && cu <= 90
}

///|
fn is_ascii_lower(cu : Int32) -> Bool {
  cu >= 97 && cu <= 122
}

///|
fn is_ascii_ident_start(cu : Int32) -> Bool {
  is_ascii_upper(cu) || is_ascii_lower(cu) || cu == 95
}

///|
fn is_ascii_ident_cont(cu : Int32) -> Bool {
  is_ascii_ident_start(cu) || is_ascii_digit(cu)
}

///|
fn is_norn_edition_token(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let mut need_digit = true
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if is_ascii_digit(c) {
      need_digit = false
    } else if c == 46 && !need_digit {
      need_digit = true
    } else {
      return false
    }
    i = i + 1
  }
  !need_digit
}

///|
fn is_valid_norn_program_name(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let mut cp_count = 0
  let mut i = 0
  while i < len {
    let c0 = cu_at(s, i)
    let mut cp = c0
    if c0 >= 0xD800 && c0 <= 0xDBFF {
      if i + 1 >= len {
        return false
      }
      let c1 = cu_at(s, i + 1)
      if c1 < 0xDC00 || c1 > 0xDFFF {
        return false
      }
      cp = 0x10000 + ((c0 - 0xD800) << 10) + (c1 - 0xDC00)
      i = i + 2
    } else if c0 >= 0xDC00 && c0 <= 0xDFFF {
      return false
    } else {
      i = i + 1
    }
    cp_count = cp_count + 1
    if cp_count > 40 {
      return false
    }
    if cp_count == 1 {
      if !is_unicode_letter(cp) {
        return false
      }
    } else if !(is_unicode_letter(cp) ||
      is_unicode_number(cp) ||
      cp == 95 ||
      cp == 45) {
      return false
    }
  }
  cp_count >= 1
}

///|
fn is_valid_norn_library_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 40 || !is_ascii_upper(cu_at(s, 0)) {
    return false
  }
  let mut i = 1
  while i < len {
    if !is_ascii_ident_cont(cu_at(s, i)) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn is_ascii_ident_40_bounds(s : String, start : Int32, end : Int32) -> Bool {
  let n = end - start
  if n < 1 || n > 40 || !is_ascii_ident_start(cu_at(s, start)) {
    return false
  }
  let mut i = start + 1
  while i < end {
    if !is_ascii_ident_cont(cu_at(s, i)) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn is_valid_norn_fact_type_name(s : String) -> Bool {
  let dot = index_of_char(s, 46, 0)
  if dot < 0 {
    is_ascii_ident_40_bounds(s, 0, s.length())
  } else {
    is_ascii_ident_40_bounds(s, 0, dot) &&
    is_ascii_ident_40_bounds(s, dot + 1, s.length())
  }
}

///|
fn split_js_words(info : String) -> Array[String] {
  let len = info.length()
  let words : Array[String] = []
  let mut i = 0
  while i < len {
    while i < len && is_js_space(cu_at(info, i)) {
      i = i + 1
    }
    let start = i
    while i < len && !is_js_space(cu_at(info, i)) {
      i = i + 1
    }
    if i > start {
      words.push(sub_str(info, start, i))
    }
  }
  words
}

///|
fn join_words_from(words : Array[String], start_idx : Int32) -> String {
  if start_idx >= words.length() {
    return ""
  }
  let sb = StringBuilder()
  let mut i = start_idx
  while i < words.length() {
    if i > start_idx {
      sb.write_char(' ')
    }
    sb.write_string(words[i])
    i = i + 1
  }
  sb.to_string()
}

///|
fn parse_norn_header_tokens(
  info : String,
  keyword : String,
  default_name : String,
) -> (String, String?, String)? {
  let words = split_js_words(info)
  if words.length() < 2 || words[0] != "norn" {
    return None
  }
  let mut edition : String? = None
  let mut rest_start = 0
  if words[1] == keyword {
    rest_start = 2
  } else if words.length() >= 3 &&
    is_norn_edition_token(words[1]) &&
    words[2] == keyword {
    edition = Some(words[1])
    rest_start = 3
  } else {
    return None
  }
  let joined = join_words_from(words, rest_start)
  let name = if rest_start < words.length() { joined } else { default_name }
  let name_suffix = if name.length() > 0 { " " + name } else { "" }
  let tag = match edition {
    None => "norn " + keyword + name_suffix
    Some(ed) => "norn " + ed + " " + keyword + name_suffix
  }
  Some((name, edition, tag))
}

///|
#export_name("parseNornLibBlock")
pub fn parse_norn_lib_block(info : String) -> RawNornNamedBlock? {
  match parse_norn_header_tokens(info, "lib", "") {
    None => None
    Some((name, edition, tag)) => {
      if name.length() == 0 || !is_valid_norn_library_name(name) {
        return Some({
          name,
          edition,
          problem: Some(
            "`" +
            tag +
            "` names no library: a library name starts with an uppercase letter followed by letters, digits, or _ (at most 40 characters), as in `norn 1 lib Review`.",
          ),
        })
      }
      match edition {
        Some(ed) if !is_supported_norn_edition(ed) =>
          Some({
            name,
            edition,
            problem: Some(
              "`" +
              tag +
              "` uses Norn edition " +
              ed +
              ", which this host does not support yet (supported: edition 1).",
            ),
          })
        _ => Some({ name, edition, problem: None, })
      }
    }
  }
}

///|
#export_name("parseNornFactsBlock")
pub fn parse_norn_facts_block(info : String) -> RawNornFactsBlock? {
  match parse_norn_header_tokens(info, "facts", "") {
    None => None
    Some((name, edition, tag)) => {
      if name.length() == 0 || !is_valid_norn_fact_type_name(name) {
        return Some({
          typeName: name,
          edition,
          problem: Some(
            "`" +
            tag +
            "` names no fact type: name one declared type, as in `norn 1 facts Products.Site`.",
          ),
        })
      }
      match edition {
        Some(ed) if !is_supported_norn_edition(ed) =>
          Some({
            typeName: name,
            edition,
            problem: Some(
              "`" +
              tag +
              "` uses Norn edition " +
              ed +
              ", which this host does not support yet (supported: edition 1).",
            ),
          })
        _ => Some({ typeName: name, edition, problem: None, })
      }
    }
  }
}

///|
#export_name("parseNornRunBlock")
pub fn parse_norn_run_block(info : String) -> RawNornNamedBlock? {
  match parse_norn_header_tokens(info, "run", "main") {
    None => None
    Some((name, edition, tag)) => {
      if name.length() == 0 || !is_valid_norn_program_name(name) {
        return Some({
          name,
          edition,
          problem: Some(
            "`" +
            tag +
            "` names no program: a program's name is one word, a letter and then letters, digits, _ or -, at most 40 characters. Rename the block.",
          ),
        })
      }
      match edition {
        Some(ed) if !is_supported_norn_edition(ed) =>
          Some({
            name,
            edition,
            problem: Some(
              "`" +
              tag +
              "` uses Norn edition " +
              ed +
              ", which this host does not support yet (supported: edition 1). Keep the block or change its edition to 1 to update it.",
            ),
          })
        _ => Some({ name, edition, problem: None, })
      }
    }
  }
}

///|
#export_name("nornMessageProgramId")
pub fn norn_message_program_id(
  messageId : String,
  blockIndex : Double,
) -> String {
  if blockIndex == 0.0 {
    messageId
  } else {
    messageId + norn_message_block_delimiter + blockIndex.to_string()
  }
}

///|
fn last_index_of_sub(s : String, needle : String) -> Int32 {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return slen
  }
  if nlen > slen {
    return -1
  }
  let mut i = slen - nlen
  while i >= 0 {
    if starts_with_at(s, i, needle) {
      return i
    }
    i = i - 1
  }
  -1
}

///|
#export_name("parseNornMessageProgramIdCore")
pub fn parse_norn_message_program_id_core(
  programId : String,
) -> NornMessageProgramRef {
  let at = last_index_of_sub(programId, norn_message_block_delimiter)
  if at > 0 {
    let suffix_start = at + norn_message_block_delimiter.length()
    let len = programId.length()
    if suffix_start < len {
      let first = cu_at(programId, suffix_start)
      if first >= 49 && first <= 57 {
        let mut acc : Double = (first - 48).to_double()
        let mut valid = true
        let mut i = suffix_start + 1
        while i < len {
          let c = cu_at(programId, i)
          if is_ascii_digit(c) {
            acc = acc * 10.0 + (c - 48).to_double()
          } else {
            valid = false
            break
          }
          i = i + 1
        }
        if valid {
          return { messageId: sub_str(programId, 0, at), blockIndex: acc, }
        }
      }
    }
  }
  { messageId: programId, blockIndex: 0.0, }
}
