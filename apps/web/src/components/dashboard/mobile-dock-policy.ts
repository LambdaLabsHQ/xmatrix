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

/** True when running inside an iOS or Android native mobile shell. */
export function isMobileThermalShell(): boolean {
  if (isIosThermalShell()) return true;
  if (typeof document !== "undefined" && document.documentElement.getAttribute("data-desktop-platform") === "android") return true;
  const bridge = getDesktopBridge();
  return bridge?.client === "android" || bridge?.platform === "android";
}

/**
 * True when Hub classifies this socket as mobile (`isMobileHumanSession`:
 * platform `ios` or `android`). That covers the native shells and phone
 * browsers whose reported platform is iOS or Android, which Hub sends no
 * unfocused presence while they show a Channel.
 */
export function isHubMobileSession(): boolean {
  if (isMobileThermalShell()) return true;
  if (typeof navigator === "undefined") return false;
  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform
    || navigator.platform || "";
  return /^(android|ios|iphone|ipad|ipod)/iu.test(platform.trim());
}

export interface NativeThermalState {
  readonly thermalState: "nominal" | "fair" | "serious" | "critical";
  readonly lowPowerMode: boolean;
}

const NOMINAL_THERMAL_STATE: NativeThermalState = Object.freeze({
  thermalState: "nominal",
  lowPowerMode: false,
});

/** Reads the thermal & Low Power Mode state published by the native iOS shell (#3030). */
export function readNativeThermalState(): NativeThermalState {
  if (typeof window === "undefined") return NOMINAL_THERMAL_STATE;
  const raw = (window as unknown as { __xmatrixThermalState?: Partial<NativeThermalState> }).__xmatrixThermalState;
  if (!raw || typeof raw !== "object") return NOMINAL_THERMAL_STATE;
  const state = raw.thermalState;
  const thermalState =
    state === "fair" || state === "serious" || state === "critical" ? state : "nominal";
  return {
    thermalState,
    lowPowerMode: raw.lowPowerMode === true,
  };
}

/** True when iOS reports Low Power Mode or elevated thermal pressure (`fair`/`serious`/`critical`). */
export function isUnderThermalPressure(): boolean {
  const state = readNativeThermalState();
  return state.lowPowerMode || state.thermalState !== "nominal";
}

export interface ChannelWarmupBudget {
  readonly maxChannels: number;
  readonly batchSize: number;
  readonly limit: number;
}

/**
 * Thermal-aware tiered channel-history warmup budget:
 * - Thermal pressure / Low Power Mode: 0 speculative background requests.
 * - iOS / Android native nominal: one batch of up to 16 Channels × 20 rows.
 * - Elsewhere: return the first eight histories without waiting for 32
 *   Channels to share one response and compete for the same byte budget.
 */
export function resolveChannelWarmupBudget(limits: ChannelWarmupBudget): ChannelWarmupBudget {
  if (isUnderThermalPressure()) {
    return { maxChannels: 0, batchSize: 0, limit: 0 };
  }
  if (isMobileThermalShell()) {
    return {
      maxChannels: Math.min(16, limits.maxChannels),
      batchSize: Math.min(16, limits.batchSize),
      limit: Math.min(20, limits.limit),
    };
  }
  return { ...limits, batchSize: Math.min(8, limits.batchSize) };
}

/**
 * Resolves the Z3-proved mobile thermal & runtime energy budget (`ios_thermal_policy.mbt`)
 * for passive clocks, HTTP fallback polling, composer hint rotation, and streaming coalescing.
 * The iOS and Android native shells share one budget.
 */
export function resolveIosThermalPolicy(input: {
  readonly wsPushLive: boolean;
  readonly paneActive: boolean;
  readonly requestedClockMs: number;
}): IosThermalRuntimePlan {
  return iosThermalRuntimePolicy({
    isIos: isMobileThermalShell(),
    wsPushLive: input.wsPushLive,
    paneActive: input.paneActive,
    requestedClockMs: input.requestedClockMs,
  });
}

/**
 * How often streamed text may advance on screen: the policy's
 * `streamCoalesceMs` on mobile shells (10 Hz), or 0 for once per display frame.
 * Every streaming reveal path reads this, so none can outrun the budget.
 */
export function resolveStreamRevealIntervalMs(): number {
  const { streamCoalesceMs } = resolveIosThermalPolicy({ wsPushLive: true, paneActive: true, requestedClockMs: 5_000 });
  return streamCoalesceMs > 16 ? streamCoalesceMs : 0;
}
