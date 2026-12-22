///|
const JS_NUMBER_EPSILON : Double = 2.220446049250313e-16

///|
const KEPT_SHARE_MBT : Double = 0.5

///|
const REWRITE_MIN_REMOVED_CHARS_MBT : Int = 40

///|
pub(all) struct RawDiffKeyHunk {
  start1 : Int
  len1 : Int
  start2 : Int
  len2 : Int
}

///|
pub(all) struct RawSharedWordsStats {
  is_matching_table_row : Bool
  shared : Int
  min_len : Int
  both : Double
  same_worded_type : Bool
}

///|
pub(all) struct RawAlignPair {
  removed_index : Int
  added_index : Int
}

///|
pub(all) struct RawPreparedWordMerge {
  old_middle_len : Int
  new_middle_len : Int
  span_is_kept : FixedArray[Bool]
  span_kept_ink : FixedArray[Int]
  span_taken_ink : FixedArray[Int]
  span_put_ink : FixedArray[Int]
}

///|
pub(all) struct RawFinalizedWordMerge {
  content_json : String
  alike : Double
}

///|
pub(all) struct RawPageDocDiffSection {
  title : String
  index : Int
}

///|
pub(all) struct RawRichDiffPlan {
  plan_json : String
  remaining_count : Int
  candidate_count : Int
}

///|
fn is_worded_type(t : String) -> Bool {
  t == "paragraph" ||
  t == "heading" ||
  t == "table_cell" ||
  t == "table_header"
}

///|
fn is_cell_type(t : String) -> Bool {
  t == "table_cell" || t == "table_header"
}

///|
fn is_textblock_type(t : String) -> Bool {
  t == "paragraph" ||
  t == "heading" ||
  t == "code_block" ||
  t == "table_cell" ||
  t == "table_header" ||
  t == "markdown"
}

///|
fn is_leaf_type(t : String) -> Bool {
  t == "text" ||
  t == "image" ||
  t == "hard_break" ||
  t == "horizontal_rule" ||
  t == "markdown_inline"
}

///|
fn tokenize_diff_words(text : String) -> Array[String] {
  let out : Array[String] = []
  let n = text.length()
  let mut i = 0
  while i < n {
    let (cp, step) = next_code_point(text, i)
    if is_cjk_cp(cp) {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    } else if is_merge_word_run_cp(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if !is_merge_word_run_cp(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else if is_js_ws_code(cp) {
      let start = i
      i = i + step
      while i < n {
        let (ncp, nstep) = next_code_point(text, i)
        if !is_js_ws_code(ncp) {
          break
        }
        i = i + nstep
      }
      out.push(text.unsafe_substring(start~, end=i))
    } else {
      out.push(text.unsafe_substring(start=i, end=i + step))
      i = i + step
    }
  }
  out
}

///|
fn j_type(node : Json) -> String {
  match node {
    Object(m) =>
      match m.get("type") {
        Some(String(s)) => s
        _ => ""
      }
    _ => ""
  }
}

///|
fn j_attrs(node : Json) -> Map[String, Json]? {
  match node {
    Object(m) =>
      match m.get("attrs") {
        Some(Object(a)) => Some(a)
        _ => None
      }
    _ => None
  }
}

///|
fn j_content(node : Json) -> Array[Json] {
  match node {
    Object(m) =>
      match m.get("content") {
        Some(Array(a)) => a
        _ => []
      }
    _ => []
  }
}

///|
fn j_text(node : Json) -> String {
  match node {
    Object(m) =>
      match m.get("text") {
        Some(String(s)) => s
        _ => ""
      }
    _ => ""
  }
}

///|
fn j_marks(node : Json) -> Array[Json] {
  match node {
    Object(m) =>
      match m.get("marks") {
        Some(Array(a)) => a
        _ => []
      }
    _ => []
  }
}

///|
fn j_diff_separator(node : Json) -> Bool {
  match node {
    Object(m) =>
      match m.get("diffSeparator") {
        Some(True) => true
        _ => false
      }
    _ => false
  }
}

///|
fn j_change(node : Json) -> String? {
  match j_attrs(node) {
    Some(a) =>
      match a.get("change") {
        Some(String(s)) => Some(s)
        _ => None
      }
    None => None
  }
}

///|
fn j_has_mark_type(node : Json, mark_type : String) -> Bool {
  for m in j_marks(node) {
    if j_type(m) == mark_type {
      return true
    }
  }
  false
}

///|
fn j_clone_node(node : Json) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  match node {
    Object(m) => {
      for k, v in m {
        if k == "attrs" {
          match v {
            Object(a) => {
              let na : Map[String, Json] = Map([])
              for ak, av in a {
                na.set(ak, av)
              }
              out.set("attrs", Json::object(na))
            }
            _ => ()
          }
        } else if k == "marks" {
          match v {
            Array(ms) => {
              let nms : Array[Json] = []
              for mk in ms {
                match mk {
                  Object(mm) => {
                    let nmm : Map[String, Json] = Map([])
                    for mkk, mkv in mm {
                      nmm.set(mkk, mkv)
                    }
                    nms.push(Json::object(nmm))
                  }
                  _ => ()
                }
              }
              out.set("marks", Json::array(nms))
            }
            _ => ()
          }
        } else if k == "content" {
          match v {
            Array(cs) => {
              let ncs : Array[Json] = []
              for ch in cs {
                ncs.push(Json::object(j_clone_node(ch)))
              }
              out.set("content", Json::array(ncs))
            }
            _ => ()
          }
        } else {
          out.set(k, v)
        }
      }
    }
    _ => ()
  }
  out
}

///|
fn j_whole_node(node : Json, change : String) -> Json {
  let out = j_clone_node(node)
  let next_attrs : Map[String, Json] = Map([])
  match out.get("attrs") {
    Some(Object(a)) =>
      for k, v in a {
        next_attrs.set(k, v)
      }
    _ => ()
  }
  next_attrs.set("change", Json::string(change))
  out.set("attrs", Json::object(next_attrs))
  Json::object(out)
}

///|
fn j_strip_outer_change(node : Json) -> Json {
  match j_attrs(node) {
    None => node
    Some(a) =>
      if !a.contains("change") {
        node
      } else {
        let out = j_clone_node(node)
        let next_attrs : Map[String, Json] = Map([])
        for k, v in a {
          if k != "change" {
            next_attrs.set(k, v)
          }
        }
        if next_attrs.length() > 0 {
          out.set("attrs", Json::object(next_attrs))
        } else {
          out.remove("attrs")
        }
        Json::object(out)
      }
  }
}

///|
fn j_node_text_between(node : Json) -> String {
  let t = j_type(node)
  if t == "text" {
    return j_text(node)
  }
  if t == "markdown_inline" {
    match j_attrs(node) {
      Some(a) =>
        match a.get("source") {
          Some(String(s)) => return s
          _ => return "\uFFFC"
        }
      None => return "\uFFFC"
    }
  }
  if is_leaf_type(t) {
    return "\uFFFC"
  }
  let children = j_content(node)
  if children.length() == 0 {
    return ""
  }
  if is_textblock_type(t) {
    let sb = StringBuilder()
    for ch in children {
      sb.write_string(j_node_text_between(ch))
    }
    return sb.to_string()
  }
  let parts : Array[String] = []
  for ch in children {
    let part = j_node_text_between(ch)
    if part.length() > 0 {
      parts.push(part)
    }
  }
  let sb = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      sb.write_char('\n')
    }
    sb.write_string(parts[i])
  }
  sb.to_string()
}

