import { parseDiagnosticEvent, type DiagnosticEventSchema } from "./diagnostic-events.js";
import { ONBOARDING_DEVICES, type OnboardingDevice } from "./onboarding-funnel.js";

/**
 * How long one app start took for the person, in milliseconds since the
 * page's navigation started (docs/performance/channel-startup.md). A stage the
 * start never reached is absent. Nothing names the person's data.
 */
// Append only. The first four Analytics Engine columns keep their meanings.
// entry and visible are navigation-relative. The last two are process-relative
// and only supplied by the first document of a supported desktop process.
export const STARTUP_TIMING_STAGES = [
  "shell", "signedIn", "list", "messages", "entry", "visible", "processToNavigation", "windowShown",
] as const;
export type StartupTimingStage = typeof STARTUP_TIMING_STAGES[number];

/** Whether this device painted its last list before the session was confirmed. */
export const STARTUP_CACHES = ["warm", "cold"] as const;
export type StartupCache = typeof STARTUP_CACHES[number];

export type StartupTimingReport = {
  device: OnboardingDevice;
  cache: StartupCache;
  appVersion?: string;
} & Partial<Record<StartupTimingStage, number>>;

/** Longest stage time a report may carry: a start slower than this is reported as this. */
export const STARTUP_TIMING_MAX_MS = 120_000;

/** The declared fields of one app start (src/diagnostic-events.ts). */
const STARTUP_TIMING_EVENT = {
  device: { kind: "enum", values: ONBOARDING_DEVICES },
  cache: { kind: "enum", values: STARTUP_CACHES },
  appVersion: { kind: "version", optional: true },
  ...Object.fromEntries(STARTUP_TIMING_STAGES.map((stage) =>
    [stage, { kind: "number", min: 0, max: STARTUP_TIMING_MAX_MS, optional: true } as const])) as
    Record<StartupTimingStage, { kind: "number"; min: 0; max: typeof STARTUP_TIMING_MAX_MS; optional: true }>,
} as const satisfies DiagnosticEventSchema;

/** One start as a client reports it; anything else is not counted. */
export function parseStartupTimingReport(value: unknown): StartupTimingReport | undefined {
  const report = parseDiagnosticEvent(STARTUP_TIMING_EVENT, value);
  if (!report) return undefined;
  const parsed: StartupTimingReport = {
    device: report.device,
    cache: report.cache,
    ...(report.appVersion !== undefined ? { appVersion: report.appVersion } : {}),
  };
  for (const stage of STARTUP_TIMING_STAGES) {
    const ms = report[stage];
    if (ms !== undefined) parsed[stage] = Math.round(ms);
  }
  return parsed;
}

/** How the target Channel's opening window was satisfied at switch entry. */
export const CHANNEL_SWITCH_CACHES = ["hit", "preload", "miss"] as const;
export type ChannelSwitchCache = typeof CHANNEL_SWITCH_CACHES[number];

/** Coarse non-identifying message-count bucket of the target Channel. */
export const CHANNEL_SWITCH_SCALES = ["empty", "small", "medium", "large", "xlarge"] as const;
export type ChannelSwitchScale = typeof CHANNEL_SWITCH_SCALES[number];

export function channelSwitchScaleOf(messageCount: number | null | undefined): ChannelSwitchScale | undefined {
  if (typeof messageCount !== "number" || !Number.isFinite(messageCount) || messageCount < 0) return undefined;
  if (messageCount === 0) return "empty";
  if (messageCount <= 50) return "small";
  if (messageCount <= 500) return "medium";
  if (messageCount <= 5_000) return "large";
  return "xlarge";
}

export type ChannelSwitchTimingReport = {
  device: OnboardingDevice;
  cache: ChannelSwitchCache;
  visibleMs: number;
  messagesMs?: number;
  appVersion?: string;
  scale?: ChannelSwitchScale;
};

/** One foreground checkpoint, independent of whether a visible frame ever arrives. */
export const CHANNEL_SWITCH_WAIT_MS = 1_000;
const CHANNEL_SWITCH_WAIT_STAGES = ["messages", "context", "frame"] as const;
export type ChannelSwitchWaitReport = Omit<ChannelSwitchTimingReport, "visibleMs"> & {
  waitingMs: number;
  stage: typeof CHANNEL_SWITCH_WAIT_STAGES[number];
};

const CHANNEL_SWITCH_FIELDS = {
  device: { kind: "enum", values: ONBOARDING_DEVICES },
  cache: { kind: "enum", values: CHANNEL_SWITCH_CACHES },
  messagesMs: { kind: "number", min: 0, max: STARTUP_TIMING_MAX_MS, optional: true },
  appVersion: { kind: "version", optional: true },
  scale: { kind: "enum", values: CHANNEL_SWITCH_SCALES, optional: true },
} as const satisfies DiagnosticEventSchema;

const CHANNEL_SWITCH_TIMING_EVENT = {
  ...CHANNEL_SWITCH_FIELDS,
  visibleMs: { kind: "number", min: 0, max: STARTUP_TIMING_MAX_MS },
} as const satisfies DiagnosticEventSchema;

const CHANNEL_SWITCH_WAIT_EVENT = {
  ...CHANNEL_SWITCH_FIELDS,
  stage: { kind: "enum", values: CHANNEL_SWITCH_WAIT_STAGES },
  waitingMs: { kind: "number", min: CHANNEL_SWITCH_WAIT_MS, max: STARTUP_TIMING_MAX_MS },
} as const satisfies DiagnosticEventSchema;

/** Strictly disjoint wire formats. Never turn a lower bound into a completion. */
export function parseChannelSwitchObservation(value: unknown): ChannelSwitchTimingReport | ChannelSwitchWaitReport | undefined {
  if (!value || typeof value !== "object" || !Object.hasOwn(value, "waitingMs")) return parseChannelSwitchTimingReport(value);
  const report = parseDiagnosticEvent(CHANNEL_SWITCH_WAIT_EVENT, value);
  if (!report || (report.stage === "messages") !== (report.messagesMs === undefined)
    || (report.messagesMs !== undefined && report.messagesMs > report.waitingMs)) return undefined;
  return {
    ...report,
    waitingMs: Math.round(report.waitingMs),
    ...(report.messagesMs !== undefined ? { messagesMs: Math.round(report.messagesMs) } : {}),
  };
}

/** One in-app Channel switch duration (selection to visible frame); carries no Channel or Space id. */
export function parseChannelSwitchTimingReport(value: unknown): ChannelSwitchTimingReport | undefined {
  const report = parseDiagnosticEvent(CHANNEL_SWITCH_TIMING_EVENT, value);
  if (!report) return undefined;
  return {
    device: report.device,
    cache: report.cache,
    visibleMs: Math.round(report.visibleMs),
    ...(report.messagesMs !== undefined ? { messagesMs: Math.round(report.messagesMs) } : {}),
    ...(report.appVersion !== undefined ? { appVersion: report.appVersion } : {}),
    ...(report.scale !== undefined ? { scale: report.scale } : {}),
  };
}
