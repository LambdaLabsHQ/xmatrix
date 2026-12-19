import { CHANNEL_QUIET_MESSAGE_KIND, voiceHandoffOf, plainRecord as protocolRecord } from "@xmatrix/protocol";
import { connectorMessageWakeTarget } from "../connector-message-delivery";
/**
 * One committed channel message, framed once for every audience.
 *
 * Live agent frames, live human frames, and history reads had three separate
 * hand-maintained shapes. That is how rich metadata ended up with two names and
 * how attachments reached this layer and were dropped: each path validated and
 * copied fields on its own, and a field missing from one path failed silently.
 *
 * Everything about the message is normalized here and travels as one nested
 * object. Callers wrap it with transport facts only — delivery acks, interrupt
 * hints, optimistic-echo correlation — and never lift a message field up onto
 * the frame, so there is nothing left for a path to forget to copy.
 */
import {
  crossChannelReplyRelay,
  isAgentContextMessage,
  questionnaireStateOf,
  commandResultOf,
  mentionAddressTokens,
  scanMentionAddresses,
  filterOperationalMentions,
  existingInstanceMentionScanner,
  addressesInstance,
  type AddressableInstance,
  messagePublicationEvidence,
  parseAgentGoalCommands,
  parseAgentInterruptCommand,
  parseAutoLaunchMentions,
  extractCollaboratorDeclarationBlocks,
  stripCollaboratorDeclarationBlocks,
  parseBlockRevisionCommand,
  parseHarnessCapabilityMentions,
  parseLaunchConditions,
  launchReusePolicy,
  selectionLaunchConditions,
  summonMentions,
  MENTION_BROADCAST_NAMES,
  type ChannelMessage,
} from "@xmatrix/protocol";
import { parseProductAgentStopCommand } from "../product-agent-intervention";
import { parseProductHandoffInstanceMentions, parseProductRebornInstanceMentions } from "../product-agent-mention";
import { parseProductAgentControlCommands } from "../product-agent-model-effort";

/** Hub-stamped metadata key naming the work target for an unaddressed Channel
 *  message: a single Instance ID, {@link WORK_TARGET_ALL_LIVE} when every live
 *  Instance wakes, or {@link WORK_TARGET_NONE} when zero Agents wake.
 *  Stripped from untrusted caller metadata and never re-decided on edit. */
export const WORK_TARGET_INSTANCE_KEY = "xmatrixWorkTargetInstanceId";
export const WORK_TARGET_ALL_LIVE = "all_live";
export const WORK_TARGET_NONE = "none";

export function workTargetMetadataValue(
  workTarget: { mode: string; targetInstanceId: string | null },
): string {
  if (workTarget.mode === "all_live") return WORK_TARGET_ALL_LIVE;
  return workTarget.targetInstanceId ?? WORK_TARGET_NONE;
}

export function workTargetInstanceIdOf(metadata: unknown): string | undefined {
  const record = protocolRecord(metadata);
  const raw = record?.[WORK_TARGET_INSTANCE_KEY];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Removes any untrusted caller-supplied work-target metadata key. */
export function stripCallerWorkTargetMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!metadata || !Object.prototype.hasOwnProperty.call(metadata, WORK_TARGET_INSTANCE_KEY)) {
    return metadata;
  }
  const { [WORK_TARGET_INSTANCE_KEY]: _stripped, ...rest } = metadata;
  return rest;
}

export function hasExactInstanceMention(body: string): boolean {
  const exactMentions = [...body.matchAll(existingInstanceMentionScanner())].map(match => {
    const start = match.index! + match[0].length - match[1]!.length - 1;
    return { start, end: start + match[1]!.length + 1 };
  });
  return filterOperationalMentions(body, exactMentions).length > 0;
}

export function hasBroadcastMention(body: string): boolean {
  return filterOperationalMentions(body, scanMentionAddresses(body,
    mentionAddressTokens(MENTION_BROADCAST_NAMES))).length > 0;
}

