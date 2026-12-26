"use client";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  CHANNEL_MEDIA_OWNER_KIND,
  WEB_PROXY_ROUTES,
  agentInstanceMemberPresence,
  agentProblemOf,
  attachmentKind,
  channelMediaRefId,
  channelPresenceInstances,
  channelVisibilityScope,
  crossChannelReplyRelay,
  detailsErrorCodeText,
  digestCanonicalCloneCborV1,
  faceOfSender,
  inferClientReleaseChannel,
  isDocumentBlockRecord,
  isUnlistedParameterTag,
  mediaTypeForName,
  mediaTypeOf,
  normalizeClientPlatform,
  parseLlmQuotaAccount,
  parseQuotaObservedAt,
  presenceInstanceId,
  resolveBlockPlacementInMemory,
  statusTagIcon,
  toDetailsErrorCode,
  type AgentGoalStatus,
  type AgentInvocationSelections,
  type ChannelAttachment,
  type ChannelMessage,
  type ChannelSnapshot,
  type ClientPlatform,
  type ClientReleaseChannel,
  type FaceOf,
  type LiveChannel,
  type MessageSender,
  type ObservabilityEvent,
  type SerializedAgent,
  type SerializedAgentInstance,
  type SerializedAgentLaunch,
  type SerializedSpace,
  type StatusTagIcon,
} from "@xmatrix/protocol";
import {
  AlertTriangle,
  AtSign,
  Cpu,
  FolderOpen,
  Gauge,
  KeyRound,
  Monitor,
  Pin,
  UserRound,
  Zap,
} from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { agentTraceInstanceIds } from "@/components/dashboard/agent-trace-target";
import { compareHistoryOrder, filterHistoryForChannel } from "@/components/dashboard/channel-history";
import { Face } from "@/components/dashboard/face";
import { parseAppMentions } from "@/components/dashboard/mention-complete";
import { normalizeMessageBodyForDisplay } from "@/components/dashboard/message-text";
import { secretRequestMetadata } from "@/components/dashboard/secret-request-card";
import { runIdempotentMutationFetchWithRetry } from "@/components/dashboard/workspace-refresh-policy";
import { RepoOcticon } from "@/components/ui/octicons";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { requireAcceptedAppCompatibilityIdentity } from "@/lib/app-client-compatibility";
import type { DesktopBridge, DesktopContext } from "@/lib/desktop/bridge";
import { mobilePlatform } from "@/lib/mobile-power";
import { XMatrixApiError, xmatrixRawResponse } from "@/lib/query/api-client";
import {
  commitBlobRef,
  commitMessageAttachmentRefs,
  prepareMessageAttachmentUpload,
} from "@/lib/relay-v2/message-attachment-upload-client";
import { MessageSendDeadlineError, performBoundedMessageAppend } from "@/lib/relay-v2/message-send-deadline";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { hasVisibleTipRect, isPointInTipBridge } from "./anchored-tip-geometry";
import { isValidChannelMessage, isValidMessageSender } from "./channel-message-shape";
import { foldCommandNotices } from "./command-notices";
import { currentHumanDisplayName } from "./human-profile-summary";
import { documentFileReference } from "./inline-attachments";
import { useOpenMachine } from "./machine-link";
import { meterTone, type MachineGlanceReading } from "./machine-load";
import { MachineLoadGlanceBars } from "./machine-load-panel";
import { messageLinkOrigin } from "./message-link-origin";
import { formatFileSize } from "./message-media-frame";
import { matchClaimableOutgoing } from "./outgoing-message-claim";
import { TAG_SHAPE_CLASS, Tag, UsageMeterFill } from "./status-tag";
import { threadReplyPreviews } from "./thread-reply-preview";
import { formatLocalClock } from "./time-display";
import { prepareVideoAttachmentFile } from "./video-attachment-compression";
import { AGENT_SPAWN_HANDOFF_GRACE_MS, AGENT_SPAWN_PENDING_MAX_AGE_MS } from "./workspace-shell-constants";
import type { StatusChip } from "./workspace-shell-domain-types";
import {
  agentInstanceUsageLimit,
  attentionSummaryFromEvent,
  formatPercent,
  formatQuotaResetAt,
  metadataString,
} from "./workspace-shell-formatters";
import type {
  ChannelHistoryCacheEntry,
  LlmQuotaUsage,
  LlmUsage,
  OutgoingMessage,
} from "./workspace-shell-helpers";
import { eventMetadataString, timestampMs } from "./workspace-shell-helpers-extra";
import {
  agentInstanceDisplayName,
  isXMatrixSystemNoticeMessage,
  messageAttachmentBindings,
  messageProvenance,
  messageRichMetadata,
  replyPreviewSequence,
  shortId,
  systemNoticeTone,
  timelineItemId,
  type AgentTraceTarget,
  type AgentWorkItem,
  type ChannelAgentAvatarItem,
  type ComposerChannelAttachment,
  type ThreadReplyParticipant,
  type TimelineItem,
} from "./workspace-shell-message-model";
import {
  channelMembersByPresence,
  isChannelResidentPresence,
  isOlderThan,
  latestAgentWorkEvent,
  memberPresence,
  presenceDisplayStatus,
  presenceStatusLabel,
  type PresentedChannelMemberPresence as ChannelMemberPresence,
} from "./workspace-shell-presence";

export { compressImageSourceToJpegBlob, loadImage, canvasToBlob } from "./image-canvas";
export { isValidChannelMessage, isValidMessageSender };
export {
  agentInstanceDisplayStatus,
  agentInstancePresenceLabel,
  agentTraceEventPhase,
  channelMembersByPresence,
  isAgentLlmTraceEvent,
  isAgentSpawnEvent,
  isAgentTraceEvent,
  isLlmTraceEvent,
  isOlderThan,
  isOnlinePresence,
  latestAgentWorkEvent,
  memberPresence,
  presenceStatusLabel,
  relativeTime,
} from "./workspace-shell-presence";
export { eventMetadataString } from "./workspace-shell-helpers-extra";
export { formatFileSize };
export { decodePathSegment } from "./workspace-shell-path";
export { shortId } from "./workspace-shell-message-model";
export type { StatusChip } from "./workspace-shell-domain-types";
export { formatCompactNumber } from "./workspace-shell-formatters";

/** A Markdown file by its stated type or its name: browsers often state none, or plain text, for `.md`. */
export function isMarkdownAttachmentFile(file: File): boolean {
  return attachmentKind(file.type) === "markdown" || mediaTypeForName(file.name) === "text/markdown";
}

export function attachmentMimeTypeForFile(file: File): string {
  return isMarkdownAttachmentFile(file) ? "text/markdown" : mediaTypeOf(file.type, file.name);
}

export function channelAttachmentKindForFile(file: File): ChannelAttachment["kind"] {
  return isMarkdownAttachmentFile(file) ? "markdown" : attachmentKind(file.type, file.name);
}

/** Every human message, including a thread reply, owns its attachments through one immutable ref transaction. */
export async function appendChannelMessageWithAttachments(input: {
  token: string;
  channel: Pick<ChannelSnapshot, "id" | "mode" | "spaceId">;
  clientMessageId: string;
  body: string;
  attachments: readonly ChannelAttachment[];
  replyToMessageId?: string;
  afterMessageId?: string;
  underMessageId?: string;
  appMentions: ReturnType<typeof parseAppMentions>;
  invocationSelections?: AgentInvocationSelections;
  launch?: boolean;
  metadata?: Record<string, unknown>;
  deadlineMs?: number;
}): Promise<{
  message?: unknown;
  channel?: ChannelSnapshot;
  appConnectorResultChannels?: ChannelSnapshot[];
}> {
  if (input.invocationSelections && input.invocationSelections.sourceBodyHash !== await digestCanonicalCloneCborV1(input.body)) {
    throw new Error("Agent selection does not match the block text");
  }
  const attachmentBindings = messageAttachmentBindings(input.attachments);
  const committedAttachments = attachmentBindings.length > 0 ? await commitMessageAttachmentRefs({
    token: input.token,
    messageId: input.clientMessageId,
    visibilityScopeId: channelVisibilityScope({ mode: input.channel.mode, channelId: input.channel.id, spaceId: input.channel.spaceId }),
    attachments: attachmentBindings,
  }) : [];
  const requestBody = JSON.stringify({
    body: input.body,
    clientMessageId: input.clientMessageId,
    replyToMessageId: input.replyToMessageId,
    ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
    ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
    appMentions: input.appMentions.length > 0 ? input.appMentions : undefined,
    invocationSelections: input.invocationSelections,
    metadata: input.metadata,
    launch: input.launch ?? true,
    attachments: committedAttachments.length > 0 ? committedAttachments : undefined,
  });
  const outcome = await performBoundedMessageAppend({
    deadlineMs: input.deadlineMs,
    withRetry: (attempt, options) => runIdempotentMutationFetchWithRetry(attempt, options),
    send: (signal) => xmatrixRawResponse(WEB_PROXY_ROUTES.channel_messages(input.channel.id), {
      method: "POST",
      headers: { Authorization: `Bearer ${input.token}`, "content-type": "application/json" },
      body: requestBody,
      cache: "no-store",
      signal,
    }),
  });
  if (outcome.kind === "unconfirmed") throw new MessageSendDeadlineError();
  if (outcome.kind === "failed") throw new XMatrixApiError(outcome);
  return outcome.payload as {
    message?: unknown;
    channel?: ChannelSnapshot;
    appConnectorResultChannels?: ChannelSnapshot[]
  };
}

export async function uploadChannelAttachment(
  visibilityScopeId: string,
  token: string,
  file: File,
  onProgress?: (progress: number) => void,
  onRequest?: (request: XMLHttpRequest) => boolean | void,
  signal?: AbortSignal,
): Promise<ChannelAttachment> {
  const mimeType = attachmentMimeTypeForFile(file);
  const upload = await prepareMessageAttachmentUpload({
    file,
    token,
    visibilityScopeId,
    mimeType,
    onProgress,
    onRequest,
    signal,
  });
  return {
    id: upload.attachmentId,
    kind: channelAttachmentKindForFile(file),
    name: upload.name,
    mimeType,
    size: file.size,
    url: URL.createObjectURL(file),
    localMediaBlob: file,
    objectKey: upload.objectKey,
    contentHash: upload.contentHash,
    relayV2Upload: upload,
  } as ComposerChannelAttachment;
}

export type DocumentAttachmentUploadStatus = "preparing" | "compressing" | "uploading";
export interface DocumentAttachmentUploadProgress {
  readonly status: DocumentAttachmentUploadStatus;
  readonly progress: number;
}
export interface DocumentAttachmentUploadOptions {
  readonly documentChannelId?: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (update: DocumentAttachmentUploadProgress) => void;
  readonly onRequest?: (request: XMLHttpRequest) => boolean | void;
}

