///|
/// Formally verified Notion-aligned dual-pool AI Credits ledger algebra:
/// - Business tier: monthly UTC per-seat Standard (Auto) + Select pools, backed
///   by Space-shared monthly-reset ($10/1k) and non-expiring ($13/1k) pools.
/// - Free / Pro tiers: account-level lifetime one-time Auto trial cap (never
///   resets on UTC month rollover or Space recreation); Select tier forbidden.
/// - Reserve waterfall: included -> monthly_pack -> permanent_pack (Business),
///   or trial (Free/Pro Auto).
/// - Finalize refund reverse-waterfall: permanent_pack -> monthly_pack ->
///   included -> trial, with cross-month guard preventing expired monthly
///   credits from being re-minted into a new UTC month.
///
/// Reject codes:
///   0 = ok
///   1 = ai_business_required
///   2 = ai_trial_exhausted
///   3 = ai_credits_exhausted
///
/// Pool codes:
///   0 = trial
///   1 = standard
///   2 = select
///   3 = space_shared
///
/// Outcome codes:
///   0 = completed
///   1 = failed_refundable
///   2 = aborted_ambiguous

///|
pub(all) struct AiDualPoolSnapshot {
  standard_included : Int
  standard_used : Int
  standard_remaining : Int
  select_included : Int
  select_used : Int
  select_remaining : Int
  monthly_pack_balance : Int
  monthly_pack_used : Int
  permanent_pack_balance : Int
  permanent_pack_used : Int
  trial_limit : Int
  trial_used : Int
  trial_remaining : Int
}

///|
#export_name("ai_dual_pool_snapshot")
pub fn ai_dual_pool_snapshot(
  is_business : Bool,
  seats : Int,
  standard_per_seat : Int,
  select_per_seat : Int,
  stored_period_ym : Int,
  current_period_ym : Int,
  stored_standard_used : Int,
  stored_select_used : Int,
  stored_monthly_pack_balance : Int,
  stored_monthly_pack_used : Int,
  permanent_pack_balance : Int,
  stored_permanent_pack_used : Int,
  trial_limit : Int,
  trial_used : Int,
) -> AiDualPoolSnapshot where {
  proof_require: seats >= 1 &&
    seats <= 99 &&
    standard_per_seat >= 0 &&
    standard_per_seat <= 100000 &&
    select_per_seat >= 0 &&
    select_per_seat <= 100000 &&
    stored_period_ym >= 0 &&
    current_period_ym >= 200001 &&
    stored_standard_used >= 0 &&
    stored_standard_used <= 100000000 &&
    stored_select_used >= 0 &&
    stored_select_used <= 100000000 &&
    stored_monthly_pack_balance >= 0 &&
    stored_monthly_pack_balance <= 100000000 &&
    stored_monthly_pack_used >= 0 &&
    stored_monthly_pack_used <= 100000000 &&
    permanent_pack_balance >= 0 &&
    permanent_pack_balance <= 100000000 &&
    stored_permanent_pack_used >= 0 &&
    stored_permanent_pack_used <= 100000000 &&
    trial_limit >= 0 &&
    trial_limit <= 100000 &&
    trial_used >= 0 &&
    trial_used <= 100000000,
  proof_ensure: res => res.standard_included >= 0 &&
    res.standard_used >= 0 &&
    res.standard_remaining >= 0 &&
    res.standard_remaining <= res.standard_included &&
    res.select_included >= 0 &&
    res.select_used >= 0 &&
    res.select_remaining >= 0 &&
    res.select_remaining <= res.select_included &&
    res.monthly_pack_balance >= 0 &&
    res.monthly_pack_used >= 0 &&
    res.permanent_pack_balance == permanent_pack_balance &&
    res.permanent_pack_used >= 0 &&
    res.trial_limit == trial_limit &&
    res.trial_used == trial_used &&
    res.trial_remaining >= 0 &&
    res.trial_remaining <= trial_limit,
  proof_ensure: res => if stored_period_ym < current_period_ym {
    res.standard_used == 0 &&
    res.select_used == 0 &&
    res.monthly_pack_balance == 0 &&
    res.monthly_pack_used == 0 &&
    res.permanent_pack_used == 0
  } else {
    res.standard_used == stored_standard_used &&
    res.select_used == stored_select_used &&
    res.monthly_pack_balance == stored_monthly_pack_balance &&
    res.monthly_pack_used == stored_monthly_pack_used &&
    res.permanent_pack_used == stored_permanent_pack_used
  },
  proof_ensure: res => if is_business {
    res.standard_included == seats * standard_per_seat &&
    res.select_included == seats * select_per_seat
  } else {
    res.standard_included == 0 &&
    res.select_included == 0 &&
    res.standard_remaining == 0 &&
    res.select_remaining == 0
  },
} {
  let rollover = stored_period_ym < current_period_ym
  let standard_included = if is_business { seats * standard_per_seat } else { 0 }
  let select_included = if is_business { seats * select_per_seat } else { 0 }
  let standard_used = if rollover { 0 } else { stored_standard_used }
  let select_used = if rollover { 0 } else { stored_select_used }
  let monthly_pack_balance = if rollover {
    0
  } else {
    stored_monthly_pack_balance
  }
  let monthly_pack_used = if rollover { 0 } else { stored_monthly_pack_used }
  let permanent_pack_used = if rollover { 0 } else { stored_permanent_pack_used }
  let standard_remaining = if standard_used >= standard_included {
    0
  } else {
    standard_included - standard_used
  }
  let select_remaining = if select_used >= select_included {
    0
  } else {
    select_included - select_used
  }
  let trial_remaining = if trial_used >= trial_limit {
    0
  } else {
    trial_limit - trial_used
  }
  {
    standard_included,
    standard_used,
    standard_remaining,
    select_included,
    select_used,
    select_remaining,
    monthly_pack_balance,
    monthly_pack_used,
    permanent_pack_balance,
    permanent_pack_used,
    trial_limit,
    trial_used,
    trial_remaining,
  }
}