function operationalExactMentionCounts(body: string): Map<string, number> {
  const counts = new Map<string, number>();
  if (!body) return counts;
  const raw = [...body.matchAll(existingInstanceMentionScanner())].map((match) => {
    const token = match[1]!;
    const start = match.index! + match[0].length - token.length - 1;
    return { start, end: start + token.length + 1, token: token.trim().toLowerCase() };
  });
  for (const mention of filterOperationalMentions(body, raw)) {
    counts.set(mention.token, (counts.get(mention.token) ?? 0) + 1);
  }
  return counts;
}

/**
 * Resolves the effective operational `@` mention text for an in-place block edit:
 * - Newly introduced `@all` or `@name:N` tokens always take precedence over pre-existing mentions;
 * - When an edit adds no new `@` mention on an Agent-authored block (whose original prose may mention
 *   other peers), stale `@peer:N` tokens inside the Agent's reply never hijack or suppress wakeup;
 * - When an edit refines a Human-authored block without adding a new `@`, its existing `@name:N`
 *   address continues targeting that recipient.
 */
export function effectiveEditMentionScope(
  edited: Record<string, unknown>,
  previousBody?: string,
): { readonly body: string; readonly hasBroadcast: boolean; readonly hasExact: boolean } {
  const nextBody = typeof edited.body === "string" ? edited.body : "";
  if (previousBody === undefined) {
    return {
      body: nextBody,
      hasBroadcast: hasBroadcastMention(nextBody),
      hasExact: hasExactInstanceMention(nextBody),
    };
  }
  const addedBroadcast = hasBroadcastMention(nextBody) && !hasBroadcastMention(previousBody);
  const prevCounts = operationalExactMentionCounts(previousBody);
  const nextCounts = operationalExactMentionCounts(nextBody);
  const addedTokens: string[] = [];
  for (const [token, count] of nextCounts) {
    if (count > (prevCounts.get(token) ?? 0)) addedTokens.push(token);
  }
  if (addedBroadcast) {
    return { body: "@all", hasBroadcast: true, hasExact: addedTokens.length > 0 };
  }
  if (addedTokens.length > 0) {
    return {
      body: addedTokens.map((token) => `@${token}`).join(" "),
      hasBroadcast: false,
      hasExact: true,
    };
  }
  const from = edited.from && typeof edited.from === "object" && !Array.isArray(edited.from)
    ? edited.from as { kind?: unknown }
    : undefined;
  if (from?.kind === "agent") {
    return { body: "", hasBroadcast: false, hasExact: false };
  }
  return {
    body: nextBody,
    hasBroadcast: hasBroadcastMention(nextBody),
    hasExact: hasExactInstanceMention(nextBody),
  };
}

/**
 * Canonical routing scope persisted alongside a waking edit mutation so later
 * silent edits adding or removing `@mentions` never hijack or redirect catch-up:
 * - `"@all"` for broadcast;
 * - space-separated exact `@name:N` tokens for directed mentions;
 * - `""` (empty string) for unmentioned wake-all.
 */
export function canonicalEditWakeMentionScope(
  scope: { readonly body: string; readonly hasBroadcast: boolean; readonly hasExact: boolean },
): string {
  if (scope.hasBroadcast) return "@all";
  if (scope.hasExact) {
    return [...operationalExactMentionCounts(scope.body).keys()].map((token) => `@${token}`).join(" ");
  }
  return "";
}

/**
 * Returns operational new-instance summon phrases (`@harness`, `@auto`,
 * `@harness machine:...`, etc.) that were newly added by an edit from
 * `previousBody` to `nextBody`.
 */
