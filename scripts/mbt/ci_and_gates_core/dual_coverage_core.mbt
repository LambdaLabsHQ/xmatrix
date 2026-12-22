///|
fn vlq_digit(code : Int) -> Int {
  if code >= 0x41 && code <= 0x5A {
    code - 0x41
  } else if code >= 0x61 && code <= 0x7A {
    code - 0x61 + 26
  } else if code >= 0x30 && code <= 0x39 {
    code - 0x30 + 52
  } else if code == 0x2B {
    62
  } else if code == 0x2F {
    63
  } else {
    -1
  }
}

///|
fn decode_sm_triples(
  mappings : String,
  line_lengths : FixedArray[Int],
  has_target_source : Bool,
  target_source_idx : Int,
) -> Array[Int] {
  let n_lines = line_lengths.length()
  let gen_line_starts : Array[Int] = Array::make(n_lines, 0)
  let mut off = 0
  for i = 0; i < n_lines; i = i + 1 {
    gen_line_starts[i] = off
    off = off + line_lengths[i] + 1
  }
  let out : Array[Int] = []
  let len = mappings.length()
  let mut i = 0
  let mut gen_line = 0
  let mut gen_col = 0
  let mut src_idx = 0
  let mut orig_line = 0
  let mut orig_col = 0

  fn read_vlq() -> (Bool, Int) {
    let mut result = 0
    let mut shift = 0
    while i < len {
      let digit = vlq_digit(mappings.code_unit_at(i).to_int())
      if digit < 0 {
        return (false, 0)
      }
      i = i + 1
      let cont = (digit & 32) != 0
      result = result + ((digit & 31) << shift)
      shift = shift + 5
      if !cont {
        break
      }
    }
    let neg = (result & 1) == 1
    let val = result >> 1
    (true, if neg { -val } else { val })
  }

  while i < len {
    let ch = mappings.code_unit_at(i).to_int()
    if ch == 59 {
      gen_line = gen_line + 1
      gen_col = 0
      i = i + 1
      continue
    }
    if ch == 44 {
      i = i + 1
      continue
    }
    let (ok_c, d_gen_col) = read_vlq()
    if !ok_c {
      break
    }
    gen_col = gen_col + d_gen_col
    if i < len {
      let next_ch = mappings.code_unit_at(i).to_int()
      if next_ch != 44 && next_ch != 59 {
        let (ok_s, d_src) = read_vlq()
        let (ok_l, d_orig_line) = read_vlq()
        let (ok_oc, d_orig_col) = read_vlq()
        if !ok_s || !ok_l || !ok_oc {
          break
        }
        src_idx = src_idx + d_src
        orig_line = orig_line + d_orig_line
        orig_col = orig_col + d_orig_col
        let _ = orig_col
        if i < len {
          let name_ch = mappings.code_unit_at(i).to_int()
          if name_ch != 44 && name_ch != 59 {
            let _ = read_vlq()
          }
        }
        if (!has_target_source || src_idx == target_source_idx) &&
           gen_line < n_lines {
          out.push(gen_line_starts[gen_line] + gen_col)
          out.push(src_idx)
          out.push(orig_line)
        }
      }
    }
  }
  out
}

