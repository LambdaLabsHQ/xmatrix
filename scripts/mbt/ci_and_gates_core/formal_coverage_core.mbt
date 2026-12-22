///|
pub fn formal_is_vendored_third_party_path(full_path : String) -> Bool {
  let norm = join_strs(split_char(full_path, 0x5C), "/")
  str_contains(norm, "/apps/chrome-extension/snapshot/playwright/")
}

///|
pub fn formal_count_executable_sloc(source : String) -> Int {
  let clean = strip_line_and_block_comments(source)
  let lines = split_char(clean, 0x0A)
  let mut sloc = 0
  for line in lines {
    let trimmed = trim_str(line)
    if trimmed.length() == 0 {
      continue
    }
    if trimmed == "{" || trimmed == "}" || trimmed == "};" || trimmed == ");" {
      continue
    }
    sloc = sloc + 1
  }
  sloc
}

///|
fn fc_skip_ws(source : String, start : Int) -> Int {
  let len = source.length()
  let mut i = start
  while i < len && is_ascii_ws(source.code_unit_at(i).to_int()) {
    i = i + 1
  }
  i
}

///|
fn fc_parse_params(params_raw : String) -> Array[(String, String)] {
  let out : Array[(String, String)] = []
  let clean = strip_line_and_block_comments(params_raw)
  let parts = split_char(clean, 0x2C)
  for part in parts {
    let trimmed = trim_str(part)
    if trimmed.length() == 0 {
      continue
    }
    let colon = str_index_of_from(trimmed, ":", 0)
    if colon > 0 {
      let pname = trim_str(slice_str(trimmed, 0, colon))
      let ptype = trim_str(slice_str(trimmed, colon + 1, trimmed.length()))
      if pname.length() > 0 && ptype.length() > 0 {
        out.push((pname, ptype))
      }
    }
  }
  out
}

///|
fn fc_extract_structs(source : String) -> Array[(String, Array[(String, String)])] {
  let clean = strip_line_and_block_comments(source)
  let out : Array[(String, Array[(String, String)])] = []
  let len = clean.length()
  let mut pos = 0
  while pos < len {
    let idx = str_index_of_from(clean, "struct", pos)
    if idx < 0 {
      break
    }
    pos = idx + 6
    let left_ok = idx == 0 || !is_ident_part(clean.code_unit_at(idx - 1).to_int())
    let right_ok = idx + 6 < len && is_ascii_ws(clean.code_unit_at(idx + 6).to_int())
    if !left_ok || !right_ok {
      continue
    }
    let name_start = fc_skip_ws(clean, idx + 6)
    let mut name_end = name_start
    while name_end < len && is_ident_part(clean.code_unit_at(name_end).to_int()) {
      name_end = name_end + 1
    }
    if name_end == name_start {
      continue
    }
    let sname = slice_str(clean, name_start, name_end)
    let open = fc_skip_ws(clean, name_end)
    if open >= len || clean.code_unit_at(open).to_int() != 0x7B {
      continue
    }
    let close = find_matching_delim(clean, open, 0x7B, 0x7D)
    if close < 0 {
      continue
    }
    let body = slice_str(clean, open + 1, close)
    let fields : Array[(String, String)] = []
    let lines = split_char(body, 0x0A)
    for line in lines {
      let trimmed = trim_str(line)
      if trimmed.length() == 0 {
        continue
      }
      let f_line = if str_starts_with(trimmed, "mut ") {
        trim_str(slice_str(trimmed, 4, trimmed.length()))
      } else {
        trimmed
      }
      let colon = str_index_of_from(f_line, ":", 0)
      if colon > 0 {
        let fname = trim_str(slice_str(f_line, 0, colon))
        let mut ftype = trim_str(slice_str(f_line, colon + 1, f_line.length()))
        if str_ends_with(ftype, ";") || str_ends_with(ftype, ",") {
          ftype = trim_str(slice_str(ftype, 0, ftype.length() - 1))
        }
        if fname.length() > 0 && ftype.length() > 0 {
          fields.push((fname, ftype))
        }
      }
    }
    out.push((sname, fields))
    pos = close + 1
  }
  out
}

///|
fn fc_extract_where_clauses(where_text : String) -> Array[(String, String)] {
  let clauses : Array[(String, String)] = []
  let len = where_text.length()
  let mut i = 0
  while i < len {
    let idx_req = str_index_of_from(where_text, "proof_require", i)
    let idx_ens = str_index_of_from(where_text, "proof_ensure", i)
    let (idx, kind, kw_len) = if idx_req >= 0 && (idx_ens < 0 || idx_req < idx_ens) {
      (idx_req, "proof_require", 13)
    } else if idx_ens >= 0 {
      (idx_ens, "proof_ensure", 12)
    } else {
      break
    }
    let after = fc_skip_ws(where_text, idx + kw_len)
    if after >= len || where_text.code_unit_at(after).to_int() != 0x3A {
      i = idx + kw_len
      continue
    }
    let expr_start = fc_skip_ws(where_text, after + 1)
    let mut p_depth = 0
    let mut b_depth = 0
    let mut br_depth = 0
    let mut j = expr_start
    while j < len {
      let c = where_text.code_unit_at(j).to_int()
      if c == 0x22 {
        j = j + 1
        while j < len {
          let sc = where_text.code_unit_at(j).to_int()
          if sc == 0x5C {
            j = j + 2
            continue
          }
          j = j + 1
          if sc == 0x22 {
            break
          }
        }
        continue
      }
      if c == 0x28 {
        p_depth = p_depth + 1
      } else if c == 0x29 {
        p_depth = p_depth - 1
      } else if c == 0x7B {
        b_depth = b_depth + 1
      } else if c == 0x7D {
        b_depth = b_depth - 1
      } else if c == 0x5B {
        br_depth = br_depth + 1
      } else if c == 0x5D {
        br_depth = br_depth - 1
      } else if c == 0x2C && p_depth == 0 && b_depth == 0 && br_depth == 0 {
        break
      }
      j = j + 1
    }
    let expr = trim_str(slice_str(where_text, expr_start, j))
    if expr.length() > 0 {
      clauses.push((kind, expr))
    }
    i = j + 1
  }
  clauses
}

///|
fn fc_parse_decimal_digits_str(raw : String) -> String {
  let buf = StringBuilder()
  let mut i = 0
  let len = raw.length()
  let neg = len > 0 && raw.code_unit_at(0).to_int() == 0x2D
  if neg {
    i = 1
  }
  let mut digits = 0
  while i < len {
    let c = raw.code_unit_at(i).to_int()
    if c == 0x5F {
      i = i + 1
      continue
    }
    if c == 0x4C && i == len - 1 {
      break
    }
    if !is_ascii_digit(c) {
      return ""
    }
    buf.write_string(slice_str(raw, i, i + 1))
    digits = digits + 1
    i = i + 1
  }
  if digits == 0 {
    return ""
  }
  let mag = buf.to_string()
  if neg { "(- " + mag + ")" } else { mag }
}

