///| Pure landed-invocation span selection and deletion helpers.

///|
pub fn selection_enters_invocation_span(
  selFrom : Int,
  selTo : Int,
  from : Int,
  to : Int,
) -> Bool {
  if selFrom != selTo {
    return selFrom < to && selTo > from
  }
  selFrom > from && selFrom < to
}

///|
pub fn step_into_invocation_span(
  starts : FixedArray[Int],
  ends : FixedArray[Int],
  caretPos : Int,
  directionLeft : Bool,
) -> Int? {
  for i = 0; i < starts.length(); i = i + 1 {
    let from = starts[i]
    let to = ends[i]
    if to - from <= 1 {
      continue
    }
    if directionLeft && to == caretPos {
      return Some(to - 1)
    }
    if !directionLeft && from == caretPos {
      return Some(from + 1)
    }
  }
  None
}

///|
pub fn adjacent_invocation_span_index(
  starts : FixedArray[Int],
  ends : FixedArray[Int],
  caretPos : Int,
  directionBackward : Bool,
) -> Int? {
  for i = 0; i < starts.length(); i = i + 1 {
    let from = starts[i]
    let to = ends[i]
    if to <= from {
      continue
    }
    if directionBackward && to == caretPos {
      return Some(i)
    }
    if !directionBackward && from == caretPos {
      return Some(i)
    }
  }
  None
}

///|
fn pem_is_closing_punct(cu : Int) -> Bool {
  cu == 44 ||
  cu == 46 ||
  cu == 59 ||
  cu == 58 ||
  cu == 33 ||
  cu == 63 ||
  cu == 41 ||
  cu == 0x3002 ||
  cu == 0xFF0C ||
  cu == 0xFF1B ||
  cu == 0xFF1A ||
  cu == 0xFF01 ||
  cu == 0xFF1F
}

///|
pub fn remove_declaration_from_markdown(
  body : String,
  declarationText : String,
) -> String {
  let needle = pem_trim(declarationText)
  if needle.length() == 0 {
    return body
  }
  let idx = pem_index_of(body, needle, 0)
  if idx < 0 {
    return body
  }
  let start = idx
  let end = idx + needle.length()
  let lineStart = pem_last_index_of(body, "\n", start - 1) + 1
  let nextNewline = pem_index_of(body, "\n", end)
  let lineEnd = if nextNewline < 0 { body.length() } else { nextNewline }
  let beforeOnLine = body.unsafe_substring(start=lineStart, end=start)
  let afterOnLine = body.unsafe_substring(start=end, end=lineEnd)
  if pem_trim(beforeOnLine).length() == 0 &&
    pem_trim(afterOnLine).length() == 0 {
    let before = body.unsafe_substring(start=0, end=lineStart)
    let after = if nextNewline < 0 {
      ""
    } else {
      body.unsafe_substring(start=nextNewline + 1, end=body.length())
    }
    if before.length() == 0 {
      let mut i = 0
      while i < after.length() && after.code_unit_at(i).to_int() == 10 {
        i += 1
      }
      return after.unsafe_substring(start=i, end=after.length())
    }
    if after.length() == 0 {
      let mut hi = before.length()
      while hi > 0 && before.code_unit_at(hi - 1).to_int() == 10 {
        hi -= 1
      }
      return before.unsafe_substring(start=0, end=hi)
    }
    return before + after
  }
  let mut removeFrom = start
  let mut removeTo = end
  let hasBefore = start > lineStart
  let beforeCu = if hasBefore {
    body.code_unit_at(start - 1).to_int()
  } else {
    -1
  }
  let hasAfter = end < lineEnd
  let afterCu = if hasAfter { body.code_unit_at(end).to_int() } else { -1 }
  if afterCu == 32 && (!hasBefore || beforeCu == 32) {
    removeTo = end + 1
  } else if beforeCu == 32 &&
    (!hasAfter || pem_is_closing_punct(afterCu)) {
    removeFrom = start - 1
  }
  body.unsafe_substring(start=0, end=removeFrom) +
  body.unsafe_substring(start=removeTo, end=body.length())
}