export async function uploadDocumentAttachment(
  visibilityScopeId: string,
  token: string,
  file: File,
  options?: DocumentAttachmentUploadOptions,
): Promise<ChannelAttachment> {
  const isVideo = channelAttachmentKindForFile(file) === "video";
  options?.onProgress?.({ status: "preparing", progress: 0 });
  const prepared = isVideo
    ? await prepareVideoAttachmentFile(file, {
        signal: options?.signal,
        onProgress: (progress) => options?.onProgress?.({ status: "compressing", progress }),
      }).catch(() => file)
    : file;
  if (options?.signal?.aborted) throw new DOMException("Upload cancelled.", "AbortError");
  options?.onProgress?.({ status: "uploading", progress: 4 });
  const uploaded = await uploadChannelAttachment(
    visibilityScopeId,
    token,
    prepared,
    (progress) => options?.onProgress?.({ status: "uploading", progress }),
    options?.onRequest,
    options?.signal,
  );
  if (options?.signal?.aborted) {
    if (uploaded.url) URL.revokeObjectURL(uploaded.url);
    throw new DOMException("Upload cancelled.", "AbortError");
  }
  const channelId = options?.documentChannelId;
  const intent = (uploaded as ComposerChannelAttachment).relayV2Upload;
  if (channelId && intent && documentFileReference(uploaded)) {
    try {
      await commitBlobRef({
        token,
        intentId: intent.intentId,
        refId: channelMediaRefId(channelId, intent.contentHash),
        ownerKind: CHANNEL_MEDIA_OWNER_KIND,
        ownerId: channelId,
        visibilityScopeId,
      });
      if (options.signal?.aborted) throw new DOMException("Upload cancelled.", "AbortError");
    } catch (error) {
      if (uploaded.url) URL.revokeObjectURL(uploaded.url);
      throw error;
    }
  }
  return isVideo ? await attachVideoMetadata(prepared, uploaded) : uploaded;
}

export async function attachVideoMetadata(file: File, attachment: ChannelAttachment): Promise<ChannelAttachment> {
  const metadata = await readVideoAttachmentMetadata(file).catch(() => null);
  if (!metadata) return attachment;
  return {
    ...attachment,
    durationMs: metadata.durationMs,
    width: metadata.width,
    height: metadata.height,
    transcodingStatus: "not_required",
  };
}

export type VideoAttachmentMetadata = { durationMs?: number; width?: number; height?: number };

export async function readVideoAttachmentMetadata(file: File): Promise<VideoAttachmentMetadata> {
  if (typeof document === "undefined") return {};
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    await new Promise<void>((resolve, reject) => {
      const failed = () => {
        clearTimeout(deadline);
        reject(new UserFacingProblem("This video couldn't be read."));
      };
      const deadline = setTimeout(failed, 5_000);
      video.onloadedmetadata = () => {
        clearTimeout(deadline);
        resolve();
      };
      video.onerror = failed;
      video.src = objectUrl;
    });
    return {
      durationMs: Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : undefined,
      width: video.videoWidth || undefined,
      height: video.videoHeight || undefined,
    };
  } finally {
    video.onloadedmetadata = video.onerror = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export function matchOutgoingClientId(entry: ChannelMessage, pending: OutgoingMessage[]): string | undefined {
  return matchClaimableOutgoing(entry, pending);
}

export function claimOutgoingClientIdForEntry(
  entry: ChannelMessage,
  pending: OutgoingMessage[],
  outboundClientIdsByMessageId: Map<string, string>,
  outboundPreviewByClientId: Map<string, { sentAt: string; attachments: ChannelAttachment[] }>,
): string | undefined {
  const existing = outboundClientIdsByMessageId.get(entry.messageId);
  if (existing) return existing;
  const matched = matchOutgoingClientId(entry, pending);
  if (!matched) return undefined;
  outboundClientIdsByMessageId.set(entry.messageId, matched);
  const source = pending.find((item) => item.clientMessageId === matched);
  if (source && !outboundPreviewByClientId.has(matched)) {
    outboundPreviewByClientId.set(matched, { sentAt: source.sentAt, attachments: source.attachments });
  }
  return matched;
}

function outgoingAttachments(message: OutgoingMessage): ChannelAttachment[] | undefined {
  const uploading = (message.uploads ?? []).filter((upload) => !upload.replacesId).map((upload) => upload.preview);
  const attachments = uploading.length ? [...message.attachments, ...uploading] : message.attachments;
  return attachments.length > 0 ? attachments : undefined;
}

export function appendOutgoingTimelineItems(
  timeline: TimelineItem[],
  outgoing: OutgoingMessage[],
  channelId: string | undefined,
  currentUser?: { id: string; email: string; name?: string } | null,
): TimelineItem[] {
  if (!channelId || outgoing.length === 0) return timeline;
  const author = currentUser ? currentHumanDisplayName(currentUser) : "You";
  const face: FaceOf = currentUser ? { kind: "user", id: currentUser.id, name: author } : { kind: "external", name: author };
  const confirmedClientIds = new Set(timeline.map((message) => message.clientMessageId).filter((v): v is string => Boolean(v)));
  const pendingItems = outgoing
    .filter((message) => message.channelId === channelId && !confirmedClientIds.has(message.clientMessageId))
    .map((message): TimelineItem => ({
      id: timelineItemId(message.clientMessageId, undefined),
      channelId: message.channelId,
      clientMessageId: message.clientMessageId,
      author,
      body: message.body,
      replyToMessageId: message.replyToMessageId,
      replyTo: message.replyTo,
      ...(message.underMessageId ? { parentMessageId: message.underMessageId } : {}),
      ...(message.afterMessageId ? { afterMessageId: message.afterMessageId } : {}),
      attachments: outgoingAttachments(message),
      ...(message.uploads?.length ? { uploads: message.uploads } : {}),
      ...(message.metadata ? { metadata: message.metadata } : {}),
      sentAt: message.sentAt,
      face,
      own: true,
      senderKind: "user",
      senderId: currentUser ? `user:${currentUser.id}` : undefined,
      sendStatus: message.status,
      sendError: message.error,
    }));
  if (pendingItems.length === 0) return timeline;
  const next = [...timeline];
  const tailPending: TimelineItem[] = [];
  for (const item of pendingItems) {
    const mode = item.parentMessageId ? "under" : item.afterMessageId ? "after" : undefined;
    const targetId = item.parentMessageId ?? item.afterMessageId;
    const resolved = mode && targetId ? resolveBlockPlacementInMemory(next, {
      kind: "insert",
      mode,
      targetId,
    }) : null;
    if (!resolved) {
      tailPending.push(item);
      continue;
    }
    next.splice(resolved.insertIndex, 0, {
      ...item,
      ...(resolved.resolvedParentId ? { parentMessageId: resolved.resolvedParentId } : {}),
      ...(resolved.syntheticPosition ? { position: resolved.syntheticPosition } : {}),
    });
  }
  if (tailPending.length > 0) {
    tailPending.sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());
    next.push(...tailPending);
  }
  return next;
}

const timelineChannelsIndexCache = new WeakMap<
  ChannelSnapshot[],
  {
    readonly channelsById: Map<string, ChannelSnapshot>;
    readonly threadsByRoot: Map<string, ChannelSnapshot>
  }
>();

function getTimelineChannelsIndex(channels: ChannelSnapshot[]) {
  if (channels.length === 0) {
    return { channelsById: new Map<string, ChannelSnapshot>(), threadsByRoot: new Map<string, ChannelSnapshot>() };
  }
  const cached = timelineChannelsIndexCache.get(channels);
  if (cached) return cached;
  const channelsById = new Map(channels.map((c) => [c.id, c]));
  const threadsByRoot = new Map<string, ChannelSnapshot>();
  for (const candidate of channels) {
    if (candidate.metadata?.kind !== "thread") continue;
    const parent = metadataString(candidate.metadata, "threadRootChannelId");
    const root = metadataString(candidate.metadata, "threadRootMessageId");
    if (parent && root) {
      const key = JSON.stringify([parent, root]);
      if (!threadsByRoot.has(key)) threadsByRoot.set(key, candidate);
    }
  }
  const next = { channelsById, threadsByRoot };
  timelineChannelsIndexCache.set(channels, next);
  return next;
}

interface CachedBuiltChannelTimeline {
  readonly history: readonly ChannelMessage[];
  readonly channel: LiveChannel;
  readonly channelsIndex: ReturnType<typeof getTimelineChannelsIndex>;
  readonly channelsEmpty: boolean;
  readonly userId: string | undefined;
  readonly userEmail: string | undefined;
  readonly userName: string | undefined;
  readonly readCount: number | undefined;
  readonly spaceMembers: SerializedSpace["members"];
  readonly items: TimelineItem[];
}

const builtTimelineCacheByTailMessage = new WeakMap<ChannelMessage, CachedBuiltChannelTimeline>();
const builtTimelineCacheByUser = new WeakMap<object, Map<string, CachedBuiltChannelTimeline>>();

function historyAnnotations(message: ChannelMessage): readonly Record<string, unknown>[] | undefined {
  return "annotations" in message && Array.isArray(message.annotations) && message.annotations.length
    ? message.annotations
    : undefined;
}

function sameHistoryMessages(a: readonly ChannelMessage[], b: readonly ChannelMessage[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const m = a[i]!;
    const o = b[i]!;
    if (m === o) continue;
    if (
      m.messageId !== o.messageId || m.sequence !== o.sequence || m.entityVersion !== o.entityVersion ||
      m.editedAt !== o.editedAt || m.recalledAt !== o.recalledAt || m.sentAt !== o.sentAt || m.body !== o.body ||
      m.afterMessageId !== o.afterMessageId || m.parentMessageId !== o.parentMessageId ||
      (m.reactions?.length ?? 0) !== (o.reactions?.length ?? 0) ||
      m.thread?.replyCount !== o.thread?.replyCount || m.thread?.updatedAt !== o.thread?.updatedAt ||
      (m.attachments?.length ?? 0) !== (o.attachments?.length ?? 0) ||
      (m.mentionReadStatuses?.length ?? 0) !== (o.mentionReadStatuses?.length ?? 0) ||
      historyAnnotations(m) !== historyAnnotations(o) ||
      m.questionnaireState !== o.questionnaireState || m.commandResult !== o.commandResult
    ) return false;
  }
  return true;
}

function matchesCachedBuiltTimeline(
  cached: CachedBuiltChannelTimeline | undefined,
  history: readonly ChannelMessage[],
  channel: LiveChannel,
  channels: readonly ChannelSnapshot[],
  channelsIndex: ReturnType<typeof getTimelineChannelsIndex>,
  currentUser: { id: string; email: string; name?: string } | null | undefined,
  readCount: number | undefined,
  spaceMembers: SerializedSpace["members"],
): cached is CachedBuiltChannelTimeline {
  if (!cached) return false;
  const sameChannel = cached.channel === channel || (cached.channel.id === channel.id && cached.channel.presence === channel.presence);
  return (
    sameChannel &&
    (cached.channelsIndex === channelsIndex || (cached.channelsEmpty && channels.length === 0)) &&
    cached.userId === currentUser?.id &&
    cached.userEmail === currentUser?.email &&
    cached.userName === currentUser?.name &&
    cached.readCount === readCount &&
    (cached.spaceMembers === spaceMembers || (cached.spaceMembers.length === 0 && spaceMembers.length === 0)) &&
    sameHistoryMessages(cached.history, history)
  );
}