///|
fn j_node_text_content(node : Json) -> String {
  let t = j_type(node)
  if t == "text" {
    return j_text(node)
  }
  if t == "markdown_inline" {
    match j_attrs(node) {
      Some(a) =>
        match a.get("source") {
          Some(String(s)) => return s
          _ => return ""
        }
      None => return ""
    }
  }
  if t == "hard_break" {
    return "\n"
  }
  let children = j_content(node)
  if children.length() == 0 {
    return ""
  }
  let sb = StringBuilder()
  for ch in children {
    sb.write_string(j_node_text_content(ch))
  }
  sb.to_string()
}

///|
fn j_node_plain_text_walk(node : Json, include_deleted : Bool) -> String {
  if j_diff_separator(node) {
    return ""
  }
  if !include_deleted {
    if j_change(node) == Some("removed") || j_has_mark_type(node, "deleted") {
      return ""
    }
  }
  let t = j_type(node)
  if t == "text" {
    return j_text(node)
  }
  if t == "markdown_inline" {
    match j_attrs(node) {
      Some(a) =>
        match a.get("source") {
          Some(String(s)) => return s
          _ => return ""
        }
      None => return ""
    }
  }
  if t == "hard_break" {
    return " "
  }
  let children = j_content(node)
  if children.length() == 0 {
    return ""
  }
  if is_textblock_type(t) {
    let sb = StringBuilder()
    for ch in children {
      sb.write_string(j_node_plain_text_walk(ch, include_deleted))
    }
    return sb.to_string()
  }
  let parts : Array[String] = []
  for ch in children {
    let part = trim_js_ws(j_node_plain_text_walk(ch, include_deleted))
    if part.length() > 0 {
      parts.push(part)
    }
  }
  let sb = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      sb.write_char('\n')
    }
    sb.write_string(parts[i])
  }
  sb.to_string()
}

///|
#export_name("pageDiffNodePlainTextJsonMbt")
pub fn page_diff_node_plain_text_json_mbt(
  node_json : String,
  include_deleted : Bool,
) -> String {
  let node = @json.parse(node_json) catch { _ => return "" }
  trim_js_ws(j_node_plain_text_walk(node, include_deleted))
}

///|
fn bag_of_text_map(text : String) -> Map[String, Int] {
  let bag : Map[String, Int] = Map([])
  for tok in tokenize_diff_words(text) {
    if !is_blank(tok) {
      let c = match bag.get(tok) {
        Some(v) => v
        None => 0
      }
      bag.set(tok, c + 1)
    }
  }
  bag
}

///|
fn shared_bag_counts_internal(
  x : Map[String, Int],
  y : Map[String, Int],
) -> (Double, Int, Int) {
  let mut shared = 0
  let mut in_a = 0
  let mut in_b = 0
  for word, count in x {
    in_a = in_a + count
    match y.get(word) {
      Some(yc) => shared = shared + min_int(count, yc)
      None => ()
    }
  }
  for _, count in y {
    in_b = in_b + count
  }
  let both = if in_a + in_b > 0 {
    (2 * shared).to_double() / (in_a + in_b).to_double()
  } else {
    1.0
  }
  (both, shared, min_int(in_a, in_b))
}

///|
#export_name("diffKeyIndicesMbt")
pub fn diff_key_indices_mbt(
  old_keys : FixedArray[String],
  new_keys : FixedArray[String],
) -> FixedArray[RawDiffKeyHunk] {
  let a : Array[String] = []
  for s in old_keys {
    a.push(s)
  }
  let b : Array[String] = []
  for s in new_keys {
    b.push(s)
  }
  let out : Array[RawDiffKeyHunk] = []
  for h in diff_indices_strings(a, b) {
    out.push({ start1: h.start1, len1: h.len1, start2: h.start2, len2: h.len2 })
  }
  FixedArray::from_array(out)
}

///|
#export_name("sharedWordsStatsJsonMbt")
pub fn shared_words_stats_json_mbt(
  was_json : String,
  is_json : String,
) -> RawSharedWordsStats {
  let was = @json.parse(was_json) catch {
    _ =>
      return {
        is_matching_table_row: false,
        shared: 0,
        min_len: 0,
        both: 0.0,
        same_worded_type: false,
      }
  }
  let is_node = @json.parse(is_json) catch {
    _ =>
      return {
        is_matching_table_row: false,
        shared: 0,
        min_len: 0,
        both: 0.0,
        same_worded_type: false,
      }
  }
  let wt = j_type(was)
  let it = j_type(is_node)
  if wt == it && wt == "table_row" {
    let wc = j_content(was)
    let ic = j_content(is_node)
    if wc.length() > 0 && ic.length() > 0 {
      let name = trim_js_ws(j_node_text_content(wc[0]))
      if name.length() > 0 && name == trim_js_ws(j_node_text_content(ic[0])) {
        return {
          is_matching_table_row: true,
          shared: 1,
          min_len: 1,
          both: 1.0,
          same_worded_type: false,
        }
      }
    }
  }
  let (both, shared, min_len) = shared_bag_counts_internal(
    bag_of_text_map(j_node_text_between(was)),
    bag_of_text_map(j_node_text_between(is_node)),
  )
  {
    is_matching_table_row: false,
    shared,
    min_len,
    both,
    same_worded_type: wt == it && is_worded_type(wt),
  }
}

///|
#export_name("alignFromScoresMbt")
pub fn align_from_scores_mbt(
  removed_len : Int,
  added_len : Int,
  scores : FixedArray[Double],
) -> FixedArray[RawAlignPair] {
  if removed_len <= 0 || added_len <= 0 {
    return FixedArray::from_array([])
  }
  let width = added_len + 1
  let best : Array[Double] = Array::make((removed_len + 1) * width, 0.0)
  let mut i = removed_len - 1
  while i >= 0 {
    let mut j = added_len - 1
    while j >= 0 {
      let score = scores[i * added_len + j]
      let down = best[(i + 1) * width + j]
      let right = best[i * width + j + 1]
      let diag = if score > 0.0 {
        score + best[(i + 1) * width + j + 1]
      } else {
        0.0
      }
      let mut m = if down >= right { down } else { right }
      if diag > m {
        m = diag
      }
      best[i * width + j] = m
      j = j - 1
    }
    i = i - 1
  }
  let pairs : Array[RawAlignPair] = []
  let mut pi = 0
  let mut pj = 0
  while pi < removed_len && pj < added_len {
    let score = scores[pi * added_len + pj]
    if score > 0.0 &&
      best[pi * width + pj] == score + best[(pi + 1) * width + pj + 1] {
      pairs.push({ removed_index: pi, added_index: pj })
      pi = pi + 1
      pj = pj + 1
    } else if best[pi * width + pj] == best[(pi + 1) * width + pj] {
      pi = pi + 1
    } else {
      pj = pj + 1
    }
  }
  FixedArray::from_array(pairs)
}

