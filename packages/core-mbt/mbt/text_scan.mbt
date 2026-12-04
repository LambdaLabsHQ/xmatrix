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
fn is_horizontal_ws_code(c : Int) -> Bool where {
  proof_ensure: res => res || !res,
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
  proof_ensure: res => res || !res,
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
  proof_ensure: res => res || !res,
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
  proof_ensure: res => res || !res,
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
