import { CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, type ClientCompatibilityDecision, type RuntimeOperationFailure } from "@xmatrix/protocol";
import { admissionGate, closedIfRefused, type RuntimeSocketAdmit } from "./runtime-socket-admission";
import type { RuntimeSocketState } from "./ordered-socket-dispatch";

export function createErrorFrame(
  requestId: string | undefined,
  message: string,
  failure?: RuntimeOperationFailure,
) {
  return { type: "error" as const, requestId, message, ...(failure ? { failure } : {}) };
}

export function createPongFrame(requestId: string | undefined) {
  return { type: "pong" as const, requestId, ts: new Date().toISOString() };
}

export function orderedConnectionPort<ConnectMsg, RefreshMsg>(
  sockets: {
    endpointPort(): ReturnType<RuntimeSocketState<never, never>["endpointPort"]>;
    ordered: { schedule(op: Promise<void>): void };
    sendOutput(ws: WebSocket, output: never): boolean;
  },
  connect: (ws: WebSocket, message: ConnectMsg) => Promise<void>,
  refresh: (ws: WebSocket, message: RefreshMsg) => Promise<void>,
) {
  return {
    ...sockets.endpointPort(),
    connect: (ws: WebSocket, message: ConnectMsg) => sockets.ordered.schedule(connect(ws, message)),
    ping: (ws: WebSocket, requestId?: string) => { sockets.sendOutput(ws, createPongFrame(requestId) as never); },
    refreshAuth: (ws: WebSocket, message: RefreshMsg) => sockets.ordered.schedule(refresh(ws, message)),
  };
}

/** Rejects an incompatible connect handshake, sending the upgrade error and closing with 4003. */
export function rejectIncompatibleConnect(
  sockets: { sendOutput(ws: WebSocket, output: never): boolean; remove(ws: WebSocket): void },
  ws: WebSocket,
  requestId: string | undefined,
  compatibility: ClientCompatibilityDecision,
): boolean {
  if (compatibility.compatible) return false;
  sockets.sendOutput(ws, {
    type: "error",
    requestId,
    message: compatibility.error || "Client upgrade required",
  } as never);
  sockets.remove(ws);
  ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
  return true;
}

/** Runs `authenticate` with an admission gate and re-verifies the resolved owner before returning. */
export async function authenticateWithAdmission<T>(
  admit: RuntimeSocketAdmit | undefined,
  authenticate: (gate: (ownerUserId: string) => void) => Promise<T>,
  ownerOf: (result: T) => string,
): Promise<T> {
  const gate = admissionGate(admit);
  const result = await authenticate(gate);
  gate(ownerOf(result));
  return result;
}

/** Shared rehydration compatibility + cell-admission guard. Returns true if the socket was closed. */
export function closedOnRehydrateGuard(
  ws: WebSocket,
  compatible: boolean,
  admit: RuntimeSocketAdmit | undefined,
  ownerUserId: string,
  onIncompatible?: () => void,
): boolean {
  if (!compatible) {
    ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
    onIncompatible?.();
    return true;
  }
  return closedIfRefused(ws, admit, ownerUserId);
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

export function boundedMapSet<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (!map.has(key) && map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

export function boundedSetAdd<V>(set: Set<V>, value: V, maxSize: number): void {
  if (set.has(value)) return;
  while (set.size >= maxSize) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
  set.add(value);
}

export function agentActorLabel(agentName: string | undefined, channelInstanceId?: string): string | undefined {
  return agentName ? `${agentName}:${channelInstanceId || "1"}` : undefined;
}

export function agentMentionTarget(agentName: string | undefined, channelInstanceId?: string): string {
  return `${agentName || "agent"}:${channelInstanceId || "1"}`;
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

export function parseEditCatchupCursor(
  value: unknown,
  strictKeys = false,
): { editedAt: string; sequence: number } | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (strictKeys && Object.keys(record).some((k) => k !== "editedAt" && k !== "sequence")) return undefined;
  if (!isValidIsoDate(record.editedAt) || !isNonNegativeSafeInt(record.sequence)) return undefined;
  return { editedAt: new Date(Date.parse(record.editedAt)).toISOString(), sequence: record.sequence };
}

export function warnErrorCode(message: string, error: unknown, extra?: Record<string, unknown>): void {
  console.warn(message, {
    ...extra,
    errorCode: error instanceof Error ? error.name : "unknown",
  });
}

export function runBackgroundSafe(
  keepAlive: ((task: Promise<unknown>) => void) | undefined,
  task: Promise<unknown> | undefined,
  warnMessage: string,
  extra?: Record<string, unknown>,
): void {
  if (!task) return;
  const safe = task.catch((error: unknown) => warnErrorCode(warnMessage, error, extra));
  if (keepAlive) keepAlive(safe);
  else void safe;
}

/** Returns a shallow copy omitting keys whose value is `undefined`, preserving exact property types. */
export function omitUndefined<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out as T;
}