export function addedSummonTexts(previousBody: string, nextBody: string): string[] {
  const previousCounts = new Map<string, number>();
  for (const mention of summonMentions(previousBody)) {
    const full = previousBody.slice(mention.start, selectionLaunchConditions(previousBody, mention).end).trim();
    if (!full) continue;
    const key = full.toLowerCase();
    previousCounts.set(key, (previousCounts.get(key) ?? 0) + 1);
  }
  const added: string[] = [];
  for (const mention of summonMentions(nextBody)) {
    const full = nextBody.slice(mention.start, selectionLaunchConditions(nextBody, mention).end).trim();
    if (!full) continue;
    const key = full.toLowerCase();
    const prev = previousCounts.get(key) ?? 0;
    if (prev > 0) {
      previousCounts.set(key, prev - 1);
    } else {
      added.push(full);
    }
  }
  return added;
}

/** Whether a normal Human/Agent message without explicit Agent `@` or broadcast
 *  should resolve a single authoritative work target in PostgreSQL at append. */
export function shouldResolveDefaultWorkTarget(input: {
  body: string;
  messageId: string;
  messageKind: string;
  senderKind: string;
  containerKind?: string;
  metadata?: Record<string, unknown>;
}): boolean {
  if (input.containerKind !== undefined && input.containerKind !== "channel") return false;
  if (input.senderKind !== "user" && input.senderKind !== "agent") return false;
  if (input.messageKind !== "xmatrix.message.text" &&
      !(input.messageKind === CHANNEL_QUIET_MESSAGE_KIND && voiceHandoffOf(input.metadata))) return false;
  if (input.messageId.startsWith("thread-root:")) return false;
  const metadata = input.metadata;
  if (isAgentContextMessage(metadata)) return false;
  if (metadata?.xmatrixConnectorResultVisibility !== undefined) return false;
  if (metadata?.xmatrixProvenance === "scheduled_automation") return false;
  if (crossChannelReplyRelay(metadata)) return false;
  if (connectorMessageWakeTarget({ from: { kind: input.senderKind }, metadata })) return false;
  if (parseAutoLaunchMentions(input.body).length > 0) return false;
  if (parseProductAgentStopCommand(input.body)) return false;
  if (parseAgentInterruptCommand(input.body)) return false;
  if (parseProductAgentControlCommands(input.body).length > 0) return false;
  if (parseAgentGoalCommands(input.body).length > 0) return false;
  if (extractCollaboratorDeclarationBlocks(input.body).length > 0 && stripCollaboratorDeclarationBlocks(input.body).trim().length === 0) return false;
  if (parseBlockRevisionCommand(input.body)) return false;
  if (parseProductHandoffInstanceMentions(input.body).length > 0 ||
      parseProductRebornInstanceMentions(input.body).length > 0) return false;
  if (hasBroadcastMention(input.body)) return false;
  if (hasExactInstanceMention(input.body)) return false;
  if (filterOperationalMentions(input.body, parseHarnessCapabilityMentions(input.body)).length > 0) return false;
  return true;
}

/**
 * Whether a delivery is work for the receiving Instance or orientation.
 *
 * A system notice is the Hub narrating something about the channel — a machine
 * request, a run failure, a queued summon. It is addressed to the humans
 * watching, and it is committed with `xmatrixProvenance: "system_fact"` to say
 * so. Handing one to an Instance as work made it act on the Hub's own
 * commentary, so provenance decides intent here, once, for every audience:
 * a system fact is context. Agent-requested App receipts are the scoped
 * exception resolved for the exact recipient below. An activity entry is the same:
 * a fact a runtime recorded about its own work (conversation-activity.md
 * §3.2), which must never queue a turn for a peer.
 *
 * The join window is the other context source, and that one is a property of
 * the read rather than the message; callers pass it in.
 */
function isStructuralContextMessage(message: ChannelMessage): boolean {
  const containerKind = (message as ChannelMessage & { containerKind?: unknown }).containerKind;
  if (containerKind !== undefined && containerKind !== "channel") {
    return true;
  }
  // A thread's root copy is orientation for the thread, not new work: its
  // author already received their reply flow in the parent channel, and a
  // catch-up replay of it must never re-assign the root as work.
  if (typeof message.messageId === "string" && message.messageId.startsWith("thread-root:")) {
    return true;
  }
  if (
    message.metadata &&
    typeof message.metadata === "object" &&
    !Array.isArray(message.metadata) &&
    (message.metadata as Record<string, unknown>).xmatrixConnectorResultVisibility !== undefined
  ) {
    return true;
  }
  return isAgentContextMessage(message.metadata);
}

