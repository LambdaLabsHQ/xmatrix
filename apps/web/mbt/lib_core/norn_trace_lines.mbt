///| Norn traced code-block line projection, HTML span balancing, offset calculation,
/// inline pill summarization, header stamps, and owned-card matching.

///|
pub(all) struct MbtTraceSpanInput {
  startLine : Int
  endLine : Int
  anchorLine : Int
  status : String
}

///|
pub(all) struct MbtTracedLineRowPlan {
  lineNumber : Int
  rawText : String
  highlightedHtml : String?
  hasEntry : Bool
  entryIndex : Int
  spanStatus : String?
}

///|
pub(all) struct MbtLineRangeOffsets {
  from : Int
  to : Int
  anchorEnd : Int
}

///|
pub(all) struct MbtInlineTraceEntryInput {
  kind : String
  status : String
  hasRequest : Bool
  hasHits : Bool
  hits : Int
  shape : String
  note : String
  isPrivate : Bool
  hasInlineText : Bool
  inlineText : String
  hasPreview : Bool
  previewKind : String
}

///|
pub(all) struct MbtInlineTraceRequestInput {
  holder : String
  reply : String
  outcome : String
  hasDurationMs : Bool
  durationMs : Double
  hasEffect : Bool
  effectMethod : String
  effectTarget : String
  effectAction : String
  effectShape : String
  effectPrivate : Bool
  effectAppName : String
}

///|
pub(all) struct MbtInlineTraceSummary {
  primary : String
  shape : String?
  duration : String?
  hasHits : Bool
  hits : Int
  isPrivate : Bool
  note : String?
  attachRequest : Bool
  inspectable : Bool
}

///|
pub(all) struct MbtHeaderTraceEntry {
  anchorLine : Int
  status : String
  hasRequestIndex : Bool
  requestIndex : Int
}

///|
pub(all) struct MbtHeaderRequestInfo {
  hasEffect : Bool
  effectAppName : String
  holder : String
}

///|
pub(all) struct MbtTraceHeaderStamp {
  tone : String
  label : String
}

///|
pub(all) struct MbtOwnedCardCandidateInput {
  text : String
  holder : String
  settled : Bool
}

///|
fn span_priority(status : String) -> Int {
  match status {
    "failed" => 6
    "waiting" => 5
    "active" => 4
    "skipped" => 3
    "unreached" => 2
    "done" => 1
    _ => 0
  }
}

///|
#export_name("splitHighlightedHtmlLines")
pub fn split_highlighted_html_lines(html : String) -> FixedArray[String] {
  let lines : Array[String] = []
  let open_tags : Array[String] = []
  let current = StringBuilder()
  let len = html.length()
  let mut i = 0
  while i < len {
    let ch = html.code_unit_at(i)
    if ch == 60 {
      let close_idx = index_of_char_from(html, 62, i)
      if close_idx < 0 {
        current.write_string(html.unsafe_substring(start=i, end=len))
        break
      }
      let tag = html.unsafe_substring(start=i, end=close_idx + 1)
      if starts_with_str(tag, "</") {
        if open_tags.length() > 0 {
          ignore(open_tags.pop())
        }
      } else if !ends_with_str(tag, "/>") && !starts_with_str(tag, "<!") {
        open_tags.push(tag)
      }
      current.write_string(tag)
      i = close_idx + 1
      continue
    }
    if ch == 10 {
      let mut k = open_tags.length() - 1
      while k >= 0 {
        current.write_string("</span>")
        k -= 1
      }
      lines.push(current.to_string())
      current.reset()
      for tag in open_tags {
        current.write_string(tag)
      }
      i += 1
      continue
    }
    current.write_char(Int::unsafe_to_char(ch.to_int()))
    i += 1
  }
  lines.push(current.to_string())
  FixedArray::from_array(lines)
}

///|
fn split_lf_only(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i in 0..<len {
    if s.code_unit_at(i) == 10 {
      out.push(s.unsafe_substring(start~, end=i))
      start = i + 1
    }
  }
  out.push(s.unsafe_substring(start~, end=len))
  out
}

///|
#export_name("buildTracedLineRows")
pub fn build_traced_line_rows(
  source : String,
  highlighted_html : String?,
  trace : FixedArray[MbtTraceSpanInput],
) -> FixedArray[MbtTracedLineRowPlan] {
  let raw_lines = split_lf_only(normalize_crlf(source))
  let html_lines : FixedArray[String]? = match highlighted_html {
    Some(h) => Some(split_highlighted_html_lines(normalize_crlf(h)))
    None => None
  }
  let anchor_map : Map[Int, Int] = Map([])
  let span_map : Map[Int, String] = Map([])
  for idx in 0..<trace.length() {
    let entry = trace[idx]
    anchor_map.set(entry.anchorLine, idx)
    let mut line = entry.startLine
    while line <= entry.endLine {
      match span_map.get(line) {
        Some(prev) =>
          if span_priority(entry.status) > span_priority(prev) {
            span_map.set(line, entry.status)
          }
        None => span_map.set(line, entry.status)
      }
      line += 1
    }
  }
  let rows : Array[MbtTracedLineRowPlan] = []
  for idx in 0..<raw_lines.length() {
    let line_number = idx + 1
    let (has_entry, entry_index) = match anchor_map.get(line_number) {
      Some(ei) => (true, ei)
      None => (false, -1)
    }
    let span_status = span_map.get(line_number)
    let row_html : String? = match html_lines {
      Some(hl) => Some(if idx < hl.length() { hl[idx] } else { "" })
      None => None
    }
    rows.push({
      lineNumber: line_number,
      rawText: raw_lines[idx],
      highlightedHtml: row_html,
      hasEntry: has_entry,
      entryIndex: entry_index,
      spanStatus: span_status,
    })
  }
  FixedArray::from_array(rows)
}

