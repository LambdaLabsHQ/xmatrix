import { DurableObject } from "cloudflare:workers";
import { sha256Hex } from "@xmatrix/protocol";
import {
  createChannelSwitchAlertState,
  evaluateChannelSwitchAlertAlarm,
  formatChannelSwitchAlertSummary,
  recordChannelSwitchAlertSample,
  type ChannelSwitchAlertSample,
  type ChannelSwitchAlertState,
  type ChannelSwitchAlertTransition,
} from "./channel-switch-alert-policy";
import { diagnosticsDataPoint } from "./diagnostics";
import { occurNornEvent } from "./norn-events";
import { eventsStream } from "./norn-host";
import { dispatchProductMessageAppend } from "./product-message-append";
import { getLocatedDurableObjectStub } from "./relay-authority-locator";
import type { Env } from "./types";
import type { Value } from "./vendor/norn/runtime/value";

const STORAGE_STATE_KEY = "channel_switch_alert_state_v1";
const ALERT_APP = "xmatrix";
const ALERT_EVENT_KIND = "performance.channel_switch_alert";

function toRecordValue(fields: Record<string, string | number | boolean>): Value {
  const mapped: Record<string, Value> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "boolean") mapped[key] = { type: "bool", value };
    else if (typeof value === "number") mapped[key] = Number.isInteger(value) ? { type: "int", value: String(value) } : { type: "float", value: String(value) };
    else mapped[key] = { type: "string", value };
  }
  return { type: "record", fields: mapped };
}

async function emitChannelSwitchAlertTelemetry(env: Env, alert: ChannelSwitchAlertTransition): Promise<void> {
  if (!env.DIAGNOSTICS_AE) return;
  const point = await diagnosticsDataPoint({
    routeGroup: "channel",
    clientKind: alert.device,
    eventType: "channel_switch_alert",
    reason: `${alert.kind}:${alert.reason}`,
    status: alert.cache,
    count: alert.slowCount,
    durationMs: alert.worstMs,
  });
  env.DIAGNOSTICS_AE.writeDataPoint({
    ...point,
    blobs: [...(point.blobs ?? []), alert.appVersions[0] ?? "unknown", alert.hubVersions[0] ?? "unknown"],
    doubles: [...(point.doubles ?? []), alert.recentP50Ms, alert.baselineMedianMs ?? -1, alert.affectedUsers],
  });
}

