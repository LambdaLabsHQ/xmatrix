///| Pure parsers and safe recursive-descent arithmetic evaluator for public Page/Flow interactive blocks.

///|
let max_compare_rows : Int = 100

///|
let max_compare_cols : Int = 12

///|
let max_checklist_items : Int = 50

///|
let max_calc_inputs : Int = 12

///|
let max_calc_outputs : Int = 8

///|
let max_faq_items : Int = 30

///|
let max_poll_options : Int = 8

///|
let max_expr_tokens : Int = 128

///|
pub(all) struct MbtCompareBlockData {
  title : String?
  headers : FixedArray[String]
  rows : FixedArray[FixedArray[String]]
}

///|
pub(all) struct MbtChecklistItemData {
  text : String
  checked : Bool
}

///|
pub(all) struct MbtChecklistBlockData {
  title : String?
  items : FixedArray[MbtChecklistItemData]
}

///|
pub(all) struct MbtCalcVar {
  name : String
  value : Double
}

///|
pub(all) struct MbtCalcEvalResult {
  ok : Bool
  value : Double
}

///|
pub(all) struct MbtCalcInputDef {
  name : String
  label : String
  defaultValue : Double
  min : Double
  max : Double
  step : Double
}

///|
pub(all) struct MbtCalcOutputDef {
  name : String
  label : String
  expr : String
  unit : String?
}

///|
pub(all) struct MbtCalcBlockData {
  title : String?
  inputs : FixedArray[MbtCalcInputDef]
  outputs : FixedArray[MbtCalcOutputDef]
}

///|
pub(all) struct MbtFaqItemData {
  question : String
  answer : String
}

///|
pub(all) struct MbtFaqBlockData {
  title : String?
  items : FixedArray[MbtFaqItemData]
}

///|
pub(all) struct MbtPollBlockData {
  id : String
  question : String
  options : FixedArray[String]
}

///|
fn extract_colon_header_value(line : String, key_lower : String) -> String? {
  if !starts_with_ci(line, key_lower) {
    return None
  }
  let mut i = key_lower.length()
  let len = line.length()
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i >= len || line.code_unit_at(i) != 58 {
    return None
  }
  Some(trim_str(line.unsafe_substring(start=i + 1, end=len)))
}

///|
fn split_table_row(line : String) -> Array[String] {
  let mut trimmed = trim_str(line)
  if starts_with_str(trimmed, "|") {
    trimmed = trimmed.unsafe_substring(start=1, end=trimmed.length())
  }
  if ends_with_str(trimmed, "|") {
    trimmed = trimmed.unsafe_substring(start=0, end=trimmed.length() - 1)
  }
  let cells : Array[String] = []
  let len = trimmed.length()
  let mut start = 0
  for i in 0..<len {
    if trimmed.code_unit_at(i) == 124 {
      cells.push(trim_str(trimmed.unsafe_substring(start~, end=i)))
      start = i + 1
    }
  }
  cells.push(trim_str(trimmed.unsafe_substring(start~, end=len)))
  cells
}

///|
fn is_separator_cell(cell : String) -> Bool {
  let t = trim_str(cell)
  let len = t.length()
  if len < 2 {
    return false
  }
  let mut start = 0
  let mut end = len
  if t.code_unit_at(start) == 58 {
    start += 1
  }
  if end > start && t.code_unit_at(end - 1) == 58 {
    end -= 1
  }
  if end - start < 2 {
    return false
  }
  for i in start..<end {
    if t.code_unit_at(i) != 45 {
      return false
    }
  }
  true
}

///|
fn is_separator_row(cells : Array[String]) -> Bool {
  if cells.length() == 0 {
    return false
  }
  for cell in cells {
    if !is_separator_cell(cell) {
      return false
    }
  }
  true
}

///|
fn trim_non_empty_lines(raw : String) -> Array[String] {
  let out : Array[String] = []
  for line in split_lines_crlf(raw) {
    let t = trim_str(line)
    if t.length() > 0 {
      out.push(t)
    }
  }
  out
}