///|
priv struct DiffWord {
  key : String
  json : Json
  text : String
}

///|
priv struct WordDiffSpan {
  is_kept : Bool
  kept : Array[DiffWord]
  taken : Array[DiffWord]
  put : Array[DiffWord]
}

///|
fn j_words_of(node : Json) -> Array[DiffWord] {
  let words : Array[DiffWord] = []
  for child in j_content(node) {
    let cloned = j_clone_node(child)
    if j_type(child) != "text" {
      let cj = Json::object(cloned)
      let tc = j_node_text_content(child)
      words.push({
        key: "\u0001" + cj.stringify(),
        json: cj,
        text: if tc.length() > 0 { tc } else { "\uFFFC" },
      })
      continue
    }
    let marks_str = Json::array(j_marks(child)).stringify()
    for tok in tokenize_diff_words(j_text(child)) {
      let item : Map[String, Json] = Map([])
      for k, v in cloned {
        item.set(k, v)
      }
      item.set("text", Json::string(tok))
      words.push({
        key: marks_str + "\u0002" + tok,
        json: Json::object(item),
        text: tok,
      })
    }
  }
  words
}

///|
fn inked_words(words : Array[DiffWord]) -> Int {
  let mut sum = 0
  for w in words {
    sum = sum + trim_js_ws(w.text).length()
  }
  sum
}

///|
fn marked_word_json(w : DiffWord, mark : String) -> Json {
  let out = j_clone_node(w.json)
  let new_marks : Array[Json] = []
  let m : Map[String, Json] = Map([])
  m.set("type", Json::string(mark))
  new_marks.push(Json::object(m))
  for existing in j_marks(w.json) {
    new_marks.push(existing)
  }
  out.set("marks", Json::array(new_marks))
  Json::object(out)
}

///|
fn slice_diff_words(
  arr : Array[DiffWord],
  start : Int,
  end : Int,
) -> Array[DiffWord] {
  let out : Array[DiffWord] = []
  let s = max_int(0, min_int(start, arr.length()))
  let e = max_int(s, min_int(end, arr.length()))
  for i = s; i < e; i = i + 1 {
    out.push(arr[i])
  }
  out
}

///|
fn build_raw_word_spans(
  a : Array[DiffWord],
  b : Array[DiffWord],
) -> (Int, Int, Array[WordDiffSpan]) {
  let old_keys : Array[String] = []
  for w in a {
    old_keys.push(w.key)
  }
  let new_keys : Array[String] = []
  for w in b {
    new_keys.push(w.key)
  }
  let (prefix, suffix) = edit_window_internal(old_keys, new_keys)
  let old_mid = slice_strings(old_keys, prefix, old_keys.length() - suffix)
  let new_mid = slice_strings(new_keys, prefix, new_keys.length() - suffix)
  let spans : Array[WordDiffSpan] = []
  let mut at = 0
  for hunk in diff_indices_strings(old_mid, new_mid) {
    let taken_start = prefix + hunk.start1
    let put_start = prefix + hunk.start2
    if put_start > at {
      spans.push({
        is_kept: true,
        kept: slice_diff_words(b, at, put_start),
        taken: [],
        put: [],
      })
    }
    spans.push({
      is_kept: false,
      kept: [],
      taken: slice_diff_words(a, taken_start, taken_start + hunk.len1),
      put: slice_diff_words(b, put_start, put_start + hunk.len2),
    })
    at = put_start + hunk.len2
  }
  if at < b.length() {
    spans.push({
      is_kept: true,
      kept: slice_diff_words(b, at, b.length()),
      taken: [],
      put: [],
    })
  }
  (old_mid.length(), new_mid.length(), spans)
}

///|
fn finalize_word_spans(
  a : Array[DiffWord],
  b : Array[DiffWord],
  spans : Array[WordDiffSpan],
  bridge_map : Map[Int, Bool],
) -> (Array[Json], Double)? {
  let joined : Array[WordDiffSpan] = []
  let mut idx = 0
  while idx < spans.length() {
    let span = spans[idx]
    let should_bridge = match bridge_map.get(idx) {
      Some(true) => true
      _ => false
    }
    if span.is_kept &&
      should_bridge &&
      joined.length() > 0 &&
      !joined[joined.length() - 1].is_kept &&
      idx + 1 < spans.length() &&
      !spans[idx + 1].is_kept {
      let before = joined[joined.length() - 1]
      let after = spans[idx + 1]
      for w in span.kept {
        before.taken.push(w)
        before.put.push(w)
      }
      for w in after.taken {
        before.taken.push(w)
      }
      for w in after.put {
        before.put.push(w)
      }
      idx = idx + 2
      continue
    }
    if span.is_kept {
      let kc : Array[DiffWord] = []
      for w in span.kept {
        kc.push(w)
      }
      joined.push({ is_kept: true, kept: kc, taken: [], put: [] })
    } else {
      let tc : Array[DiffWord] = []
      for w in span.taken {
        tc.push(w)
      }
      let pc : Array[DiffWord] = []
      for w in span.put {
        pc.push(w)
      }
      joined.push({ is_kept: false, kept: [], taken: tc, put: pc })
    }
    idx = idx + 1
  }

  let mut kept = 0
  for span in joined {
    if span.is_kept {
      kept = kept + inked_words(span.kept)
    }
  }
  let ink_a = inked_words(a)
  let ink_b = inked_words(b)
  let shorter = min_int(ink_a, ink_b)
  if shorter > 0 && kept.to_double() / shorter.to_double() < KEPT_SHARE_MBT {
    return None
  }

  let out : Array[Json] = []
  let push_node = fn(node : Json) {
    if out.length() > 0 {
      let last = out[out.length() - 1]
      if j_type(last) == "text" &&
        j_type(node) == "text" &&
        !j_diff_separator(last) &&
        !j_diff_separator(node) &&
        Json::array(j_marks(last)).stringify() ==
          Json::array(j_marks(node)).stringify() {
        let merged = j_clone_node(last)
        merged.set("text", Json::string(j_text(last) + j_text(node)))
        out[out.length() - 1] = Json::object(merged)
        return
      }
    }
    out.push(Json::object(j_clone_node(node)))
  }

  let is_blank_word = fn(w : DiffWord) -> Bool {
    j_type(w.json) == "text" && is_blank(w.text)
  }

  let reads_words = fn(ws : Array[DiffWord]) -> String {
    let sb = StringBuilder()
    for w in ws {
      sb.write_string(w.text)
    }
    trim_js_ws(sb.to_string())
  }

  for span in joined {
    if span.is_kept {
      for w in span.kept {
        push_node(w.json)
      }
      continue
    }
    let taken = span.taken
    let put = span.put
    let mut from = 0
    let mut to = put.length()
    while from < to && is_blank_word(put[from]) {
      from = from + 1
    }
    while to > from && is_blank_word(put[to - 1]) {
      to = to - 1
    }
    for k = 0; k < from; k = k + 1 {
      push_node(put[k].json)
    }
    let mut start = 0
    let mut end = taken.length()
    if to > from {
      while start < end && is_blank_word(taken[start]) {
        start = start + 1
      }
      while end > start && is_blank_word(taken[end - 1]) {
        end = end - 1
      }
    }
    if reads_words(taken) != reads_words(put) && end > start {
      for k = start; k < end; k = k + 1 {
        push_node(marked_word_json(taken[k], "deleted"))
      }
      if to > from {
        let sep : Map[String, Json] = Map([])
        sep.set("type", Json::string("text"))
        sep.set("text", Json::string(" "))
        sep.set("diffSeparator", Json::boolean(true))
        push_node(Json::object(sep))
      }
    }
    for k = from; k < to; k = k + 1 {
      push_node(marked_word_json(put[k], "inserted"))
    }
    for k = to; k < put.length(); k = k + 1 {
      push_node(put[k].json)
    }
  }

  let all = ink_a + ink_b
  let alike = if all > 0 {
    let r = (2 * kept).to_double() / all.to_double()
    if r > JS_NUMBER_EPSILON { r } else { JS_NUMBER_EPSILON }
  } else {
    1.0
  }
  Some((out, alike))
}

