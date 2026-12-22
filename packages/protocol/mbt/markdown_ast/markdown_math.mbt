///|
let math_code_null : Int = -999

///|
let math_code_dollar : Int = 36

///|
let math_code_backtick : Int = 96

///|
let math_code_backslash : Int = 92

///|
let math_code_space : Int = 32

///|
let math_code_tab : Int = -1

///|
let math_code_virtual_space : Int = -2

///|
let math_code_cr : Int = -3

///|
let math_code_lf : Int = -4

///|
let math_code_crlf : Int = -5

// Op codes:
// 1..11 => enter(token[op - 1])
// 101..111 => exit(token[op - 101])
// 200 => consume(code)
// Token indices:
// 1: mathFlow, 2: mathFlowFence, 3: mathFlowFenceSequence, 4: whitespace,
// 5: mathFlowValue, 6: mathFlowContentBreak, 7: lineEnding, 8: linePrefix,
// 9: mathText, 10: mathTextSequence, 11: mathTextData

///|
let op_enter_math_flow : Int = 1

///|
let op_enter_math_flow_fence : Int = 2

///|
let op_enter_math_flow_fence_seq : Int = 3

///|
let op_enter_whitespace : Int = 4

///|
let op_enter_math_flow_value : Int = 5

///|
let op_enter_math_flow_content_break : Int = 6

///|
let op_enter_line_ending : Int = 7

///|
let op_enter_line_prefix : Int = 8

///|
let op_enter_math_text : Int = 9

///|
let op_enter_math_text_seq : Int = 10

///|
let op_enter_math_text_data : Int = 11

///|
let op_exit_math_flow : Int = 101

///|
let op_exit_math_flow_fence : Int = 102

///|
let op_exit_math_flow_fence_seq : Int = 103

///|
let op_exit_whitespace : Int = 104

///|
let op_exit_math_flow_value : Int = 105

///|
let op_exit_math_flow_content_break : Int = 106

///|
let op_exit_line_ending : Int = 107

///|
let op_exit_line_prefix : Int = 108

///|
let op_exit_math_text : Int = 109

///|
let op_exit_math_text_seq : Int = 110

///|
let op_exit_math_text_data : Int = 111

///|
let op_consume : Int = 200

// Outcomes: 0=NEXT, 1=OK, 2=NOK, 3=CHECK_NON_LAZY, 4=ATTEMPT_CLOSE_FENCE

///|
let outcome_next : Int = 0

///|
let outcome_ok : Int = 1

///|
let outcome_nok : Int = 2

///|
let outcome_check_non_lazy : Int = 3

///|
let outcome_attempt_close_fence : Int = 4

///|
fn math_is_space(code : Int) -> Bool {
  code == math_code_space ||
  code == math_code_tab ||
  code == math_code_virtual_space
}

///|
fn math_is_line_ending(code : Int) -> Bool {
  code == math_code_cr || code == math_code_lf || code == math_code_crlf
}

///|
fn math_is_whitespace(code : Int) -> Bool {
  math_is_space(code) || math_is_line_ending(code)
}

///|
fn math_is_opening_punct(code : Int) -> Bool {
  code == 40 ||
  code == 91 ||
  code == 0xFF08 ||
  code == 0xFF3B ||
  code == 0x3010 ||
  code == 0x300C ||
  code == 0x300E ||
  code == 0x201C ||
  code == 0x2018
}

///|
pub(all) struct MathTokenState {
  mut phase : Int
  mut alt_phase : Int
  mut is_interrupt : Bool
  mut count : Int
  mut has_non_space : Bool
  mut prev_code : Int
  mut backslash_run : Int
  mut pending_blank_line : Bool
  mut indent : Int
  mut next_after_space : Int
  ops : FixedArray[Int]
  mut op_count : Int
}

///|
fn push_op(st : MathTokenState, op : Int) -> Unit {
  st.ops[st.op_count] = op
  st.op_count = st.op_count + 1
}

///|
#export_name("mathFlowInit")
pub fn math_flow_init(is_interrupt : Bool) -> MathTokenState {
  {
    phase: 0,
    alt_phase: 0,
    is_interrupt,
    count: 0,
    has_non_space: false,
    prev_code: math_code_null,
    backslash_run: 0,
    pending_blank_line: false,
    indent: 0,
    next_after_space: 0,
    ops: FixedArray::make(8, 0),
    op_count: 0,
  }
}

