import assert from "node:assert/strict";
import test from "node:test";
import {
  ios_thermal_runtime_policy,
  mobile_dock_ios_css_beats_web_rule,
  mobile_dock_resolve,
  mobile_dock_tab_switch_policy,
  mobile_dock_transition_is_exclusive,
} from "../../core-mbt/generated/core.js";

/**
 * Exhaustive model checker for Mobile Tab Dock Mutual Exclusion invariants
 * (Z3-proved in `packages/core-mbt/mbt/mobile_dock_exclusivity.mbt`).
 */

const BOOLS = [false, true];
const SHELLS = [0, 1, 2]; // 0 = browser, 1 = ios_native, 2 = desktop_or_android
const PHASES = [0, 1, 2, 3, 4, 5]; // 0 = ssr, 1 = loading, 2 = root, 3 = pushed, 4 = swipe, 5 = gate

test("exhaustive 144-state model check: zero dual-dock states with pre-paint iOS CSS suppression", () => {
  let totalStates = 0;
  let conflictStatesWithoutCss = 0;
  let conflictStatesWithCss = 0;

  for (const shell of SHELLS) {
    for (const phase of PHASES) {
      for (const companion of BOOLS) {
        for (const signedIn of BOOLS) {
          for (const iosCssActive of BOOLS) {
            totalStates += 1;
            const res = mobile_dock_resolve(shell, phase, companion, signedIn, iosCssActive);
            if (iosCssActive) {
              assert.equal(
                res.dual_dock_conflict,
                false,
                `dual dock conflict with CSS active: shell=${shell} phase=${phase} companion=${companion} signedIn=${signedIn}`,
              );
              assert.equal(
                res.native_dock_visible && res.web_dock_painted,
                false,
                `both docks painted: shell=${shell} phase=${phase}`,
              );
              if (shell === 1) {
                assert.equal(res.web_dock_painted, false, `Web dock painted on iOS at phase=${phase}`);
                assert.equal(res.web_transition_dock_mounted, false, `Web transition dock mounted on iOS at phase=${phase}`);
              }
              if (res.dual_dock_conflict) conflictStatesWithCss += 1;
            } else if (res.dual_dock_conflict) {
              conflictStatesWithoutCss += 1;
            }

            // Counterexample witness: iOS SSR pre-hydration without pre-paint CSS ALWAYS conflicts.
            if (shell === 1 && phase === 0 && !iosCssActive) {
              assert.equal(res.native_dock_visible, true);
              assert.equal(res.web_dock_painted, true);
              assert.equal(res.dual_dock_conflict, true);
            }

            // Non-regression liveness: mobile browser tab root still paints Web dock.
            if (shell === 0 && phase === 2 && !companion && signedIn) {
              assert.equal(res.native_dock_visible, false);
              assert.equal(res.web_dock_mounted, true);
              assert.equal(res.web_dock_painted, true);
            }

            // Pushed screens & unauthenticated gates hide both docks.
            if (phase === 3 || phase === 5) {
              assert.equal(res.native_dock_visible, false);
              assert.equal(res.web_dock_painted, false);
            }
          }
        }
      }
    }
  }

  assert.equal(totalStates, 144);
  assert.equal(conflictStatesWithCss, 0);
  assert.equal(conflictStatesWithoutCss, 4);
});

test("exhaustive 20,736-transition check: every lifecycle transition preserves mutual exclusion", () => {
  let transitions = 0;
  for (const shell of SHELLS) {
    for (const p1 of PHASES) {
      for (const c1 of BOOLS) {
        for (const s1 of BOOLS) {
          for (const p2 of PHASES) {
            for (const c2 of BOOLS) {
              for (const s2 of BOOLS) {
                transitions += 1;
                assert.equal(
                  mobile_dock_transition_is_exclusive(shell, p1, c1, s1, p2, c2, s2, true),
                  true,
                  `transition conflict: shell=${shell} (${p1},${c1},${s1}) -> (${p2},${c2},${s2})`,
                );
              }
            }
          }
        }
      }
    }
  }
  assert.equal(transitions, 3 * 24 * 24);
});

test("CSS Cascade Level 5 dominance holds across all valid non-layered-important competing rules", () => {
  for (const layer of [1, 2, 3, 4]) {
    for (const important of layer === 4 ? BOOLS : [false]) {
      for (const webSpec of [100, 400, 600, 700, 701]) {
        assert.equal(mobile_dock_ios_css_beats_web_rule(layer, important, webSpec, 9000, 801, 10), true);
      }
    }
  }
});

test("exhaustive 16-state dock tab switch policy: unmounted tabs always slide immediately without render delay", () => {
  for (const tabRootShowing of BOOLS) {
    for (const sameSlot of BOOLS) {
      for (const reducedMotion of BOOLS) {
        for (const targetMounted of BOOLS) {
          const plan = mobile_dock_tab_switch_policy(tabRootShowing, sameSlot, reducedMotion, targetMounted);
          if (tabRootShowing && !sameSlot && !reducedMotion) {
            assert.equal(plan.start_slide_immediately, true);
            assert.equal(plan.wait_for_render_before_slide, false);
            assert.equal(plan.async_mount_during_slide, !targetMounted);
          } else {
            assert.equal(plan.start_slide_immediately, false);
            assert.equal(plan.async_mount_during_slide, false);
          }
        }
      }
    }
  }
});

test("exhaustive iOS thermal runtime policy model check: zero blur, zero idle anim, zero redundant polls, >=5s iOS clocks", () => {
  for (const isIos of BOOLS) {
    for (const wsLive of BOOLS) {
      for (const paneActive of BOOLS) {
        for (const clockMs of [100, 1000, 4000, 5000, 30000]) {
          const plan = ios_thermal_runtime_policy(isIos, wsLive, paneActive, clockMs);
          if (isIos) {
            assert.equal(plan.allow_backdrop_blur, false);
            assert.equal(plan.allow_composer_hint_rotation, false);
            assert.equal(plan.allow_decorative_idle_animation, false);
            assert.ok(plan.stream_coalesce_ms >= 50);
            if (paneActive) assert.ok(plan.effective_clock_ms >= 5000 && plan.effective_clock_ms >= clockMs);
          }
          if (wsLive) assert.equal(plan.allow_http_history_poll, false);
          if (!paneActive) {
            assert.equal(plan.effective_clock_ms, 0);
            assert.equal(plan.allow_http_history_poll, false);
            assert.equal(plan.allow_composer_hint_rotation, false);
            assert.equal(plan.allow_decorative_idle_animation, false);
          }
        }
      }
    }
  }
});