///|
#export_name("prepareWordMergeJsonMbt")
pub fn prepare_word_merge_json_mbt(
  was_json : String,
  is_json : String,
) -> RawPreparedWordMerge {
  let empty_b : FixedArray[Bool] = FixedArray::from_array([])
  let empty_i : FixedArray[Int] = FixedArray::from_array([])
  let was = @json.parse(was_json) catch {
    _ =>
      return {
        old_middle_len: 0,
        new_middle_len: 0,
        span_is_kept: empty_b,
        span_kept_ink: empty_i,
        span_taken_ink: empty_i,
        span_put_ink: empty_i,
      }
  }
  let is_node = @json.parse(is_json) catch {
    _ =>
      return {
        old_middle_len: 0,
        new_middle_len: 0,
        span_is_kept: empty_b,
        span_kept_ink: empty_i,
        span_taken_ink: empty_i,
        span_put_ink: empty_i,
      }
  }
  let a = j_words_of(was)
  let b = j_words_of(is_node)
  let old_keys : Array[String] = []
  for w in a {
    old_keys.push(w.key)
  }
  let new_keys : Array[String] = []
  for w in b {
    new_keys.push(w.key)
  }
  let (prefix, suffix) = edit_window_internal(old_keys, new_keys)
  let old_middle_len = old_keys.length() - prefix - suffix
  let new_middle_len = new_keys.length() - prefix - suffix
  if old_middle_len + new_middle_len > 6000 {
    return {
      old_middle_len,
      new_middle_len,
      span_is_kept: empty_b,
      span_kept_ink: empty_i,
      span_taken_ink: empty_i,
      span_put_ink: empty_i,
    }
  }
  let (_, _, spans) = build_raw_word_spans(a, b)
  let is_kept_arr : Array[Bool] = []
  let kept_ink_arr : Array[Int] = []
  let taken_ink_arr : Array[Int] = []
  let put_ink_arr : Array[Int] = []
  for s in spans {
    is_kept_arr.push(s.is_kept)
    if s.is_kept {
      kept_ink_arr.push(inked_words(s.kept))
      taken_ink_arr.push(0)
      put_ink_arr.push(0)
    } else {
      kept_ink_arr.push(0)
      taken_ink_arr.push(inked_words(s.taken))
      put_ink_arr.push(inked_words(s.put))
    }
  }
  {
    old_middle_len,
    new_middle_len,
    span_is_kept: FixedArray::from_array(is_kept_arr),
    span_kept_ink: FixedArray::from_array(kept_ink_arr),
    span_taken_ink: FixedArray::from_array(taken_ink_arr),
    span_put_ink: FixedArray::from_array(put_ink_arr),
  }
}

///|
#export_name("finalizeWordMergeJsonMbt")
pub fn finalize_word_merge_json_mbt(
  was_json : String,
  is_json : String,
  bridge_span_indices : FixedArray[Int],
  bridge_decisions : FixedArray[Bool],
) -> RawFinalizedWordMerge? {
  let was = @json.parse(was_json) catch { _ => return None }
  let is_node = @json.parse(is_json) catch { _ => return None }
  let a = j_words_of(was)
  let b = j_words_of(is_node)
  let (_, _, spans) = build_raw_word_spans(a, b)
  let bridge_map : Map[Int, Bool] = Map([])
  let n = min_int(bridge_span_indices.length(), bridge_decisions.length())
  for i = 0; i < n; i = i + 1 {
    if bridge_decisions[i] {
      bridge_map.set(bridge_span_indices[i], true)
    }
  }
  match finalize_word_spans(a, b, spans, bridge_map) {
    None => None
    Some((content, alike)) =>
      Some({ content_json: Json::array(content).stringify(), alike })
  }
}

///|
fn j_merge_words_internal(was : Json, is_node : Json) -> (Array[Json], Double)? {
  let a = j_words_of(was)
  let b = j_words_of(is_node)
  let (old_mid_len, new_mid_len, spans) = build_raw_word_spans(a, b)
  if old_mid_len + new_mid_len > 6000 {
    return None
  }
  // Simulate the exact same sequential bridge pass as TS `wordsMerged`
  let joined : Array[WordDiffSpan] = []
  let mut idx = 0
  while idx < spans.length() {
    let span = spans[idx]
    if span.is_kept &&
      joined.length() > 0 &&
      !joined[joined.length() - 1].is_kept &&
      idx + 1 < spans.length() &&
      !spans[idx + 1].is_kept {
      let before = joined[joined.length() - 1]
      let after = spans[idx + 1]
      let size = inked_words(span.kept)
      let b_ink = max_int(inked_words(before.taken), inked_words(before.put))
      let a_ink = max_int(inked_words(after.taken), inked_words(after.put))
      if size <= 3 && size < b_ink && size < a_ink {
        for w in span.kept {
          before.taken.push(w)
          before.put.push(w)
        }
        for w in after.taken {
          before.taken.push(w)
        }
        for w in after.put {
          before.put.push(w)
        }
        idx = idx + 2
        continue
      }
    }
    if span.is_kept {
      let kc : Array[DiffWord] = []
      for w in span.kept {
        kc.push(w)
      }
      joined.push({ is_kept: true, kept: kc, taken: [], put: [] })
    } else {
      let tc : Array[DiffWord] = []
      for w in span.taken {
        tc.push(w)
      }
      let pc : Array[DiffWord] = []
      for w in span.put {
        pc.push(w)
      }
      joined.push({ is_kept: false, kept: [], taken: tc, put: pc })
    }
    idx = idx + 1
  }
  let empty_map : Map[Int, Bool] = Map([])
  finalize_word_spans(a, b, joined, empty_map)
}

///|
fn j_all_marked(node : Json, mark : String) -> Array[Json] {
  let out : Array[Json] = []
  for ch in j_content(node) {
    let c = j_clone_node(ch)
    let ms : Array[Json] = []
    let m : Map[String, Json] = Map([])
    m.set("type", Json::string(mark))
    ms.push(Json::object(m))
    for existing in j_marks(ch) {
      ms.push(existing)
    }
    c.set("marks", Json::array(ms))
    out.push(Json::object(c))
  }
  out
}