///|
#export_name("parseCompareBlock")
pub fn parse_compare_block(raw : String) -> MbtCompareBlockData? {
  let lines = trim_non_empty_lines(raw)
  let mut title : String? = None
  let table_lines : Array[String] = []
  for line in lines {
    if table_lines.length() == 0 && title is None {
      match extract_colon_header_value(line, "title") {
        Some(v) => {
          title = if v.length() > 0 { Some(v) } else { None }
          continue
        }
        None => ()
      }
    }
    if index_of_char_from(line, 124, 0) >= 0 {
      table_lines.push(line)
    }
  }
  if table_lines.length() < 2 {
    return None
  }
  let raw_headers = split_table_row(table_lines[0])
  let col_count = if raw_headers.length() < max_compare_cols {
    raw_headers.length()
  } else {
    max_compare_cols
  }
  if col_count < 2 {
    return None
  }
  let headers : Array[String] = []
  let mut any_non_empty = false
  for i in 0..<col_count {
    let h = raw_headers[i]
    if h.length() > 0 {
      any_non_empty = true
    }
    headers.push(h)
  }
  if !any_non_empty {
    return None
  }
  let second = split_table_row(table_lines[1])
  let start_idx = if is_separator_row(second) { 2 } else { 1 }
  let rows : Array[FixedArray[String]] = []
  for i in start_idx..<table_lines.length() {
    if rows.length() >= max_compare_rows {
      break
    }
    let raw_cells = split_table_row(table_lines[i])
    let take_len = if raw_cells.length() < col_count {
      raw_cells.length()
    } else {
      col_count
    }
    let cells : Array[String] = []
    for k in 0..<take_len {
      cells.push(raw_cells[k])
    }
    if cells.length() == 0 || is_separator_row(cells) {
      continue
    }
    while cells.length() < col_count {
      cells.push("")
    }
    rows.push(FixedArray::from_array(cells))
  }
  if rows.length() == 0 {
    return None
  }
  Some({
    title,
    headers: FixedArray::from_array(headers),
    rows: FixedArray::from_array(rows),
  })
}

///|
/// Strips a leading bullet marker (`- `, `* `, or `1. `) and returns the remainder after spaces.
fn strip_list_bullet_prefix(line : String) -> String? {
  let len = line.length()
  if len < 3 {
    return None
  }
  let first = line.code_unit_at(0)
  let mut i = 0
  if first == 45 || first == 42 {
    i = 1
  } else if is_ascii_digit(first) {
    while i < len && is_ascii_digit(line.code_unit_at(i)) {
      i += 1
    }
    if i >= len || line.code_unit_at(i) != 46 {
      return None
    }
    i += 1
  } else {
    return None
  }
  let ws_start = i
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i == ws_start || i >= len {
    return None
  }
  Some(line.unsafe_substring(start=i, end=len))
}

///|
#export_name("parseChecklistBlock")
pub fn parse_checklist_block(raw : String) -> MbtChecklistBlockData? {
  let lines = trim_non_empty_lines(raw)
  let mut title : String? = None
  let items : Array[MbtChecklistItemData] = []
  for line in lines {
    if items.length() == 0 && title is None {
      match extract_colon_header_value(line, "title") {
        Some(v) => {
          title = if v.length() > 0 { Some(v) } else { None }
          continue
        }
        None => ()
      }
    }
    if items.length() >= max_checklist_items {
      continue
    }
    match strip_list_bullet_prefix(line) {
      Some(rest) => {
        if rest.length() >= 4 &&
          rest.code_unit_at(0) == 91 &&
          rest.code_unit_at(2) == 93 &&
          is_ws_code(rest.code_unit_at(3)) {
          let mark = rest.code_unit_at(1)
          if mark == 32 || mark == 120 || mark == 88 {
            let mut text_start = 3
            while text_start < rest.length() &&
              is_ws_code(rest.code_unit_at(text_start)) {
              text_start += 1
            }
            if text_start < rest.length() {
              let text = trim_str(
                rest.unsafe_substring(start=text_start, end=rest.length()),
              )
              if text.length() > 0 {
                items.push({ text, checked: mark == 120 || mark == 88 })
              }
            }
          }
        }
      }
      None => ()
    }
  }
  if items.length() == 0 {
    return None
  }
  Some({ title, items: FixedArray::from_array(items) })
}

