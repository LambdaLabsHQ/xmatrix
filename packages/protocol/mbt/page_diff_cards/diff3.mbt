///|
/// Exact port of `node-diff3`'s LCS, `diffComm`, `diffIndices`, `diff3MergeRegions`,
/// and `diff3Merge` for deterministic 100%-parity diffs and 3-way merges in MoonBit.
priv struct LcsNode {
  buffer1_index : Int
  buffer2_index : Int
  chain : LcsNode?
}

///|
priv struct DiffCommPart {
  is_common : Bool
  common : Array[String]
  buffer1 : Array[String]
  buffer2 : Array[String]
}

///|
priv struct DiffIndexHunk {
  start1 : Int
  len1 : Int
  start2 : Int
  len2 : Int
}

///|
priv struct Diff3Hunk {
  is_a : Bool
  o_start : Int
  o_length : Int
  ab_start : Int
  ab_length : Int
}

///|
priv struct Diff3MergeRegion {
  is_ok : Bool
  ok : Array[String]
  a : Array[String]
  o : Array[String]
  b : Array[String]
}

///|
fn lcs_strings(buffer1 : Array[String], buffer2 : Array[String]) -> LcsNode {
  let eq : Map[String, Array[Int]] = Map([])
  for j = 0; j < buffer2.length(); j = j + 1 {
    let item = buffer2[j]
    match eq.get(item) {
      Some(indices) => indices.push(j)
      None => eq.set(item, [j])
    }
  }
  let null_result : LcsNode = {
    buffer1_index: -1,
    buffer2_index: -1,
    chain: None,
  }
  let candidates : Array[LcsNode] = [null_result]
  for i = 0; i < buffer1.length(); i = i + 1 {
    let item = buffer1[i]
    match eq.get(item) {
      None => continue
      Some(buffer2_indices) => {
        let mut r = 0
        let mut c = candidates[0]
        for idx = 0; idx < buffer2_indices.length(); idx = idx + 1 {
          let j = buffer2_indices[idx]
          let mut s = r
          while s < candidates.length() {
            if candidates[s].buffer2_index < j &&
              (
                s == candidates.length() - 1 ||
                candidates[s + 1].buffer2_index > j
              ) {
              break
            }
            s = s + 1
          }
          if s < candidates.length() {
            let new_cand : LcsNode = {
              buffer1_index: i,
              buffer2_index: j,
              chain: Some(candidates[s]),
            }
            if r == candidates.length() {
              candidates.push(c)
            } else {
              candidates[r] = c
            }
            r = s + 1
            c = new_cand
            if r == candidates.length() {
              break
            }
          }
        }
        if r == candidates.length() {
          candidates.push(c)
        } else {
          candidates[r] = c
        }
      }
    }
  }
  candidates[candidates.length() - 1]
}

///|
fn reverse_strings(arr : Array[String]) -> Array[String] {
  let n = arr.length()
  let out : Array[String] = Array::make(n, "")
  for i = 0; i < n; i = i + 1 {
    out[i] = arr[n - 1 - i]
  }
  out
}

///|
fn slice_strings(arr : Array[String], start : Int, end : Int) -> Array[String] {
  let s = if start < 0 { 0 } else if start > arr.length() { arr.length() } else { start }
  let e = if end < s { s } else if end > arr.length() { arr.length() } else { end }
  let len = e - s
  let out : Array[String] = Array::make(len, "")
  for i = 0; i < len; i = i + 1 {
    out[i] = arr[s + i]
  }
  out
}

///|
fn diff_comm_strings(
  buffer1 : Array[String],
  buffer2 : Array[String],
) -> Array[DiffCommPart] {
  let lcs = lcs_strings(buffer1, buffer2)
  let rev_result : Array[DiffCommPart] = []
  let mut tail1 = buffer1.length()
  let mut tail2 = buffer2.length()
  let mut common : Array[String] = []
  let flush_common = fn() {
    if common.length() > 0 {
      rev_result.push({
        is_common: true,
        common: reverse_strings(common),
        buffer1: [],
        buffer2: [],
      })
      common = []
    }
  }
  let mut cur : LcsNode? = Some(lcs)
  while true {
    match cur {
      None => break
      Some(candidate) => {
        let diff1 : Array[String] = []
        let diff2 : Array[String] = []
        while tail1 - 1 > candidate.buffer1_index {
          tail1 = tail1 - 1
          diff1.push(buffer1[tail1])
        }
        tail1 = tail1 - 1
        while tail2 - 1 > candidate.buffer2_index {
          tail2 = tail2 - 1
          diff2.push(buffer2[tail2])
        }
        tail2 = tail2 - 1
        if diff1.length() > 0 || diff2.length() > 0 {
          flush_common()
          rev_result.push({
            is_common: false,
            common: [],
            buffer1: reverse_strings(diff1),
            buffer2: reverse_strings(diff2),
          })
        }
        if tail1 >= 0 {
          common.push(buffer1[tail1])
        }
        cur = candidate.chain
      }
    }
  }
  flush_common()
  let out : Array[DiffCommPart] = []
  let mut i = rev_result.length() - 1
  while i >= 0 {
    out.push(rev_result[i])
    i = i - 1
  }
  out
}

