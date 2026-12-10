///|
/// Formally verified Mobile Tab Dock Mutual-Exclusion Algebra (MoonBit + Z3).
///
/// Models the joint state of the iOS native UIKit `UITabBar` and the Web
/// `.app-mobile-tab-dock` across EVERY lifecycle phase from frame 0 (raw SSR
/// HTML before JS hydration) through auth loading, signed-in tab roots, pushed
/// screens, interactive back-swipe transitions, and unauthenticated gates.
///
/// Safety invariant (proved by Z3 across all reachable states and transitions):
///   When pre-paint iOS CSS suppression (`html[data-desktop-platform="ios"]`)
///   strictly dominates every `.app-mobile-tab-dock` display/visibility rule,
///   `!(native_dock_visible && web_dock_painted)` holds universally — even
///   during SSR pre-hydration when Next.js HTML carries `<nav class="app-mobile-tab-dock">`.
///
/// Counterexample witness (also proved by Z3):
///   Without pre-paint CSS suppression (`ios_css_hides_web_dock == false`),
///   `(shell_kind = IosNative, phase = SsrPreHydration)` yields
///   `native_dock_visible == true && web_dock_painted == true && dual_dock_conflict == true`
///   — the exact double-dock bug introduced when `#3007` enabled frame-0 native dock.

///|
/// Joint visibility outcome for a single point in the mobile dock lifecycle.
pub(all) struct MobileDockState {
  native_dock_visible : Bool
  web_dock_mounted : Bool
  web_transition_dock_mounted : Bool
  web_dock_painted : Bool
  dual_dock_conflict : Bool
}

///|
/// Resolves mobile dock ownership and paint visibility across all clients and
/// lifecycle phases:
///   `shell_kind`:
///     0 = web browser (mobile Safari / Chrome / PWA)
///     1 = iOS native WKWebView (owns native UIKit UITabBar)
///     2 = desktop Electron or Android WebView (renders Web dock on narrow viewport)
///   `phase`:
///     0 = ssr_pre_hydration (raw Next.js SSR HTML before JS hydrates)
///     1 = hydrated_loading (`AppPreparationGate` / `WorkspaceShellView` loading)
///     2 = hydrated_tab_root (signed-in Flow / Memory / Agents / More root)
///     3 = hydrated_pushed_screen (pushed channel / composer / open page / search)
///     4 = swipe_back_transition (interactive edge back-swipe to list)
///     5 = unauthenticated_gate (`/login`, `/reset-password`, `/upgrade-required`, `/oauth`, `/connect`)
#export_name("mobile_dock_resolve")
pub fn mobile_dock_resolve(
  shell_kind : Int,
  phase : Int,
  companion : Bool,
  signed_in : Bool,
  ios_css_hides_web_dock : Bool,
) -> MobileDockState where {
  proof_require: shell_kind >= 0 && shell_kind <= 2 && phase >= 0 && phase <= 5,
  // 1. Universal Mutual Exclusion: once pre-paint iOS CSS suppression is active,
  //    NO combination of shell, phase, companion, or auth state can paint both docks.
  proof_ensure: res => if ios_css_hides_web_dock {
    !(res.native_dock_visible && res.web_dock_painted) &&
    !(res.native_dock_visible && res.web_transition_dock_mounted) &&
    !res.dual_dock_conflict
  } else {
    true
  },
  // 2. Zero painted Web dock on iOS whenever pre-paint CSS suppression is active.
  proof_ensure: res => if shell_kind == 1 && ios_css_hides_web_dock {
    !res.web_dock_painted && !res.web_transition_dock_mounted
  } else {
    true
  },
  // 3. Necessity / Counterexample Witness: without pre-paint CSS suppression,
  //    iOS SSR pre-hydration (`phase == 0`) ALWAYS paints both docks simultaneously.
  proof_ensure: res => if shell_kind == 1 && phase == 0 && !ios_css_hides_web_dock {
    res.native_dock_visible && res.web_dock_painted && res.dual_dock_conflict
  } else {
    true
  },
  // 4. Liveness on non-iOS shells: signed-in tab root paints the Web dock, never native.
  proof_ensure: res => if shell_kind != 1 && !companion && signed_in && phase == 2 {
    !res.native_dock_visible && res.web_dock_mounted && res.web_dock_painted
  } else {
    true
  },
  // 5. Liveness on iOS native shell: signed-in tab root shows native UITabBar and
  //    never mounts the Web dock after hydration.
  proof_ensure: res => if shell_kind == 1 && !companion && signed_in && phase == 2 {
    res.native_dock_visible && !res.web_dock_mounted
  } else {
    true
  },
  // 6. Pushed screens and unauthenticated gates hide both docks unconditionally.
  proof_ensure: res => if phase == 3 || phase == 5 {
    !res.native_dock_visible && !res.web_dock_painted && !res.dual_dock_conflict
  } else {
    true
  },
  // 7. Interactive back-swipe on iOS reveals only the native UITabBar (via
  //    followBackSwipe), never a Web transition dock.
  proof_ensure: res => if shell_kind == 1 && phase == 4 && !companion && signed_in {
    res.native_dock_visible && !res.web_transition_dock_mounted && !res.web_dock_painted
  } else {
    true
  },
} {
  let is_ios = shell_kind == 1
  let native_dock_visible = if !is_ios {
    false
  } else if phase == 0 {
    // MobileTabState.visible defaults to true on iOS cold launch (#3007).
    true
  } else if phase == 1 {
    !companion
  } else if phase == 2 || phase == 4 {
    !companion && signed_in
  } else {
    false
  }

  let web_dock_mounted = if phase == 0 {
    // Next.js SSR renders AppPreparationGate with BROWSER_FRAME before JS runs.
    true
  } else if is_ios || companion {
    false
  } else if phase == 1 {
    true
  } else if phase == 2 {
    signed_in
  } else {
    false
  }

  let web_transition_dock_mounted = !is_ios &&
    !companion &&
    signed_in &&
    phase == 4

  let suppressed_by_ios_css = is_ios && ios_css_hides_web_dock
  let web_dock_painted = (web_dock_mounted || web_transition_dock_mounted) &&
    !suppressed_by_ios_css
  let dual_dock_conflict = native_dock_visible && web_dock_painted
  {
    native_dock_visible,
    web_dock_mounted,
    web_transition_dock_mounted,
    web_dock_painted,
    dual_dock_conflict,
  }
}

