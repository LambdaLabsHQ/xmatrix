import { openCloudflarePostgresSockets } from "@xmatrix/db";
import { analyticsPointDuration, analyticsWorkerVersion, sampledAnalyticsPoint } from "./analytics-sampling";
import type { Env } from "./types";

/**
 * Why Runtime cells stay awake. Since the 11-24 Durable Object duration spike,
 * three costs remain unexplained: cells awake for whole minutes with almost no
 * CPU, cell-0 billed ~10 s each minute for ~2 s of passes, and daemons making
 * about four 25-second control waits per reconnect. These points record what a
 * cell still holds when an event ends, what each minute pass costs, which
 * sockets close how, and who waits. They are observation only: every writer
 * swallows its own failure and nothing reads them back.
 *
 * Analytics Engine index `do_wake_v1`; blob1 names the point kind, the last
 * double is the sampling interval each point stands for.
 */
const DO_WAKE_INDEX = "do_wake_v1";

/** One in this many ordinary cell events is kept; an event ending with a socket still open is always kept. */
const CELL_EVENT_SAMPLE_INTERVAL = 20;

type DoWakeEnv = Pick<Env, "RELAY_AUTHORITY_OBSERVABILITY_AE" | "RELAY_AUTHORITY_OBSERVABILITY_ENABLED"
  | "CF_VERSION_METADATA">;

function bounded(value: string, max = 64): string {
  return value.length > max ? value.slice(0, max) : value;
}

function write(env: DoWakeEnv, kind: string, blobs: string[], doubles: number[], interval = 1): void {
  if (env?.RELAY_AUTHORITY_OBSERVABILITY_ENABLED !== "true") return;
  try {
    env.RELAY_AUTHORITY_OBSERVABILITY_AE?.writeDataPoint({
      indexes: [DO_WAKE_INDEX],
      blobs: [kind, analyticsWorkerVersion(env), ...blobs.map(blob => bounded(blob))],
      doubles: [...doubles.map(analyticsPointDuration), interval],
    });
  } catch {
    // Observation must never fail the event it describes.
  }
}

/**
 * A Runtime cell finished one event. `cell` is the leading part of the Durable
 * Object id, as Cloudflare's own analytics name it; `inFlight` counts the
 * cell's other events still running; `sinceLastEventMs` is the gap since the
 * previous event in this isolate ended (a long gap followed by billed time
 * means the cell stayed awake idle).
 */
export function observeCellEvent(env: DoWakeEnv, input: { cell: string; ingress: string; durationMs: number;
  inFlight: number; sinceLastEventMs: number }): void {
  const sockets = openCloudflarePostgresSockets();
  const interval = sockets > 0 ? 1 : CELL_EVENT_SAMPLE_INTERVAL;
  if (!sampledAnalyticsPoint(interval)) return;
  write(env, "cell_event", [input.cell, input.ingress],
    [input.durationMs, sockets, input.inFlight, input.sinceLastEventMs], interval);
}

/** A product socket closed: which family, how, and whether the platform called it clean. */
export function observeSocketClose(env: DoWakeEnv, input: { cell: string; socketKind: string; code?: number;
  wasClean?: boolean; reason?: string }): void {
  write(env, "socket_close", [input.cell, input.socketKind, input.wasClean ? "clean" : "unclean", input.reason ?? ""],
    [input.code ?? 0]);
}

/**
 * A daemon's signal_v1 control wait ran in its owner's cell. `clientVersion`
 * is the version of the daemon socket live on that route, or "no_socket" when
 * the daemon polled without a live socket here.
 */
export function observeDaemonControlWait(env: DoWakeEnv, input: { cell: string; clientVersion: string | null;
  woken: boolean; durationMs: number }): void {
  write(env, "daemon_wait", [input.cell, input.clientVersion === null ? "no_socket" : input.clientVersion || "unknown",
    input.woken ? "woken" : "timeout"], [input.durationMs]);
}

/** One step of the minute cron in cell-0 (a pass, the feed read, the report flush, or the whole minute). */
function observeScheduledStep(env: DoWakeEnv, step: string, durationMs: number): void {
  write(env, "scheduled_step", [step], [durationMs]);
}

/** Runs `work`, recording how long it took as one scheduled step, whatever its outcome. */
export async function timedScheduledStep<T>(env: DoWakeEnv, step: string, work: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    return await work();
  } finally {
    observeScheduledStep(env, step, Date.now() - started);
  }
}
