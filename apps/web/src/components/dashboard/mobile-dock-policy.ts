import {
  iosThermalRuntimePolicy,
  mobileDockResolve,
  type IosThermalRuntimePlan,
  type MobileDockDecision,
  type MobileDockLifecyclePhase,
  type MobileDockShellKind,
} from "@xmatrix/core-mbt";
import { getDesktopBridge, type DesktopBridge } from "@/lib/desktop/bridge";

/**
 * Classifies the host shell for mobile tab dock ownership:
 * - `"ios"` owns the native UIKit UITabBar and must never paint a Web dock.
 * - `"browser"` and `"desktop_or_android"` render the Web MobileTabDock on mobile viewports.
 */
export function resolveMobileDockShellKind(bridge: DesktopBridge | null | undefined): MobileDockShellKind {
  if (bridge?.client === "ios" || bridge?.platform === "ios") return "ios";
  if (bridge) return "desktop_or_android";
  return "browser";
}

/**
 * Checks whether the synchronous pre-paint `<html data-desktop-platform="ios">`
 * attribute from `site-document.tsx` is active in the current document.
 */
export function isIosPrePaintDockSuppressionActive(): boolean {
  return typeof document !== "undefined"
    && document.documentElement.getAttribute("data-desktop-platform") === "ios";
}

/**
 * Single authoritative Web boundary for mobile tab dock visibility across
 * startup (`AppPreparationGate`), workspace screens (`WorkspaceShellView`),
 * and swipe-back transitions (`MobileListTransitionLayer`).
 *
 * Delegates to the Z3-proved `mobileDockResolve` core (`packages/core-mbt/mbt/mobile_dock_exclusivity.mbt`),
 * guaranteeing `!(nativeDockVisible && webDockPainted)` across every lifecycle phase.
 */
export function resolveMobileDockVisibility(input: {
  readonly bridge: DesktopBridge | null | undefined;
  readonly phase: MobileDockLifecyclePhase;
  readonly companion: boolean;
  readonly signedIn: boolean;
}): MobileDockDecision {
  return mobileDockResolve({
    shellKind: resolveMobileDockShellKind(input.bridge),
    phase: input.phase,
    companion: input.companion,
    signedIn: input.signedIn,
    iosCssHidesWebDock: isIosPrePaintDockSuppressionActive(),
  });
}

/** True when running inside the iOS native WKWebView shell. */
export function isIosThermalShell(): boolean {
  if (isIosPrePaintDockSuppressionActive()) return true;
  const bridge = getDesktopBridge();
  return bridge?.client === "ios" || bridge?.platform === "ios";
}

/**
 * Resolves the Z3-proved iOS thermal & runtime energy budget (`ios_thermal_policy.mbt`)
 * for passive clocks, HTTP fallback polling, composer hint rotation, and streaming coalescing.
 */
export function resolveIosThermalPolicy(input: {
  readonly wsPushLive: boolean;
  readonly paneActive: boolean;
  readonly requestedClockMs: number;
}): IosThermalRuntimePlan {
  return iosThermalRuntimePolicy({
    isIos: isIosThermalShell(),
    wsPushLive: input.wsPushLive,
    paneActive: input.paneActive,
    requestedClockMs: input.requestedClockMs,
  });
}
