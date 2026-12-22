export function createPongFrame(requestId: string | undefined) {
  return { type: "pong" as const, requestId, ts: new Date().toISOString() };
}

export function trimNonEmpty(value: unknown, maxLength?: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.trim();
  if (!clean || (maxLength !== undefined && clean.length > maxLength)) return undefined;
  return clean;
}

export function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function agentOptionalLabel(agentName: string, channelInstanceId?: string): string {
  return channelInstanceId ? `${agentName}:${channelInstanceId}` : agentName;
}

export function validateFocusChannelFields(message: {
  historyLimit?: unknown;
  order?: unknown;
  knownContentRevision?: unknown;
  knownHeadSequence?: unknown;
}): string | undefined {
  if (message.historyLimit !== undefined &&
      (!Number.isSafeInteger(message.historyLimit) || (message.historyLimit as number) < 1 || (message.historyLimit as number) > 50)) {
    return "historyLimit must be an integer between 1 and 50";
  }
  if (message.order !== undefined && message.order !== "sequence" && message.order !== "position") {
    return "order must be sequence or position";
  }
  if (message.knownContentRevision !== undefined && !isNonNegativeSafeInt(message.knownContentRevision)) {
    return "knownContentRevision must be a non-negative safe integer";
  }
  if (message.knownHeadSequence !== undefined && !isNonNegativeSafeInt(message.knownHeadSequence)) {
    return "knownHeadSequence must be a non-negative safe integer";
  }
  return undefined;
}

export function warnErrorCode(message: string, error: unknown, extra?: Record<string, unknown>): void {
  console.warn(message, {
    ...extra,
    errorCode: error instanceof Error ? error.name : "unknown",
  });
}

/** Returns a shallow copy omitting keys whose value is `undefined`, preserving exact property types. */
export function omitUndefined<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out as T;
}
