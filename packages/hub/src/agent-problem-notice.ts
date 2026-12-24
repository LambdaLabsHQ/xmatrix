import { agentProblemOf, COMMAND_RESULT_ANNOTATION_NAMESPACE, mergeCommandResult, plainRecord, sha256Hex,
  type CommandResult, type CommandResultProblemHandoff } from "@xmatrix/protocol";
import { channelMessageHistory } from "./channel-messages";
import { publishChannelMessageCommandResult } from "./channel-live-judgment";
import { postgresMessagePatchSystemAnnotation } from "./postgres-message-authority";
import type { Env } from "./types";

type Dependencies = {
  history?: typeof channelMessageHistory;
  patch?: typeof postgresMessagePatchSystemAnnotation;
  publish?: typeof publishChannelMessageCommandResult;
};

type Source = { channelId: string; messageId: string };
type Update = { eventId: string; reference?: string } | { retryId: string } | { handoff: CommandResultProblemHandoff };

function sameProblemHandoff(
  a: CommandResultProblemHandoff | undefined,
  b: CommandResultProblemHandoff,
): boolean {
  return Boolean(
    a
    && a.status === b.status
    && a.mode === b.mode
    && a.source === b.source
    && a.successorName === b.successorName
    && a.successorHarness === b.successorHarness
    && a.successorInstanceId === b.successorInstanceId
    && a.successorMachine === b.successorMachine
    && a.reasonCode === b.reasonCode,
  );
}

/** The reserved annotation is the same fact on a history read and on a live
 * connection. The row lock serializes repeats with one another and with a
 * late recovery offer. Never wake the Channel for an annotation. */
export async function updateAgentProblem(env: Env, source: Source, update: Update,
  dependencies: Dependencies = {}): Promise<boolean> {
  const namespace = COMMAND_RESULT_ANNOTATION_NAMESPACE;
  const annotationId = `${namespace}:problem:${await sha256Hex(source.messageId)}`;
  let replay = false;
  let problem: CommandResult["problem"];
  try {
    const written = await (dependencies.patch ?? postgresMessagePatchSystemAnnotation)(env, {
      ...source, namespace, annotationId,
      transform(previous) {
        const current = mergeCommandResult(undefined, annotationId, previous).problem ?? { count: 1 };
        const recent = Array.isArray(previous?.recent) ? previous.recent : [];
        if ("handoff" in update) {
          replay = sameProblemHandoff(current.handoff, update.handoff);
          if (replay) return null;
          if (current.handoff?.status === "handed_off" && update.handoff.status === "handing_off") {
            replay = true;
            return null;
          }
          problem = { ...current, handoff: update.handoff };
          return { problem, recent };
        }
        replay = "retryId" in update ? current.retryId === update.retryId : recent.includes(update.eventId);
        if (replay) return null;
        if ("retryId" in update) {
          if (current.retryId) return null; // independent offer, keep its own receipt
          problem = { ...current, retryId: update.retryId };
          return { problem, recent };
        }
        const references = update.reference ? [...(current.references ?? []), update.reference].slice(-16) : undefined;
        problem = { ...current, count: current.count + 1, ...(references ? { references } : {}) };
        return { problem, recent: [...recent, update.eventId].slice(-64) };
      },
    });
    if (!written || !problem) return replay;
  } catch {
    console.warn("Could not update an Agent problem, retaining the original notice");
    return false;
  }
  await (dependencies.publish ?? publishChannelMessageCommandResult)(env, {
    ...source, annotationId, payload: { problem },
  }).catch(() => console.warn("Agent problem update will be visible on the next history read"));
  return true;
}

async function readRecentChannelMessages(
  env: Env,
  channelId: string,
  actorUserId: string,
  dependencies: Dependencies,
): Promise<readonly unknown[] | undefined> {
  const history = await (dependencies.history ?? channelMessageHistory)(env, {
    channelId,
    principal: { kind: "user", id: actorUserId },
    order: "sequence",
    limit: 24,
  }).catch(() => undefined);
  return Array.isArray(history?.messages) ? history.messages : undefined;
}

/**
 * When a user manually hands off an Instance that recently stopped on a
 * provider usage limit, update that open turn-failure card in place so every
 * reader in the Channel immediately sees the handoff successor.
 */
