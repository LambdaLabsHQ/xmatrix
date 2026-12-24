import {
  quotaRetryOfferId,
  type AgentFailureEvidence,
  type CommandResult,
  type CommandResultProblemHandoff,
} from "@xmatrix/protocol";

export type TurnProblem = "usage_limited" | "rate_limited" | "provider_refused" | "turn_stalled" | "unreachable" | "process_exited" | "no_status" | "unknown";

const EVIDENCE_CATEGORIES = new Set(["http", "timeout", "dns", "tls", "connection", "process", "rpc", "provider"]);

/** The evidence the Hub recorded on a failed turn's notice (agentFailureEvidence), or null for an older notice. */
export function turnFailureEvidenceOf(metadata: Record<string, unknown> | undefined): AgentFailureEvidence | null {
  if (metadata?.xmatrixTurnFailure !== true) return null;
  const value = metadata.xmatrixFailureEvidence;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const evidence = value as Record<string, unknown>;
  const numbers = (key: string) => Array.isArray(evidence[key]) ? (evidence[key] as unknown[]).filter((item): item is number => Number.isSafeInteger(item)) : [];
  const strings = (key: string) => Array.isArray(evidence[key]) ? (evidence[key] as unknown[]).filter((item): item is string => typeof item === "string") : [];
  if (typeof evidence.category !== "string" || !EVIDENCE_CATEGORIES.has(evidence.category)) return null;
  const limit = evidence.usageLimit;
  const usageLimit = limit && typeof limit === "object" && !Array.isArray(limit) ? limit as Record<string, unknown> : undefined;
  const resetsAt = typeof usageLimit?.resetsAt === "string" && Number.isFinite(Date.parse(usageLimit.resetsAt))
    ? usageLimit.resetsAt : undefined;
  return { category: evidence.category as AgentFailureEvidence["category"], httpStatuses: numbers("httpStatuses"), codes: strings("codes"),
    requestIds: strings("requestIds"), websocketCloseCodes: numbers("websocketCloseCodes"), exitCodes: numbers("exitCodes"),
    ...(usageLimit ? { usageLimit: resetsAt ? { resetsAt } : {} } : {}) };
}

/** The original cause line remains visible, including for notices from older Hubs. No classification from prose. */
export function turnFailureSummary(body: string): string | undefined {
  const line = body.split(/\r?\n/u)[0] ?? "";
  const prefix = /^xMatrix could not complete this .+? turn(?::\s*|\.$)/u;
  if (!prefix.test(line)) return undefined;
  return line.replace(prefix, "").trim().slice(0, 600) || undefined;
}

/** What the recorded evidence says went wrong; only labelled facts decide, never the prose. */
export function turnProblem(evidence: AgentFailureEvidence): TurnProblem {
  if (evidence.usageLimit) return "usage_limited";
  if (evidence.httpStatuses.includes(429)) return "rate_limited";
  if (evidence.httpStatuses.some((status) => status === 401 || status === 403)) return "provider_refused";
  if (evidence.codes.includes("acp_turn_stalled") || evidence.codes.includes("acp_background_command_stalled")) {
    return "turn_stalled";
  }
  if (["timeout", "dns", "tls", "connection"].includes(evidence.category)) return "unreachable";
  if (evidence.category === "process") return "process_exited";
  // No labelled status, code, close, or exit: the harness ended the turn and named nothing further.
  if (evidence.category === "provider" && !evidence.httpStatuses.length && !evidence.codes.length
    && !evidence.websocketCloseCodes.length && !evidence.exitCodes.length) return "no_status";
  return "unknown";
}

/** Failure categories caused by an upstream provider or network rather than xMatrix itself. */
const UPSTREAM_TURN_PROBLEMS = new Set<TurnProblem>(["usage_limited", "rate_limited", "provider_refused", "unreachable"]);

export function isUpstreamTurnProblem(evidence: AgentFailureEvidence): boolean {
  return UPSTREAM_TURN_PROBLEMS.has(turnProblem(evidence));
}

/** Strip redundant leading warning glyphs so ProblemCard never shows double warning icons. */
export function cleanProviderFailureSummary(summary: string | undefined): string | undefined {
  if (!summary) return undefined;
  const cleaned = summary
    .replace(/^(?:[⚠❗❌]\uFE0F?\s*)+/gu, "")
    .replace(/:\s*(?:[⚠❗❌]\uFE0F?\s*)+/gu, ": ")
    .trim();
  return cleaned || undefined;
}

