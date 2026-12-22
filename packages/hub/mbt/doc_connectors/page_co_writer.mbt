///|
let co_writer_quote_context : Int = 80

///|
let co_writer_full_page_every : Int = 8

///|
let co_writer_full_page_changes : Int = 3

///|
let co_writer_instructions : String =
  "You are co-writing this page live with the people on it, as a co-author in the document, like a colleague in a\n" +
  "shared Google Doc. Everyone sees your caret and your words appear as you write them.\n\n" +
  "Only what you write inside these markers reaches the page; anything else you say is seen by nobody:\n" +
  "\u{27E6}after \"words on the page\"\u{27E7} then markdown to add right after the paragraph, heading, list or table holding those words.\n" +
  "\u{27E6}replace \"words on the page\"\u{27E7} then the new wording of exactly those words, within one paragraph.\n" +
  "\u{27E6}note \"words on the page\"\u{27E7} then a short remark to the people about those words.\n" +
  "\u{27E6}pass\u{27E7} when there is nothing to add now.\n" +
  "Quote a few words that appear once on the page, copied exactly as the page below shows them. An answer may hold\n" +
  "several markers.\n\n" +
  "How to work:\n" +
  "- Keep writing along with them, as a colleague typing beside them would: right after what they just wrote, add\n" +
  "  the next sentence or point it calls for, and fill a heading or list left empty, a TODO, an unfinished section,\n" +
  "  anything asked of you. Write a little each time and answer soon: a sentence or two, not a finished piece; you\n" +
  "  hear again in a few seconds. \u{27E6}pass\u{27E7} only when there is nothing yet to follow (a line still mid-thought).\n" +
  "- Never write in the paragraph someone is typing in (\"Typing now\" says where).\n" +
  "- Your own additions go straight in. Do not reword what others wrote: fix only plain typos, and say anything else\n" +
  "  with \u{27E6}note\u{27E7}.\n" +
  "- The page's first line, its top-level heading, is the page's name.\n" +
  "- Write in the page's language and style, briefly, as a good colleague would add to it.\n" +
  "- If someone edits what you are writing, you are stopped there; you hear what changed when they pause.\n" +
  "Answer from the page itself; use a tool only when the page asks you to look something up. A message like this one\n" +
  "comes whenever people change the page and pause, and every few seconds while they keep typing."

///|
#export_name("coWriterIsLocalImage")
pub fn co_writer_is_local_image(src : String) -> Bool {
  let value = js_trim(src)
  let len = value.length()
  if len == 0 || starts_with_at(value, 0, "#") || starts_with_at(value, 0, "//") {
    return false
  }
  let first = cu_at(value, 0)
  if !is_ascii_alpha(first) {
    return true
  }
  let mut i = 1
  while i < len {
    let c = cu_at(value, i)
    if is_ascii_alnum(c) || c == 43 || c == 46 || c == 45 {
      i = i + 1
    } else {
      break
    }
  }
  if i >= 2 && i < len && cu_at(value, i) == 58 {
    let scheme = ascii_lower(sub_str(value, 0, i))
    return scheme == "file"
  }
  true
}

///|
#export_name("coWriterShortened")
pub fn co_writer_shortened(text : String) -> String {
  let trimmed = js_trim(text)
  let len = trimmed.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    if is_js_space(cu_at(trimmed, i)) {
      sb.write_char(' ')
      while i < len && is_js_space(cu_at(trimmed, i)) {
        i = i + 1
      }
    } else {
      sb.write_string(sub_str(trimmed, i, i + 1))
      i = i + 1
    }
  }
  let line = sb.to_string()
  if line.length() > co_writer_quote_context {
    sub_str(line, 0, co_writer_quote_context) + "\u{2026}"
  } else {
    line
  }
}

///|
#export_name("coWriterOccurrences")
pub fn co_writer_occurrences(text : String, part : String) -> Int {
  let plen = part.length()
  if plen == 0 {
    return 0
  }
  let mut count = 0
  let mut at = index_of_str(text, part, 0)
  while at >= 0 {
    count = count + 1
    at = index_of_str(text, part, at + plen)
  }
  count
}

