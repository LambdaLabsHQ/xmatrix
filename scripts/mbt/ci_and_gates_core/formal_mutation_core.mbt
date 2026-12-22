///|
fn fmut_build_protected_ranges(source : String) -> Array[(Int, Int)] {
  let ranges : Array[(Int, Int)] = []
  let len = source.length()
  let mut i = 0
  while i < len {
    let c = source.code_unit_at(i).to_int()
    if c == 0x2F && i + 1 < len && source.code_unit_at(i + 1).to_int() == 0x2F {
      let start = i
      while i < len && source.code_unit_at(i).to_int() != 0x0A {
        i = i + 1
      }
      ranges.push((start, i))
      continue
    }
    if c == 0x22 {
      let start = i
      i = i + 1
      while i < len {
        let sc = source.code_unit_at(i).to_int()
        if sc == 0x5C {
          i = i + 2
          continue
        }
        i = i + 1
        if sc == 0x22 {
          break
        }
      }
      ranges.push((start, i))
      continue
    }
    i = i + 1
  }
  ranges
}

///|
fn fmut_is_protected(index : Int, ranges : Array[(Int, Int)]) -> Bool {
  for r in ranges {
    let (start, end) = r
    if index >= start && index < end {
      return true
    }
    if start > index {
      break
    }
  }
  false
}

///|
fn fmut_skip_ws(source : String, start : Int) -> Int {
  let len = source.length()
  let mut i = start
  while i < len && is_ascii_ws(source.code_unit_at(i).to_int()) {
    i = i + 1
  }
  i
}