///|
fn fc_hex_to_decimal_str(hex_raw : String) -> String {
  let mut acc : Int64 = 0L
  let mut digits = 0
  let len = hex_raw.length()
  for i = 0; i < len; i = i + 1 {
    let c = hex_raw.code_unit_at(i).to_int()
    if c == 0x5F {
      continue
    }
    if c == 0x4C && i == len - 1 {
      break
    }
    let d = if is_ascii_digit(c) {
      c - 0x30
    } else if c >= 0x61 && c <= 0x66 {
      c - 0x61 + 10
    } else if c >= 0x41 && c <= 0x46 {
      c - 0x41 + 10
    } else {
      return ""
    }
    acc = acc * 16L + d.to_int64()
    digits = digits + 1
  }
  if digits == 0 { "" } else { acc.to_string() }
}

///|
fn fc_is_theorem_name(fn_name : String) -> Bool {
  if str_ends_with(fn_name, "_holds") ||
     str_ends_with(fn_name, "_delta") ||
     str_ends_with(fn_name, "_is_exclusive") {
    return true
  }
  let idx = str_index_of_from(fn_name, "_beats_", 0)
  if idx >= 0 && idx + 7 < fn_name.length() {
    let tail = slice_str(fn_name, idx + 7, fn_name.length())
    for i = 0; i < tail.length(); i = i + 1 {
      let c = tail.code_unit_at(i).to_int()
      if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F) {
        return false
      }
    }
    return true
  }
  false
}

///|
fn fc_is_tautology_ensure(expr : String) -> Bool {
  let trimmed = trim_str(expr)
  let arrow = str_index_of_from(trimmed, "=>", 0)
  let pred = if arrow >= 0 {
    trim_str(slice_str(trimmed, arrow + 2, trimmed.length()))
  } else {
    trimmed
  }
  if pred == "true" || pred == "(true)" {
    return true
  }
  let eq_idx = str_index_of_from(pred, "==", 0)
  if eq_idx > 0 {
    let lhs = trim_str(slice_str(pred, 0, eq_idx))
    let rhs = trim_str(slice_str(pred, eq_idx + 2, pred.length()))
    if lhs.length() > 0 && lhs == rhs && !str_contains(rhs, "&&") && !str_contains(rhs, "||") {
      return true
    }
  }
  let or_idx = str_index_of_from(pred, "||", 0)
  if or_idx > 0 {
    let lhs = trim_str(slice_str(pred, 0, or_idx))
    let rhs = trim_str(slice_str(pred, or_idx + 2, pred.length()))
    if rhs == "true" || lhs == "true" {
      return true
    }
    if str_starts_with(rhs, "!") && trim_str(slice_str(rhs, 1, rhs.length())) == lhs {
      return true
    }
    if str_starts_with(lhs, "!") && trim_str(slice_str(lhs, 1, lhs.length())) == rhs {
      return true
    }
  }
  false
}

