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
  MENTION_BROADCAST_NAMES,
  addressesInstance,
  commandResultOf,
  crossChannelReplyRelay,
  existingInstanceMentionScanner,
  extractCollaboratorDeclarationBlocks,
  filterOperationalMentions,
  isAgentContextMessage,
  launchReusePolicy,
  mentionAddressTokens,
  messagePublicationEvidence,
  parseAgentGoalCommands,
  parseAgentInterruptCommand,
  parseAutoLaunchMentions,
  parseBlockRevisionCommand,
  parseHarnessCapabilityMentions,
  parseLaunchConditions,
  plainRecord as protocolRecord,
  questionnaireStateOf,
  scanMentionAddresses,
  selectionLaunchConditions,
  stripCollaboratorDeclarationBlocks,
  summonMentions,
  voiceHandoffOf,
  type AddressableInstance,
  type ChannelMessage,
} from "@xmatrix/protocol";
import { connectorMessageWakeTarget } from "../connector-message-delivery";
import { parseProductAgentStopCommand } from "../product-agent-intervention";
import { parseProductHandoffInstanceMentions, parseProductRebornInstanceMentions } from "../product-agent-mention";
import { parseProductAgentControlCommands } from "../product-agent-model-effort";

export const WORK_TARGET_INSTANCE_KEY = "xmatrixWorkTargetInstanceId";
/** @testonly */
export const WORK_TARGET_ALL_LIVE = "all_live";
/** @testonly */
export const WORK_TARGET_NONE = "none";

export function workTargetMetadataValue(workTarget: { mode: string; targetInstanceId: string | null }): string {
  return mbtWorkTargetMetadataValue(workTarget.mode, workTarget.targetInstanceId ?? undefined);
}

export function workTargetInstanceIdOf(metadata: unknown): string | undefined {
  const raw = protocolRecord(metadata)?.[WORK_TARGET_INSTANCE_KEY];
  return mbtWorkTargetInstanceIdOf(typeof raw === "string" ? raw : undefined);
}

export function stripCallerWorkTargetMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!metadata || !Object.prototype.hasOwnProperty.call(metadata, WORK_TARGET_INSTANCE_KEY)) return metadata;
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
  return filterOperationalMentions(body, scanMentionAddresses(body, mentionAddressTokens(MENTION_BROADCAST_NAMES))).length > 0;
}

export function effectiveEditMentionScope(
  edited: Record<string, unknown>,
  previousBody?: string,
): { readonly body: string; readonly hasBroadcast: boolean; readonly hasExact: boolean } {
  const nextBody = typeof edited.body === "string" ? edited.body : "";
  const from = protocolRecord(edited.from);
  const res = mbtEffectiveEditMentionScope(
    nextBody,
    previousBody !== undefined,
    previousBody !== undefined ? hasBroadcastMention(previousBody) : false,
    hasBroadcastMention(nextBody),
    previousBody !== undefined ? operationalExactMentionTokens(previousBody) : [],
    operationalExactMentionTokens(nextBody),
    typeof from?.kind === "string" ? from.kind : undefined,
  );
  return { body: res.body, hasBroadcast: res.hasBroadcast, hasExact: res.hasExact };
}

export function canonicalEditWakeMentionScope(
  scope: { readonly body: string; readonly hasBroadcast: boolean; readonly hasExact: boolean },
): string {
  return mbtCanonicalEditWakeMentionScope(
    scope.hasBroadcast,
    scope.hasExact,
    scope.hasExact ? operationalExactMentionTokens(scope.body) : [],
  );
}

export function extractSummonPhrases(body: string): string[] {
  return summonMentions(body).map((mention) => body.slice(mention.start, selectionLaunchConditions(body, mention).end));
}

