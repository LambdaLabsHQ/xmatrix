///|
pub(all) struct MbtChannelOpenPhaseMetrics {
  mode : String
  authParseWallMs : Double
  historyWallMs : Double
  bundleWallMs : Double
  privateResultsWallMs : Double
  privateRefsFirstWallMs : Double
  privateObjectsWallMs : Double
  privateRefsReauthWallMs : Double
  editsAndPagesWallMs : Double
  launchesWallMs : Double
  memoryContextWallMs : Double
  sidecarsWallMs : Double
  revocationWallMs : Double
  historyRowCount : Double
  privateResultCount : Double
}

///|
fn clamp_pos_wall_ms(ms : Double) -> Double {
  if is_finite_double(ms) && ms > 0.0 {
    ms
  } else {
    0.0
  }
}

///|
fn clamp_pos_row_count(n : Double) -> Double {
  if is_safe_pos_int_double(n) {
    n
  } else {
    0.0
  }
}

///|
#export_name("createChannelOpenPhaseMetrics")
pub fn create_channel_open_phase_metrics(
  mode : String,
) -> MbtChannelOpenPhaseMetrics {
  {
    mode,
    authParseWallMs: 0.0,
    historyWallMs: 0.0,
    bundleWallMs: 0.0,
    privateResultsWallMs: 0.0,
    privateRefsFirstWallMs: 0.0,
    privateObjectsWallMs: 0.0,
    privateRefsReauthWallMs: 0.0,
    editsAndPagesWallMs: 0.0,
    launchesWallMs: 0.0,
    memoryContextWallMs: 0.0,
    sidecarsWallMs: 0.0,
    revocationWallMs: 0.0,
    historyRowCount: 0.0,
    privateResultCount: 0.0,
  }
}

///|
#export_name("buildChannelOpenObservationPoint")
pub fn build_channel_open_observation_point(
  outcomeRaw : String,
  versionRaw : String?,
  totalWallMs : Double,
  unaccountedWallMs : Double,
  metrics : MbtChannelOpenPhaseMetrics,
) -> MbtAnalyticsPoint {
  let outcome = if outcomeRaw == "ok" || outcomeRaw == "client_error" {
    outcomeRaw
  } else {
    "server_error"
  }
  {
    blobs: [outcome, coord_version(versionRaw), metrics.mode],
    doubles: [
      clamp_pos_wall_ms(totalWallMs),
      clamp_pos_wall_ms(metrics.historyWallMs),
      clamp_pos_wall_ms(metrics.bundleWallMs),
      clamp_pos_wall_ms(metrics.privateResultsWallMs),
      clamp_pos_wall_ms(metrics.editsAndPagesWallMs),
      clamp_pos_wall_ms(metrics.launchesWallMs),
      clamp_pos_wall_ms(metrics.memoryContextWallMs),
      clamp_pos_row_count(metrics.historyRowCount),
      clamp_pos_row_count(metrics.privateResultCount),
      clamp_pos_wall_ms(metrics.privateRefsFirstWallMs),
      clamp_pos_wall_ms(metrics.privateObjectsWallMs),
      clamp_pos_wall_ms(metrics.privateRefsReauthWallMs),
      clamp_pos_wall_ms(metrics.authParseWallMs),
      clamp_pos_wall_ms(metrics.revocationWallMs),
      clamp_pos_wall_ms(metrics.sidecarsWallMs),
      clamp_pos_wall_ms(unaccountedWallMs),
    ],
  }
}