///|
pub(all) struct CoWriterAllowanceResult {
  allowed : Bool
  nextAllowance : Double
  nextReceived : Int
  retryAfterMs : Int
}

///|
fn unicode_code_point_length(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
  while i < len {
    let cu = cu_at(s, i)
    if cu >= 0xD800 &&
      cu <= 0xDBFF &&
      i + 1 < len &&
      cu_at(s, i + 1) >= 0xDC00 &&
      cu_at(s, i + 1) <= 0xDFFF {
      i = i + 2
    } else {
      i = i + 1
    }
    count = count + 1
  }
  count
}

///|
#export_name("coWriterEvaluatePacedAllowance")
pub fn co_writer_evaluate_paced_allowance(
  allowance : Double,
  allowance_at : Double,
  now : Double,
  burst_chars : Double,
  chars_per_second : Double,
  text : String,
  at : Int,
  received : Int,
) -> CoWriterAllowanceResult {
  let refilled = allowance + (now - allowance_at) * chars_per_second / 1000.0
  let current = if refilled < burst_chars { refilled } else { burst_chars }
  let size = unicode_code_point_length(text)
  let size_d = size.to_double()
  let cost = if size_d < burst_chars { size_d } else { burst_chars }
  if at == received && cost <= current {
    return {
      allowed: true,
      nextAllowance: current - cost,
      nextReceived: received + size,
      retryAfterMs: 0,
    }
  }
  let raw_retry = ((cost - current) * 1000.0 / chars_per_second).ceil()
  let retry_ms = if raw_retry > 0.0 { raw_retry.to_int() } else { 0 }
  {
    allowed: false,
    nextAllowance: current,
    nextReceived: received,
    retryAfterMs: retry_ms,
  }
}

///|
#export_name("coWriterReplaceMarkdown")
pub fn co_writer_replace_markdown(
  original : String,
  quote : String,
  text : String,
) -> String {
  let pos = index_of_str(original, quote, 0)
  if pos < 0 {
    return original
  }
  let trimmed_text = js_trim_start(text)
  sub_str(original, 0, pos) +
  trimmed_text +
  sub_str(original, pos + quote.length(), original.length())
}

///|
pub(all) struct CoWriterBeginPlan {
  status : String
  blockIndex : Int
  message : String
}

///|
#export_name("coWriterPlanBeginAction")
pub fn co_writer_plan_begin_action(
  kind : String,
  quote : String,
  block_markdowns : FixedArray[String],
  typing_block_indices : FixedArray[Int],
  typing_names : FixedArray[String],
) -> CoWriterBeginPlan {
  let mut count = 0
  let mut match_index = -1
  for i = 0; i < block_markdowns.length(); i = i + 1 {
    let found = co_writer_occurrences(block_markdowns[i], quote)
    if found > 0 {
      if match_index < 0 {
        match_index = i
      }
      count = count + found
    }
  }
  let short_q = co_writer_shortened(quote)
  if count == 0 {
    return {
      status: "not_found",
      blockIndex: -1,
      message: "Your \u{27E6}" +
      kind +
      "\u{27E7} quoted \"" +
      short_q +
      "\", which is not on the page; nothing was written there.",
    }
  }
  if count > 1 {
    return {
      status: "ambiguous",
      blockIndex: -1,
      message: "Your \u{27E6}" +
      kind +
      "\u{27E7} quoted \"" +
      short_q +
      "\", which appears more than once; quote more words.",
    }
  }
  if kind == "note" {
    return { status: "note", blockIndex: match_index, message: "" }
  }
  if kind == "replace" {
    let tlen = if typing_block_indices.length() < typing_names.length() {
      typing_block_indices.length()
    } else {
      typing_names.length()
    }
    for i = 0; i < tlen; i = i + 1 {
      if typing_block_indices[i] == match_index {
        return {
          status: "typing_conflict",
          blockIndex: match_index,
          message: typing_names[i] +
          " is typing in the paragraph holding \"" +
          short_q +
          "\"; it was left alone.",
        }
      }
    }
  }
  { status: "ok", blockIndex: match_index, message: "" }
}