///|
pub fn dual_decode_source_map_triples(
  mappings : String,
  line_lengths : FixedArray[Int],
  has_target_source : Bool,
  target_source_idx : Int,
) -> FixedArray[Int] {
  let out = decode_sm_triples(
    mappings, line_lengths, has_target_source, target_source_idx,
  )
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
fn count_brace_delta_outside_strings(line : String) -> Int {
  let mut delta = 0
  let mut in_str = false
  let mut quote = 0
  let len = line.length()
  let mut i = 0
  while i < len {
    let ch = line.code_unit_at(i).to_int()
    if in_str {
      if ch == 0x5C {
        i = i + 2
        continue
      }
      if ch == quote {
        in_str = false
      }
      i = i + 1
      continue
    }
    if ch == 0x2F && i + 1 < len && line.code_unit_at(i + 1).to_int() == 0x2F {
      break
    }
    if ch == 0x22 || ch == 0x27 {
      in_str = true
      quote = ch
    } else if ch == 0x7B {
      delta = delta + 1
    } else if ch == 0x7D {
      delta = delta - 1
    }
    i = i + 1
  }
  delta
}

///|
fn is_mbt_fn_header(trimmed : String) -> Bool {
  let mut rest = trimmed
  if str_starts_with(rest, "pub") {
    let after = slice_str(rest, 3, rest.length())
    if str_starts_with(after, "(") {
      let close = str_index_of_from(after, ")", 1)
      if close < 0 {
        return false
      }
      rest = trim_str(slice_str(after, close + 1, after.length()))
    } else if after.length() > 0 && is_ascii_ws(after.code_unit_at(0).to_int()) {
      rest = trim_str(after)
    } else {
      return false
    }
  }
  if !str_starts_with(rest, "fn") {
    return false
  }
  rest.length() == 2 || !is_ident_part(rest.code_unit_at(2).to_int())
}

///|
fn is_structural_only_mbt_line(trimmed : String) -> Bool {
  let mut all_punct = trimmed.length() > 0
  for i = 0; i < trimmed.length(); i = i + 1 {
    let c = trimmed.code_unit_at(i).to_int()
    if c != 0x7D && c != 0x5D && c != 0x29 && c != 0x2C && c != 0x3B {
      all_punct = false
      break
    }
  }
  if all_punct {
    return true
  }
  if trimmed == "else {" || trimmed == "} else {" {
    return true
  }
  if str_starts_with(trimmed, "} else") && str_ends_with(trimmed, "{") {
    return true
  }
  false
}

///|
pub fn dual_compute_moonbit_mask(
  source_text : String,
  mapped_lines : FixedArray[Int],
) -> FixedArray[Int] {
  let lines = split_char(source_text, 0x0A)
  let n = lines.length()
  let mask : Array[Int] = Array::make(n, 0)
  let mut in_fn_sig = false
  let mut fn_body_depth = 0
  for i = 0; i < n; i = i + 1 {
    let trimmed = trim_str(lines[i])
    if trimmed.length() == 0 ||
       str_starts_with(trimmed, "//") ||
       str_starts_with(trimmed, "#") {
      continue
    }
    if fn_body_depth == 0 && !in_fn_sig {
      if is_mbt_fn_header(trimmed) {
        let delta = count_brace_delta_outside_strings(trimmed)
        if delta > 0 {
          fn_body_depth = delta
        } else {
          in_fn_sig = true
        }
      }
      continue
    }
    if in_fn_sig {
      let delta = count_brace_delta_outside_strings(trimmed)
      if delta > 0 {
        fn_body_depth = delta
        in_fn_sig = false
      }
      continue
    }
    let delta = count_brace_delta_outside_strings(trimmed)
    if !is_structural_only_mbt_line(trimmed) {
      mask[i] = 1
    }
    let next_depth = fn_body_depth + delta
    fn_body_depth = if next_depth > 0 { next_depth } else { 0 }
  }
  if mapped_lines.length() > 0 {
    let mapped_set : Map[Int, Bool] = Map([])
    for ln in mapped_lines {
      mapped_set.set(ln, true)
    }
    for i = 0; i < n; i = i + 1 {
      if mask[i] == 1 && mapped_set.get(i) != Some(true) {
        mask[i] = 0
      }
    }
  }
  FixedArray::makei(n, fn(i) { mask[i] })
}

///|
priv struct V8Range {
  start_offset : Int
  end_offset : Int
  count : Int
}

///|
fn parse_v8_dumps(dumps_json : String) -> Array[Array[(String, Array[V8Range])]] {
  let result : Array[Array[(String, Array[V8Range])]] = []
  let root = match parse_json_safe(dumps_json) {
    Some(Array(a)) => a
    _ => return result
  }
  if root.length() == 0 {
    return result
  }
  let dump_lists : Array[Array[Json]] = match root[0] {
    Array(_) => {
      let lists : Array[Array[Json]] = []
      for item in root {
        match item {
          Array(inner) => lists.push(inner)
          _ => ()
        }
      }
      lists
    }
    _ => [root]
  }
  for fn_list in dump_lists {
    let fns : Array[(String, Array[V8Range])] = []
    for fn_item in fn_list {
      match j_obj(fn_item) {
        Some(m) => {
          let fname = obj_get_str(m, "functionName", "")
          let ranges : Array[V8Range] = []
          match m.get("ranges") {
            Some(Array(rlist)) =>
              for ritem in rlist {
                match j_obj(ritem) {
                  Some(rm) =>
                    ranges.push({
                      start_offset: obj_get_int(rm, "startOffset", 0),
                      end_offset: obj_get_int(rm, "endOffset", 0),
                      count: obj_get_int(rm, "count", 0),
                    })
                  None => ()
                }
              }
            _ => ()
          }
          if ranges.length() > 0 {
            fns.push((fname, ranges))
          }
        }
        None => ()
      }
    }
    result.push(fns)
  }
  result
}

///|
fn collect_sorted_dump_ranges(
  fns : Array[(String, Array[V8Range])],
  fn_covered : Map[String, Bool],
) -> Array[V8Range] {
  let ranges : Array[V8Range] = []
  for pair in fns {
    let (fname, fn_ranges) = pair
    if fn_ranges.length() == 0 {
      continue
    }
    let root = fn_ranges[0]
    let mut is_hit = false
    for r in fn_ranges {
      if r.count > 0 {
        is_hit = true
      }
      ranges.push(r)
    }
    if fname.length() > 0 {
      let key = fname +
        "@" +
        root.start_offset.to_string() +
        ":" +
        root.end_offset.to_string()
      let prev = fn_covered.get(key) == Some(true)
      fn_covered.set(key, prev || is_hit)
    }
  }
  ranges.sort_by(fn(a, b) {
    let span_diff = (b.end_offset - b.start_offset) -
      (a.end_offset - a.start_offset)
    if span_diff != 0 {
      span_diff
    } else {
      b.count - a.count
    }
  })
  ranges
}

///|
fn offset_to_line_bin(line_starts : Array[Int], pos : Int) -> Int {
  let mut lo = 0
  let mut hi = line_starts.length() - 1
  while lo < hi {
    let mid = (lo + hi + 1) >> 1
    if line_starts[mid] <= pos {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  lo
}

///|
fn lower_bound_triple(triples : Array[Int], target_offset : Int) -> Int {
  let mut lo = 0
  let mut hi = triples.length() / 3
  while lo < hi {
    let mid = (lo + hi) >> 1
    if triples[mid * 3] < target_offset {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  lo
}

///|
fn encode_fn_covered(fn_covered : Map[String, Bool]) -> Json {
  let arr : Array[Json] = []
  for entry in fn_covered {
    let (k, v) = entry
    arr.push(Json::array([Json::string(k), Json::boolean(v)]))
  }
  Json::array(arr)
}

///|
pub fn dual_project_direct_coverage_json(
  line_lengths : FixedArray[Int],
  dumps_json : String,
) -> String {
  let n = line_lengths.length()
  let line_starts : Array[Int] = Array::make(n, 0)
  let mut offset = 0
  for i = 0; i < n; i = i + 1 {
    line_starts[i] = offset
    offset = offset + line_lengths[i] + 1
  }
  let merged : Array[Int] = Array::make(n, -1)
  let dump_counts : Array[Int] = Array::make(n, -1)
  let fn_covered : Map[String, Bool] = Map([])
  let dumps = parse_v8_dumps(dumps_json)
  for fns in dumps {
    let ranges = collect_sorted_dump_ranges(fns, fn_covered)
    for i = 0; i < n; i = i + 1 {
      dump_counts[i] = -1
    }
    for r in ranges {
      if r.end_offset <= r.start_offset {
        continue
      }
      let start_ln = offset_to_line_bin(line_starts, r.start_offset)
      let end_pos = if r.end_offset - 1 > r.start_offset {
        r.end_offset - 1
      } else {
        r.start_offset
      }
      let end_ln = offset_to_line_bin(line_starts, end_pos)
      for ln = start_ln; ln <= end_ln; ln = ln + 1 {
        dump_counts[ln] = r.count
      }
    }
    for ln = 0; ln < n; ln = ln + 1 {
      if dump_counts[ln] > merged[ln] {
        merged[ln] = dump_counts[ln]
      }
    }
  }
  let lc : Array[Json] = []
  for v in merged {
    lc.push(Json::number(v.to_double()))
  }
  let out : Map[String, Json] = Map([])
  out.set("lineCounts", Json::array(lc))
  out.set("fnCovered", encode_fn_covered(fn_covered))
  Json::object(out).stringify()
}

///|
pub fn dual_project_source_mapped_json(
  mappings : String,
  line_lengths : FixedArray[Int],
  has_target_source : Bool,
  target_source_idx : Int,
  orig_line_counts : FixedArray[Int],
  dumps_json : String,
) -> String {
  let triples = decode_sm_triples(
    mappings, line_lengths, has_target_source, target_source_idx,
  )
  let seg_count = triples.length() / 3
  let num_srcs = orig_line_counts.length()
  let merged_by_src : Array[Array[Int]] = []
  for s = 0; s < num_srcs; s = s + 1 {
    let cnt = orig_line_counts[s]
    merged_by_src.push(Array::make(if cnt > 0 { cnt } else { 0 }, -1))
  }
  let fn_covered : Map[String, Bool] = Map([])
  let seg_counts : Array[Int] = Array::make(seg_count, -1)
  let dumps = parse_v8_dumps(dumps_json)
  for fns in dumps {
    let dump_fn_map : Map[String, Bool] = Map([])
    let ranges = collect_sorted_dump_ranges(fns, dump_fn_map)
    for s = 0; s < seg_count; s = s + 1 {
      seg_counts[s] = -1
    }
    for r in ranges {
      if r.end_offset <= r.start_offset {
        continue
      }
      let start_idx = lower_bound_triple(triples, r.start_offset)
      let end_idx = lower_bound_triple(triples, r.end_offset)
      for s = start_idx; s < end_idx; s = s + 1 {
        seg_counts[s] = r.count
      }
    }
    for s = 0; s < seg_count; s = s + 1 {
      let cnt = seg_counts[s]
      if cnt < 0 {
        continue
      }
      let s_idx = if has_target_source { 0 } else { triples[s * 3 + 1] }
      let orig_ln = triples[s * 3 + 2]
      if s_idx >= 0 && s_idx < num_srcs {
        let arr = merged_by_src[s_idx]
        if orig_ln >= 0 && orig_ln < arr.length() && cnt > arr[orig_ln] {
          arr[orig_ln] = cnt
        }
      }
    }
    for entry in dump_fn_map {
      let (k, hit) = entry
      let prev = fn_covered.get(k) == Some(true)
      fn_covered.set(k, prev || hit)
    }
  }
  let out_srcs : Array[Json] = []
  for arr in merged_by_src {
    let row : Array[Json] = []
    for v in arr {
      row.push(Json::number(v.to_double()))
    }
    out_srcs.push(Json::array(row))
  }
  let out : Map[String, Json] = Map([])
  out.set("segmentCount", Json::number(seg_count.to_double()))
  out.set("srcLineCounts", Json::array(out_srcs))
  out.set("fnCovered", encode_fn_covered(fn_covered))
  Json::object(out).stringify()
}

///|
pub fn dual_is_byte_preserving_strip_types(
  url : String,
  raw_len : Int,
  dumps_json : String,
) -> Bool {
  let dumps = parse_v8_dumps(dumps_json)
  let mut max_end = 0
  for fns in dumps {
    for pair in fns {
      let (_, ranges) = pair
      for r in ranges {
        if r.end_offset > max_end {
          max_end = r.end_offset
        }
      }
    }
  }
  let footer_no_trail = 16 + url.length()
  let footer_with_nl = footer_no_trail + 1
  max_end == raw_len ||
  max_end == raw_len + footer_with_nl ||
  max_end == raw_len + footer_no_trail
}

///|
pub fn dual_compute_superimposed_json(
  formal_json : String,
  unit_json : String,
) -> String {
  let f_obj = match parse_json_safe(formal_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let u_obj = match parse_json_safe(unit_json) {
    Some(Object(m)) => m
    _ => return "{}"
  }
  let v_obj = match f_obj.get("vacuity") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let c_obj = match f_obj.get("contracts") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let cb_obj = match f_obj.get("codebase") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let p_obj = match f_obj.get("prove") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let hygiene_len = match f_obj.get("hygieneViolations") {
    Some(Array(a)) => a.length()
    _ => 1
  }
  let taut_len = match c_obj.get("tautologyEnsures") {
    Some(Array(a)) => a.length()
    _ => 1
  }
  let unconstr_len = match c_obj.get("unconstrainedStructFields") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let vac_len = match v_obj.get("vacuousFunctions") {
    Some(Array(a)) => a.length()
    _ => 1
  }
  let unk_len = match v_obj.get("unknownFunctions") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let skip_len = match v_obj.get("skippedFunctions") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let sat_fns = obj_get_int(v_obj, "satFunctions", 0)
  let expected_sat = match v_obj.get("constrainedFunctions") {
    Some(Number(n, ..)) => n.to_int()
    _ =>
      match v_obj.get("checkedFunctions") {
        Some(Number(n, ..)) => n.to_int()
        _ => sat_fns
      }
  }
  let formal_verified = hygiene_len == 0 &&
    taut_len == 0 &&
    unconstr_len == 0 &&
    obj_get_bool(v_obj, "z3Available", false) &&
    vac_len == 0 &&
    unk_len == 0 &&
    skip_len == 0 &&
    sat_fns == expected_sat &&
    obj_get_bool(p_obj, "passed", false) &&
    obj_get_bool(p_obj, "artifactsInSync", false)

  let raw_formal_sloc = obj_get_int(cb_obj, "formalSloc", 0)
  let pure_candidate_sloc = obj_get_int(cb_obj, "pureCandidateSloc", 0)
  let formal_sloc = if formal_verified { raw_formal_sloc } else { 0 }
  let non_formal_sloc = obj_get_int(u_obj, "totalSloc", 0)
  let total_in_scope = raw_formal_sloc + non_formal_sloc
  let unit_only_covered = obj_get_int(u_obj, "coveredSloc", 0)
  let super_covered = formal_sloc + unit_only_covered
  let pure_formalizable = raw_formal_sloc + pure_candidate_sloc
  let uncovered = if total_in_scope > super_covered {
    total_in_scope - super_covered
  } else {
    0
  }

  let ns : Map[String, Json] = Map([])
  ns.set(
    "targetSuperimposedPctRange",
    Json::array([Json::number(80.0), Json::number(90.0)]),
  )
  ns.set(
    "targetFormalSharePctRange",
    Json::array([Json::number(70.0), Json::number(80.0)]),
  )

  let out : Map[String, Json] = Map([])
  out.set("formalVerifiedGatePassed", Json::boolean(formal_verified))
  out.set("totalInScopeSloc", Json::number(total_in_scope.to_double()))
  out.set("formalVerifiedSloc", Json::number(formal_sloc.to_double()))
  out.set("unitOnlyCoveredSloc", Json::number(unit_only_covered.to_double()))
  out.set("superimposedCoveredSloc", Json::number(super_covered.to_double()))
  out.set("uncoveredSloc", Json::number(uncovered.to_double()))
  out.set(
    "formalCoveragePct",
    Json::number(round_pct_ratio(formal_sloc, total_in_scope)),
  )
  out.set(
    "unitCoveragePct",
    Json::number(round_pct_ratio(unit_only_covered, total_in_scope)),
  )
  out.set(
    "superimposedCoveragePct",
    Json::number(round_pct_ratio(super_covered, total_in_scope)),
  )
  out.set(
    "formalShareOfCoveredPct",
    Json::number(round_pct_ratio(formal_sloc, super_covered)),
  )
  out.set(
    "formalShareOfPureLogicPct",
    Json::number(round_pct_ratio(formal_sloc, pure_formalizable)),
  )
  out.set("northStar", Json::object(ns))
  Json::object(out).stringify()
}

///|
fn format_int_commas(n : Int) -> String {
  let neg = n < 0
  let s = (if neg { -n } else { n }).to_string()
  let len = s.length()
  let buf = StringBuilder()
  if neg {
    buf.write_char('-')
  }
  for i = 0; i < len; i = i + 1 {
    if i > 0 && (len - i) % 3 == 0 {
      buf.write_char(',')
    }
    buf.write_string(slice_str(s, i, i + 1))
  }
  buf.to_string()
}

///|
fn fmt_num_json(m : Map[String, Json], k : String) -> String {
  match m.get(k) {
    Some(Number(n, ..)) => n.to_string()
    _ => "0"
  }
}

///|
pub fn dual_format_markdown_report(report_json : String) -> String {
  let root = match parse_json_safe(report_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let f = match root.get("formal") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let u = match root.get("unit") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let s = match root.get("superimposed") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let fc = match f.get("contracts") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let fv = match f.get("vacuity") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let fcb = match f.get("codebase") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let formal_sloc = obj_get_int(fcb, "formalSloc", 0)
  let pure_sloc = obj_get_int(fcb, "pureCandidateSloc", 0)
  let vac_unsat_len = match fv.get("vacuousFunctions") {
    Some(Array(a)) => a.length()
    _ => 0
  }
  let witness_cell = match f.get("witness") {
    Some(Object(fw)) =>
      fmt_num_json(fw, "branchCoveragePct") +
      "% (" +
      obj_get_int(fw, "coveredBranches", 0).to_string() +
      "/" +
      obj_get_int(fw, "totalBranches", 0).to_string() +
      ")"
    _ => "not run"
  }
  let gate_ok = obj_get_bool(s, "formalVerifiedGatePassed", false)
  let rows : Array[String] = [
    "## xMatrix Dual Coverage Report (Formal Verification ∪ Unit Testing)",
    "",
    "| Metric | Current | North Star Target |",
    "| --- | ---: | ---: |",
    "| **Superimposed Coverage (`F ∪ U`)** | **" +
    fmt_num_json(s, "superimposedCoveragePct") +
    "%** (" +
    format_int_commas(obj_get_int(s, "superimposedCoveredSloc", 0)) +
    " / " +
    format_int_commas(obj_get_int(s, "totalInScopeSloc", 0)) +
    " SLOC) | **80–90%** |",
    "| Formal Verification Coverage (`F`, whole-repo) | " +
    fmt_num_json(s, "formalCoveragePct") +
    "% (" +
    format_int_commas(obj_get_int(s, "formalVerifiedSloc", 0)) +
    " SLOC) | **70–80%** (of core/pure logic) |",
    "| Formal Verification Share of Pure Logic | " +
    fmt_num_json(s, "formalShareOfPureLogicPct") +
    "% (" +
    format_int_commas(formal_sloc) +
    " / " +
    format_int_commas(formal_sloc + pure_sloc) +
    " SLOC) | **70–80%** |",
    "| Unit Test Coverage (`U`, V8 non-formal) | " +
    fmt_num_json(u, "lineCoveragePct") +
    "% (" +
    format_int_commas(obj_get_int(u, "coveredSloc", 0)) +
    " / " +
    format_int_commas(obj_get_int(u, "totalSloc", 0)) +
    " SLOC) | Fill I/O & integration shell |",
    "| `core-mbt` Functional Contract Rate | " +
    fmt_num_json(fc, "functionalContractPct") +
    "% (" +
    obj_get_int(fc, "functionalProvedFunctions", 0).to_string() +
    "/" +
    obj_get_int(fc, "totalFunctions", 0).to_string() +
    ") | **100%** |",
    "| `core-mbt` Struct Field COI Coverage | " +
    fmt_num_json(fc, "structFieldConstraintPct") +
    "% (" +
    obj_get_int(fc, "constrainedStructFields", 0).to_string() +
    "/" +
    obj_get_int(fc, "totalStructFields", 0).to_string() +
    ") | **100%** |",
    "| `core-mbt` Z3 Precondition Non-Vacuity | " +
    obj_get_int(fv, "satFunctions", 0).to_string() +
    "/" +
    obj_get_int(fv, "checkedFunctions", 0).to_string() +
    " SAT (" +
    vac_unsat_len.to_string() +
    " UNSAT) | **0 UNSAT** |",
    "| `core-mbt` Witness Branch Coverage | " + witness_cell + " | **≥90%** |",
    "",
    "### Per-Package Coverage Breakdown",
    "",
    "| Package | Tier | Executed | Covered SLOC | Total SLOC | Coverage % | ≥60% (unrounded) |",
    "| --- | --- | :---: | ---: | ---: | ---: | :---: |",
    "| `@xmatrix/core-mbt` | Formal (Z3) | yes | " +
    format_int_commas(obj_get_int(s, "formalVerifiedSloc", 0)) +
    " | " +
    format_int_commas(formal_sloc) +
    " | " +
    (if gate_ok { "100.0%" } else { "0.0%" }) +
    " | " +
    (if gate_ok { "yes" } else { "no" }) +
    " |",
  ]

  match u.get("byPackage") {
    Some(Object(by_pkg)) =>
      for entry in by_pkg {
        let (pkg_name, val) = entry
        match j_obj(val) {
          Some(d) => {
            let executed = obj_get_bool(d, "executed", false)
            let exit_code = obj_get_int(d, "exitCode", 0)
            let exec_str = if !executed {
              "skipped"
            } else if exit_code == 0 {
              "pass"
            } else {
              "exit " + exit_code.to_string()
            }
            let meets = obj_get_bool(d, "meets60Pct", false)
            let status = if meets {
              "yes"
            } else {
              "no (-" + format_int_commas(obj_get_int(d, "target60GapSloc", 0)) + ")"
            }
            rows.push(
              "| `" +
              pkg_name +
              "` | Unit (V8) | " +
              exec_str +
              " | " +
              format_int_commas(obj_get_int(d, "coveredSloc", 0)) +
              " | " +
              format_int_commas(obj_get_int(d, "totalSloc", 0)) +
              " | " +
              fmt_num_json(d, "lineCoveragePct") +
              "% | " +
              status +
              " |",
            )
          }
          None => ()
        }
      }
    _ => ()
  }

  match root.get("unmeasuredModules") {
    Some(Array(mods)) =>
      for m_val in mods {
        match j_obj(m_val) {
          Some(m) =>
            rows.push(
              "| `" +
              obj_get_str(m, "pkgName", "") +
              "` | " +
              obj_get_str(m, "tier", "") +
              " | unmeasured | — | — | unmeasured | unmeasured (" +
              obj_get_str(m, "reason", "") +
              ") |",
            )
          None => ()
        }
      }
    _ => ()
  }
  join_strs(rows, "\n")
}

///|
pub fn dual_evaluate_ratchet_json(
  report_json : String,
  ratchet_json : String,
  mode : String,
  is_partial_subset : Bool,
  formal_failures_json : String,
) -> String {
  let failures : Array[String] = match parse_json_safe(formal_failures_json) {
    Some(Array(arr)) => {
      let out : Array[String] = []
      for item in arr {
        match j_str(item) {
          Some(s) => out.push(s)
          None => ()
        }
      }
      out
    }
    _ => []
  }
  let rep = match parse_json_safe(report_json) {
    Some(Object(m)) => m
    _ => return json_str_array(failures).stringify()
  }
  let rat = match parse_json_safe(ratchet_json) {
    Some(Object(m)) => m
    _ => return json_str_array(failures).stringify()
  }
  let sup = match rep.get("superimposed") {
    Some(Object(m)) => m
    _ => Map([])
  }
  let unit = match rep.get("unit") {
    Some(Object(m)) => m
    _ => Map([])
  }
  if !obj_get_bool(sup, "formalVerifiedGatePassed", false) {
    failures.push("formal verification fail-closed credit gate did not pass")
  }
  match unit.get("suiteResults") {
    Some(Object(sr)) =>
      for entry in sr {
        let (suite_key, val) = entry
        match j_obj(val) {
          Some(res) => {
            let ec = obj_get_int(res, "exitCode", 0)
            if ec != 0 {
              failures.push(
                "unit suite '" +
                suite_key +
                "' failed with exit=" +
                ec.to_string(),
              )
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  match rat.get("dual") {
    Some(Object(dual)) => {
      if !is_partial_subset {
        let min_global_opt : Double? = if mode == "full" {
          match dual.get("minSuperimposedFullPct") {
            Some(Number(n, ..)) => Some(n)
            _ =>
              match dual.get("minSuperimposedFastPct") {
                Some(Number(n, ..)) => Some(n)
                _ => None
              }
          }
        } else {
          match dual.get("minSuperimposedFastPct") {
            Some(Number(n, ..)) => Some(n)
            _ => None
          }
        }
        match min_global_opt {
          Some(min_pct) => {
            let total = obj_get_int(sup, "totalInScopeSloc", 0)
            let covered = obj_get_int(sup, "superimposedCoveredSloc", 0)
            if total == 0 ||
               covered.to_double() * 100.0 < total.to_double() * min_pct {
              failures.push(
                "superimposed coverage (" +
                mode +
                "): " +
                covered.to_string() +
                "/" +
                total.to_string() +
                " (" +
                fmt_num_json(sup, "superimposedCoveragePct") +
                "%) < min " +
                min_pct.to_string() +
                "% (unrounded)",
              )
            }
          }
          None => ()
        }
      }
      let floors_opt = if mode == "full" {
        match dual.get("minByPackageFull") {
          Some(Object(m)) => Some(m)
          _ =>
            match dual.get("minByPackage") {
              Some(Object(m)) => Some(m)
              _ => None
            }
        }
      } else {
        match dual.get("minByPackageFast") {
          Some(Object(m)) => Some(m)
          _ =>
            match dual.get("minByPackage") {
              Some(Object(m)) => Some(m)
              _ => None
            }
        }
      }
      match (floors_opt, unit.get("byPackage")) {
        (Some(floors), Some(Object(by_pkg))) =>
          for entry in floors {
            let (pkg_name, min_val) = entry
            let min_pct = match j_num(min_val) {
              Some(n) => n
              None => continue
            }
            match by_pkg.get(pkg_name) {
              Some(Object(pkg)) => {
                if !obj_get_bool(pkg, "executed", false) {
                  continue
                }
                let total = obj_get_int(pkg, "totalSloc", 0)
                let covered = obj_get_int(pkg, "coveredSloc", 0)
                if total == 0 ||
                   covered.to_double() * 100.0 < total.to_double() * min_pct {
                  failures.push(
                    "package '" +
                    pkg_name +
                    "' coverage: " +
                    covered.to_string() +
                    "/" +
                    total.to_string() +
                    " (" +
                    fmt_num_json(pkg, "lineCoveragePct") +
                    "%) < min " +
                    min_pct.to_string() +
                    "% (unrounded)",
                  )
                }
              }
              _ => ()
            }
          }
        _ => ()
      }
    }
    _ => ()
  }
  json_str_array(failures).stringify()
}

///|
pub fn dual_parse_cli_args_json(
  argv : FixedArray[String],
  fast_suites : FixedArray[String],
  full_suites : FixedArray[String],
) -> String {
  let mut mode = "fast"
  let mut has_suites = false
  let suites : Array[String] = []
  let mut json = false
  let mut markdown = false
  let mut check_ratchet = false
  for arg in argv {
    if arg == "--full" {
      mode = "full"
    } else if arg == "--fast" {
      mode = "fast"
    } else if arg == "--json" {
      json = true
    } else if arg == "--markdown" {
      markdown = true
    } else if arg == "--check-ratchet" {
      check_ratchet = true
    } else if str_starts_with(arg, "--suites=") {
      let raw = slice_str(arg, 9, arg.length())
      let parts = split_char(raw, 0x2C)
      for p in parts {
        let t = trim_str(p)
        if t.length() > 0 {
          suites.push(t)
        }
      }
      if suites.length() == 0 {
        let err : Map[String, Json] = Map([])
        err.set("ok", Json::boolean(false))
        err.set(
          "error",
          Json::string(
            "Error: --suites requires at least one suite name (empty or comma-only list rejected).",
          ),
        )
        return Json::object(err).stringify()
      }
      has_suites = true
    }
  }
  let selected : Array[String] = if has_suites {
    suites
  } else if mode == "full" {
    let out : Array[String] = []
    for s in full_suites {
      out.push(s)
    }
    out
  } else {
    let out : Array[String] = []
    for s in fast_suites {
      out.push(s)
    }
    out
  }
  let out : Map[String, Json] = Map([])
  out.set("ok", Json::boolean(true))
  out.set("mode", Json::string(mode))
  out.set("selectedSuites", json_str_array(selected))
  out.set("isPartialSubset", Json::boolean(has_suites))
  out.set("json", Json::boolean(json))
  out.set("markdown", Json::boolean(markdown))
  out.set("checkRatchet", Json::boolean(check_ratchet))
  Json::object(out).stringify()
}