///|
pub(all) struct AiReservePlan {
  allowed : Bool
  reject_code : Int
  pool_code : Int
  from_trial : Int
  from_included : Int
  from_monthly_pack : Int
  from_permanent_pack : Int
  remaining_after : Int
}

///|
#export_name("ai_dual_pool_reserve_plan")
pub fn ai_dual_pool_reserve_plan(
  is_business : Bool,
  tier_is_select : Bool,
  reserve_credits : Int,
  max_task_cap : Int,
  trial_remaining : Int,
  included_remaining : Int,
  monthly_pack_remaining : Int,
  permanent_pack_remaining : Int,
) -> AiReservePlan where {
  proof_require: reserve_credits >= 1 &&
    max_task_cap >= 1 &&
    max_task_cap <= 1000000 &&
    reserve_credits <= max_task_cap &&
    trial_remaining >= 0 &&
    trial_remaining <= 100000000 &&
    included_remaining >= 0 &&
    included_remaining <= 100000000 &&
    monthly_pack_remaining >= 0 &&
    monthly_pack_remaining <= 100000000 &&
    permanent_pack_remaining >= 0 &&
    permanent_pack_remaining <= 100000000,
  proof_ensure: res => res.from_trial >= 0 &&
    res.from_trial <= trial_remaining &&
    res.from_included >= 0 &&
    res.from_included <= included_remaining &&
    res.from_monthly_pack >= 0 &&
    res.from_monthly_pack <= monthly_pack_remaining &&
    res.from_permanent_pack >= 0 &&
    res.from_permanent_pack <= permanent_pack_remaining &&
    res.remaining_after >= 0 &&
    res.reject_code >= 0 &&
    res.reject_code <= 3 &&
    res.pool_code >= 0 &&
    res.pool_code <= 3,
  proof_ensure: res => if res.allowed {
    res.reject_code == 0 &&
    res.from_trial +
    res.from_included +
    res.from_monthly_pack +
    res.from_permanent_pack ==
    reserve_credits
  } else {
    res.reject_code >= 1 &&
    res.from_trial == 0 &&
    res.from_included == 0 &&
    res.from_monthly_pack == 0 &&
    res.from_permanent_pack == 0
  },
  proof_ensure: res => if !is_business && tier_is_select {
    !res.allowed && res.reject_code == 1
  } else if !is_business {
    if trial_remaining < reserve_credits {
      !res.allowed &&
      res.reject_code == 2 &&
      res.remaining_after == trial_remaining
    } else {
      res.allowed &&
      res.pool_code == 0 &&
      res.from_trial == reserve_credits &&
      res.from_included == 0 &&
      res.from_monthly_pack == 0 &&
      res.from_permanent_pack == 0 &&
      res.remaining_after == trial_remaining - reserve_credits
    }
  } else if included_remaining +
    monthly_pack_remaining +
    permanent_pack_remaining <
    reserve_credits {
    !res.allowed &&
    res.reject_code == 3 &&
    res.remaining_after ==
    included_remaining + monthly_pack_remaining + permanent_pack_remaining
  } else {
    res.allowed &&
    res.from_trial == 0 &&
    res.remaining_after ==
    included_remaining +
    monthly_pack_remaining +
    permanent_pack_remaining -
    reserve_credits &&
    (if res.from_included > 0 {
      res.pool_code == (if tier_is_select { 2 } else { 1 })
    } else {
      res.pool_code == 3
    })
  },
} {
  if !is_business {
    if tier_is_select {
      {
        allowed: false,
        reject_code: 1,
        pool_code: 2,
        from_trial: 0,
        from_included: 0,
        from_monthly_pack: 0,
        from_permanent_pack: 0,
        remaining_after: 0,
      }
    } else if trial_remaining < reserve_credits {
      {
        allowed: false,
        reject_code: 2,
        pool_code: 0,
        from_trial: 0,
        from_included: 0,
        from_monthly_pack: 0,
        from_permanent_pack: 0,
        remaining_after: trial_remaining,
      }
    } else {
      {
        allowed: true,
        reject_code: 0,
        pool_code: 0,
        from_trial: reserve_credits,
        from_included: 0,
        from_monthly_pack: 0,
        from_permanent_pack: 0,
        remaining_after: trial_remaining - reserve_credits,
      }
    }
  } else {
    let available = included_remaining +
      monthly_pack_remaining +
      permanent_pack_remaining
    if available < reserve_credits {
      {
        allowed: false,
        reject_code: 3,
        pool_code: if tier_is_select { 2 } else { 1 },
        from_trial: 0,
        from_included: 0,
        from_monthly_pack: 0,
        from_permanent_pack: 0,
        remaining_after: available,
      }
    } else {
      let from_included = if included_remaining >= reserve_credits {
        reserve_credits
      } else {
        included_remaining
      }
      let rem1 = reserve_credits - from_included
      let from_monthly_pack = if monthly_pack_remaining >= rem1 {
        rem1
      } else {
        monthly_pack_remaining
      }
      let from_permanent_pack = rem1 - from_monthly_pack
      let pool_code = if from_included > 0 {
        if tier_is_select { 2 } else { 1 }
      } else {
        3
      }
      {
        allowed: true,
        reject_code: 0,
        pool_code,
        from_trial: 0,
        from_included,
        from_monthly_pack,
        from_permanent_pack,
        remaining_after: available - reserve_credits,
      }
    }
  }
}