///|
#export_name("lineRangeOffsets")
pub fn line_range_offsets(
  source : String,
  start_line : Int,
  end_line : Int,
) -> MbtLineRangeOffsets? {
  if start_line < 1 || end_line < start_line {
    return None
  }
  let lines = split_lf_only(source)
  if start_line > lines.length() {
    return None
  }
  let clamped_end = if end_line < lines.length() {
    end_line
  } else {
    lines.length()
  }
  let mut from = 0
  for i in 0..<(start_line - 1) {
    from += lines[i].length() + 1
  }
  let anchor_end = from + lines[start_line - 1].length()
  let mut to = from
  for i in (start_line - 1)..<clamped_end {
    to += lines[i].length() + (if i < clamped_end - 1 { 1 } else { 0 })
  }
  Some({ from, to, anchorEnd: anchor_end })
}

///|
#export_name("formatInlineTraceSummary")
pub fn format_inline_trace_summary(
  entry : MbtInlineTraceEntryInput,
  req : MbtInlineTraceRequestInput?,
) -> MbtInlineTraceSummary? {
  let has_hits = entry.hasHits && entry.hits > 1
  let hits = if has_hits { entry.hits } else { 0 }
  if entry.kind == "loop" {
    let rounds = if entry.hasHits { entry.hits } else { 0 }
    let label = if rounds > 0 {
      rounds.to_string() + (if rounds == 1 { " round" } else { " rounds" })
    } else {
      "loop"
    }
    let status_word = if entry.status == "active" { "active" } else { "waiting" }
    let has_req = req is Some(_)
    return Some({
      primary: label + " · " + status_word,
      shape: None,
      duration: None,
      hasHits: false,
      hits: 0,
      isPrivate: false,
      note: None,
      attachRequest: has_req,
      inspectable: has_req,
    })
  }
  match req {
    Some(r) => {
      let duration = format_duration_ms(r.hasDurationMs, r.durationMs)
      if r.hasEffect {
        let method_prefix = if r.effectMethod.length() > 0 {
          r.effectMethod + " "
        } else {
          ""
        }
        let target_text = method_prefix +
          (if r.effectTarget.length() > 0 { r.effectTarget } else { r.effectAction })
        let shape_str = if entry.shape.length() > 0 {
          entry.shape
        } else {
          r.effectShape
        }
        let shape : String? = if shape_str.length() > 0 {
          Some(shape_str)
        } else {
          None
        }
        let note : String? = if entry.status == "waiting" {
          Some("running…")
        } else if entry.status == "failed" {
          let fail_note = if entry.note.length() > 0 {
            entry.note
          } else if r.reply.length() > 0 {
            r.reply
          } else if r.outcome.length() > 0 {
            r.outcome
          } else {
            "failed"
          }
          Some(fail_note)
        } else {
          None
        }
        return Some({
          primary: target_text,
          shape,
          duration,
          hasHits: has_hits,
          hits,
          isPrivate: entry.isPrivate || r.effectPrivate,
          note,
          attachRequest: true,
          inspectable: true,
        })
      }
      let holder = if starts_with_str(r.holder, "@") {
        r.holder.unsafe_substring(start=1, end=r.holder.length())
      } else {
        r.holder
      }
      let note_str = if entry.status == "waiting" {
        "waiting"
      } else if entry.status == "failed" {
        if entry.note.length() > 0 {
          entry.note
        } else if r.reply.length() > 0 {
          r.reply
        } else if r.outcome.length() > 0 {
          r.outcome
        } else {
          "failed"
        }
      } else if r.reply.length() > 0 {
        let clean_reply = collapse_ws_trim(r.reply)
        if clean_reply.length() > 60 {
          clean_reply.unsafe_substring(start=0, end=60)
        } else {
          clean_reply
        }
      } else {
        "answered"
      }
      return Some({
        primary: "@" + holder,
        shape: None,
        duration,
        hasHits: has_hits,
        hits,
        isPrivate: false,
        note: Some(note_str),
        attachRequest: true,
        inspectable: true,
      })
    }
    None => ()
  }
  if entry.status == "failed" && entry.note.length() > 0 {
    return Some({
      primary: entry.note,
      shape: None,
      duration: None,
      hasHits: false,
      hits: 0,
      isPrivate: false,
      note: None,
      attachRequest: false,
      inspectable: false,
    })
  }
  if entry.status == "waiting" {
    return Some({
      primary: if entry.note.length() > 0 { entry.note } else { "waiting…" },
      shape: None,
      duration: None,
      hasHits: false,
      hits: 0,
      isPrivate: false,
      note: None,
      attachRequest: false,
      inspectable: false,
    })
  }
  if entry.kind == "return" {
    let primary = if entry.hasInlineText {
      entry.inlineText
    } else if entry.shape.length() > 0 {
      entry.shape
    } else {
      "done"
    }
    let shape : String? = if entry.hasInlineText &&
      entry.inlineText.length() > 0 &&
      entry.shape.length() > 0 {
      Some(entry.shape)
    } else {
      None
    }
    return Some({
      primary,
      shape,
      duration: None,
      hasHits: false,
      hits: 0,
      isPrivate: false,
      note: None,
      attachRequest: false,
      inspectable: entry.hasPreview,
    })
  }
  if entry.isPrivate && entry.shape.length() > 0 {
    return Some({
      primary: entry.shape,
      shape: None,
      duration: None,
      hasHits: has_hits,
      hits,
      isPrivate: true,
      note: None,
      attachRequest: false,
      inspectable: false,
    })
  }
  if entry.hasInlineText {
    let shape : String? = if entry.shape.length() > 0 {
      Some(entry.shape)
    } else {
      None
    }
    let inspectable = entry.hasPreview &&
      (
        entry.previewKind == "record" ||
        entry.previewKind == "list" ||
        entry.previewKind == "variant"
      )
    return Some({
      primary: entry.inlineText,
      shape,
      duration: None,
      hasHits: has_hits,
      hits,
      isPrivate: false,
      note: None,
      attachRequest: false,
      inspectable,
    })
  }
  if entry.shape.length() > 0 {
    return Some({
      primary: entry.shape,
      shape: None,
      duration: None,
      hasHits: has_hits,
      hits,
      isPrivate: false,
      note: None,
      attachRequest: false,
      inspectable: entry.hasPreview,
    })
  }
  None
}