export async function dispatchChannelSwitchAlert(
  env: Env,
  alert: ChannelSwitchAlertTransition,
  dependencies: {
    readonly occurEvent?: typeof occurNornEvent;
    readonly appendMessage?: typeof dispatchProductMessageAppend;
  } = {},
): Promise<void> {
  const mention = env.PERFORMANCE_ALERT_MENTION?.trim() || undefined;
  const summary = formatChannelSwitchAlertSummary(alert, mention);
  await emitChannelSwitchAlertTelemetry(env, alert);

  // Scope Norn event emission strictly to the operator-configured alert Space (fail-closed when unset).
  const alertSpaceId = env.PERFORMANCE_ALERT_SPACE_ID?.trim();
  if (alertSpaceId) {
    const source = `${alert.device}:${alert.cache}`;
    const occur = dependencies.occurEvent ?? occurNornEvent;
    await occur(env, {
      id: `perf-alert:${alert.eventId}`,
      spaceId: alertSpaceId,
      what: summary,
      cloudEvent: {
        app: ALERT_APP,
        kind: ALERT_EVENT_KIND,
        source,
        id: alert.eventId,
        data: toRecordValue({
          alertKind: alert.kind,
          incidentId: alert.incidentId,
          device: alert.device,
          cache: alert.cache,
          reason: alert.reason,
          slowCount: alert.slowCount,
          worstMs: alert.worstMs,
          recentP50Ms: alert.recentP50Ms,
          baselineMedianMs: alert.baselineMedianMs ?? -1,
          affectedUsers: alert.affectedUsers,
          appVersions: alert.appVersions.join(","),
          hubVersions: alert.hubVersions.join(","),
          recoveryVerified: alert.recoveryVerified,
          recoverySampleCount: alert.recoverySampleCount,
          recoveryP50Ms: alert.recoveryP50Ms ?? -1,
          summary,
        }),
      },
      matches: eventsStream(ALERT_APP, ALERT_EVENT_KIND, source),
    }).catch((error) => {
      console.warn("Channel switch alert Norn dispatch failed", {
        eventId: alert.eventId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  // Optional direct Channel alert posting for operator-configured performance monitoring Flow.
  const alertChannelId = env.PERFORMANCE_ALERT_CHANNEL_ID?.trim();
  const alertAuthorUserId = env.PERFORMANCE_ALERT_AUTHOR_USER_ID?.trim();
  if (alertChannelId && alertAuthorUserId) {
    const digest = await sha256Hex(alert.eventId);
    const append = dependencies.appendMessage ?? dispatchProductMessageAppend;
    try {
      const response = await append(env, alertChannelId, {
        commandId: `perf-switch-alert:${digest}`.slice(0, 200),
        messageId: `system:perf-switch-alert:${digest}`.slice(0, 200),
        channelId: alertChannelId,
        body: summary,
        messageKind: "xmatrix.system.performance-alert",
        principal: { kind: "user", id: alertAuthorUserId },
        xmatrixAuthor: true,
        residual: {
          appMetadata: {
            xmatrixProvenance: "system_fact",
            xmatrixSystemNotice: true,
            kind: "channel_switch_alert",
            alertKind: alert.kind,
            incidentId: alert.incidentId,
            device: alert.device,
            cache: alert.cache,
            reason: alert.reason,
          },
        },
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
    } catch (error) {
      console.warn("Channel switch alert message post failed", {
        eventId: alert.eventId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/**
 * Per-(device, cache) Durable Object that aggregates incoming real-user
 * channel-switch samples, coalesces slow spikes, re-alerts on ≥2× worsening
 * or ≥4× relative baseline regression, and schedules a single one-shot recovery
 * verification alarm only while an incident is open (zero polling when healthy).
 */
export class RelayChannelSwitchAlertMonitor extends DurableObject<Env> {
  private stateCache: ChannelSwitchAlertState | null = null;
  private scheduledAlarmAtMs: number | null = null;
  private mutationQueue: Promise<void> = Promise.resolve();

  private serialize<T>(work: () => Promise<T>): Promise<T> {
    const run = this.mutationQueue.then(work, work);
    this.mutationQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  private async loadState(device: string, cache: string): Promise<ChannelSwitchAlertState> {
    if (this.stateCache) return this.stateCache;
    const stored = await this.ctx.storage.get<ChannelSwitchAlertState>(STORAGE_STATE_KEY);
    this.stateCache = stored ?? createChannelSwitchAlertState(device, cache);
    return this.stateCache;
  }

  private async saveAndSchedule(
    state: ChannelSwitchAlertState,
    nextAlarmAtMs: number | null,
    hadOpenIncident: boolean,
  ): Promise<void> {
    await this.ctx.storage.put(STORAGE_STATE_KEY, state);
    this.stateCache = state;
    if (nextAlarmAtMs !== null) {
      if (this.scheduledAlarmAtMs !== nextAlarmAtMs) {
        await this.ctx.storage.setAlarm(nextAlarmAtMs);
        this.scheduledAlarmAtMs = nextAlarmAtMs;
      }
    } else if (hadOpenIncident || this.scheduledAlarmAtMs !== null) {
      await this.ctx.storage.deleteAlarm();
      this.scheduledAlarmAtMs = null;
    }
  }

  private async runTransition(
    loadAndStep: () => Promise<{ hadOpenIncident: boolean; step: ReturnType<typeof recordChannelSwitchAlertSample> } | null>,
  ): Promise<void> {
    const alert = await this.serialize(async () => {
      const result = await loadAndStep();
      if (!result) return undefined;
      await this.saveAndSchedule(result.step.state, result.step.nextAlarmAtMs, result.hadOpenIncident);
      return result.step.alert;
    });
    if (alert) await dispatchChannelSwitchAlert(this.env, alert);
  }

  async observe(sample: ChannelSwitchAlertSample): Promise<void> {
    await this.runTransition(async () => {
      const current = await this.loadState(sample.device, sample.cache);
      return { hadOpenIncident: current.incident !== null, step: recordChannelSwitchAlertSample(current, sample) };
    });
  }

  async alarm(): Promise<void> {
    await this.runTransition(async () => {
      const stored = this.stateCache ?? await this.ctx.storage.get<ChannelSwitchAlertState>(STORAGE_STATE_KEY);
      if (!stored) return null;
      this.stateCache = stored;
      this.scheduledAlarmAtMs = null;
      return { hadOpenIncident: stored.incident !== null, step: evaluateChannelSwitchAlertAlarm(stored, Date.now()) };
    });
  }
}

function normalizeBucketKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 48) || "unknown";
}

/** Routes one channel-switch observation to its entity-scoped `(device, cache)` monitor DO. */
export async function observeChannelSwitchAlert(
  env: Env,
  sample: ChannelSwitchAlertSample,
): Promise<void> {
  const namespace = env.RELAY_CHANNEL_SWITCH_ALERT_MONITOR;
  if (!namespace) return;
  const device = normalizeBucketKey(sample.device);
  const cache = normalizeBucketKey(sample.cache);
  const stub = getLocatedDurableObjectStub(namespace, `channel-switch-alert:${device}:${cache}`, env) as unknown as {
    observe(input: ChannelSwitchAlertSample): Promise<void>;
  };
  await stub.observe({ ...sample, device, cache });
}