function resolveReplyPreview(message: ChannelMessage, replyTarget: ChannelMessage | undefined): TimelineItem["replyTo"] {
  const repliedTo = message.replyToMessageId ?? message.replyTo?.messageId;
  if (repliedTo && message.messageId === `xmatrix-summon:${repliedTo}`) return undefined;
  if (message.replyTo && isValidMessageSender(message.replyTo.from)) {
    if (message.replyTo.recalledAt) return undefined;
    return {
      messageId: message.replyTo.messageId,
      author: message.replyTo.from.label,
      body: message.replyTo.bodyPreview,
      ...replyPreviewSequence(replyTarget?.sequence ?? message.replyTo.sequence),
    };
  }
  if (!replyTarget || replyTarget.recalledAt || replyTarget.deletedAt) return undefined;
  return {
    messageId: replyTarget.messageId,
    author: replyTarget.from.label,
    body: replyTarget.body,
    ...replyPreviewSequence(replyTarget.sequence),
  };
}

export function buildTimeline(
  history: ChannelMessage[],
  channel: LiveChannel | null,
  channels: ChannelSnapshot[],
  currentUser?: { id: string; email: string; name?: string } | null,
  channelReadCounts: Record<string, number> = {},
  historyCache?: Map<string, ChannelHistoryCacheEntry>,
  outboundClientIdsByMessageId?: Map<string, string>,
  outboundPreviewByClientId?: Map<string, { sentAt: string; attachments: ChannelAttachment[] }>,
  spaceMembers: SerializedSpace["members"] = [],
): TimelineItem[] {
  const channelsIndex = getTimelineChannelsIndex(channels);
  const { channelsById, threadsByRoot } = channelsIndex;
  const tailMessage = history.length > 0 ? history[history.length - 1] : undefined;
  const canUseChannelCache = Boolean(
    channel && tailMessage && threadsByRoot.size === 0 &&
    !outboundClientIdsByMessageId?.size && !outboundPreviewByClientId?.size,
  );
  if (canUseChannelCache && channel && tailMessage) {
    const readCount = channelReadCounts[channel.id];
    const byTail = builtTimelineCacheByTailMessage.get(tailMessage);
    if (matchesCachedBuiltTimeline(byTail, history, channel, channels, channelsIndex, currentUser, readCount, spaceMembers)) {
      return byTail.items;
    }
    const byUser = currentUser ? builtTimelineCacheByUser.get(currentUser)?.get(channel.id) : undefined;
    if (matchesCachedBuiltTimeline(byUser, history, channel, channels, channelsIndex, currentUser, readCount, spaceMembers)) {
      builtTimelineCacheByTailMessage.set(tailMessage, byUser);
      return byUser.items;
    }
  }

  const currentUserEmail = currentUser?.email.trim().toLowerCase();
  const currentUserIdentityId = currentUser ? `user:${currentUser.id}` : undefined;
  const channelHistory = channel ? filterHistoryForChannel(channel.id, history) : history;
  const presenceByMember = new Map<string, ChannelMemberPresence>();
  const presenceByEmail = new Map<string, ChannelMemberPresence>();
  const presenceByLabel = new Map<string, ChannelMemberPresence>();
  const presenceByInstanceId = channel?.presence?.instances;

  if (channel) {
    for (const member of channelMembersByPresence(channel)) {
      const presence = memberPresence(channel, member);
      presenceByMember.set(member, presence);
      const email = presence.email?.trim().toLowerCase();
      if (email && !presenceByEmail.has(email)) presenceByEmail.set(email, presence);
      const label = (presence.label || member).trim().toLowerCase();
      if (label && !presenceByLabel.has(label)) presenceByLabel.set(label, presence);
    }
  }

  const safeChannelHistory = channelHistory.filter(isValidChannelMessage);
  const historyById = new Map(safeChannelHistory.map((message) => [message.messageId, message]));
  const commandNotices = foldCommandNotices(safeChannelHistory);
  const messageItems = safeChannelHistory
    .filter((message) => !isAgentSpawnStatusMessage(message) && !commandNotices.folded.has(message.messageId) && isDocumentBlockRecord(message))
    .map((message) => {
      const isAgent = message.from.kind === "agent";
      const senderEmail = message.from.email.trim().toLowerCase();
      const senderLabel = message.from.label.trim().toLowerCase();
      const senderIdentityId = message.from.identityId;
      const exactSenderInstance = isAgent && message.from.instanceId
        ? presenceByInstanceId?.get(presenceInstanceId(message.from.instanceId))
        : undefined;
      const authorLabel = isAgent && message.from.instanceLabel ? message.from.instanceLabel : message.from.label;
      const systemNotice = isXMatrixSystemNoticeMessage(message);
      const linkOrigin = messageLinkOrigin(message, channelsById);
      const linkedSender = linkOrigin?.kind === "link";
      const relayedReply = linkOrigin?.kind === "reply";
      const own = !systemNotice && !relayedReply && message.from.kind === "user" && (
        senderIdentityId === currentUserIdentityId ||
        message.from.userId === currentUser?.id ||
        Boolean(senderEmail && senderEmail === currentUserEmail)
      );
      const matchedPresence = systemNotice || relayedReply
        ? undefined
        : (isAgent && message.from.instanceId && channel && presenceByInstanceId?.has(presenceInstanceId(message.from.instanceId))
            ? memberPresence(channel, message.from.instanceId)
            : undefined) ||
          (senderIdentityId ? presenceByMember.get(senderIdentityId) : undefined) ||
          (message.from.userId ? presenceByMember.get(`user:${message.from.userId}`) : undefined) ||
          (senderEmail ? presenceByEmail.get(senderEmail) : undefined) ||
          (senderLabel ? presenceByLabel.get(senderLabel) : undefined);
      const kindMatchedPresence = matchedPresence && presenceKindMatchesSender(matchedPresence, message.from.kind) ? matchedPresence : undefined;
      const reservedSystemAgent = isXMatrixMessageSender(message.from) || systemNotice;
      const replyRelay = relayedReply ? crossChannelReplyRelay(message.metadata) : undefined;
      const senderInstanceId = relayedReply ? replyRelay?.replierInstanceId : message.from.instanceId;
      const senderChannelInstanceId = message.from.channelInstanceId;
      const senderMention = linkedSender || relayedReply ? undefined : mentionForMessageSender(message.from);
      const senderRegistration = relayedReply
        ? replyRelay?.replierRegistration
        : isAgent && !reservedSystemAgent
          ? message.from.registration ?? (exactSenderInstance && kindMatchedPresence?.kind === "agent" ? kindMatchedPresence.registration : undefined)
          : undefined;
      const senderOwner = senderRegistration && spaceMembers.find((member) => member.userId === senderRegistration.ownerUserId);
      const author = own && currentUser ? currentHumanDisplayName(currentUser) : authorLabel;
      const face: FaceOf = reservedSystemAgent
        ? { kind: "system", name: author }
        : relayedReply
          ? replyRelay?.replierKind === "agent"
            ? faceOfSender({
              kind: "agent",
              label: author,
              userId: "",
              registration: replyRelay.replierRegistration,
              instanceId: replyRelay.replierInstanceId,
            })
            : { kind: "external", name: author, imageUrl: message.from.avatarUrl ?? null }
          : faceOfSender({
            ...message.from,
            label: author,
            registration: senderRegistration ?? message.from.registration,
          });
      const matchedInstance = (senderInstanceId || senderChannelInstanceId)
        ? kindMatchedPresence?.instances?.find((instance) =>
            senderInstanceId ? instance.id === senderInstanceId : instance.channelInstanceId === senderChannelInstanceId)
        : undefined;
      const senderModelId = isAgent ? cleanModelLabel(message.from.model) : undefined;
      const senderModel = isAgent
        ? cleanModelLabel(message.from.statusChips?.find((chip) => chip.id?.toLowerCase() === "model")?.value ?? message.from.model)
        : undefined;
      const senderEffort = isAgent ? cleanEffortLabel(message.from.effort) : undefined;
      const senderStatusChips = isAgent ? cleanStatusChips(message.from.statusChips, senderModel, senderEffort) : undefined;
      const replyTarget = message.replyToMessageId ? historyById.get(message.replyToMessageId) : undefined;
      const threadChannel = threadsByRoot.size > 0 && channel && message.messageId
        ? threadsByRoot.get(JSON.stringify([channel.id, message.messageId]))
        : undefined;
      const threadMessages = threadChannel ? historyCache?.get(threadChannel.id)?.messages : undefined;
      const loadedThreadReplyCount = loadedThreadReplyCountForChannel(threadChannel, threadMessages);
      const clientMessageId = outboundClientIdsByMessageId?.get(message.messageId) || (message as ChannelMessage & { clientMessageId?: string }).clientMessageId;
      const outboundPreview = clientMessageId ? outboundPreviewByClientId?.get(clientMessageId) : undefined;
      const richMetadata = messageRichMetadata(message);
      const questionnaireState = message.questionnaireState ?? commandNotices.questionnaireStatesByCard.get(message.messageId);

      return {
        id: timelineItemId(clientMessageId, message.messageId),
        messageId: message.messageId,
        clientMessageId,
        channelId: message.channelId,
        sequence: message.sequence,
        ...(message.position ? { position: message.position } : {}),
        ...(message.parentMessageId ? { parentMessageId: message.parentMessageId } : {}),
        ...(message.afterMessageId ? { afterMessageId: message.afterMessageId } : {}),
        author,
        body: message.body,
        replyToMessageId: message.replyToMessageId,
        replyTo: resolveReplyPreview(message, replyTarget),
        attachments: outboundPreview?.attachments?.length ? outboundPreview.attachments : message.attachments,
        annotations: historyAnnotations(message)?.filter((item) => item?.namespace === CHANNEL_DOCUMENT_COMMENT_NAMESPACE),
        metadata: richMetadata,
        ...(message.metadata?.xmatrixSystemNotice === true && !relayedReply && !message.recalledAt ? {
          problemIdentity: agentProblemOf({
            metadata: message.metadata,
            body: message.body,
            senderId: senderIdentityId,
            senderInstanceId,
            senderModelId,
          }),
          problemUpdate: message.commandResult?.problem,
        } : {}),
        mentionReadStatuses: effectiveMentionReadStatuses(message, currentUserIdentityId, channelReadCounts[message.channelId]),
        reactions: message.reactions,
        threadChannelId: threadChannel?.id ?? message.thread?.channelId,
        threadChannel,
        threadReplyCount: loadedThreadReplyCount ?? message.thread?.replyCount ?? threadReplyCountForChannel(threadChannel),
        threadUpdatedAt: threadChannel?.updatedAt ?? message.thread?.updatedAt,
        threadReplies: threadReplyPreviews(
          threadChannel?.id ?? message.thread?.channelId,
          message.messageId,
          threadChannel ? metadataString(threadChannel.metadata, "threadRootCopyMessageId") : undefined,
          message.thread?.replies.filter(isValidChannelMessage),
          threadMessages?.filter(isValidChannelMessage),
        ),
        threadReplyParticipants: loadedThreadReplyCount === undefined
          ? threadReplyParticipantsFromSummary(message)
          : threadReplyParticipantsForChannel(threadChannel, threadMessages),
        editedAt: message.editedAt,
        editedBy: message.editedBy,
        paragraphCoauthors: message.paragraphCoauthors,
        ...(message.previousBody !== undefined ? { previousBody: message.previousBody } : {}),
        ...(message.entityVersion !== undefined ? { entityVersion: message.entityVersion } : {}),
        recalledAt: message.recalledAt,
        ...(questionnaireState && !message.recalledAt ? { questionnaireState } : {}),
        ...(message.commandResult?.interrupts?.length && !message.recalledAt ? { interruptedInstances: message.commandResult.interrupts } : {}),
        ...(message.commandResult?.reusedInstances?.length && !message.recalledAt ? { reusedInstances: message.commandResult.reusedInstances } : {}),
        ...(message.commandResult?.connectorReceipts?.length && !message.recalledAt ? { ownedConnectorReceipts: message.commandResult.connectorReceipts } : {}),
        ...(commandNotices.noticesBySource.has(message.messageId) ? { commandNotices: commandNotices.noticesBySource.get(message.messageId) } : {}),
        sentAt: outboundPreview?.sentAt || message.sentAt,
        face,
        own,
        senderKind: relayedReply ? linkOrigin.replierKind ?? message.from.kind : message.from.kind,
        senderId: reservedSystemAgent || relayedReply ? undefined : senderIdentityId,
        senderOwnerLabel: !reservedSystemAgent && senderRegistration ? senderOwner?.name || senderOwner?.email || senderRegistration.ownerUserId : undefined,
        senderMachineId: senderRegistration?.machineId,
        senderMachineOwnerUserId: senderRegistration?.ownerUserId,
        senderMachineLabel: !reservedSystemAgent && senderRegistration
          ? exactSenderInstance?.hostName || exactSenderInstance?.hostId || senderRegistration.machineId
          : undefined,
        senderInstanceId: reservedSystemAgent ? undefined : matchedInstance?.id || senderInstanceId,
        senderMention,
        ...(linkOrigin ? { linkOrigin } : {}),
        senderGoal: reservedSystemAgent || !isAgent ? undefined : message.from.goal,
        senderGitBranch: reservedSystemAgent || !isAgent ? undefined : message.from.gitBranch,
        ...(reservedSystemAgent || !senderModelId ? {} : { senderModelId }),
        senderStatusChips: reservedSystemAgent ? undefined : senderStatusChips,
        provenance: messageProvenance(richMetadata),
        reservedSystemAgent,
      };
    });

  const sortedItems = messageItems.sort(compareHistoryOrder);
  if (canUseChannelCache && channel && tailMessage) {
    const cacheEntry: CachedBuiltChannelTimeline = {
      history,
      channel,
      channelsIndex,
      channelsEmpty: channels.length === 0,
      userId: currentUser?.id,
      userEmail: currentUser?.email,
      userName: currentUser?.name,
      readCount: channelReadCounts[channel.id],
      spaceMembers,
      items: sortedItems,
    };
    builtTimelineCacheByTailMessage.set(tailMessage, cacheEntry);
    if (currentUser) {
      let byChannel = builtTimelineCacheByUser.get(currentUser);
      if (!byChannel) {
        byChannel = new Map();
        builtTimelineCacheByUser.set(currentUser, byChannel);
      } else if (byChannel.size >= 32 && !byChannel.has(channel.id)) {
        const oldest = byChannel.keys().next().value;
        if (oldest !== undefined) byChannel.delete(oldest);
      }
      byChannel.set(channel.id, cacheEntry);
    }
  }
  return sortedItems;
}