///|
#export_name("summarizeTraceHeader")
pub fn summarize_trace_header(
  state : String,
  has_duration_ms : Bool,
  duration_ms : Double,
  trace : FixedArray[MbtHeaderTraceEntry],
  requests : FixedArray[MbtHeaderRequestInfo],
) -> MbtTraceHeaderStamp? {
  if trace.length() == 0 {
    return None
  }
  let duration = format_duration_ms(has_duration_ms, duration_ms)
  let mut failed_line = -1
  for t in trace {
    if t.status == "failed" {
      failed_line = t.anchorLine
      break
    }
  }
  if failed_line >= 0 || state == "failed" {
    return Some({
      tone: "failed",
      label: if failed_line >= 0 {
        "Failed · L" + failed_line.to_string()
      } else {
        "Failed"
      },
    })
  }
  let mut waiting_idx = -1
  for i in 0..<trace.length() {
    if trace[i].status == "waiting" || trace[i].status == "active" {
      waiting_idx = i
      break
    }
  }
  if waiting_idx >= 0 || state == "running" || state == "draining" {
    let who = if waiting_idx >= 0 {
      let w = trace[waiting_idx]
      if w.hasRequestIndex &&
        w.requestIndex >= 0 &&
        w.requestIndex < requests.length() {
        let req = requests[w.requestIndex]
        if req.hasEffect {
          req.effectAppName
        } else {
          req.holder
        }
      } else {
        "L" + w.anchorLine.to_string()
      }
    } else {
      ""
    }
    return Some({
      tone: "waiting",
      label: if who.length() > 0 { "Waiting · " + who } else { "Running…" },
    })
  }
  let mut executed_count = 0
  for t in trace {
    if t.status == "done" {
      executed_count += 1
    }
  }
  let parts : Array[String] = []
  if executed_count > 0 {
    parts.push(
      executed_count.to_string() +
      (if executed_count == 1 { " step" } else { " steps" }),
    )
  }
  match duration {
    Some(d) => parts.push(d)
    None => ()
  }
  let label = parts.join(" · ")
  Some({ tone: "done", label: if label.length() > 0 { label } else { "Done" } })
}

///|
#export_name("matchOwnedCardIndexForRequest")
pub fn match_owned_card_index_for_request(
  want_text : String,
  want_holder : String,
  status : String,
  candidates : FixedArray[MbtOwnedCardCandidateInput],
) -> Int {
  if candidates.length() == 0 {
    return -1
  }
  let target_text = trim_str(want_text)
  let target_holder = to_lower_ascii(trim_str(want_holder))
  let matching : Array[Int] = []
  for i in 0..<candidates.length() {
    let c = candidates[i]
    if trim_str(c.text) == target_text &&
      to_lower_ascii(trim_str(c.holder)) == target_holder {
      matching.push(i)
    }
  }
  if matching.length() == 0 {
    return -1
  }
  if matching.length() == 1 {
    return matching[0]
  }
  let want_settled = status != "waiting" && status != "active"
  for idx in matching {
    if candidates[idx].settled == want_settled {
      return idx
    }
  }
  matching[matching.length() - 1]
}