///|
fn diff_indices_strings(
  buffer1 : Array[String],
  buffer2 : Array[String],
) -> Array[DiffIndexHunk] {
  let lcs = lcs_strings(buffer1, buffer2)
  let rev_result : Array[DiffIndexHunk] = []
  let mut tail1 = buffer1.length()
  let mut tail2 = buffer2.length()
  let mut cur : LcsNode? = Some(lcs)
  while true {
    match cur {
      None => break
      Some(candidate) => {
        let mismatch1 = tail1 - candidate.buffer1_index - 1
        let mismatch2 = tail2 - candidate.buffer2_index - 1
        tail1 = candidate.buffer1_index
        tail2 = candidate.buffer2_index
        if mismatch1 > 0 || mismatch2 > 0 {
          rev_result.push({
            start1: tail1 + 1,
            len1: mismatch1,
            start2: tail2 + 1,
            len2: mismatch2,
          })
        }
        cur = candidate.chain
      }
    }
  }
  let out : Array[DiffIndexHunk] = []
  let mut i = rev_result.length() - 1
  while i >= 0 {
    out.push(rev_result[i])
    i = i - 1
  }
  out
}

///|
fn string_arrays_equal(a : Array[String], b : Array[String]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i = 0; i < a.length(); i = i + 1 {
    if a[i] != b[i] {
      return false
    }
  }
  true
}

///|
fn diff3_merge_strings(
  a : Array[String],
  o : Array[String],
  b : Array[String],
) -> Array[Diff3MergeRegion] {
  let hunks : Array[Diff3Hunk] = []
  for h in diff_indices_strings(o, a) {
    hunks.push({
      is_a: true,
      o_start: h.start1,
      o_length: h.len1,
      ab_start: h.start2,
      ab_length: h.len2,
    })
  }
  for h in diff_indices_strings(o, b) {
    hunks.push({
      is_a: false,
      o_start: h.start1,
      o_length: h.len1,
      ab_start: h.start2,
      ab_length: h.len2,
    })
  }
  // Stable sort by o_start (matching JS Array.prototype.sort((x, y) => x.oStart - y.oStart)).
  hunks.sort_by(fn(x, y) { x.o_start - y.o_start })

  let results : Array[Diff3MergeRegion] = []
  let mut ok_buffer : Array[String] = []
  let flush_ok = fn() {
    if ok_buffer.length() > 0 {
      results.push({ is_ok: true, ok: ok_buffer, a: [], o: [], b: [] })
      ok_buffer = []
    }
  }
  let push_ok_slice = fn(arr : Array[String], start : Int, end : Int) {
    let s = if start < 0 { 0 } else if start > arr.length() { arr.length() } else { start }
    let e = if end < s { s } else if end > arr.length() { arr.length() } else { end }
    for idx = s; idx < e; idx = idx + 1 {
      ok_buffer.push(arr[idx])
    }
  }

  let mut curr_offset = 0
  let mut hi = 0
  while hi < hunks.length() {
    let hunk = hunks[hi]
    hi = hi + 1
    let region_start = hunk.o_start
    let mut region_end = hunk.o_start + hunk.o_length
    let region_hunks : Array[Diff3Hunk] = [hunk]
    if region_start > curr_offset {
      push_ok_slice(o, curr_offset, region_start)
      curr_offset = region_start
    }
    while hi < hunks.length() {
      let next_hunk = hunks[hi]
      if next_hunk.o_start > region_end {
        break
      }
      region_end = max_int(region_end, next_hunk.o_start + next_hunk.o_length)
      region_hunks.push(next_hunk)
      hi = hi + 1
    }
    if region_hunks.length() == 1 {
      if hunk.ab_length > 0 {
        let buf = if hunk.is_a { a } else { b }
        push_ok_slice(buf, hunk.ab_start, hunk.ab_start + hunk.ab_length)
      }
    } else {
      let mut a_min_ab = a.length()
      let mut a_max_ab = -1
      let mut a_min_o = o.length()
      let mut a_max_o = -1
      let mut b_min_ab = b.length()
      let mut b_max_ab = -1
      let mut b_min_o = o.length()
      let mut b_max_o = -1
      for rh in region_hunks {
        let o_s = rh.o_start
        let o_e = o_s + rh.o_length
        let ab_s = rh.ab_start
        let ab_e = ab_s + rh.ab_length
        if rh.is_a {
          a_min_ab = min_int(ab_s, a_min_ab)
          a_max_ab = max_int(ab_e, a_max_ab)
          a_min_o = min_int(o_s, a_min_o)
          a_max_o = max_int(o_e, a_max_o)
        } else {
          b_min_ab = min_int(ab_s, b_min_ab)
          b_max_ab = max_int(ab_e, b_max_ab)
          b_min_o = min_int(o_s, b_min_o)
          b_max_o = max_int(o_e, b_max_o)
        }
      }
      let a_start = a_min_ab + (region_start - a_min_o)
      let a_end = a_max_ab + (region_end - a_max_o)
      let b_start = b_min_ab + (region_start - b_min_o)
      let b_end = b_max_ab + (region_end - b_max_o)
      let a_content = slice_strings(a, a_start, a_end)
      let b_content = slice_strings(b, b_start, b_end)
      if string_arrays_equal(a_content, b_content) {
        for item in a_content {
          ok_buffer.push(item)
        }
      } else {
        flush_ok()
        results.push({
          is_ok: false,
          ok: [],
          a: a_content,
          o: slice_strings(o, region_start, region_end),
          b: b_content,
        })
      }
    }
    curr_offset = region_end
  }
  if o.length() > curr_offset {
    push_ok_slice(o, curr_offset, o.length())
  }
  flush_ok()
  results
}