function hasReuseHarnessSummon(body: string): boolean {
  return filterOperationalMentions(body, parseHarnessCapabilityMentions(body)).some(
    (mention) =>
      mention.reuse !== undefined ||
      launchReusePolicy(parseLaunchConditions(body, mention.end, mention.start).tags) !== undefined,
  );
}

export function channelMessageDeliveryIntent(
  message: ChannelMessage,
): "work" | "context" {
  if (isStructuralContextMessage(message)) return "context";
  // The launch authority sends the selected Run (or targeted reused Instance)
  // its input separately. This applies to catch-up as well as live delivery:
  // reconnecting observers and unrelated live peers must not turn a committed
  // `@auto` or `@<harness>?` / `reuse:` summon into another assignment.
  if (parseAutoLaunchMentions(message.body).length > 0 || hasReuseHarnessSummon(message.body)) return "context";
  return "work";
}

/** The live Instance a delivery is framed for. */
type AgentDeliveryRecipient = {
  agentName: string;
  agentId?: string;
  instanceId?: string;
  channelInstanceId?: string;
};

/** The names a live Instance answers to, for the shared addressing rule. */
function addressable(recipient: AgentDeliveryRecipient): AddressableInstance {
  return { names: [recipient.agentName, recipient.agentId], ordinal: recipient.channelInstanceId };
}

/**
 * Resolve a committed message for one exact live Agent Instance.
 *
 * Unaddressed messages remain work for every live Instance. An exact Instance
 * assignment is context for its peers. Automation becomes work only
 * for the exact live `@agent:N` address it contains. Explicit `@agent:N`
 * addresses and `@all` broadcasts still wake their live recipients even when
 * the same message also summons a new bare harness or `@auto` launch.
 * Who wrote the message never matters: a person's and an Agent's are the same
 * delivery.
 */
export function agentChannelMessageDeliveryIntent(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): "work" | "context" {
  const target = connectorMessageWakeTarget(message);
  if (message.from.kind === "app" || target) {
    return target && (!target.instanceId || target.instanceId === recipient.instanceId) ? "work" : "context";
  }
  if (isStructuralContextMessage(message)) return "context";
  // Stop is a control-plane fact committed into the Channel for auditability.
  // The Machine Daemon receives the actual command through its fenced control
  // path; delivering the same text as work makes every live peer improvise a
  // natural-language acknowledgement instead of treating it as control.
  if (parseProductAgentStopCommand(message.body)) return "context";
  if (parseAgentInterruptCommand(message.body)) return "context";
  // `@agent:N /model …` is the same shape: the Hub executes the switch itself
  // and posts the receipt. Delivering the text as work makes the addressed
  // Instance burn a turn answering a command already being carried out.
  if (parseProductAgentControlCommands(message.body).length > 0) return "context";
  if (parseAgentGoalCommands(message.body).length > 0) return "context";
  if (extractCollaboratorDeclarationBlocks(message.body).length > 0 && stripCollaboratorDeclarationBlocks(message.body).trim().length === 0) return "context";
  // `@x:history` / `@x:undo` (and `/history` / `/undo`) are Hub-executed block
  // revision REPL commands whose receipts attach directly to the command block.
  if (parseBlockRevisionCommand(message.body)) return "context";
  // A reborn or handoff restarts or replaces its target, and carries the
  // message's request to the new Run itself. As work it would first spend a
  // turn on the Instance being stopped: one already out of usage reports its
  // limit again and hands itself off a second time.
  if (parseProductHandoffInstanceMentions(message.body).length > 0 ||
      parseProductRebornInstanceMentions(message.body).length > 0) return "context";
  const hasBroadcast = hasBroadcastMention(message.body);
  const addressed = hasExactInstanceMention(message.body) && !hasBroadcast;
  const metadata = message.metadata;
  const isScheduledAutomation = Boolean(
    metadata && typeof metadata === "object" &&
    (metadata as Record<string, unknown>).xmatrixProvenance === "scheduled_automation",
  );
  if (hasBroadcast && !isScheduledAutomation) return "work";
  if (addressed) {
    return addressesInstance(message.body, addressable(recipient)) ? "work" : "context";
  }
  if (channelMessageDeliveryIntent(message) === "context") return "context";
  if (!isScheduledAutomation) {
    const workTarget = workTargetInstanceIdOf(metadata);
    if (workTarget === WORK_TARGET_NONE) return "context";
    if (workTarget === WORK_TARGET_ALL_LIVE) return "work";
    if (workTarget !== undefined) {
      return recipient.instanceId === workTarget ? "work" : "context";
    }
    return "work";
  }
  return addressesInstance(message.body, addressable(recipient)) ? "work" : "context";
}