///|
#export_name("mathFlowStep")
pub fn math_flow_step(st : MathTokenState, code : Int) -> Int {
  st.op_count = 0
  while true {
    match st.phase {
      0 => {
        if code != math_code_dollar {
          return outcome_nok
        }
        push_op(st, op_enter_math_flow)
        push_op(st, op_enter_math_flow_fence)
        push_op(st, op_enter_math_flow_fence_seq)
        push_op(st, op_consume)
        st.count = 1
        st.phase = 1
        return outcome_next
      }
      1 => {
        if code == math_code_dollar {
          st.count = st.count + 1
          if st.count > 2 {
            return outcome_nok
          }
          push_op(st, op_consume)
          return outcome_next
        }
        push_op(st, op_exit_math_flow_fence_seq)
        if st.count != 2 {
          return outcome_nok
        }
        st.next_after_space = 3
        st.phase = 2
      }
      2 => {
        if !math_is_space(code) {
          st.phase = st.next_after_space
        } else {
          push_op(st, op_enter_whitespace)
          push_op(st, op_consume)
          st.phase = 10
          return outcome_next
        }
      }
      10 => {
        if math_is_space(code) {
          push_op(st, op_consume)
          return outcome_next
        }
        push_op(st, op_exit_whitespace)
        st.phase = st.next_after_space
      }
      3 => {
        if math_is_line_ending(code) {
          push_op(st, op_exit_math_flow_fence)
          if st.is_interrupt {
            return outcome_nok
          }
          st.phase = 7
          return outcome_check_non_lazy
        }
        if code == math_code_null {
          return outcome_nok
        }
        push_op(st, op_exit_math_flow_fence)
        push_op(st, op_enter_math_flow_value)
        st.phase = 4
      }
      4 => {
        if code == math_code_null || math_is_line_ending(code) {
          return outcome_nok
        }
        if code == math_code_dollar && st.backslash_run % 2 == 0 {
          if !st.has_non_space {
            return outcome_nok
          }
          push_op(st, op_exit_math_flow_value)
          push_op(st, op_enter_math_flow_fence)
          push_op(st, op_enter_math_flow_fence_seq)
          push_op(st, op_consume)
          st.phase = 5
          return outcome_next
        }
        if !math_is_space(code) {
          st.has_non_space = true
        }
        st.backslash_run = if code == math_code_backslash {
          st.backslash_run + 1
        } else {
          0
        }
        push_op(st, op_consume)
        return outcome_next
      }
      5 => {
        if code != math_code_dollar {
          return outcome_nok
        }
        push_op(st, op_consume)
        push_op(st, op_exit_math_flow_fence_seq)
        st.next_after_space = 6
        st.phase = 2
        return outcome_next
      }
      6 => {
        if code == math_code_null || math_is_line_ending(code) {
          push_op(st, op_exit_math_flow_fence)
          push_op(st, op_exit_math_flow)
          return outcome_ok
        }
        return outcome_nok
      }
      7 => {
        st.phase = 11
        st.alt_phase = 8
        return outcome_attempt_close_fence
      }
      8 => {
        if code == math_code_null {
          return outcome_nok
        }
        push_op(st, op_enter_math_flow_content_break)
        push_op(st, op_enter_line_ending)
        push_op(st, op_consume)
        push_op(st, op_exit_line_ending)
        push_op(st, op_exit_math_flow_content_break)
        st.phase = 9
        return outcome_next
      }
      9 => {
        if code == math_code_null {
          return outcome_nok
        }
        if math_is_line_ending(code) {
          st.phase = 7
          return outcome_check_non_lazy
        }
        push_op(st, op_enter_math_flow_value)
        push_op(st, op_consume)
        st.phase = 12
        return outcome_next
      }
      12 => {
        if code == math_code_null {
          return outcome_nok
        }
        if math_is_line_ending(code) {
          push_op(st, op_exit_math_flow_value)
          st.phase = 7
          return outcome_check_non_lazy
        }
        push_op(st, op_consume)
        return outcome_next
      }
      11 => {
        push_op(st, op_exit_math_flow)
        return outcome_ok
      }
      _ => return outcome_nok
    }
  } nobreak { outcome_nok }
}

///|
#export_name("mathCloseFenceInit")
pub fn math_close_fence_init() -> MathTokenState {
  math_flow_init(false)
}