///|
fn fmut_find_fn_bodies(
  source : String,
  protected_ranges : Array[(Int, Int)],
) -> Array[(String, Int, Int)] {
  let out : Array[(String, Int, Int)] = []
  let len = source.length()
  let mut pos = 0
  while pos < len {
    let idx = str_index_of_from(source, "fn", pos)
    if idx < 0 {
      break
    }
    pos = idx + 2
    if fmut_is_protected(idx, protected_ranges) {
      continue
    }
    let left_ok = idx == 0 || !is_ident_part(source.code_unit_at(idx - 1).to_int())
    let right_ok = idx + 2 < len && is_ascii_ws(source.code_unit_at(idx + 2).to_int())
    if !left_ok || !right_ok {
      continue
    }
    let name_start = fmut_skip_ws(source, idx + 2)
    let mut name_end = name_start
    while name_end < len && is_ident_part(source.code_unit_at(name_end).to_int()) {
      name_end = name_end + 1
    }
    if name_end == name_start {
      continue
    }
    let fn_name = slice_str(source, name_start, name_end)
    let lparen = fmut_skip_ws(source, name_end)
    if lparen >= len || source.code_unit_at(lparen).to_int() != 0x28 {
      continue
    }
    let rparen = find_matching_delim(source, lparen, 0x28, 0x29)
    if rparen < 0 {
      continue
    }
    let arrow_pos = fmut_skip_ws(source, rparen + 1)
    if !str_starts_with(slice_str(source, arrow_pos, len), "->") {
      continue
    }
    let ret_start = fmut_skip_ws(source, arrow_pos + 2)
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
    let after_ret = fmut_skip_ws(source, ret_end)
    let mut body_open = -1
    if str_starts_with(slice_str(source, after_ret, len), "where") &&
       after_ret + 5 < len &&
       !is_ident_part(source.code_unit_at(after_ret + 5).to_int()) {
      let where_open = fmut_skip_ws(source, after_ret + 5)
      if where_open >= len || source.code_unit_at(where_open).to_int() != 0x7B {
        continue
      }
      let where_close = find_matching_delim(source, where_open, 0x7B, 0x7D)
      if where_close < 0 {
        continue
      }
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
    out.push((fn_name, body_open, body_close))
    pos = body_close + 1
  }
  out
}

///|
fn fmut_find_nested_where_ranges(
  source : String,
  body_open : Int,
  body_close : Int,
) -> Array[(Int, Int)] {
  let ranges : Array[(Int, Int)] = []
  let mut pos = body_open + 1
  while pos < body_close {
    let idx = str_index_of_from(source, "where", pos)
    if idx < 0 || idx >= body_close {
      break
    }
    pos = idx + 5
    let left_ok = idx == 0 || !is_ident_part(source.code_unit_at(idx - 1).to_int())
    let right_ok = idx + 5 < source.length() &&
      !is_ident_part(source.code_unit_at(idx + 5).to_int())
    if !left_ok || !right_ok {
      continue
    }
    let open = fmut_skip_ws(source, idx + 5)
    if open < body_close && source.code_unit_at(open).to_int() == 0x7B {
      let close = find_matching_delim(source, open, 0x7B, 0x7D)
      if close >= 0 {
        ranges.push((open, close + 1))
      }
    }
  }
  ranges
}

///|
fn fmut_apply_rule(
  file_name : String,
  source : String,
  fn_name : String,
  body_start : Int,
  body_end : Int,
  skip_ranges : Array[(Int, Int)],
  kind : String,
  mutants : Array[Json],
) -> Unit {
  let len = source.length()
  let mut i = body_start
  while i < body_end {
    let c = source.code_unit_at(i).to_int()
    let prev = if i > 0 { source.code_unit_at(i - 1).to_int() } else { 0 }
    let next = if i + 1 < len { source.code_unit_at(i + 1).to_int() } else { 0 }
    let mut matched_len = 0
    let mut replacement = ""
    if kind == "rel-lt-le" {
      if c == 0x3C && prev != 0x3C && prev != 0x3D && prev != 0x2D && next != 0x3C && next != 0x3D {
        matched_len = 1
        replacement = "<="
      }
    } else if kind == "rel-le-lt" {
      if c == 0x3C && next == 0x3D {
        matched_len = 2
        replacement = "<"
      }
    } else if kind == "rel-gt-ge" {
      if c == 0x3E && prev != 0x3E && prev != 0x3D && prev != 0x2D && next != 0x3E && next != 0x3D {
        matched_len = 1
        replacement = ">="
      }
    } else if kind == "rel-ge-gt" {
      if c == 0x3E && next == 0x3D {
        matched_len = 2
        replacement = ">"
      }
    } else if kind == "eq-neq" {
      if c == 0x3D && next == 0x3D {
        matched_len = 2
        replacement = "!="
      }
    } else if kind == "neq-eq" {
      if c == 0x21 && next == 0x3D {
        matched_len = 2
        replacement = "=="
      }
    } else if kind == "and-or" {
      if c == 0x26 && next == 0x26 {
        matched_len = 2
        replacement = "||"
      }
    } else if kind == "or-and" {
      if c == 0x7C && next == 0x7C {
        matched_len = 2
        replacement = "&&"
      }
    } else if kind == "bool-true-false" {
      if i + 4 <= body_end &&
         slice_str(source, i, i + 4) == "true" &&
         !is_ident_part(prev) &&
         (i + 4 >= len || !is_ident_part(source.code_unit_at(i + 4).to_int())) {
        matched_len = 4
        replacement = "false"
      }
    } else if kind == "bool-false-true" {
      if i + 5 <= body_end &&
         slice_str(source, i, i + 5) == "false" &&
         !is_ident_part(prev) &&
         (i + 5 >= len || !is_ident_part(source.code_unit_at(i + 5).to_int())) {
        matched_len = 5
        replacement = "true"
      }
    }
    if matched_len > 0 {
      if !fmut_is_protected(i, skip_ranges) {
        let orig = slice_str(source, i, i + matched_len)
        let line = count_lines_before(source, i)
        let mutated = slice_str(source, 0, i) +
          replacement +
          slice_str(source, i + matched_len, len)
        let obj : Map[String, Json] = Map([])
        obj.set(
          "id",
          Json::string(
            file_name +
            ":" +
            line.to_string() +
            ":" +
            fn_name +
            ":" +
            kind +
            "@" +
            i.to_string(),
          ),
        )
        obj.set("file", Json::string(file_name))
        obj.set("fnName", Json::string(fn_name))
        obj.set("line", Json::number(line.to_double()))
        obj.set("kind", Json::string(kind))
        obj.set("original", Json::string(orig))
        obj.set("replacement", Json::string(replacement))
        obj.set("mutatedSource", Json::string(mutated))
        mutants.push(Json::object(obj))
      }
      i = i + matched_len
    } else {
      i = i + 1
    }
  }
}

///|
pub fn fmut_generate_mutants_json(file_name : String, source : String) -> String {
  let protected_ranges = fmut_build_protected_ranges(source)
  let bodies = fmut_find_fn_bodies(source, protected_ranges)
  let rules : Array[String] = [
    "rel-lt-le", "rel-le-lt", "rel-gt-ge", "rel-ge-gt", "eq-neq", "neq-eq",
    "and-or", "or-and", "bool-true-false", "bool-false-true",
  ]
  let mutants : Array[Json] = []
  for body in bodies {
    let (fn_name, body_open, body_close) = body
    let nested = fmut_find_nested_where_ranges(source, body_open, body_close)
    let skip : Array[(Int, Int)] = []
    for r in protected_ranges {
      skip.push(r)
    }
    for r in nested {
      skip.push(r)
    }
    skip.sort_by(fn(a, b) { a.0 - b.0 })
    for rule in rules {
      fmut_apply_rule(
        file_name,
        source,
        fn_name,
        body_open + 1,
        body_close,
        skip,
        rule,
        mutants,
      )
    }
  }
  Json::array(mutants).stringify()
}

///|
pub fn fmut_select_stratified_mutants_json(
  all_mutants_json : String,
  max_samples : Int,
) -> String {
  let all_items = match parse_json_safe(all_mutants_json) {
    Some(Array(a)) => a
    _ => return "[]"
  }
  if max_samples <= 0 || all_items.length() <= max_samples {
    return Json::array(all_items).stringify()
  }
  let by_file : Map[String, Array[Json]] = Map([])
  let file_keys : Array[String] = []
  for item in all_items {
    let f = match j_obj(item) {
      Some(m) => obj_get_str(m, "file", "")
      None => ""
    }
    match by_file.get(f) {
      Some(list) => list.push(item)
      None => {
        by_file.set(f, [item])
        file_keys.push(f)
      }
    }
  }
  let files = sort_strings(file_keys)
  let cursors : Map[String, Int] = Map([])
  for f in files {
    cursors.set(f, 0)
  }
  let selected : Array[Json] = []
  while selected.length() < max_samples {
    let mut progressed = false
    for f in files {
      if selected.length() >= max_samples {
        break
      }
      match by_file.get(f) {
        Some(list) => {
          let idx = cursors.get(f).unwrap_or(0)
          if idx < list.length() {
            selected.push(list[idx])
            cursors.set(f, idx + 1)
            progressed = true
          }
        }
        None => ()
      }
    }
    if !progressed {
      break
    }
  }
  Json::array(selected).stringify()
}

///|
pub fn fmut_classify_mutation_proof_json(
  evidence_json : String,
  has_target_fn : Bool,
  target_fn_name : String,
) -> String {
  let ev = match parse_json_safe(evidence_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let summary = match ev.get("summary") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let failures : Array[Map[String, Json]] = []
  match ev.get("failures") {
    Some(Array(arr)) =>
      for item in arr {
        match j_obj(item) {
          Some(m) => failures.push(m)
          None => ()
        }
      }
    _ => ()
  }
  let summary_json = Json::object(summary).stringify()
  if obj_get_int(summary, "failure", 0) > 0 || obj_get_int(summary, "oom", 0) > 0 {
    let out : Map[String, Json] = Map([])
    out.set("status", Json::string("tool_error"))
    out.set("detail", Json::string(summary_json))
    return Json::object(out).stringify()
  }
  let mut ran_z3 = failures.length() > 0
  for fl in failures {
    let mut fl_has_z3 = false
    match fl.get("attempts") {
      Some(Array(attempts)) =>
        for a in attempts {
          match j_obj(a) {
            Some(am) =>
              if str_contains(to_lower_ascii(obj_get_str(am, "prover", "")), "z3") {
                fl_has_z3 = true
                break
              }
            None => ()
          }
        }
      _ => ()
    }
    if !fl_has_z3 {
      ran_z3 = false
      break
    }
  }
  if !ran_z3 {
    let out : Map[String, Json] = Map([])
    out.set("status", Json::string("tool_error"))
    out.set("detail", Json::string("no Z3 prover attempt recorded"))
    return Json::object(out).stringify()
  }
  let mut has_ce = obj_get_int(summary, "invalid", 0) > 0
  if !has_ce {
    for fl in failures {
      if str_contains(to_lower_ascii(obj_get_str(fl, "result", "")), "(sat)") {
        has_ce = true
        break
      }
    }
  }
  if has_ce {
    let out : Map[String, Json] = Map([])
    out.set("status", Json::string("killed"))
    out.set("reason", Json::string("counterexample"))
    return Json::object(out).stringify()
  }
  if obj_get_int(summary, "timeout", 0) > 0 ||
     obj_get_int(summary, "step_limit", 0) > 0 {
    let mut target_vc_timeout = false
    if has_target_fn && target_fn_name.length() > 0 {
      let vc_exact = target_fn_name + "'vc"
      let vc_prefix = target_fn_name + "'"
      for fl in failures {
        let g = obj_get_str(fl, "goal", "")
        if g == vc_exact || str_starts_with(g, vc_prefix) {
          target_vc_timeout = true
          break
        }
      }
    }
    let out : Map[String, Json] = Map([])
    out.set("status", Json::string("inconclusive"))
    out.set("targetVcTimeout", Json::boolean(target_vc_timeout))
    return Json::object(out).stringify()
  }
  let mut all_unknown = obj_get_int(summary, "unknown", -1) == failures.length()
  if all_unknown {
    for fl in failures {
      let res = to_lower_ascii(trim_str(obj_get_str(fl, "result", "")))
      let mut ok_unk = false
      if str_starts_with(res, "unknown") && str_ends_with(res, "(unknown)") {
        let mid = slice_str(res, 7, res.length() - 9)
        if mid.length() > 0 && trim_str(mid).length() == 0 {
          ok_unk = true
        }
      }
      if !ok_unk {
        all_unknown = false
        break
      }
    }
  }
  if all_unknown {
    let out : Map[String, Json] = Map([])
    out.set("status", Json::string("inconclusive"))
    out.set("reason", Json::string("unknown"))
    return Json::object(out).stringify()
  }
  let out : Map[String, Json] = Map([])
  out.set("status", Json::string("tool_error"))
  out.set("detail", Json::string(summary_json))
  Json::object(out).stringify()
}

///|
pub fn fmut_compute_module_closure(
  target_file : String,
  files_json : String,
  fn_owners_json : String,
) -> FixedArray[String] {
  let file_sources : Map[String, String] = Map([])
  match parse_json_safe(files_json) {
    Some(Object(m)) =>
      for entry in m {
        let (fname, val) = entry
        match j_str(val) {
          Some(src) => file_sources.set(fname, src)
          None => ()
        }
      }
    _ => ()
  }
  let symbol_owner : Map[String, String] = Map([])
  match parse_json_safe(fn_owners_json) {
    Some(Object(m)) =>
      for entry in m {
        let (sym, val) = entry
        match j_str(val) {
          Some(owner) => symbol_owner.set(sym, owner)
          None => ()
        }
      }
    _ => ()
  }
  for entry in file_sources {
    let (file_name, src) = entry
    let lines = split_char(src, 0x0A)
    for line in lines {
      let trimmed = trim_str(line)
      if str_contains(trimmed, "struct ") && str_starts_with(trimmed, "pub") {
        let idx = str_index_of_from(trimmed, "struct ", 0)
        if idx >= 0 {
          let mut j = fmut_skip_ws(trimmed, idx + 7)
          let start = j
          while j < trimmed.length() && is_ident_part(trimmed.code_unit_at(j).to_int()) {
            j = j + 1
          }
          if j > start && is_ascii_upper(trimmed.code_unit_at(start).to_int()) {
            symbol_owner.set(slice_str(trimmed, start, j), file_name)
          }
        }
      }
      if str_starts_with(trimmed, "const ") || str_starts_with(trimmed, "pub const ") {
        let idx = str_index_of_from(trimmed, "const ", 0)
        if idx >= 0 {
          let mut j = fmut_skip_ws(trimmed, idx + 6)
          let start = j
          while j < trimmed.length() && is_ident_part(trimmed.code_unit_at(j).to_int()) {
            j = j + 1
          }
          if j > start {
            symbol_owner.set(slice_str(trimmed, start, j), file_name)
          }
        }
      }
    }
  }
  let visited : Map[String, Bool] = Map([])
  visited.set(target_file, true)
  let queue : Array[String] = [target_file]
  let mut head = 0
  while head < queue.length() {
    let cur = queue[head]
    head = head + 1
    let src = file_sources.get(cur).unwrap_or("")
    for entry in symbol_owner {
      let (sym, owner) = entry
      if visited.get(owner) == Some(true) {
        continue
      }
      if has_word(src, sym) {
        visited.set(owner, true)
        queue.push(owner)
      }
    }
  }
  let res_arr : Array[String] = []
  for entry in visited {
    res_arr.push(entry.0)
  }
  let sorted = sort_strings(res_arr)
  FixedArray::makei(sorted.length(), fn(i) { sorted[i] })
}

///|
pub fn fmut_has_witness_assertion_failure(
  exit_code : Int,
  combined : String,
) -> Bool {
  if exit_code != 2 {
    return false
  }
  let lines = split_char(normalize_lf(combined), 0x0A)
  for line in lines {
    if !str_starts_with(line, "{") {
      continue
    }
    match parse_json_safe(line) {
      Some(Object(ev)) =>
        if str_contains(obj_get_str(ev, "message", ""), " FAILED: ") {
          return true
        }
      _ => ()
    }
  }
  false
}

///|
pub fn fmut_is_prover_tool_error(stdout : String, stderr : String) -> Bool {
  let combined = to_lower_ascii(stdout + "\n" + stderr)
  str_contains(combined, "failed to locate any smt solver") ||
  str_contains(combined, "command not found") ||
  str_contains(combined, "enoent") ||
  str_contains(combined, "spawn error")
}

///|
pub fn fmut_parse_cli_args_json(
  argv : FixedArray[String],
  default_jobs : Int,
) -> String {
  let modules : Array[String] = []
  let mut sample = 24
  let mut all = false
  let mut json = false
  let mut jobs = default_jobs
  let mut i = 0
  while i < argv.length() {
    let arg = argv[i]
    if arg == "--all" {
      all = true
    } else if arg == "--json" {
      json = true
    } else if arg == "--module" && i + 1 < argv.length() {
      i = i + 1
      modules.push(argv[i])
    } else if arg == "--sample" && i + 1 < argv.length() {
      i = i + 1
      let p = parse_nonneg_int(argv[i])
      if p >= 0 {
        sample = p
      }
    } else if arg == "--jobs" && i + 1 < argv.length() {
      i = i + 1
      let p = parse_nonneg_int(argv[i])
      if p > 0 {
        jobs = p
      }
    }
    i = i + 1
  }
  let out : Map[String, Json] = Map([])
  out.set("modules", json_str_array(modules))
  out.set("sample", Json::number(sample.to_double()))
  out.set("all", Json::boolean(all))
  out.set("json", Json::boolean(json))
  out.set("jobs", Json::number(jobs.to_double()))
  Json::object(out).stringify()
}
