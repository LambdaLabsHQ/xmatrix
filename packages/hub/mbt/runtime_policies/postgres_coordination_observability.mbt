///|
pub(all) struct MbtAnalyticsPoint {
  blobs : FixedArray[String]
  doubles : FixedArray[Double]
}

///|
pub(all) struct MbtMessageCoordinationDurations {
  routeMs : Double
  prepareMs : Double
  reserveMs : Double
  encodeMs : Double
  appendMs : Double
  confirmMs : Double
  totalMs : Double
}

///|
pub(all) struct MbtSlowCoordinationLog {
  shouldLog : Bool
  isWarn : Bool
  errorCode : String
  routeMs : Double
  prepareMs : Double
  reserveMs : Double
  encodeMs : Double
  appendMs : Double
  confirmMs : Double
  totalMs : Double
}

///|
fn coord_bounded_int(raw : String?, fallback : Int, maximum : Int) -> Int {
  match raw {
    None => fallback
    Some(s) => {
      let trimmed = trim_js(s)
      let parsed = parse_nonneg_int(trimmed)
      if parsed >= 1 && parsed <= maximum {
        parsed
      } else {
        fallback
      }
    }
  }
}

///|
fn coord_safe_error_code(value : String?) -> String {
  match value {
    None => "NONE"
    Some(raw) => {
      let norm = ascii_to_upper(trim_js(raw))
      let len = norm.length()
      if len < 1 || len > 64 {
        return "NONE"
      }
      for i = 0; i < len; i = i + 1 {
        let c = cu_at(norm, i)
        if !is_ascii_digit(c) && !is_ascii_upper(c) && c != 0x5F && c != 0x3A && c != 0x2D {
          return "NONE"
        }
      }
      norm
    }
  }
}

///|
fn coord_version(raw : String?) -> String {
  match raw {
    None => "unknown"
    Some(v) => {
      let t = trim_js(v)
      if t.length() == 0 { "unknown" } else { slice_str(t, 0, 40) }
    }
  }
}

///|
#export_name("coordinationSampleRate")
pub fn coordination_sample_rate(raw : String?) -> Int {
  coord_bounded_int(raw, 10, 10000)
}

///|
#export_name("coordinationSlowMs")
pub fn coordination_slow_ms(raw : String?) -> Int {
  coord_bounded_int(raw, 1000, 60000)
}

///|
#export_name("buildMessageCoordinationPoint")
pub fn build_message_coordination_point(
  outcome : String,
  errorCode : String?,
  durations : MbtMessageCoordinationDurations,
  versionRaw : String?,
  sampleRateRaw : String?,
  slowMsRaw : String?,
  sampled : Bool,
) -> MbtAnalyticsPoint? {
  let rate = coordination_sample_rate(sampleRateRaw)
  let slow_ms = coordination_slow_ms(slowMsRaw)
  let slow = durations.totalMs >= slow_ms.to_double()
  if outcome == "ok" && !slow && !sampled {
    return None
  }
  let reason = if slow {
    "slow"
  } else if outcome == "error" {
    "error"
  } else {
    "sampled"
  }
  let weight = if outcome == "ok" && !slow { rate.to_double() } else { 1.0 }
  Some({
    blobs: [
      "message_append",
      outcome,
      coord_safe_error_code(errorCode),
      coord_version(versionRaw),
      reason,
    ],
    doubles: [
      clamp_nonneg_duration(durations.routeMs),
      clamp_nonneg_duration(durations.prepareMs),
      clamp_nonneg_duration(durations.reserveMs),
      clamp_nonneg_duration(durations.encodeMs),
      clamp_nonneg_duration(durations.appendMs),
      clamp_nonneg_duration(durations.confirmMs),
      clamp_nonneg_duration(durations.totalMs),
      weight,
    ],
  })
}

///|
#export_name("buildChannelReservationCleanupPoint")
pub fn build_channel_reservation_cleanup_point(
  outcome : String,
  deleted : Double,
  remaining : Double,
  oldestAgeMs : Double,
  durationMs : Double,
  versionRaw : String?,
) -> MbtAnalyticsPoint {
  {
    blobs: [
      "channel_reservation_cleanup",
      outcome,
      "none",
      coord_version(versionRaw),
      "all",
    ],
    doubles: [
      clamp_nonneg_duration(deleted),
      clamp_nonneg_duration(remaining),
      clamp_nonneg_duration(oldestAgeMs),
      clamp_nonneg_duration(durationMs),
      1.0,
    ],
  }
}

///|
#export_name("buildAgentLaunchCoordinatorPoint")
pub fn build_agent_launch_coordinator_point(
  outcome : String,
  preparedToWakeMs : Double,
  wakeToClaimMs : Double,
  claimBatchSize : Double,
  eligibleCount : Double,
  oldestEligibleAgeMs : Double,
  maintainMs : Double,
  versionRaw : String?,
) -> MbtAnalyticsPoint {
  {
    blobs: [
      "agent_launch_maintain",
      outcome,
      "none",
      coord_version(versionRaw),
      "all",
    ],
    doubles: [
      clamp_nonneg_duration(preparedToWakeMs),
      clamp_nonneg_duration(wakeToClaimMs),
      clamp_nonneg_duration(claimBatchSize),
      clamp_nonneg_duration(eligibleCount),
      clamp_nonneg_duration(oldestEligibleAgeMs),
      clamp_nonneg_duration(maintainMs),
      1.0,
    ],
  }
}

///|
fn round_clamped_duration(v : Double) -> Double {
  clamp_nonneg_duration(v).round()
}

///|
#export_name("buildSlowMessageCoordinationLog")
pub fn build_slow_message_coordination_log(
  outcome : String,
  errorCode : String?,
  durations : MbtMessageCoordinationDurations,
) -> MbtSlowCoordinationLog {
  if outcome == "ok" && durations.totalMs < 1000.0 {
    return {
      shouldLog: false,
      isWarn: false,
      errorCode: "NONE",
      routeMs: 0.0,
      prepareMs: 0.0,
      reserveMs: 0.0,
      encodeMs: 0.0,
      appendMs: 0.0,
      confirmMs: 0.0,
      totalMs: 0.0,
    }
  }
  {
    shouldLog: true,
    isWarn: outcome == "error",
    errorCode: coord_safe_error_code(errorCode),
    routeMs: round_clamped_duration(durations.routeMs),
    prepareMs: round_clamped_duration(durations.prepareMs),
    reserveMs: round_clamped_duration(durations.reserveMs),
    encodeMs: round_clamped_duration(durations.encodeMs),
    appendMs: round_clamped_duration(durations.appendMs),
    confirmMs: round_clamped_duration(durations.confirmMs),
    totalMs: round_clamped_duration(durations.totalMs),
  }
}