///|
fn j_related(was : Json, is_node : Json) -> Double {
  let wt = j_type(was)
  let it = j_type(is_node)
  if wt == it && wt == "table_row" {
    let wc = j_content(was)
    let ic = j_content(is_node)
    if wc.length() > 0 && ic.length() > 0 {
      let name = trim_js_ws(j_node_text_content(wc[0]))
      if name.length() > 0 && name == trim_js_ws(j_node_text_content(ic[0])) {
        return 1.0
      }
    }
  }
  let (both, shared, min_len) = shared_bag_counts_internal(
    bag_of_text_map(j_node_text_between(was)),
    bag_of_text_map(j_node_text_between(is_node)),
  )
  if !(min_len == 0 || shared * 2 >= min_len) {
    return 0.0
  }
  if wt == it && is_worded_type(wt) {
    return match j_merge_words_internal(was, is_node) {
      Some((_, alike)) => alike
      None => 0.0
    }
  }
  if both > JS_NUMBER_EPSILON { both } else { JS_NUMBER_EPSILON }
}

///|
fn j_merge_pair(was : Json, is_node : Json) -> Array[Json] {
  let wt = j_type(was)
  let it = j_type(is_node)
  if wt != it && !(is_cell_type(wt) && is_cell_type(it)) {
    return [j_whole_node(was, "removed"), j_whole_node(is_node, "added")]
  }
  let out_obj = j_clone_node(is_node)
  if is_worded_type(it) {
    if wt == it {
      match j_merge_words_internal(was, is_node) {
        Some((content, _)) => {
          let na : Map[String, Json] = Map([])
          match out_obj.get("attrs") {
            Some(Object(a)) =>
              for k, v in a {
                na.set(k, v)
              }
            _ => ()
          }
          na.set("change", Json::string("edited"))
          out_obj.set("attrs", Json::object(na))
          out_obj.set("content", Json::array(content))
          return [Json::object(out_obj)]
        }
        None => ()
      }
    }
    if is_cell_type(it) {
      let na : Map[String, Json] = Map([])
      match out_obj.get("attrs") {
        Some(Object(a)) =>
          for k, v in a {
            na.set(k, v)
          }
        _ => ()
      }
      na.set("change", Json::string("replaced"))
      out_obj.set("attrs", Json::object(na))
      let combined : Array[Json] = []
      for n in j_all_marked(was, "deleted") {
        combined.push(n)
      }
      for n in j_all_marked(is_node, "inserted") {
        combined.push(n)
      }
      out_obj.set("content", Json::array(combined))
      return [Json::object(out_obj)]
    }
    return [j_whole_node(was, "removed"), j_whole_node(is_node, "added")]
  }
  if it == "table_row" {
    let old_cells = j_content(was)
    let new_cells = j_content(is_node)
    let cells : Array[Json] = []
    let lim = max_int(old_cells.length(), new_cells.length())
    for i = 0; i < lim; i = i + 1 {
      if i < old_cells.length() && i < new_cells.length() {
        if old_cells[i].stringify() == new_cells[i].stringify() {
          cells.push(Json::object(j_clone_node(new_cells[i])))
        } else {
          cells.push(j_merge_pair(old_cells[i], new_cells[i])[0])
        }
      } else if i < new_cells.length() {
        cells.push(j_whole_node(new_cells[i], "added"))
      } else {
        cells.push(j_whole_node(old_cells[i], "removed"))
      }
    }
    out_obj.set("content", Json::array(cells))
    return [Json::object(out_obj)]
  }
  if is_textblock_type(it) || is_leaf_type(it) {
    return [j_whole_node(was, "removed"), j_whole_node(is_node, "added")]
  }
  let merged_content = j_merge_children(j_content(was), j_content(is_node))
  let checked_changed = it == "list_item" &&
    (match (j_attrs(was), j_attrs(is_node)) {
      (Some(wa), Some(ia)) => wa.get("checked") != ia.get("checked")
      (Some(wa), None) => wa.contains("checked")
      (None, Some(ia)) => ia.contains("checked")
      (None, None) => false
    })
  if checked_changed {
    let na : Map[String, Json] = Map([])
    match out_obj.get("attrs") {
      Some(Object(a)) =>
        for k, v in a {
          na.set(k, v)
        }
      _ => ()
    }
    na.set("change", Json::string("edited"))
    out_obj.set("attrs", Json::object(na))
  }
  out_obj.set("content", Json::array(merged_content))
  [Json::object(out_obj)]
}

///|
fn j_merge_children(old : Array[Json], now : Array[Json]) -> Array[Json] {
  let old_keys : Array[String] = []
  for n in old {
    old_keys.push(n.stringify())
  }
  let new_keys : Array[String] = []
  for n in now {
    new_keys.push(n.stringify())
  }
  let out : Array[Json] = []
  let mut kept = 0
  for hunk in diff_indices_strings(old_keys, new_keys) {
    while kept < hunk.start2 {
      out.push(Json::object(j_clone_node(now[kept])))
      kept = kept + 1
    }
    kept = hunk.start2 + hunk.len2
    let rem_len = hunk.len1
    let add_len = hunk.len2
    let pairs : FixedArray[RawAlignPair] = if rem_len > 0 &&
      add_len > 0 &&
      rem_len * add_len <= 2500 {
      let scores : Array[Double] = Array::make(rem_len * add_len, 0.0)
      for ri = 0; ri < rem_len; ri = ri + 1 {
        for ai = 0; ai < add_len; ai = ai + 1 {
          scores[ri * add_len + ai] = j_related(
            old[hunk.start1 + ri],
            now[hunk.start2 + ai],
          )
        }
      }
      align_from_scores_mbt(rem_len, add_len, FixedArray::from_array(scores))
    } else {
      FixedArray::from_array([])
    }
    let mut i = 0
    let mut j = 0
    for pair in pairs {
      while i < pair.removed_index {
        out.push(j_whole_node(old[hunk.start1 + i], "removed"))
        i = i + 1
      }
      while j < pair.added_index {
        out.push(j_whole_node(now[hunk.start2 + j], "added"))
        j = j + 1
      }
      for merged in j_merge_pair(
        old[hunk.start1 + pair.removed_index],
        now[hunk.start2 + pair.added_index],
      ) {
        out.push(merged)
      }
      i = pair.removed_index + 1
      j = pair.added_index + 1
    }
    while i < rem_len {
      out.push(j_whole_node(old[hunk.start1 + i], "removed"))
      i = i + 1
    }
    while j < add_len {
      out.push(j_whole_node(now[hunk.start2 + j], "added"))
      j = j + 1
    }
  }
  while kept < now.length() {
    out.push(Json::object(j_clone_node(now[kept])))
    kept = kept + 1
  }
  out
}

///|
fn j_node_has_change(node : Json) -> Bool {
  match j_change(node) {
    Some(s) => if s.length() > 0 { return true }
    None => ()
  }
  if j_has_mark_type(node, "inserted") || j_has_mark_type(node, "deleted") {
    return true
  }
  for ch in j_content(node) {
    if j_node_has_change(ch) {
      return true
    }
  }
  false
}