///|
pub(all) struct AiFinalizePlan {
  settled_credits : Int
  refunded_credits : Int
  refund_to_permanent : Int
  refund_to_monthly_pack : Int
  refund_to_included : Int
  refund_to_trial : Int
  expired_forfeited_refund : Int
}

///|
#export_name("ai_dual_pool_finalize_plan")
pub fn ai_dual_pool_finalize_plan(
  from_trial : Int,
  from_included : Int,
  from_monthly_pack : Int,
  from_permanent_pack : Int,
  actual_credits_charged : Int,
  outcome_code : Int,
  same_utc_month : Bool,
) -> AiFinalizePlan where {
  proof_require: from_trial >= 0 &&
    from_trial <= 1000000 &&
    from_included >= 0 &&
    from_included <= 1000000 &&
    from_monthly_pack >= 0 &&
    from_monthly_pack <= 1000000 &&
    from_permanent_pack >= 0 &&
    from_permanent_pack <= 1000000 &&
    from_trial + from_included + from_monthly_pack + from_permanent_pack >= 1 &&
    actual_credits_charged >= 0 &&
    actual_credits_charged <= 100000000 &&
    outcome_code >= 0 &&
    outcome_code <= 2,
  proof_ensure: res => res.settled_credits >= 0 &&
    res.settled_credits <=
    from_trial + from_included + from_monthly_pack + from_permanent_pack &&
    res.refunded_credits >= 0 &&
    res.refunded_credits <=
    from_trial + from_included + from_monthly_pack + from_permanent_pack &&
    res.refund_to_permanent >= 0 &&
    res.refund_to_permanent <= from_permanent_pack &&
    res.refund_to_monthly_pack >= 0 &&
    res.refund_to_monthly_pack <= from_monthly_pack &&
    res.refund_to_included >= 0 &&
    res.refund_to_included <= from_included &&
    res.refund_to_trial >= 0 &&
    res.refund_to_trial <= from_trial &&
    res.expired_forfeited_refund >= 0 &&
    res.refunded_credits ==
    res.refund_to_permanent +
    res.refund_to_monthly_pack +
    res.refund_to_included +
    res.refund_to_trial &&
    res.settled_credits + res.refunded_credits + res.expired_forfeited_refund ==
    from_trial + from_included + from_monthly_pack + from_permanent_pack,
  proof_ensure: res => if outcome_code == 1 {
    res.settled_credits == 0
  } else if outcome_code == 2 {
    res.settled_credits ==
    from_trial + from_included + from_monthly_pack + from_permanent_pack &&
    res.refunded_credits == 0 &&
    res.expired_forfeited_refund == 0
  } else if actual_credits_charged >=
    from_trial + from_included + from_monthly_pack + from_permanent_pack {
    res.settled_credits ==
    from_trial + from_included + from_monthly_pack + from_permanent_pack &&
    res.refunded_credits == 0 &&
    res.expired_forfeited_refund == 0
  } else {
    res.settled_credits == actual_credits_charged
  },
  proof_ensure: res => if same_utc_month {
    res.expired_forfeited_refund == 0
  } else {
    res.refund_to_monthly_pack == 0 && res.refund_to_included == 0
  },
} {
  let reserved = from_trial +
    from_included +
    from_monthly_pack +
    from_permanent_pack
  let settled_credits = if outcome_code == 1 {
    0
  } else if outcome_code == 2 {
    reserved
  } else if actual_credits_charged >= reserved {
    reserved
  } else {
    actual_credits_charged
  }
  let refund_due = reserved - settled_credits
  let refund_to_permanent = if refund_due >= from_permanent_pack {
    from_permanent_pack
  } else {
    refund_due
  }
  let rem1 = refund_due - refund_to_permanent
  let raw_monthly = if rem1 >= from_monthly_pack {
    from_monthly_pack
  } else {
    rem1
  }
  let rem2 = rem1 - raw_monthly
  let raw_included = if rem2 >= from_included { from_included } else { rem2 }
  let rem3 = rem2 - raw_included
  let refund_to_trial = if rem3 >= from_trial { from_trial } else { rem3 }
  let refund_to_monthly_pack = if same_utc_month { raw_monthly } else { 0 }
  let refund_to_included = if same_utc_month { raw_included } else { 0 }
  let expired_forfeited_refund = if same_utc_month {
    0
  } else {
    raw_monthly + raw_included
  }
  let refunded_credits = refund_to_permanent +
    refund_to_monthly_pack +
    refund_to_included +
    refund_to_trial
  {
    settled_credits,
    refunded_credits,
    refund_to_permanent,
    refund_to_monthly_pack,
    refund_to_included,
    refund_to_trial,
    expired_forfeited_refund,
  }
}