/**
 * Whether one live delivery reaches the recipient's active provider turn.
 *
 * Every work delivery does, whoever wrote it: whether it joins that turn or
 * cancels it is `agentChannelMessageMaySteer`'s call, and a runtime that
 * cannot join a turn holds a joinable message for the next one.
 */
export function agentChannelMessageRequestsInterrupt(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): boolean {
  return message.from.kind !== "app" && agentChannelMessageDeliveryIntent(message, recipient) === "work";
}

/**
 * Whether a delivery that reaches the active turn joins it instead of
 * cancelling it.
 *
 * An ordinary message steers: it joins the active turn at the next tool
 * boundary, so work already in flight is kept. Only a message that
 * @-addresses this Instance (its name, `name:N`, its Profile ID, or a broadcast
 * name) cancels the turn outright. The rule is the same for a person's message
 * and an Agent's.
 */
export function agentChannelMessageMaySteer(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): boolean {
  if (!agentChannelMessageRequestsInterrupt(message, recipient)) return false;
  return !messageAddressesRecipient(message.body, recipient);
}

/**
 * Whether an in-place edited block caught up during `join_channel` /
 * `replay_channel_history` should wake `recipient` as work (mirroring live
 * `editWakesAllLiveAgents` / `selectEditNotifyInstanceIds`).
 *
 * Crucially, this ignores `xmatrixWorkTargetInstanceId === "none"`, which may
 * have been stamped on block #1 before any Agent existed in the Channel (prior
 * to `xmatrix-summon:<id>` launching the first Agent).
 */
export function agentEditedMessageShouldWake(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
  mentionScopeBody?: string | null,
): boolean {
  const target = connectorMessageWakeTarget(message);
  if (message.from.kind === "app" || target) return false;
  if (
    message.editedBy?.kind === "agent" &&
    message.editedBy.instanceId &&
    recipient.instanceId &&
    message.editedBy.instanceId === recipient.instanceId
  ) {
    return false;
  }
  if (isStructuralContextMessage(message)) return false;
  if (parseProductAgentStopCommand(message.body)) return false;
  if (parseAgentInterruptCommand(message.body)) return false;
  if (parseProductAgentControlCommands(message.body).length > 0) return false;
  if (parseAgentGoalCommands(message.body).length > 0) return false;
  if (extractCollaboratorDeclarationBlocks(message.body).length > 0 &&
      stripCollaboratorDeclarationBlocks(message.body).trim().length === 0) return false;
  if (parseBlockRevisionCommand(message.body)) return false;
  if (parseProductHandoffInstanceMentions(message.body).length > 0 ||
      parseProductRebornInstanceMentions(message.body).length > 0) return false;
  const scopeBody = typeof mentionScopeBody === "string" ? mentionScopeBody : message.body;
  const metadata = message.metadata;
  const isScheduledAutomation = Boolean(
    metadata && typeof metadata === "object" &&
    (metadata as Record<string, unknown>).xmatrixProvenance === "scheduled_automation",
  );
  const hasBroadcast = hasBroadcastMention(scopeBody);
  if (hasBroadcast && !isScheduledAutomation) return true;
  const addressed = hasExactInstanceMention(scopeBody) && !hasBroadcast;
  if (addressed) {
    return addressesInstance(scopeBody, addressable(recipient));
  }
  if (isScheduledAutomation) {
    return addressesInstance(scopeBody, addressable(recipient));
  }
  return true;
}

