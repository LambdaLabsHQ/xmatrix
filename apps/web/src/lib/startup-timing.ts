"use client";

import {
  parseChannelSwitchObservation, parseStartupTimingReport, STARTUP_TIMING_MAX_MS, WEB_PROXY_ROUTES,
  type ChannelSwitchCache, type ChannelSwitchScale, type ChannelSwitchWaitReport, type StartupCache, type StartupTimingStage,
} from "@xmatrix/protocol";
import { admittedAppIdentity } from "@/lib/app-admission";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { diagnosticsMaySendNow } from "@/lib/diagnostics-preference";
import { onboardingDevice } from "@/lib/onboarding-funnel";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { currentWebVersion } from "@/lib/web-release-meta";

function currentReportedAppVersion(): string | undefined {
  return currentWebVersion() || admittedAppIdentity()?.version || undefined;
}

/**
 * When this page load first reached each stage of opening the app, in ms
 * since navigation started (docs/performance/channel-startup.md). Only the
 * first time counts: a later account switch or re-render is not a start.
 */
/** After the list lands, how long a start may still reach its messages before it is sent. */
export const STARTUP_REPORT_SETTLE_MS = 5_000;

const reached: Partial<Record<StartupTimingStage, number>> = {};
let startupState: "open" | "reported" | "invalidated" = wasHiddenDuringStartup() ? "invalidated" : "open";

function wasHiddenDuringStartup(): boolean {
  if (typeof document !== "undefined" && document.hidden) return true;
  if (typeof performance !== "undefined" && typeof performance.getEntriesByType === "function") {
    try {
      return performance.getEntriesByType("visibility-state").some((entry) => entry.name === "hidden");
    } catch {
      return false;
    }
  }
  return false;
}

function onStartupVisibilityChange(): void {
  if (typeof document !== "undefined" && document.hidden) invalidateStartupTiming();
}

function detachStartupLifecycleListeners(): void {
  if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
    document.removeEventListener("visibilitychange", onStartupVisibilityChange);
  }
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
    window.removeEventListener("pagehide", invalidateStartupTiming);
  }
}

function invalidateStartupTiming(): void {
  startupState = "invalidated";
  detachStartupLifecycleListeners();
}

if (startupState === "open") {
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onStartupVisibilityChange);
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", invalidateStartupTiming);
  }
}

export function markStartup(stage: StartupTimingStage): void {
  if (startupState !== "open" || reached[stage] !== undefined || typeof performance === "undefined") return;
  if (typeof document !== "undefined" && document.hidden) {
    invalidateStartupTiming();
    return;
  }
  const ms = performance.now();
  if (ms <= STARTUP_TIMING_MAX_MS) {
    reached[stage] = ms;
    performance.mark?.("xmatrix-start-" + stage);
  }
}

/**
 * Sends this load's start once, as its declared fields only (protocol
 * diagnostic-events). Nothing waits on it; an uncounted start changes nothing
 * on screen.
 */
export function reportStartupTiming(token: string | null | undefined, cache: StartupCache): void {
  if (startupState !== "open" || !token) return;
  if (typeof document !== "undefined" && document.hidden) {
    invalidateStartupTiming();
    return;
  }
  const appVersion = currentReportedAppVersion();
  const report = parseStartupTimingReport({
    device: onboardingDevice(),
    cache,
    ...(appVersion ? { appVersion } : {}),
    ...reached,
  });
  if (!report) return;
  startupState = "reported";
  detachStartupLifecycleListeners();
  void diagnosticsMaySendNow().then(async (send) => {
    if (!send || startupState !== "reported") return;
    const native = await getDesktopBridge()?.getLaunchTiming?.().catch(() => null);
    const body = native && parseStartupTimingReport({
      ...report, processToNavigation: native.processToNavigation, windowShown: native.windowShown,
    });
    return xmatrixApiRequest({ url: WEB_PROXY_ROUTES.observable_startup_timing, token, method: "POST", body: body || report });
  })
    .catch((error: unknown) => console.warn("[xmatrix] startup timing not counted", error));
}

/**
 * Reports the pending checkpoint or the eventual visible frame independently.
 * Carries no Channel or Space identifier; failures never affect the UI.
 */
export function reportChannelSwitchTiming(
  token: string | null | undefined,
  input: { cache: ChannelSwitchCache; messagesMs?: number; scale?: ChannelSwitchScale }
    & ({ visibleMs: number } | Pick<ChannelSwitchWaitReport, "waitingMs" | "stage">),
): void {
  if (!token) return;
  const appVersion = currentReportedAppVersion();
  const report = parseChannelSwitchObservation({
    device: onboardingDevice(),
    cache: input.cache,
    ...("waitingMs" in input
      ? { stage: input.stage, waitingMs: Math.min(STARTUP_TIMING_MAX_MS, input.waitingMs) }
      : { visibleMs: Math.min(STARTUP_TIMING_MAX_MS, Math.max(0, input.visibleMs)) }),
    ...(input.messagesMs !== undefined
      ? { messagesMs: Math.min(STARTUP_TIMING_MAX_MS, Math.max(0, input.messagesMs)) }
      : {}),
    ...(appVersion ? { appVersion } : {}),
    ...(input.scale ? { scale: input.scale } : {}),
  });
  if (!report) return;
  void diagnosticsMaySendNow().then((send) => {
    if (!send) return;
    return xmatrixApiRequest({
      url: WEB_PROXY_ROUTES.observable_channel_switch_timing,
      token,
      method: "POST",
      body: report,
      keepalive: "waitingMs" in report,
    });
  }).catch(() => undefined);
}
