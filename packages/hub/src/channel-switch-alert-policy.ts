/**
 * Pure, event-driven state machine for real-time channel-switch latency
 * regression alerting. Runs inside per-(device, cache) Durable Objects on
 * incoming real-user diagnostics samples — zero polling when healthy.
 */

export const CHANNEL_SWITCH_ALERT_WINDOW_MS = 15 * 60_000;
export const CHANNEL_SWITCH_SLOW_MS = 1_000;
export const CHANNEL_SWITCH_FAST_MS = 500;
export const CHANNEL_SWITCH_OPEN_MIN_SLOW = 3;
export const CHANNEL_SWITCH_OPEN_WORST_MS = 1_500;
export const CHANNEL_SWITCH_OPEN_BURST_COUNT = 5;
export const CHANNEL_SWITCH_REGRESSION_MIN_SAMPLES = 3;
export const CHANNEL_SWITCH_REGRESSION_RATIO = 4;
export const CHANNEL_SWITCH_REGRESSION_MIN_DELTA_MS = 1_000;
export const CHANNEL_SWITCH_ESCALATION_RATIO = 2;
export const CHANNEL_SWITCH_ESCALATION_MIN_DELTA_MS = 1_000;
export const CHANNEL_SWITCH_ESCALATION_COOLDOWN_MS = 5 * 60_000;
export const CHANNEL_SWITCH_RECOVERY_QUIET_MS = 30 * 60_000;
export const CHANNEL_SWITCH_RECOVERY_EARLY_QUIET_MS = 10 * 60_000;
export const CHANNEL_SWITCH_RECOVERY_FAST_SAMPLES = 5;

const MAX_RETAINED_SAMPLES = 120;
const BASELINE_MIN_SAMPLES = 5;
const BASELINE_EWMA_ALPHA = 0.2;
const BASELINE_MIN_MS = 25;
const BASELINE_MAX_MS = 10_000;
const MAX_TRACKED_STRINGS = 16;
const WAITING_VISIBLE_COALESCE_WINDOW_MS = 60_000;
const OUT_OF_ORDER_WAITING_COALESCE_WINDOW_MS = 15_000;

export interface ChannelSwitchAlertSample {
  readonly nowMs: number;
  readonly device: string;
  readonly cache: string;
  readonly appVersion: string;
  readonly hubVersion: string;
  readonly elapsedMs: number;
  readonly messagesMs?: number;
  readonly waiting: boolean;
  readonly stage?: string;
  readonly userHash: string;
}

export interface StoredSwitchSample {
  readonly atMs: number;
  readonly elapsedMs: number;
  readonly waiting: boolean;
  readonly hadWaiting?: boolean;
  readonly appVersion: string;
  readonly hubVersion: string;
  readonly userHash: string;
}

export type ChannelSwitchAlertReason = "stall_burst" | "relative_regression";
export type ChannelSwitchAlertKind = "opened" | "worsened" | "recovered";

export interface ActiveChannelSwitchIncident {
  readonly incidentId: string;
  readonly openedAtMs: number;
  readonly lastSlowAtMs: number;
  readonly lastAlertAtMs: number;
  readonly lastAlertWorstMs: number;
  readonly lastAlertP50Ms: number;
  readonly reason: ChannelSwitchAlertReason;
  readonly slowCount: number;
  readonly worstMs: number;
  readonly recentP50Ms: number;
  readonly baselineMedianMs: number | null;
  readonly appVersions: readonly string[];
  readonly hubVersions: readonly string[];
  readonly userHashes: readonly string[];
  readonly fastSinceLastSlow: readonly number[];
}

export interface ChannelSwitchAlertState {
  readonly device: string;
  readonly cache: string;
  readonly samples: readonly StoredSwitchSample[];
  readonly baselineMedianMs: number | null;
  readonly baselineSampleCount: number;
  readonly incident: ActiveChannelSwitchIncident | null;
}

export interface ChannelSwitchAlertTransition {
  readonly kind: ChannelSwitchAlertKind;
  readonly eventId: string;
  readonly incidentId: string;
  readonly device: string;
  readonly cache: string;
  readonly reason: ChannelSwitchAlertReason;
  readonly atMs: number;
  readonly slowCount: number;
  readonly worstMs: number;
  readonly recentP50Ms: number;
  readonly baselineMedianMs: number | null;
  readonly affectedUsers: number;
  readonly appVersions: readonly string[];
  readonly hubVersions: readonly string[];
  readonly recoveryVerified: boolean;
  readonly recoverySampleCount: number;
  readonly recoveryP50Ms: number | null;
}

