import {
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
  plainRecord,
  type AgentControlOutcomeRecord,
  type CommandResultConnectorReceipt,
  type CommandResultInterrupt,
  type CommandResultNote,
  type CommandResultReusedInstance,
} from "@xmatrix/protocol";
import {
  publishChannelMessageCommandResult,
  publishChannelMessageQuestionnaireState,
} from "./channel-live-judgment";
import {
  postgresMessagePatchSystemAnnotation,
  postgresMessageSystemAnnotation,
  postgresSettleQuestionnaire,
} from "./postgres-message-authority";
import {
  applyQueuedSwitchSettlementToOutcomes,
  type QueuedSwitchSettlement,
} from "./product-agent-model-effort";
import type { Env } from "./types";

/** What one recording says: every statement's outcome, one note, interrupted live Instances, reused Instances, or a connector receipt. */
export type CommandResultEntry =
  | { controls: readonly AgentControlOutcomeRecord[] }
  | { note: Omit<CommandResultNote, "id" | "at"> }
  | { interrupts: readonly Omit<CommandResultInterrupt, "at">[] }
  | { reusedInstances: readonly Omit<CommandResultReusedInstance, "at">[] }
  | { connectorReceipt: Omit<CommandResultConnectorReceipt, "at"> };

export interface CommandResultDependencies {
  annotate?: typeof postgresMessageSystemAnnotation;
  patchAnnotate?: typeof postgresMessagePatchSystemAnnotation;
  publish?: typeof publishChannelMessageCommandResult;
}

function readEarlySettlements(previousPayload: Record<string, unknown> | undefined): QueuedSwitchSettlement[] {
  const raw = previousPayload?.earlySettlements;
  if (!Array.isArray(raw)) return [];
  const parsed: QueuedSwitchSettlement[] = [];
  for (const item of raw) {
    const entry = plainRecord(item);
    if (typeof entry?.target === "string" && (entry.kind === "model" || entry.kind === "effort") &&
        typeof entry.selected === "string") {
      parsed.push({
        target: entry.target,
        kind: entry.kind,
        selected: entry.selected,
        ...(typeof entry.current === "string" ? { current: entry.current } : {}),
        ...(typeof entry.error === "string" ? { error: entry.error } : {}),
      });
    }
  }
  return parsed;
}

/**
 * Record what a command came to on the message that wrote it, and tell the
 * Channel's people. The answer is not another message: it belongs to the
 * command, so it is drawn there and nowhere else, and it neither previews,
 * counts as unread, nor wakes anyone. `key` names the fact, so a replay of the
 * same command writes the same annotation once.
 */
export async function recordCommandResult(env: Env, input: {
  channelId: string; spaceId?: string; messageId: string; key: string; entry: CommandResultEntry;
}, dependencies: CommandResultDependencies = {}): Promise<void> {
  const annotationId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${input.messageId}:${input.key}`.slice(0, 200);
  if ("controls" in input.entry && !dependencies.annotate) {
    const initialControls = input.entry.controls;
    let publishedPayload: Record<string, unknown> | undefined;
    const annotation = await (dependencies.patchAnnotate ?? postgresMessagePatchSystemAnnotation)(env, {
      channelId: input.channelId,
      ...(input.spaceId ? { spaceId: input.spaceId } : {}),
      messageId: input.messageId,
      namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
      annotationId,
      transform: (previousPayload) => {
        const early = readEarlySettlements(previousPayload);
        let controls: AgentControlOutcomeRecord[] = [...initialControls];
        for (const settlement of early) {
          controls = applyQueuedSwitchSettlementToOutcomes(controls, settlement);
        }
        publishedPayload = { controls };
        return publishedPayload;
      },
    });
    if (!annotation || !publishedPayload) return;
    await (dependencies.publish ?? publishChannelMessageCommandResult)(env, {
      channelId: input.channelId, messageId: input.messageId, annotationId, payload: publishedPayload,
    });
    return;
  }
  const at = new Date().toISOString();
  const payload: Record<string, unknown> = "controls" in input.entry
    ? { controls: input.entry.controls }
    : "interrupts" in input.entry
      ? { interrupts: input.entry.interrupts.map((item) => ({ ...item, at })) }
      : "reusedInstances" in input.entry
        ? { reusedInstances: input.entry.reusedInstances.map((item) => ({ ...item, at })) }
        : "connectorReceipt" in input.entry
          ? { connectorReceipt: { ...input.entry.connectorReceipt, at } }
          : { note: { ...input.entry.note, at } };
  const annotation = await (dependencies.annotate ?? postgresMessageSystemAnnotation)(env, {
    channelId: input.channelId,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    messageId: input.messageId,
    namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, annotationId, payload,
  });
  if (!annotation) return;
  await (dependencies.publish ?? publishChannelMessageCommandResult)(env, {
    channelId: input.channelId, messageId: input.messageId, annotationId, payload,
  });
}

/**
 * Atomically settle one queued model/effort switch inside an existing
 * `CommandResult.controls` annotation on `data.messages` without overwriting
 * sibling switches in the same message. If the turn ended so quickly that
 * `recordCommandResult` has not written `controls` yet, holds the settlement
 * in `earlySettlements` so `recordCommandResult` folds it immediately.
 */
export async function patchCommandResultControls(env: Env, input: {
  channelId: string;
  messageId: string;
  settlement: QueuedSwitchSettlement;
}, dependencies: CommandResultDependencies = {}): Promise<void> {
  const annotationId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${input.messageId}:controls`.slice(0, 200);
  let publishedPayload: Record<string, unknown> | undefined;
  const annotation = await (dependencies.patchAnnotate ?? postgresMessagePatchSystemAnnotation)(env, {
    channelId: input.channelId,
    messageId: input.messageId,
    namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
    annotationId,
    transform: (previousPayload) => {
      if (Array.isArray(previousPayload?.controls)) {
        const updated = applyQueuedSwitchSettlementToOutcomes(
          previousPayload.controls as AgentControlOutcomeRecord[],
          input.settlement,
        );
        publishedPayload = { controls: updated };
        return publishedPayload;
      }
      // Settlement arrived before initial `recordCommandResult({ controls })`:
      // buffer on the annotation row so `recordCommandResult` folds it atomically.
      const early = readEarlySettlements(previousPayload);
      return { earlySettlements: [...early.slice(-15), input.settlement] };
    },
  });
  if (!annotation || !publishedPayload) return;
  await (dependencies.publish ?? publishChannelMessageCommandResult)(env, {
    channelId: input.channelId, messageId: input.messageId, annotationId, payload: publishedPayload,
  });
}

export interface SettleQuestionnaireDependencies {
  settle?: typeof postgresSettleQuestionnaire;
  publish?: typeof publishChannelMessageQuestionnaireState;
}

/**
 * Settle a questionnaire card in place (answered or withdrawn) and push its
 * updated `questionnaireState` directly onto the card block — never appending
 * a separate message row to the Channel document.
 */
export async function settleQuestionnaireInPlace(
  env: Env,
  input: Parameters<typeof postgresSettleQuestionnaire>[1],
  dependencies: SettleQuestionnaireDependencies = {},
): ReturnType<typeof postgresSettleQuestionnaire> {
  const settled = await (dependencies.settle ?? postgresSettleQuestionnaire)(env, input);
  if (settled?.changed) {
    await (dependencies.publish ?? publishChannelMessageQuestionnaireState)(env, {
      channelId: input.channelId,
      messageId: input.messageId,
      state: settled.state,
    }).catch((error: unknown) => {
      console.warn("Questionnaire in-place state push failed", {
        channelId: input.channelId,
        messageId: input.messageId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return settled;
}
