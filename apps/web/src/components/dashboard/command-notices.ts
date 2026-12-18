import {
  parseHandoffInstanceMentions,
  parseMessageInteraction,
  parseNornMessageProgramId,
  parseRebornInstanceMentions,
  type AgentControlOutcomeRecord,
  type ChannelMessage,
  type CommandResultTurnInterruptOutcome,
  type NornRequestResolution,
  type QuestionnaireState,
} from "@xmatrix/protocol";

const NORN_RUN_BLOCK_FENCE = /^(?:`{3,}|~{3,})[ \t]*norn(?:[ \t][^\n]*)?$/mu;

/**
 * What the Hub said about a command a message wrote, drawn on that command
 * the way a summon's progress is drawn on its `@`. The Hub records it on the
 * command message (`commandResult`); an older Hub posted it as a system
 * notice naming the command, which folds onto the command the same way.
 */
export type CommandNotice = {
  messageId: string;
  body: string;
  sentAt: string;
  /** `/model` and `/effort`: what each written statement came to, in order. */
  controlOutcomes?: readonly AgentControlOutcomeRecord[];
  /** A stop command's notice that settles it, when the Hub said which way. */
  stopOutcome?: "stopped" | "not_stopped";
  /** Structured per-instance outcomes for a `:interrupt` / `/interrupt` command. */
  turnInterruptOutcomes?: readonly CommandResultTurnInterruptOutcome[];
  /** The Run it is about: the summon chip that started that Run shows it. */
  runId?: string;
  /** The refusal's stable code, so the chip words it in the reader's language. */
  code?: string;
  /** Structured Norn request resolution (selected option values + Human/AI attribution). */
  nornResolution?: NornRequestResolution;
};

function noticeSource(message: ChannelMessage): string | undefined {
  const metadata = message.metadata;
  if (metadata?.xmatrixSystemNotice !== true) return undefined;
  return typeof metadata.sourceMessageId === "string" && metadata.sourceMessageId
    ? metadata.sourceMessageId : undefined;
}

/** True when `body` names `@agent:ordinal` as a whole address. */
function namesAddress(body: string, agentName: string, ordinal: number): boolean {
  const address = `@${agentName}:${ordinal}`.toLowerCase();
  const text = body.toLowerCase();
  for (let at = text.indexOf(address); at >= 0; at = text.indexOf(address, at + 1)) {
    if (!/\d/u.test(text[at + address.length] ?? "")) return true;
  }
  return false;
}

function controlOutcomes(value: unknown): AgentControlOutcomeRecord[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const records = value.filter((record): record is AgentControlOutcomeRecord =>
    Boolean(record) && typeof record === "object" && typeof (record as { status?: unknown }).status === "string");
  return records.length === value.length ? records : undefined;
}

/**
 * Which loaded system notices answer a command in a loaded message, keyed by
 * that message. A notice whose command is not loaded, edited or recalled
 * keeps its own row: there is nothing on screen to draw it on. A switch's
 * continuation is the Instance's instruction to resume, not news for anyone
 * reading: it folds away with the switch it follows. Historical routine stop
 * confirmations are redundant with Instance state even without a loaded command.
 */
/**
 * Routine system transition logs that are already reflected in place on their
 * target card or Agent collaborator state (e.g. settled `norn-end:` receipts,
 * `settings-ready:` wakes, withdrawn questionnaire logs, switch continuations,
 * transient retry notices, and routine stop confirmations). Folding them out
 * keeps the live document free of append-only chat-room receipt tails while
 * preserving Hub wake delivery semantics.
 */
function isSettledSystemTransitionLog(message: ChannelMessage): boolean {
  if (message.messageId.startsWith("norn-end:") && /\bThe program finished:\s*Answered\(/u.test(message.body)) {
    return true;
  }
  const metadata = message.metadata ?? {};
  if (metadata.xmatrixSystemNotice !== true) return false;
  if (metadata.source === "machine_stop_result" &&
      metadata.stopOutcome === "completed" && metadata.startupFailed !== true && !metadata.stopCause) {
    return true;
  }
  if (metadata.xmatrixSettingsReady !== undefined || message.messageId.startsWith("settings-ready:")) {
    return true;
  }
  if (metadata.xmatrixSwitchContinuation !== undefined) {
    return true;
  }
  if (metadata.xmatrixTurnRetry !== undefined) {
    return true;
  }
  if (metadata.xmatrixStallRecoveredAt !== undefined) {
    return true;
  }
  if (
    metadata.xmatrixQuestionnaireState !== undefined ||
    metadata.kind === "xmatrix.questionnaire.withdrawn" ||
    message.messageId.startsWith("questionnaire-withdrawn:")
  ) {
    return true;
  }
  return false;
}

export function foldCommandNotices(history: readonly ChannelMessage[]): {
  noticesBySource: Map<string, CommandNotice[]>;
  questionnaireStatesByCard: Map<string, QuestionnaireState>;
  folded: Set<string>;
} {
  const byId = new Map(history.map((message) => [message.messageId, message]));
  // Never fold a message out of the document when a non-recalled reply or comment is anchored on it.
  const anchoredMessageIds = new Set<string>();
  for (const message of history) {
    if (message.recalledAt) continue;
    if (message.parentMessageId) anchoredMessageIds.add(message.parentMessageId);
    const replyTo = message.replyToMessageId ?? message.replyTo?.messageId;
    if (replyTo) anchoredMessageIds.add(replyTo);
  }
  const interactions = new Map<string, ReturnType<typeof parseMessageInteraction>>();
  const noticesBySource = new Map<string, CommandNotice[]>();
  const questionnaireStatesByCard = new Map<string, QuestionnaireState>();
  const folded = new Set<string>();
  for (const message of history) {
    if (message.recalledAt) continue;
    const recorded = recordedNotices(message).filter((entry) => !message.editedAt || entry.code === "norn_start_refused");
    if (recorded.length) noticesBySource.set(message.messageId, recorded);
  }
  for (const message of history) {
    const metadata = message.metadata ?? {};
    if (!message.recalledAt && metadata.xmatrixSystemNotice === true) {
      const withdrawn = metadata.xmatrixQuestionnaireState as
        | { messageId?: unknown; state?: unknown; reason?: unknown }
        | undefined;
      const cardId = typeof withdrawn?.messageId === "string" ? withdrawn.messageId.trim() : "";
      if (cardId && withdrawn?.state === "cancelled" && !questionnaireStatesByCard.has(cardId)) {
        questionnaireStatesByCard.set(cardId, {
          state: "cancelled",
          ...(withdrawn.reason === "interrupted" ? { reason: "interrupted" } : {}),
        });
      }
    }
    if (isSettledSystemTransitionLog(message)) {
      folded.add(message.messageId);
      continue;
    }
    if (message.messageId.startsWith("norn-end:") && !message.recalledAt) {
      const programId = message.messageId.slice("norn-end:".length);
      const sourceMessageId = parseNornMessageProgramId(programId).messageId;
      const nornSource = byId.get(sourceMessageId);
      if (nornSource && !nornSource.recalledAt && NORN_RUN_BLOCK_FENCE.test(nornSource.body)) {
        folded.add(message.messageId);
        continue;
      }
      if (nornSource?.recalledAt && !anchoredMessageIds.has(message.messageId)) {
        folded.add(message.messageId);
        continue;
      }
    }
    const legacyNornRefusalSourceId = !message.recalledAt &&
      (message.messageId.startsWith("system:") || metadata.xmatrixSystemNotice === true) &&
      /^(?:The program was not started|Started \d+ of \d+ programs|None of the \d+ programs were started)/u.test(message.body.trim())
      ? (noticeSource(message) ?? message.replyToMessageId ?? message.replyTo?.messageId)
      : undefined;
    if (legacyNornRefusalSourceId) {
      const refusalSource = byId.get(legacyNornRefusalSourceId);
      if (refusalSource?.recalledAt && !anchoredMessageIds.has(message.messageId)) {
        folded.add(message.messageId);
        continue;
      }
    }
    const isHistoricalParameterControl =
      !message.recalledAt &&
      metadata.xmatrixSystemNotice === true &&
      message.messageId.startsWith("parameter-control:");
    const sourceId = isHistoricalParameterControl
      ? (noticeSource(message) ?? message.replyToMessageId ?? message.replyTo?.messageId)
      : noticeSource(message);
    const source = sourceId ? byId.get(sourceId) : undefined;
    if (!source || source.recalledAt || source.editedAt || message.recalledAt) continue;
    if (isHistoricalParameterControl) {
      folded.add(message.messageId);
      const notices = noticesBySource.get(source.messageId) ?? [];
      notices.push({
        messageId: message.messageId,
        body: message.body,
        sentAt: message.sentAt,
        code: "parameter_control",
      });
      noticesBySource.set(source.messageId, notices);
      continue;
    }
    let interaction = interactions.get(source.messageId);
    if (!interaction) interactions.set(source.messageId, interaction = parseMessageInteraction(source.body));
    const retiredKind = interaction.retiredControl;
    const rebornTargets = interaction.reborn.length > 0
      ? interaction.reborn
      : retiredKind === "reborn" ? parseRebornInstanceMentions(source.body) : [];
    const handoffTargets = interaction.handoff.length > 0
      ? interaction.handoff
      : retiredKind === "handoff" ? parseHandoffInstanceMentions(source.body) : [];
    const answers = interaction.controls.length > 0 || interaction.stop !== undefined || interaction.interrupt !== undefined ||
      retiredKind === "model" || retiredKind === "effort" || retiredKind === "stop" || retiredKind === "interrupt" || retiredKind === "goal" ||
      [...rebornTargets.map(({ agentName, channelInstanceId }) => ({ agentName, channelInstanceId })),
        ...handoffTargets.map(({ sourceAgentName, channelInstanceId }) => ({ agentName: sourceAgentName, channelInstanceId }))]
        .some(({ agentName, channelInstanceId }) => namesAddress(message.body, agentName, channelInstanceId));
    if (!answers) continue;
    folded.add(message.messageId);
    if (metadata.xmatrixSwitchContinuation !== undefined) continue;
    const outcomes = controlOutcomes(metadata.controlOutcomes);
    const stopOutcome = metadata.stopCommandOutcome === "stopped" || metadata.stopCommandOutcome === "not_stopped"
      ? metadata.stopCommandOutcome : undefined;
    const notices = noticesBySource.get(source.messageId) ?? [];
    notices.push({ messageId: message.messageId, body: message.body, sentAt: message.sentAt,
      ...(outcomes ? { controlOutcomes: outcomes } : {}), ...(stopOutcome ? { stopOutcome } : {}) });
    noticesBySource.set(source.messageId, notices);
  }
  return { noticesBySource, questionnaireStatesByCard, folded };
}

/** The result the Hub recorded on a command message, as the notices a chip reads. */
function recordedNotices(message: ChannelMessage): CommandNotice[] {
  const result = message.commandResult;
  if (!result) return [];
  return [
    ...(result.controls ? [{ messageId: `${message.messageId}:controls`, body: "", sentAt: message.sentAt,
      controlOutcomes: result.controls }] : []),
    ...(result.notes ?? []).filter((note) => !note.cleared && Boolean(note.text)).map((note) => ({ messageId: note.id, body: note.text, sentAt: note.at,
      ...(note.stopOutcome ? { stopOutcome: note.stopOutcome } : {}),
      ...(note.outcomes?.length ? { turnInterruptOutcomes: note.outcomes } : {}),
      ...(note.runId ? { runId: note.runId } : {}),
      ...(note.code ? { code: note.code } : {}),
      ...(note.nornResolution ? { nornResolution: note.nornResolution } : {}) })),
  ];
}

/** The notices that name this reborn or handoff address. */
export function noticesNaming(notices: readonly CommandNotice[] | undefined, agentName: string, ordinal: number): CommandNotice[] {
  return (notices ?? []).filter((notice) => namesAddress(notice.body, agentName, ordinal));
}