///|
fn j_title_of(node : Json) -> String {
  if j_diff_separator(node) || j_has_mark_type(node, "deleted") {
    return ""
  }
  match node {
    Object(m) =>
      match m.get("text") {
        Some(String(s)) => s
        _ => {
          let sb = StringBuilder()
          for ch in j_content(node) {
            sb.write_string(j_title_of(ch))
          }
          sb.to_string()
        }
      }
    _ => ""
  }
}

///|
#export_name("extractDiffSectionsJsonMbt")
pub fn extract_diff_sections_json_mbt(
  content_json : String,
) -> FixedArray[RawPageDocDiffSection] {
  let parsed = @json.parse(content_json) catch {
    _ => return FixedArray::from_array([])
  }
  let arr = match parsed {
    Array(a) => a
    _ => return FixedArray::from_array([])
  }
  let sections : Array[RawPageDocDiffSection] = []
  let mut title = ""
  let mut told = false
  for index = 0; index < arr.length(); index = index + 1 {
    let block = arr[index]
    if j_type(block) == "heading" && j_change(block) != Some("removed") {
      title = trim_js_ws(j_title_of(block))
      told = false
    }
    if told || !j_node_has_change(block) {
      continue
    }
    told = true
    sections.push({ title, index })
  }
  FixedArray::from_array(sections)
}

///|
fn j_wrap_doc(nodes : Array[Json]) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("type", Json::string("doc"))
  obj.set("content", Json::array(nodes))
  Json::object(obj)
}

///|
fn j_wrap_list(
  list : Json,
  items : Array[Json],
  has_order : Bool,
  order : Int,
) -> Json {
  let attrs : Map[String, Json] = Map([])
  match j_attrs(list) {
    Some(a) =>
      for k, v in a {
        if k != "change" {
          attrs.set(k, v)
        }
      }
    None => ()
  }
  let lt = j_type(list)
  if lt == "ordered_list" && has_order {
    attrs.set("order", Json::number(order.to_double()))
  }
  let list_obj : Map[String, Json] = Map([])
  list_obj.set("type", Json::string(lt))
  list_obj.set("attrs", Json::object(attrs))
  list_obj.set("content", Json::array(items))
  j_wrap_doc([Json::object(list_obj)])
}

///|
fn j_should_pair_rewrite_nodes(removed : Json, added : Json) -> Bool {
  if j_type(removed) != j_type(added) {
    return false
  }
  let old_text = trim_js_ws(j_node_plain_text_walk(removed, true))
  let new_text = trim_js_ws(j_node_plain_text_walk(added, false))
  if old_text.length() == 0 || new_text.length() == 0 {
    return false
  }
  let old_chars = count_code_points(old_text)
  let new_chars = count_code_points(new_text)
  let old_topic = lead_topic_mbt(old_text)
  let new_topic = lead_topic_mbt(new_text)
  if topics_alike_mbt(old_topic, new_topic) {
    return true
  }
  let (_, shared, min_len) = shared_bag_counts_internal(
    bag_of_text_map(old_text),
    bag_of_text_map(new_text),
  )
  if min_len >= 6 && shared.to_double() / min_len.to_double() >= 0.35 {
    return true
  }
  old_chars >= REWRITE_MIN_REMOVED_CHARS_MBT &&
  new_chars >= REWRITE_MIN_REMOVED_CHARS_MBT
}

///|
fn j_prune_unchanged_nested_lists(node : Json) -> Json {
  let children = j_content(node)
  if children.length() == 0 {
    return node
  }
  let next_content : Array[Json] = []
  for ch in children {
    let ct = j_type(ch)
    if (ct == "bullet_list" || ct == "ordered_list") && j_change(ch) is None {
      let changed_items : Array[Json] = []
      for item in j_content(ch) {
        if j_node_has_change(item) {
          changed_items.push(j_prune_unchanged_nested_lists(item))
        }
      }
      if changed_items.length() > 0 {
        let obj = j_clone_node(ch)
        obj.set("content", Json::array(changed_items))
        next_content.push(Json::object(obj))
      }
      continue
    }
    next_content.push(j_prune_unchanged_nested_lists(ch))
  }
  let out = j_clone_node(node)
  out.set("content", Json::array(next_content))
  Json::object(out)
}

///|
fn j_prune_unchanged_table_rows(table : Json) -> Json {
  let rows = j_content(table)
  if rows.length() <= 1 {
    return j_strip_outer_change(table)
  }
  let kept : Array[Json] = []
  for idx = 0; idx < rows.length(); idx = idx + 1 {
    if idx == 0 || j_node_has_change(rows[idx]) {
      kept.push(rows[idx])
    }
  }
  let out = j_clone_node(j_strip_outer_change(table))
  out.set("content", Json::array(kept))
  Json::object(out)
}

///|
priv struct RichDiffEntryInternal {
  block_id : String
  section : String
  kind : String
  doc : Json
  replaced_doc : Json?
  plain_text : String
  replaced_plain_text : String?
}

///|
fn make_rich_entry(
  block_id : String,
  section : String,
  kind : String,
  doc : Json,
  replaced_doc : Json?,
) -> RichDiffEntryInternal {
  let plain_text = trim_js_ws(j_node_plain_text_walk(doc, kind == "removed"))
  let replaced_plain_text = match replaced_doc {
    Some(rd) => Some(trim_js_ws(j_node_plain_text_walk(rd, true)))
    None => None
  }
  { block_id, section, kind, doc, replaced_doc, plain_text, replaced_plain_text }
}

///|
fn rich_entry_to_json(entry : RichDiffEntryInternal) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("blockId", Json::string(entry.block_id))
  obj.set("section", Json::string(entry.section))
  obj.set("kind", Json::string(entry.kind))
  obj.set("doc", entry.doc)
  match entry.replaced_doc {
    Some(rd) => obj.set("replacedDoc", rd)
    None => ()
  }
  obj.set("plainText", Json::string(entry.plain_text))
  match entry.replaced_plain_text {
    Some(rpt) => obj.set("replacedPlainText", Json::string(rpt))
    None => ()
  }
  Json::object(obj)
}