///|
pub fn formal_parse_package_json(files_json : String) -> String {
  let file_entries : Array[(String, String)] = []
  match parse_json_safe(files_json) {
    Some(Array(items)) =>
      for item in items {
        match j_obj(item) {
          Some(m) =>
            file_entries.push(
              (obj_get_str(m, "file", ""), obj_get_str(m, "source", "")),
            )
          None => ()
        }
      }
    _ => ()
  }
  let structs_json : Map[String, Json] = Map([])
  let constants_json : Map[String, Json] = Map([])
  let functions_json : Array[Json] = []
  let file_names : Array[String] = []

  for pair in file_entries {
    let (file_name, source) = pair
    file_names.push(file_name)
    for st in fc_extract_structs(source) {
      let (sname, fields) = st
      let f_arr : Array[Json] = []
      for f in fields {
        let fo : Map[String, Json] = Map([])
        fo.set("name", Json::string(f.0))
        fo.set("type", Json::string(f.1))
        f_arr.push(Json::object(fo))
      }
      structs_json.set(sname, Json::array(f_arr))
    }
    let lines = split_char(source, 0x0A)
    for line in lines {
      let trimmed = trim_str(line)
      let rest = if str_starts_with(trimmed, "pub const ") {
        trim_str(slice_str(trimmed, 10, trimmed.length()))
      } else if str_starts_with(trimmed, "const ") {
        trim_str(slice_str(trimmed, 6, trimmed.length()))
      } else {
        ""
      }
      if rest.length() == 0 {
        continue
      }
      let colon = str_index_of_from(rest, ":", 0)
      let eq = str_index_of_from(rest, "=", 0)
      if colon <= 0 || eq <= colon {
        continue
      }
      let cname = trim_str(slice_str(rest, 0, colon))
      let ctype = trim_str(slice_str(rest, colon + 1, eq))
      let mut raw_val = slice_str(rest, eq + 1, rest.length())
      let slash = str_index_of_from(raw_val, "//", 0)
      if slash >= 0 {
        raw_val = slice_str(raw_val, 0, slash)
      }
      raw_val = trim_str(raw_val)
      if ctype == "Bool" && (raw_val == "true" || raw_val == "false") {
        let co : Map[String, Json] = Map([])
        co.set("sort", Json::string("Bool"))
        co.set("smt", Json::string(raw_val))
        constants_json.set(cname, Json::object(co))
      } else if ctype == "Int" || ctype == "Int64" {
        let smt = if str_starts_with(raw_val, "0x") ||
                     str_starts_with(raw_val, "0X") {
          fc_hex_to_decimal_str(slice_str(raw_val, 2, raw_val.length()))
        } else {
          fc_parse_decimal_digits_str(raw_val)
        }
        if smt.length() > 0 {
          let co : Map[String, Json] = Map([])
          co.set("sort", Json::string("Int"))
          co.set("smt", Json::string(smt))
          constants_json.set(cname, Json::object(co))
        }
      }
    }
  }

  for pair in file_entries {
    let (file_name, source) = pair
    let len = source.length()
    let mut pos = 0
    while pos < len {
      let idx = str_index_of_from(source, "fn", pos)
      if idx < 0 {
        break
      }
      pos = idx + 2
      let left_ok = idx == 0 || !is_ident_part(source.code_unit_at(idx - 1).to_int())
      let right_ok = idx + 2 < len && is_ascii_ws(source.code_unit_at(idx + 2).to_int())
      if !left_ok || !right_ok {
        continue
      }
      // Make sure `fn` is not inside a line comment
      let mut line_start = idx
      while line_start > 0 && source.code_unit_at(line_start - 1).to_int() != 0x0A {
        line_start = line_start - 1
      }
      let prefix_on_line = trim_str(slice_str(source, line_start, idx))
      if str_starts_with(prefix_on_line, "//") {
        continue
      }
      let is_public = prefix_on_line == "pub" || str_ends_with(prefix_on_line, " pub")
      if prefix_on_line.length() > 0 && !is_public {
        continue
      }

      let name_start = fc_skip_ws(source, idx + 2)
      let mut name_end = name_start
      while name_end < len && is_ident_part(source.code_unit_at(name_end).to_int()) {
        name_end = name_end + 1
      }
      if name_end == name_start {
        continue
      }
      let fn_name = slice_str(source, name_start, name_end)
      let lparen = fc_skip_ws(source, name_end)
      if lparen >= len || source.code_unit_at(lparen).to_int() != 0x28 {
        continue
      }
      let rparen = find_matching_delim(source, lparen, 0x28, 0x29)
      if rparen < 0 {
        continue
      }
      let params_raw = slice_str(source, lparen + 1, rparen)
      let arrow_pos = fc_skip_ws(source, rparen + 1)
      if !str_starts_with(slice_str(source, arrow_pos, len), "->") {
        continue
      }
      let ret_start = fc_skip_ws(source, arrow_pos + 2)
      let mut ret_end = ret_start
      while ret_end < len {
        let c = source.code_unit_at(ret_end).to_int()
        if is_ident_part(c) || c == 0x5B || c == 0x5D {
          ret_end = ret_end + 1
        } else {
          break
        }
      }
      if ret_end == ret_start {
        continue
      }
      let return_type = slice_str(source, ret_start, ret_end)
      let after_ret = fc_skip_ws(source, ret_end)
      let mut has_where = false
      let mut where_text = ""
      let mut body_open = -1
      if str_starts_with(slice_str(source, after_ret, len), "where") &&
         after_ret + 5 < len &&
         !is_ident_part(source.code_unit_at(after_ret + 5).to_int()) {
        let where_open = fc_skip_ws(source, after_ret + 5)
        if where_open >= len || source.code_unit_at(where_open).to_int() != 0x7B {
          continue
        }
        let where_close = find_matching_delim(source, where_open, 0x7B, 0x7D)
        if where_close < 0 {
          continue
        }
        has_where = true
        where_text = strip_line_and_block_comments(
          slice_str(source, where_open + 1, where_close),
        )
        body_open = str_index_of_from(source, "{", where_close + 1)
      } else {
        body_open = str_index_of_from(source, "{", after_ret)
      }
      if body_open < 0 {
        continue
      }
      let body_close = find_matching_delim(source, body_open, 0x7B, 0x7D)
      if body_close < 0 {
        continue
      }
      let body_text = strip_line_and_block_comments(
        slice_str(source, body_open + 1, body_close),
      )

      // Scan preceding lines for `#export_name("...")` and `///` doc block
      let mut export_name = ""
      let mut has_theorem_doc = false
      let mut scan_end = line_start
      while scan_end > 0 {
        let prev_nl = scan_end - 1
        let mut prev_start = prev_nl
        while prev_start > 0 && source.code_unit_at(prev_start - 1).to_int() != 0x0A {
          prev_start = prev_start - 1
        }
        let prev_line = trim_str(slice_str(source, prev_start, prev_nl))
        if str_starts_with(prev_line, "#export_name(\"") {
          let q2 = str_index_of_from(prev_line, "\"", 14)
          if q2 > 14 {
            export_name = slice_str(prev_line, 14, q2)
          }
          scan_end = prev_start
        } else if str_starts_with(prev_line, "///") {
          if str_contains(prev_line, "@formal-theorem") {
            has_theorem_doc = true
          }
          scan_end = prev_start
        } else {
          break
        }
      }

      let clauses = if has_where { fc_extract_where_clauses(where_text) } else { [] }
      let reqs : Array[String] = []
      let enss : Array[String] = []
      for cl in clauses {
        if cl.0 == "proof_require" {
          reqs.push(cl.1)
        } else {
          enss.push(cl.1)
        }
      }
      let body_inv = count_word_occurrences(body_text, "proof_invariant")
      let body_yield = count_word_occurrences(body_text, "proof_yield")
      let line_num = count_lines_before(source, idx)
      let is_theorem = fc_is_theorem_name(fn_name) || has_theorem_doc

      let params_arr : Array[Json] = []
      for p in fc_parse_params(params_raw) {
        let po : Map[String, Json] = Map([])
        po.set("name", Json::string(p.0))
        po.set("type", Json::string(p.1))
        params_arr.push(Json::object(po))
      }

      let fo : Map[String, Json] = Map([])
      fo.set("file", Json::string(file_name))
      fo.set("line", Json::number(line_num.to_double()))
      fo.set("name", Json::string(fn_name))
      if export_name.length() > 0 {
        fo.set("exportName", Json::string(export_name))
      } else {
        fo.set("exportName", Json::null())
      }
      fo.set("isPublic", Json::boolean(is_public))
      fo.set("isTheoremLemma", Json::boolean(is_theorem))
      fo.set("params", Json::array(params_arr))
      fo.set("returnType", Json::string(return_type))
      fo.set("hasWhere", Json::boolean(has_where))
      fo.set("requires", json_str_array(reqs))
      fo.set("ensures", json_str_array(enss))
      fo.set("bodyInvariants", Json::number(body_inv.to_double()))
      fo.set("bodyYields", Json::number(body_yield.to_double()))
      fo.set("bodyText", Json::string(body_text))
      functions_json.push(Json::object(fo))
      pos = body_close + 1
    }
  }

  let out : Map[String, Json] = Map([])
  out.set("files", json_str_array(file_names))
  out.set("structs", Json::object(structs_json))
  out.set("constants", Json::object(constants_json))
  out.set("functions", Json::array(functions_json))
  Json::object(out).stringify()
}

///|
priv struct SmtTok {
  kind : String
  value : String
}