///|
priv enum CalcToken {
  Num(Double)
  Ident(String)
  Plus
  Minus
  Mul
  Div
  LParen
  RParen
}

///|
fn tokenize_formula(expr : String) -> Array[CalcToken]? {
  let tokens : Array[CalcToken] = []
  let len = expr.length()
  let mut i = 0
  while i < len {
    if tokens.length() >= max_expr_tokens {
      return None
    }
    let ch = expr.code_unit_at(i)
    if is_ws_code(ch) {
      i += 1
      continue
    }
    if ch == 43 {
      tokens.push(CalcToken::Plus)
      i += 1
      continue
    }
    if ch == 45 {
      tokens.push(CalcToken::Minus)
      i += 1
      continue
    }
    if ch == 42 {
      tokens.push(CalcToken::Mul)
      i += 1
      continue
    }
    if ch == 47 {
      tokens.push(CalcToken::Div)
      i += 1
      continue
    }
    if ch == 40 {
      tokens.push(CalcToken::LParen)
      i += 1
      continue
    }
    if ch == 41 {
      tokens.push(CalcToken::RParen)
      i += 1
      continue
    }
    if is_ascii_digit(ch) || ch == 46 {
      let mut end = i
      while end < len &&
        (is_ascii_digit(expr.code_unit_at(end)) || expr.code_unit_at(end) == 46) {
        end += 1
      }
      let (ok, num) = parse_decimal_strict(expr.unsafe_substring(start=i, end~))
      if !ok {
        return None
      }
      tokens.push(CalcToken::Num(num))
      i = end
      continue
    }
    if is_ident_start(ch) {
      let mut end = i
      while end < len && is_ident_char(expr.code_unit_at(end)) {
        end += 1
      }
      tokens.push(CalcToken::Ident(expr.unsafe_substring(start=i, end~)))
      i = end
      continue
    }
    return None
  }
  if tokens.length() > 0 {
    Some(tokens)
  } else {
    None
  }
}

///|
priv struct CalcParser {
  tokens : Array[CalcToken]
  vars : Map[String, Double]
  mut pos : Int
}