///|
fn extract_list_entries_internal(
  list : Json,
  block_id : String,
  section : String,
) -> Array[RichDiffEntryInternal] {
  let list_change = j_change(list)
  if list_change == Some("added") || list_change == Some("removed") {
    let kind = match list_change {
      Some(k) => k
      None => "changed"
    }
    return [
      make_rich_entry(
        block_id,
        section,
        kind,
        j_wrap_doc([j_strip_outer_change(list)]),
        None,
      ),
    ]
  }
  let items = j_content(list)
  let entries : Array[RichDiffEntryInternal] = []
  let mut order = match j_attrs(list) {
    Some(a) =>
      match a.get("order") {
        Some(Number(n, ..)) => n.to_int()
        _ => 1
      }
    None => 1
  }
  let mut i = 0
  while i < items.length() {
    let item = items[i]
    let item_change = j_change(item)
    let item_order = order
    if item_change != Some("removed") {
      order = order + 1
    }
    if !j_node_has_change(item) {
      i = i + 1
      continue
    }
    if item_change == Some("removed") {
      if i + 1 < items.length() {
        let next = items[i + 1]
        if j_change(next) == Some("added") &&
          j_should_pair_rewrite_nodes(item, next) {
          let next_order = item_order
          order = order + 1
          i = i + 2
          entries.push(
            make_rich_entry(
              block_id,
              section,
              "changed",
              j_wrap_list(list, [j_strip_outer_change(next)], true, next_order),
              Some(
                j_wrap_list(
                  list,
                  [j_strip_outer_change(item)],
                  true,
                  item_order,
                ),
              ),
            ),
          )
          continue
        }
      }
      entries.push(
        make_rich_entry(
          block_id,
          section,
          "removed",
          j_wrap_list(list, [j_strip_outer_change(item)], true, item_order),
          None,
        ),
      )
      i = i + 1
      continue
    }
    if item_change == Some("added") {
      let batch : Array[Json] = [j_strip_outer_change(item)]
      while i + 1 < items.length() && j_change(items[i + 1]) == Some("added") {
        i = i + 1
        order = order + 1
        batch.push(j_strip_outer_change(items[i]))
      }
      entries.push(
        make_rich_entry(
          block_id,
          section,
          "added",
          j_wrap_list(list, batch, true, item_order),
          None,
        ),
      )
      i = i + 1
      continue
    }
    let children = j_content(item)
    if children.length() == 2 &&
      j_change(children[0]) == Some("removed") &&
      j_change(children[1]) == Some("added") &&
      j_type(children[0]) == j_type(children[1]) {
      let after_obj = j_clone_node(j_strip_outer_change(item))
      after_obj.set("content", Json::array([j_strip_outer_change(children[1])]))
      let before_obj = j_clone_node(j_strip_outer_change(item))
      before_obj.set(
        "content",
        Json::array([j_strip_outer_change(children[0])]),
      )
      entries.push(
        make_rich_entry(
          block_id,
          section,
          "changed",
          j_wrap_list(list, [Json::object(after_obj)], true, item_order),
          Some(j_wrap_list(list, [Json::object(before_obj)], true, item_order)),
        ),
      )
      i = i + 1
      continue
    }
    entries.push(
      make_rich_entry(
        block_id,
        section,
        "changed",
        j_wrap_list(
          list,
          [j_prune_unchanged_nested_lists(item)],
          true,
          item_order,
        ),
        None,
      ),
    )
    i = i + 1
  }
  entries
}

///|
#export_name("extractRichDiffRawJsonMbt")
pub fn extract_rich_diff_raw_json_mbt(
  diff_doc_json : String,
  before_md : String,
  after_md : String,
) -> RawRichDiffPlan {
  let doc = @json.parse(diff_doc_json) catch {
    _ => return { plan_json: "[]", remaining_count: 0, candidate_count: 0 }
  }
  let blocks = j_content(doc)
  let headings : Array[RawPageBlock] = []
  for b in page_blocks_arr(after_md) {
    if b.depth > 0 {
      headings.push(b)
    }
  }
  let old_headings : Array[RawPageBlock] = []
  for b in page_blocks_arr(before_md) {
    if b.depth > 0 {
      old_headings.push(b)
    }
  }
  let mut next_heading = 0
  let mut old_heading = 0
  let mut block_id = ""
  let mut section = ""
  let raw_entries : Array[RichDiffEntryInternal] = []
  let mut has_pending_heading = false
  let mut pending_bid = ""
  let mut pending_sec = ""
  let mut pending_node : Json = Json::null()
  let mut pending_start_count = 0

  let flush_pending = fn() {
    if !has_pending_heading {
      return
    }
    if raw_entries.length() == pending_start_count {
      raw_entries.push(
        make_rich_entry(
          pending_bid,
          pending_sec,
          "added",
          j_wrap_doc([j_strip_outer_change(pending_node)]),
          None,
        ),
      )
    }
    has_pending_heading = false
  }

  let mut i = 0
  while i < blocks.length() {
    let block = blocks[i]
    let change = j_change(block)
    let bt = j_type(block)
    if bt == "heading" {
      let prev_h : RawPageBlock? = if change != Some("added") &&
        old_heading < old_headings.length() {
        let h = old_headings[old_heading]
        old_heading = old_heading + 1
        Some(h)
      } else {
        None
      }
      flush_pending()
      if change != Some("removed") {
        section = trim_js_ws(j_title_of(block))
        block_id = if next_heading < headings.length() {
          let h = headings[next_heading]
          next_heading = next_heading + 1
          h.id
        } else {
          ""
        }
        if change == Some("edited") {
          raw_entries.push(
            make_rich_entry(
              block_id,
              section,
              "changed",
              j_wrap_doc([j_strip_outer_change(block)]),
              None,
            ),
          )
        } else if change == Some("added") {
          has_pending_heading = true
          pending_bid = block_id
          pending_sec = section
          pending_node = block
          pending_start_count = raw_entries.length()
        }
        i = i + 1
        continue
      }
      if i + 1 < blocks.length() {
        let next = blocks[i + 1]
        if j_type(next) == "heading" && j_change(next) == Some("added") {
          section = trim_js_ws(j_title_of(next))
          block_id = if next_heading < headings.length() {
            let h = headings[next_heading]
            next_heading = next_heading + 1
            h.id
          } else {
            ""
          }
          i = i + 2
          raw_entries.push(
            make_rich_entry(
              block_id,
              section,
              "changed",
              j_wrap_doc([j_strip_outer_change(next)]),
              Some(j_wrap_doc([j_strip_outer_change(block)])),
            ),
          )
          continue
        }
      }
      section = trim_js_ws(j_title_of(block))
      block_id = match prev_h {
        Some(h) => h.id
        None => ""
      }
      raw_entries.push(
        make_rich_entry(
          block_id,
          section,
          "removed",
          j_wrap_doc([j_strip_outer_change(block)]),
          None,
        ),
      )
      i = i + 1
      continue
    }

    if !j_node_has_change(block) {
      i = i + 1
      continue
    }

    if bt == "bullet_list" || bt == "ordered_list" {
      if change == Some("removed") && i + 1 < blocks.length() {
        let next = blocks[i + 1]
        if j_type(next) == bt && j_change(next) == Some("added") {
          i = i + 2
          let merged_obj = j_clone_node(j_strip_outer_change(next))
          merged_obj.set(
            "content",
            Json::array(j_merge_children(j_content(block), j_content(next))),
          )
          for e in extract_list_entries_internal(
            Json::object(merged_obj),
            block_id,
            section,
          ) {
            raw_entries.push(e)
          }
          continue
        }
      }
      for e in extract_list_entries_internal(block, block_id, section) {
        raw_entries.push(e)
      }
      i = i + 1
      continue
    }

    if bt == "table" {
      if change == Some("added") || change == Some("removed") {
        let kind = match change {
          Some(k) => k
          None => "changed"
        }
        raw_entries.push(
          make_rich_entry(
            block_id,
            section,
            kind,
            j_wrap_doc([j_strip_outer_change(block)]),
            None,
          ),
        )
      } else {
        raw_entries.push(
          make_rich_entry(
            block_id,
            section,
            "changed",
            j_wrap_doc([j_prune_unchanged_table_rows(block)]),
            None,
          ),
        )
      }
      i = i + 1
      continue
    }

    if change == Some("removed") {
      if i + 1 < blocks.length() {
        let next = blocks[i + 1]
        if j_change(next) == Some("added") &&
          j_should_pair_rewrite_nodes(block, next) {
          i = i + 2
          raw_entries.push(
            make_rich_entry(
              block_id,
              section,
              "changed",
              j_wrap_doc([j_strip_outer_change(next)]),
              Some(j_wrap_doc([j_strip_outer_change(block)])),
            ),
          )
          continue
        }
      }
      raw_entries.push(
        make_rich_entry(
          block_id,
          section,
          "removed",
          j_wrap_doc([j_strip_outer_change(block)]),
          None,
        ),
      )
      i = i + 1
      continue
    }

    if change == Some("added") {
      raw_entries.push(
        make_rich_entry(
          block_id,
          section,
          "added",
          j_wrap_doc([j_strip_outer_change(block)]),
          None,
        ),
      )
      i = i + 1
      continue
    }

    raw_entries.push(
      make_rich_entry(
        block_id,
        section,
        "changed",
        j_wrap_doc([j_strip_outer_change(block)]),
        None,
      ),
    )
    i = i + 1
  }
  flush_pending()

  // Suppress pure same-section moves (identical removed + added blocks) in O(n)
  let removed_indices : Array[Int] = []
  let added_indices : Array[Int] = []
  let identical : Map[String, Array[Int]] = Map([])
  let identity = fn(e : RichDiffEntryInternal) -> String {
    Json::array([Json::string(e.block_id), e.doc]).stringify()
  }
  for idx = 0; idx < raw_entries.length(); idx = idx + 1 {
    let e = raw_entries[idx]
    if e.kind == "removed" {
      removed_indices.push(idx)
    } else if e.kind == "added" {
      added_indices.push(idx)
      let key = identity(e)
      match identical.get(key) {
        Some(arr) => arr.push(idx)
        None => identical.set(key, [idx])
      }
    }
  }
  let suppressed : Map[Int, Bool] = Map([])
  for idx in removed_indices {
    let key = identity(raw_entries[idx])
    match identical.get(key) {
      Some(arr) =>
        match arr.pop() {
          Some(matched) => {
            suppressed.set(idx, true)
            suppressed.set(matched, true)
          }
          None => ()
        }
      None => ()
    }
  }
  let kept_entries : Array[Json] = []
  let mut rem_count = 0
  let mut add_count = 0
  for idx = 0; idx < raw_entries.length(); idx = idx + 1 {
    if suppressed.contains(idx) {
      continue
    }
    let e = raw_entries[idx]
    if e.kind == "removed" {
      rem_count = rem_count + 1
    } else if e.kind == "added" {
      add_count = add_count + 1
    }
    kept_entries.push(rich_entry_to_json(e))
  }
  {
    plan_json: Json::array(kept_entries).stringify(),
    remaining_count: rem_count,
    candidate_count: add_count,
  }
}

