///|
/// Verified Agent routing quota headroom, clock-skew clamping, and verdict algebra.
///
/// Proves:
///   - Clock skew clamping (`routing_clamp_observed_ms`): rejects readings further ahead
///     than `max_skew_ms` and always clamps valid observations to `<= now`.
///   - Window expiry (`routing_window_expiry`): expired resets never count; exhausted
///     windows without `allowed == true` use the 31-day reset horizon; active windows
///     satisfy `counts == (expires_ms > now)`.
///   - Headroom verdict (`routing_resolve_headroom_bp`):
///       * Provider refusal (`allowed == 2`) ALWAYS yields 0.
///       * Active billing hold ALWAYS yields 0 (even when `allowed == 1`).
///       * Exhausted scoped model window ALWAYS yields 0 (even when `allowed == 1` on account!).
///       * Served past account limit (`allowed == 1`) floors account headroom at >= 100bp (1%).

///|
pub(all) struct ClampedObservedTime {
  valid : Bool
  observed_ms : Int64
}

///|
#export_name("routing_clamp_observed_ms")
pub fn routing_clamp_observed_ms(
  observed_ms : Int64,
  now_ms : Int64,
  max_skew_ms : Int64,
) -> ClampedObservedTime where {
  proof_require: max_skew_ms >= 0L,
  proof_ensure: res => if observed_ms > now_ms + max_skew_ms {
    !res.valid
  } else {
    res.valid && res.observed_ms <= now_ms && res.observed_ms <= observed_ms
  },
} {
  if observed_ms > now_ms + max_skew_ms {
    { valid: false, observed_ms: 0L }
  } else if observed_ms > now_ms {
    { valid: true, observed_ms: now_ms }
  } else {
    { valid: true, observed_ms }
  }
}

///|
pub(all) struct QuotaWindowExpiry {
  counts : Bool
  expires_ms : Int64
}

///|
/// `allowed_code`: 0 = unknown, 1 = true (served), 2 = false (refused).
#export_name("routing_window_expiry")
pub fn routing_window_expiry(
  observed_ms : Int64,
  now_ms : Int64,
  is_exhausted : Bool,
  has_reset : Bool,
  reset_ms : Int64,
  allowed_code : Int,
  normal_max_age_ms : Int64,
  exhausted_max_age_ms : Int64,
) -> QuotaWindowExpiry where {
  proof_require: observed_ms <= now_ms,
  proof_require: normal_max_age_ms > 0L,
  proof_require: exhausted_max_age_ms >= normal_max_age_ms,
  proof_ensure: res => if has_reset && reset_ms <= now_ms {
    !res.counts
  } else {
    res.counts == (res.expires_ms > now_ms)
  },
  proof_ensure: res => if res.counts { res.expires_ms > now_ms } else { true },
} {
  if has_reset && reset_ms <= now_ms {
    { counts: false, expires_ms: reset_ms }
  } else {
    let reset_after_obs = has_reset && reset_ms > observed_ms
    let max_age = if is_exhausted && reset_after_obs && allowed_code != 1 {
      exhausted_max_age_ms
    } else {
      normal_max_age_ms
    }
    let cap = observed_ms + max_age
    let expires_ms = if reset_after_obs && reset_ms < cap {
      reset_ms
    } else {
      cap
    }
    { counts: expires_ms > now_ms, expires_ms }
  }
}

///|
/// Resolves final headroom in basis points (`0..10000`, where `100` = 1% served-past-limit floor).
/// `allowed_code`: 0 = unknown, 1 = true, 2 = false.
#export_name("routing_resolve_headroom_bp")
pub fn routing_resolve_headroom_bp(
  allowed_code : Int,
  has_account : Bool,
  account_min_bp : Int,
  has_scoped : Bool,
  scoped_min_bp : Int,
  has_hold : Bool,
  served_floor_bp : Int,
) -> Int where {
  proof_require: account_min_bp >= 0 && account_min_bp <= 10000,
  proof_require: scoped_min_bp >= 0 && scoped_min_bp <= 10000,
  proof_require: served_floor_bp >= 1 && served_floor_bp <= 10000,
  proof_require: has_account || has_scoped || has_hold,
  proof_ensure: res => res >= 0 && res <= 10000,
  // Provider refusal or active billing hold ALWAYS yields 0 headroom.
  proof_ensure: res => if allowed_code == 2 || has_hold { res == 0 } else { true },
  // An exhausted scoped model window ALWAYS yields 0 (even if account verdict is `allowed == true`).
  proof_ensure: res => if has_scoped && scoped_min_bp == 0 { res == 0 } else { true },
  // When allowed==true with no hold and no exhausted scoped window, headroom stays strictly positive.
  proof_ensure: res => if allowed_code == 1 && !has_hold && !has_scoped {
    res >= 1
  } else {
    true
  },
  proof_ensure: res => if allowed_code == 1 && !has_hold && has_scoped && scoped_min_bp > 0 {
    res >= 1
  } else {
    true
  },
} {
  if allowed_code == 2 || has_hold {
    0
  } else {
    let acct = if !has_account {
      10000
    } else if allowed_code == 1 && account_min_bp < served_floor_bp {
      served_floor_bp
    } else {
      account_min_bp
    }
    let scoped = if has_scoped { scoped_min_bp } else { 10000 }
    if acct < scoped {
      acct
    } else {
      scoped
    }
  }
}

///|
/// Verdict state codes: 0 = unknown, 1 = open, 2 = usedUp.
#export_name("routing_quota_verdict_state")
pub fn routing_quota_verdict_state(
  has_obs : Bool,
  expires_ms : Int64,
  now_ms : Int64,
  value_bp : Int,
) -> Int where {
  proof_require: value_bp >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !has_obs || expires_ms <= now_ms {
    res == 0
  } else if value_bp > 0 {
    res == 1
  } else {
    res == 2
  },
} {
  if !has_obs || expires_ms <= now_ms {
    0
  } else if value_bp > 0 {
    1
  } else {
    2
  }
}
