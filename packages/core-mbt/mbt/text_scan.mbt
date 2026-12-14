// Formal O(n) single-pass text scanners for Markdown collaborator fences (#126)
// and Norn request card option/answer parsing (#129-#133).
// Proved by Z3 via `moon prove` (bounds safety, strict progress, and termination).

///|
pub struct FenceLineParse {
  /// 0 = none, 1 = backtick (`), 2 = tilde (~)
  kind : Int
  marker_len : Int
  info_start : Int
  info_end : Int
  is_close_only : Bool
}

///|
pub struct FenceScanStep {
  next_open_kind : Int
  next_open_len : Int
  next_active_start : Int
  emitted_span : Bool
  span_start : Int
  span_end : Int
}

///|
pub struct SpanBounds {
  span_start : Int
  span_end : Int
}

///|
pub struct TrailingBadgeMatch {
  matched : Bool
  trimmed_end : Int
}

///|
pub struct TokenScanStep {
  found : Bool
  token_start : Int
  token_end : Int
  next_index : Int
}

///|
pub struct StoppedCommentParse {
  matched : Bool
  indent_end : Int
  body_start : Int
  body_end : Int
}

///|
pub struct MarkdownBracketSpan {
  found : Bool
  span_start : Int
  label_start : Int
  label_end : Int
  span_end : Int
}

///|
fn is_horizontal_ws_code(c : Int) -> Bool where {
  proof_ensure: res => res ==
    (
      c == 0x0009 ||
      c == 0x0020 ||
      c == 0x00A0 ||
      c == 0x1680 ||
      (c >= 0x2000 && c <= 0x200A) ||
      c == 0x202F ||
      c == 0x205F ||
      c == 0x3000
    ),
} {
  c == 0x0009 ||
  c == 0x0020 ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000
}

///|
fn is_js_ws_code(c : Int) -> Bool where {
  proof_ensure: res => !res || c != 0,
} {
  is_horizontal_ws_code(c) ||
  c == 0x000A ||
  c == 0x000B ||
  c == 0x000C ||
  c == 0x000D ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0xFEFF
}

///|
fn ascii_lower_code(c : Int) -> Int where {
  proof_ensure: res => res == c || res == c + 32,
} {
  if c >= 0x41 && c <= 0x5A {
    c + 32
  } else {
    c
  }
}

///|
fn is_norn_answer_delim(
  c : Int,
  allow_newline : Bool,
  allow_ideographic_comma : Bool,
) -> Bool where {
  proof_ensure: res => res == (
    c == 0x002C ||
    c == 0xFF0C ||
    c == 0x003B ||
    c == 0xFF1B ||
    (allow_newline && c == 0x000A) ||
    (allow_ideographic_comma && c == 0x3001)
  ),
} {
  c == 0x002C ||
  c == 0xFF0C ||
  c == 0x003B ||
  c == 0xFF1B ||
  (allow_newline && c == 0x000A) ||
  (allow_ideographic_comma && c == 0x3001)
}

///|
fn is_recommended_ascii_at(codes : FixedArray[Int], start : Int) -> Bool where {
  proof_require: start >= 0 && start + 11 <= codes.length(),
  proof_ensure: res => !res ||
    (
      (codes[start] == 0x72 || codes[start] == 0x52) &&
      (codes[start + 10] == 0x64 || codes[start + 10] == 0x44)
    ),
} {
  ascii_lower_code(codes[start]) == 0x72 &&
  ascii_lower_code(codes[start + 1]) == 0x65 &&
  ascii_lower_code(codes[start + 2]) == 0x63 &&
  ascii_lower_code(codes[start + 3]) == 0x6F &&
  ascii_lower_code(codes[start + 4]) == 0x6D &&
  ascii_lower_code(codes[start + 5]) == 0x6D &&
  ascii_lower_code(codes[start + 6]) == 0x65 &&
  ascii_lower_code(codes[start + 7]) == 0x6E &&
  ascii_lower_code(codes[start + 8]) == 0x64 &&
  ascii_lower_code(codes[start + 9]) == 0x65 &&
  ascii_lower_code(codes[start + 10]) == 0x64
}

