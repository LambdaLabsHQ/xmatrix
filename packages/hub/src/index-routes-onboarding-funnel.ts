import {
  HUB_ROUTES,
  parseChannelSwitchObservation,
  parseDesktopDaemonFailureReport,
  parseOnboardingFunnelEvent,
  parseStartupTimingReport,
  STARTUP_TIMING_STAGES,
  type ChannelSwitchTimingReport,
  type ChannelSwitchWaitReport,
  type DesktopDaemonFailureReport,
  type OnboardingFunnelEvent,
  type StartupTimingReport,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { observeChannelSwitchAlert } from "./channel-switch-alert-do";
import { diagnosticsDataPoint } from "./diagnostics";
import { withHubRoute } from "./route-helpers";
import { resolveHubHandshakeIdentity } from "./runtime-transport/hub-handshake-metadata";
import type { Env } from "./types";

function diagnosticsReportRoute<T>(
  app: Hono<{ Bindings: Env }>,
  route: string,
  parse: (value: unknown) => T | undefined,
  refusal: { error: string; code: string },
  dataPoint: (report: T, userId: string, hashKey: string | undefined, env: Env) => Promise<AnalyticsEngineDataPoint>,
  afterWrite?: (report: T, point: AnalyticsEngineDataPoint, env: Env) => Promise<void> | void,
): void {
  app.post(route, withHubRoute({ auth: "human" }, async ({ c, user: person }) => {
    const report = parse(await c.req.json().catch(() => undefined));
    if (!report) return c.json(refusal, 400);
    if (!c.env.DIAGNOSTICS_AE) return c.json({ error: "telemetry sink unavailable", code: "telemetry_unavailable" }, 503);
    const point = await dataPoint(
      report, person.id, c.env.DIAGNOSTICS_HASH_SECRET || c.env.BETTER_AUTH_SECRET, c.env,
    );
    c.env.DIAGNOSTICS_AE.writeDataPoint(point);
    if (afterWrite) {
      const work = Promise.resolve(afterWrite(report, point, c.env)).catch(() => {});
      try {
        c.executionCtx.waitUntil(work);
      } catch {
        // Test harnesses without an ExecutionContext still run best-effort in background.
      }
    }
    return c.body(null, 204);
  }));
}

export function registerOnboardingFunnelRoutes(app: Hono<{ Bindings: Env }>): void {
  diagnosticsReportRoute(app, HUB_ROUTES.observable_onboarding_step, parseOnboardingFunnelEvent,
    { error: "Not an onboarding step", code: "invalid_onboarding_step" }, onboardingStepDataPoint);
  diagnosticsReportRoute(app, HUB_ROUTES.observable_desktop_daemon_failure, parseDesktopDaemonFailureReport,
    { error: "Not a daemon start failure", code: "invalid_daemon_failure" }, desktopDaemonFailureDataPoint);
  diagnosticsReportRoute(app, HUB_ROUTES.observable_startup_timing, parseStartupTimingReport,
    { error: "Not a startup timing", code: "invalid_startup_timing" }, startupTimingDataPoint);
  diagnosticsReportRoute(app, HUB_ROUTES.observable_channel_switch_timing, parseChannelSwitchObservation,
    { error: "Not a channel switch timing", code: "invalid_channel_switch_timing" },
    (report, userId, key, env) => channelSwitchTimingDataPoint(report, userId, key, resolveHubHandshakeIdentity(env).hubVersion),
    (report, point, env) => {
      const waiting = "waitingMs" in report;
      const userHash = typeof point.indexes?.[0] === "string" ? point.indexes[0] : "anonymous";
      return observeChannelSwitchAlert(env, {
        nowMs: Date.now(),
        device: report.device,
        cache: report.cache,
        appVersion: report.appVersion ?? "unknown",
        hubVersion: resolveHubHandshakeIdentity(env).hubVersion ?? "",
        elapsedMs: waiting ? report.waitingMs : report.visibleMs,
        messagesMs: report.messagesMs,
        waiting,
        stage: waiting ? report.stage : undefined,
        userHash,
      });
    });
}

export function onboardingStepDataPoint(event: OnboardingFunnelEvent, userId: string, hashKey: string | undefined) {
  return diagnosticsDataPoint({
    userId, hashKey, routeGroup: "onboarding", eventType: "onboarding_step",
    clientKind: event.device, status: event.surface, reason: event.starter ? `${event.step}:${event.starter}` : event.step,
  });
}

export async function desktopDaemonFailureDataPoint(report: DesktopDaemonFailureReport, userId: string, hashKey: string | undefined) {
  const point = await diagnosticsDataPoint({
    userId, hashKey, routeGroup: "desktop", eventType: "daemon_start_failed",
    clientKind: report.platform, reason: report.stage, status: report.appVersion,
  });
  return { ...point, blobs: [...(point.blobs ?? []), report.detail ?? ""], doubles: [...(point.doubles ?? []), report.exitCode ?? -1] };
}

export async function startupTimingDataPoint(report: StartupTimingReport, userId: string, hashKey: string | undefined) {
  const point = await diagnosticsDataPoint({
    userId, hashKey, routeGroup: "startup", eventType: "startup_timing",
    clientKind: report.device, reason: report.cache, status: report.appVersion,
  });
  return { ...point, doubles: [...(point.doubles ?? []), ...STARTUP_TIMING_STAGES.map((stage) => report[stage] ?? -1)] };
}

export async function channelSwitchTimingDataPoint(
  report: ChannelSwitchTimingReport | ChannelSwitchWaitReport,
  userId: string,
  hashKey: string | undefined,
  hubVersion?: string,
) {
  const waiting = "waitingMs" in report;
  const elapsed = waiting ? report.waitingMs : report.visibleMs;
  const point = await diagnosticsDataPoint({
    userId, hashKey, routeGroup: "channel",
    eventType: waiting ? "channel_switch_waiting" : "channel_switch_timing",
    clientKind: report.device, reason: report.cache, status: report.appVersion, durationMs: elapsed,
  });
  return {
    ...point,
    blobs: [...(point.blobs ?? []), report.scale ?? "unknown", hubVersion ?? "", ...(waiting ? [report.stage] : [])],
    doubles: [...(point.doubles ?? []), elapsed, report.messagesMs ?? -1],
  };
}
