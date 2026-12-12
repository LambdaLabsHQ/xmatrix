import { agentProblemOf, COMMAND_RESULT_ANNOTATION_NAMESPACE, mergeCommandResult, plainRecord, sha256Hex,
  type CommandResult } from "@xmatrix/protocol";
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
type Update = { eventId: string; reference?: string } | { retryId: string };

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
  const history = await (dependencies.history ?? channelMessageHistory)(env, {
    channelId, principal: { kind: "user", id: ownerUserId }, order: "sequence", limit: 24,
  }).catch(() => undefined);
  if (!Array.isArray(history?.messages)) return false;
  for (const row of history.messages.slice().reverse()) {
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
