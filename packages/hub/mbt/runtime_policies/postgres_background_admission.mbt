///|
pub(all) struct MbtBackgroundAdmissionBudget {
  stripes : Int
  stripeLimit : Int
  stripeMaintenanceLimit : Int
}

///|
pub(all) struct MbtBackgroundPermitHolder {
  holder : String
  lane : String
  expiresAt : Double
}

///|
pub(all) struct MbtBackgroundAcquireResult {
  granted : Bool
  retryAfterMs : Double
  holders : FixedArray[MbtBackgroundPermitHolder]
}

///|
const BG_PERMIT_LEASE_MS : Double = 30000.0

///|
const BG_MIN_RETRY_MS : Double = 500.0

///|
const BG_INTERACTIVE_RETRY_MS : Double = 500.0

///|
const BG_MAINTENANCE_RETRY_MS : Double = 2000.0

///|
fn bg_bounded_integer(raw : String?, fallback : Int, min : Int, max : Int) -> Int {
  match raw {
    None => fallback
    Some(s) => {
      let trimmed = trim_js(s)
      if trimmed.length() == 0 {
        return fallback
      }
      let parsed = parse_nonneg_int(trimmed)
      if parsed >= min && parsed <= max {
        parsed
      } else {
        fallback
      }
    }
  }
}

///|
#export_name("admissionRetryDelayMs")
pub fn admission_retry_delay_ms(
  retryAfterMs : Double,
  consecutiveRefusals : Int,
  random : Double,
) -> Double {
  let base = if retryAfterMs > BG_MIN_RETRY_MS {
    retryAfterMs
  } else {
    BG_MIN_RETRY_MS
  }
  let raw_exp = if consecutiveRefusals > 1 {
    consecutiveRefusals - 1
  } else {
    0
  }
  let exp = if raw_exp > 6 { 6 } else { raw_exp }
  let factor = (1 << exp).to_double()
  let scaled = base * factor
  let bounded = if scaled < BG_PERMIT_LEASE_MS {
    scaled
  } else {
    BG_PERMIT_LEASE_MS
  }
  let jitter = if random < 0.0 {
    0.0
  } else if random > 1.0 {
    1.0
  } else {
    random
  }
  bounded + (jitter * bounded).floor()
}

///|
#export_name("backgroundAdmissionBudget")
pub fn background_admission_budget(
  passLimitRaw : String?,
  stripesRaw : String?,
) -> MbtBackgroundAdmissionBudget {
  let limit = bg_bounded_integer(passLimitRaw, 8, 1, 1024)
  let raw_stripes = bg_bounded_integer(stripesRaw, 4, 1, 256)
  let stripes = if raw_stripes < limit { raw_stripes } else { limit }
  let stripe_limit = limit / stripes
  let half = stripe_limit / 2
  let maint = if half > 1 { half } else { 1 }
  { stripes, stripeLimit: stripe_limit, stripeMaintenanceLimit: maint }
}

///|
#export_name("admissionStripe")
pub fn admission_stripe(channelId : String, stripes : Int) -> Int {
  let mut hash : UInt = 2166136261U
  let len = channelId.length()
  for i = 0; i < len; i = i + 1 {
    hash = hash ^ cu_at(channelId, i).reinterpret_as_uint()
    hash = hash * 16777619U
  }
  (hash % stripes.reinterpret_as_uint()).reinterpret_as_int()
}

///|
#export_name("backgroundAdmissionAcquire")
pub fn background_admission_acquire(
  holders : FixedArray[MbtBackgroundPermitHolder],
  limit : Int,
  maintenanceLimit : Int,
  leaseMs : Double,
  holder : String,
  lane : String,
  now : Double,
) -> MbtBackgroundAcquireResult {
  let active : Array[MbtBackgroundPermitHolder] = []
  let mut held_idx = -1
  let mut maint_count = 0
  for i = 0; i < holders.length(); i = i + 1 {
    let p = holders[i]
    if p.expiresAt > now {
      if p.holder == holder {
        held_idx = active.length()
      }
      if p.lane == "maintenance" {
        maint_count = maint_count + 1
      }
      active.push(p)
    }
  }
  let fits = active.length() < limit &&
    (lane == "interactive" || maint_count < maintenanceLimit)
  if held_idx >= 0 {
    let existing = active[held_idx]
    active[held_idx] = {
      holder: existing.holder,
      lane: existing.lane,
      expiresAt: now + leaseMs,
    }
    return {
      granted: true,
      retryAfterMs: 0.0,
      holders: FixedArray::from_array(active),
    }
  }
  if fits {
    active.push({ holder, lane, expiresAt: now + leaseMs })
    return {
      granted: true,
      retryAfterMs: 0.0,
      holders: FixedArray::from_array(active),
    }
  }
  let mut soonest = 1.0 / 0.0
  for i = 0; i < active.length(); i = i + 1 {
    let p = active[i]
    if lane == "interactive" || active.length() < limit || p.lane == "maintenance" {
      if p.expiresAt < soonest {
        soonest = p.expiresAt
      }
    }
  }
  let max_retry = if lane == "interactive" {
    BG_INTERACTIVE_RETRY_MS
  } else {
    BG_MAINTENANCE_RETRY_MS
  }
  let wait_ms = soonest - now
  let capped = if wait_ms < max_retry { wait_ms } else { max_retry }
  let retry_ms = if capped > BG_MIN_RETRY_MS { capped } else { BG_MIN_RETRY_MS }
  {
    granted: false,
    retryAfterMs: retry_ms,
    holders: FixedArray::from_array(active),
  }
}