///|
#export_name("mathCloseFenceStep")
pub fn math_close_fence_step(st : MathTokenState, code : Int) -> Int {
  st.op_count = 0
  while true {
    match st.phase {
      0 => {
        if !math_is_line_ending(code) {
          return outcome_nok
        }
        push_op(st, op_enter_line_ending)
        push_op(st, op_consume)
        push_op(st, op_exit_line_ending)
        st.phase = 1
        return outcome_next
      }
      1 => {
        if math_is_space(code) && st.indent < 3 {
          if st.indent == 0 {
            push_op(st, op_enter_line_prefix)
          }
          st.indent = st.indent + 1
          push_op(st, op_consume)
          return outcome_next
        }
        if st.indent > 0 {
          push_op(st, op_exit_line_prefix)
        }
        if code != math_code_dollar {
          return outcome_nok
        }
        push_op(st, op_enter_math_flow_fence)
        push_op(st, op_enter_math_flow_fence_seq)
        push_op(st, op_consume)
        st.count = 1
        st.phase = 2
        return outcome_next
      }
      2 => {
        if code == math_code_dollar {
          st.count = st.count + 1
          if st.count > 2 {
            return outcome_nok
          }
          push_op(st, op_consume)
          return outcome_next
        }
        push_op(st, op_exit_math_flow_fence_seq)
        if st.count != 2 {
          return outcome_nok
        }
        st.next_after_space = 4
        st.phase = 3
      }
      3 => {
        if !math_is_space(code) {
          st.phase = st.next_after_space
        } else {
          push_op(st, op_enter_whitespace)
          push_op(st, op_consume)
          st.phase = 5
          return outcome_next
        }
      }
      5 => {
        if math_is_space(code) {
          push_op(st, op_consume)
          return outcome_next
        }
        push_op(st, op_exit_whitespace)
        st.phase = st.next_after_space
      }
      4 => {
        if code == math_code_null || math_is_line_ending(code) {
          push_op(st, op_exit_math_flow_fence)
          return outcome_ok
        }
        return outcome_nok
      }
      _ => return outcome_nok
    }
  } nobreak { outcome_nok }
}

///|
#export_name("mathTextPrevious")
pub fn math_text_previous(code : Int) -> Bool {
  if code == math_code_dollar {
    return false
  }
  if code != math_code_null && is_ascii_digit(code) {
    return false
  }
  true
}

///|
#export_name("mathTextInit")
pub fn math_text_init() -> MathTokenState {
  math_flow_init(false)
}

///|
#export_name("mathTextStep")
pub fn math_text_step(st : MathTokenState, code : Int) -> Int {
  st.op_count = 0
  while true {
    match st.phase {
      0 => {
        if code != math_code_dollar {
          return outcome_nok
        }
        push_op(st, op_enter_math_text)
        push_op(st, op_enter_math_text_seq)
        push_op(st, op_consume)
        st.count = 1
        st.phase = 1
        return outcome_next
      }
      1 => {
        if code == math_code_dollar {
          st.count = st.count + 1
          if st.count > 2 {
            return outcome_nok
          }
          push_op(st, op_consume)
          return outcome_next
        }
        push_op(st, op_exit_math_text_seq)
        if code == math_code_null {
          return outcome_nok
        }
        if st.count == 1 && math_is_whitespace(code) {
          return outcome_nok
        }
        push_op(st, op_enter_math_text_data)
        st.phase = 2
      }
      2 => {
        if code == math_code_null {
          return outcome_nok
        }
        if math_is_line_ending(code) {
          if st.pending_blank_line {
            return outcome_nok
          }
          st.pending_blank_line = true
          st.prev_code = code
          st.backslash_run = 0
          push_op(st, op_exit_math_text_data)
          push_op(st, op_enter_line_ending)
          push_op(st, op_consume)
          push_op(st, op_exit_line_ending)
          st.phase = 3
          return outcome_next
        }
        if st.count == 1 &&
          code == math_code_backtick &&
          st.backslash_run % 2 == 0 {
          return outcome_nok
        }
        if code == math_code_dollar && st.backslash_run % 2 == 0 {
          if st.count == 1 {
            if !st.has_non_space ||
              math_is_whitespace(st.prev_code) ||
              (
                st.prev_code != math_code_null &&
                math_is_opening_punct(st.prev_code)
              ) {
              return outcome_nok
            }
            push_op(st, op_exit_math_text_data)
            push_op(st, op_enter_math_text_seq)
            push_op(st, op_consume)
            push_op(st, op_exit_math_text_seq)
            push_op(st, op_exit_math_text)
            st.phase = 4
            return outcome_next
          }
          if !st.has_non_space {
            return outcome_nok
          }
          push_op(st, op_exit_math_text_data)
          push_op(st, op_enter_math_text_seq)
          push_op(st, op_consume)
          st.phase = 5
          return outcome_next
        }
        if !math_is_space(code) {
          st.has_non_space = true
          st.pending_blank_line = false
        }
        st.prev_code = code
        st.backslash_run = if code == math_code_backslash {
          st.backslash_run + 1
        } else {
          0
        }
        push_op(st, op_consume)
        return outcome_next
      }
      3 => {
        if code == math_code_null || math_is_line_ending(code) {
          return outcome_nok
        }
        if math_is_space(code) {
          st.prev_code = code
          push_op(st, op_enter_math_text_data)
          push_op(st, op_consume)
          st.phase = 2
          return outcome_next
        }
        push_op(st, op_enter_math_text_data)
        st.phase = 2
      }
      4 => {
        if code == math_code_dollar ||
          (code != math_code_null && is_ascii_digit(code)) {
          return outcome_nok
        }
        return outcome_ok
      }
      5 => {
        if code != math_code_dollar {
          return outcome_nok
        }
        push_op(st, op_consume)
        push_op(st, op_exit_math_text_seq)
        push_op(st, op_exit_math_text)
        st.phase = 6
        return outcome_next
      }
      6 => {
        if code == math_code_dollar {
          return outcome_nok
        }
        return outcome_ok
      }
      _ => return outcome_nok
    }
  } nobreak { outcome_nok }
}