///|
fn parse_fence_info_tail(
  codes : FixedArray[Int],
  kind : Int,
  marker_len : Int,
  after_marker : Int,
) -> FenceLineParse where {
  proof_require: kind == 1 || kind == 2,
  proof_require: marker_len >= 3,
  proof_require: after_marker >= 0 && after_marker <= codes.length(),
  proof_ensure: res => res.kind >= 0 && res.kind <= 2,
  proof_ensure: res => if res.kind == 0 {
    res.marker_len == 0 &&
    !res.is_close_only &&
    res.info_start == 0 &&
    res.info_end == 0
  } else {
    res.marker_len >= 3 &&
    res.info_start >= 0 &&
    res.info_start <= res.info_end &&
    res.info_end <= codes.length()
  },
  proof_ensure: res => if res.is_close_only {
    res.kind > 0 && res.info_start == res.info_end
  } else {
    true
  },
} {
  let len = codes.length()
  let has_backtick = if kind == 1 {
    for j = after_marker; j < len; j = j + 1 {
      if codes[j] == 0x60 {
        break true
      }
    } nobreak {
      false
    } where {
      proof_invariant: j >= after_marker && j <= len,
      proof_yield: b => b || !b,
    }
  } else {
    false
  }
  if has_backtick {
    { kind: 0, marker_len: 0, info_start: 0, info_end: 0, is_close_only: false }
  } else {
    let info_start = for j = after_marker; j < len; j = j + 1 {
      if !is_js_ws_code(codes[j]) {
        break j
      }
    } nobreak {
      j
    } where {
      proof_invariant: j >= after_marker && j <= len,
      proof_yield: r => r >= after_marker && r <= len,
    }
    if info_start >= len {
      { kind, marker_len, info_start: after_marker, info_end: after_marker, is_close_only: true }
    } else {
      let info_end = for offset = 0; offset < len - info_start; offset = offset + 1 {
        if !is_js_ws_code(codes[len - 1 - offset]) {
          break len - offset
        }
      } nobreak {
        info_start
      } where {
        proof_invariant: offset >= 0 && offset <= len - info_start,
        proof_yield: r => r >= info_start && r <= len,
      }
      { kind, marker_len, info_start, info_end, is_close_only: false }
    }
  }
}

///|
/// Single-pass O(n) Markdown fenced code block line parser (`0..=3` leading
/// whitespace, `>= 3` contiguous backticks or tildes, trimmed info slice).
/// Rejects backtick fences whose info string contains another backtick.
#export_name("markdown_parse_fence_line")
pub fn markdown_parse_fence_line(codes : FixedArray[Int]) -> FenceLineParse where {
  proof_ensure: res => res.kind >= 0 && res.kind <= 2,
  proof_ensure: res => if res.kind == 0 {
    res.marker_len == 0 &&
    !res.is_close_only &&
    res.info_start == 0 &&
    res.info_end == 0
  } else {
    res.marker_len >= 3 &&
    res.info_start >= 0 &&
    res.info_start <= res.info_end &&
    res.info_end <= codes.length()
  },
  proof_ensure: res => if res.is_close_only {
    res.kind > 0 && res.info_start == res.info_end
  } else {
    true
  },
} {
  let len = codes.length()
  let indent_limit = if len < 3 { len } else { 3 }
  let marker_start = for i = 0; i < indent_limit; i = i + 1 {
    if !is_js_ws_code(codes[i]) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= 0 && i <= indent_limit,
    proof_yield: r => r >= 0 && r <= indent_limit,
  }
  if marker_start >= len {
    { kind: 0, marker_len: 0, info_start: 0, info_end: 0, is_close_only: false }
  } else {
    let ch = codes[marker_start]
    let kind = if ch == 0x60 {
      1
    } else if ch == 0x7E {
      2
    } else {
      0
    }
    if kind == 0 {
      { kind: 0, marker_len: 0, info_start: 0, info_end: 0, is_close_only: false }
    } else {
      let after_marker = for i = marker_start; i < len; i = i + 1 {
        if codes[i] != ch {
          break i
        }
      } nobreak {
        i
      } where {
        proof_invariant: i >= marker_start && i <= len,
        proof_yield: r => r >= marker_start && r <= len,
      }
      let marker_len = after_marker - marker_start
      if marker_len < 3 {
        { kind: 0, marker_len: 0, info_start: 0, info_end: 0, is_close_only: false }
      } else {
        parse_fence_info_tail(codes, kind, marker_len, after_marker)
      }
    }
  }
}

///|
/// Pure state transition for scanning inline Collaborator fenced blocks.
/// Proves that non-collaborator fences never emit spans, and an open fence
/// closes only on a matching fence character of at least the opening length
/// with no trailing info string.
#export_name("collaborator_fence_step")
pub fn collaborator_fence_step(
  open_kind : Int,
  open_len : Int,
  active_start : Int,
  line_index : Int,
  line_kind : Int,
  line_marker_len : Int,
  line_is_close_only : Bool,
  line_is_collab_info : Bool,
) -> FenceScanStep where {
  proof_require: open_kind >= 0 && open_kind <= 2,
  proof_require: if open_kind == 0 {
    open_len == 0 && active_start == -1
  } else {
    open_len >= 3 && active_start >= -1 && active_start < line_index
  },
  proof_require: line_index >= 0,
  proof_require: line_kind >= 0 && line_kind <= 2,
  proof_require: if line_kind == 0 { line_marker_len == 0 } else { line_marker_len >= 3 },
  proof_ensure: res => res.next_open_kind >= 0 && res.next_open_kind <= 2,
  proof_ensure: res => if res.next_open_kind == 0 {
    res.next_open_len == 0 && res.next_active_start == -1
  } else {
    res.next_open_len >= 3 && res.next_active_start >= -1 && res.next_active_start <= line_index
  },
  proof_ensure: res => if res.emitted_span {
    open_kind > 0 &&
    active_start >= 0 &&
    res.span_start == active_start &&
    res.span_end == line_index &&
    res.span_start < res.span_end &&
    res.next_open_kind == 0
  } else {
    res.span_start == 0 && res.span_end == 0
  },
  proof_ensure: res => if open_kind == 0 { !res.emitted_span } else { true },
  proof_ensure: res => if active_start == -1 { !res.emitted_span } else { true },
} {
  if open_kind == 0 {
    if line_kind == 0 {
      {
        next_open_kind: 0,
        next_open_len: 0,
        next_active_start: -1,
        emitted_span: false,
        span_start: 0,
        span_end: 0,
      }
    } else {
      {
        next_open_kind: line_kind,
        next_open_len: line_marker_len,
        next_active_start: if line_is_collab_info { line_index } else { -1 },
        emitted_span: false,
        span_start: 0,
        span_end: 0,
      }
    }
  } else if line_is_close_only && line_kind == open_kind && line_marker_len >= open_len {
    if active_start >= 0 {
      {
        next_open_kind: 0,
        next_open_len: 0,
        next_active_start: -1,
        emitted_span: true,
        span_start: active_start,
        span_end: line_index,
      }
    } else {
      {
        next_open_kind: 0,
        next_open_len: 0,
        next_active_start: -1,
        emitted_span: false,
        span_start: 0,
        span_end: 0,
      }
    }
  } else {
    {
      next_open_kind: open_kind,
      next_open_len: open_len,
      next_active_start: active_start,
      emitted_span: false,
      span_start: 0,
      span_end: 0,
    }
  }
}

