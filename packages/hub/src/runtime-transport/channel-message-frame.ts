import {
  addedSummonTexts as mbtAddedSummonTexts,
  agentChannelMessageDeliveryIntent as mbtAgentChannelMessageDeliveryIntent,
  agentChannelMessageMaySteer as mbtAgentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt as mbtAgentChannelMessageRequestsInterrupt,
  agentEditedMessageMaySteer as mbtAgentEditedMessageMaySteer,
  agentEditedMessageShouldWake as mbtAgentEditedMessageShouldWake,
  canonicalEditWakeMentionScope as mbtCanonicalEditWakeMentionScope,
  channelMessageDeliveryIntent as mbtChannelMessageDeliveryIntent,
  effectiveEditMentionScope as mbtEffectiveEditMentionScope,
  isStructuralContextMessage as mbtIsStructuralContextMessage,
  normalizeChannelMessageFields,
  shouldResolveDefaultWorkTarget as mbtShouldResolveDefaultWorkTarget,
  workTargetInstanceIdOf as mbtWorkTargetInstanceIdOf,
  workTargetMetadataValue as mbtWorkTargetMetadataValue,
} from "#mbt/domain_policies";
import {
  CHANNEL_QUIET_MESSAGE_KIND,
  voiceHandoffOf,
  plainRecord as protocolRecord,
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
import { connectorMessageWakeTarget } from "../connector-message-delivery";
import { parseProductAgentStopCommand } from "../product-agent-intervention";
import { parseProductHandoffInstanceMentions, parseProductRebornInstanceMentions } from "../product-agent-mention";
import { parseProductAgentControlCommands } from "../product-agent-model-effort";

/** Hub-stamped metadata key naming the work target for an unaddressed Channel
 *  message: a single Instance ID, {@link WORK_TARGET_ALL_LIVE} when every live
 *  Instance wakes, or {@link WORK_TARGET_NONE} when zero Agents wake.
 *  Stripped from untrusted caller metadata and never re-decided on edit. */
export const WORK_TARGET_INSTANCE_KEY = "xmatrixWorkTargetInstanceId";
/** @testonly */
export const WORK_TARGET_ALL_LIVE = "all_live";
/** @testonly */
export const WORK_TARGET_NONE = "none";

export function workTargetMetadataValue(
  workTarget: { mode: string; targetInstanceId: string | null },
): string {
  return mbtWorkTargetMetadataValue(workTarget.mode, workTarget.targetInstanceId ?? undefined);
}

export function workTargetInstanceIdOf(metadata: unknown): string | undefined {
  const record = protocolRecord(metadata);
  const raw = record?.[WORK_TARGET_INSTANCE_KEY];
  return mbtWorkTargetInstanceIdOf(typeof raw === "string" ? raw : undefined);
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

function operationalExactMentionTokens(body: string): string[] {
  if (!body) return [];
  const raw = [...body.matchAll(existingInstanceMentionScanner())].map((match) => {
    const token = match[1]!;
    const start = match.index! + match[0].length - token.length - 1;
    return { start, end: start + token.length + 1, token: token.trim().toLowerCase() };
  });
  return filterOperationalMentions(body, raw).map((m) => m.token);
}

export function hasExactInstanceMention(body: string): boolean {
  return operationalExactMentionTokens(body).length > 0;
}

export function hasBroadcastMention(body: string): boolean {
  return filterOperationalMentions(body, scanMentionAddresses(body,
    mentionAddressTokens(MENTION_BROADCAST_NAMES))).length > 0;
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
  const from = protocolRecord(edited.from);
  const authorKind = typeof from?.kind === "string" ? from.kind : undefined;
  const res = mbtEffectiveEditMentionScope(
    nextBody,
    previousBody !== undefined,
    previousBody !== undefined ? hasBroadcastMention(previousBody) : false,
    hasBroadcastMention(nextBody),
    previousBody !== undefined ? operationalExactMentionTokens(previousBody) : [],
    operationalExactMentionTokens(nextBody),
    authorKind,
  );
  return {
    body: res.body,
    hasBroadcast: res.hasBroadcast,
    hasExact: res.hasExact,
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
  return mbtCanonicalEditWakeMentionScope(
    scope.hasBroadcast,
    scope.hasExact,
    scope.hasExact ? operationalExactMentionTokens(scope.body) : [],
  );
}

function extractSummonPhrases(body: string): string[] {
  return summonMentions(body).map((mention) =>
    body.slice(mention.start, selectionLaunchConditions(body, mention).end),
  );
}

/**
 * Returns operational new-instance summon phrases (`@harness`, `@auto`,
 * `@harness machine:...`, etc.) that were newly added by an edit from
 * `previousBody` to `nextBody`.
 */
export function addedSummonTexts(previousBody: string, nextBody: string): string[] {
  return mbtAddedSummonTexts(extractSummonPhrases(previousBody), extractSummonPhrases(nextBody));
}

function isControlPlaneCommandBody(body: string): boolean {
  return Boolean(
    parseProductAgentStopCommand(body) ||
    parseAgentInterruptCommand(body) ||
    parseProductAgentControlCommands(body).length > 0 ||
    parseAgentGoalCommands(body).length > 0 ||
    (extractCollaboratorDeclarationBlocks(body).length > 0 &&
      stripCollaboratorDeclarationBlocks(body).trim().length === 0) ||
    parseBlockRevisionCommand(body) ||
    parseProductHandoffInstanceMentions(body).length > 0 ||
    parseProductRebornInstanceMentions(body).length > 0,
  );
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
  const metadata = input.metadata;
  return mbtShouldResolveDefaultWorkTarget({
    hasContainerKind: input.containerKind !== undefined,
    containerKind: input.containerKind ?? "",
    senderKind: input.senderKind,
    messageKind: input.messageKind,
    isQuietWithVoiceHandoff: input.messageKind === CHANNEL_QUIET_MESSAGE_KIND && Boolean(voiceHandoffOf(metadata)),
    messageId: input.messageId,
    isAgentContext: isAgentContextMessage(metadata),
    hasConnectorResultVisibility: metadata?.xmatrixConnectorResultVisibility !== undefined,
    isScheduledAutomation: metadata?.xmatrixProvenance === "scheduled_automation",
    hasCrossChannelReplyRelay: Boolean(crossChannelReplyRelay(metadata)),
    hasConnectorWakeTarget: Boolean(connectorMessageWakeTarget({ from: { kind: input.senderKind }, metadata })),
    hasAutoLaunch: parseAutoLaunchMentions(input.body).length > 0,
    hasStopCommand: Boolean(parseProductAgentStopCommand(input.body)),
    hasInterruptCommand: Boolean(parseAgentInterruptCommand(input.body)),
    hasControlCommands: parseProductAgentControlCommands(input.body).length > 0,
    hasGoalCommands: parseAgentGoalCommands(input.body).length > 0,
    isOnlyCollaboratorDecl: extractCollaboratorDeclarationBlocks(input.body).length > 0 &&
      stripCollaboratorDeclarationBlocks(input.body).trim().length === 0,
    hasBlockRevisionCommand: Boolean(parseBlockRevisionCommand(input.body)),
    hasHandoffOrReborn: parseProductHandoffInstanceMentions(input.body).length > 0 ||
      parseProductRebornInstanceMentions(input.body).length > 0,
    hasBroadcast: hasBroadcastMention(input.body),
    hasExact: hasExactInstanceMention(input.body),
    hasHarnessCapability: filterOperationalMentions(input.body, parseHarnessCapabilityMentions(input.body)).length > 0,
  });
}

function isStructuralContextMessage(message: ChannelMessage): boolean {
  const containerKind = (message as ChannelMessage & { containerKind?: unknown }).containerKind;
  const meta = protocolRecord(message.metadata);
  return mbtIsStructuralContextMessage(
    containerKind !== undefined,
    typeof containerKind === "string" ? containerKind : "",
    typeof message.messageId === "string" ? message.messageId : "",
    meta?.xmatrixConnectorResultVisibility !== undefined,
    isAgentContextMessage(message.metadata),
  );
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
  return mbtChannelMessageDeliveryIntent(
    isStructuralContextMessage(message),
    parseAutoLaunchMentions(message.body).length > 0,
    hasReuseHarnessSummon(message.body),
  ) as "work" | "context";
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
 */
export function agentChannelMessageDeliveryIntent(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): "work" | "context" {
  const target = connectorMessageWakeTarget(message);
  const meta = protocolRecord(message.metadata);
  return mbtAgentChannelMessageDeliveryIntent({
    senderKind: message.from.kind,
    hasConnectorWakeTarget: Boolean(target),
    connectorWakeTargetInstanceId: target ? target.instanceId : undefined,
    recipientInstanceId: recipient.instanceId,
    isStructuralContext: isStructuralContextMessage(message),
    isControlPlaneCommand: isControlPlaneCommandBody(message.body),
    hasBroadcast: hasBroadcastMention(message.body),
    hasExact: hasExactInstanceMention(message.body),
    isScheduledAutomation: meta?.xmatrixProvenance === "scheduled_automation",
    addressesRecipient: addressesInstance(message.body, addressable(recipient)),
    channelIntentIsContext: channelMessageDeliveryIntent(message) === "context",
    workTarget: workTargetInstanceIdOf(message.metadata),
  }) as "work" | "context";
}

/**
 * Whether one live delivery reaches the recipient's active provider turn.
 */
export function agentChannelMessageRequestsInterrupt(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): boolean {
  return mbtAgentChannelMessageRequestsInterrupt(
    message.from.kind,
    agentChannelMessageDeliveryIntent(message, recipient),
  );
}

/**
 * Whether a delivery that reaches the active turn joins it instead of
 * cancelling it.
 */
export function agentChannelMessageMaySteer(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
): boolean {
  return mbtAgentChannelMessageMaySteer(
    agentChannelMessageRequestsInterrupt(message, recipient),
    messageAddressesRecipient(message.body, recipient),
  );
}

/**
 * Whether an in-place edited block caught up during `join_channel` /
 * `replay_channel_history` should wake `recipient` as work (mirroring live
 * `planDocumentWork`).
 */
export function agentEditedMessageShouldWake(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
  mentionScopeBody?: string | null,
): boolean {
  const target = connectorMessageWakeTarget(message);
  const scopeBody = typeof mentionScopeBody === "string" ? mentionScopeBody : message.body;
  const meta = protocolRecord(message.metadata);
  return mbtAgentEditedMessageShouldWake({
    senderKind: message.from.kind,
    hasConnectorWakeTarget: Boolean(target),
    editedByKind: message.editedBy?.kind,
    editedByInstanceId: message.editedBy?.instanceId,
    recipientInstanceId: recipient.instanceId,
    isStructuralContext: isStructuralContextMessage(message),
    isControlPlaneCommand: isControlPlaneCommandBody(message.body),
    isScheduledAutomation: meta?.xmatrixProvenance === "scheduled_automation",
    scopeHasBroadcast: hasBroadcastMention(scopeBody),
    scopeHasExact: hasExactInstanceMention(scopeBody),
    scopeAddressesRecipient: addressesInstance(scopeBody, addressable(recipient)),
  });
}

export function agentEditedMessageMaySteer(
  message: ChannelMessage,
  recipient: AgentDeliveryRecipient,
  mentionScopeBody?: string | null,
): boolean {
  const scopeBody = typeof mentionScopeBody === "string" ? mentionScopeBody : message.body;
  return mbtAgentEditedMessageMaySteer(
    message.from.kind,
    messageAddressesRecipient(scopeBody, recipient),
  );
}

export function messageAddressesRecipient(body: string, recipient: AgentDeliveryRecipient): boolean {
  if (addressesInstance(body, addressable(recipient))) return true;
  const names = [recipient.agentName?.trim() ?? "", recipient.agentId?.trim() ?? ""].filter(Boolean);
  const tokens = mentionAddressTokens([...names, ...MENTION_BROADCAST_NAMES]);
  return filterOperationalMentions(body, scanMentionAddresses(body, tokens)).some((match) =>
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
  const body = typeof input.body === "string" ? input.body : undefined;
  const sequenceValue = Number(input.sequence);
  const evValue = Number(input.entityVersion);
  const fields = normalizeChannelMessageFields({
    channelId: typeof input.channelId === "string" ? input.channelId : undefined,
    messageId: typeof input.messageId === "string" ? input.messageId : undefined,
    sentAt: typeof input.sentAt === "string" ? input.sentAt : undefined,
    hasBody: body !== undefined,
    bodyLength: body?.length ?? 0,
    hasSequence: true,
    sequence: sequenceValue,
    hasFrom: plainRecord(input.from),
    position: typeof input.position === "string" ? input.position : undefined,
    parentMessageId: typeof input.parentMessageId === "string" ? input.parentMessageId : undefined,
    afterMessageId: typeof input.afterMessageId === "string" ? input.afterMessageId : undefined,
    replyToMessageId: typeof input.replyToMessageId === "string" ? input.replyToMessageId : undefined,
    hasEntityVersion: Number.isSafeInteger(input.entityVersion),
    entityVersion: Number.isSafeInteger(input.entityVersion) ? evValue : 0,
    editedAt: typeof input.editedAt === "string" ? input.editedAt : undefined,
    hasPreviousBody: typeof input.previousBody === "string",
    previousBodySameAsBody: input.previousBody === body,
    previousBodyLength: typeof input.previousBody === "string" ? input.previousBody.length : 0,
    hasEditStart: typeof input.editStart === "number" && Boolean(input.editedAt) && !input.recalledAt && !input.deletedAt,
    editStart: typeof input.editStart === "number" ? input.editStart : -1,
    movedAt: typeof input.movedAt === "string" ? input.movedAt : undefined,
    recalledAt: typeof input.recalledAt === "string" ? input.recalledAt : undefined,
    deletedAt: typeof input.deletedAt === "string" ? input.deletedAt : undefined,
  });
  if (!fields || body === undefined) return undefined;
  const thread = normalizedThreadSummary(input.thread);
  const questionnaireState = fields.recalledAt ? undefined : questionnaireStateOf(input.annotations);
  const commandResult = fields.recalledAt ? undefined : commandResultOf(input.annotations);
  return {
    messageId: fields.messageId,
    channelId: fields.channelId,
    sequence: fields.sequence,
    ...(fields.position ? { position: fields.position } : {}),
    ...(fields.parentMessageId ? { parentMessageId: fields.parentMessageId } : {}),
    ...(fields.afterMessageId ? { afterMessageId: fields.afterMessageId } : {}),
    ...messagePublicationEvidence(input),
    ...(fields.hasEntityVersion ? { entityVersion: fields.entityVersion } : {}),
    from: input.from as ChannelMessage["from"],
    body,
    sentAt: fields.sentAt,
    ...(fields.replyToMessageId ? { replyToMessageId: fields.replyToMessageId } : {}),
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
    ...(presentArray(input.reactions)
      ? { reactions: input.reactions as ChannelMessage["reactions"] }
      : {}),
    ...(thread ? { thread } : {}),
    ...(fields.editedAt ? { editedAt: fields.editedAt } : {}),
    ...(fields.editedAt && plainRecord(input.editedBy)
      ? { editedBy: input.editedBy as ChannelMessage["editedBy"] }
      : {}),
    ...(fields.hasValidEditStart ? { editStart: fields.editStart } : {}),
    ...(fields.keepPreviousBody ? { previousBody: input.previousBody as string } : {}),
    ...(fields.movedAt ? { movedAt: fields.movedAt } : {}),
    ...(fields.movedAt && plainRecord(input.movedBy)
      ? { movedBy: input.movedBy as ChannelMessage["movedBy"] }
      : {}),
    ...(fields.recalledAt ? { recalledAt: fields.recalledAt } : {}),
    ...(fields.deletedAt ? { deletedAt: fields.deletedAt } : {}),
    ...(fields.recalledAt && plainRecord(input.recalledBy)
      ? { recalledBy: input.recalledBy as ChannelMessage["recalledBy"] }
      : {}),
    ...(questionnaireState ? { questionnaireState } : {}),
    ...(commandResult ? { commandResult } : {}),
  };
}