export function survivingSummonTexts(attempted: readonly string[], latest: readonly string[]): string[] {
  const remaining = new Map<string, number>();
  for (const phrase of latest) {
    const key = phrase.trim().toLowerCase();
    if (key) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  const surviving: string[] = [];
  for (const phrase of attempted) {
    const key = phrase.trim().toLowerCase();
    const count = remaining.get(key) ?? 0;
    if (count > 0) {
      remaining.set(key, count - 1);
      surviving.push(phrase);
    }
  }
  return surviving;
}

export function addedSummonTexts(previousBody: string, nextBody: string): string[] {
  return mbtAddedSummonTexts(extractSummonPhrases(previousBody), extractSummonPhrases(nextBody));
}

function controlPlaneFlags(body: string) {
  return {
    hasStopCommand: Boolean(parseProductAgentStopCommand(body)),
    hasInterruptCommand: Boolean(parseAgentInterruptCommand(body)),
    hasControlCommands: parseProductAgentControlCommands(body).length > 0,
    hasGoalCommands: parseAgentGoalCommands(body).length > 0,
    isOnlyCollaboratorDecl: extractCollaboratorDeclarationBlocks(body).length > 0 &&
      stripCollaboratorDeclarationBlocks(body).trim().length === 0,
    hasBlockRevisionCommand: Boolean(parseBlockRevisionCommand(body)),
    hasHandoffOrReborn: parseProductHandoffInstanceMentions(body).length > 0 ||
      parseProductRebornInstanceMentions(body).length > 0,
  };
}

function isControlPlaneCommandBody(body: string): boolean {
  return Object.values(controlPlaneFlags(body)).some(Boolean);
}

export function shouldResolveDefaultWorkTarget(input: {
  body: string;
  messageId: string;
  messageKind: string;
  senderKind: string;
  containerKind?: string;
  metadata?: Record<string, unknown>;
}): boolean {
  const { metadata } = input;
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
    ...controlPlaneFlags(input.body),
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
    (mention) => mention.reuse !== undefined || launchReusePolicy(parseLaunchConditions(body, mention.end, mention.start).tags) !== undefined,
  );
}

export function channelMessageDeliveryIntent(message: ChannelMessage): "work" | "context" {
  return mbtChannelMessageDeliveryIntent(
    isStructuralContextMessage(message),
    parseAutoLaunchMentions(message.body).length > 0,
    hasReuseHarnessSummon(message.body),
  ) as "work" | "context";
}

type AgentDeliveryRecipient = {
  agentName: string;
  agentId?: string;
  instanceId?: string;
  channelInstanceId?: string;
};

function addressable(recipient: AgentDeliveryRecipient): AddressableInstance {
  return { names: [recipient.agentName, recipient.agentId], ordinal: recipient.channelInstanceId };
}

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

export function agentChannelMessageRequestsInterrupt(message: ChannelMessage, recipient: AgentDeliveryRecipient): boolean {
  return mbtAgentChannelMessageRequestsInterrupt(message.from.kind, agentChannelMessageDeliveryIntent(message, recipient));
}

export function agentChannelMessageMaySteer(message: ChannelMessage, recipient: AgentDeliveryRecipient): boolean {
  return mbtAgentChannelMessageMaySteer(
    agentChannelMessageRequestsInterrupt(message, recipient),
    messageAddressesRecipient(message.body, recipient),
  );
}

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
  return mbtAgentEditedMessageMaySteer(
    message.from.kind,
    messageAddressesRecipient(typeof mentionScopeBody === "string" ? mentionScopeBody : message.body, recipient),
  );
}

export function messageAddressesRecipient(body: string, recipient: AgentDeliveryRecipient): boolean {
  if (addressesInstance(body, addressable(recipient))) return true;
  const names = [recipient.agentName?.trim() ?? "", recipient.agentId?.trim() ?? ""].filter(Boolean);
  const tokens = mentionAddressTokens([...names, ...MENTION_BROADCAST_NAMES]);
  return filterOperationalMentions(body, scanMentionAddresses(body, tokens)).some(
    (match) => !/^[:：]\d/u.test(body.slice(match.start + 1 + match.token.length)),
  );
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
  paragraphCoauthors?: unknown;
  editStart?: unknown;
  previousBody?: unknown;
  movedAt?: unknown;
  movedBy?: unknown;
  recalledAt?: unknown;
  deletedAt?: unknown;
  recalledBy?: unknown;
  annotations?: unknown;
};

const plainRecord = (value: unknown) => protocolRecord(value) !== undefined;
const boundedId = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const presentArray = (value: unknown) => Array.isArray(value) && value.length > 0;

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function normalizedThreadSummary(value: unknown): ChannelMessage["thread"] | undefined {
  const input = protocolRecord(value);
  if (!input) return undefined;
  const channelId = boundedId(input.channelId);
  const updatedAt = boundedId(input.updatedAt);
  const archivedAt = boundedId(input.archivedAt);
  const replyCount = Number(input.replyCount);
  if (!channelId || !updatedAt || !Number.isSafeInteger(replyCount) || replyCount < 0) return undefined;
  const replies = Array.isArray(input.replies)
    ? input.replies.flatMap((reply) => {
        const rec = protocolRecord(reply);
        const normalized = rec ? channelMessage({ ...rec, thread: undefined }) : undefined;
        return normalized ? [normalized] : [];
      }).slice(0, 2)
    : [];
  return { channelId, updatedAt, replyCount, replies, ...(archivedAt ? { archivedAt } : {}) };
}