///|
fn parse_calc_expr(p : CalcParser) -> Double? {
  let mut left = match parse_calc_term(p) {
    Some(v) => v
    None => return None
  }
  while p.pos < p.tokens.length() {
    match p.tokens[p.pos] {
      CalcToken::Plus => {
        p.pos += 1
        match parse_calc_term(p) {
          Some(right) => {
            left = left + right
            if !is_finite_double(left) {
              return None
            }
          }
          None => return None
        }
      }
      CalcToken::Minus => {
        p.pos += 1
        match parse_calc_term(p) {
          Some(right) => {
            left = left - right
            if !is_finite_double(left) {
              return None
            }
          }
          None => return None
        }
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn parse_calc_term(p : CalcParser) -> Double? {
  let mut left = match parse_calc_unary(p) {
    Some(v) => v
    None => return None
  }
  while p.pos < p.tokens.length() {
    match p.tokens[p.pos] {
      CalcToken::Mul => {
        p.pos += 1
        match parse_calc_unary(p) {
          Some(right) => {
            left = left * right
            if !is_finite_double(left) {
              return None
            }
          }
          None => return None
        }
      }
      CalcToken::Div => {
        p.pos += 1
        match parse_calc_unary(p) {
          Some(right) => {
            if right == 0.0 {
              return None
            }
            left = left / right
            if !is_finite_double(left) {
              return None
            }
          }
          None => return None
        }
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn parse_calc_unary(p : CalcParser) -> Double? {
  if p.pos < p.tokens.length() {
    match p.tokens[p.pos] {
      CalcToken::Plus => {
        p.pos += 1
        return parse_calc_unary(p)
      }
      CalcToken::Minus => {
        p.pos += 1
        return match parse_calc_unary(p) {
          Some(inner) => Some(-inner)
          None => None
        }
      }
      _ => ()
    }
  }
  parse_calc_primary(p)
}

///|
fn parse_calc_primary(p : CalcParser) -> Double? {
  if p.pos >= p.tokens.length() {
    return None
  }
  match p.tokens[p.pos] {
    CalcToken::Num(v) => {
      p.pos += 1
      Some(v)
    }
    CalcToken::Ident(name) => {
      p.pos += 1
      match p.vars.get(name) {
        Some(v) if is_finite_double(v) => Some(v)
        _ => None
      }
    }
    CalcToken::LParen => {
      p.pos += 1
      let inner = match parse_calc_expr(p) {
        Some(v) => v
        None => return None
      }
      if p.pos >= p.tokens.length() {
        return None
      }
      match p.tokens[p.pos] {
        CalcToken::RParen => {
          p.pos += 1
          Some(inner)
        }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn eval_calc_formula_map(expr : String, vars : Map[String, Double]) -> Double? {
  let tokens = match tokenize_formula(expr) {
    Some(t) => t
    None => return None
  }
  let p : CalcParser = { tokens, vars, pos: 0 }
  match parse_calc_expr(p) {
    Some(res) if p.pos == tokens.length() && is_finite_double(res) => Some(res)
    _ => None
  }
}

///|
#export_name("evaluateCalcFormula")
pub fn evaluate_calc_formula(
  expr : String,
  vars : FixedArray[MbtCalcVar],
) -> MbtCalcEvalResult {
  let map : Map[String, Double] = Map([])
  for v in vars {
    if is_finite_double(v.value) {
      map.set(v.name, v.value)
    }
  }
  match eval_calc_formula_map(expr, map) {
    Some(value) => { ok: true, value }
    None => { ok: false, value: 0.0 }
  }
}

///|
fn scan_signed_number(s : String, start : Int, allow_neg : Bool) -> (Bool, Double, Int) {
  let len = s.length()
  let mut i = start
  if allow_neg && i < len && s.code_unit_at(i) == 45 {
    i += 1
  }
  let digits_start = i
  while i < len && is_ascii_digit(s.code_unit_at(i)) {
    i += 1
  }
  if i == digits_start {
    return (false, 0.0, start)
  }
  if i + 1 < len &&
    s.code_unit_at(i) == 46 &&
    is_ascii_digit(s.code_unit_at(i + 1)) {
    i += 1
    while i < len && is_ascii_digit(s.code_unit_at(i)) {
      i += 1
    }
  }
  let (ok, val) = parse_decimal_strict(s.unsafe_substring(start~, end=i))
  (ok, val, i)
}

///|
fn parse_calc_input_line(line : String) -> MbtCalcInputDef? {
  if !starts_with_ci(line, "input") {
    return None
  }
  let len = line.length()
  let mut i = 5
  let ws_start = i
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i == ws_start || i >= len || !is_ident_start(line.code_unit_at(i)) {
    return None
  }
  let name_start = i
  while i < len && is_ident_char(line.code_unit_at(i)) {
    i += 1
  }
  let name = line.unsafe_substring(start=name_start, end=i)
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i >= len || line.code_unit_at(i) != 58 {
    return None
  }
  i += 1
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  let eq_idx = index_of_char_from(line, 61, i)
  if eq_idx <= i {
    return None
  }
  let label = trim_str(line.unsafe_substring(start=i, end=eq_idx))
  if label.length() == 0 {
    return None
  }
  i = eq_idx + 1
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  let (ok_def, def_val, next_i) = scan_signed_number(line, i, true)
  if !ok_def {
    return None
  }
  i = next_i
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  let mut min_val = if 0.0 < def_val { 0.0 } else { def_val }
  let mut max_val = if 100.0 > def_val * 4.0 { 100.0 } else { def_val * 4.0 }
  let is_int_def = def_val.floor() == def_val
  let mut step_val = if is_int_def { 1.0 } else { 0.1 }
  if i < len {
    if line.code_unit_at(i) != 40 {
      return None
    }
    i += 1
    while i < len && is_ws_code(line.code_unit_at(i)) {
      i += 1
    }
    let (ok_min, parsed_min, after_min) = scan_signed_number(line, i, true)
    if !ok_min {
      return None
    }
    min_val = parsed_min
    i = after_min
    while i < len && is_ws_code(line.code_unit_at(i)) {
      i += 1
    }
    if i + 2 > len || line.code_unit_at(i) != 46 || line.code_unit_at(i + 1) != 46 {
      return None
    }
    i += 2
    while i < len && is_ws_code(line.code_unit_at(i)) {
      i += 1
    }
    let (ok_max, parsed_max, after_max) = scan_signed_number(line, i, true)
    if !ok_max {
      return None
    }
    max_val = parsed_max
    i = after_max
    while i < len && is_ws_code(line.code_unit_at(i)) {
      i += 1
    }
    if i < len && line.code_unit_at(i) == 44 {
      i += 1
      while i < len && is_ws_code(line.code_unit_at(i)) {
        i += 1
      }
      if !starts_with_ci(line.unsafe_substring(start=i, end=len), "step") {
        return None
      }
      i += 4
      let sws = i
      while i < len && is_ws_code(line.code_unit_at(i)) {
        i += 1
      }
      if i == sws {
        return None
      }
      let (ok_step, parsed_step, after_step) = scan_signed_number(line, i, false)
      if !ok_step {
        return None
      }
      step_val = parsed_step
      i = after_step
      while i < len && is_ws_code(line.code_unit_at(i)) {
        i += 1
      }
    }
    if i >= len || line.code_unit_at(i) != 41 || i + 1 != len {
      return None
    }
  }
  if !(max_val > min_val && step_val > 0.0) {
    return None
  }
  let clamped_def = if def_val < min_val {
    min_val
  } else if def_val > max_val {
    max_val
  } else {
    def_val
  }
  Some({
    name,
    label,
    defaultValue: clamped_def,
    min: min_val,
    max: max_val,
    step: step_val,
  })
}

///|
fn parse_calc_output_line(line : String) -> MbtCalcOutputDef? {
  if !starts_with_ci(line, "output") {
    return None
  }
  let len = line.length()
  let mut i = 6
  let ws_start = i
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i == ws_start || i >= len || !is_ident_start(line.code_unit_at(i)) {
    return None
  }
  let name_start = i
  while i < len && is_ident_char(line.code_unit_at(i)) {
    i += 1
  }
  let name = line.unsafe_substring(start=name_start, end=i)
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i >= len || line.code_unit_at(i) != 58 {
    return None
  }
  i += 1
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  let eq_idx = index_of_char_from(line, 61, i)
  if eq_idx <= i {
    return None
  }
  let label = trim_str(line.unsafe_substring(start=i, end=eq_idx))
  if label.length() == 0 {
    return None
  }
  let rhs = trim_str(line.unsafe_substring(start=eq_idx + 1, end=len))
  if rhs.length() == 0 {
    return None
  }
  // Optional trailing `\s+\(([^()]{1,24})\)$`
  let mut expr = rhs
  let mut unit : String? = None
  if ends_with_str(rhs, ")") {
    let open_idx = last_index_of_char(rhs, 40)
    if open_idx > 1 {
      let inner_len = rhs.length() - 1 - (open_idx + 1)
      if inner_len >= 1 &&
        inner_len <= 24 &&
        is_ws_code(rhs.code_unit_at(open_idx - 1)) {
        let mut has_paren = false
        for k in (open_idx + 1)..<(rhs.length() - 1) {
          let c = rhs.code_unit_at(k)
          if c == 40 || c == 41 {
            has_paren = true
            break
          }
        }
        if !has_paren {
          let candidate_expr = trim_str(rhs.unsafe_substring(start=0, end=open_idx))
          if candidate_expr.length() > 0 {
            expr = candidate_expr
            let raw_unit = trim_str(
              rhs.unsafe_substring(start=open_idx + 1, end=rhs.length() - 1),
            )
            unit = if raw_unit.length() > 0 { Some(raw_unit) } else { None }
          }
        }
      }
    }
  }
  Some({ name, label, expr, unit })
}

///|
#export_name("parseCalcBlock")
pub fn parse_calc_block(raw : String) -> MbtCalcBlockData? {
  let lines = trim_non_empty_lines(raw)
  let mut title : String? = None
  let inputs : Array[MbtCalcInputDef] = []
  let outputs : Array[MbtCalcOutputDef] = []
  for line in lines {
    if title is None && inputs.length() == 0 && outputs.length() == 0 {
      match extract_colon_header_value(line, "title") {
        Some(v) => {
          title = if v.length() > 0 { Some(v) } else { None }
          continue
        }
        None => ()
      }
    }
    if inputs.length() < max_calc_inputs {
      match parse_calc_input_line(line) {
        Some(inp) => {
          inputs.push(inp)
          continue
        }
        None => ()
      }
    }
    if outputs.length() < max_calc_outputs {
      match parse_calc_output_line(line) {
        Some(out) => outputs.push(out)
        None => ()
      }
    }
  }
  if inputs.length() == 0 || outputs.length() == 0 {
    return None
  }
  let defaults : Map[String, Double] = Map([])
  for inp in inputs {
    defaults.set(inp.name, inp.defaultValue)
  }
  let valid_outputs : Array[MbtCalcOutputDef] = []
  for out in outputs {
    if eval_calc_formula_map(out.expr, defaults) is Some(_) {
      valid_outputs.push(out)
    }
  }
  if valid_outputs.length() == 0 {
    return None
  }
  Some({
    title,
    inputs: FixedArray::from_array(inputs),
    outputs: FixedArray::from_array(valid_outputs),
  })
}

///|
fn extract_qa_value(line : String, letter_lower : UInt16) -> String? {
  let len = line.length()
  if len < 2 {
    return None
  }
  let mut c0 = line.code_unit_at(0)
  if c0 >= 65 && c0 <= 90 {
    c0 = (c0.to_int() + 32).to_uint16()
  }
  if c0 != letter_lower {
    return None
  }
  let mut i = 1
  while i < len && is_ws_code(line.code_unit_at(i)) {
    i += 1
  }
  if i >= len {
    return None
  }
  let sep = line.code_unit_at(i)
  if sep != 58 && sep != 0xFF1A {
    return None
  }
  Some(trim_str(line.unsafe_substring(start=i + 1, end=len)))
}

///|
#export_name("parseFaqBlock")
pub fn parse_faq_block(raw : String) -> MbtFaqBlockData? {
  let lines = split_lines_crlf(raw)
  let mut title : String? = None
  let items : Array[MbtFaqItemData] = []
  let mut current_q : String? = None
  let current_a : Array[String] = []

  let flush = fn() -> Unit {
    match current_q {
      Some(q_raw) => {
        let q = trim_str(q_raw)
        let a = trim_str(current_a.join("\n"))
        if q.length() > 0 && a.length() > 0 && items.length() < max_faq_items {
          items.push({ question: q, answer: a })
        }
      }
      None => ()
    }
    current_q = None
    current_a.clear()
  }

  for raw_line in lines {
    let trimmed = trim_str(raw_line)
    if title is None && current_q is None && items.length() == 0 {
      match extract_colon_header_value(trimmed, "title") {
        Some(v) => {
          title = if v.length() > 0 { Some(v) } else { None }
          continue
        }
        None => ()
      }
    }
    match extract_qa_value(trimmed, 113) {
      Some(q_text) => {
        flush()
        current_q = Some(q_text)
        continue
      }
      None => ()
    }
    match extract_qa_value(trimmed, 97) {
      Some(a_text) => {
        current_a.push(a_text)
        continue
      }
      None => ()
    }
    if current_q is Some(_) && current_a.length() > 0 && trimmed.length() > 0 {
      current_a.push(trimmed)
    }
  }
  flush()
  if items.length() > 0 {
    Some({ title, items: FixedArray::from_array(items) })
  } else {
    None
  }
}

///|
#export_name("extractPublicPageFaqs")
pub fn extract_public_page_faqs(body : String) -> FixedArray[MbtFaqItemData] {
  let all : Array[MbtFaqItemData] = []
  let len = body.length()
  let mut pos = 0
  while pos < len {
    let fence = index_of_str_from(body, "```", pos)
    if fence < 0 {
      break
    }
    let after_ticks = fence + 3
    if starts_with_ci(body.unsafe_substring(start=after_ticks, end=len), "xmatrix-faq") {
      let nl = index_of_char_from(body, 10, after_ticks + 11)
      if nl < 0 {
        break
      }
      let close = index_of_str_from(body, "```", nl + 1)
      if close < 0 {
        break
      }
      let inner = body.unsafe_substring(start=nl + 1, end=close)
      match parse_faq_block(inner) {
        Some(parsed) =>
          for item in parsed.items {
            if all.length() >= max_faq_items {
              return FixedArray::from_array(all)
            }
            all.push(item)
          }
        None => ()
      }
      pos = close + 3
    } else {
      pos = after_ticks
    }
  }
  FixedArray::from_array(all)
}

///|
fn stable_poll_id(question : String) -> String {
  let mut hash : UInt = 2166136261U
  let len = question.length()
  for i in 0..<len {
    hash = hash ^ question.code_unit_at(i).to_int().reinterpret_as_uint()
    hash = hash * 16777619U
  }
  "poll-" + u32_to_base36(hash)
}

///|
#export_name("parsePollBlock")
pub fn parse_poll_block(raw : String) -> MbtPollBlockData? {
  let lines = trim_non_empty_lines(raw)
  let mut id = ""
  let mut question = ""
  let options : Array[String] = []
  for line in lines {
    if id.length() == 0 {
      match extract_colon_header_value(line, "id") {
        Some(v) => {
          let lower = to_lower_ascii(v)
          let buf = StringBuilder()
          let mut kept = 0
          for i in 0..<lower.length() {
            if kept >= 48 {
              break
            }
            let c = lower.code_unit_at(i)
            if (c >= 97 && c <= 122) ||
              (c >= 48 && c <= 57) ||
              c == 95 ||
              c == 45 {
              buf.write_char(Int::unsafe_to_char(c.to_int()))
              kept += 1
            }
          }
          id = buf.to_string()
          continue
        }
        None => ()
      }
    }
    if question.length() == 0 {
      match extract_colon_header_value(line, "question") {
        Some(v) => {
          question = v
          continue
        }
        None => ()
      }
    }
    if options.length() < max_poll_options {
      match strip_list_bullet_prefix(line) {
        Some(rest) => {
          let trimmed = trim_str(rest)
          let clipped = if trimmed.length() > 120 {
            trimmed.unsafe_substring(start=0, end=120)
          } else {
            trimmed
          }
          if clipped.length() > 0 {
            options.push(clipped)
          }
        }
        None => ()
      }
    }
  }
  if question.length() == 0 || options.length() < 2 {
    return None
  }
  Some({
    id: if id.length() > 0 { id } else { stable_poll_id(question) },
    question,
    options: FixedArray::from_array(options),
  })
}
