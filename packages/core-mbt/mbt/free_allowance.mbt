///|
/// Formally verified per-account monthly Free Collaboration Credits allowance
/// and cross-Space usage attribution conservation algebra.
///
/// Warning level codes:
///   0 = healthy (> 20% remaining)
///   1 = low     (> 0 and remaining * 5 <= monthly_limit)
///   2 = used    (remaining == 0, Free writes blocked until next UTC month or Pro upgrade)

///|
pub(all) struct FreeAllowanceSnapshot {
  used : Int
  remaining : Int
  exhausted : Bool
  warning_level : Int
}

///|
#export_name("free_allowance_snapshot")
pub fn free_allowance_snapshot(
  stored_period_ym : Int,
  current_period_ym : Int,
  stored_used : Int,
  monthly_limit : Int,
) -> FreeAllowanceSnapshot where {
  proof_require: stored_period_ym >= 0 &&
    current_period_ym >= 200001 &&
    stored_used >= 0 &&
    monthly_limit > 0 &&
    monthly_limit <= 100000000,
  proof_ensure: res => res.used >= 0 && res.remaining >= 0 && res.remaining <= monthly_limit,
  proof_ensure: res => if stored_period_ym < current_period_ym {
    res.used == 0 && res.remaining == monthly_limit && !res.exhausted && res.warning_level == 0
  } else {
    res.used == stored_used &&
    (if stored_used >= monthly_limit {
      res.remaining == 0 && res.exhausted && res.warning_level == 2
    } else {
      res.remaining == monthly_limit - stored_used &&
      res.used + res.remaining == monthly_limit &&
      !res.exhausted &&
      (if res.remaining * 5 <= monthly_limit {
        res.warning_level == 1
      } else {
        res.warning_level == 0
      })
    })
  },
} {
  let used = if stored_period_ym < current_period_ym { 0 } else { stored_used }
  let remaining = if used >= monthly_limit { 0 } else { monthly_limit - used }
  let exhausted = remaining == 0
  let warning_level = if remaining == 0 {
    2
  } else if remaining * 5 <= monthly_limit {
    1
  } else {
    0
  }
  { used, remaining, exhausted, warning_level }
}

///|
pub(all) struct FreeUsageAttribution {
  this_space_used : Int
  other_spaces_used : Int
}

///|
/// Conservation split between this Space's itemized Free credits and the
/// account owner's remaining monthly Free credits spent in other Spaces
/// (including Free Spaces deleted earlier in the same UTC month).
#export_name("free_usage_attribution_split")
pub fn free_usage_attribution_split(
  account_used : Int,
  space_itemized_used : Int,
) -> FreeUsageAttribution where {
  proof_require: account_used >= 0 && space_itemized_used >= 0,
  proof_ensure: res => res.this_space_used == space_itemized_used && res.other_spaces_used >= 0,
  proof_ensure: res => if space_itemized_used <= account_used {
    res.this_space_used + res.other_spaces_used == account_used
  } else {
    res.other_spaces_used == 0
  },
} {
  let other_spaces_used = if space_itemized_used <= account_used {
    account_used - space_itemized_used
  } else {
    0
  }
  { this_space_used: space_itemized_used, other_spaces_used }
}