///|
pub(all) struct MathFlowFinalized {
  tex : String
  raw : String
}

///|
#export_name("finalizeMathFlow")
pub fn finalize_math_flow(
  parts : FixedArray[String],
  is_multi_line : Bool,
) -> MathFlowFinalized {
  let sb = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    sb.write_string(parts[i])
  }
  let full = sb.to_string()
  let joined = if full.length() > 0 &&
    full.code_unit_at(full.length() - 1).to_int() == 10 {
    full.unsafe_substring(start=0, end=full.length() - 1)
  } else {
    full
  }
  let tex = trim_js_ws(joined)
  let has_newline = index_of_code_unit(tex, 10, 0) >= 0
  let raw = if is_multi_line || has_newline {
    "$$\n" + joined + "\n$$"
  } else {
    "$$" + joined + "$$"
  }
  { tex, raw }
}

///|
#export_name("standaloneDisplayMathTex")
pub fn standalone_display_math_tex(raw : String, value : String) -> String? {
  if !starts_with_at(raw, 0, "$$") || !ends_with_str(raw, "$$") {
    return None
  }
  let tex = trim_js_ws(value)
  if tex.length() == 0 {
    None
  } else {
    Some(tex)
  }
}

///|
pub(all) struct RawParsedMath {
  tex : String
  display_mode : Bool
  raw : String
}

///|
#export_name("parseMathMarkdownSource")
pub fn parse_math_markdown_source(
  source : String,
  block_context : Bool,
) -> RawParsedMath? {
  if source.length() == 0 {
    return None
  }
  if block_context {
    let trimmed = trim_js_ws(source)
    if !starts_with_at(trimmed, 0, "$$") ||
      !ends_with_str(trimmed, "$$") ||
      trimmed.length() <= 4 {
      return None
    }
    if starts_with_at(trimmed, 0, "$$$") || ends_with_str(trimmed, "$$$") {
      return None
    }
    let inner = trim_js_ws(
      trimmed.unsafe_substring(start=2, end=trimmed.length() - 2),
    )
    if inner.length() == 0 {
      return None
    }
    return Some({ tex: inner, display_mode: true, raw: source })
  }
  if starts_with_at(source, 0, "$$") &&
    ends_with_str(source, "$$") &&
    source.length() > 4 {
    if starts_with_at(source, 0, "$$$") || ends_with_str(source, "$$$") {
      return None
    }
    let inner = trim_js_ws(
      source.unsafe_substring(start=2, end=source.length() - 2),
    )
    if inner.length() == 0 {
      return None
    }
    return Some({ tex: inner, display_mode: false, raw: source })
  }
  if starts_with_at(source, 0, "$") &&
    ends_with_str(source, "$") &&
    source.length() > 2 &&
    !starts_with_at(source, 0, "$$") {
    let inner = source.unsafe_substring(start=1, end=source.length() - 1)
    if is_blank(inner) {
      return None
    }
    return Some({ tex: inner, display_mode: false, raw: source })
  }
  None
}