export async function recordProblemHandoffForInstance(
  env: Env,
  input: {
    channelId: string;
    actorUserId: string;
    sourceInstanceId: string;
    handoff: CommandResultProblemHandoff;
  },
  dependencies: Dependencies = {},
): Promise<boolean> {
  const recent = await readRecentChannelMessages(env, input.channelId, input.actorUserId, dependencies);
  if (!recent) return false;
  for (const row of recent.slice().reverse()) {
    const message = plainRecord(row);
    if (!message || message.recalledAt || typeof message.messageId !== "string") continue;
    const from = plainRecord(message.from);
    const meta = plainRecord(message.metadata);
    if (from?.instanceId !== input.sourceInstanceId) continue;
    if (!meta?.xmatrixProvenance) return false;
    if (meta.xmatrixTurnFailure !== true) continue;
    const evidence = plainRecord(meta.xmatrixFailureEvidence);
    if (!evidence?.usageLimit) continue;
    return updateAgentProblem(env, { channelId: input.channelId, messageId: message.messageId }, { handoff: input.handoff }, dependencies);
  }
  return false;
}

type Notice = { ownerUserId: string; command: Record<string, unknown> };
const text = (value: unknown) => typeof value === "string" ? value : undefined;

/** Only the Hub's failure producers call this. A separate summon, changed
 * diagnostic, successful reply or different action always keeps its receipt.
 * Bound the read even for a very long Channel. A miss takes the normal append
 * path, which is idempotent by the original Run/failure reference. */
export async function recordRepeatedAgentProblem(env: Env, { ownerUserId, command }: Notice,
  dependencies: Dependencies = {}): Promise<boolean> {
  const metadata = plainRecord(plainRecord(command.residual)?.appMetadata);
  const proof = plainRecord(command.agentRunProof);
  const identity = agentProblemOf({ metadata, body: text(command.body), senderInstanceId: text(proof?.instanceId),
    senderModelId: text(plainRecord(command.senderSnapshot)?.model) });
  const channelId = text(command.channelId), messageId = text(command.messageId);
  if (!identity?.instanceId || !metadata || !channelId || !messageId || typeof command.body !== "string") return false;
  const recent = await readRecentChannelMessages(env, channelId, ownerUserId, dependencies);
  if (!recent) return false;
  for (const row of recent.slice().reverse()) {
    const message = plainRecord(row);
    if (!message || message.recalledAt || typeof message.messageId !== "string") continue;
    if (message.messageId === messageId) return false;
    const from = plainRecord(message.from), m = plainRecord(message.metadata);
    if (from?.instanceId === identity.instanceId && !m?.xmatrixProvenance) return false;
    const prior = agentProblemOf({ metadata: m, body: text(message.body), senderInstanceId: text(from?.instanceId), senderModelId: text(from?.model) });
    if (prior?.target !== identity.target) continue;
    if (!m || message.messageKind !== "xmatrix.system.runtime-failure" || prior.cause !== identity.cause ||
        from?.userId !== ownerUserId || from.kind !== plainRecord(command.principal)?.kind ||
        (from.kind === "agent" && from.agentId !== plainRecord(command.principal)?.id) ||
        m.sourceMessageId !== metadata.sourceMessageId || m.sourceMention !== metadata.sourceMention ||
        typeof message.body !== "string") return false;
    // A retry continues its exact Run. Never bind a later Run to an old offer.
    const limit = plainRecord(metadata.xmatrixFailureEvidence)?.usageLimit;
    if (limit && (m.runId !== proof?.runId || !plainRecord(plainRecord(message.commandResult)?.problem)?.retryId ||
        plainRecord(limit)?.resetsAt !== plainRecord(plainRecord(m.xmatrixFailureEvidence)?.usageLimit)?.resetsAt)) return false;
    const reference = /\nFailure reference: ([\w-]{1,120})$/u;
    if (message.body.replace(reference, "") !== command.body.replace(reference, "")) return false;
    return updateAgentProblem(env, { channelId, messageId: message.messageId },
      { eventId: await sha256Hex(messageId), reference: reference.exec(command.body)?.[1] ?? text(metadata.runId) }, dependencies);
  }
  return false;
}