/** A later message from this Agent, enough to tell that a failed turn was followed. */
export type TurnFailureSpeaker = {
  id: string;
  messageId?: string;
  author?: string;
  senderKind?: string;
  senderInstanceId?: string;
  recalledAt?: string;
  sendStatus?: string;
  provenance?: string;
  metadata?: Record<string, unknown>;
  problemUpdate?: CommandResult["problem"];
  problem?: { latest?: { problemUpdate?: CommandResult["problem"] } };
};

export type SuccessorLivePhase = "starting" | "working" | "idle" | "replied" | "offline";

export interface UsageLimitHandoffLiveState {
  readonly phase: SuccessorLivePhase;
  readonly successorInstanceId?: string;
  readonly successorDisplayName?: string;
  readonly successorHarness?: string;
  readonly successorMachine?: string;
  readonly replyMessageId?: string;
  readonly canOpenTrace?: boolean;
}

export interface LiveHandoffPresenceLike {
  readonly id?: string;
  readonly agentName?: string;
  readonly harness?: string | null;
  readonly machineName?: string | null;
  readonly channelInstanceId?: string | null;
  readonly status?: string | null;
  readonly runtimeState?: string | { readonly status?: string | null; readonly workStatus?: string | null } | null;
}

/**
 * Map each handed-off turn-failure item id to the messageId (or id) of the
 * first subsequent real message sent by its handoff successor instance.
 */
export function turnFailureHandoffSuccessorReplies(
  items: readonly TurnFailureSpeaker[],
): ReadonlyMap<string, string> {
  const waitingBySuccessor = new Map<string, string[]>();
  const replied = new Map<string, string>();
  for (const item of items) {
    if (item.recalledAt) continue;
    if (item.sendStatus === "pending" || item.sendStatus === "unconfirmed" || item.sendStatus === "failed") continue;
    const handoff = item.problem?.latest?.problemUpdate?.handoff ?? item.problemUpdate?.handoff;
    if (handoff?.status === "handed_off" && handoff.successorInstanceId) {
      const list = waitingBySuccessor.get(handoff.successorInstanceId) ?? [];
      list.push(item.id);
      waitingBySuccessor.set(handoff.successorInstanceId, list);
      continue;
    }
    if (item.senderKind !== "agent" || !item.senderInstanceId) continue;
    if (item.provenance || item.metadata?.xmatrixProvenance) continue;
    const matched = waitingBySuccessor.get(item.senderInstanceId);
    if (!matched?.length) continue;
    const replyTarget = item.messageId || item.id;
    for (const failureId of matched) replied.set(failureId, replyTarget);
    waitingBySuccessor.delete(item.senderInstanceId);
  }
  return replied;
}

/** Combine persisted handoff metadata with live presence and successor replies. */
export function resolveUsageLimitHandoffLiveState(
  handoff: CommandResultProblemHandoff | undefined,
  liveInstance: LiveHandoffPresenceLike | undefined,
  replyMessageId: string | undefined,
  now = Date.now(),
): UsageLimitHandoffLiveState | undefined {
  if (!handoff || handoff.status !== "handed_off") return undefined;
  const successorDisplayName = liveInstance?.agentName?.trim() || handoff.successorName;
  const successorHarness = liveInstance?.harness?.trim() || handoff.successorHarness;
  const successorMachine = liveInstance?.machineName?.trim() || handoff.successorMachine;
  const successorInstanceId = liveInstance?.id?.trim() || handoff.successorInstanceId;
  if (replyMessageId) {
    return {
      phase: "replied",
      ...(successorInstanceId ? { successorInstanceId } : {}),
      ...(successorDisplayName ? { successorDisplayName } : {}),
      ...(successorHarness ? { successorHarness } : {}),
      ...(successorMachine ? { successorMachine } : {}),
      replyMessageId,
      canOpenTrace: Boolean(liveInstance && successorInstanceId),
    };
  }
  if (liveInstance) {
    const rtRaw = typeof liveInstance.runtimeState === "string"
      ? liveInstance.runtimeState
      : (liveInstance.runtimeState?.workStatus || liveInstance.runtimeState?.status || "");
    const rt = rtRaw.toLowerCase();
    const st = (liveInstance.status || "").toLowerCase();
    let phase: SuccessorLivePhase = "idle";
    if (st === "starting" || rt === "starting" || rt === "connecting" || rt === "initializing") {
      phase = "starting";
    } else if (
      st === "busy"
      || rt === "busy"
      || rt === "running"
      || rt === "working"
      || rt === "thinking"
      || rt === "streaming"
      || rt === "turn_running"
    ) {
      phase = "working";
    }
    return {
      phase,
      ...(successorInstanceId ? { successorInstanceId } : {}),
      ...(successorDisplayName ? { successorDisplayName } : {}),
      ...(successorHarness ? { successorHarness } : {}),
      ...(successorMachine ? { successorMachine } : {}),
      canOpenTrace: Boolean(successorInstanceId),
    };
  }
  const handedAt = Date.parse(handoff.at);
  const recentlyDispatched = Number.isFinite(handedAt) && Math.abs(now - handedAt) < 90_000;
  return {
    phase: recentlyDispatched ? "starting" : "offline",
    ...(successorInstanceId ? { successorInstanceId } : {}),
    ...(successorDisplayName ? { successorDisplayName } : {}),
    ...(successorHarness ? { successorHarness } : {}),
    ...(successorMachine ? { successorMachine } : {}),
    canOpenTrace: false,
  };
}