export function agentEditedMessageMaySteer(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
  mentionScopeBody?: string | null,
): boolean {
  const scopeBody = typeof mentionScopeBody === "string" ? mentionScopeBody : message.body;
  return message.from.kind !== "app" && !messageAddressesRecipient(scopeBody, recipient);
}

export function messageAddressesRecipient(body: string, recipient: AgentDeliveryRecipient): boolean {
  if (addressesInstance(body, addressable(recipient))) return true;
  const names = [recipient.agentName?.trim() ?? "", recipient.agentId?.trim() ?? ""].filter(Boolean);
  const tokens = mentionAddressTokens([...names, ...MENTION_BROADCAST_NAMES]);
  return filterOperationalMentions(body, scanMentionAddresses(body, tokens)).some((match) =>
    // `@claude:2` is matched by the bare name too; it addresses another
    // Instance, which the exact check above would otherwise have caught.
    !/^[:：]\d/u.test(body.slice(match.start + 1 + match.token.length)));
}

export type ChannelMessageFrameInput = {
  channelId?: unknown;
  messageId?: unknown;
  sequence?: unknown;
  position?: unknown;
  parentMessageId?: unknown;
  afterMessageId?: unknown;
  entityVersion?: unknown;
  bodyHash?: unknown;
  from?: unknown;
  body?: unknown;
  sentAt?: unknown;
  replyToMessageId?: unknown;
  replyTo?: unknown;
  attachments?: unknown;
  appMentions?: unknown;
  metadata?: unknown;
  mentionReadStatuses?: unknown;
  reactions?: unknown;
  thread?: unknown;
  editedAt?: unknown;
  editedBy?: unknown;
  editStart?: unknown;
  previousBody?: unknown;
  movedAt?: unknown;
  movedBy?: unknown;
  recalledAt?: unknown;
  deletedAt?: unknown;
  recalledBy?: unknown;
  /** Read for the Hub's own judgments only; never forwarded as is. */
  annotations?: unknown;
};

function plainRecord(value: unknown): boolean {
  return protocolRecord(value) !== undefined;
}

