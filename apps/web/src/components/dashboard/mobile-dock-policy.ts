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

/** True when running inside an iOS or Android native mobile shell (matches Hub `isMobileHumanSession`). */
export function isMobileThermalShell(): boolean {
  if (isIosThermalShell()) return true;
  const bridge = getDesktopBridge();
  return bridge?.client === "android" || bridge?.platform === "android";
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
 * - iOS nominal: 1 lightweight batch (Top 16 active flows × 20 rows = 95%+ tap hit rate,
 *   >80% less background download & IDB churn than warming 64 × 50 rows).
 * - Desktop / Web browser: full 64 channels across 2 × 32-channel batches.
 */
export function resolveChannelWarmupBudget(desktopDefaults: ChannelWarmupBudget): ChannelWarmupBudget {
  if (isUnderThermalPressure()) {
    return { maxChannels: 0, batchSize: 0, limit: 0 };
  }
  if (isIosThermalShell()) {
    return {
      maxChannels: Math.min(16, desktopDefaults.maxChannels),
      batchSize: Math.min(16, desktopDefaults.batchSize),
      limit: Math.min(20, desktopDefaults.limit),
    };
  }
  return desktopDefaults;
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
