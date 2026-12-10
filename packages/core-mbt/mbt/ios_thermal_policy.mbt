///|
/// Formally verified iOS Thermal & Runtime Energy Budget Policy (MoonBit + Z3).
///
/// Governs the runtime wakeups, polling, streaming coalescing, and GPU/ProMotion
/// surface caps that directly control iPhone CPU/GPU heat in `WKWebView`:
///   - Zero Web `backdrop-filter` blur passes on iOS (native UIKit owns Liquid Glass).
///   - Zero infinite decorative CSS animations on iOS (allows ProMotion LTPO 10Hz idle).
///   - Zero 4s composer hint rotation timers on iOS or inactive panes.
///   - Zero 30s HTTP channel-history fallback polls while WebSocket push is live.
///   - Coalesces high-frequency passive clocks (`< 5000ms` -> `5000ms`) and
///     streaming frame notifications (`>= 50ms`) on iOS.
///   - Suspends all clocks, polls, and animations whenever a pane is inactive.

///|
pub(all) struct IosThermalRuntimePlan {
  effective_clock_ms : Int
  allow_http_history_poll : Bool
  allow_composer_hint_rotation : Bool
  stream_coalesce_ms : Int
  allow_backdrop_blur : Bool
  allow_decorative_idle_animation : Bool
}

///|
#export_name("ios_thermal_runtime_policy")
pub fn ios_thermal_runtime_policy(
  is_ios : Bool,
  ws_push_live : Bool,
  pane_active : Bool,
  requested_clock_ms : Int,
) -> IosThermalRuntimePlan where {
  proof_require: requested_clock_ms >= 100 && requested_clock_ms <= 3_600_000,
  // 1. iOS thermal ceiling: never run Web backdrop blur, decorative idle
  //    animations, composer hint rotation, sub-5s passive clocks, or >20Hz stream commits.
  proof_ensure: res => if is_ios {
    !res.allow_backdrop_blur &&
    !res.allow_composer_hint_rotation &&
    !res.allow_decorative_idle_animation &&
    res.stream_coalesce_ms >= 50 &&
    (if pane_active {
      res.effective_clock_ms >= 5_000 &&
      res.effective_clock_ms >= requested_clock_ms
    } else {
      res.effective_clock_ms == 0
    })
  } else {
    true
  },
  // 2. Radio & CPU conservation: never fire HTTP history polls while WS push is live.
  proof_ensure: res => if ws_push_live {
    !res.allow_http_history_poll
  } else {
    res.allow_http_history_poll == pane_active
  },
  // 3. Inactive pane conservation: zero clocks, zero polls, zero decorative work.
  proof_ensure: res => if !pane_active {
    res.effective_clock_ms == 0 &&
    !res.allow_http_history_poll &&
    !res.allow_composer_hint_rotation &&
    !res.allow_decorative_idle_animation
  } else {
    true
  },
  // 4. Desktop/browser fidelity preserved when active.
  proof_ensure: res => if !is_ios && pane_active {
    res.effective_clock_ms == requested_clock_ms &&
    res.allow_backdrop_blur &&
    res.allow_composer_hint_rotation &&
    res.allow_decorative_idle_animation &&
    res.stream_coalesce_ms == 16
  } else {
    true
  },
} {
  let effective_clock_ms = if !pane_active {
    0
  } else if is_ios && requested_clock_ms < 5_000 {
    5_000
  } else {
    requested_clock_ms
  }
  {
    effective_clock_ms,
    allow_http_history_poll: !ws_push_live && pane_active,
    allow_composer_hint_rotation: !is_ios && pane_active,
    stream_coalesce_ms: if is_ios { 50 } else { 16 },
    allow_backdrop_blur: !is_ios,
    allow_decorative_idle_animation: !is_ios && pane_active,
  }
}