export interface StalledTurnNoticeInfo {
  readonly instanceId?: string;
  readonly address?: string;
  readonly stalledMinutes?: number;
  readonly stalledTurns?: number;
}

/** Structured metadata for a Hub `turn_stalled` notice, or null for any other message. */
export function stalledTurnNoticeInfoOf(
  metadata: Record<string, unknown> | undefined,
): StalledTurnNoticeInfo | null {
  if (metadata?.source !== "turn_stalled") return null;
  const instanceId = typeof metadata.instanceId === "string" && metadata.instanceId.trim()
    ? metadata.instanceId.trim()
    : undefined;
  const address = typeof metadata.address === "string" && metadata.address.trim()
    ? metadata.address.trim()
    : undefined;
  const stalledMinutes = typeof metadata.stalledMinutes === "number" && Number.isFinite(metadata.stalledMinutes) && metadata.stalledMinutes >= 1
    ? Math.round(metadata.stalledMinutes)
    : undefined;
  const stalledTurns = typeof metadata.stalledTurns === "number" && Number.isSafeInteger(metadata.stalledTurns) && metadata.stalledTurns >= 1
    ? metadata.stalledTurns
    : undefined;
  return {
    ...(instanceId ? { instanceId } : {}),
    ...(address ? { address } : {}),
    ...(stalledMinutes !== undefined ? { stalledMinutes } : {}),
    ...(stalledTurns !== undefined ? { stalledTurns } : {}),
  };
}

/**
 * Turn-failure and stalled-turn notices that the same Agent followed with its
 * own later message. A human reply, another failure, or a system notice leaves
 * the card asking for a reply.
 */
export function turnFailuresContinuedByLaterSpeech(items: readonly TurnFailureSpeaker[]): ReadonlySet<string> {
  const openByKey = new Map<string, string[]>();
  const continued = new Set<string>();
  const keyOf = (item: TurnFailureSpeaker): string | undefined => {
    if (item.recalledAt) return undefined;
    const stalled = stalledTurnNoticeInfoOf(item.metadata);
    if (stalled?.instanceId) return `i:${stalled.instanceId}`;
    if (item.senderKind !== "agent") return undefined;
    if (item.senderInstanceId) return `i:${item.senderInstanceId}`;
    const author = item.author?.trim();
    return author ? `a:${author}` : undefined;
  };
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    if (item.sendStatus === "pending" || item.sendStatus === "unconfirmed" || item.sendStatus === "failed") continue;
    if (turnFailureEvidenceOf(item.metadata) || stalledTurnNoticeInfoOf(item.metadata)) {
      openByKey.set(key, [...(openByKey.get(key) ?? []), item.id]);
      continue;
    }
    if (item.provenance || item.metadata?.xmatrixProvenance) continue;
    for (const id of openByKey.get(key) ?? []) continued.add(id);
    openByKey.delete(key);
  }
  if (continued.size) {
    const sources = new Set(items.filter(item => continued.has(item.id) && item.metadata?.xmatrixTurnFailure)
      .map(item => item.messageId));
    for (const item of items) {
      const source = item.metadata?.sourceMessageId;
      if (typeof source === "string" && sources.has(source) && item.metadata?.xmatrixSystemNotice === true &&
          item.metadata.xmatrixProvenance === "system_fact" && quotaRetryOfferId(item.metadata)) continued.add(item.id);
    }
  }
  return continued;
}