///|
/// Proves via W3C CSS Cascade Level 5 (`css_cascade_priority`) that an unlayered
/// `!important` iOS hide rule (`html[data-desktop-platform="ios"] ...`,
/// `layer = 4`, `important = true`, `ios_spec > web_spec`) strictly beats every
/// competing `.app-mobile-tab-dock` declaration that is either non-important in
/// any layer (`1..=4`) or unlayered `!important` (`layer = 4`) with lower
/// specificity. (Layered `!important` rules in `@layer base/components/utilities`
/// would invert layer precedence and are forbidden by the structural stylesheet gate.)
#export_name("mobile_dock_ios_css_beats_web_rule")
pub fn mobile_dock_ios_css_beats_web_rule(
  web_layer : Int,
  web_important : Bool,
  web_spec : Int,
  web_order : Int,
  ios_spec : Int,
  ios_order : Int,
) -> Bool where {
  proof_require: web_layer >= 1 &&
    web_layer <= 4 &&
    web_spec >= 0 &&
    web_spec <= 9998 &&
    web_order >= 0 &&
    web_order <= 9999 &&
    ios_spec > web_spec &&
    ios_spec <= 9999 &&
    ios_order >= 0 &&
    ios_order <= 9999,
  proof_require: if web_important {
    web_layer == 4
  } else {
    true
  },
  proof_ensure: res => res == true,
} {
  css_cascade_priority(4, true, ios_spec, ios_order) >
  css_cascade_priority(web_layer, web_important, web_spec, web_order)
}

///|
/// Proves that EVERY lifecycle transition `(phase_from -> phase_to)` across any
/// auth/companion change preserves strict mutual exclusion at both endpoints when
/// pre-paint iOS CSS suppression is active.
#export_name("mobile_dock_transition_is_exclusive")
pub fn mobile_dock_transition_is_exclusive(
  shell_kind : Int,
  phase_from : Int,
  companion_from : Bool,
  signed_in_from : Bool,
  phase_to : Int,
  companion_to : Bool,
  signed_in_to : Bool,
  ios_css_hides_web_dock : Bool,
) -> Bool where {
  proof_require: shell_kind >= 0 &&
    shell_kind <= 2 &&
    phase_from >= 0 &&
    phase_from <= 5 &&
    phase_to >= 0 &&
    phase_to <= 5,
  proof_ensure: res => if ios_css_hides_web_dock { res == true } else { true },
} {
  let before = mobile_dock_resolve(
    shell_kind,
    phase_from,
    companion_from,
    signed_in_from,
    ios_css_hides_web_dock,
  )
  let after = mobile_dock_resolve(
    shell_kind,
    phase_to,
    companion_to,
    signed_in_to,
    ios_css_hides_web_dock,
  )
  !before.dual_dock_conflict && !after.dual_dock_conflict
}

///|
/// Unconditional dock tab switch plan: tapping a dock tab ALWAYS starts the
/// compositor track slide immediately in lockstep with the bottom dock,
/// regardless of whether the target tab's React pane has been mounted yet.
/// Unmounted tabs mount and load asynchronously while the slide is in flight,
/// never delaying frame 0 of the transition.
pub(all) struct MobileDockTabSwitchPlan {
  start_slide_immediately : Bool
  async_mount_during_slide : Bool
  wait_for_render_before_slide : Bool
}

///|
#export_name("mobile_dock_tab_switch_policy")
pub fn mobile_dock_tab_switch_policy(
  tab_root_showing : Bool,
  same_slot : Bool,
  reduced_motion : Bool,
  target_mounted : Bool,
) -> MobileDockTabSwitchPlan where {
  // 1. Unconditional first-visit parity: an unmounted tab NEVER waits for
  //    synchronous render before sliding when a dock root switch can animate.
  proof_ensure: res => if tab_root_showing && !same_slot && !reduced_motion {
    res.start_slide_immediately &&
    !res.wait_for_render_before_slide &&
    res.async_mount_during_slide == !target_mounted
  } else {
    !res.start_slide_immediately && !res.async_mount_during_slide
  },
  // 2. Switching to the same slot or with reduced motion never slides.
  proof_ensure: res => if same_slot || reduced_motion {
    !res.start_slide_immediately && !res.wait_for_render_before_slide
  } else {
    true
  },
  // 3. Wait-for-render is only for non-root screens (e.g. More child -> root
  //    wood-sign morph), never for an unmounted dock root tab.
  proof_ensure: res => res.wait_for_render_before_slide ==
    (!tab_root_showing && !same_slot && !reduced_motion),
} {
  if same_slot || reduced_motion {
    {
      start_slide_immediately: false,
      async_mount_during_slide: false,
      wait_for_render_before_slide: false,
    }
  } else if tab_root_showing {
    {
      start_slide_immediately: true,
      async_mount_during_slide: !target_mounted,
      wait_for_render_before_slide: false,
    }
  } else {
    {
      start_slide_immediately: false,
      async_mount_during_slide: false,
      wait_for_render_before_slide: true,
    }
  }
}
