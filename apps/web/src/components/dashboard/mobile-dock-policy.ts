import { pageActive } from "@/lib/connectivity/connectivity";
import { mobilePlatform } from "@/lib/mobile-power";
import {
  iosThermalRuntimePolicy,
  mobileDockResolve,
  type IosThermalRuntimePlan,
  type MobileDockDecision,
  type MobileDockLifecyclePhase,
  type MobileDockShellKind,
} from "@xmatrix/core-mbt";
import { getDesktopBridge, type DesktopBridge } from "@/lib/desktop/bridge";
import { MOBILE_WARMUP_TAIL_HISTORY_LIMIT, WARMUP_TAIL_HISTORY_LIMIT } from "./workspace-shell-constants";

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

/** Android and iOS browsers share the native energy budget, including iPad desktop mode. */
export function isMobilePowerClient(): boolean {
  if (mobilePlatform()) return true;
  const bridge = getDesktopBridge();
  return bridge?.client === "android" || bridge?.platform === "android"
    || bridge?.client === "ios" || bridge?.platform === "ios";
}

export interface NativeThermalState {
  readonly thermalState: "nominal" | "fair" | "serious" | "critical";
  readonly lowPowerMode: boolean;
}

const NOMINAL_THERMAL_STATE: NativeThermalState = Object.freeze({
  thermalState: "nominal",
  lowPowerMode: false,
});

/** Reads the thermal & Low Power Mode state published by the native shells. */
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

/** True when the shell reports Low Power Mode or elevated thermal pressure (`fair`/`serious`/`critical`). */
export function isUnderThermalPressure(): boolean {
  const state = readNativeThermalState();
  return state.lowPowerMode || state.thermalState !== "nominal";
}

/** Subscribes to live native `xmatrix:thermal-state` updates emitted by iOS & Android shells. */
export function subscribeNativeThermalState(listener: (state: NativeThermalState) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => listener(readNativeThermalState());
  window.addEventListener("xmatrix:thermal-state", handler);
  return () => window.removeEventListener("xmatrix:thermal-state", handler);
}

export interface ChannelWarmupBudget {
  readonly maxChannels: number;
  readonly batchSize: number;
  readonly limit: number;
}

/**
 * Thermal-aware tiered channel-history warmup budget:
 * - Thermal pressure / Low Power Mode: 0 speculative background requests.
 * - iOS / Android nominal: one batch of up to 16 Channels × 20 rows.
 * - Elsewhere: return the first eight histories without waiting for 32
 *   Channels to share one response and compete for the same byte budget.
 */
export function resolveChannelWarmupBudget(limits: ChannelWarmupBudget): ChannelWarmupBudget {
  if (!pageActive() || isUnderThermalPressure()) {
    return { maxChannels: 0, batchSize: 0, limit: 0 };
  }
  if (isMobilePowerClient()) {
    return {
      maxChannels: Math.min(16, limits.maxChannels),
      batchSize: Math.min(16, limits.batchSize),
      limit: Math.min(MOBILE_WARMUP_TAIL_HISTORY_LIMIT, limits.limit),
    };
  }
  return { ...limits, batchSize: Math.min(8, limits.batchSize) };
}

/**
 * Single authoritative fold-aware visible-row target matching the active
 * device's `/tails` warmup row budget (20 on mobile, 25 on desktop).
 */
export function openingTailRowTarget(): number {
  return isMobilePowerClient() ? MOBILE_WARMUP_TAIL_HISTORY_LIMIT : WARMUP_TAIL_HISTORY_LIMIT;
}

/**
 * Resolves the Z3-proved mobile thermal & runtime energy budget (`ios_thermal_policy.mbt`)
 * for passive clocks, HTTP fallback polling, composer hint rotation, and streaming coalescing.
 * The iOS and Android shells and browsers share one budget.
 */
export function resolveIosThermalPolicy(input: {
  readonly wsPushLive: boolean;
  readonly paneActive: boolean;
  readonly requestedClockMs: number;
}): IosThermalRuntimePlan {
  return iosThermalRuntimePolicy({
    isIos: isMobilePowerClient(),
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

/** Additional speculative reads beyond the bounded first batch of Channel tails. */
export function canPrefetchInBackground(): boolean {
  return pageActive() && !isUnderThermalPressure() && resolveIosThermalPolicy({
    wsPushLive: false, paneActive: true, requestedClockMs: 5_000,
  }).allowBackgroundPrefetch;
}
