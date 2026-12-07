/** Fixed transport diagnostics; no Space, Channel, or response content. */
export interface ScheduledMinuteEvidence {
  phase: "runtime_fetch" | "response_body" | "response_status";
  durationMs: number;
  responseStatus: number;
  retryable: boolean;
  overloaded: boolean;
  remote: boolean | "unavailable";
}

/** Preserve the originating rejection and a local stack without replaying a partial minute. */
export class ScheduledMinuteFailure extends Error {
  readonly evidence: ScheduledMinuteEvidence;

  constructor(cause: unknown, phase: ScheduledMinuteEvidence["phase"], started: number, responseStatus: number) {
    super(`Scheduled minute failed during ${phase}`, { cause });
    const flags = cause && typeof cause === "object"
      ? cause as { retryable?: unknown; overloaded?: unknown; remote?: unknown }
      : {};
    this.evidence = {
      phase,
      durationMs: Math.min(120_000, Math.max(0, Date.now() - started)),
      responseStatus,
      retryable: flags.retryable === true,
      overloaded: flags.overloaded === true,
      remote: typeof flags.remote === "boolean" ? flags.remote : "unavailable",
    };
  }
}

/** The Sentry connector exports only this exact, bounded projection. */
export function parseScheduledMinuteEvidence(value: unknown): ScheduledMinuteEvidence | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const fields = ["phase", "durationMs", "responseStatus", "retryable", "overloaded", "remote"];
  if (Object.keys(row).length !== fields.length || Object.keys(row).some(key => !fields.includes(key)) ||
      typeof row.phase !== "string" || !["runtime_fetch", "response_body", "response_status"].includes(row.phase) ||
      typeof row.durationMs !== "number" || !Number.isSafeInteger(row.durationMs) || row.durationMs < 0 || row.durationMs > 120_000 ||
      typeof row.responseStatus !== "number" || !Number.isSafeInteger(row.responseStatus) ||
      (row.responseStatus !== 0 && (row.responseStatus < 100 || row.responseStatus > 599)) ||
      typeof row.retryable !== "boolean" || typeof row.overloaded !== "boolean" ||
      (typeof row.remote !== "boolean" && row.remote !== "unavailable")) return undefined;
  return {
    phase: row.phase as ScheduledMinuteEvidence["phase"],
    durationMs: row.durationMs,
    responseStatus: row.responseStatus,
    retryable: row.retryable,
    overloaded: row.overloaded,
    remote: row.remote,
  };
}