export function effectiveMentionReadStatuses(
  message: ChannelMessage,
  currentUserIdentityId: string | undefined,
  readSequence: number | undefined,
): ChannelMessage["mentionReadStatuses"] {
  if (!message.mentionReadStatuses?.length || !currentUserIdentityId || !message.sequence || readSequence === undefined || readSequence < message.sequence) {
    return message.mentionReadStatuses;
  }
  let changed = false;
  const next = message.mentionReadStatuses.map((status) => {
    if (status.targetKind !== "user" || status.targetId !== currentUserIdentityId || status.status === "read") return status;
    changed = true;
    return { ...status, status: "read" as const, readSequence };
  });
  return changed ? next : message.mentionReadStatuses;
}

export function presenceKindMatchesSender(presence: ChannelMemberPresence, senderKind: ChannelMessage["from"]["kind"]): boolean {
  return (senderKind === "agent" && presence.kind === "agent") || (senderKind === "user" && presence.kind === "user");
}

export function mentionForMessageSender(sender: MessageSender): string {
  if (sender.kind === "agent") {
    const instanceLabel = sender.instanceLabel?.trim().replace(/^[@＠]/, "");
    if (instanceLabel) return instanceLabel;
    const agentName = sender.label.trim();
    const channelInstanceId = sender.channelInstanceId?.trim();
    if (agentName && channelInstanceId) return `${agentName}:${channelInstanceId}`;
  }
  return sender.label.trim();
}

