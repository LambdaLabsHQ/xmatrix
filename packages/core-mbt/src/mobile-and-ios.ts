import {
  ios_hub_mobile_fanout_policy,
  ios_thermal_runtime_policy,
  mobile_dock_resolve,
  mobile_dock_tab_switch_policy,
} from "#mbt";

// --- Mobile Tab Dock Mutual-Exclusion Algebra ---

export type MobileDockShellKind = "browser" | "ios" | "desktop_or_android";

export type MobileDockLifecyclePhase =
  | "ssr_pre_hydration"
  | "hydrated_loading"
  | "hydrated_tab_root"
  | "hydrated_pushed_screen"
  | "swipe_back_transition"
  | "unauthenticated_gate";

const MOBILE_DOCK_SHELL_CODES: Record<MobileDockShellKind, number> = {
  browser: 0,
  ios: 1,
  desktop_or_android: 2,
};

const MOBILE_DOCK_PHASE_CODES: Record<MobileDockLifecyclePhase, number> = {
  ssr_pre_hydration: 0,
  hydrated_loading: 1,
  hydrated_tab_root: 2,
  hydrated_pushed_screen: 3,
  swipe_back_transition: 4,
  unauthenticated_gate: 5,
};

export interface MobileDockDecision {
  readonly nativeDockVisible: boolean;
  readonly webDockMounted: boolean;
  readonly webTransitionDockMounted: boolean;
  readonly webDockPainted: boolean;
  readonly dualDockConflict: boolean;
}

export function mobileDockResolve(i: {
  readonly shellKind: MobileDockShellKind;
  readonly phase: MobileDockLifecyclePhase;
  readonly companion: boolean;
  readonly signedIn: boolean;
  readonly iosCssHidesWebDock: boolean;
}): MobileDockDecision {
  const raw = mobile_dock_resolve(
    MOBILE_DOCK_SHELL_CODES[i.shellKind],
    MOBILE_DOCK_PHASE_CODES[i.phase],
    i.companion,
    i.signedIn,
    i.iosCssHidesWebDock,
  ) as {
    native_dock_visible: boolean;
    web_dock_mounted: boolean;
    web_transition_dock_mounted: boolean;
    web_dock_painted: boolean;
    dual_dock_conflict: boolean;
  };
  return {
    nativeDockVisible: raw.native_dock_visible,
    webDockMounted: raw.web_dock_mounted,
    webTransitionDockMounted: raw.web_transition_dock_mounted,
    webDockPainted: raw.web_dock_painted,
    dualDockConflict: raw.dual_dock_conflict,
  };
}

export interface MobileDockTabSwitchPlan {
  readonly startSlideImmediately: boolean;
  readonly asyncMountDuringSlide: boolean;
  readonly waitForRenderBeforeSlide: boolean;
}

export function mobileDockTabSwitchPolicy(i: {
  readonly tabRootShowing: boolean;
  readonly sameSlot: boolean;
  readonly reducedMotion: boolean;
  readonly targetMounted: boolean;
}): MobileDockTabSwitchPlan {
  const raw = mobile_dock_tab_switch_policy(
    i.tabRootShowing,
    i.sameSlot,
    i.reducedMotion,
    i.targetMounted,
  ) as {
    start_slide_immediately: boolean;
    async_mount_during_slide: boolean;
    wait_for_render_before_slide: boolean;
  };
  return {
    startSlideImmediately: raw.start_slide_immediately,
    asyncMountDuringSlide: raw.async_mount_during_slide,
    waitForRenderBeforeSlide: raw.wait_for_render_before_slide,
  };
}

// --- iOS Thermal & Runtime Energy Budget Policy ---

export interface IosThermalRuntimePlan {
  readonly effectiveClockMs: number;
  readonly allowHttpHistoryPoll: boolean;
  readonly allowComposerHintRotation: boolean;
  readonly streamCoalesceMs: number;
  readonly wsPacketCoalesceMs: number;
  readonly hubPresenceDigestMs: number;
  readonly allowBackgroundPrefetch: boolean;
  readonly allowBackdropBlur: boolean;
  readonly allowDecorativeIdleAnimation: boolean;
}

export function iosThermalRuntimePolicy(i: {
  readonly isIos: boolean;
  readonly wsPushLive: boolean;
  readonly paneActive: boolean;
  readonly requestedClockMs: number;
}): IosThermalRuntimePlan {
  const clampedClock = Math.max(100, Math.min(3_600_000, Math.trunc(i.requestedClockMs)));
  const raw = ios_thermal_runtime_policy(
    i.isIos,
    i.wsPushLive,
    i.paneActive,
    clampedClock,
  ) as {
    effective_clock_ms: number;
    allow_http_history_poll: boolean;
    allow_composer_hint_rotation: boolean;
    stream_coalesce_ms: number;
    ws_packet_coalesce_ms: number;
    hub_presence_digest_ms: number;
    allow_background_prefetch: boolean;
    allow_backdrop_blur: boolean;
    allow_decorative_idle_animation: boolean;
  };
  return {
    effectiveClockMs: raw.effective_clock_ms,
    allowHttpHistoryPoll: raw.allow_http_history_poll,
    allowComposerHintRotation: raw.allow_composer_hint_rotation,
    streamCoalesceMs: raw.stream_coalesce_ms,
    wsPacketCoalesceMs: raw.ws_packet_coalesce_ms,
    hubPresenceDigestMs: raw.hub_presence_digest_ms,
    allowBackgroundPrefetch: raw.allow_background_prefetch,
    allowBackdropBlur: raw.allow_backdrop_blur,
    allowDecorativeIdleAnimation: raw.allow_decorative_idle_animation,
  };
}

export interface HubMobileFanoutPlan {
  readonly deliverUnfocusedPresence: boolean;
  readonly deliverMessageUpdate: boolean;
  readonly deliverObservableEvent: boolean;
  readonly digestIntervalMs: number;
}

export function iosHubMobileFanoutPolicy(i: {
  readonly isMobile: boolean;
  readonly hasFocusedChannel: boolean;
  readonly sameChannel: boolean;
  readonly isEditOnlyUpdate: boolean;
  readonly isUserAttentionEvent: boolean;
}): HubMobileFanoutPlan {
  const raw = ios_hub_mobile_fanout_policy(
    i.isMobile,
    i.hasFocusedChannel,
    i.sameChannel,
    i.isEditOnlyUpdate,
    i.isUserAttentionEvent,
  ) as {
    deliver_unfocused_presence: boolean;
    deliver_message_update: boolean;
    deliver_observable_event: boolean;
    digest_interval_ms: number;
  };
  return {
    deliverUnfocusedPresence: raw.deliver_unfocused_presence,
    deliverMessageUpdate: raw.deliver_message_update,
    deliverObservableEvent: raw.deliver_observable_event,
    digestIntervalMs: raw.digest_interval_ms,
  };
}