///|
#export_name("finishRichDiffReconcileJsonMbt")
pub fn finish_rich_diff_reconcile_json_mbt(
  plan_json : String,
  allow_rewrite_pairing : Bool,
) -> String {
  if !allow_rewrite_pairing {
    return plan_json
  }
  let parsed = @json.parse(plan_json) catch { _ => return plan_json }
  let arr = match parsed {
    Array(a) => a
    _ => return plan_json
  }
  let remaining : Array[Int] = []
  let candidates : Array[Int] = []
  for idx = 0; idx < arr.length(); idx = idx + 1 {
    match arr[idx] {
      Object(m) =>
        match m.get("kind") {
          Some(String("removed")) => remaining.push(idx)
          Some(String("added")) => candidates.push(idx)
          _ => ()
        }
      _ => ()
    }
  }
  let suppressed : Map[Int, Bool] = Map([])
  let rewrite_added : Map[Int, Json] = Map([])
  for i in remaining {
    let rem_obj = match arr[i] {
      Object(m) => m
      _ => continue
    }
    let rem_doc = match rem_obj.get("doc") {
      Some(d) => d
      None => continue
    }
    let rem_content = j_content(rem_doc)
    if rem_content.length() == 0 {
      continue
    }
    let rem_root = rem_content[0]
    let rem_bid = match rem_obj.get("blockId") {
      Some(String(s)) => s
      _ => ""
    }
    let rem_plain = match rem_obj.get("plainText") {
      Some(String(s)) => s
      _ => ""
    }
    let rem_bag = bag_of_text_map(j_node_text_between(rem_root))
    let rem_topic = lead_topic_mbt(rem_plain)
    let mut best_index = -1
    let mut best_score = 0.0
    for j in candidates {
      if rewrite_added.contains(j) {
        continue
      }
      let add_obj = match arr[j] {
        Object(m) => m
        _ => continue
      }
      let add_bid = match add_obj.get("blockId") {
        Some(String(s)) => s
        _ => ""
      }
      if add_bid != rem_bid {
        continue
      }
      let add_doc = match add_obj.get("doc") {
        Some(d) => d
        None => continue
      }
      let add_content = j_content(add_doc)
      if add_content.length() == 0 {
        continue
      }
      let add_root = add_content[0]
      if j_type(add_root) != j_type(rem_root) {
        continue
      }
      let add_plain = match add_obj.get("plainText") {
        Some(String(s)) => s
        _ => ""
      }
      let same_topic = topics_alike_mbt(rem_topic, lead_topic_mbt(add_plain))
      let (_, shared, min_len) = shared_bag_counts_internal(
        rem_bag,
        bag_of_text_map(j_node_text_between(add_root)),
      )
      let share = if min_len > 0 {
        shared.to_double() / min_len.to_double()
      } else {
        0.0
      }
      let qualifies = min_len >= 6 &&
        (share >= 0.5 || (same_topic && share >= 0.35))
      if !qualifies {
        continue
      }
      let score = share + (if same_topic { 0.1 } else { 0.0 })
      if score > best_score {
        best_score = score
        best_index = j
      }
    }
    if best_index >= 0 {
      let add_obj = match arr[best_index] {
        Object(m) => m
        _ => continue
      }
      let add_bid = match add_obj.get("blockId") {
        Some(String(s)) => s
        _ => ""
      }
      let add_sec = match add_obj.get("section") {
        Some(String(s)) => s
        _ => ""
      }
      let add_doc = match add_obj.get("doc") {
        Some(d) => d
        None => continue
      }
      suppressed.set(i, true)
      rewrite_added.set(
        best_index,
        rich_entry_to_json(
          make_rich_entry(add_bid, add_sec, "changed", add_doc, Some(rem_doc)),
        ),
      )
    }
  }
  let out : Array[Json] = []
  for idx = 0; idx < arr.length(); idx = idx + 1 {
    if suppressed.contains(idx) {
      continue
    }
    match rewrite_added.get(idx) {
      Some(replaced) => out.push(replaced)
      None => out.push(arr[idx])
    }
  }
  Json::array(out).stringify()
}