export function isAgentSpawnStatusMessage(message: ChannelMessage): boolean {
  if (message.from.label !== "xMatrix" && message.from.agentName !== "xMatrix") return false;
  if (messageRichMetadata(message)?.source === "machine_run_failure") return false;
  if (/^xMatrix could not start\b/i.test(message.body) || /^Couldn't start @/i.test(message.body)) return false;
  return /^xMatrix (is starting|started) .+/.test(message.body);
}

export function isMachineRunFailureNotice(message: Pick<TimelineItem, "body" | "metadata" | "author">): boolean {
  if (message.metadata?.source === "machine_run_failure") return true;
  return message.author === "xMatrix" && (/^Couldn't start @/i.test(message.body) || /^xMatrix could not start\b/i.test(message.body));
}

export function humanizeLegacyMachineRunFailureBody(body: string): string {
  const match = body.match(/^([\s\S]*?)\n+Runtime error:\n([\s\S]+)$/iu);
  if (!match) return body;
  const header = (match[1]?.trim() || "Couldn't start the agent.").replace(/^xMatrix could not start/iu, "Couldn't start");
  const detail = match[2]?.trim() || "";
  const lower = detail.toLowerCase();
  if (lower.includes("remote repo worktree") || (lower.includes("git fetch") && (lower.includes("timed out") || lower.includes("stalled")))) {
    return [
      header, "",
      "xMatrix could not finish preparing a fresh copy of the selected repository on that machine before launch.", "",
      "Check that machine's network and GitHub access, then try again. If a local checkout already exists, summon without re-selecting the remote repo.",
    ].join("\n");
  }
  if (lower.includes("not accessible")) {
    return [
      header, "",
      "That machine cannot access the selected repository.", "",
      "Confirm GitHub authentication on the machine and repository permissions, then try again.",
    ].join("\n");
  }
  const compact = detail.replace(/\bgit\s+fetch\b[^\n]*/giu, "repository refresh").replace(/\s+/gu, " ").trim().slice(0, 280);
  return [header, "", compact || "The agent process could not start."].join("\n");
}

export function MachineRunFailureNotice({ body, machineName, harness }: {
  body: string;
  machineName?: string;
  harness?: string
}) {
  const lines = humanizeLegacyMachineRunFailureBody(body).split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const title = lines[0] || "Couldn't start the agent";
  const rest = lines.slice(1);
  const startMatch = title.match(/^Couldn't start @(\S+?)(?: on (.+?))?(?: during (\S+?))?\.?$/iu);
  const headline = startMatch ? "Couldn't start agent" : title;
  const meta = startMatch ? {
    target: `@${startMatch[1]} · ${machineName || "Unnamed machine"}`,
    error: startMatch[3],
  } : null;
  const targetName = startMatch?.[1];

  return (
    <div
      className="mt-1 w-full max-w-2xl rounded-[10px] bg-foreground/[0.045] px-3 py-2.5"
      role="alert"
      data-system-notice="machine_run_failure"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {targetName && harness ? (
          <Face of={{ kind: "agent", name: targetName, harness }} size="sm" shape="circle" />
        ) : (
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-bold text-foreground">{headline}</span>
            {meta ? <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{meta.target}</span> : null}
          </div>
          {rest.length > 0 ? (
            <div className="mt-1.5 space-y-1 text-[13px] leading-relaxed text-muted-foreground">
              {rest.map((line) => <p key={line} className="[overflow-wrap:anywhere]">{line}</p>)}
            </div>
          ) : null}
          {meta?.error ? (
            <details className="mt-1.5 text-[11px] text-muted-foreground [&_summary]:cursor-pointer">
              <summary>Details</summary>
              <p className="mt-1 font-mono text-[11px] [overflow-wrap:anywhere]">{detailsErrorCodeText(toDetailsErrorCode(meta.error))}</p>
            </details>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function isXMatrixMessageSender(sender: MessageSender): boolean {
  return sender.kind === "agent" && (sender.label.trim().toLowerCase() === "xmatrix" || sender.agentName?.trim().toLowerCase() === "xmatrix");
}

export function truncateNotificationText(value: string, maxLength = 180): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
}

function hubWrittenMetadata(message: ChannelMessage): Record<string, unknown> | undefined {
  const metadata = messageRichMetadata(message);
  return messageProvenance(metadata) === "system_fact" ? metadata : undefined;
}

export function nativeMessageNotificationTitle(message: ChannelMessage, channelName: string | undefined): string {
  return secretRequestMetadata(hubWrittenMetadata(message)) ? "Secret requested" : (channelName || "xMatrix");
}

export function nativeMessageNotificationBody(message: ChannelMessage): string {
  const secretRequest = secretRequestMetadata(hubWrittenMetadata(message));
  if (secretRequest) {
    return truncateNotificationText(`${secretRequest.agentName || "An Agent"} asks for the secret ${secretRequest.secretRef}`);
  }
  const preview = normalizeMessageBodyForDisplay(message.body, message.from.kind).trim().replace(/\s+/g, " ");
  const attachmentFallback = message.attachments?.length
    ? (message.attachments.length === 1 ? "Added an attachment" : `Added ${message.attachments.length} attachments`)
    : "Added a block";
  const body = preview || attachmentFallback;
  return truncateNotificationText(message.from.label ? `${message.from.label}: ${body}` : body);
}

export function nativeNotificationEventMessageId(event: ObservabilityEvent): string | null {
  const messageId = event.metadata?.messageId;
  return typeof messageId === "string" && messageId.trim() ? messageId : null;
}

export function nativeNotificationEventMessageIdWasHandled(event: ObservabilityEvent, notifiedMessageIds: Set<string>): boolean {
  const messageId = nativeNotificationEventMessageId(event);
  return Boolean(messageId && notifiedMessageIds.has(messageId));
}

export function isNativeNotificationEvent(event: ObservabilityEvent): boolean {
  return event.type === "channel_mention";
}

export function loginPathWithNext(nextPath: string): string {
  return !nextPath || nextPath === "/" || nextPath.startsWith("/login") ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`;
}

export function selectedChannelIdAfterRouteChange({
  channels,
  current,
  routeChannelId,
  routeNamesChannel,
  routeSelectionChanged,
}: {
  channels: ChannelSnapshot[];
  current: string | null;
  routeChannelId: string | null;
  routeNamesChannel: boolean;
  routeSelectionChanged: boolean;
}): string | null {
  if (routeSelectionChanged && !routeChannelId && !routeNamesChannel) return null;
  return resolveSelectedChannelIdAfterChannelListChange({
    channels,
    current,
    requestedChannelId: current === null || routeSelectionChanged ? routeChannelId : null,
  });
}

export function resolveSelectedChannelIdAfterChannelListChange({
  channels,
  current,
  requestedChannelId,
}: {
  channels: ChannelSnapshot[];
  current: string | null;
  requestedChannelId: string | null;
}): string | null {
  return requestedChannelId && channels.some((channel) => channel.id === requestedChannelId) ? requestedChannelId : current;
}

export function threadChannelForMessage(
  channels: ChannelSnapshot[],
  parentChannelId: string,
  messageId: string,
): ChannelSnapshot | undefined {
  return channels.find((channel) =>
    metadataString(channel.metadata, "threadRootChannelId") === parentChannelId &&
    channel.metadata?.kind === "thread" &&
    metadataString(channel.metadata, "threadRootMessageId") === messageId,
  );
}

export function threadReplyCountForChannel(channel?: ChannelSnapshot, loadedMessages?: ChannelMessage[]): number | undefined {
  const loadedReplyCount = loadedThreadReplyCountForChannel(channel, loadedMessages);
  if (loadedReplyCount !== undefined) return loadedReplyCount;
  if (!channel || channel.messageCount === undefined) return undefined;
  return Math.max(0, channel.messageCount - (channel.metadata?.kind === "thread" ? 1 : 0));
}

function loadedThreadReplyMessages(channel?: ChannelSnapshot, loadedMessages?: ChannelMessage[]): ChannelMessage[] | undefined {
  if (!channel || !loadedMessages?.length) return undefined;
  const rootMessageId = metadataString(channel.metadata, "threadRootMessageId");
  const rootCopyMessageId = metadataString(channel.metadata, "threadRootCopyMessageId");
  const filtered = filterHistoryForChannel(channel.id, loadedMessages);
  const channelMessages = (filtered.length > 0 ? filtered : loadedMessages).filter(isValidChannelMessage);
  if (channelMessages.length === 0) return undefined;
  return channelMessages.filter((message) => message.messageId !== rootCopyMessageId && message.messageId !== rootMessageId);
}

export function loadedThreadReplyCountForChannel(channel?: ChannelSnapshot, loadedMessages?: ChannelMessage[]): number | undefined {
  return loadedThreadReplyMessages(channel, loadedMessages)?.length;
}

export function threadReplyParticipantsForChannel(channel?: ChannelSnapshot, loadedMessages?: ChannelMessage[]): ThreadReplyParticipant[] | undefined {
  const replies = loadedThreadReplyMessages(channel, loadedMessages)
    ?.sort((left, right) => new Date(left.sentAt).getTime() - new Date(right.sentAt).getTime());
  return uniqueThreadReplyParticipants(replies);
}

export function threadReplyParticipantsFromSummary(message: ChannelMessage): ThreadReplyParticipant[] | undefined {
  return uniqueThreadReplyParticipants(message.thread?.replies.filter(isValidChannelMessage));
}

function uniqueThreadReplyParticipants(replies?: readonly ChannelMessage[]): ThreadReplyParticipant[] | undefined {
  if (!replies?.length) return undefined;
  const participants: ThreadReplyParticipant[] = [];
  const seen = new Set<string>();
  for (const reply of replies) {
    const id = reply.from.identityId || (reply.from.userId ? `user:${reply.from.userId}` : "") || reply.from.email || `${reply.from.kind}:${reply.from.label}`;
    if (seen.has(id)) continue;
    seen.add(id);
    participants.push({ id, author: reply.from.label, face: faceOfSender(reply.from) });
    if (participants.length === 2) break;
  }
  return participants.length > 0 ? participants : undefined;
}

export function browserDevicePresence(bridge: DesktopBridge | null): {
  client: string;
  label: string;
  platform?: ClientPlatform;
  version: string;
  releaseChannel?: ClientReleaseChannel;
  protocolVersion: number;
} {
  const compatibility = requireAcceptedAppCompatibilityIdentity();
  const releaseChannel = inferClientReleaseChannel(compatibility.version);
  const base = {
    version: compatibility.version,
    ...(releaseChannel ? { releaseChannel } : {}),
    protocolVersion: compatibility.protocolVersion,
  };
  if (bridge?.client) {
    const client = bridge.client.trim();
    const rawPlatform = bridge.platform || undefined;
    const platform = normalizeClientPlatform(rawPlatform ?? (client === "ios" || client === "android" ? client : undefined));
    return {
      client,
      label: nativeDeviceLabel(client, rawPlatform),
      ...(platform ? { platform } : {}),
      ...base,
    };
  }
  if (typeof navigator === "undefined") return { client: "web", label: "web", ...base };
  const userAgentData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = mobilePlatform() ?? normalizeClientPlatform(userAgentData?.platform || navigator.platform);
  return { client: "web", label: "web", ...(platform ? { platform } : {}), ...base };
}

export function nativeDeviceLabel(client: string, platform?: DesktopContext["platform"]): string {
  if (client === "ios" || client === "android") return client;
  if (client === "desktop") {
    const platformLabel = platform ? nativePlatformLabel(platform) : undefined;
    return platformLabel ? `${platformLabel} app` : `${client} app`;
  }
  return client;
}

const NATIVE_PLATFORM_LABELS: Record<string, string> = { darwin: "mac", win32: "windows", linux: "linux" };

export function nativePlatformLabel(platform: DesktopContext["platform"]): string | undefined {
  return (platform && NATIVE_PLATFORM_LABELS[platform]) || platform || undefined;
}

export function formatMember(
  channel: ChannelSnapshot,
  member: string,
  agentsById?: Map<string, SerializedAgent>,
): string {
  return memberPresence(channel, member).label || agentsById?.get(member)?.name || (member.startsWith("user:") ? `web:${shortId(member.slice(5))}` : member);
}

function compareBirthTimestamps(leftIso: string | undefined, rightIso: string | undefined): number {
  const leftTime = Date.parse(leftIso || "");
  const rightTime = Date.parse(rightIso || "");
  const hasLeft = Number.isFinite(leftTime);
  const hasRight = Number.isFinite(rightTime);
  if (hasLeft && hasRight && leftTime !== rightTime) return leftTime - rightTime;
  return hasLeft !== hasRight ? (hasLeft ? -1 : 1) : 0;
}

export function buildAgentWorkItems(
  channel: LiveChannel | null,
  events: ObservabilityEvent[],
  launches: readonly SerializedAgentLaunch[] = [],
): AgentWorkItem[] {
  if (!channel) return [];
  const items: AgentWorkItem[] = [];

  for (const instance of channelPresenceInstances(channel.presence)) {
    if (!isChannelResidentPresence(instance)) continue;
    const member = instance.id;
    const presence = agentInstanceMemberPresence(instance);
    const agentLabel = presence.label || member;
    const face: FaceOf = { kind: "agent", name: agentLabel, harness: instance.registration.harness, id: instance.id };
    const target: AgentTraceTarget = {
      id: member,
      instanceId: instance.id,
      instanceIds: agentTraceInstanceIds(instance),
      exactInstanceIds: [instance.id],
      instanceScoped: true,
      channelId: channel.id,
      connectedAt: instance.connectedAt,
      name: agentInstanceDisplayName(instance),
      status: presenceDisplayStatus(instance),
      face,
      activity: presenceStatusLabel(instance),
      gitBranch: instance.gitBranch,
      runtimeState: instance.runtimeState || presence.runtimeState,
      usage: instance.usage || presence.usage,
    };
    items.push({
      key: `${member}:${instance.id}`,
      agentId: member,
      instance,
      sortIndex: items.length,
      label: instance.label || instance.id,
      agentLabel,
      status: instance.status,
      face,
      activity: instance.activity || presence.activity,
      intent: instance.intent || presence.intent,
      files: instance.files?.length ? instance.files : presence.files,
      usage: instance.usage || presence.usage,
      usageLimit: agentInstanceUsageLimit(presence, instance),
      lastSeenAt: instance.lastSeenAt,
      latestEvent: latestAgentWorkEvent(events, target, channel.id),
      target,
      canStop: true,
    });
  }

  const pushProvisionalWorkItem = (spec: {
    agentId: string;
    instanceId: string;
    label: string;
    agentLabel: string;
    status: SerializedAgentInstance["status"];
    face: FaceOf;
    activity: string;
    connectedAt: string;
    lastSeenAt: string;
    latestEvent?: ObservabilityEvent;
  }) => {
    const instance: SerializedAgentInstance = {
      id: spec.instanceId,
      label: spec.label,
      connectedAt: spec.connectedAt,
      lastSeenAt: spec.lastSeenAt,
      status: spec.status,
      activity: spec.activity,
    };
    const target: AgentTraceTarget = {
      id: spec.agentId,
      instanceId: spec.instanceId,
      instanceIds: [spec.instanceId],
      instanceScoped: true,
      channelId: channel.id,
      connectedAt: spec.connectedAt,
      name: spec.agentLabel,
      status: spec.status,
      face: spec.face,
      activity: spec.activity,
    };
    items.push({
      key: `${spec.agentId}:${spec.instanceId}`,
      agentId: spec.agentId,
      instance,
      sortIndex: items.length,
      label: spec.label,
      agentLabel: spec.agentLabel,
      status: spec.status,
      face: spec.face,
      activity: spec.activity,
      lastSeenAt: spec.lastSeenAt,
      ...(spec.latestEvent ? { latestEvent: spec.latestEvent } : {}),
      target,
      canStop: false,
    });
  };

  const membersWithInstances = new Set(items.map((item) => item.agentId));
  const representedInstanceIds = new Set(items.map((item) => item.instance.id));
  const visibleMembers = new Set(channelMembersByPresence(channel));
  const launchedInstanceIds = new Set(launches.map((launch) => launch.instanceId));

  for (const launch of launches) {
    if (launch.state === "connected" || launch.state === "cancelled" || representedInstanceIds.has(launch.instanceId)) continue;
    const failed = launch.state === "failed";
    const agentLabel = launch.targetName || launch.instanceId;
    pushProvisionalWorkItem({
      agentId: launch.instanceId,
      instanceId: launch.instanceId,
      label: `run ${shortId(launch.runId)}`,
      agentLabel,
      status: failed ? "offline" : "busy",
      face: { kind: "agent", name: agentLabel, id: launch.instanceId },
      activity: failed ? "Launch failed" : launch.state === "queued" && launch.daemonOffline ? "Queued — daemon offline" : launch.state === "prepared" ? "Preparing" : "Starting",
      connectedAt: launch.createdAt,
      lastSeenAt: launch.updatedAt,
    });
  }

  for (const event of latestSpawnEventsByAgent(events, channel)) {
    if (eventMetadataString(event, "routedAs")?.startsWith("management_")) continue;
    const agentId = event.agentId || event.targetAgentId;
    if (!agentId || membersWithInstances.has(agentId) || launchedInstanceIds.has(agentId) || !visibleMembers.has(agentId)) continue;
    const failedSpawn = event.type === "agent_spawn_finished" && eventMetadataString(event, "status") === "failed";
    const successfulSpawn = event.type === "agent_spawn_finished" && !failedSpawn;
    if (event.type === "agent_spawn_started" && isOlderThan(event.timestamp, AGENT_SPAWN_PENDING_MAX_AGE_MS)) continue;
    if (successfulSpawn && isOlderThan(event.timestamp, AGENT_SPAWN_HANDOFF_GRACE_MS)) continue;
    const member = memberPresence(channel, agentId);
    const agentLabel = event.agentName || member.label || agentId;
    const runLabel = eventMetadataString(event, "runLabel");
    pushProvisionalWorkItem({
      agentId,
      instanceId: eventMetadataString(event, "runId") || event.id,
      label: runLabel ? `run ${runLabel}` : "starting",
      agentLabel,
      status: failedSpawn ? "offline" : successfulSpawn ? "online" : "busy",
      face: {
        kind: "agent",
        name: agentLabel,
        harness: member.kind === "agent" ? member.registration?.harness ?? null : null,
      },
      activity: failedSpawn ? "Launch failed" : successfulSpawn ? "Started" : "Starting",
      connectedAt: event.timestamp,
      lastSeenAt: event.timestamp,
      latestEvent: event,
    });
  }

  return items.sort((left, right) =>
    compareBirthTimestamps(left.instance.connectedAt || left.target.connectedAt, right.instance.connectedAt || right.target.connectedAt) ||
    (left.sortIndex - right.sortIndex) ||
    left.key.localeCompare(right.key),
  );
}

export function latestEventTimestampMs(events: ObservabilityEvent[]): number {
  return events.reduce((latest, event) => Math.max(latest, timestampMs(event.timestamp)), 0);
}

export function traceEventChannelInstanceLabel(event: ObservabilityEvent): string {
  const agent = tracePayloadRecord(event)?.agent;
  if (!agent || typeof agent !== "object") return "";
  const channelInstanceId = (agent as Record<string, unknown>).channelInstanceId;
  return typeof channelInstanceId === "string" && channelInstanceId.trim() ? channelInstanceId.trim() : "";
}

export function latestSpawnEventsByAgent(events: ObservabilityEvent[], channel: LiveChannel): ObservabilityEvent[] {
  const byAgent = new Map<string, ObservabilityEvent>();
  const visibleMembers = new Set(channelMembersByPresence(channel));
  for (const event of events) {
    if (event.channelId !== channel.id || (event.type !== "agent_spawn_started" && event.type !== "agent_spawn_finished")) continue;
    const agentId = event.agentId || event.targetAgentId;
    if (!agentId || !visibleMembers.has(agentId)) continue;
    const previous = byAgent.get(agentId);
    if (!previous || new Date(event.timestamp).getTime() > new Date(previous.timestamp).getTime()) byAgent.set(agentId, event);
  }
  return Array.from(byAgent.values());
}

export function tracePayloadRecord(event: ObservabilityEvent): Record<string, unknown> | null {
  const payload = event.metadata?.payload;
  return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
}

export function traceUsage(event: ObservabilityEvent): LlmUsage | null {
  const payload = tracePayloadRecord(event);
  const usage = normalizeLlmUsage(payload?.usage) || normalizeLlmUsage(traceInnerPayload(payload)?.usage);
  return usage && Object.keys(usage).length > 0 ? usage : null;
}

export function normalizeLlmUsage(value: unknown): LlmUsage | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const key of keys) if (r[key] !== undefined && r[key] !== null) return r[key];
    return undefined;
  };
  const num = (...keys: string[]) => numericUsage(pick(...keys));
  const quotaObservedAt = parseQuotaObservedAt(pick("quotaObservedAt", "quota_observed_at"));
  return {
    inputTokens: num("inputTokens", "input_tokens", "promptTokens", "prompt_tokens"),
    outputTokens: num("outputTokens", "output_tokens", "completionTokens", "completion_tokens"),
    totalTokens: num("totalTokens", "total_tokens"),
    contextUsedTokens: num("contextUsedTokens", "context_used_tokens", "contextTokens", "context_tokens"),
    contextWindowTokens: num("contextWindowTokens", "context_window_tokens", "contextLimitTokens", "context_limit_tokens", "contextWindow", "context_window", "contextLimit", "context_limit"),
    contextUsagePercent: num("contextUsagePercent", "context_usage_percent", "contextPercent", "context_percent", "contextUsagePct", "context_usage_pct", "contextPct", "context_pct"),
    quotaSource: r.quotaSource === "provider_api" ? "provider_api" : undefined,
    ...(quotaObservedAt ? { quotaObservedAt } : {}),
    quotaUsages: normalizeLlmQuotaUsages(pick("quotaUsages", "quota_usages", "quotas", "quota")),
    scopedQuotaUsages: normalizeLlmQuotaUsages(pick("scopedQuotaUsages", "scoped_quota_usages"))?.filter((q) => Boolean(q.scope)),
    quotaAccount: parseLlmQuotaAccount(r.quotaAccount),
    cachedInputTokens: num("cachedInputTokens", "cached_input_tokens", "input_cached_tokens", "cacheReadInputTokens", "cache_read_input_tokens"),
    cacheCreationInputTokens: num("cacheCreationInputTokens", "cache_creation_input_tokens"),
    cacheReadInputTokens: num("cacheReadInputTokens", "cache_read_input_tokens"),
    reasoningTokens: num("reasoningTokens", "reasoning_tokens"),
    toolCallCount: num("toolCallCount", "tool_call_count"),
    costUsd: num("costUsd", "cost_usd"),
  };
}

export function normalizeLlmQuotaUsages(value: unknown): LlmQuotaUsage[] | undefined {
  const quotas: LlmQuotaUsage[] = [];
  collectLlmQuotaUsages(value, quotas);
  return quotas.length > 0 ? quotas : undefined;
}

export function collectLlmQuotaUsages(value: unknown, quotas: LlmQuotaUsage[]) {
  if (!value) return;
  if (Array.isArray(value)) {
    value.forEach((item) => collectLlmQuotaUsages(item, quotas));
    return;
  }
  if (typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const quota = normalizeLlmQuotaUsage(record);
  if (quota) quotas.push(quota);
  else Object.values(record).forEach((item) => collectLlmQuotaUsages(item, quotas));
}

export function normalizeLlmQuotaUsage(record: Record<string, unknown>): LlmQuotaUsage | null {
  const label = stringUsage(record.label ?? record.name ?? record.period ?? record.window ?? record.duration);
  const windowLabel = stringUsage(record.window ?? record.period ?? record.duration ?? record.interval);
  const used = numericUsage(record.used ?? record.usage ?? record.current ?? record.consumed);
  const limit = numericUsage(record.limit ?? record.max ?? record.maximum ?? record.quota ?? record.total);
  const remaining = numericUsage(record.remaining ?? record.available ?? record.left);
  const percent = numericUsage(record.percent ?? record.pct ?? record.usagePercent ?? record.usage_percent ?? record.usedPercent ?? record.used_percent);
  const resetAt = temporalUsage(record.resetAt ?? record.reset_at ?? record.resetsAt ?? record.resets_at ?? record.reset);
  const scope = stringUsage(record.scope);
  const hasUsage = percent !== undefined || (used !== undefined && limit !== undefined) || (remaining !== undefined && limit !== undefined);
  return (label || windowLabel || resetAt) && hasUsage
    ? { label, window: windowLabel, used, limit, remaining, percent, resetAt, ...(scope ? { scope } : {}) }
    : null;
}

export function numericUsage(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function stringUsage(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function temporalUsage(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  return typeof value === "number" && Number.isFinite(value) ? String(value) : undefined;
}

export function traceInnerPayload(payload: Record<string, unknown> | null): Record<string, unknown> | null {
  const inner = payload?.payload;
  return inner && typeof inner === "object" ? (inner as Record<string, unknown>) : null;
}

export function humanChannelMembersByPresence(channel: ChannelSnapshot): string[] {
  return [...channel.presence?.humans.keys() ?? []].filter((member) => memberPresence(channel, member).kind === "user");
}

export function visibleHumanChannelMembers(channel: ChannelSnapshot, space: SerializedSpace | null): string[] {
  if (channel.visibleHumanMemberIds) return Array.from(new Set(channel.visibleHumanMemberIds)).sort((a, b) => a.localeCompare(b));
  if (channel.mode === "open" && space?.id === channel.spaceId) {
    return space.members.map((member) => `user:${member.userId}`).sort((a, b) => a.localeCompare(b));
  }
  return humanChannelMembersByPresence(channel);
}

export function channelFocusedHumanMembers(channel: ChannelSnapshot): string[] {
  return humanChannelMembersByPresence(channel)
    .filter((member) => {
      const presence = memberPresence(channel, member);
      return presence.kind === "user" && presence.focused;
    })
    .sort((left, right) => formatMember(channel, left).localeCompare(formatMember(channel, right)));
}

export function channelOnlineAgentAvatarItems(channel: LiveChannel | null): ChannelAgentAvatarItem[] {
  if (!channel) return [];
  const items: ChannelAgentAvatarItem[] = [];
  for (const instance of channelPresenceInstances(channel.presence)) {
    if (!isChannelResidentPresence(instance)) continue;
    items.push({
      key: `${instance.id}:${instance.id}`,
      member: instance.id,
      instance,
      connectedAt: instance.connectedAt,
      instanceIndex: items.length,
    });
  }
  return items.sort(compareChannelAgentAvatarBirthOrder);
}

/** Stable Agents list order: birth time ascending, never lastSeen/activity. */
export function compareChannelAgentAvatarBirthOrder(left: ChannelAgentAvatarItem, right: ChannelAgentAvatarItem): number {
  const leftTime = Date.parse(left.connectedAt || left.instance?.connectedAt || "");
  const rightTime = Date.parse(right.connectedAt || right.instance?.connectedAt || "");
  const hasLeftTime = Number.isFinite(leftTime);
  const hasRightTime = Number.isFinite(rightTime);
  if (hasLeftTime && hasRightTime && leftTime !== rightTime) return leftTime - rightTime;
  if (hasLeftTime !== hasRightTime) return hasLeftTime ? -1 : 1;
  return (
    (Number(left.instance?.channelInstanceId || 0) - Number(right.instance?.channelInstanceId || 0)) ||
    (left.member === right.member ? left.instanceIndex - right.instanceIndex : 0) ||
    left.key.localeCompare(right.key)
  );
}

export function spaceRoleFor(space: SerializedSpace, userId: string): string {
  return space.members.find((member) => member.userId === userId)?.role || "viewer";
}

export function spaceOwnerLabel(space: SerializedSpace): string {
  const owner = space.members.find((member) => member.userId === space.ownerId);
  return owner?.name || owner?.email || shortId(space.ownerId);
}

export function canInviteToSpace(space: SerializedSpace, userId: string): boolean {
  const role = spaceRoleFor(space, userId);
  return role === "owner" || role === "admin";
}

export function parseInviteEmails(value: string): string[] {
  return Array.from(new Set(
    value.split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
  ));
}

const GOAL_STATUS_TOOLTIP_CLASS =
  "xmatrix-app app-goal-status-tooltip app-hint-tooltip fixed top-0 left-0 z-[var(--z-popover)] block w-max max-w-[min(28rem,calc(100vw-2rem))] [overflow-wrap:anywhere] whitespace-pre-wrap rounded-lg px-2.5 py-2 text-left text-xs font-[650] leading-[1.45] pointer-events-none transform-none";

export function GoalStatusBadge({ goal, presentation = "historical" }: {
  goal?: AgentGoalStatus;
  presentation?: "historical" | "live"
}) {
  const tip = useAnchoredTip<HTMLSpanElement>();
  const label = goalStatusBadgeLabel(goal, presentation);
  if (!label) return null;
  const title = goalStatusTitle(goal, presentation);

  return (
    <>
      <span
        className="app-goal-status-badge-shell relative inline-flex shrink-0 align-middle outline-none"
        tabIndex={0}
        aria-label={title}
        {...tip.anchorProps}
      >
        <span className={cn(TAG_SHAPE_CLASS, "app-goal-status-badge max-w-[10rem] truncate border", GOAL_BADGE_TONES[goalStatusBadgeKind(goal)])}>
          <Pin className="size-3 shrink-0" />
          <span className="truncate">{label}</span>
        </span>
      </span>
      {tip.open && typeof document !== "undefined"
        ? createPortal(<span
          ref={tip.ref}
          role="tooltip"
          className={GOAL_STATUS_TOOLTIP_CLASS}
        >{title}</span>, document.body)
        : null}
    </>
  );
}

export function useAnchoredTip<T extends HTMLElement>({
  lingerMs = 0,
  align = "center",
  gap = 6,
  contentKey,
}: {
  lingerMs?: number;
  align?: "center" | "start";
  gap?: number;
  contentKey?: string;
} = {}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const ref = useRef<T>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const openModeRef = useRef<"pointer" | "focus" | null>(null);
  const hideTimer = useRef<number | null>(null);
  const interactive = lingerMs > 0;
  const open = anchor !== null;

  const cancelHide = useCallback(() => {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);
  const close = useCallback(() => {
    cancelHide();
    openModeRef.current = null;
    setAnchor(null);
  }, [cancelHide]);
  const scheduleHide = useCallback(() => {
    if (!interactive) {
      close();
      return;
    }
    if (hideTimer.current !== null) return;
    hideTimer.current = window.setTimeout(close, lingerMs);
  }, [close, interactive, lingerMs]);
  const isTargetInside = useCallback((node: EventTarget | null): boolean => {
    if (!(node instanceof Node)) return false;
    if (anchorElRef.current?.contains(node)) return true;
    return interactive && Boolean(ref.current?.contains(node));
  }, [interactive]);
  const dismissOrBridge = useCallback((point: { x: number; y: number }, target: EventTarget | null) => {
    const anchorEl = anchorElRef.current;
    if (!anchorEl || !anchorEl.isConnected) {
      close();
      return;
    }
    if (isTargetInside(target)) {
      cancelHide();
      return;
    }
    const anchorRect = anchorEl.getBoundingClientRect();
    if (!hasVisibleTipRect(anchorRect)) {
      close();
      return;
    }
    const tipEl = interactive ? ref.current : null;
    const tipRect = tipEl && tipEl.isConnected ? tipEl.getBoundingClientRect() : null;
    if (interactive && isPointInTipBridge(point, anchorRect, tipRect)) {
      scheduleHide();
      return;
    }
    close();
  }, [cancelHide, close, interactive, isTargetInside, scheduleHide]);

  useEffect(() => cancelHide, [cancelHide]);
  useLayoutEffect(() => {
    const tip = ref.current;
    if (!tip || !anchor) return;
    const margin = 8;
    tip.style.left = "0px";
    tip.style.top = "0px";
    const desiredLeft = align === "start" ? anchor.left : anchor.left + anchor.width / 2 - tip.offsetWidth / 2;
    tip.style.left = `${Math.max(margin, Math.min(desiredLeft, window.innerWidth - tip.offsetWidth - margin))}px`;
    const below = anchor.bottom + gap;
    const above = anchor.top - gap - tip.offsetHeight;
    tip.style.top = `${below + tip.offsetHeight > window.innerHeight - margin && above >= margin ? above : below}px`;
  }, [anchor, align, gap, contentKey]);

  useEffect(() => {
    if (!open) return;
    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (openModeRef.current !== "pointer") return;
      dismissOrBridge({ x: event.clientX, y: event.clientY }, event.target);
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!isTargetInside(event.target)) close();
    };
    const onScroll = () => close();
    const onResize = () => close();
    const onWindowBlur = () => close();
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") close();
    };
    const onDocumentLeave = () => close();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerleave", onDocumentLeave);
    document.documentElement.addEventListener("mouseleave", onDocumentLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerleave", onDocumentLeave);
      document.documentElement.removeEventListener("mouseleave", onDocumentLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [open, close, dismissOrBridge, isTargetInside]);

  const showFromPointer = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    anchorElRef.current = event.currentTarget;
    openModeRef.current = "pointer";
    cancelHide();
    setAnchor(event.currentTarget.getBoundingClientRect());
  };
  const showFromFocus = (event: FocusEvent<HTMLElement>) => {
    let keyboardFocus = false;
    try {
      keyboardFocus = event.currentTarget.matches(":focus-visible");
    } catch {
      keyboardFocus = false;
    }
    if (!keyboardFocus) return;
    anchorElRef.current = event.currentTarget;
    openModeRef.current = "focus";
    cancelHide();
    setAnchor(event.currentTarget.getBoundingClientRect());
  };
  const handleLeave = (event: ReactPointerEvent<HTMLElement> | MouseEvent<HTMLElement>) => {
    if (openModeRef.current === null) return;
    dismissOrBridge({ x: event.clientX, y: event.clientY }, event.relatedTarget);
  };
  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (isTargetInside(event.relatedTarget)) return;
    close();
  };
  return {
    open,
    ref,
    close,
    anchorProps: {
      onPointerEnter: showFromPointer,
      onPointerLeave: handleLeave,
      onMouseLeave: handleLeave,
      onPointerCancel: close,
      onFocus: showFromFocus,
      onBlur: handleBlur,
    },
    tipProps: interactive
      ? {
          onPointerEnter: cancelHide,
          onPointerLeave: handleLeave,
          onMouseLeave: handleLeave,
          onPointerCancel: close,
        }
      : {},
  };
}

const STATUS_TAG_ICON_COMPONENTS: Record<StatusTagIcon, ComponentProps<typeof Tag>["icon"]> = {
  model: Cpu,
  effort: Gauge,
  owner: UserRound,
  account: KeyRound,
  machine: Monitor,
  repo: RepoOcticon,
  workspace: FolderOpen,
  name: AtSign,
  fast: Zap,
};

export const StatusChipBadge = memo(function StatusChipBadge({
  chip,
  pending,
  expanded,
  onToggleEditor,
  untruncated,
}: {
  chip: StatusChip;
  pending?: string;
  expanded?: boolean;
  onToggleEditor?: () => void;
  untruncated?: boolean;
}) {
  const chipId = chip.id.toLowerCase();
  const openMachine = useOpenMachine(chipId === "machine" ? chip.machine : undefined);
  const registryIcon = statusTagIcon(chip.id);
  const Icon = registryIcon ? STATUS_TAG_ICON_COMPONENTS[registryIcon] : Zap;
  const exactPercent = chip.percent === undefined ? undefined : Math.max(0, Math.min(100, chip.percent));
  const fillPercent = exactPercent !== undefined
    ? Math.round(exactPercent)
    : chip.busy ? Math.round(Math.max(0, Math.min(100, chip.busy.percent))) : undefined;
  const rawValue = chip.value?.trim();
  const displayValue = rawValue && chipId === "mode" && /^[a-z]+(?:[_-][a-z]+)*$/.test(rawValue)
    ? rawValue.split(/[_-]/u).map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(" ")
    : rawValue;
  const value = pending ? (displayValue ? `${displayValue} → ${pending}` : `→ ${pending}`) : displayValue;
  const text = exactPercent === undefined ? value : `${chip.label} ${formatPercent(exactPercent)}${chip.note ? ` · ${chip.note}` : ""}`;
  const title = [
    `${chip.label}${value ? `: ${value}` : ""}`,
    pending ? `Queued for next turn: ${pending}${displayValue ? ` (current ${displayValue})` : ""}` : undefined,
    exactPercent === undefined ? undefined : `${formatPercent(exactPercent)} used`,
    chip.busy ? `Load: ${chip.busy.glance.map((reading) => `${reading.label} ${reading.percent}%`).join(" · ")}` : undefined,
    chip.resetAt ? `Resets ${formatQuotaResetAt(chip.resetAt, "long") || chip.resetAt}` : undefined,
    onToggleEditor ? `Change ${chip.label.toLowerCase()}` : undefined,
  ].filter(Boolean).join("\n");
  const tag = (
    <Tag
      icon={Icon}
      title={chip.busy ? undefined : title}
      chipId={chip.id}
      nowrap={untruncated}
      className={cn("app-status-chip-badge", pending && statusInkClass("attention"))}
      fill={fillPercent === undefined ? null : <UsageMeterFill
        percent={fillPercent}
        tone={chip.noteTone ?? meterTone(fillPercent)}
      />}
      {...(onToggleEditor ? { onClick: onToggleEditor, expanded } : {})}
    >
      {text}
    </Tag>
  );
  return chip.busy || openMachine
    ? <MachineLoadTag tag={tag} name={value} label={title} glance={chip.busy?.glance} onOpen={openMachine} />
    : tag;
});

function MachineLoadTag({ tag, name, label, glance, onOpen }: {
  tag: ReactNode; name?: string; label: string; glance?: MachineGlanceReading[]; onOpen?: () => void;
}) {
  const tip = useAnchoredTip<HTMLSpanElement>({ lingerMs: onOpen ? 160 : 0 });
  const open = onOpen ? () => {
    tip.close();
    onOpen();
  } : undefined;
  return (
    <>
      <span
        className={cn("relative inline-flex shrink-0 align-middle", open && "cursor-pointer")}
        tabIndex={0}
        aria-label={open ? `${label}\nOpen ${name || "this Machine"}` : label}
        role={open ? "link" : undefined}
        data-machine-load-tag
        data-machine-link={open ? "" : undefined}
        {...tip.anchorProps}
        onClick={open ? (event) => {
          event.stopPropagation();
          open();
        } : undefined}
        onKeyDown={open ? (event) => { if (event.key === "Enter") {
          event.preventDefault();
          open();
        } } : undefined}
      >
        {tag}
      </span>
      {glance && tip.open && typeof document !== "undefined" ? createPortal(
        <span
          ref={tip.ref}
          role="tooltip"
          data-machine-load-tip
          {...tip.tipProps}
          className={cn(GOAL_STATUS_TOOLTIP_CLASS, "app-machine-load-tip flex flex-col gap-2 whitespace-nowrap", open && "app-machine-load-tip-link pointer-events-auto cursor-pointer")}
          onClick={open ? (event) => {
            event.stopPropagation();
            open();
          } : undefined}
        >
          {name ? <span className="app-machine-load-tip-name font-[650]">{name}</span> : null}
          <MachineLoadGlanceBars glance={glance} inverted />
        </span>,
        document.body,
      ) : null}
    </>
  );
}

export function cleanModelLabel(model?: string): string | undefined {
  const value = model?.trim();
  return value && !/^default\[\s*\]$/iu.test(value) ? value.slice(0, 128) : undefined;
}

export function cleanEffortLabel(effort?: string): string | undefined {
  const value = effort?.trim();
  return value ? value.slice(0, 64) : undefined;
}

export function cleanStatusChips(
  chips?: Array<{ id?: string; label?: string; value?: string; percent?: number; resetAt?: string; parameterKind?: string }>,
  modelFallback?: string,
  effortFallback?: string,
): StatusChip[] | undefined {
  const liveModel = modelFallback?.trim().slice(0, 128) || undefined;
  const liveEffort = effortFallback?.trim().slice(0, 64) || undefined;
  const cleaned = (chips || [])
    .map((chip) => {
      const id = chip.id?.trim();
      const label = chip.label?.trim();
      const value = chip.value?.trim();
      const lowerId = id?.toLowerCase();
      const liveValue = lowerId === "model" ? liveModel || (value && cleanModelLabel(value)) : lowerId === "effort" ? liveEffort : value;
      const percent = typeof chip.percent === "number" && Number.isFinite(chip.percent) ? chip.percent : undefined;
      if (lowerId === "model" && liveValue && /^default\[\s*\]$/iu.test(liveValue)) return null;
      if (lowerId === "mode" && liveValue && /^agent$/iu.test(liveValue)) return null;
      if ((id && isUnlistedParameterTag(id)) || !id || !label || (!liveValue && percent === undefined)) return null;
      return {
        id: id.slice(0, 64),
        label: label.slice(0, 64),
        ...(liveValue ? { value: liveValue.slice(0, 128) } : {}),
        ...(percent === undefined ? {} : { percent }),
        ...(chip.resetAt?.trim() ? { resetAt: chip.resetAt.trim().slice(0, 64) } : {}),
        ...(chip.parameterKind === "boolean" || chip.parameterKind === "enum" ? { parameterKind: chip.parameterKind } : {}),
      };
    })
    .filter((chip): chip is StatusChip => Boolean(chip))
    .slice(0, 16);
  const ids = new Set(cleaned.map((chip) => chip.id.toLowerCase()));
  const missingBuiltIns: StatusChip[] = [
    ...(liveModel && !ids.has("model") ? [{ id: "model", label: "Model", value: liveModel }] : []),
    ...(liveEffort && !ids.has("effort") ? [{ id: "effort", label: "Effort", value: liveEffort }] : []),
  ];
  const supplemented = [...cleaned.slice(0, Math.max(0, 16 - missingBuiltIns.length)), ...missingBuiltIns];
  return supplemented.length ? supplemented : undefined;
}

const GOAL_BADGE_TONES = {
  paused: "app-goal-status-badge-paused border-zinc-700 bg-zinc-700 text-white shadow-sm",
  active: "app-goal-status-badge-active text-white shadow-sm",
  complete: "app-goal-status-badge-complete text-white shadow-sm",
  blocked: "app-goal-status-badge-blocked text-white shadow-sm",
  neutral: "app-goal-status-badge-neutral border-zinc-700 bg-zinc-700 text-white shadow-sm",
};

const GOAL_STATUS_KINDS: Record<string, keyof typeof GOAL_BADGE_TONES> = {
  paused: "paused", pause: "paused", pausing: "paused",
  active: "active", in_progress: "active", running: "active",
  completed: "complete", complete: "complete", done: "complete", success: "complete",
  blocked: "blocked", failed: "blocked", error: "blocked",
};

export function goalStatusBadgeKind(goal?: AgentGoalStatus): keyof typeof GOAL_BADGE_TONES {
  const status = goal?.status?.trim().toLowerCase() ?? "";
  if (GOAL_STATUS_KINDS[status] === "paused") return "paused";
  if (goal?.active === true) return "active";
  if (GOAL_STATUS_KINDS[status]) return GOAL_STATUS_KINDS[status];
  return isUsageLimitGoalStatus(status) ? "blocked" : "neutral";
}

export function goalStatusValue(goal?: AgentGoalStatus): string {
  if (!goal) return "none";
  const objective = goal.objective?.trim();
  const status = goal.status?.trim();
  if (goal.active === false) {
    if (objective && status) return `${status}: ${objective}`;
    if (objective) return objective;
    return status && !["clear", "cleared"].includes(status.toLowerCase()) ? status : "none";
  }
  return objective || status || "active";
}

export function goalStatusBadgeLabel(goal?: AgentGoalStatus, presentation: "historical" | "live" = "historical"): string | undefined {
  if (!goal) return undefined;
  const status = goal.status?.trim();
  if (presentation === "historical" && isUsageLimitGoalStatus(status)) return "Goal: paused";
  if (goal.active === true) return status ? `Goal: ${status}` : "Goal: active";
  if (goal.active === false) return status && !["clear", "cleared"].includes(status.toLowerCase()) ? `Goal: ${status}` : undefined;
  return status ? `Goal: ${status}` : "Goal";
}

export function isUsageLimitGoalStatus(status?: string): boolean {
  const normalized = status?.trim().toLowerCase().replace(/[\s_-]+/g, "") || "";
  return normalized.includes("usagelimit") || normalized.includes("ratelimit") || normalized.includes("budgetlimit");
}

export function goalStatusDisplayValue(status: string): string {
  return isUsageLimitGoalStatus(status) ? "usage limit" : status;
}

export function goalStatusTitle(goal?: AgentGoalStatus, presentation: "historical" | "live" = "historical"): string {
  if (!goal) return "No active goal";
  return [
    goal.objective ? `Goal: ${goal.objective}` : `Goal: ${goalStatusValue(goal)}`,
    goal.status ? `${presentation === "live" ? "Live status" : "Status when sent"}: ${presentation === "live" ? goal.status : goalStatusDisplayValue(goal.status)}` : undefined,
    goal.reason ? `Reason: ${goal.reason}` : undefined,
    goal.nextAction ? `Next action: ${goal.nextAction}` : undefined,
    goal.tokensUsed !== undefined ? `Tokens: ${goal.tokensUsed}` : undefined,
    goal.timeUsedSeconds !== undefined ? `Time: ${goal.timeUsedSeconds}s` : undefined,
    goal.iterationCount !== undefined ? `Iterations: ${goal.iterationCount}` : undefined,
    goal.contextUsed !== undefined ? `Context used: ${goal.contextUsed}` : undefined,
    goal.toolCallCount !== undefined ? `Tool calls: ${goal.toolCallCount}` : undefined,
  ].filter(Boolean).join("\n");
}

function provenanceSpec(provenance: NonNullable<TimelineItem["provenance"]>, body?: string) {
  if (provenance === "system_fact") {
    const tone = systemNoticeTone(body);
    if (tone === "warning") return {
      label: "waiting",
      title: "The agent did not start. The run is queued until the machine daemon reconnects.",
      tone: "attention" as const,
    };
    if (tone === "error") return {
      label: "couldn't start",
      title: "xMatrix could not start the requested agent",
      tone: "alert" as const,
    };
    return { label: "system fact", title: "Deterministic xMatrix system fact", tone: "settled" as const };
  }
  if (provenance === "approved_action_result") {
    return {
      label: "approved action",
      title: "Result of an approved xMatrix management action",
      tone: "settled" as const,
    };
  }
  return { label: "management", title: "xMatrix management judgment", tone: "attention" as const };
}

export function provenanceLabel(provenance: NonNullable<TimelineItem["provenance"]>, body?: string): string {
  return provenanceSpec(provenance, body).label;
}

export function shouldShowProvenanceBadge(provenance: TimelineItem["provenance"]): provenance is "system_fact" | "approved_action_result" {
  return provenance === "system_fact" || provenance === "approved_action_result";
}

export function provenanceTitle(provenance: NonNullable<TimelineItem["provenance"]>, body?: string): string {
  return provenanceSpec(provenance, body).title;
}

export function provenanceBadgeClass(provenance: NonNullable<TimelineItem["provenance"]>, body?: string): string {
  return statusChipClass(provenanceSpec(provenance, body).tone, TAG_SHAPE_CLASS);
}

export function eventLabel(event: ObservabilityEvent): string {
  if (event.type === "channel_mention") return event.metadata?.reason === "reply" ? "replied to you" : "mentioned you";
  if (event.type === "channel_attention_updated") {
    const attention = attentionSummaryFromEvent(event);
    if (!attention || attention.unreadAttentionCount <= 0) return "read your mentions and replies";
    return attention.primaryTriggerKind === "reply" ? "replied to you" : "mentioned you";
  }
  return event.type.replace(/_/g, " ");
}

export function formatTime(value: string): string {
  return formatLocalClock(value);
}
