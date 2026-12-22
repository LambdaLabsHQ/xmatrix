///|
priv struct AttachmentRefMatch {
  start : Int
  end : Int
  alt : String
  ref_id : String
  is_canonical : Bool
}

///|
priv struct TextReplacement {
  start : Int
  end : Int
  text : String
}

///|
fn is_canonical_attachment_place(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = s.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn match_fence_open(line : String) -> (Int, Int, Int) {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  if i >= len {
    return (0, 0, 0)
  }
  let ch = line.code_unit_at(i).to_int()
  if ch != 0x60 && ch != 0x7E {
    return (0, 0, 0)
  }
  let start = i
  while i < len && line.code_unit_at(i).to_int() == ch {
    i = i + 1
  }
  let count = i - start
  if count < 3 {
    return (0, 0, 0)
  }
  if ch == 0x60 && str_index_of_char_from(line, 0x60, i) >= 0 {
    return (0, 0, 0)
  }
  (ch, count, i)
}

///|
fn is_fence_close(line : String, fence_char : Int, fence_len : Int) -> Bool {
  let len = line.length()
  let mut i = 0
  while i < len && i < 3 && is_js_ws(line.code_unit_at(i).to_int()) {
    i = i + 1
  }
  let start = i
  while i < len && line.code_unit_at(i).to_int() == fence_char {
    i = i + 1
  }
  if i - start < fence_len {
    return false
  }
  while i < len {
    if !is_js_ws(line.code_unit_at(i).to_int()) {
      return false
    }
    i = i + 1
  }
  true
}

///|
fn find_inline_code_spans(line : String) -> Array[(Int, Int)] {
  let spans : Array[(Int, Int)] = []
  let len = line.length()
  let mut cursor = 0
  while cursor < len {
    if line.code_unit_at(cursor).to_int() == 0x60 {
      let mut ticks = 1
      while cursor + ticks < len && line.code_unit_at(cursor + ticks).to_int() == 0x60 {
        ticks = ticks + 1
      }
      let mut search_from = cursor + ticks
      let mut closed_at = -1
      while search_from <= len - ticks {
        let mut all_ticks = true
        for k = 0; k < ticks; k = k + 1 {
          if line.code_unit_at(search_from + k).to_int() != 0x60 {
            all_ticks = false
            break
          }
        }
        if all_ticks {
          let prev_tick = search_from > 0 && line.code_unit_at(search_from - 1).to_int() == 0x60
          let next_tick = search_from + ticks < len &&
            line.code_unit_at(search_from + ticks).to_int() == 0x60
          if !prev_tick && !next_tick {
            closed_at = search_from + ticks
            break
          }
        }
        search_from = search_from + 1
      }
      if closed_at > 0 {
        spans.push((cursor, closed_at))
        cursor = closed_at
      } else {
        cursor = cursor + ticks
      }
    } else {
      cursor = cursor + 1
    }
  }
  spans
}

///|
fn in_code_spans(spans : Array[(Int, Int)], idx : Int) -> Bool {
  for i = 0; i < spans.length(); i = i + 1 {
    let (from, to) = spans[i]
    if idx >= from && idx < to {
      return true
    }
  }
  false
}

///|
fn find_attachment_ref_matches(markdown : String) -> Array[AttachmentRefMatch] {
  if !str_contains(markdown, "](attachment:") {
    return []
  }
  let matches : Array[AttachmentRefMatch] = []
  let lines = split_char(markdown, 0x0A)
  let mut offset = 0
  let mut fence_char = 0
  let mut fence_len = 0
  for i = 0; i < lines.length(); i = i + 1 {
    let line = lines[i]
    let line_start = offset
    offset = offset + line.length() + 1
    if fence_len > 0 {
      if is_fence_close(line, fence_char, fence_len) {
        fence_char = 0
        fence_len = 0
      }
      continue
    }
    let (fc, fl, _) = match_fence_open(line)
    if fl > 0 {
      fence_char = fc
      fence_len = fl
      continue
    }
    if !str_contains(line, "](attachment:") {
      continue
    }
    let code_spans = find_inline_code_spans(line)
    let llen = line.length()
    let mut pos = 0
    while pos + 15 <= llen {
      if line.code_unit_at(pos).to_int() == 0x21 &&
        pos + 1 < llen &&
        line.code_unit_at(pos + 1).to_int() == 0x5B {
        let mut p = pos + 2
        let mut ok_alt = true
        while p < llen {
          let c = line.code_unit_at(p).to_int()
          if c == 0x5D {
            break
          }
          if c == 0x5C {
            if p + 1 >= llen {
              ok_alt = false
              break
            }
            let esc = line.code_unit_at(p + 1).to_int()
            if esc == 0x0A || esc == 0x0D || esc == 0x2028 || esc == 0x2029 {
              ok_alt = false
              break
            }
            p = p + 2
          } else {
            p = p + 1
          }
        }
        if ok_alt && p < llen && line.code_unit_at(p).to_int() == 0x5D {
          let prefix = "](attachment:"
          if p + prefix.length() < llen &&
            slice_str(line, p, p + prefix.length()) == prefix {
            let ref_start = p + prefix.length()
            let mut r = ref_start
            while r < llen {
              let c = line.code_unit_at(r).to_int()
              if is_js_ws(c) || c == 0x28 || c == 0x29 {
                break
              }
              r = r + 1
            }
            if r > ref_start && r < llen && line.code_unit_at(r).to_int() == 0x29 {
              let match_end = r + 1
              if !in_code_spans(code_spans, pos) {
                let alt = slice_str(line, pos + 2, p)
                let ref_id = slice_str(line, ref_start, r)
                matches.push({
                  start: line_start + pos,
                  end: line_start + match_end,
                  alt,
                  ref_id,
                  is_canonical: is_canonical_attachment_place(ref_id),
                })
              }
              pos = match_end
              continue
            }
          }
        }
      }
      pos = pos + 1
    }
  }
  matches
}

///|
fn apply_replacements(
  markdown : String,
  replacements : Array[TextReplacement],
) -> String {
  if replacements.length() == 0 {
    return markdown
  }
  let buf = StringBuilder()
  let mut cursor = 0
  for i = 0; i < replacements.length(); i = i + 1 {
    let rep = replacements[i]
    if rep.start < cursor {
      continue
    }
    buf.write_string(slice_str(markdown, cursor, rep.start))
    buf.write_string(rep.text)
    cursor = rep.end
  }
  buf.write_string(slice_str(markdown, cursor, markdown.length()))
  buf.to_string()
}

///|
fn sort_replacements_by_start(reps : Array[TextReplacement]) -> Unit {
  let n = reps.length()
  for i = 1; i < n; i = i + 1 {
    let key = reps[i]
    let mut j = i - 1
    while j >= 0 && reps[j].start > key.start {
      reps[j + 1] = reps[j]
      j = j - 1
    }
    reps[j + 1] = key
  }
}

///|
#export_name("hasNewUnresolvedAttachmentRef")
pub fn has_new_unresolved_attachment_ref(
  committedBody : String,
  liveBody : String,
) -> Bool {
  if !str_contains(liveBody, "](attachment:") {
    return false
  }
  let committed_unresolved : Map[String, Bool] = Map([])
  let committed_matches = find_attachment_ref_matches(committedBody)
  for i = 0; i < committed_matches.length(); i = i + 1 {
    let m = committed_matches[i]
    if !m.is_canonical {
      committed_unresolved[m.ref_id] = true
    }
  }
  let live_matches = find_attachment_ref_matches(liveBody)
  for i = 0; i < live_matches.length(); i = i + 1 {
    let m = live_matches[i]
    if !m.is_canonical && !committed_unresolved.contains(m.ref_id) {
      return true
    }
  }
  false
}

///|
#export_name("reconcileUnresolvedAttachmentRefs")
pub fn reconcile_unresolved_attachment_refs(
  baseBody : String,
  localBody : String,
  incomingBody : String,
) -> String {
  if !str_contains(localBody, "](attachment:") ||
    !str_contains(incomingBody, "](attachment:") {
    return localBody
  }
  let base_matches = find_attachment_ref_matches(baseBody)
  let base_unresolved : Map[String, Bool] = Map([])
  let base_canonical_counts : Map[String, Int] = Map([])
  for i = 0; i < base_matches.length(); i = i + 1 {
    let m = base_matches[i]
    if !m.is_canonical {
      base_unresolved[m.ref_id] = true
    } else {
      let key = m.alt + "\u{0000}" + m.ref_id
      let prev = base_canonical_counts.get(key).unwrap_or(0)
      base_canonical_counts[key] = prev + 1
    }
  }
  let new_canonical_by_alt : Map[String, Array[String]] = Map([])
  let new_canonical_cursor : Map[String, Int] = Map([])
  let new_canonical_all : Array[(String, String)] = []
  let incoming_matches = find_attachment_ref_matches(incomingBody)
  for i = 0; i < incoming_matches.length(); i = i + 1 {
    let m = incoming_matches[i]
    if !m.is_canonical {
      continue
    }
    let key = m.alt + "\u{0000}" + m.ref_id
    let existing = base_canonical_counts.get(key).unwrap_or(0)
    if existing > 0 {
      base_canonical_counts[key] = existing - 1
      continue
    }
    match new_canonical_by_alt.get(m.alt) {
      Some(q) => q.push(m.ref_id)
      None => new_canonical_by_alt[m.alt] = [m.ref_id]
    }
    new_canonical_all.push((m.alt, m.ref_id))
  }
  if new_canonical_all.length() == 0 {
    return localBody
  }
  let local_matches = find_attachment_ref_matches(localBody)
  let local_unresolved : Array[AttachmentRefMatch] = []
  for i = 0; i < local_matches.length(); i = i + 1 {
    let m = local_matches[i]
    if !m.is_canonical && !base_unresolved.contains(m.ref_id) {
      local_unresolved.push(m)
    }
  }
  if local_unresolved.length() == 0 {
    return localBody
  }
  let bound_ref : Map[String, String] = Map([])
  let replacements : Array[TextReplacement] = []
  let remaining_unresolved : Array[AttachmentRefMatch] = []
  let used_incoming : Array[Bool] = Array::make(new_canonical_all.length(), false)
  for i = 0; i < local_unresolved.length(); i = i + 1 {
    let m = local_unresolved[i]
    match bound_ref.get(m.ref_id) {
      Some(already) => {
        replacements.push({
          start: m.start,
          end: m.end,
          text: "![" + m.alt + "](attachment:" + already + ")",
        })
        continue
      }
      None => ()
    }
    let mut next_place : String? = None
    match new_canonical_by_alt.get(m.alt) {
      Some(q) => {
        let cur = new_canonical_cursor.get(m.alt).unwrap_or(0)
        if cur < q.length() {
          next_place = Some(q[cur])
          new_canonical_cursor[m.alt] = cur + 1
        }
      }
      None => ()
    }
    match next_place {
      Some(place) => {
        bound_ref[m.ref_id] = place
        for j = 0; j < new_canonical_all.length(); j = j + 1 {
          let (ealt, eref) = new_canonical_all[j]
          if !used_incoming[j] && ealt == m.alt && eref == place {
            used_incoming[j] = true
            break
          }
        }
        replacements.push({
          start: m.start,
          end: m.end,
          text: "![" + m.alt + "](attachment:" + place + ")",
        })
      }
      None => remaining_unresolved.push(m)
    }
  }
  let remaining_canonical : Array[String] = []
  for j = 0; j < new_canonical_all.length(); j = j + 1 {
    if !used_incoming[j] {
      remaining_canonical.push(new_canonical_all[j].1)
    }
  }
  let ordered_remaining_refs : Array[String] = []
  let seen_remaining : Map[String, Bool] = Map([])
  for i = 0; i < remaining_unresolved.length(); i = i + 1 {
    let ref_id = remaining_unresolved[i].ref_id
    if !seen_remaining.contains(ref_id) {
      seen_remaining[ref_id] = true
      ordered_remaining_refs.push(ref_id)
    }
  }
  if ordered_remaining_refs.length() > 0 &&
    ordered_remaining_refs.length() == remaining_canonical.length() {
    let fallback_by_ref : Map[String, String] = Map([])
    for i = 0; i < ordered_remaining_refs.length(); i = i + 1 {
      fallback_by_ref[ordered_remaining_refs[i]] = remaining_canonical[i]
    }
    for i = 0; i < remaining_unresolved.length(); i = i + 1 {
      let m = remaining_unresolved[i]
      match fallback_by_ref.get(m.ref_id) {
        Some(fp) =>
          replacements.push({
            start: m.start,
            end: m.end,
            text: "![" + m.alt + "](attachment:" + fp + ")",
          })
        None => ()
      }
    }
  }
  sort_replacements_by_start(replacements)
  apply_replacements(localBody, replacements)
}

///|
#export_name("canonicalizeAttachmentRefsByList")
pub fn canonicalize_attachment_refs_by_list(
  body : String,
  attachmentIds : FixedArray[String],
) -> String {
  if !str_contains(body, "](attachment:") || attachmentIds.length() == 0 {
    return body
  }
  let place_by_id : Map[String, String] = Map([])
  for i = 0; i < attachmentIds.length(); i = i + 1 {
    let id = attachmentIds[i]
    if id.length() > 0 &&
      !is_canonical_attachment_place(id) &&
      !place_by_id.contains(id) {
      place_by_id[id] = (i + 1).to_string()
    }
  }
  if place_by_id.is_empty() {
    return body
  }
  let replacements : Array[TextReplacement] = []
  let matches = find_attachment_ref_matches(body)
  for i = 0; i < matches.length(); i = i + 1 {
    let m = matches[i]
    if m.is_canonical {
      continue
    }
    match place_by_id.get(m.ref_id) {
      Some(place) =>
        replacements.push({
          start: m.start,
          end: m.end,
          text: "![" + m.alt + "](attachment:" + place + ")",
        })
      None => ()
    }
  }
  apply_replacements(body, replacements)
}

///|
#export_name("remapAttachmentSlotRefs")
pub fn remap_attachment_slot_refs(
  body : String,
  oldSlots : FixedArray[Int],
  newSlots : FixedArray[Int],
  start : Int,
  end : Int,
) -> String {
  let slice = slice_str(body, start, end)
  let count = if oldSlots.length() < newSlots.length() {
    oldSlots.length()
  } else {
    newSlots.length()
  }
  if !str_contains(slice, "](attachment:") || count == 0 {
    return slice
  }
  let slot_map : Map[Int, Int] = Map([])
  for i = 0; i < count; i = i + 1 {
    slot_map[oldSlots[i]] = newSlots[i]
  }
  let replacements : Array[TextReplacement] = []
  let matches = find_attachment_ref_matches(body)
  for i = 0; i < matches.length(); i = i + 1 {
    let m = matches[i]
    if !m.is_canonical || m.start < start || m.end > end {
      continue
    }
    let old_slot = parse_nonneg_int(m.ref_id)
    if old_slot < 0 {
      continue
    }
    match slot_map.get(old_slot) {
      Some(new_slot) =>
        if new_slot != old_slot {
          replacements.push({
            start: m.start - start,
            end: m.end - start,
            text: "![" + m.alt + "](attachment:" + new_slot.to_string() + ")",
          })
        }
      None => ()
    }
  }
  apply_replacements(slice, replacements)
}