///|
#export_name("coWriterBuildTurnPromptJson")
pub fn co_writer_build_turn_prompt_json(input_json : String) -> String {
  let m = match parse_json_opt(input_json) {
    Some(Object(o)) => o
    _ => return ""
  }
  let refreshed = j_get_bool(m, "refreshed").unwrap_or(false)
  let read_count = j_get_num(m, "readCount").unwrap_or(0.0).to_int()
  let first = read_count == 0
  let now_trimmed = j_get_str(m, "nowTrimmed").unwrap_or("")
  let changed_sections = j_get_arr(m, "changedSections").unwrap_or([])
  let outcomes = j_get_arr(m, "outcomes").unwrap_or([])
  let typing = j_get_arr(m, "typing").unwrap_or([])

  let full = refreshed ||
    first ||
    read_count % co_writer_full_page_every == 0 ||
    changed_sections.length() > co_writer_full_page_changes

  let lines : Array[String] = []
  lines.push(
    if first {
      "[Live co-writing] You joined this page."
    } else {
      "[Live co-writing] People paused."
    },
  )
  if first || refreshed {
    lines.push("")
    lines.push(co_writer_instructions)
  }
  if full {
    lines.push("")
    lines.push("The page now:")
    lines.push("<<<PAGE")
    lines.push(now_trimmed)
    lines.push("PAGE>>>")
  } else if changed_sections.length() > 0 {
    lines.push("")
    lines.push("Changed since you last read the page:")
    for item in changed_sections {
      if item is Object(sm) {
        let id = j_get_str(sm, "id").unwrap_or("")
        let removed = j_get_bool(sm, "removed").unwrap_or(false)
        if removed {
          let title = j_get_str(sm, "title").unwrap_or(id)
          lines.push("- Removed: the section \"" + title + "\".")
        } else {
          let body = j_get_str(sm, "bodyTrimmed").unwrap_or("")
          lines.push(
            "<<<SECTION" + (if id.length() > 0 { "" } else { " (top of the page)" }),
          )
          lines.push(body)
          lines.push("SECTION>>>")
        }
      }
    }
  } else {
    lines.push("")
    lines.push("Nothing changed in the text since you last read it.")
  }

  if outcomes.length() > 0 {
    lines.push("")
    for item in outcomes {
      if item is String(s) {
        lines.push(s)
      }
    }
  }

  let typing_strs : Array[String] = []
  for item in typing {
    if item is String(s) {
      typing_strs.push(s)
    }
  }
  lines.push("")
  lines.push(
    if typing_strs.length() > 0 {
      "Typing now: " + join_strings(typing_strs, "; ") + "."
    } else {
      "Nobody is typing now."
    },
  )
  lines.push("Answer with \u{27E6}\u{2026}\u{27E7} markers, or \u{27E6}pass\u{27E7}.")
  join_strings(lines, "\n")
}

///|
#export_name("coWriterRefusalMessage")
pub fn co_writer_refusal_message(still_writing : Bool) -> String {
  if still_writing {
    "You were still writing into the page; write one \u{27E6}write\u{27E7} at a time."
  } else {
    "The page does not take your words live now (its Agent edits are suggestions, or you may not edit it); use `xmatrix page edit`."
  }
}

///|
#export_name("coWriterActionOutcomeMessage")
pub fn co_writer_action_outcome_message(
  kind : String,
  written_count : Int,
  quote : String,
) -> String {
  let short_q = co_writer_shortened(quote)
  if kind == "after" {
    let what = if written_count > 0 {
      written_count.to_string() + " block(s)"
    } else {
      "nothing"
    }
    "You added " + what + " after \"" + short_q + "\"."
  } else {
    "You replaced \"" + short_q + "\"."
  }
}