///|
fn fc_tokenize_mbt_expr(expr : String) -> Array[SmtTok]? {
  let tokens : Array[SmtTok] = []
  let len = expr.length()
  let mut i = 0
  while i < len {
    let c = expr.code_unit_at(i).to_int()
    if is_ascii_ws(c) {
      i = i + 1
      continue
    }
    if i + 1 < len {
      let two = slice_str(expr, i, i + 2)
      if two == "&&" ||
         two == "||" ||
         two == "==" ||
         two == "!=" ||
         two == "<=" ||
         two == ">=" {
        tokens.push({ kind: "op", value: two })
        i = i + 2
        continue
      }
    }
    let one = slice_str(expr, i, i + 1)
    if str_index_of_from("()+-*<>!.,{}", one, 0) >= 0 {
      tokens.push({ kind: "op", value: one })
      i = i + 1
      continue
    }
    if is_ascii_digit(c) {
      let mut j = i
      if i + 1 < len && (slice_str(expr, i, i + 2) == "0x" || slice_str(expr, i, i + 2) == "0X") {
        j = j + 2
        while j < len &&
              (is_hex_char(expr.code_unit_at(j).to_int()) ||
              expr.code_unit_at(j).to_int() == 0x5F) {
          j = j + 1
        }
        let hex_part = slice_str(expr, i + 2, j)
        if j < len && expr.code_unit_at(j).to_int() == 0x4C {
          j = j + 1
        }
        let dec = fc_hex_to_decimal_str(hex_part)
        if dec.length() == 0 {
          return None
        }
        tokens.push({ kind: "num", value: dec })
        i = j
        continue
      }
      while j < len &&
            (is_ascii_digit(expr.code_unit_at(j).to_int()) ||
            expr.code_unit_at(j).to_int() == 0x5F) {
        j = j + 1
      }
      let digits_raw = slice_str(expr, i, j)
      if j < len && expr.code_unit_at(j).to_int() == 0x4C {
        j = j + 1
      }
      let buf = StringBuilder()
      for k = 0; k < digits_raw.length(); k = k + 1 {
        if digits_raw.code_unit_at(k).to_int() != 0x5F {
          buf.write_string(slice_str(digits_raw, k, k + 1))
        }
      }
      tokens.push({ kind: "num", value: buf.to_string() })
      i = j
      continue
    }
    if is_ident_start(c) {
      let mut j = i
      while j < len && is_ident_part(expr.code_unit_at(j).to_int()) {
        j = j + 1
      }
      tokens.push({ kind: "ident", value: slice_str(expr, i, j) })
      i = j
      continue
    }
    return None
  }
  Some(tokens)
}

///|
priv struct SmtVarMeta {
  sort : String
  mbt_type : String
  non_negative : Bool
}

///|
priv struct SmtParser {
  tokens : Array[SmtTok]
  mut pos : Int
  var_decls : Map[String, SmtVarMeta]
  var_order : Array[String]
  structs : Map[String, Array[(String, String)]]
  constants : Map[String, String]
}

///|
fn SmtParser::peek(self : SmtParser) -> SmtTok? {
  if self.pos < self.tokens.length() {
    Some(self.tokens[self.pos])
  } else {
    None
  }
}

///|
fn SmtParser::next(self : SmtParser) -> SmtTok? {
  if self.pos < self.tokens.length() {
    let t = self.tokens[self.pos]
    self.pos = self.pos + 1
    Some(t)
  } else {
    None
  }
}

///|
fn SmtParser::add_var(self : SmtParser, name : String, meta : SmtVarMeta) -> Unit {
  if !self.var_decls.contains(name) {
    self.var_order.push(name)
  }
  self.var_decls.set(name, meta)
}