export function channelMessage(input: ChannelMessageFrameInput): ChannelMessage | undefined {
  const body = typeof input.body === "string" ? input.body : undefined;
  const fields = normalizeChannelMessageFields({
    channelId: typeof input.channelId === "string" ? input.channelId : undefined,
    messageId: typeof input.messageId === "string" ? input.messageId : undefined,
    sentAt: typeof input.sentAt === "string" ? input.sentAt : undefined,
    hasBody: body !== undefined,
    bodyLength: body?.length ?? 0,
    hasSequence: true,
    sequence: Number(input.sequence),
    hasFrom: plainRecord(input.from),
    position: typeof input.position === "string" ? input.position : undefined,
    parentMessageId: typeof input.parentMessageId === "string" ? input.parentMessageId : undefined,
    afterMessageId: typeof input.afterMessageId === "string" ? input.afterMessageId : undefined,
    replyToMessageId: typeof input.replyToMessageId === "string" ? input.replyToMessageId : undefined,
    hasEntityVersion: Number.isSafeInteger(input.entityVersion),
    entityVersion: Number.isSafeInteger(input.entityVersion) ? Number(input.entityVersion) : 0,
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
  return stripUndefined({
    messageId: fields.messageId,
    channelId: fields.channelId,
    sequence: fields.sequence,
    position: fields.position || undefined,
    parentMessageId: fields.parentMessageId || undefined,
    afterMessageId: fields.afterMessageId || undefined,
    ...messagePublicationEvidence(input),
    entityVersion: fields.hasEntityVersion ? fields.entityVersion : undefined,
    from: input.from as ChannelMessage["from"],
    body,
    sentAt: fields.sentAt,
    replyToMessageId: fields.replyToMessageId || undefined,
    replyTo: plainRecord(input.replyTo) ? (input.replyTo as ChannelMessage["replyTo"]) : undefined,
    attachments: presentArray(input.attachments) ? (input.attachments as ChannelMessage["attachments"]) : undefined,
    appMentions: presentArray(input.appMentions) ? (input.appMentions as ChannelMessage["appMentions"]) : undefined,
    metadata: plainRecord(input.metadata) ? (input.metadata as Record<string, unknown>) : undefined,
    mentionReadStatuses: presentArray(input.mentionReadStatuses)
      ? (input.mentionReadStatuses as ChannelMessage["mentionReadStatuses"])
      : undefined,
    reactions: presentArray(input.reactions) ? (input.reactions as ChannelMessage["reactions"]) : undefined,
    thread: normalizedThreadSummary(input.thread),
    editedAt: fields.editedAt || undefined,
    editedBy: fields.editedAt && plainRecord(input.editedBy) ? (input.editedBy as ChannelMessage["editedBy"]) : undefined,
    paragraphCoauthors: fields.editedAt && !fields.deletedAt && !fields.recalledAt && presentArray(input.paragraphCoauthors)
      ? input.paragraphCoauthors as ChannelMessage["paragraphCoauthors"] : undefined,
    editStart: fields.hasValidEditStart ? fields.editStart : undefined,
    previousBody: fields.keepPreviousBody ? (input.previousBody as string) : undefined,
    movedAt: fields.movedAt || undefined,
    movedBy: fields.movedAt && plainRecord(input.movedBy) ? (input.movedBy as ChannelMessage["movedBy"]) : undefined,
    recalledAt: fields.recalledAt || undefined,
    deletedAt: fields.deletedAt || undefined,
    recalledBy: fields.recalledAt && plainRecord(input.recalledBy) ? (input.recalledBy as ChannelMessage["recalledBy"]) : undefined,
    questionnaireState: fields.recalledAt ? undefined : questionnaireStateOf(input.annotations),
    commandResult: fields.recalledAt ? undefined : commandResultOf(input.annotations),
  }) as ChannelMessage;
}