export interface ChannelSwitchAlertStep {
  readonly state: ChannelSwitchAlertState;
  readonly alert?: ChannelSwitchAlertTransition;
  readonly nextAlarmAtMs: number | null;
}

export function createChannelSwitchAlertState(device: string, cache: string): ChannelSwitchAlertState {
  return {
    device: device.trim().toLowerCase() || "unknown",
    cache: cache.trim().toLowerCase() || "unknown",
    samples: [],
    baselineMedianMs: null,
    baselineSampleCount: 0,
    incident: null,
  };
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function addBoundedUnique(existing: readonly string[], next: string): string[] {
  const clean = next.trim();
  if (!clean || existing.includes(clean)) return [...existing];
  if (existing.length >= MAX_TRACKED_STRINGS) return [...existing.slice(1), clean];
  return [...existing, clean];
}

function clampBaseline(ms: number): number {
  return Math.max(BASELINE_MIN_MS, Math.min(BASELINE_MAX_MS, Math.round(ms)));
}

function detectBreach(
  recentSamples: readonly StoredSwitchSample[],
  baselineMedianMs: number | null,
): { reason: ChannelSwitchAlertReason; slowCount: number; worstMs: number; recentP50Ms: number } | null {
  if (recentSamples.length === 0) return null;
  const elapsed = recentSamples.map((s) => s.elapsedMs);
  const recentP50Ms = medianOf(elapsed);
  const slow = recentSamples.filter((s) => s.elapsedMs >= CHANNEL_SWITCH_SLOW_MS);
  const worstMs = elapsed.reduce((max, value) => (value > max ? value : max), 0);

  // Relative regression takes precedence so "4x slower on an already-slow path" is surfaced explicitly.
  if (
    baselineMedianMs !== null
    && recentSamples.length >= CHANNEL_SWITCH_REGRESSION_MIN_SAMPLES
    && recentP50Ms >= Math.max(
      baselineMedianMs * CHANNEL_SWITCH_REGRESSION_RATIO,
      baselineMedianMs + CHANNEL_SWITCH_REGRESSION_MIN_DELTA_MS,
    )
  ) {
    return { reason: "relative_regression", slowCount: slow.length, worstMs, recentP50Ms };
  }
  if (
    slow.length >= CHANNEL_SWITCH_OPEN_BURST_COUNT
    || (slow.length >= CHANNEL_SWITCH_OPEN_MIN_SLOW && worstMs >= CHANNEL_SWITCH_OPEN_WORST_MS)
  ) {
    return { reason: "stall_burst", slowCount: slow.length, worstMs, recentP50Ms };
  }
  return null;
}

function buildTransition(
  kind: ChannelSwitchAlertKind,
  incident: ActiveChannelSwitchIncident,
  device: string,
  cache: string,
  atMs: number,
  recovery: { verified: boolean; sampleCount: number; p50Ms: number | null },
): ChannelSwitchAlertTransition {
  return {
    kind,
    eventId: `${incident.incidentId}:${kind}:${atMs}`,
    incidentId: incident.incidentId,
    device,
    cache,
    reason: incident.reason,
    atMs,
    slowCount: incident.slowCount,
    worstMs: incident.worstMs,
    recentP50Ms: incident.recentP50Ms,
    baselineMedianMs: incident.baselineMedianMs,
    affectedUsers: incident.userHashes.length,
    appVersions: incident.appVersions,
    hubVersions: incident.hubVersions,
    recoveryVerified: recovery.verified,
    recoverySampleCount: recovery.sampleCount,
    recoveryP50Ms: recovery.p50Ms,
  };
}

export function recordChannelSwitchAlertSample(
  state: ChannelSwitchAlertState,
  sample: ChannelSwitchAlertSample,
): ChannelSwitchAlertStep {
  const nowMs = Math.max(0, Math.round(sample.nowMs));
  const elapsedMs = Math.max(0, Math.round(sample.elapsedMs));
  const windowAnchorMs = state.samples.reduce((max, s) => (s.atMs > max ? s.atMs : max), nowMs);
  const cutoffMs = windowAnchorMs - CHANNEL_SWITCH_ALERT_WINDOW_MS;
  const entry: StoredSwitchSample = {
    atMs: nowMs,
    elapsedMs,
    waiting: sample.waiting,
    appVersion: sample.appVersion.trim() || "unknown",
    hubVersion: sample.hubVersion.trim() || "unknown",
    userHash: sample.userHash.trim() || "unknown",
  };
  const filtered = state.samples.filter((s) => s.atMs >= cutoffMs);
  // `waiting` uses `keepalive: true` while `visible` uses a normal stream, and
  // each request stamps `nowMs` on its stateless edge Worker before the DO RPC.
  // Thus `visible` can reach the DO before `waiting` with either `waiting.nowMs < visible.atMs`
  // (up to WAITING_VISIBLE_COALESCE_WINDOW_MS earlier) or `waiting.nowMs > visible.atMs`
  // (up to OUT_OF_ORDER_WAITING_COALESCE_WINDOW_MS later). Absorb the late `waiting`
  // into the matching unpaired slow `visible` instead of double-counting one switch.
  if (entry.waiting && entry.userHash !== "unknown") {
    for (let i = filtered.length - 1; i >= 0; i -= 1) {
      const prev = filtered[i]!;
      if (
        !prev.waiting
        && !prev.hadWaiting
        && prev.userHash === entry.userHash
        && prev.elapsedMs >= CHANNEL_SWITCH_SLOW_MS
        && entry.elapsedMs <= prev.elapsedMs
        && prev.atMs - nowMs <= WAITING_VISIBLE_COALESCE_WINDOW_MS
        && nowMs - prev.atMs <= OUT_OF_ORDER_WAITING_COALESCE_WINDOW_MS
      ) {
        const paired: StoredSwitchSample = { ...prev, hadWaiting: true };
        const updated = [...filtered.slice(0, i), paired, ...filtered.slice(i + 1)].slice(-MAX_RETAINED_SAMPLES);
        return {
          state: { ...state, samples: updated },
          nextAlarmAtMs: state.incident ? state.incident.lastSlowAtMs + CHANNEL_SWITCH_RECOVERY_QUIET_MS : null,
        };
      }
    }
  }
  // A single stalled channel switch emits a `waiting` checkpoint followed by a
  // final `visible` report when it completes. Replace the matching recent
  // waiting checkpoint for the same user (allowing cross-isolate Worker clock skew)
  // instead of double-counting one switch.
  let coalescedWaitingIdx = -1;
  if (!entry.waiting && entry.userHash !== "unknown") {
    for (let i = filtered.length - 1; i >= 0; i -= 1) {
      const prev = filtered[i]!;
      if (
        prev.waiting
        && prev.userHash === entry.userHash
        && prev.atMs - nowMs <= OUT_OF_ORDER_WAITING_COALESCE_WINDOW_MS
        && nowMs - prev.atMs <= WAITING_VISIBLE_COALESCE_WINDOW_MS
      ) {
        coalescedWaitingIdx = i;
        break;
      }
    }
  }
  const merged = coalescedWaitingIdx >= 0
    ? [
        ...filtered.slice(0, coalescedWaitingIdx),
        { ...entry, atMs: Math.max(nowMs, filtered[coalescedWaitingIdx]!.atMs), hadWaiting: true },
        ...filtered.slice(coalescedWaitingIdx + 1),
      ]
    : [...filtered, entry];
  const recent = merged.slice(-MAX_RETAINED_SAMPLES);
  const isSlow = elapsedMs >= CHANNEL_SWITCH_SLOW_MS;
  const coalescedPriorSlow = coalescedWaitingIdx >= 0 && filtered[coalescedWaitingIdx]!.elapsedMs >= CHANNEL_SWITCH_SLOW_MS;

  if (state.incident) {
    const inc = state.incident;
    if (isSlow) {
      const slowCount = coalescedPriorSlow ? inc.slowCount : inc.slowCount + 1;
      const worstMs = Math.max(inc.worstMs, elapsedMs);
      const recentP50Ms = medianOf(recent.map((s) => s.elapsedMs));
      const appVersions = addBoundedUnique(inc.appVersions, entry.appVersion);
      const hubVersions = addBoundedUnique(inc.hubVersions, entry.hubVersion);
      const userHashes = addBoundedUnique(inc.userHashes, entry.userHash);
      const cooldownElapsed = nowMs - inc.lastAlertAtMs >= CHANNEL_SWITCH_ESCALATION_COOLDOWN_MS;
      const worstEscalated = worstMs >= Math.max(
        inc.lastAlertWorstMs * CHANNEL_SWITCH_ESCALATION_RATIO,
        inc.lastAlertWorstMs + CHANNEL_SWITCH_ESCALATION_MIN_DELTA_MS,
      );
      const p50Escalated = recent.length >= CHANNEL_SWITCH_REGRESSION_MIN_SAMPLES && recentP50Ms >= Math.max(
        inc.lastAlertP50Ms * CHANNEL_SWITCH_ESCALATION_RATIO,
        inc.lastAlertP50Ms + CHANNEL_SWITCH_ESCALATION_MIN_DELTA_MS,
      );
      const shouldEscalate = cooldownElapsed && (worstEscalated || p50Escalated);
      const nextLastSlowAtMs = Math.max(inc.lastSlowAtMs, nowMs);
      const updatedIncident: ActiveChannelSwitchIncident = {
        ...inc,
        lastSlowAtMs: nextLastSlowAtMs,
        slowCount,
        worstMs,
        recentP50Ms,
        appVersions,
        hubVersions,
        userHashes,
        fastSinceLastSlow: [],
        ...(shouldEscalate
          ? { lastAlertAtMs: nowMs, lastAlertWorstMs: worstMs, lastAlertP50Ms: recentP50Ms }
          : {}),
      };
      const nextState: ChannelSwitchAlertState = { ...state, samples: recent, incident: updatedIncident };
      const nextAlarmAtMs = nextLastSlowAtMs + CHANNEL_SWITCH_RECOVERY_QUIET_MS;
      return {
        state: nextState,
        ...(shouldEscalate
          ? { alert: buildTransition("worsened", updatedIncident, state.device, state.cache, nowMs, { verified: false, sampleCount: 0, p50Ms: null }) }
          : {}),
        nextAlarmAtMs,
      };
    }

    // Fast/moderate sample during an open incident: check early verified recovery.
    // Respect higher healthy baselines (e.g. 600ms mobile miss) while staying strictly below 1s slow threshold.
    const recoveryFastLimitMs = Math.min(
      CHANNEL_SWITCH_SLOW_MS - 1,
      Math.max(
        CHANNEL_SWITCH_FAST_MS,
        inc.baselineMedianMs !== null ? Math.round(inc.baselineMedianMs * 1.5) : CHANNEL_SWITCH_FAST_MS,
      ),
    );
    const nextFast = elapsedMs < recoveryFastLimitMs
      ? [...inc.fastSinceLastSlow, elapsedMs].slice(-MAX_RETAINED_SAMPLES)
      : inc.fastSinceLastSlow;
    const quietMs = nowMs - inc.lastSlowAtMs;
    if (quietMs >= CHANNEL_SWITCH_RECOVERY_EARLY_QUIET_MS && nextFast.length >= CHANNEL_SWITCH_RECOVERY_FAST_SAMPLES) {
      const recoveryP50Ms = medianOf(nextFast);
      const alert = buildTransition("recovered", inc, state.device, state.cache, nowMs, {
        verified: true,
        sampleCount: nextFast.length,
        p50Ms: recoveryP50Ms,
      });
      const nextBaseline = state.baselineMedianMs === null
        ? clampBaseline(recoveryP50Ms)
        : clampBaseline(state.baselineMedianMs * (1 - BASELINE_EWMA_ALPHA) + recoveryP50Ms * BASELINE_EWMA_ALPHA);
      return {
        state: {
          ...state,
          samples: recent,
          baselineMedianMs: nextBaseline,
          baselineSampleCount: state.baselineSampleCount + nextFast.length,
          incident: null,
        },
        alert,
        nextAlarmAtMs: null,
      };
    }
    const updatedIncident: ActiveChannelSwitchIncident = { ...inc, fastSinceLastSlow: nextFast };
    return {
      state: { ...state, samples: recent, incident: updatedIncident },
      nextAlarmAtMs: inc.lastSlowAtMs + CHANNEL_SWITCH_RECOVERY_QUIET_MS,
    };
  }

  // No active incident: only a slow sample can open a new breach (a fast sample must never open an incident).
  const breach = isSlow ? detectBreach(recent, state.baselineMedianMs) : null;
  if (breach) {
    const slowEntries = recent.filter((s) => s.elapsedMs >= CHANNEL_SWITCH_SLOW_MS);
    const seedEntries = slowEntries.length > 0 ? slowEntries : recent;
    let appVersions: string[] = [];
    let hubVersions: string[] = [];
    let userHashes: string[] = [];
    for (const s of seedEntries) {
      appVersions = addBoundedUnique(appVersions, s.appVersion);
      hubVersions = addBoundedUnique(hubVersions, s.hubVersion);
      userHashes = addBoundedUnique(userHashes, s.userHash);
    }
    const incident: ActiveChannelSwitchIncident = {
      incidentId: `${state.device}:${state.cache}:${nowMs}`,
      openedAtMs: nowMs,
      lastSlowAtMs: nowMs,
      lastAlertAtMs: nowMs,
      lastAlertWorstMs: breach.worstMs,
      lastAlertP50Ms: breach.recentP50Ms,
      reason: breach.reason,
      slowCount: breach.slowCount,
      worstMs: breach.worstMs,
      recentP50Ms: breach.recentP50Ms,
      baselineMedianMs: state.baselineMedianMs,
      appVersions,
      hubVersions,
      userHashes,
      fastSinceLastSlow: [],
    };
    return {
      state: { ...state, samples: recent, incident },
      alert: buildTransition("opened", incident, state.device, state.cache, nowMs, { verified: false, sampleCount: 0, p50Ms: null }),
      nextAlarmAtMs: nowMs + CHANNEL_SWITCH_RECOVERY_QUIET_MS,
    };
  }

  // Healthy update: gently advance rolling baseline median when enough non-breach samples exist.
  let baselineMedianMs = state.baselineMedianMs;
  const baselineSampleCount = state.baselineSampleCount + 1;
  if (!isSlow && recent.length >= BASELINE_MIN_SAMPLES) {
    const windowMedian = medianOf(recent.map((s) => s.elapsedMs));
    baselineMedianMs = baselineMedianMs === null
      ? clampBaseline(windowMedian)
      : clampBaseline(baselineMedianMs * (1 - BASELINE_EWMA_ALPHA) + windowMedian * BASELINE_EWMA_ALPHA);
  }
  return {
    state: { ...state, samples: recent, baselineMedianMs, baselineSampleCount },
    nextAlarmAtMs: null,
  };
}

export function evaluateChannelSwitchAlertAlarm(
  state: ChannelSwitchAlertState,
  nowMs: number,
): ChannelSwitchAlertStep {
  if (!state.incident) return { state, nextAlarmAtMs: null };
  const inc = state.incident;
  const dueAtMs = inc.lastSlowAtMs + CHANNEL_SWITCH_RECOVERY_QUIET_MS;
  if (nowMs < dueAtMs) return { state, nextAlarmAtMs: dueAtMs };

  const fastCount = inc.fastSinceLastSlow.length;
  const recoveryVerified = fastCount >= CHANNEL_SWITCH_RECOVERY_FAST_SAMPLES;
  const recoveryP50Ms = fastCount > 0 ? medianOf(inc.fastSinceLastSlow) : null;
  const alert = buildTransition("recovered", inc, state.device, state.cache, Math.round(nowMs), {
    verified: recoveryVerified,
    sampleCount: fastCount,
    p50Ms: recoveryP50Ms,
  });
  return {
    state: {
      ...state,
      samples: state.samples.filter((s) => s.atMs >= nowMs - CHANNEL_SWITCH_ALERT_WINDOW_MS),
      incident: null,
    },
    alert,
    nextAlarmAtMs: null,
  };
}

export function formatChannelSwitchAlertSummary(
  alert: ChannelSwitchAlertTransition,
  mention?: string,
): string {
  const prefix = alert.kind !== "recovered" && mention?.trim() ? `${mention.trim()} ` : "";
  const scope = `${alert.device}/${alert.cache}`;
  const versions = alert.appVersions.length > 0 ? alert.appVersions.join(", ") : "unknown";
  const baselineText = alert.baselineMedianMs !== null ? `，基线 P50 ${alert.baselineMedianMs} ms` : "";

  if (alert.kind === "opened") {
    const trigger = alert.reason === "relative_regression" ? "相对基线 ≥4× 退化" : "慢切换突发";
    return `${prefix}[实时性能告警 · 新异常] ${scope} 触发${trigger}：近 15 分钟 ${alert.slowCount} 次 ≥1s（P50 ${alert.recentP50Ms} ms，最慢 ${alert.worstMs} ms${baselineText}），涉及 ${alert.affectedUsers} 匿名账号，客户端版本 ${versions}。请核对 Cloudflare Analytics Engine 对应时段并排查回归。`;
  }
  if (alert.kind === "worsened") {
    return `${prefix}[实时性能告警 · 持续恶化] ${scope} 进一步恶化：累计 ${alert.slowCount} 次 ≥1s（当前 P50 ${alert.recentP50Ms} ms，最慢 ${alert.worstMs} ms${baselineText}），涉及 ${alert.affectedUsers} 匿名账号，客户端版本 ${versions}。请重新介入复核。`;
  }
  const verifyText = alert.recoveryVerified
    ? `静默期后收到 ${alert.recoverySampleCount} 次快样本（P50 ${alert.recoveryP50Ms} ms），确认已恢复`
    : `连续 30 分钟无新慢样本（仅 ${alert.recoverySampleCount} 次快样本，INSUFFICIENT SAMPLES，待更多真实流量复核）`;
  return `[实时性能告警 · 复核] ${scope} 异常窗口结束（原累计 ${alert.slowCount} 次 ≥1s，最慢 ${alert.worstMs} ms）：${verifyText}。`;
}
