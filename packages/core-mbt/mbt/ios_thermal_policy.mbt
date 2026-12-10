///|
/// Formally verified iOS Thermal, Bandwidth & Runtime Energy Budget Policy (MoonBit + Z3).
///
/// Governs the runtime wakeups, radio/bandwidth cadence, polling, streaming
/// coalescing, and GPU/ProMotion surface caps that directly control iPhone
/// CPU/GPU/baseband heat in `WKWebView` + Hub:
///   - Zero Web `backdrop-filter` blur passes on iOS (native UIKit owns Liquid Glass).
///   - Zero infinite decorative CSS animations on iOS (allows ProMotion LTPO 10Hz idle).
///   - Zero 4s composer hint rotation timers on iOS or inactive panes.
///   - Zero 30s HTTP channel-history fallback polls while WebSocket push is live.
///   - Zero background prefetch / inactive-pane HTTP refetches on iOS or hidden panes.
///   - Coalesces high-frequency passive clocks (`< 5000ms` -> `5000ms`),
///     streaming & WS frame flushes (`>= 100ms` / <=10Hz on iOS), and Hub
///     background presence digests (`>= 5000ms` on iOS to let 5G/LTE radio sleep).
///   - Suspends all clocks, polls, prefetches, and animations whenever a pane is inactive.

///|
pub(all) struct IosThermalRuntimePlan {
  effective_clock_ms : Int
  allow_http_history_poll : Bool
  allow_composer_hint_rotation : Bool
  stream_coalesce_ms : Int
  ws_packet_coalesce_ms : Int
  hub_presence_digest_ms : Int
  allow_background_prefetch : Bool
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
  // 1. iOS thermal & radio ceiling: never run Web backdrop blur, decorative idle
  //    animations, composer hint rotation, background prefetch, sub-5s passive
  //    clocks, >10Hz stream/WS commits, or sub-5s Hub background presence digests.
  proof_ensure: res => if is_ios {
    !res.allow_backdrop_blur &&
    !res.allow_composer_hint_rotation &&
    !res.allow_decorative_idle_animation &&
    !res.allow_background_prefetch &&
    res.stream_coalesce_ms >= 100 &&
    res.ws_packet_coalesce_ms >= 100 &&
    res.hub_presence_digest_ms >= 5_000 &&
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
  // 3. Inactive pane conservation: zero clocks, zero polls, zero prefetches, zero decorative work.
  proof_ensure: res => if !pane_active {
    res.effective_clock_ms == 0 &&
    !res.allow_http_history_poll &&
    !res.allow_composer_hint_rotation &&
    !res.allow_background_prefetch &&
    !res.allow_decorative_idle_animation
  } else {
    true
  },
  // 4. Desktop/browser fidelity preserved when active.
  proof_ensure: res => if !is_ios && pane_active {
    res.effective_clock_ms == requested_clock_ms &&
    res.allow_backdrop_blur &&
    res.allow_composer_hint_rotation &&
    res.allow_background_prefetch &&
    res.allow_decorative_idle_animation &&
    res.stream_coalesce_ms == 16 &&
    res.ws_packet_coalesce_ms == 16 &&
    res.hub_presence_digest_ms == 1_000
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
    stream_coalesce_ms: if is_ios { 100 } else { 16 },
    ws_packet_coalesce_ms: if is_ios { 100 } else { 16 },
    hub_presence_digest_ms: if is_ios { 5_000 } else { 1_000 },
    allow_background_prefetch: !is_ios && pane_active,
    allow_backdrop_blur: !is_ios,
    allow_decorative_idle_animation: !is_ios && pane_active,
  }
}

///|
/// Formally verified Hub-to-Mobile WebSocket Fanout Policy (MoonBit + Z3).
///
/// Phones have no persistent desktop sidebar while inside a focused Channel.
/// Dropping unfocused background presence/activity, unrelated channel events,
/// and unfocused non-tombstone Markdown edit bodies on the Hub keeps the
/// mobile radio completely silent unless the focused Channel or direct user
/// attention changes.
pub(all) struct HubMobileFanoutPlan {
  deliver_unfocused_presence : Bool
  deliver_message_update : Bool
  deliver_observable_event : Bool
  digest_interval_ms : Int
}

///|
#export_name("ios_hub_mobile_fanout_policy")
pub fn ios_hub_mobile_fanout_policy(
  is_mobile : Bool,
  has_focused_channel : Bool,
  same_channel : Bool,
  is_edit_only_update : Bool,
  is_user_attention_event : Bool,
) -> HubMobileFanoutPlan where {
  // 1. Mobile focused channel: zero unfocused background presence/activity firehose.
  proof_ensure: res => if is_mobile && has_focused_channel {
    !res.deliver_unfocused_presence
  } else {
    res.deliver_unfocused_presence
  },
  // 2. Mobile never receives unfocused edit-only Markdown bodies (zero notifications/unread impact).
  proof_ensure: res => if is_mobile && is_edit_only_update && !same_channel {
    !res.deliver_message_update
  } else {
    res.deliver_message_update
  },
  // 3. Focused channel and direct user attention events are never dropped.
  proof_ensure: res => if same_channel || is_user_attention_event {
    res.deliver_observable_event
  } else if is_mobile && has_focused_channel {
    !res.deliver_observable_event
  } else {
    res.deliver_observable_event
  },
  // 4. Desktop preserves 1s digest; mobile Flow list coalesces at 5s.
  proof_ensure: res => if is_mobile {
    res.digest_interval_ms == 5_000
  } else {
    res.digest_interval_ms == 1_000
  },
} {
  {
    deliver_unfocused_presence: !(is_mobile && has_focused_channel),
    deliver_message_update: !(is_mobile && is_edit_only_update && !same_channel),
    deliver_observable_event: !is_mobile || !has_focused_channel || same_channel || is_user_attention_event,
    digest_interval_ms: if is_mobile { 5_000 } else { 1_000 },
  }
}