///|
/// Single-pass O(n) horizontal-whitespace trim bounds (`[\t\p{Zs}]`).
#export_name("trim_horizontal_ws_bounds")
pub fn trim_horizontal_ws_bounds(codes : FixedArray[Int]) -> SpanBounds where {
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= codes.length(),
} {
  let len = codes.length()
  let span_start = for i = 0; i < len; i = i + 1 {
    if !is_horizontal_ws_code(codes[i]) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
  let span_end = for offset = 0; offset < len - span_start; offset = offset + 1 {
    if !is_horizontal_ws_code(codes[len - 1 - offset]) {
      break len - offset
    }
  } nobreak {
    span_start
  } where {
    proof_invariant: offset >= 0 && offset <= len - span_start,
    proof_yield: r => r >= span_start && r <= len,
  }
  { span_start, span_end }
}

///|
/// Single-pass O(n) detector for trailing `[推荐]` / `(推荐)` / `[recommended]` / `(recommended)`
/// (ASCII case-insensitive) and preceding whitespace trim for Norn request option shorthand.
#export_name("norn_strip_trailing_recommended_end")
pub fn norn_strip_trailing_recommended_end(
  codes : FixedArray[Int],
) -> TrailingBadgeMatch where {
  proof_ensure: res => res.trimmed_end >= 0 && res.trimmed_end <= codes.length(),
  proof_ensure: res => if !res.matched {
    res.trimmed_end == codes.length()
  } else {
    res.trimmed_end < codes.length()
  },
} {
  let len = codes.length()
  let badge_start_cjk = if len >= 4 {
    let close = codes[len - 1]
    let open = codes[len - 4]
    let matched_brackets = (open == 0x5B && close == 0x5D) || (open == 0x28 && close == 0x29)
    if matched_brackets && codes[len - 3] == 0x63A8 && codes[len - 2] == 0x8350 {
      len - 4
    } else {
      -1
    }
  } else {
    -1
  }
  let badge_start = if badge_start_cjk != -1 {
    badge_start_cjk
  } else if len >= 13 {
    let close = codes[len - 1]
    let open = codes[len - 13]
    let matched_brackets = (open == 0x5B && close == 0x5D) || (open == 0x28 && close == 0x29)
    if matched_brackets && is_recommended_ascii_at(codes, len - 12) {
      len - 13
    } else {
      -1
    }
  } else {
    -1
  }
  if badge_start == -1 {
    { matched: false, trimmed_end: len }
  } else {
    let trimmed_end = for offset = 0; offset < badge_start; offset = offset + 1 {
      if !is_js_ws_code(codes[badge_start - 1 - offset]) {
        break badge_start - offset
      }
    } nobreak {
      0
    } where {
      proof_invariant: offset >= 0 && offset <= badge_start && badge_start < len,
      proof_yield: r => r >= 0 && r <= badge_start && badge_start < len,
    }
    { matched: true, trimmed_end }
  }
}

///|
/// Single-pass O(n) delimiter tokenizer for Norn multi-select answers.
/// Guarantees non-empty trimmed spans and strict forward progress (`next_index > start`).
#export_name("norn_split_next_token")
pub fn norn_split_next_token(
  codes : FixedArray[Int],
  start : Int,
  allow_newline : Bool,
  allow_ideographic_comma : Bool,
) -> TokenScanStep where {
  proof_require: start >= 0 && start <= codes.length(),
  proof_ensure: res => res.next_index >= start && res.next_index <= codes.length(),
  proof_ensure: res => if res.found {
    res.token_start >= start &&
    res.token_start < res.token_end &&
    res.token_end <= res.next_index &&
    res.next_index > start
  } else {
    res.next_index == codes.length() &&
    res.token_start == codes.length() &&
    res.token_end == codes.length()
  },
} {
  let len = codes.length()
  let token_start = for i = start; i < len; i = i + 1 {
    let c = codes[i]
    if !is_js_ws_code(c) &&
      !is_norn_answer_delim(c, allow_newline, allow_ideographic_comma) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= start && i <= len,
    proof_yield: r => r >= start && r <= len,
  }
  if token_start >= len {
    { found: false, token_start: len, token_end: len, next_index: len }
  } else {
    for j = token_start + 1, token_end = token_start + 1; j < len; {
      let c = codes[j]
      if is_norn_answer_delim(c, allow_newline, allow_ideographic_comma) {
        break { found: true, token_start, token_end, next_index: j + 1 }
      }
      let next_end = if !is_js_ws_code(c) { j + 1 } else { token_end }
      continue j + 1, next_end
    } nobreak {
      { found: true, token_start, token_end, next_index: len }
    } where {
      proof_invariant: j >= token_start + 1 && j <= len,
      proof_invariant: token_end >= token_start + 1 && token_end <= j,
      proof_yield: res => res.found &&
        res.token_start == token_start &&
        res.token_start < res.token_end &&
        res.token_end <= res.next_index &&
        res.next_index > start &&
        res.next_index <= len,
    }
  }
}

///|
fn is_ascii_letter_code(c : Int) -> Bool where {
  proof_ensure: res => res == ((c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A)),
} {
  (c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A)
}

///|
fn is_field_word_tail_code(c : Int) -> Bool where {
  proof_ensure: res => res == (
    (c >= 0x41 && c <= 0x5A) ||
    (c >= 0x61 && c <= 0x7A) ||
    (c >= 0x30 && c <= 0x39) ||
    c == 0x5F ||
    c == 0x2E ||
    c == 0x2D
  ),
} {
  is_ascii_letter_code(c) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x5F || // _
  c == 0x2E || // .
  c == 0x2D // -
}

///|
fn is_at_code(c : Int) -> Bool where {
  proof_ensure: res => res == (c == 0x40 || c == 0xFF20),
} {
  c == 0x40 || c == 0xFF20
}

///|
fn is_open_bracket_code(c : Int) -> Bool where {
  proof_ensure: res => res == (c == 0x28 || c == 0x5B || c == 0x7B),
} {
  c == 0x28 || c == 0x5B || c == 0x7B
}

///|
fn is_handoff_literal_at(codes : FixedArray[Int], start : Int) -> Bool where {
  proof_require: start >= 0 && start + 9 <= codes.length(),
  proof_ensure: res => !res || (codes[start] == 0x3A && codes[start + 8] == 0x3A),
} {
  codes[start] == 0x3A && // :
  codes[start + 1] == 0x68 && // h
  codes[start + 2] == 0x61 && // a
  codes[start + 3] == 0x6E && // n
  codes[start + 4] == 0x64 && // d
  codes[start + 5] == 0x6F && // o
  codes[start + 6] == 0x66 && // f
  codes[start + 7] == 0x66 && // f
  codes[start + 8] == 0x3A // :
}

///|
fn match_handoff_suffix_from_colon(
  codes : FixedArray[Int],
  colon_idx : Int,
) -> Bool where {
  proof_require: colon_idx >= 0 && colon_idx < codes.length(),
  proof_ensure: res => if colon_idx + 1 >= codes.length() { !res } else { true },
} {
  let len = codes.length()
  if colon_idx + 1 >= len {
    false
  } else {
    let first_digit = codes[colon_idx + 1]
    if first_digit < 0x31 || first_digit > 0x39 {
      false
    } else {
      let after_digits = for d = colon_idx + 2; d < len; d = d + 1 {
        let c = codes[d]
        if c < 0x30 || c > 0x39 {
          break d
        }
      } nobreak {
        d
      } where {
        proof_invariant: d >= colon_idx + 2 && d <= len,
        proof_yield: r => r >= colon_idx + 2 && r <= len,
      }
      if after_digits + 9 > len {
        false
      } else if !is_handoff_literal_at(codes, after_digits) {
        false
      } else {
        after_digits + 9 == len || is_at_code(codes[after_digits + 9])
      }
    }
  }
}

///|
/// Single-pass O(n) matcher for `^[\t\p{Zs}]+([A-Za-z][A-Za-z0-9_.-]*)$` (#136/#137).
/// Returns `{ span_start, span_end }` of the trailing field word, or `{ 0, 0 }` on no match.
#export_name("scan_trailing_field_prefix_word")
pub fn scan_trailing_field_prefix_word(codes : FixedArray[Int]) -> SpanBounds where {
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= codes.length(),
} {
  let len = codes.length()
  let word_start = for i = 0; i < len; i = i + 1 {
    if !is_horizontal_ws_code(codes[i]) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
  if word_start == 0 || word_start >= len {
    { span_start: 0, span_end: 0 }
  } else if !is_ascii_letter_code(codes[word_start]) {
    { span_start: 0, span_end: 0 }
  } else {
    let all_valid = for j = word_start + 1; j < len; j = j + 1 {
      if !is_field_word_tail_code(codes[j]) {
        break false
      }
    } nobreak {
      true
    } where {
      proof_invariant: j >= word_start + 1 && j <= len,
      proof_yield: b => b || !b,
    }
    if all_valid {
      { span_start: word_start, span_end: len }
    } else {
      { span_start: 0, span_end: 0 }
    }
  }
}

///|
/// Single-pass O(n) matcher for `(?:^|[\s([{])[@＠][^\s:]+:[1-9]\d*:handoff:(?:[@＠][^\s]*)?$` (#135).
#export_name("has_trailing_handoff_incomplete")
pub fn has_trailing_handoff_incomplete(codes : FixedArray[Int]) -> Bool where {
  proof_ensure: res => if codes.length() == 0 { !res } else { true },
} {
  let len = codes.length()
  if len == 0 {
    false
  } else {
    let ws_end = for offset = 0; offset < len; offset = offset + 1 {
      if is_js_ws_code(codes[len - 1 - offset]) {
        break len - offset
      }
    } nobreak {
      0
    } where {
      proof_invariant: offset >= 0 && offset <= len,
      proof_yield: r => r >= 0 && r <= len,
    }
    for i = ws_end, has_at = false, at_pos = -1; i < len; {
      let c = codes[i]
      if c == 0x3A {
        if has_at && i > at_pos + 1 && match_handoff_suffix_from_colon(codes, i) {
          break true
        } else {
          continue i + 1, false, -1
        }
      } else if !has_at &&
        is_at_code(c) &&
        (i == ws_end || is_open_bracket_code(codes[i - 1])) {
        continue i + 1, true, i
      } else {
        continue i + 1, has_at, at_pos
      }
    } nobreak {
      false
    } where {
      proof_invariant: i >= ws_end && i <= len,
      proof_yield: b => b || !b,
    }
  }
}

///|
/// Single-pass O(n) locator for trailing condition summon prefix field name
/// `(?:^|[\s([{])[@＠](<field>):(?:"(?:[^"]|"")*)?$`.
/// Returns `{ span_start, span_end }` of `<field>`, or `{ 0, 0 }` on no match.
#export_name("find_trailing_condition_summon_field")
pub fn find_trailing_condition_summon_field(
  codes : FixedArray[Int],
) -> SpanBounds where {
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= codes.length(),
} {
  let len = codes.length()
  if len < 3 {
    { span_start: 0, span_end: 0 }
  } else {
    let colon_pos = if codes[len - 1] == 0x3A {
      len - 1
    } else {
      for offset = 0, quote_run_odd = false; offset < len; {
        let idx = len - 1 - offset
        let c = codes[idx]
        if c == 0x22 {
          continue offset + 1, !quote_run_odd
        } else if quote_run_odd {
          if c == 0x3A {
            break idx
          } else {
            break -1
          }
        } else {
          continue offset + 1, false
        }
      } nobreak {
        -1
      } where {
        proof_invariant: offset >= 0 && offset <= len,
        proof_yield: r => r >= -1 && r < len,
      }
    }
    if colon_pos < 2 {
      { span_start: 0, span_end: 0 }
    } else {
      let field_start = for offset = 0; offset < colon_pos; offset = offset + 1 {
        let idx = colon_pos - 1 - offset
        if !is_field_word_tail_code(codes[idx]) {
          break idx + 1
        }
      } nobreak {
        0
      } where {
        proof_invariant: offset >= 0 && offset <= colon_pos,
        proof_yield: r => r >= 0 && r <= colon_pos,
      }
      if field_start == 0 || field_start >= colon_pos {
        { span_start: 0, span_end: 0 }
      } else if !is_at_code(codes[field_start - 1]) {
        { span_start: 0, span_end: 0 }
      } else {
        let at_idx = field_start - 1
        let boundary_ok = at_idx == 0 ||
          is_js_ws_code(codes[at_idx - 1]) ||
          is_open_bracket_code(codes[at_idx - 1])
        if boundary_ok {
          { span_start: field_start, span_end: colon_pos }
        } else {
          { span_start: 0, span_end: 0 }
        }
      }
    }
  }
}

///|
fn is_stopped_ascii_at(codes : FixedArray[Int], start : Int) -> Bool where {
  proof_require: start >= 0 && start + 7 <= codes.length(),
  proof_ensure: res => !res ||
    (
      (codes[start] == 0x73 || codes[start] == 0x53) &&
      (codes[start + 6] == 0x64 || codes[start + 6] == 0x44)
    ),
} {
  ascii_lower_code(codes[start]) == 0x73 && // s
  ascii_lower_code(codes[start + 1]) == 0x74 && // t
  ascii_lower_code(codes[start + 2]) == 0x6F && // o
  ascii_lower_code(codes[start + 3]) == 0x70 && // p
  ascii_lower_code(codes[start + 4]) == 0x70 && // p
  ascii_lower_code(codes[start + 5]) == 0x65 && // e
  ascii_lower_code(codes[start + 6]) == 0x64 // d
}

///|
/// Single-pass O(n) parser for `# stopped @agent...` placeholder lines (#138).
/// Replaces `/^(\s*)#\s*stopped\s+([@＠][^\s]+.*)$/iu` with Z3-proved bounds.
#export_name("parse_stopped_collaborator_comment")
pub fn parse_stopped_collaborator_comment(
  codes : FixedArray[Int],
) -> StoppedCommentParse where {
  proof_ensure: res => if res.matched {
    res.indent_end >= 0 &&
    res.indent_end < res.body_start &&
    res.body_start + 1 < res.body_end &&
    res.body_end <= codes.length()
  } else {
    res.indent_end == 0 && res.body_start == 0 && res.body_end == 0
  },
} {
  let len = codes.length()
  let indent_end = for i = 0; i < len; i = i + 1 {
    if !is_js_ws_code(codes[i]) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
  if indent_end >= len || codes[indent_end] != 0x23 {
    { matched: false, indent_end: 0, body_start: 0, body_end: 0 }
  } else {
    let word_start = for i = indent_end + 1; i < len; i = i + 1 {
      if !is_js_ws_code(codes[i]) {
        break i
      }
    } nobreak {
      i
    } where {
      proof_invariant: i >= indent_end + 1 && i <= len,
      proof_yield: r => r >= indent_end + 1 && r <= len,
    }
    if word_start + 7 >= len || !is_stopped_ascii_at(codes, word_start) {
      { matched: false, indent_end: 0, body_start: 0, body_end: 0 }
    } else {
      let after_word = word_start + 7
      let body_start = for i = after_word; i < len; i = i + 1 {
        if !is_js_ws_code(codes[i]) {
          break i
        }
      } nobreak {
        i
      } where {
        proof_invariant: i >= after_word && i <= len,
        proof_yield: r => r >= after_word && r <= len,
      }
      if body_start == after_word || body_start + 1 >= len {
        { matched: false, indent_end: 0, body_start: 0, body_end: 0 }
      } else if !is_at_code(codes[body_start]) || is_js_ws_code(codes[body_start + 1]) {
        { matched: false, indent_end: 0, body_start: 0, body_end: 0 }
      } else {
        let min_end = body_start + 2
        let body_end = for offset = 0; offset < len - min_end; offset = offset + 1 {
          if !is_js_ws_code(codes[len - 1 - offset]) {
            break len - offset
          }
        } nobreak {
          min_end
        } where {
          proof_invariant: offset >= 0 && offset <= len - min_end,
          proof_yield: r => r >= min_end && r <= len,
        }
        { matched: true, indent_end, body_start, body_end }
      }
    }
  }
}

///|
fn is_ascii_word_code(c : Int) -> Bool where {
  proof_ensure: res => !res || c != 0,
} {
  is_ascii_letter_code(c) || (c >= 0x30 && c <= 0x39) || c == 0x5F
}

///|
fn find_code_from(codes : FixedArray[Int], from : Int, target : Int) -> Int where {
  proof_require: from >= 0 && from <= codes.length(),
  proof_ensure: res => res == -1 || (res >= from && res < codes.length()),
} {
  let len = codes.length()
  for i = from; i < len; i = i + 1 {
    if codes[i] == target {
      break i
    }
  } nobreak {
    -1
  } where {
    proof_invariant: i >= from && i <= len,
    proof_yield: r => r == -1 || (r >= from && r < len),
  }
}

///|
fn find_bracket_prefix_from(
  codes : FixedArray[Int],
  from : Int,
  is_image : Bool,
) -> Int where {
  proof_require: from >= 0 && from <= codes.length(),
  proof_ensure: res => res == -1 ||
    (if is_image {
      res >= from && res + 1 < codes.length()
    } else {
      res >= from && res < codes.length()
    }),
} {
  let len = codes.length()
  if is_image {
    if from + 1 >= len {
      -1
    } else {
      let limit = len - 1
      for i = from; i < limit; i = i + 1 {
        if codes[i] == 0x21 && codes[i + 1] == 0x5B {
          break i
        }
      } nobreak {
        -1
      } where {
        proof_invariant: i >= from && i <= limit,
        proof_yield: r => r == -1 || (r >= from && r < limit),
      }
    }
  } else {
    find_code_from(codes, from, 0x5B)
  }
}

///|
/// Single-pass O(n) Markdown image (`![alt](url)`) / link (`[label](url)`) span finder (#124/#139).
/// Caches the nearest closing `]` and `)` so repeated unclosed `![` or `![](` sequences
/// visit each code unit O(1) times and always advance strictly (`span_end > start`).
#export_name("markdown_next_bracket_target")
pub fn markdown_next_bracket_target(
  codes : FixedArray[Int],
  start : Int,
  is_image : Bool,
  allow_empty_label : Bool,
) -> MarkdownBracketSpan where {
  proof_require: start >= 0 && start <= codes.length(),
  proof_ensure: res => if res.found {
    res.span_start >= start &&
    res.span_start < res.label_start &&
    res.label_start <= res.label_end &&
    res.label_end + 2 < res.span_end &&
    res.span_end <= codes.length() &&
    res.span_end > start
  } else {
    res.span_start == 0 &&
    res.label_start == 0 &&
    res.label_end == 0 &&
    res.span_end == 0
  },
} {
  let len = codes.length()
  let prefix_len = if is_image { 2 } else { 1 }
  for scan = start, close_b = -1, close_p = -1; scan < len; {
    let hit = find_bracket_prefix_from(codes, scan, is_image)
    if hit == -1 {
      break { found: false, span_start: 0, label_start: 0, label_end: 0, span_end: 0 }
    }
    let label_start = hit + prefix_len
    let next_b = if close_b < label_start {
      find_code_from(codes, label_start, 0x5D)
    } else {
      close_b
    }
    if next_b == -1 {
      break { found: false, span_start: 0, label_start: 0, label_end: 0, span_end: 0 }
    }
    let label_ok = allow_empty_label || next_b > label_start
    if label_ok && next_b + 1 < len && codes[next_b + 1] == 0x28 {
      let url_start = next_b + 2
      let next_p = if close_p < url_start {
        find_code_from(codes, url_start, 0x29)
      } else {
        close_p
      }
      if next_p == -1 {
        break { found: false, span_start: 0, label_start: 0, label_end: 0, span_end: 0 }
      }
      if next_p > url_start {
        break {
          found: true,
          span_start: hit,
          label_start,
          label_end: next_b,
          span_end: next_p + 1,
        }
      }
      continue label_start, next_b, next_p
    } else {
      continue label_start, next_b, close_p
    }
  } nobreak {
    { found: false, span_start: 0, label_start: 0, label_end: 0, span_end: 0 }
  } where {
    proof_invariant: scan >= start && scan <= len,
    proof_invariant: close_b == -1 || (close_b >= 0 && close_b < len),
    proof_invariant: close_p == -1 || (close_p >= 0 && close_p < len),
    proof_yield: res => if res.found {
      res.span_start >= start &&
      res.span_start < res.label_start &&
      res.label_start <= res.label_end &&
      res.label_end + 2 < res.span_end &&
      res.span_end <= len &&
      res.span_end > start
    } else {
      res.span_start == 0 &&
      res.label_start == 0 &&
      res.label_end == 0 &&
      res.span_end == 0
    },
  }
}

///|
/// Single-pass O(n) replacement for `/\bnorn\b[^\n]*\brun\b/u` in `isAutoSummonCandidateBody`.
#export_name("has_norn_run_line")
pub fn has_norn_run_line(codes : FixedArray[Int]) -> Bool where {
  proof_ensure: res => if codes.length() < 4 { !res } else { true },
} {
  let len = codes.length()
  let found = for i = 0, seen_norn = false; i < len; {
    let c = codes[i]
    if c == 0x0A {
      continue i + 1, false
    }
    let at_word_start = i == 0 || !is_ascii_word_code(codes[i - 1])
    if at_word_start &&
      !seen_norn &&
      i + 4 <= len &&
      codes[i] == 0x6E && // n
      codes[i + 1] == 0x6F && // o
      codes[i + 2] == 0x72 && // r
      codes[i + 3] == 0x6E && // n
      (i + 4 == len || !is_ascii_word_code(codes[i + 4])) {
      continue i + 1, true
    } else if at_word_start &&
      seen_norn &&
      i + 3 <= len &&
      codes[i] == 0x72 && // r
      codes[i + 1] == 0x75 && // u
      codes[i + 2] == 0x6E && // n
      (i + 3 == len || !is_ascii_word_code(codes[i + 3])) {
      break true
    } else {
      continue i + 1, seen_norn
    }
  } nobreak {
    false
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: b => b || !b,
  }
  len >= 4 && found
}

///|
fn is_hash_block_prev_code(c : Int) -> Bool where {
  proof_ensure: res => !res || c != 0,
  proof_ensure: res => !(c == 0x23 || c == 0x26 || c == 0x2F || c == 0x3A) || res,
} {
  is_ascii_word_code(c) ||
  c == 0x26 || // &
  c == 0x2F || // /
  c == 0x23 || // #
  c == 0xFF03 || // ＃
  c == 0x3A // :
}

///|
/// Single-pass O(n) check for trailing half-finished triggers on trimmed draft text:
/// - `(?:^|\s)[@＠][^\s]*$`
/// - `(?:^|[^A-Za-z0-9_&/#＃:])[#＃]$`
/// - `(?:^|\s)(?:\[\[|【【)$`
/// - `(?:^|\n)[ \t]*\/$`
#export_name("has_trailing_incomplete_trigger")
pub fn has_trailing_incomplete_trigger(codes : FixedArray[Int]) -> Bool where {
  proof_ensure: res => if codes.length() == 0 { !res } else { true },
} {
  let len = codes.length()
  if len == 0 {
    false
  } else {
    let last = codes[len - 1]
    // 1) Trailing '#' or '＃' not preceded by identifier/entity/url/hash/colon chars.
    let trailing_hash = (last == 0x23 || last == 0xFF03) &&
      (len == 1 || !is_hash_block_prev_code(codes[len - 2]))
    // 2) Trailing '[[' or '【【' preceded by start or whitespace.
    let trailing_wiki = len >= 2 &&
      ((codes[len - 2] == 0x5B && last == 0x5B) ||
        (codes[len - 2] == 0x3010 && last == 0x3010)) &&
      (len == 2 || is_js_ws_code(codes[len - 3]))
    if trailing_hash || trailing_wiki {
      true
    } else if last == 0x2F {
      // 3) Trailing '/' preceded only by ASCII space/tab back to start or '\n'.
      let slash_ok = for offset = 0; offset < len - 1; offset = offset + 1 {
        let c = codes[len - 2 - offset]
        if c == 0x0A {
          break true
        }
        if c != 0x20 && c != 0x09 {
          break false
        }
      } nobreak {
        true
      } where {
        proof_invariant: offset >= 0 && offset <= len - 1,
        proof_yield: b => b || !b,
      }
      if slash_ok {
        true
      } else {
        // Could still be `@foo/` (trailing `@[^\s]*$`), fall through to mention check.
        let tok_start = for offset = 0; offset < len; offset = offset + 1 {
          if is_js_ws_code(codes[len - 1 - offset]) {
            break len - offset
          }
        } nobreak {
          0
        } where {
          proof_invariant: offset >= 0 && offset <= len,
          proof_yield: r => r >= 0 && r <= len,
        }
        tok_start < len && is_at_code(codes[tok_start])
      }
    } else {
      // 4) Trailing `(?:^|\s)[@＠][^\s]*$`: scan back to last whitespace, check first char is `@`/`＠`.
      let tok_start = for offset = 0; offset < len; offset = offset + 1 {
        if is_js_ws_code(codes[len - 1 - offset]) {
          break len - offset
        }
      } nobreak {
        0
      } where {
        proof_invariant: offset >= 0 && offset <= len,
        proof_yield: r => r >= 0 && r <= len,
      }
      tok_start < len && is_at_code(codes[tok_start])
    }
  }
}

///|
fn matches_trailing_class(c : Int, mode : Int) -> Bool where {
  proof_ensure: res => !res || c != 0,
  proof_ensure: res => if mode == 1 {
    res == (c == 0x0020 || c == 0x0009)
  } else if mode == 2 {
    res == (c == 0x000A)
  } else {
    true
  },
} {
  if mode == 1 {
    c == 0x0020 || c == 0x0009
  } else if mode == 2 {
    c == 0x000A
  } else {
    is_js_ws_code(c)
  }
}

///|
/// Single-pass O(k) backward index stripping a trailing character class:
/// mode 0 = JS `\s`, mode 1 = ASCII `[ \t]`, mode 2 = LF `\n`.
/// Replaces unanchored `/\s+$/u`, `/\s*$/u`, `/[ \t]+$/u`, and `/\n+$/u`.
#export_name("trim_trailing_class_end_index")
pub fn trim_trailing_class_end_index(
  codes : FixedArray[Int],
  mode : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= codes.length(),
} {
  let len = codes.length()
  for offset = 0; offset < len; offset = offset + 1 {
    if !matches_trailing_class(codes[len - 1 - offset], mode) {
      break len - offset
    }
  } nobreak {
    0
  } where {
    proof_invariant: offset >= 0 && offset <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
}

///|
/// Single-pass O(k) backward index of trailing JS whitespace (replaces unanchored `/\s*$/u`).
#export_name("trim_js_ws_end_index")
pub fn trim_js_ws_end_index(codes : FixedArray[Int]) -> Int where {
  proof_ensure: res => res >= 0 && res <= codes.length(),
} {
  trim_trailing_class_end_index(codes, 0)
}

///|
/// Single-pass O(n) leading & trailing bounds excluding a single UTF-16 code unit
/// (replaces unanchored `/^-+|-+$/gu`, `/^\n+|\n+$/gu`, etc.).
#export_name("trim_outer_code_bounds")
pub fn trim_outer_code_bounds(
  codes : FixedArray[Int],
  target : Int,
) -> SpanBounds where {
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= codes.length(),
} {
  let len = codes.length()
  let span_start = for i = 0; i < len; i = i + 1 {
    if codes[i] != target {
      break i
    }
  } nobreak {
    len
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
  let span_end = for offset = 0; offset < len - span_start; offset = offset + 1 {
    if codes[len - 1 - offset] != target {
      break len - offset
    }
  } nobreak {
    span_start
  } where {
    proof_invariant: offset >= 0 && offset <= len - span_start,
    proof_yield: r => r >= span_start && r <= len,
  }
  { span_start, span_end }
}

///|
/// Single-pass O(k) trailing end index excluding up to two UTF-16 code units
/// (replaces unanchored `/-+$/gu`, `/\/+$/u`, `/[\\/]+$/u`, etc.).
#export_name("trim_trailing_codes_end_index")
pub fn trim_trailing_codes_end_index(
  codes : FixedArray[Int],
  code_a : Int,
  code_b : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= codes.length(),
} {
  let len = codes.length()
  for offset = 0; offset < len; offset = offset + 1 {
    let c = codes[len - 1 - offset]
    if c != code_a && c != code_b {
      break len - offset
    }
  } nobreak {
    0
  } where {
    proof_invariant: offset >= 0 && offset <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
}