///|
fn SmtParser::parse_or(self : SmtParser) -> String? {
  let mut left = match self.parse_and() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "||" => {
        let _ = self.next()
        let right = match self.parse_and() {
          Some(v) => v
          None => return None
        }
        left = "(or " + left + " " + right + ")"
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_and(self : SmtParser) -> String? {
  let mut left = match self.parse_eq() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "&&" => {
        let _ = self.next()
        let right = match self.parse_eq() {
          Some(v) => v
          None => return None
        }
        left = "(and " + left + " " + right + ")"
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_eq(self : SmtParser) -> String? {
  let mut left = match self.parse_cmp() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "==" || t.value == "!=" => {
        let op = t.value
        let _ = self.next()
        let right = match self.parse_cmp() {
          Some(v) => v
          None => return None
        }
        left = if op == "==" {
          "(= " + left + " " + right + ")"
        } else {
          "(not (= " + left + " " + right + "))"
        }
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_cmp(self : SmtParser) -> String? {
  let mut left = match self.parse_add() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "<" || t.value == "<=" || t.value == ">" || t.value == ">=" => {
        let op = t.value
        let _ = self.next()
        let right = match self.parse_add() {
          Some(v) => v
          None => return None
        }
        left = "(" + op + " " + left + " " + right + ")"
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_add(self : SmtParser) -> String? {
  let mut left = match self.parse_mul() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "+" || t.value == "-" => {
        let op = t.value
        let _ = self.next()
        let right = match self.parse_mul() {
          Some(v) => v
          None => return None
        }
        left = "(" + op + " " + left + " " + right + ")"
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_mul(self : SmtParser) -> String? {
  let mut left = match self.parse_unary() {
    Some(v) => v
    None => return None
  }
  while true {
    match self.peek() {
      Some(t) if t.value == "*" => {
        let _ = self.next()
        let right = match self.parse_unary() {
          Some(v) => v
          None => return None
        }
        left = "(* " + left + " " + right + ")"
      }
      _ => break
    }
  }
  Some(left)
}

///|
fn SmtParser::parse_unary(self : SmtParser) -> String? {
  match self.peek() {
    Some(t) if t.value == "!" => {
      let _ = self.next()
      match self.parse_unary() {
        Some(inner) => Some("(not " + inner + ")")
        None => None
      }
    }
    Some(t) if t.value == "-" => {
      let _ = self.next()
      match self.parse_unary() {
        Some(inner) => Some("(- " + inner + ")")
        None => None
      }
    }
    _ => self.parse_primary()
  }
}

///|
fn SmtParser::parse_primary(self : SmtParser) -> String? {
  let tok = match self.peek() {
    Some(v) => v
    None => return None
  }
  if tok.value == "if" {
    let _ = self.next()
    let cond = match self.parse_or() {
      Some(v) => v
      None => return None
    }
    match self.next() {
      Some(t) if t.value == "{" => ()
      _ => return None
    }
    let then_b = match self.parse_or() {
      Some(v) => v
      None => return None
    }
    match self.next() {
      Some(t) if t.value == "}" => ()
      _ => return None
    }
    match self.next() {
      Some(t) if t.value == "else" => ()
      _ => return None
    }
    match self.next() {
      Some(t) if t.value == "{" => ()
      _ => return None
    }
    let else_b = match self.parse_or() {
      Some(v) => v
      None => return None
    }
    match self.next() {
      Some(t) if t.value == "}" => ()
      _ => return None
    }
    return Some("(ite " + cond + " " + then_b + " " + else_b + ")")
  }
  if tok.value == "(" {
    let _ = self.next()
    let inner = match self.parse_or() {
      Some(v) => v
      None => return None
    }
    match self.next() {
      Some(t) if t.value == ")" => Some(inner)
      _ => None
    }
  } else if tok.kind == "num" {
    let _ = self.next()
    Some(tok.value)
  } else if tok.value == "true" || tok.value == "false" {
    let _ = self.next()
    Some(tok.value)
  } else if tok.kind == "ident" {
    let name = tok.value
    let _ = self.next()
    match self.peek() {
      Some(dot) if dot.value == "." => {
        let _ = self.next()
        let prop = match self.next() {
          Some(p) if p.kind == "ident" => p.value
          _ => return None
        }
        if prop == "length" {
          match self.peek() {
            Some(lp) if lp.value == "(" => {
              let _ = self.next()
              match self.next() {
                Some(rp) if rp.value == ")" => {
                  let len_var = name + "__len"
                  self.add_var(len_var, {
                    sort: "Int",
                    mbt_type: "Int",
                    non_negative: true,
                  })
                  return Some(len_var)
                }
                _ => return None
              }
            }
            _ => ()
          }
        }
        let field_var = name + "__" + prop
        let mut field_sort = "Int"
        let mut field_mbt_type = "Int"
        match self.var_decls.get(name) {
          Some(base_decl) =>
            match self.structs.get(base_decl.mbt_type) {
              Some(fields) =>
                for f in fields {
                  if f.0 == prop {
                    field_mbt_type = f.1
                    if f.1 == "Bool" {
                      field_sort = "Bool"
                    }
                    break
                  }
                }
              None => ()
            }
          None => ()
        }
        self.add_var(field_var, {
          sort: field_sort,
          mbt_type: field_mbt_type,
          non_negative: false,
        })
        Some(field_var)
      }
      _ =>
        if self.var_decls.contains(name) {
          Some(name)
        } else {
          self.constants.get(name)
        }
    }
  } else {
    None
  }
}

///|
pub fn formal_build_vacuity_queries_json(parsed_json : String) -> String {
  let root = match parse_json_safe(parsed_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let structs : Map[String, Array[(String, String)]] = Map([])
  match root.get("structs") {
    Some(Object(sm)) =>
      for entry in sm {
        let (sname, val) = entry
        let flist : Array[(String, String)] = []
        match j_arr(val) {
          Some(arr) =>
            for item in arr {
              match j_obj(item) {
                Some(fm) =>
                  flist.push(
                    (obj_get_str(fm, "name", ""), obj_get_str(fm, "type", "")),
                  )
                None => ()
              }
            }
          None => ()
        }
        structs.set(sname, flist)
      }
    _ => ()
  }
  let constants : Map[String, String] = Map([])
  match root.get("constants") {
    Some(Object(cm)) =>
      for entry in cm {
        let (cname, val) = entry
        match j_obj(val) {
          Some(cobj) => constants.set(cname, obj_get_str(cobj, "smt", ""))
          None => ()
        }
      }
    _ => ()
  }

  let queries : Array[Json] = []
  let skipped : Array[String] = []
  let mut constrained_count = 0

  match root.get("functions") {
    Some(Array(fns)) =>
      for fn_val in fns {
        let fm = match j_obj(fn_val) {
          Some(m) => m
          None => continue
        }
        let reqs = obj_get_str_array(fm, "requires")
        if reqs.length() == 0 {
          continue
        }
        constrained_count = constrained_count + 1
        let var_decls : Map[String, SmtVarMeta] = Map([])
        let var_order : Array[String] = []
        match fm.get("params") {
          Some(Array(plist)) =>
            for pv in plist {
              match j_obj(pv) {
                Some(pm) => {
                  let pname = obj_get_str(pm, "name", "")
                  let ptype = obj_get_str(pm, "type", "")
                  if ptype == "Bool" {
                    var_order.push(pname)
                    var_decls.set(pname, {
                      sort: "Bool",
                      mbt_type: ptype,
                      non_negative: false,
                    })
                  } else if ptype == "Int" || ptype == "Int64" {
                    var_order.push(pname)
                    var_decls.set(pname, {
                      sort: "Int",
                      mbt_type: ptype,
                      non_negative: false,
                    })
                  } else if structs.contains(ptype) {
                    var_order.push(pname)
                    var_decls.set(pname, {
                      sort: "Struct",
                      mbt_type: ptype,
                      non_negative: false,
                    })
                  } else if str_starts_with(ptype, "FixedArray[") {
                    var_order.push(pname)
                    var_decls.set(pname, {
                      sort: "Array",
                      mbt_type: ptype,
                      non_negative: false,
                    })
                  }
                }
                None => ()
              }
            }
          _ => ()
        }
        let assertions : Array[String] = []
        let mut ok = true
        for req in reqs {
          let toks = match fc_tokenize_mbt_expr(req) {
            Some(v) => v
            None => {
              ok = false
              break
            }
          }
          let sp : SmtParser = {
            tokens: toks,
            pos: 0,
            var_decls,
            var_order,
            structs,
            constants,
          }
          match sp.parse_or() {
            Some(smt) if sp.pos == toks.length() => assertions.push(smt)
            _ => {
              ok = false
              break
            }
          }
        }
        let fid = obj_get_str(fm, "file", "") + ":" + obj_get_str(fm, "name", "")
        if !ok {
          skipped.push(fid)
          continue
        }
        let lines : Array[String] = ["(push)"]
        for vname in var_order {
          match var_decls.get(vname) {
            Some(meta) if meta.sort == "Int" || meta.sort == "Bool" => {
              lines.push("(declare-const " + vname + " " + meta.sort + ")")
              if meta.sort == "Int" {
                if meta.non_negative {
                  lines.push(
                    "(assert (and (>= " + vname + " 0) (<= " + vname + " 2147483647)))",
                  )
                } else if meta.mbt_type == "Int64" {
                  lines.push(
                    "(assert (and (>= " +
                    vname +
                    " (- 9223372036854775808)) (<= " +
                    vname +
                    " 9223372036854775807)))",
                  )
                } else {
                  lines.push(
                    "(assert (and (>= " +
                    vname +
                    " (- 2147483648)) (<= " +
                    vname +
                    " 2147483647)))",
                  )
                }
              }
            }
            _ => ()
          }
        }
        for a in assertions {
          lines.push("(assert " + a + ")")
        }
        lines.push("(check-sat)")
        lines.push("(pop)")
        let qo : Map[String, Json] = Map([])
        qo.set("id", Json::string(fid))
        qo.set("smt", Json::string(join_strs(lines, "\n")))
        queries.push(Json::object(qo))
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("constrainedFunctions", Json::number(constrained_count.to_double()))
  out.set("queries", Json::array(queries))
  out.set("skipped", json_str_array(skipped))
  Json::object(out).stringify()
}

///|
pub fn formal_parse_z3_vacuity_output_json(
  query_ids : FixedArray[String],
  z3_stdout : String,
  constrained_count : Int,
  skipped : FixedArray[String],
) -> String {
  let verdicts : Array[String] = []
  for line in split_char(normalize_lf(z3_stdout), 0x0A) {
    let t = trim_str(line)
    if t == "sat" || t == "unsat" || t == "unknown" {
      verdicts.push(t)
    }
  }
  let vacuous : Array[String] = []
  let unknown : Array[String] = []
  let mut sat = 0
  for i = 0; i < query_ids.length(); i = i + 1 {
    let v = if i < verdicts.length() { verdicts[i] } else { "unknown" }
    if v == "sat" {
      sat = sat + 1
    } else if v == "unsat" {
      vacuous.push(query_ids[i])
    } else {
      unknown.push(query_ids[i])
    }
  }
  let skip_arr : Array[String] = []
  for s in skipped {
    skip_arr.push(s)
  }
  let out : Map[String, Json] = Map([])
  out.set("z3Available", Json::boolean(true))
  out.set("constrainedFunctions", Json::number(constrained_count.to_double()))
  out.set("checkedFunctions", Json::number(query_ids.length().to_double()))
  out.set("satFunctions", Json::number(sat.to_double()))
  out.set("vacuousFunctions", json_str_array(vacuous))
  out.set("unknownFunctions", json_str_array(unknown))
  out.set("skippedFunctions", json_str_array(skip_arr))
  Json::object(out).stringify()
}

///|
fn fc_has_call_word(haystack : String, fn_name : String) -> Bool {
  let wlen = fn_name.length()
  let hlen = haystack.length()
  let mut pos = 0
  while pos <= hlen - wlen {
    let idx = str_index_of_from(haystack, fn_name, pos)
    if idx < 0 {
      return false
    }
    let left_ok = idx == 0 || !is_ident_part(haystack.code_unit_at(idx - 1).to_int())
    if left_ok {
      let after = fc_skip_ws(haystack, idx + wlen)
      if after < hlen && haystack.code_unit_at(after).to_int() == 0x28 {
        return true
      }
    }
    pos = idx + 1
  }
  false
}

///|
pub fn formal_analyze_contract_completeness_json(
  parsed_json : String,
  test_source : String,
) -> String {
  let root = match parse_json_safe(parsed_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let structs : Map[String, Array[String]] = Map([])
  match root.get("structs") {
    Some(Object(sm)) =>
      for entry in sm {
        let (sname, val) = entry
        let fnames : Array[String] = []
        match j_arr(val) {
          Some(arr) =>
            for item in arr {
              match j_obj(item) {
                Some(fm) => fnames.push(obj_get_str(fm, "name", ""))
                None => ()
              }
            }
          None => ()
        }
        structs.set(sname, fnames)
      }
    _ => ()
  }
  let clean_test = strip_line_and_block_comments(test_source)
  let mut total_struct_fields = 0
  let mut constrained_struct_fields = 0
  let mut total_params = 0
  let mut params_in_contracts = 0
  let mut total_public = 0
  let mut public_with_witness = 0
  let mut functional_proved = 0
  let mut total_functions = 0
  let mut proved_functions = 0
  let mut req_count = 0
  let mut ens_count = 0
  let mut inv_count = 0
  let mut yield_count = 0

  let tautology_ensures : Array[String] = []
  let unconstrained_struct_fields : Array[String] = []
  let public_missing_witness : Array[String] = []

  match root.get("functions") {
    Some(Array(fns)) =>
      for fn_val in fns {
        let fm = match j_obj(fn_val) {
          Some(m) => m
          None => continue
        }
        total_functions = total_functions + 1
        let fname = obj_get_str(fm, "name", "")
        let file = obj_get_str(fm, "file", "")
        let ret_type = obj_get_str(fm, "returnType", "")
        let reqs = obj_get_str_array(fm, "requires")
        let enss = obj_get_str_array(fm, "ensures")
        if obj_get_bool(fm, "hasWhere", false) {
          proved_functions = proved_functions + 1
        }
        req_count = req_count + reqs.length()
        ens_count = ens_count + enss.length()
        inv_count = inv_count + obj_get_int(fm, "bodyInvariants", 0)
        yield_count = yield_count + obj_get_int(fm, "bodyYields", 0)

        if obj_get_bool(fm, "isPublic", false) {
          total_public = total_public + 1
          if fc_has_call_word(clean_test, fname) {
            public_with_witness = public_with_witness + 1
          } else {
            public_missing_witness.push(file + ":" + fname)
          }
        }
        let mut fn_has_taut = false
        for ens in enss {
          if fc_is_tautology_ensure(ens) {
            fn_has_taut = true
            tautology_ensures.push(file + ":" + fname + " (" + trim_str(ens) + ")")
          }
        }
        let all_contract : Array[String] = []
        for r in reqs {
          all_contract.push(r)
        }
        for e in enss {
          all_contract.push(e)
        }
        let contract_text = join_strs(all_contract, "\n")
        match fm.get("params") {
          Some(Array(plist)) =>
            for pv in plist {
              match j_obj(pv) {
                Some(pm) => {
                  total_params = total_params + 1
                  let pname = obj_get_str(pm, "name", "")
                  if has_word(contract_text, pname) {
                    params_in_contracts = params_in_contracts + 1
                  }
                }
                None => ()
              }
            }
          _ => ()
        }
        let mut fn_has_unconstrained = false
        match structs.get(ret_type) {
          Some(fields) => {
            let bound : Map[String, Bool] = Map([])
            for ens in enss {
              let arrow = str_index_of_from(ens, "=>", 0)
              if arrow <= 0 {
                continue
              }
              let param = trim_str(slice_str(ens, 0, arrow))
              let pred = slice_str(ens, arrow + 2, ens.length())
              for f in fields {
                if has_word(pred, param + "." + f) {
                  bound.set(f, true)
                }
              }
            }
            let missing : Array[String] = []
            for f in fields {
              total_struct_fields = total_struct_fields + 1
              if bound.get(f) == Some(true) {
                constrained_struct_fields = constrained_struct_fields + 1
              } else {
                missing.push(f)
              }
            }
            if missing.length() > 0 {
              fn_has_unconstrained = true
              unconstrained_struct_fields.push(
                file +
                ":" +
                fname +
                " -> " +
                ret_type +
                " [" +
                join_strs(missing, ", ") +
                "]",
              )
            }
          }
          None => ()
        }
        if enss.length() > 0 && !fn_has_taut && !fn_has_unconstrained {
          functional_proved = functional_proved + 1
        }
      }
    _ => ()
  }
  let modules = match root.get("files") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let out : Map[String, Json] = Map([])
  out.set("modules", Json::number(modules.to_double()))
  out.set("totalFunctions", Json::number(total_functions.to_double()))
  out.set("provedFunctions", Json::number(proved_functions.to_double()))
  out.set("functionalProvedFunctions", Json::number(functional_proved.to_double()))
  out.set(
    "functionalContractPct",
    Json::number(round_pct_default(functional_proved, total_functions, 100.0)),
  )
  out.set("proofRequireCount", Json::number(req_count.to_double()))
  out.set("proofEnsureCount", Json::number(ens_count.to_double()))
  out.set("proofInvariantCount", Json::number(inv_count.to_double()))
  out.set("proofYieldCount", Json::number(yield_count.to_double()))
  out.set("tautologyEnsures", json_str_array(tautology_ensures))
  out.set("totalStructFields", Json::number(total_struct_fields.to_double()))
  out.set(
    "constrainedStructFields",
    Json::number(constrained_struct_fields.to_double()),
  )
  out.set(
    "structFieldConstraintPct",
    Json::number(
      round_pct_default(constrained_struct_fields, total_struct_fields, 100.0),
    ),
  )
  out.set(
    "unconstrainedStructFields",
    json_str_array(unconstrained_struct_fields),
  )
  out.set("totalParams", Json::number(total_params.to_double()))
  out.set("paramsInContracts", Json::number(params_in_contracts.to_double()))
  out.set(
    "paramCoiPct",
    Json::number(round_pct_default(params_in_contracts, total_params, 100.0)),
  )
  out.set("totalPublicFunctions", Json::number(total_public.to_double()))
  out.set("publicWithWitness", Json::number(public_with_witness.to_double()))
  out.set(
    "publicWitnessPct",
    Json::number(round_pct_default(public_with_witness, total_public, 100.0)),
  )
  out.set("publicMissingWitness", json_str_array(public_missing_witness))
  Json::object(out).stringify()
}

///|
pub fn formal_parse_moon_coverage_summary_json(raw_text : String) -> String {
  let by_file : Map[String, Json] = Map([])
  let zero_modules : Array[String] = []
  let mut covered = 0
  let mut total = 0
  for line in split_char(normalize_lf(raw_text), 0x0A) {
    let t = trim_str(line)
    if str_starts_with(t, "Total:") {
      let rest = trim_str(slice_str(t, 6, t.length()))
      let slash = str_index_of_from(rest, "/", 0)
      if slash > 0 {
        let c = parse_nonneg_int(trim_str(slice_str(rest, 0, slash)))
        let after = trim_str(slice_str(rest, slash + 1, rest.length()))
        let mut end = 0
        while end < after.length() && is_ascii_digit(after.code_unit_at(end).to_int()) {
          end = end + 1
        }
        let tot = parse_nonneg_int(slice_str(after, 0, end))
        if c >= 0 && tot >= 0 {
          covered = c
          total = tot
        }
      }
      continue
    }
    let colon = str_index_of_from(t, ":", 0)
    if colon > 4 && str_ends_with(slice_str(t, 0, colon), ".mbt") {
      let fname = slice_str(t, 0, colon)
      let rest = trim_str(slice_str(t, colon + 1, t.length()))
      let slash = str_index_of_from(rest, "/", 0)
      if slash > 0 {
        let c = parse_nonneg_int(trim_str(slice_str(rest, 0, slash)))
        let after = trim_str(slice_str(rest, slash + 1, rest.length()))
        let mut end = 0
        while end < after.length() && is_ascii_digit(after.code_unit_at(end).to_int()) {
          end = end + 1
        }
        let tot = parse_nonneg_int(slice_str(after, 0, end))
        if c >= 0 && tot >= 0 {
          let fo : Map[String, Json] = Map([])
          fo.set("covered", Json::number(c.to_double()))
          fo.set("total", Json::number(tot.to_double()))
          fo.set("pct", Json::number(round_pct_default(c, tot, 100.0)))
          by_file.set(fname, Json::object(fo))
          if tot > 0 && c == 0 {
            zero_modules.push(fname)
          }
        }
      }
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("coveredBranches", Json::number(covered.to_double()))
  out.set("totalBranches", Json::number(total.to_double()))
  out.set("branchCoveragePct", Json::number(round_pct_ratio(covered, total)))
  out.set("zeroCoverageModules", json_str_array(sort_strings(zero_modules)))
  out.set("byFile", Json::object(by_file))
  Json::object(out).stringify()
}

///|
pub fn formal_evaluate_ratchet_json(
  report_json : String,
  ratchet_json : String,
  require_z3 : Bool,
  require_prove : Bool,
) -> String {
  let failures : Array[String] = []
  let rep = match parse_json_safe(report_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let rat = match parse_json_safe(ratchet_json) {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let f = match rat.get("formal") {
    Some(Object(m)) => m
    _ => return "[]"
  }
  let contracts = match rep.get("contracts") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let vacuity = match rep.get("vacuity") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let wiring = match rep.get("wiring") {
    Some(Object(m)) => m
    _ => Map([])
  }

  let hyg_len = match rep.get("hygieneViolations") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  if hyg_len > 0 {
    failures.push(
      "formal hygiene violations: " + hyg_len.to_string() + " (expected 0)",
    )
  }
  let taut_len = match contracts.get("tautologyEnsures") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let max_taut = obj_get_int(f, "maxTautologyEnsures", 0)
  if taut_len > max_taut {
    failures.push(
      "tautology postconditions: " +
      taut_len.to_string() +
      " > max " +
      max_taut.to_string(),
    )
  }
  let coi_pct = match contracts.get("structFieldConstraintPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  let min_coi = match f.get("minStructFieldConstraintPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  if coi_pct < min_coi {
    failures.push(
      "struct field COI coverage: " +
      coi_pct.to_string() +
      "% < min " +
      min_coi.to_string() +
      "%",
    )
  }
  let func_pct = match contracts.get("functionalContractPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  let min_func = match f.get("minFunctionalContractPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  if func_pct < min_func {
    failures.push(
      "functional contract rate: " +
      func_pct.to_string() +
      "% < min " +
      min_func.to_string() +
      "%",
    )
  }
  let wit_pct = match contracts.get("publicWitnessPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  let min_wit = match f.get("minPublicWitnessPct") {
    Some(Number(n, ..)) => n
    _ => 0.0
  }
  if wit_pct < min_wit {
    failures.push(
      "public function witness coverage: " +
      wit_pct.to_string() +
      "% < min " +
      min_wit.to_string() +
      "%",
    )
  }
  let skipped_fns = obj_get_str_array(vacuity, "skippedFunctions")
  if skipped_fns.length() > 0 {
    failures.push(
      "untranslated preconditions skipped by Z3 vacuity check: " +
      join_strs(skipped_fns, ", "),
    )
  }
  let z3_avail = obj_get_bool(vacuity, "z3Available", false)
  if require_z3 && !z3_avail {
    failures.push(
      "Z3 solver unavailable for precondition non-vacuity check (fail closed)",
    )
  }
  if z3_avail {
    let vac_fns = obj_get_str_array(vacuity, "vacuousFunctions")
    if vac_fns.length() > 0 {
      failures.push(
        "vacuous preconditions (Z3 UNSAT): " + join_strs(vac_fns, ", "),
      )
    }
    let unk_fns = obj_get_str_array(vacuity, "unknownFunctions")
    if unk_fns.length() > 0 {
      failures.push(
        "indeterminate preconditions (Z3 unknown): " + join_strs(unk_fns, ", "),
      )
    }
    let sat_c = obj_get_int(vacuity, "satFunctions", 0)
    let con_c = obj_get_int(vacuity, "constrainedFunctions", 0)
    if sat_c != con_c {
      failures.push(
        "precondition SAT count mismatch: " +
        sat_c.to_string() +
        "/" +
        con_c.to_string() +
        " SAT",
      )
    }
  }
  if require_prove {
    match rep.get("prove") {
      Some(Object(p)) =>
        if !obj_get_bool(p, "passed", false) ||
           !obj_get_bool(p, "artifactsInSync", false) {
          let err_s = obj_get_str(p, "error", "")
          let drifted = obj_get_str_array(p, "driftedArtifacts")
          let reason = if err_s.length() > 0 {
            err_s
          } else if drifted.length() > 0 {
            "drifted [" + join_strs(drifted, ", ") + "]"
          } else {
            "not executed"
          }
          failures.push("moon prove / generated artifact check failed: " + reason)
        }
      _ =>
        failures.push(
          "moon prove / generated artifact check failed: not executed",
        )
    }
  }
  let orphans = obj_get_str_array(wiring, "orphanExports")
  let max_orphans = obj_get_int(f, "maxOrphanExports", 0)
  if orphans.length() > max_orphans {
    failures.push(
      "orphan #export_name proofs: " +
      orphans.length().to_string() +
      " > max " +
      max_orphans.to_string(),
    )
  }
  match rep.get("witness") {
    Some(Object(w)) => {
      let tb = obj_get_int(w, "totalBranches", 0)
      let bpct = match w.get("branchCoveragePct") {
        Some(Number(n, ..)) => n
        _ => 0.0
      }
      let min_b = match f.get("minWitnessBranchCoveragePct") {
        Some(Number(n, ..)) => n
        _ => 0.0
      }
      if tb <= 0 {
        failures.push(
          "MoonBit witness coverage report is empty (0 total branches; fail closed)",
        )
      } else if bpct < min_b {
        failures.push(
          "MoonBit witness branch coverage: " +
          bpct.to_string() +
          "% < min " +
          min_b.to_string() +
          "%",
        )
      }
    }
    _ => ()
  }
  json_str_array(failures).stringify()
}

///|
pub fn formal_format_human_report(report_json : String) -> String {
  let rep = match parse_json_safe(report_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let c = match rep.get("contracts") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let v = match rep.get("vacuity") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let w = match rep.get("wiring") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let cb = match rep.get("codebase") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let taut_len = match c.get("tautologyEnsures") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let hyg_len = match rep.get("hygieneViolations") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let vac_len = match v.get("vacuousFunctions") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let skip_len = match v.get("skippedFunctions") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let orphan_len = match w.get("orphanExports") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let z3_str = if obj_get_bool(v, "z3Available", false) {
    obj_get_int(v, "satFunctions", 0).to_string() +
    "/" +
    obj_get_int(v, "checkedFunctions", 0).to_string() +
    " SAT, " +
    vac_len.to_string() +
    " UNSAT (" +
    skip_len.to_string() +
    " complex skipped)"
  } else {
    "z3 not installed"
  }
  let lines : Array[String] = [
    "=== xMatrix Formal Verification Coverage (FVC) ===",
    "Modules: " +
    obj_get_int(c, "modules", 0).to_string() +
    " | Functions: " +
    obj_get_int(c, "provedFunctions", 0).to_string() +
    "/" +
    obj_get_int(c, "totalFunctions", 0).to_string() +
    " proved | Functional contracts: " +
    obj_get_int(c, "functionalProvedFunctions", 0).to_string() +
    "/" +
    obj_get_int(c, "totalFunctions", 0).to_string() +
    " (" +
    fmt_num_json(c, "functionalContractPct") +
    "%)",
    "Contracts: " +
    obj_get_int(c, "proofRequireCount", 0).to_string() +
    " requires, " +
    obj_get_int(c, "proofEnsureCount", 0).to_string() +
    " ensures, " +
    obj_get_int(c, "proofInvariantCount", 0).to_string() +
    " invariants, " +
    obj_get_int(c, "proofYieldCount", 0).to_string() +
    " yields",
    "COI Struct Fields: " +
    obj_get_int(c, "constrainedStructFields", 0).to_string() +
    "/" +
    obj_get_int(c, "totalStructFields", 0).to_string() +
    " (" +
    fmt_num_json(c, "structFieldConstraintPct") +
    "%) | Param COI: " +
    obj_get_int(c, "paramsInContracts", 0).to_string() +
    "/" +
    obj_get_int(c, "totalParams", 0).to_string() +
    " (" +
    fmt_num_json(c, "paramCoiPct") +
    "%)",
    "Tautology Ensures: " +
    taut_len.to_string() +
    " | Hygiene Violations: " +
    hyg_len.to_string(),
    "Precondition Vacuity (Z3): " + z3_str,
    "Production Wiring: " +
    obj_get_int(w, "wiredInIndexCount", 0).to_string() +
    " wired + " +
    obj_get_int(w, "internalHelperCount", 0).to_string() +
    " helpers + " +
    obj_get_int(w, "theoremLemmaCount", 0).to_string() +
    " theorems | " +
    orphan_len.to_string() +
    " orphan exports (" +
    fmt_num_json(w, "activeExportPct") +
    "% active) | " +
    obj_get_int(w, "prodFilesImportingCoreMbt", 0).to_string() +
    "/" +
    obj_get_int(w, "totalProdTsFiles", 0).to_string() +
    " prod files consume @xmatrix/core-mbt",
    "Public Function Witnesses (core_test.mbt): " +
    obj_get_int(c, "publicWithWitness", 0).to_string() +
    "/" +
    obj_get_int(c, "totalPublicFunctions", 0).to_string() +
    " (" +
    fmt_num_json(c, "publicWitnessPct") +
    "%)",
  ]
  match rep.get("witness") {
    Some(Object(wit)) => {
      let zero_len = match wit.get("zeroCoverageModules") {
        Some(Array(a)) => a.length()
        _ => 0
      }
      lines.push(
        "MoonBit Witness Branch Coverage: " +
        obj_get_int(wit, "coveredBranches", 0).to_string() +
        "/" +
        obj_get_int(wit, "totalBranches", 0).to_string() +
        " (" +
        fmt_num_json(wit, "branchCoveragePct") +
        "%) | 0%-modules: " +
        zero_len.to_string(),
      )
    }
    _ => ()
  }
  let formal_sloc = obj_get_int(cb, "formalSloc", 0)
  let pure_sloc = obj_get_int(cb, "pureCandidateSloc", 0)
  lines.push(
    "Codebase Formal Share: " +
    formal_sloc.to_string() +
    " formal SLOC / " +
    obj_get_int(cb, "totalSloc", 0).to_string() +
    " total SLOC (" +
    fmt_num_json(cb, "formalWholeRepoPct") +
    "% whole-repo, " +
    fmt_num_json(cb, "formalOfPureLogicPct") +
    "% of pure-logic domain [" +
    formal_sloc.to_string() +
    "/" +
    (formal_sloc + pure_sloc).to_string() +
    "])",
  )
  join_strs(lines, "\n")
}
