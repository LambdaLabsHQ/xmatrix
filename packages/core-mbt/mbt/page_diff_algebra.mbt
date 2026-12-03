// Formal Page Doc Diff alignment budgets, shared-word thresholds, and
// chance-kept bridge merging invariants. Proved by Z3 via `moon prove`.

///|
#export_name("page_diff_align_budget_ok")
pub fn page_diff_align_budget_ok(removed_len : Int, added_len : Int) -> Bool where {
  proof_require: removed_len >= 0 && removed_len <= 10000,
  proof_require: added_len >= 0 && added_len <= 10000,
  proof_ensure: res => if removed_len == 0 || added_len == 0 { !res } else { true },
  proof_ensure: res => if res { removed_len * added_len <= 2500 } else { true },
} {
  removed_len > 0 && added_len > 0 && removed_len * added_len <= 2500
}

///|
#export_name("page_diff_block_words_ok")
pub fn page_diff_block_words_ok(a_len : Int, b_len : Int) -> Bool where {
  proof_require: a_len >= 0 && a_len <= 100000,
  proof_require: b_len >= 0 && b_len <= 100000,
  proof_ensure: res => if a_len + b_len > 6000 { !res } else { res },
} {
  a_len + b_len <= 6000
}

///|
#export_name("page_diff_word_share_meets_half")
pub fn page_diff_word_share_meets_half(
  shared_count : Int,
  min_len : Int,
) -> Bool where {
  proof_require: shared_count >= 0 && shared_count <= 1000000,
  proof_require: min_len >= 0 && min_len <= 1000000,
  proof_ensure: res => if min_len == 0 { res } else { true },
  proof_ensure: res => if min_len > 0 && shared_count == 0 { !res } else { true },
  proof_ensure: res => if min_len > 0 && shared_count >= min_len { res } else { true },
} {
  min_len == 0 || shared_count * 2 >= min_len
}

///|
#export_name("page_diff_should_bridge_kept")
pub fn page_diff_should_bridge_kept(
  kept_ink : Int,
  before_max_ink : Int,
  after_max_ink : Int,
) -> Bool where {
  proof_require: kept_ink >= 0,
  proof_require: before_max_ink >= 0,
  proof_require: after_max_ink >= 0,
  proof_ensure: res => if kept_ink > 3 { !res } else { true },
  proof_ensure: res => if res { kept_ink < before_max_ink && kept_ink < after_max_ink } else { true },
} {
  kept_ink <= 3 && kept_ink < before_max_ink && kept_ink < after_max_ink
}