function boundedId(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function presentArray(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0;
}

function normalizedThreadSummary(value: unknown): ChannelMessage["thread"] | undefined {
  if (!plainRecord(value)) return undefined;
  const input = value as Record<string, unknown>;
  const channelId = boundedId(input.channelId);
  const updatedAt = boundedId(input.updatedAt);
  const archivedAt = boundedId(input.archivedAt);
  const replyCount = Number(input.replyCount);
  if (!channelId || !updatedAt || !Number.isSafeInteger(replyCount) || replyCount < 0) return undefined;
  const replies = Array.isArray(input.replies) ? input.replies.flatMap((reply) => {
    if (!plainRecord(reply)) return [];
    const normalized = channelMessage({ ...(reply as Record<string, unknown>), thread: undefined });
    return normalized ? [normalized] : [];
  }).slice(0, 2) : [];
  return {
    channelId,
    updatedAt,
    replyCount,
    replies,
    ...(archivedAt ? { archivedAt } : {}),
  };
}

/**
 * Normalize one committed message into the shape every reader shares.
 *
 * Returns undefined when the message cannot be addressed — a delivery without
 * an id, body, sender, timestamp, or sequence is not a message anyone can act on.
 */
export function channelMessage(
  input: ChannelMessageFrameInput,
): ChannelMessage | undefined {
  const channelId = boundedId(input.channelId);
  const messageId = boundedId(input.messageId);
  const sentAt = boundedId(input.sentAt);
  const body = typeof input.body === "string" ? input.body : undefined;
  const sequenceValue = Number(input.sequence);
  const sequence = Number.isSafeInteger(sequenceValue) && sequenceValue >= 1
    ? sequenceValue
    : undefined;
  if (!channelId || !messageId || !sentAt || body === undefined || sequence === undefined ||
      !plainRecord(input.from)) {
    return undefined;
  }
  const position = boundedId(input.position);
  const parentMessageId = boundedId(input.parentMessageId);
  const afterMessageId = boundedId(input.afterMessageId);
  const replyToMessageId = boundedId(input.replyToMessageId);
  const editedAt = boundedId(input.editedAt);
  const movedAt = boundedId(input.movedAt);
  const recalledAt = boundedId(input.recalledAt);
  const deletedAt = boundedId(input.deletedAt);
  const previousBody =
    !recalledAt &&
    !deletedAt &&
    editedAt &&
    typeof input.previousBody === "string" &&
    input.previousBody !== body &&
    input.previousBody.length <= 16_384
      ? input.previousBody
      : undefined;
  const thread = normalizedThreadSummary(input.thread);
  // Only the Hub's own judgment crosses; other annotations stay out of frames.
  const questionnaireState = recalledAt ? undefined : questionnaireStateOf(input.annotations);
  const commandResult = recalledAt ? undefined : commandResultOf(input.annotations);
  return {
    messageId,
    channelId,
    sequence,
    ...(position ? { position } : {}),
    ...(parentMessageId ? { parentMessageId } : {}),
    ...(afterMessageId ? { afterMessageId } : {}),
    ...messagePublicationEvidence(input),
    ...(Number.isSafeInteger(input.entityVersion) && Number(input.entityVersion) > 0
      ? { entityVersion: Number(input.entityVersion) } : {}),
    from: input.from as ChannelMessage["from"],
    body,
    sentAt,
    ...(replyToMessageId ? { replyToMessageId } : {}),
    ...(plainRecord(input.replyTo)
      ? { replyTo: input.replyTo as ChannelMessage["replyTo"] }
      : {}),
    ...(presentArray(input.attachments)
      ? { attachments: input.attachments as ChannelMessage["attachments"] }
      : {}),
    ...(presentArray(input.appMentions)
      ? { appMentions: input.appMentions as ChannelMessage["appMentions"] }
      : {}),
    ...(plainRecord(input.metadata)
      ? { metadata: input.metadata as Record<string, unknown> }
      : {}),
    ...(presentArray(input.mentionReadStatuses)
      ? {
          mentionReadStatuses:
            input.mentionReadStatuses as ChannelMessage["mentionReadStatuses"],
        }
      : {}),
    // Post-commit state. A live delivery has none of it; a replayed or read
    // message carries whatever it has accumulated, through this same builder.
    ...(presentArray(input.reactions)
      ? { reactions: input.reactions as ChannelMessage["reactions"] }
      : {}),
    ...(thread ? { thread } : {}),
    ...(editedAt ? { editedAt } : {}),
    ...(editedAt && plainRecord(input.editedBy)
      ? { editedBy: input.editedBy as ChannelMessage["editedBy"] }
      : {}),
    ...(typeof input.editStart === "number" && Number.isSafeInteger(input.editStart)
      && input.editStart >= 0 && input.editStart <= body.length && input.editedAt && !input.recalledAt && !input.deletedAt
      ? { editStart: input.editStart } : {}),
    ...(previousBody !== undefined ? { previousBody } : {}),
    ...(movedAt ? { movedAt } : {}),
    ...(movedAt && plainRecord(input.movedBy)
      ? { movedBy: input.movedBy as ChannelMessage["movedBy"] }
      : {}),
    ...(recalledAt ? { recalledAt } : {}),
    ...(deletedAt ? { deletedAt } : {}),
    ...(recalledAt && plainRecord(input.recalledBy)
      ? { recalledBy: input.recalledBy as ChannelMessage["recalledBy"] }
      : {}),
    ...(questionnaireState ? { questionnaireState } : {}),
    ...(commandResult ? { commandResult } : {}),
  };
}
