"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { useChannelForComposer, useRealtimeChannel } from "./realtime-channels";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { ChannelDetailsAgents, type ChannelDetailsAgentControlsProps } from "./channel-details-agents";
import { DESKTOP_DETAILS_DRAWER_CLASS_NAME } from "./row-frames";
import { ImageGalleryLightbox } from "./attachment-lightbox";
import { useReportHumanWorkingCursor } from "./use-working-cursor";
import { useSystemBackHandler } from "./use-system-back";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import { composerSendDraft, invocationSelectionsEnvelope, isAgentBinding,
  type ComposerReferenceBinding } from "./composer-invocation-bindings";
import { createScope, type ManagedObjectUrl, type Scope } from "@/lib/lifecycle/scope";
import { useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import {
  aliasPicture,
  applyHistoryEntry,
  channelKey,
  editText,
  patchDraft,
  resolvePictureRef,
  selectInvocation as selectDraftInvocation,
  selectReference as selectDraftReference,
  type ChannelKey,
} from "./composer-draft-algebra";
import { createComposerDraftAtom, type ComposerDraftAtom } from "./composer-draft-atom";
import {
  agentModelEntry,
  agentModelLabel,
  type AgentInvocationSelection,
  type CollaboratorReconcileResponse,
} from "@xmatrix/protocol";

import { MESSAGE_SURFACE_METRICS_EVENT, messageSurfaceOf } from "./message-surface-metrics";
import { channelCatalogContentRevision, latestChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { DetailBlock } from "./workspace-admin-views";


import type { ComposerChannelAttachment } from "./workspace-shell-message-model";

import {
  MAX_ATTACHMENT_BYTES,
  COUNT_CHIP_MATERIAL_CLASS,
} from "./workspace-shell-constants";

import {
  formatPercent,
  Tag,
  tagsFromUsage,
  BALANCE_TAG_KEY,
  UsageLimitSummary,
} from "./workspace-shell-formatters";

import {
  ATTACHMENT_UPLOAD_CONCURRENCY,
  boundedConcurrency,
  createAttachmentUploadRegistry,
  planAttachmentIntake,
} from "./composer-attachment-intake";
import type { AbortableRequest, AttachmentIntakeEntry, AttachmentUploadRegistry } from "./composer-attachment-intake";
import { createSentUpload, uploadCancelled } from "./sent-upload";
import type { SentUpload, SentUploadState } from "./sent-upload";
import { prepareVideoAttachmentFile } from "./video-attachment-compression";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import type { AttachmentDropCandidate } from "./composer-attachment-drop-zone";

import {
  PendingAttachment,
  PendingAttachmentCard,
  AttachmentOriginalOption,
  attachVideoMetadata,
  channelAttachmentKindForFile,
  cleanStatusChips,
  clipboardHasTextPayload,
  defaultAttachmentName,
  formatFileSize,
  latestEventTimestampMs,
  pastedImageFiles,
  prepareImageAttachmentFile,
  relativeTime,
  shortId,
  GoalStatusBadge,
  traceEventChannelInstanceLabel,
  uploadChannelAttachment,
} from "./workspace-shell-recovered";

import {
  useCallback,
  useEffect,
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createPortal, flushSync } from "react-dom";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";

export { DialogPanelFooter, DialogPanelHeader } from "./centered-dialog-shell";

import { AgentInstanceTagChips, type AgentInstanceTagSelection } from "./agent-instance-tag-chips";
import { buildCollaboratorAttributeUpdateDeclaration } from "./agent-instance-tag-edits";
import { Face } from "./face";
import { LoadingImage } from "./content-skeleton";
import {
  MESSAGE_IMAGE_ATTACHMENT_CLASS,
  MESSAGE_MEDIA_REMOVE_BUTTON_CLASS,
  MESSAGE_VIDEO_ATTACHMENT_CLASS,
  messageVideoAspectStyle,
} from "./message-media-frame";
import { channelAboutWatermarkStaleness } from "@xmatrix/core-mbt";
import { BranchBadge, UsageMeterFill } from "./status-tag";

import { ChannelSubscriptionsBlock } from "./channel-subscriptions-block";
import { useConversationPages } from "@/components/pages/conversation-page-cards";
import { pageApi } from "@/lib/pages/page-client";

import {
  ChevronLeft,
  Clock,
  CornerDownRight,
  FileText,
  Globe,
  MessageSquarePlus,
  MessageSquareText,
  Paperclip,
  RefreshCw,
  Search,
  Video,
  X,
} from "lucide-react";
import { isExtensionInlinePopover, leaveOutEmbedBrowserPage, openWebPageLink } from "@/lib/extension-embed";
import { useEmbedBrowserPage } from "./use-extension-companion";

import {
  type MentionInstanceTargetScope,
  type MentionLocalContext,
} from "@/components/dashboard/mention-complete";

import {
  type ComposerCompletionApi,
} from "@/components/dashboard/composer-completion";

import {
  ComposerInputAuthority,
} from "@/components/dashboard/composer-input";
import type { ComposerField, ComposerKeyEvent } from "@/components/dashboard/composer-editor";
import { inputHistoryKey, readInputHistory, rememberInput, type ComposerInputHistoryEntry } from "./composer-input-history";
import { ComposerInputHistoryPanel } from "./composer-input-history-panel";
import { ComposerAttachmentPanel } from "./composer-attachment-panel";
import {
  attachmentPanelKey,
  clearPendingAttachmentSource,
  getActiveNativeAttachmentPanel,
  isDraftPickCurrent,
  openNativeAttachmentPanel,
  subscribeNativeAttachmentPanel,
  type DraftPickOrigin,
} from "./composer-attachment-picker";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { useAuth } from "@/lib/auth-context";

import {
  type AgentTraceReplica,
} from "@/components/dashboard/agent-trace-replica";

import {
  type AgentTraceHistoryReadState,
} from "@/components/dashboard/agent-trace-on-demand";

import {
  agentTraceExactInstanceIds,
  agentTraceScopeMatchesTarget,
} from "@/components/dashboard/agent-trace-target";

import {
  EMPTY_COMPOSER_PASTE_SENTINEL,
  composerDraftCursor,
  composerPointerFocusSelection,
  emptyPasteAnchorSelection,
  isComposerImeBeforeInput,
  scheduleTextareaSelection,
  stripEmptyPasteSentinel,
} from "@/components/dashboard/composer-caret";

import {
  requestChannelAboutReview,
} from "@/components/dashboard/channel-about-review-request";

import {
  absoluteChannelDocumentUrl,
  channelTitle,
} from "@/components/dashboard/channel-links";

import {
  getDesktopBridge,
  type DesktopClipboardImage,
  type NativeAttachmentPickerSource,
} from "@/lib/desktop/bridge";

import { xmatrixApiRequest, xmatrixRawResponse } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { DocumentHeadingOutline } from "./document-heading-outline";
import {
  mergeChannelOutlineEntries,
  type DocumentOutlineEntry,
  type OutlineHeadingSample,
} from "./document-heading-outline-model";
import { useDocumentOutlineScrollSpy } from "./use-document-outline-scrollspy";
import { messageAnchorId } from "./timeline-view-model";
import { findHeadingElementInMessageRow } from "./use-message-jump";
import { scrollElementIntoContainerTop } from "./workspace-shell-helpers";
import type { TimelineItem } from "./workspace-shell-message-model";

import { cn } from "@/lib/utils";

import { attachmentKind, HUB_ROUTES, spaceVisibilityScope, WEB_PROXY_ROUTES } from "@xmatrix/protocol";

import type {
  ChannelAttachment,
  ChannelOutlineResponse,
  ChannelSummarySource,
  ObservabilityEvent,
  SerializedAgentInstance,
  SerializedAppConnectorConnection,
  ChannelSnapshot,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";

// Semantic module extracted from workspace-app-shell (AST-safe)

export type { ComposerChannelAttachment } from "./workspace-shell-message-model";

export type { AgentTraceTarget } from "./workspace-shell-message-model";
import type { AgentTraceTarget, ComposerSendSnapshot } from "./workspace-shell-message-model";
import { foldedDiscussionBody, quotedMessage } from "./selection-discussion";
import { draftPictures, insertPicturesIntoDraft, sentPictures } from "./inline-attachments";

export type AgentTraceHistoryPanelState = {
  targetKey: string;
  reads: AgentTraceHistoryReadState[];
  complete: boolean;
  omittedCount: number;
  missingExactInstance: boolean;
  /** "Load earlier" progress; its failure never clears loaded history. */
  older?: { loading: boolean; error?: string };
};

export type {
  AgentConfigForm,
} from "./workspace-shell-agent-config-types";

export type { AgentConfigDialogState } from "./agent-config-page";

export type { ComposerSendSnapshot } from "./workspace-shell-message-model";

export { agentInstanceTargetAddress } from "./agent-instance-stop";

export type AgentTraceGroup = {
  key: string;
  label: string;
  events: ObservabilityEvent[];
};

export {
  agentInstanceDisplayStatus,
  agentTraceEventPhase,
} from "./workspace-shell-presence";
import { requiresExplicitEval } from "./repl-command-blocks";

type ComposerProps = {
  compact?: boolean;
  /** Render inside the document stream (desktop tail draft or inline block draft) as a flat-paper block. */
  documentBlockMode?: boolean;
  /** True when mounted inside an inline block `+` / re-run draft slot (`Eval` action). */
  inlineBlockMode?: boolean;
  /** Initial text seeded into an empty `draftAtom` identity on mount (e.g. fork & re-run command). */
  initialText?: string;
  channel: ChannelSnapshot | null;
  attachmentsEnabled?: boolean;
  /** Whether to show the external "Selected Agents" strip above the pill (off in floating ask box). */
  showSelectedAgentsStrip?: boolean;
  /** Where completion and auxiliary panels expand relative to the input row. */
  panelPlacement?: "above" | "below";
  /** Identifies the draft when `channel` is not its own, e.g. a conversation that does not exist yet. */
  draftIdentity?: string;
  /**
   * The Channel does not exist yet: this is a new conversation, which its
   * first message creates. The composer is writable without one; files upload
   * to the Space as they arrive, as they do everywhere.
   */
  startsConversation?: boolean;
  space: SerializedSpace | null;
  token: string | null;
  workspaces: SerializedWorkspace[];
  localContext?: MentionLocalContext | null;
  isJoined: boolean;
  /**
   * "none" when the composer has no Channel of its own yet — a new
   * conversation — so no live instance is addressable from here.
   */
  instanceTargetScope?: MentionInstanceTargetScope;
  /** Functional draft store shared with the shell; omitted only by standalone composers (New conversation, preview, ask). */
  draftAtom?: ComposerDraftAtom;
  /** Standalone initial/external draft seed when `draftAtom` is omitted. */
  draft?: string;
  /** Standalone seed revision when `draftAtom` is omitted. */
  draftSeedRevision?: number;
  /** Focuses the textarea once on mount (used by standalone New conversation). */
  autoFocusOnMount?: boolean;
  sending?: boolean;
  error: string | null;
  onOpenAppsForSpace: (spaceId: string) => void;
  /** Opens what this harness is good at. Omitted where the workspace is not behind the composer. */
  onEditHarnessProfile?: (harness: string) => void;
  onSend: (snapshot: ComposerSendSnapshot) => void | Promise<void>;
  onEscape?: () => void;
  /** Called when focus leaves the composer while the draft is completely empty (no text, attachments, or reply target). */
  onBlurEmpty?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  sendTitle?: string;
  /** Icon inside the primary send button; defaults to the upward arrow for chat timelines. */
  sendIcon?: ReactNode;
  /** Extra controls inside the input box, before Send. */
  inlineActions?: ReactNode;
  afterSend?: ReactNode;
  /** A choice made before writing, at the top of the input box itself (the extension's "where this question goes"). */
  boxLead?: ReactNode;
};

/**
 * Keyed by `draftIdentity ?? channel?.id` so each conversation visit owns a fresh
 * React subtree and RAII `Scope` — leaving a channel automatically tears down
 * in-flight draft uploads, preview object URLs, and ephemeral UI state.
 */
export const Composer = memo(function Composer(props: ComposerProps) {
  return <ComposerVisit key={props.draftIdentity ?? props.channel?.id ?? "none"} {...props} />;
});

const ComposerVisit = memo(function ComposerVisit({
  compact = false,
  documentBlockMode = false,
  inlineBlockMode = false,
  initialText,
  channel: catalogChannel,
  attachmentsEnabled = true,
  showSelectedAgentsStrip = true,
  panelPlacement = "above",
  draftIdentity,
  startsConversation = false,
  space,
  token,
  workspaces,
  localContext,
  isJoined,
  instanceTargetScope,
  draftAtom,
  draft: draftProp = "",
  draftSeedRevision = 0,
  autoFocusOnMount = false,
  sending = false,
  error,
  onOpenAppsForSpace,
  onEditHarnessProfile,
  onSend,
  onEscape,
  onBlurEmpty,
  placeholder,
  ariaLabel,
  sendTitle,
  sendIcon,
  inlineActions,
  afterSend,
  boxLead,
}: ComposerProps) {
  const channel = useChannelForComposer(catalogChannel);
  const writable = isJoined && (Boolean(channel) || startsConversation);
  const writableRef = useRef(writable);
  writableRef.current = writable;
  const composerRef = useRef<HTMLDivElement | null>(null);
  const fieldRef = useRef<ComposerField | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [composingIme, setComposingIme] = useState(false);
  const composerIdentity = draftIdentity ?? channel?.id ?? null;
  const activeChannelKey: ChannelKey | null = composerIdentity ? channelKey(composerIdentity) : null;
  const activeChannelKeyRef = useRef<ChannelKey | null>(activeChannelKey);
  activeChannelKeyRef.current = activeChannelKey;

  const [fallbackAtom] = useState(() => (draftAtom ? null : createComposerDraftAtom({ label: "standalone-composer" })));
  const activeAtom = draftAtom ?? fallbackAtom!;
  const persistMode = draftAtom ? "debounced" : "none";
  const subscribeActiveDraft = useCallback(
    (listener: () => void) => activeAtom.subscribeChannel(activeChannelKey, listener),
    [activeAtom, activeChannelKey],
  );
  const readActiveDraft = useCallback(
    () => activeAtom.read(activeChannelKey),
    [activeAtom, activeChannelKey],
  );
  const activeDraft = useSyncExternalStore(subscribeActiveDraft, readActiveDraft, readActiveDraft);
  const reportHumanCursor = useReportHumanWorkingCursor();
  const reportedTypingRef = useRef(false);
  const latestCommittedBlockId = channel?.lastMessage?.messageId;
  useEffect(() => {
    if (startsConversation || compact || inlineBlockMode || !writable || !latestCommittedBlockId) return;
    if (activeDraft.text.trim().length > 0) {
      reportedTypingRef.current = true;
      reportHumanCursor({ blockId: latestCommittedBlockId, verb: "writing" });
    } else if (reportedTypingRef.current) {
      reportedTypingRef.current = false;
      reportHumanCursor({ verb: "idle" });
    }
  }, [activeDraft.text, compact, inlineBlockMode, latestCommittedBlockId, reportHumanCursor, startsConversation, writable]);

  // Sync external seed only for standalone callers (preview / ask / new conversation).
  useLayoutEffect(() => {
    if (draftAtom || !fallbackAtom || !activeChannelKey) return;
    fallbackAtom.updateChannel(activeChannelKey, (current) => editText(current, draftProp), { persist: "none" });
  }, [activeChannelKey, draftAtom, draftProp, draftSeedRevision, fallbackAtom]);

  // Seed initialText once into a fresh inline block draft identity (e.g. fork & re-run command).
  useLayoutEffect(() => {
    if (!initialText || !draftAtom || !activeChannelKey) return;
    const current = draftAtom.read(activeChannelKey);
    if (current.text.length > 0) return;
    draftAtom.updateChannel(activeChannelKey, (draft) => editText(draft, initialText), { persist: "none" });
    scheduleTextareaSelection(() => fieldRef.current, initialText, {
      start: initialText.length,
      end: initialText.length,
    });
  }, [activeChannelKey, draftAtom, initialText]);

  const {
    text: localDraft,
    invocationDraft: activeInvocationDraft,
    workspaceTarget: selectedWorkspaceId,
    replyTarget,
    writeTargetMode,
    discussionQuote: quote,
    attachments,
  } = activeDraft;
  const referenceRanges = useMemo(
    () => activeInvocationDraft?.bindings.filter((binding) => !isAgentBinding(binding)),
    [activeInvocationDraft],
  );

  const updateActiveDraft = useCallback(
    (
      transform: Parameters<ComposerDraftAtom["updateChannel"]>[1],
      persist: "none" | "debounced" = "none",
      targetKey: ChannelKey | null = activeChannelKeyRef.current,
    ) => {
      if (targetKey) activeAtom.updateChannel(targetKey, transform, { persist });
    },
    [activeAtom],
  );

  const setDraftText = useCallback(
    (value: string) => updateActiveDraft((current) => editText(current, value), persistMode),
    [persistMode, updateActiveDraft],
  );

  const handleWorkspaceSelect = useCallback(
    (workspaceTarget: string | null) =>
      updateActiveDraft((current) => patchDraft(current, { workspaceTarget }), persistMode),
    [persistMode, updateActiveDraft],
  );

  const handleCancelReply = useCallback(
    () => updateActiveDraft((current) => patchDraft(current, { replyTarget: null, writeTargetMode: null })),
    [updateActiveDraft],
  );

  const updateDraftAttachments = useCallback(
    (
      updater: ChannelAttachment[] | ((current: ChannelAttachment[]) => ChannelAttachment[]),
      targetKey: ChannelKey | null = activeChannelKeyRef.current,
    ) =>
      updateActiveDraft(
        (current) =>
          patchDraft(current, {
            attachments: typeof updater === "function" ? updater([...current.attachments]) : updater,
          }),
        "none",
        targetKey,
      ),
    [updateActiveDraft],
  );

  const recordPictureAlias = useCallback(
    (fromRef: string, toId: string, targetKey: ChannelKey | null = activeChannelKeyRef.current) =>
      updateActiveDraft((current) => aliasPicture(current, fromRef, toId), "none", targetKey),
    [updateActiveDraft],
  );

  /** The input history while its list is open (composer-input-history.ts), with the highlighted entry. */
  const { user } = useAuth();
  const userId = user?.id;
  const historySpaceId = channel?.spaceId ?? space?.id;
  const [openedInputHistory, setInputHistory] = useState<{
    userId: string | undefined; spaceId: string | undefined; entries: ComposerInputHistoryEntry[]; active: number;
  } | null>(null);
  const inputHistory = openedInputHistory?.userId === userId && openedInputHistory?.spaceId === historySpaceId
    ? openedInputHistory : null;
  useEffect(() => {
    if (localDraft) setInputHistory(null);
  }, [localDraft]);
  function putInputHistoryEntry(entry: ComposerInputHistoryEntry) {
    setInputHistory(null);
    clearEmptyPasteAnchor();
    updateActiveDraft((current) => applyHistoryEntry(current, entry.body, entry.references), persistMode);
    setCursor(entry.body.length);
    scheduleTextareaSelection(() => fieldRef.current, entry.body, { start: entry.body.length, end: entry.body.length });
  }
  /** ↑ in an empty composer shows what was sent before; true when the key was the history list's. */
  function inputHistoryKeyDown(event: ComposerKeyEvent): boolean {
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || isImeKeyDown(event.nativeEvent)) return false;
    const field = fieldRef.current;
    if (!field || !writable) return false;
    const entries = inputHistory?.entries
      ?? (event.key === "ArrowUp" ? readInputHistory({ userId, spaceId: historySpaceId }) : []);
    const step = inputHistoryKey({ entries, active: inputHistory?.active ?? null, draft: localDraft,
      collapsed: field.selectionStart === field.selectionEnd, key: event.key });
    if (!step) return false;
    event.preventDefault();
    if (step.pick) putInputHistoryEntry(step.pick);
    else setInputHistory(step.active === null ? null : { userId, spaceId: historySpaceId, entries, active: step.active });
    return true;
  }
  /** The attachment a picture line of the draft names, after its upload landed or its quality changed. */
  const resolvePicture = useCallback(
    (ref: string) => resolvePictureRef(activeDraft, ref),
    [activeDraft],
  );
  const selectInvocation = (value: string, selected: AgentInvocationSelection, label?: string) =>
    updateActiveDraft((current) => selectDraftInvocation(current, value, selected, label), persistMode);
  const selectReference = (value: string, selected: ComposerReferenceBinding) =>
    updateActiveDraft((current) => selectDraftReference(current, value, selected), persistMode);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentMenuActive, setAttachmentMenuActive] = useState<number | null>(null);
  const attachmentMenuId = useId();
  const attachmentMenuOpen = attachmentMenuActive !== null && attachmentsEnabled && writable;
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [openComposerImageId, setOpenComposerImageId] = useState<string | null>(null);
  // Draft images open out of their cards here and return into them.
  const attachmentStripRef = useRef<HTMLDivElement | null>(null);
  // RAII Scope for this conversation visit: owns non-detached uploads, preview URLs, and file-input listeners.
  const visitScopeRef = useRef<Scope<"visit"> | null>(null);
  const uploadRegistryRef = useRef<AttachmentUploadRegistry | null>(null);
  const pendingPreviewsRef = useRef(new Map<string, ManagedObjectUrl>());
  const [preparingSend, setPreparingSend] = useState(false);
  const preparingSendRef = useRef(false);
  const [emptyPasteAnchorActive, setEmptyPasteAnchorActive] = useState(false);
  const draftRevisionRef = useRef(0);
  const composerOwnerId = useId();
  const pendingFileInputPickRef = useRef<DraftPickOrigin | null>(null);
  const activeNativePanel = useSyncExternalStore(
    subscribeNativeAttachmentPanel,
    getActiveNativeAttachmentPanel,
    () => null
  );
  // Set while files are inbound but have no row yet (the desktop clipboard
  // bridge, a new conversation's round-trip). Every source goes through
  // beginAttachmentIntake, so no source can forget it.
  const [intakeBusy, setIntakeBusy] = useState(false);
  const intakeDepthRef = useRef(0);
  // Each row's file, so a file sent while uploading can be uploaded again from the message.
  const uploadSourcesRef = useRef(new Map<string, { entry: AttachmentIntakeEntry<File>; original: boolean }>());
  // Rows sent before their upload finished: their run and preview Scope belong to the message from here on.
  const sentUploadsRef = useRef(
    new Map<string, { upload: SentUpload; previewHandle: ManagedObjectUrl; sentScope: Scope<"task"> }>(),
  );
  const uploadGateRef = useRef(boundedConcurrency(ATTACHMENT_UPLOAD_CONCURRENCY));
  // Separate "this WebView page still has an in-flight native open panel" from
  // "the currently visible draft is waiting on its own pick before Send".
  // Switching channels or closing New Conversation lets other drafts send text
  // right away while keeping the page-wide open panel serialized until WebKit's
  // change/cancel settles.
  const nativeInputBusy = activeNativePanel !== null;
  const currentDraftPickerBusy =
    activeNativePanel !== null &&
    activeNativePanel.ownerId === composerOwnerId &&
    activeNativePanel.scope === composerIdentity;
  const composerDropSinkId = useId();
  // A file still uploading goes with the message, which waits for it; only a
  // file without a row yet would be left behind.
  const uploadingAttachments = pendingAttachments.filter((attachment) => attachment.status !== "failed");
  const canSend =
    writable &&
    (localDraft.trim().length > 0 || attachments.length > 0 || uploadingAttachments.length > 0) &&
    !intakeBusy &&
    !currentDraftPickerBusy &&
    !preparingSend &&
    !sending;
  const paneActive = useAnimationActivity();
  // In the Chrome extension's side panel, what is written here goes with the page beside it (browser-page.ts).
  const browserPage = useEmbedBrowserPage();
  // Each hint the empty composer shows is one it completes here (composer-hints.ts).
  // Owned by a leaf component inside ComposerEditor so the 4s timer never re-renders the composer tree.
  const referenceCatalog = useMessageReferenceCatalog();
  const rotatingHintActive = paneActive && writable && !placeholder && !(channel && !isJoined);
  const rotatingHintCommands = Boolean(channel);
  const rotatingHintChannels = Boolean(referenceCatalog?.channels.length);
  const rotatingHint = useMemo(
    () => (rotatingHintActive ? { active: true, commands: rotatingHintCommands, channels: rotatingHintChannels } : undefined),
    [rotatingHintActive, rotatingHintCommands, rotatingHintChannels],
  );
  const completionApiRef = useRef<ComposerCompletionApi | null>(null);
  const setCursor = useCallback((value: number) => {
    completionApiRef.current?.setCursor(value);
  }, []);
  const dismissCompletion = useCallback(() => {
    completionApiRef.current?.dismissCompletion();
  }, []);
  const reopenCompletion = useCallback(() => {
    completionApiRef.current?.reopenCompletion();
  }, []);
  const cursor = completionApiRef.current?.cursor ?? activeDraft.cursor;
  // What each picture of the draft shows, and which files the draft holds as pictures rather than in the strip.
  const inlinedPictures = useMemo(
    () => new Set(draftPictures(localDraft).map((picture) => resolvePicture(picture.ref))),
    [localDraft, resolvePicture],
  );

  // Gallery navigation follows the visible cards, including in-place quality changes.
  const composerImages = useMemo(() => [
    ...pendingAttachments.filter((attachment) => !attachment.replacesId),
    ...attachments.map((attachment) => pendingAttachments.find((pending) => pending.replacesId === attachment.id) ?? attachment),
  ].flatMap((attachment) => {
    const src = "status" in attachment ? attachment.previewUrl : attachment.url ?? attachment.dataUrl;
    return attachment.kind === "image" && src ? [{ id: attachment.id, name: attachment.name, src }] : [];
  }), [attachments, pendingAttachments]);
  const openComposerImage = composerImages.find((image) => image.id === openComposerImageId) ?? null;
  useSystemBackHandler(Boolean(openComposerImage), () => {
    setOpenComposerImageId(null);
    return true;
  });
  useSystemBackHandler(attachmentMenuOpen, () => {
    setAttachmentMenuActive(null);
    return true;
  });

  useEffect(() => {
    if (!attachmentMenuOpen) return;
    return listenForOverlayDismissal(
      (event) => {
        const target = event.target;
        if (target instanceof Node && composerRef.current?.contains(target)) return;
        setAttachmentMenuActive(null);
      },
      () => setAttachmentMenuActive(null)
    );
  }, [attachmentMenuOpen]);

  useEffect(() => {
    if (!attachmentsEnabled || !writable) setAttachmentMenuActive(null);
  }, [attachmentsEnabled, writable]);

  useEffect(() => {
    // A removed draft image takes its preview with it.
    if (openComposerImageId && !composerImages.some((image) => image.id === openComposerImageId)) {
      setOpenComposerImageId(null);
    }
  }, [composerImages, openComposerImageId]);

  // Focus once on mount for standalone composers that ask for it (e.g. New conversation).
  useLayoutEffect(() => {
    if (!autoFocusOnMount || !writable) return;
    focusComposerTextarea();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only standalone focus
  }, [autoFocusOnMount]);

  useLayoutEffect(() => {
    if (!emptyPasteAnchorActive || localDraft.length > 0) return;
    const textarea = fieldRef.current;
    if (!textarea || document.activeElement !== textarea.element) return;
    if (stripEmptyPasteSentinel(textarea.value).length > 0) return;

    const selection = emptyPasteAnchorSelection(localDraft.length);
    textarea.setSelectionRange(selection.start, selection.end);
    const frame = window.requestAnimationFrame(() => {
      if (stripEmptyPasteSentinel(textarea.value).length > 0) return;
      textarea.setSelectionRange(selection.start, selection.end);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [localDraft.length, emptyPasteAnchorActive]);

  useLayoutEffect(() => {
    // Only the main floating channel composer owns timeline clearance. The
    // compact thread draft and document-flow block drafts live inside the
    // timeline and must not overwrite --app-composer-height.
    if (compact || documentBlockMode) return;

    const composer = composerRef.current;
    const surface = messageSurfaceOf(composer);
    if (!composer || !surface) return;
    const composerElement = composer;
    const surfaceElement = surface;

    // The completion panel grows the composer box upward over the timeline.
    // It is a popup, not resting composer chrome: publishing its height would
    // pad the timeline and push the messages up under it. Keep the height the
    // composer had before the panel opened, and re-measure once the box has
    // shrunk back (the morph class leaves after the closing animation).
    function completionExpanded() {
      return composerElement.querySelector(".app-composer-box-mentions-open, .app-composer-box-morphing") !== null;
    }

    let lastExpanded: boolean | null = null;
    let lastHeight: number | null = null;
    let metricsFrame = 0;

    function updateComposerMetrics() {
      metricsFrame = 0;
      const expanded = completionExpanded();
      if (expanded !== lastExpanded) {
        lastExpanded = expanded;
        if (expanded) surfaceElement.dataset.composerPanelOpen = "true";
        else delete surfaceElement.dataset.composerPanelOpen;
      }
      if (expanded && lastHeight !== null) return;
      const nextHeight = composerElement.offsetHeight;
      if (nextHeight === lastHeight) return;
      lastHeight = nextHeight;
      surfaceElement.style.setProperty("--app-composer-height", `${nextHeight}px`);
      // Overlays anchored to this variable only move, so nothing resizes and no
      // observer of theirs is delivered. Announce the write; see
      // MESSAGE_SURFACE_METRICS_EVENT for why the writer has to be the one to.
      surfaceElement.dispatchEvent(new Event(MESSAGE_SURFACE_METRICS_EVENT));
    }

    function scheduleComposerMetrics() {
      if (metricsFrame) return;
      metricsFrame = window.requestAnimationFrame(updateComposerMetrics);
    }

    // Mount once and let ResizeObserver react to real size changes (growing
    // field-sizing textarea, attachments, reply chrome). Do not depend on
    // `draft`: each keystroke would force layout of the whole message surface.
    updateComposerMetrics();
    const observer = new ResizeObserver(scheduleComposerMetrics);
    observer.observe(composerElement);
    observer.observe(surfaceElement);
    const completionObserver = new MutationObserver(scheduleComposerMetrics);
    const box = composerElement.querySelector(".app-composer-box");
    if (box) completionObserver.observe(box, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", scheduleComposerMetrics);
    window.visualViewport?.addEventListener("resize", scheduleComposerMetrics);
    return () => {
      if (metricsFrame) window.cancelAnimationFrame(metricsFrame);
      observer.disconnect();
      completionObserver.disconnect();
      window.removeEventListener("resize", scheduleComposerMetrics);
      window.visualViewport?.removeEventListener("resize", scheduleComposerMetrics);
      surfaceElement.style.removeProperty("--app-composer-height");
      delete surfaceElement.dataset.composerPanelOpen;
    };
  }, [compact, documentBlockMode]);

  // Bind this keyed conversation visit's single RAII Scope: disposing on unmount or
  // channel switch aborts non-detached draft uploads, revokes preview object URLs,
  // removes file-input listeners, and unregisters DOM impulse handlers automatically.
  const focusComposerTextareaRef = useRef<() => void>(() => {});
  useScopedLayoutEffect(
    "visit",
    `composer:${composerIdentity ?? "none"}`,
    (scope) => {
      visitScopeRef.current = scope;
      uploadRegistryRef.current = createAttachmentUploadRegistry(scope);
      const input = fileInputRef.current;
      if (input) {
        scope.listen(input, "cancel", () => {
          pendingFileInputPickRef.current = null;
          clearPendingAttachmentSource();
        });
      }
      const previews = pendingPreviewsRef.current;
      scope.defer(() => {
        pendingFileInputPickRef.current = null;
        previews.clear();
        if (visitScopeRef.current === scope) {
          visitScopeRef.current = null;
          uploadRegistryRef.current = null;
        }
      });
      if (!draftAtom || !activeChannelKey) return;
      draftAtom.registerSurface(scope, activeChannelKey, {
        focus: () => {
          if (writableRef.current) focusComposerTextareaRef.current();
        },
        reopenCompletion,
        dismissCompletion,
        syncCaret: (nextCursor, nextText) => {
          clearEmptyPasteAnchor();
          setCursor(nextCursor);
          const field = fieldRef.current;
          if (field && field.value === nextText) {
            field.setSelectionRange(nextCursor, nextCursor);
          }
          scheduleTextareaSelection(() => fieldRef.current, nextText, {
            start: nextCursor,
            end: nextCursor,
          });
        },
        readLiveCursor: () => {
          const target = fieldRef.current;
          return target ? composerDraftCursor(target.value, target.selectionStart) : undefined;
        },
      });
    },
    [activeChannelKey, dismissCompletion, draftAtom, reopenCompletion, setCursor],
  );

  function syncCursor(target: ComposerField) {
    setCursor(composerDraftCursor(target.value, target.selectionStart));
  }

  function primeEmptyPasteAnchor(target?: ComposerField | null) {
    if (localDraft.length > 0 || emptyPasteAnchorActive) return;
    setEmptyPasteAnchorActive(true);
    window.requestAnimationFrame(() => {
      const textarea = target || fieldRef.current;
      if (!textarea || stripEmptyPasteSentinel(textarea.value).length > 0) return;
      const selection = emptyPasteAnchorSelection(localDraft.length);
      textarea.focus();
      textarea.setSelectionRange(selection.start, selection.end);
    });
  }

  function clearEmptyPasteAnchor() {
    setEmptyPasteAnchorActive(false);
  }

  function clearEmptyPasteAnchorForIme(target: ComposerField) {
    if (!emptyPasteAnchorActive || localDraft.length > 0) return;
    flushSync(() => setEmptyPasteAnchorActive(false));
    target.value = "";
    target.setSelectionRange(0, 0);
    setCursor(0);
  }

  function focusComposerTextarea() {
    const textarea = fieldRef.current;
    if (!textarea || textarea.disabled) return;
    // Read the live draft from activeAtom rather than the render closure so a
    // synchronous updateChannel + focusChannel call never mistakes a newly
    // populated draft for empty and re-arms the empty-paste sentinel.
    const liveDraftLength = activeChannelKeyRef.current
      ? activeAtom.read(activeChannelKeyRef.current).text.length
      : localDraft.length;
    if (liveDraftLength === 0) {
      setEmptyPasteAnchorActive(true);
    } else {
      setEmptyPasteAnchorActive(false);
    }

    const selection = composerPointerFocusSelection({
      draftLength: liveDraftLength,
      textareaValueLength: textarea.value.length,
    });
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(selection.start, selection.end);
    if (liveDraftLength === 0) {
      const scheduledTextarea = textarea;
      window.requestAnimationFrame(() => {
        const currentTextarea = fieldRef.current;
        if (
          currentTextarea !== scheduledTextarea ||
          currentTextarea.disabled ||
          stripEmptyPasteSentinel(currentTextarea.value).length > 0
        ) {
          return;
        }
        currentTextarea.focus({ preventScroll: true });
        currentTextarea.setSelectionRange(selection.start, selection.end);
      });
      return;
    }
    scheduleTextareaSelection(
      () => fieldRef.current,
      textarea.value,
      selection,
      { preventScroll: true }
    );
  }
  focusComposerTextareaRef.current = focusComposerTextarea;

  function insertClipboardText(text: string, selectionStart: number, selectionEnd: number) {
    if (!text) return;
    const start = Math.max(0, Math.min(selectionStart, localDraft.length));
    const end = Math.max(start, Math.min(selectionEnd, localDraft.length));
    const value = `${localDraft.slice(0, start)}${text}${localDraft.slice(end)}`;
    const nextCursor = start + text.length;
    clearEmptyPasteAnchor();
    setDraftText(value);
    setCursor(nextCursor);
    scheduleTextareaSelection(
      () => fieldRef.current,
      value,
      { start: nextCursor, end: nextCursor }
    );
  }

  /**
   * The one door into the composer for files, whatever produced them. `load`
   * covers the reads that have to happen before the files are even known (the
   * desktop clipboard bridge); the composer counts as busy for that too, so
   * there is no window where files are inbound and Enter still sends.
   */
  async function beginAttachmentIntake(
    load: () => AttachmentDropCandidate[] | Promise<AttachmentDropCandidate[]>
  ): Promise<number> {
    const visitScope = visitScopeRef.current;
    if (!visitScope?.alive) return 0;
    const origin = currentDraftOrigin();
    intakeDepthRef.current += 1;
    setIntakeBusy(true);
    setAttachmentError(null);
    let loading = true;
    const loaded = () => {
      if (!loading) return;
      loading = false;
      intakeDepthRef.current -= 1;
      if (intakeDepthRef.current <= 0) {
        intakeDepthRef.current = 0;
        if (visitScope.alive) setIntakeBusy(false);
      }
    };
    try {
      const candidates = await load();
      // If the reader switched conversations (including A→B→A), sent the draft,
      // or closed this composer while waiting for files, drop the stale pick cleanly.
      if (!visitScope.alive || !isPickLive(origin)) {
        loaded();
        return 0;
      }
      // The rows are committed before the first await below, in the same
      // render as the busy flag clears: there is no moment without either.
      const intake = intakeAttachmentCandidates(candidates);
      loaded();
      return await intake;
    } catch (error) {
      // Drop and the file picker call this fire-and-forget, so a rejection here
      // would surface as an unhandled rejection and nothing else. Whatever rows
      // exist have already been failed by the stage that threw.
      if (visitScope.alive && isPickLive(origin)) {
        setAttachmentError(userErrorMessage(error, "Couldn't attach the file"));
      }
      return 0;
    } finally {
      loaded();
    }
  }

  /** Puts pictures into the draft on the line after the caret, where writing goes on after them. */
  function putPicturesInDraft(pictures: { name: string; ref: string }[]) {
    if (!pictures.length || !writable) return;
    const field = fieldRef.current;
    const draft = field?.value ?? localDraft;
    const next = insertPicturesIntoDraft(draft, field ? field.selectionStart : cursor, pictures);
    setDraftText(next.value);
    setCursor(next.cursor);
    scheduleTextareaSelection(() => fieldRef.current, next.value, { start: next.cursor, end: next.cursor });
  }

  /** The draft as written in the field; a picture whose line was taken out of it takes its file along. */
  function changeDraftFromField(value: string) {
    const kept = new Set(draftPictures(value).map((picture) => resolvePicture(picture.ref)));
    for (const picture of draftPictures(localDraft)) {
      const id = resolvePicture(picture.ref);
      if (kept.has(id)) continue;
      if (pendingAttachments.some((pending) => pending.id === id)) removePendingAttachment(id);
      else if (attachments.some((attachment) => attachment.id === id)) removeAttachment(id);
    }
    setDraftText(value);
  }

  async function intakeAttachmentCandidates(candidates: AttachmentDropCandidate[]): Promise<number> {
    const plan = planAttachmentIntake({
      candidates,
      attachmentsEnabled,
      maxBytes: MAX_ATTACHMENT_BYTES,
      maxBytesLabel: formatFileSize(MAX_ATTACHMENT_BYTES),
      kindOf: channelAttachmentKindForFile,
      nameOf: defaultAttachmentName,
      makeId: () => crypto.randomUUID(),
    });

    // Rows first, awaits after. Everything below this point can take a network
    // round-trip; nothing below it may be the first thing the user sees.
    if (plan.entries.length > 0) {
      setPendingAttachments((current) => [
        ...current,
        ...plan.entries.map<PendingAttachment>((entry) => ({
          id: entry.id,
          name: entry.name,
          kind: entry.kind,
          size: entry.size,
          previewUrl: entry.kind === "image" && !entry.rejection ? pendingPreviewUrl(entry) : undefined,
          status: entry.rejection ? "failed" : "reading",
          progress: 0,
          error: entry.rejection ?? undefined,
          sourceFile: !entry.rejection && (entry.kind === "image" || entry.kind === "video") ? entry.file : undefined,
        })),
      ]);
    }
    if (plan.error) setAttachmentError(plan.error);
    // Pictures are blocks of what is written, put where the caret is (inline-attachments.ts).
    putPicturesInDraft(plan.entries.filter((entry) => entry.kind === "image" && !entry.rejection)
      .map((entry) => ({ name: entry.name, ref: entry.id })));

    const uploadable = plan.entries.filter((entry) => !entry.rejection);
    if (uploadable.length > 0) await uploadAttachmentEntries(uploadable);
    return plan.entries.length;
  }

  async function uploadAttachmentEntries(
    entries: AttachmentIntakeEntry<File>[],
    useOriginalMedia = false,
    replaces?: ChannelAttachment,
  ): Promise<void> {
    const registry = uploadRegistryRef.current;
    if (!registry) return;
    // Claimed before the first await, so a card removed meanwhile is already
    // dead when its task starts.
    for (const entry of entries) {
      registry.begin(entry.id);
      uploadSourcesRef.current.set(entry.id, { entry, original: useOriginalMedia });
    }

    function failEntries(message: string) {
      if (replaces) {
        for (const entry of entries) clearPendingAttachment(entry.id);
        setAttachmentError(message);
        return;
      }
      for (const entry of entries) {
        registry?.settle(entry.id);
        updatePendingAttachment(entry.id, { status: "failed", error: message, progress: 0 });
      }
    }

    // An upload only makes the file exist in the Space; who can see it is set
    // when a message references it, from that message's Channel. So nothing
    // here waits for a Channel, including one a new conversation has not made.
    const spaceId = channel?.spaceId ?? space?.id;
    if (!spaceId || !token) {
      failEntries("Could not prepare the upload.");
      return;
    }

    const run = uploadGateRef.current;
    const uploadToken = token;
    // An open Channel's files are visible to its whole Space, so the scope exists before the Channel does.
    const scope = spaceVisibilityScope(spaceId);
    const uploads = entries.map((entry) =>
      run(() => uploadAttachmentFile(entry, scope, uploadToken, useOriginalMedia, {
        isLive: () => registry.isLive(entry.id),
        track: (request) => registry.trackRequest(entry.id, request),
        onState: (patch) => updatePendingAttachment(entry.id, patch),
      })).then(
        (attachment) => ({ ok: true as const, attachment }),
        (error: unknown) => ({ ok: false as const, error })
      )
    );

    // Uploads overlap, but they are committed in the order the files arrived so
    // a dropped batch keeps the order it was dropped in.
    for (const [index, upload] of uploads.entries()) {
      const entry = entries[index];
      const result = await upload;
      const sent = sentUploadsRef.current.get(entry.id);
      // Checked here as well as inside the task: a card can be removed while an
      // upload that already finished waits its turn to commit.
      if (!registry.isLive(entry.id)) {
        if (result.ok && result.attachment?.url) URL.revokeObjectURL(result.attachment.url);
        sent?.upload.handover.reject(uploadCancelled());
        sentUploadsRef.current.delete(entry.id);
        clearPendingAttachment(entry.id);
        continue;
      }
      // Sent with its message meanwhile: the message takes it, the draft never sees it.
      if (sent) {
        sentUploadsRef.current.delete(entry.id);
        registry.settle(entry.id);
        uploadSourcesRef.current.delete(entry.id);
        if (!result.ok) sent.upload.handover.reject(result.error);
        else if (!result.attachment) sent.upload.handover.reject(uploadCancelled());
        else sent.upload.handover.resolve(result.attachment);
        continue;
      }
      if (!result.ok) {
        if (replaces) {
          clearPendingAttachment(entry.id);
          setAttachmentError(userErrorMessage(result.error, "Couldn't upload the file"));
          continue;
        }
        registry.settle(entry.id);
        updatePendingAttachment(entry.id, {
          status: "failed",
          error: userErrorMessage(result.error, "Couldn't upload the file") ?? "Upload cancelled.",
          progress: 0,
        });
        continue;
      }
      if (!result.attachment) {
        clearPendingAttachment(entry.id);
        continue;
      }
      const uploaded: ComposerChannelAttachment = {
        ...result.attachment,
        ...(entry.kind === "image" || entry.kind === "video"
          ? { sourceMedia: { file: entry.file, original: useOriginalMedia } } : {}),
      };
      clearPendingAttachment(entry.id);
      // A picture in the draft names the file it was put in as; it is this attachment now.
      recordPictureAlias(replaces?.id ?? entry.id, uploaded.id, activeChannelKey);
      if (replaces) {
        updateDraftAttachments(
          (current) => current.map((attachment) => attachment.id === replaces.id ? uploaded : attachment),
          activeChannelKey,
        );
        if (replaces.url) URL.revokeObjectURL(replaces.url);
      } else appendDraftAttachment(uploaded, activeChannelKey);
    }
  }

  // Picked channels and pages are shown by name and sent as their id tokens; a page discussion's anchored passage
  // goes first. Quotes of messages are blocks of the draft itself, so they send where they were put.
  // Pictures are sent by their place among the message's attachments: the draft's files, then those still
  // uploading, in the order the message carries them.
  const sendDraft = () => {
    const places = [...attachments.map((attachment) => attachment.id),
      ...uploadingAttachments.filter((attachment) => !attachment.replacesId).map((attachment) => attachment.id)];
    const typed = sentPictures(composerSendDraft(activeInvocationDraft, localDraft),
      (ref) => { const at = places.indexOf(resolvePicture(ref)); return at < 0 ? undefined : at + 1; });
    return quote ? quotedMessage(quote, typed) : typed;
  };

  async function submitComposer() {
    // Enter reaches here without the Send button's gate: a file still being
    // read would otherwise be left behind while the text goes out.
    const visitScope = visitScopeRef.current;
    if (!canSend || preparingSendRef.current || !visitScope?.alive) return;
    preparingSendRef.current = true;
    setPreparingSend(true);
    setAttachmentError(null);
    const sendChannelId = channel?.id;
    const sentDraft = activeInvocationDraft;
    const sentText = localDraft;
    // Taken in the same render that enabled Send: a file that lands while the
    // send is prepared reaches the message, not a draft that is about to clear.
    const sentAttachments = attachments.map((attachment) => {
      const uploaded = { ...attachment } as ComposerChannelAttachment;
      delete uploaded.sourceMedia;
      return uploaded;
    });
    const uploads = handOverUploads();
    let handedOver = false;
    try {
      const { body, selections } = sendDraft();
      const invocationSelections = await invocationSelectionsEnvelope(body, selections, space?.id ?? channel?.spaceId ?? "");
      if (!visitScope.alive) {
        // The composer moved to another conversation or unmounted, which ends its uploads.
        for (const upload of uploads) {
          sentUploadsRef.current.delete(upload.id);
          upload.cancel();
          upload.release();
        }
        handedOver = true;
        return;
      }
      const ids = new Set(uploads.map((upload) => upload.id));
      if (ids.size) setPendingAttachments((current) => current.filter((attachment) => !ids.has(attachment.id)));
      await onSend({
        body,
        rawText: sentText,
        ...(sendChannelId ? { channelId: sendChannelId } : {}),
        ...(draftIdentity ? { draftIdentity } : {}),
        ...(invocationSelections ? { invocationSelections } : {}),
        attachments: sentAttachments,
        ...(uploads.length ? { uploads } : {}),
      });
      draftRevisionRef.current += 1;
      handedOver = true;
      rememberInput({ userId, spaceId: historySpaceId }, sentDraft, sentText);
    } catch (error) {
      if (visitScope.alive) setAttachmentError(userErrorMessage(error, "Couldn't prepare the message"));
    } finally {
      if (!handedOver) {
        takeBackUploads(uploads);
      }
      preparingSendRef.current = false;
      if (visitScope.alive) setPreparingSend(false);
    }
  }

  /**
   * The files still uploading leave the composer with the message, which
   * shows them with their progress and is appended once they land
   * (sent-upload.ts). Their runs and preview URLs move to a message-owned
   * Scope so leaving the channel never cancels or revokes them.
   */
  function handOverUploads(): SentUpload[] {
    const registry = uploadRegistryRef.current;
    const spaceId = channel?.spaceId ?? space?.id;
    if (!registry || !spaceId || !token) return [];
    const scope = spaceVisibilityScope(spaceId);
    const uploadToken = token;
    const sent: SentUpload[] = [];
    for (const row of uploadingAttachments) {
      const source = uploadSourcesRef.current.get(row.id);
      if (!source || !registry.detach(row.id)) continue;
      // Transfer preview URL ownership out of visitScope into a per-upload Scope.
      const sentScope = createScope("task", `sent-upload:${row.id}`);
      const existingPreview = pendingPreviewsRef.current.get(row.id);
      pendingPreviewsRef.current.delete(row.id);
      const previewHandle = existingPreview ? existingPreview.moveTo(sentScope) : sentScope.objectUrl(source.entry.file);
      const upload = createSentUpload({
        id: row.id,
        preview: {
          id: row.id, kind: row.kind, name: row.name, size: row.size,
          mimeType: source.entry.file.type || "application/octet-stream",
          url: previewHandle.url,
          localMediaBlob: source.entry.file,
        } as ComposerChannelAttachment,
        replacesId: row.replacesId,
        state: { status: row.status as SentUploadState["status"], progress: row.progress },
        cancelHandedOver: () => registry.cancel(row.id),
        releasePreview: () => sentScope.dispose(),
        rerun: (hooks) => uploadAttachmentFile(source.entry, scope, uploadToken, source.original, hooks),
      });
      sentUploadsRef.current.set(row.id, { upload, previewHandle, sentScope });
      sent.push(upload);
    }
    return sent;
  }

  /** The send did not happen: the files come back to the composer as they now stand. */
  function takeBackUploads(sent: SentUpload[]) {
    const visitScope = visitScopeRef.current;
    const ids = new Set(sent.map((upload) => upload.id));
    if (ids.size && visitScope?.alive) {
      setPendingAttachments((current) => current.filter((attachment) => !ids.has(attachment.id)));
    }
    for (const upload of sent) {
      const state = upload.state();
      const entry = sentUploadsRef.current.get(upload.id);
      if (state.status === "uploaded") {
        sentUploadsRef.current.delete(upload.id);
        upload.release();
        void upload.result().then((attachment) => {
          if (upload.replacesId) {
            updateDraftAttachments(
              (current) => current.map((item) => item.id === upload.replacesId ? attachment : item),
              activeChannelKey,
            );
          } else appendDraftAttachment(attachment, activeChannelKey);
        });
        continue;
      }
      const live = state.status !== "failed" && Boolean(entry);
      sentUploadsRef.current.delete(upload.id);
      if (!live && upload.replacesId) {
        // A quality change that failed leaves the draft attachment as it was.
        upload.release();
        continue;
      }
      if (live) uploadRegistryRef.current?.reattach(upload.id);
      let previewUrl: string | undefined;
      if (upload.preview.kind === "image" && entry && visitScope?.alive) {
        entry.previewHandle.moveTo(visitScope);
        pendingPreviewsRef.current.set(upload.id, entry.previewHandle);
        entry.sentScope.dispose();
        previewUrl = entry.previewHandle.url;
      } else {
        upload.release();
      }
      if (!visitScope?.alive) continue;
      setPendingAttachments((current) => [...current, {
        id: upload.id, kind: upload.preview.kind, name: upload.preview.name, size: upload.preview.size,
        previewUrl, replacesId: upload.replacesId,
        ...(live
          ? { status: state.status as PendingAttachment["status"], progress: state.progress }
          : { status: "failed" as const, progress: 0, error: "Couldn't upload the file." }),
      }]);
    }
  }

  /** Resolves to null when the task was cancelled at one of the stage boundaries. */
  async function uploadAttachmentFile(
    entry: AttachmentIntakeEntry<File>,
    uploadScope: string,
    uploadToken: string,
    useOriginalMedia: boolean,
    { isLive, track, onState }: {
      isLive: () => boolean;
      track: (request: AbortableRequest) => boolean;
      onState: (patch: Partial<PendingAttachment>) => void;
    },
  ): Promise<ChannelAttachment | null> {
    // Queued behind the concurrency gate: nothing to abort, so the check is the
    // only thing standing between a removed card and an upload that still runs.
    if (!isLive()) return null;

    let uploadFile = entry.file;
    if (entry.kind === "image" && !useOriginalMedia) {
      const prepared = await prepareImageAttachmentFile(entry.file);
      if (!isLive()) return null;
      if (!prepared) throw new UserFacingProblem("Image must be 1 MB or smaller.");
      uploadFile = prepared;
    }
    if (entry.kind === "video" && !useOriginalMedia) {
      const controller = new AbortController();
      if (!track(controller)) return null;
      uploadFile = await prepareVideoAttachmentFile(entry.file, {
        signal: controller.signal,
        onProgress: (progress) => onState({ status: "compressing", progress }),
      });
      if (!isLive()) return null;
    }
    onState({ name: uploadFile.name || entry.name, size: uploadFile.size });

    onState({ status: "uploading", progress: 4 });
    const uploaded = await uploadChannelAttachment(
      uploadScope,
      uploadToken,
      uploadFile,
      (progress) => onState({ progress }),
      track,
    );
    if (uploaded.kind === "video") {
      // Read the file we actually uploaded, so resized dimensions stay accurate.
      const withMetadata = await attachVideoMetadata(uploadFile, uploaded);
      if (isLive()) return withMetadata;
    } else if (isLive()) {
      return uploaded;
    }
    if (uploaded.url) URL.revokeObjectURL(uploaded.url);
    return null;
  }

  function fileCandidates(files: FileList | readonly File[]): AttachmentDropCandidate[] {
    return Array.from(files).map((file) => ({ file }));
  }

  async function clipboardImageCandidates(
    images: DesktopClipboardImage[]
  ): Promise<AttachmentDropCandidate[]> {
    const candidates: AttachmentDropCandidate[] = [];
    for (const image of images) {
      if (!image.mimeType.startsWith("image/")) continue;
      if (attachmentKind(image.mimeType) !== "image") {
        setAttachmentError("Only PNG, JPEG, WebP, and GIF images are supported.");
        continue;
      }
      const blob = await xmatrixRawResponse(image.dataUrl).then((response) => response.blob()).catch(() => null);
      if (!blob || blob.size <= 0) {
        setAttachmentError("Failed to read the pasted image.");
        continue;
      }
      candidates.push({
        file: new File([blob], image.name || "pasted-image", { type: image.mimeType }),
      });
    }
    return candidates;
  }

  async function pasteNativeClipboardImages(): Promise<boolean> {
    const bridge = getDesktopBridge();
    if (!bridge?.getClipboardImages) return false;

    const accepted = await beginAttachmentIntake(async () => {
      const nativeClipboardImages = await bridge.getClipboardImages!();
      return nativeClipboardImages.length > 0 ? clipboardImageCandidates(nativeClipboardImages) : [];
    });
    return accepted > 0;
  }

  async function addPastedImages(event: ClipboardEvent, target: ComposerField) {
    const files = pastedImageFiles(event.clipboardData);
    if (files.length > 0) {
      event.preventDefault();
      await beginAttachmentIntake(() => fileCandidates(files));
      return;
    }

    if (!event.clipboardData) {
      return;
    }

    const bridge = getDesktopBridge();
    if (!bridge?.getClipboardImages) {
      return;
    }

    const text = stripEmptyPasteSentinel(event.clipboardData.getData("text/plain") || event.clipboardData.getData("text"));
    const selectionStart = emptyPasteAnchorActive ? 0 : target.selectionStart ?? localDraft.length;
    const selectionEnd = emptyPasteAnchorActive ? 0 : target.selectionEnd ?? selectionStart;
    const hasText = clipboardHasTextPayload(event.clipboardData);
    event.preventDefault();

    const addedImage = await pasteNativeClipboardImages();
    if (addedImage) {
      clearEmptyPasteAnchor();
    }
    if (!addedImage && hasText) {
      insertClipboardText(text, selectionStart, selectionEnd);
    }
  }

  function changeAttachmentOriginal(attachment: ChannelAttachment, original: boolean) {
    const source = (attachment as ComposerChannelAttachment).sourceMedia;
    if (!source || pendingAttachments.some((pending) => pending.replacesId === attachment.id)) return;
    const entry: AttachmentIntakeEntry<File> = {
      id: crypto.randomUUID(), file: source.file, name: source.file.name,
      kind: attachment.kind, size: source.file.size, rejection: null,
    };
    setAttachmentError(null);
    const previewUrl = entry.kind === "image" ? pendingPreviewUrl(entry) : undefined;
    setPendingAttachments((current) => [...current, {
      id: entry.id, name: entry.name, kind: entry.kind, size: entry.size,
      previewUrl,
      status: "reading", progress: 0, replacesId: attachment.id, original,
    }]);
    void uploadAttachmentEntries([entry], original, attachment);
  }

  /** A picture of the draft, drawn where the draft put it as its card is in the strip. */
  function renderPicture(ref: string) {
    const id = resolvePicture(ref);
    const pending = pendingAttachments.find((attachment) => attachment.id === id);
    if (pending) return renderPendingAttachment(pending);
    const attachment = attachments.find((item) => item.id === id);
    return attachment ? renderDraftAttachment(attachment) : null;
  }

  /** Takes a picture's lines out of the draft along with its file. */
  function dropPictureLines(id: string) {
    const field = fieldRef.current;
    const draft = field?.value ?? localDraft;
    const lines = draft.split("\n");
    const removed = new Set(draftPictures(draft).filter((picture) => resolvePicture(picture.ref) === id)
      .map((picture) => picture.line));
    const kept = lines.filter((_line, index) => !removed.has(index));
    if (kept.length !== lines.length) setDraftText(kept.join("\n"));
  }

  /** Same document media frames as Channel read/edit — no separate composer chip size. */
  function renderDraftAttachment(attachment: ChannelAttachment) {
    const replacement = pendingAttachments.find((pending) => pending.replacesId === attachment.id);
    if (replacement) return renderPendingAttachment(replacement, attachment.id);
    return attachment.kind === "video" ? (
      <div
        key={attachment.id}
        className={cn("group/attachment min-w-0", MESSAGE_VIDEO_ATTACHMENT_CLASS)}
        style={messageVideoAspectStyle(attachment.width, attachment.height)}
      >
        {attachment.url ? (
          <video
            src={attachment.url}
            poster={attachment.thumbnailUrl}
            controls
            playsInline
            preload="metadata"
            className="absolute inset-0 block h-full w-full bg-black object-contain"
          />
        ) : attachment.thumbnailUrl ? (
          <LoadingImage src={attachment.thumbnailUrl} alt={attachment.name} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-black text-white"><Video className="size-7" /></div>
        )}
        {renderOriginalOption(attachment)}
        <button
          type="button"
          title="Remove attachment"
          aria-label={`Remove ${attachment.name}`}
          onClick={() => removeDraftFile(attachment.id)}
          className={MESSAGE_MEDIA_REMOVE_BUTTON_CLASS}
        >
          <X className="size-3.5" />
        </button>
      </div>
    ) : attachment.kind === "markdown" || attachment.kind === "file" ? (
      <div
        key={attachment.id}
        className="group relative flex h-20 w-44 shrink-0 overflow-hidden rounded-md border border-border bg-muted"
      >
        <div className="flex size-20 shrink-0 items-center justify-center bg-background text-muted-foreground">
          {attachment.kind === "markdown" ? <FileText className="size-7" /> : <Paperclip className="size-7" />}
        </div>
        <ReadyAttachmentDetails attachment={attachment} separator="-" onRemove={() => removeDraftFile(attachment.id)} />
      </div>
    ) : (
      <div
        key={attachment.id}
        className={cn("composer-image-attachment group/img", MESSAGE_IMAGE_ATTACHMENT_CLASS)}
      >
        <button
          type="button"
          aria-label={`Open ${attachment.name}`}
          className="block h-full w-full cursor-zoom-in"
          data-lightbox-origin={attachment.id}
          onClick={() => setOpenComposerImageId(attachment.id)}
        >
          <LoadingImage
            src={attachment.url ?? attachment.dataUrl ?? ""}
            alt={attachment.name}
            className="block aspect-square w-full rounded-[inherit] object-cover"
          />
        </button>
        {renderOriginalOption(attachment)}
        <button
          type="button"
          title="Remove attachment"
          aria-label={`Remove ${attachment.name}`}
          onClick={() => removeDraftFile(attachment.id)}
          className={cn("composer-image-remove opacity-100", MESSAGE_MEDIA_REMOVE_BUTTON_CLASS)}
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  function renderPendingAttachment(attachment: PendingAttachment, key = attachment.id) {
    return <PendingAttachmentCard key={key} attachment={attachment}
      onOpen={() => setOpenComposerImageId(attachment.id)}
      onOriginalChange={attachmentsEnabled && writable && !sending && !preparingSend && attachment.status === "failed" && attachment.sourceFile ? (original) => {
        const file = attachment.sourceFile!;
        removePendingAttachment(attachment.id);
        setAttachmentError(null);
        const entry = { id: crypto.randomUUID(), file, name: file.name, kind: attachment.kind, size: file.size, rejection: null };
        // Its picture in the draft is the new upload's.
        recordPictureAlias(attachment.id, entry.id);
        const previewUrl = entry.kind === "image" ? pendingPreviewUrl(entry) : undefined;
        setPendingAttachments((current) => [...current, { ...entry, sourceFile: file, previewUrl, original, status: "reading", progress: 0 }]);
        void uploadAttachmentEntries([entry], original);
      } : undefined}
      onRemove={() => {
        removePendingAttachment(attachment.id);
        dropPictureLines(attachment.id);
      }} />;
  }

  function renderOriginalOption(attachment: ChannelAttachment) {
    const source = (attachment as ComposerChannelAttachment).sourceMedia;
    return source ? <AttachmentOriginalOption name={source.file.name} checked={source.original}
      onChange={attachmentsEnabled && writable && !sending && !preparingSend
        ? (original) => changeAttachmentOriginal(attachment, original) : undefined} /> : null;
  }

  /** The reader took a file out: its picture leaves the draft with it. */
  function removeDraftFile(id: string) {
    removeAttachment(id);
    dropPictureLines(id);
  }

  function removeAttachment(id: string) {
    const attachment = attachments.find((item) => item.id === id);
    if (attachment?.url) URL.revokeObjectURL(attachment.url);
    for (const pending of pendingAttachments) {
      if (pending.replacesId === id) removePendingAttachment(pending.id);
    }
    updateDraftAttachments((current) => current.filter((attachment) => attachment.id !== id));
  }

  function appendDraftAttachment(attachment: ChannelAttachment, targetKey: ChannelKey | null = activeChannelKeyRef.current) {
    updateDraftAttachments((current) => [...current, attachment], targetKey);
  }

  function updatePendingAttachment(id: string, patch: Partial<PendingAttachment>) {
    const sent = sentUploadsRef.current.get(id);
    if (sent) {
      if (patch.status !== undefined || patch.progress !== undefined) {
        sent.upload.handover.update({
          ...(patch.status && patch.status !== "failed" ? { status: patch.status } : {}),
          ...(patch.progress !== undefined ? { progress: patch.progress } : {}),
        });
      }
      return;
    }
    if (!visitScopeRef.current?.alive) return;
    setPendingAttachments((current) =>
      current.map((attachment) => (attachment.id === id ? { ...attachment, ...patch } : attachment))
    );
  }

  function removePendingAttachment(id: string) {
    // Tombstone rather than abort-only: at this moment the task may be queued or
    // compressing, with no request to abort and nothing else to stop it landing.
    uploadRegistryRef.current?.cancel(id);
    clearPendingAttachment(id);
  }

  function pendingPreviewUrl(entry: AttachmentIntakeEntry<File>): string | undefined {
    const scope = visitScopeRef.current;
    if (!scope?.alive) return undefined;
    const managed = scope.objectUrl(entry.file);
    pendingPreviewsRef.current.set(entry.id, managed);
    return managed.url;
  }

  function clearPendingAttachment(id: string) {
    pendingPreviewsRef.current.get(id)?.revoke();
    pendingPreviewsRef.current.delete(id);
    uploadRegistryRef.current?.settle(id);
    uploadSourcesRef.current.delete(id);
    if (visitScopeRef.current?.alive) {
      setPendingAttachments((current) => current.filter((attachment) => attachment.id !== id));
    }
  }

  // Drops are collected by the window-wide drop surface; the composer only says
  // it is the place they should land. Owning listeners here is what used to make
  // the input strip the sole target in a full-screen window.
  const { isDropTarget } = useAttachmentDropSink({
    id: composerDropSinkId,
    active: attachmentsEnabled && writable,
    priority: compact ? 1 : 0,
    label: channel?.name ? `#${channel.name}` : null,
    onCandidates: (candidates) => {
      void beginAttachmentIntake(() => candidates);
    },
  });

  function currentDraftOrigin(): DraftPickOrigin {
    return {
      ownerId: composerOwnerId,
      draftRevision: draftRevisionRef.current,
      scope: composerIdentity,
    };
  }

  function isPickLive(origin: DraftPickOrigin | null, requireOrigin = false): boolean {
    return isDraftPickCurrent(origin, {
      ownerId: composerOwnerId,
      mounted: Boolean(visitScopeRef.current?.alive),
      draftRevision: draftRevisionRef.current,
      scope: composerIdentity,
      requireOrigin,
    });
  }

  function openComposerFileInput(source?: NativeAttachmentPickerSource) {
    if (nativeInputBusy) return;
    const origin = currentDraftOrigin();
    if (source) {
      openNativeAttachmentPanel({
        source,
        origin,
        deliver: (files, pickOrigin) => {
          const picked = files ? fileCandidates(files) : [];
          if (picked.length > 0 && isPickLive(pickOrigin, true)) {
            void beginAttachmentIntake(() => picked);
          }
        },
      });
      return;
    }
    pendingFileInputPickRef.current = origin;
    clearPendingAttachmentSource();
    fileInputRef.current?.click();
  }

  function pickNativeAttachments(source: NativeAttachmentPickerSource) {
    setAttachmentMenuActive(null);
    openComposerFileInput(source);
  }

  function handleAttachButtonClick() {
    if (!attachmentsEnabled || !writable || nativeInputBusy) return;
    const bridge = getDesktopBridge();
    if (bridge?.nativeAttachmentOpenPanel) {
      setInputHistory(null);
      dismissCompletion();
      setAttachmentMenuActive((current) => (current === null ? -1 : null));
      return;
    }
    openComposerFileInput();
  }

  function composerPanelKeyDown(event: ComposerKeyEvent): boolean {
    if (attachmentMenuOpen && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !isImeKeyDown(event.nativeEvent)) {
      const step = attachmentPanelKey({
        open: true,
        active: attachmentMenuActive ?? -1,
        key: event.key,
      });
      if (step) {
        event.preventDefault();
        if (step.pick) pickNativeAttachments(step.pick);
        else setAttachmentMenuActive(step.active);
        return true;
      }
    }
    return inputHistoryKeyDown(event);
  }

  function focusComposerTextareaFromPointer(event: ReactPointerEvent<HTMLElement>) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (
      target.closest(
        "a, button, input, label, textarea, select, [role='button'], [contenteditable='true'], .composer-image-attachment"
      )
    ) {
      return;
    }

    focusComposerTextarea();
  }

  const paperBlock = documentBlockMode || inlineBlockMode;
  const explicitEval = inlineBlockMode
    ? requiresExplicitEval(localDraft)
    : documentBlockMode && (localDraft.includes("\n") || /^```/m.test(localDraft.trim()));
  const useEvalButton = inlineBlockMode || explicitEval;

  return (
    <div
      ref={composerRef}
      data-document-composer={paperBlock ? (inlineBlockMode ? "inline" : "tail") : undefined}
      onBlur={onBlurEmpty ? (event) => {
        const nextTarget = event.relatedTarget instanceof Element ? event.relatedTarget : null;
        if (nextTarget && event.currentTarget.contains(nextTarget)) return;
        if (nextTarget?.closest("[role='listbox'], [role='menu'], [role='dialog'], [role='alertdialog'], .app-mention-suggestions, [data-testid='composer-reference-suggestions']")) {
          return;
        }
        if (attachmentMenuOpen || composingIme || pendingFileInputPickRef.current) return;
        const liveDraft = activeChannelKeyRef.current ? activeAtom.read(activeChannelKeyRef.current) : activeDraft;
        if (
          liveDraft.text.length > 0 ||
          liveDraft.attachments.length > 0 ||
          pendingAttachments.length > 0 ||
          liveDraft.replyTarget !== null ||
          liveDraft.discussionQuote !== null
        ) {
          return;
        }
        onBlurEmpty();
      } : undefined}
      className={cn(
        compact
          ? "app-thread-composer w-full shrink-0 bg-transparent px-0 pb-0 pt-0"
          : documentBlockMode
            ? "app-composer app-composer-document-tail shrink-0 bg-transparent px-0 pb-2 pt-1"
            : "app-composer shrink-0 px-3 pb-2 pt-2 sm:px-5 sm:pb-5 sm:pt-3 md:px-[var(--app-doc-inset,1.25rem)]",
      )}
    >
      {error && <p className="mb-2 text-sm font-medium text-destructive">{error}</p>}
      {attachmentError && <p className="mb-2 text-sm font-medium text-destructive">{attachmentError}</p>}
      {showSelectedAgentsStrip && Boolean(activeInvocationDraft?.bindings.some(isAgentBinding)) && <div aria-label="Selected Agents" className="mb-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
        {activeInvocationDraft?.bindings.filter(isAgentBinding).map(binding => <span key={`${binding.start}:${binding.end}`}>
          {binding.label ?? binding.text}
        </span>)}
      </div>}
      {!channel || isJoined ? null : (
        <div className="mb-2 flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <span>Join this channel before sending messages.</span>
        </div>
      )}
      {replyTarget && writeTargetMode === "under" && (
        <div
          data-testid="composer-write-under-banner"
          data-target-message-id={replyTarget.messageId ?? replyTarget.id}
          className="mx-1 mb-2 flex items-center gap-1.5 rounded-[11px] border border-[oklch(0.42_0.11_66/0.18)] bg-[color-mix(in_oklch,oklch(0.76_0.095_75)_16%,var(--background))] px-3 py-1.5 text-[12px] text-foreground shadow-none"
        >
          <CornerDownRight className="size-3.5 shrink-0 text-[oklch(0.42_0.11_66)]" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">
            Writing under{" "}
            <strong className="font-semibold text-[oklch(0.42_0.11_66)]">
              “{foldedDiscussionBody(replyTarget.body) || replyTarget.author}”
            </strong>
          </span>
          <button
            type="button"
            title="Return to end of document"
            aria-label="Cancel write here"
            onClick={handleCancelReply}
            className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          const pickOrigin = pendingFileInputPickRef.current;
          pendingFileInputPickRef.current = null;
          clearPendingAttachmentSource();
          const picked = event.target.files ? fileCandidates(event.target.files) : [];
          event.target.value = "";
          if (picked.length > 0 && isPickLive(pickOrigin, Boolean(getDesktopBridge()?.nativeAttachmentOpenPanel))) {
            void beginAttachmentIntake(() => picked);
          }
        }}
      />
              <ComposerInputAuthority
          draftKey={composerIdentity ?? undefined}
          density={compact ? "compact" : "default"}
          panelPlacement={panelPlacement}
          draft={localDraft}
          onDraftChange={setDraftText}
          onInvocationSelect={selectInvocation}
          onReferenceSelect={selectReference}
          referenceRanges={referenceRanges}
          renderPicture={renderPicture}
          channel={channel}
          space={space}
          token={token}
          workspaces={workspaces}
          localContext={localContext}
          enabled={writable}
          instanceTargetScope={instanceTargetScope}
          disabled={!writable}
          sending={sending || preparingSend}
          canSend={canSend}
          onSend={() => void submitComposer()}
          selectedWorkspaceId={selectedWorkspaceId}
          onWorkspaceSelect={handleWorkspaceSelect}
          onConfigureAppConnector={() => {
            if (space) onOpenAppsForSpace(space.id);
          }}
          onEditHarnessProfile={onEditHarnessProfile}
          completionApiRef={completionApiRef}
          fieldRef={fieldRef}
          placeholder={placeholder || (channel && !isJoined ? "Join channel to send" : undefined)}
          rotatingHint={rotatingHint}
          ariaLabel={ariaLabel || "Message composer"}
          sendTitle={useEvalButton ? "Eval" : (sendTitle || "Send")}
          sendLabel={useEvalButton ? "Eval" : undefined}
          sendAction={useEvalButton ? "eval-draft" : undefined}
          paperBlock={paperBlock}
          explicitEval={explicitEval}
          sendIcon={sendIcon}
          onEscape={onEscape}
          boxClassName={cn(isDropTarget && "border-primary ring-2 ring-primary/20")}
          onBoxPointerDown={focusComposerTextareaFromPointer}
          fieldValue={emptyPasteAnchorActive && localDraft.length === 0 ? EMPTY_COMPOSER_PASTE_SENTINEL : localDraft}
          onFieldChange={(text, field) => {
            const value = stripEmptyPasteSentinel(text);
            if (value.length > 0) {
              clearEmptyPasteAnchor();
            }
            if (attachmentMenuOpen) setAttachmentMenuActive(null);
            changeDraftFromField(value);
            syncCursor(field);
          }}
          onFieldBeforeInput={(event, field) => {
            if (isComposerImeBeforeInput(event)) {
              clearEmptyPasteAnchorForIme(field);
            }
          }}
          onFieldCompositionStart={(field) => {
            setComposingIme(true);
            clearEmptyPasteAnchorForIme(field);
          }}
          onFieldCompositionEnd={() => {
            setComposingIme(false);
          }}
          onFieldFocus={(field) => {
            primeEmptyPasteAnchor(field);
          }}
          onFieldBlur={() => {
            setInputHistory(null);
            if (localDraft.length === 0) {
              clearEmptyPasteAnchor();
            }
          }}
          onFieldTouchStart={(field) => {
            primeEmptyPasteAnchor(field);
          }}
          onFieldPointerDown={(event, field) => {
            if (event.pointerType === "touch" || event.pointerType === "pen") {
              primeEmptyPasteAnchor(field);
            }
          }}
          onFieldPointerUp={(_event, field) => {
            if (localDraft.length > 0) return;
            const selection = emptyPasteAnchorSelection(localDraft.length);
            field.setSelectionRange(selection.start, selection.end);
            setCursor(selection.start);
          }}
          onFieldClick={(field) => {
            if (localDraft.length > 0) return;
            // Native touch selection may run after pointerup. Click is the last
            // event in that gesture, so enforce the empty-paste caret here too.
            const selection = emptyPasteAnchorSelection(localDraft.length);
            field.setSelectionRange(selection.start, selection.end);
            setCursor(selection.start);
          }}
          onFieldPaste={(event, field) => {
            void addPastedImages(event, field);
          }}
          panel={attachmentMenuOpen ? (
            <ComposerAttachmentPanel
              id={attachmentMenuId}
              active={attachmentMenuActive ?? -1}
              disabled={!attachmentsEnabled || intakeBusy}
              onSelect={pickNativeAttachments}
            />
          ) : inputHistory ? (
            <ComposerInputHistoryPanel entries={inputHistory.entries} active={inputHistory.active}
              onPick={putInputHistoryEntry} />
          ) : null}
          panelKey={attachmentMenuOpen ? "attach" : inputHistory ? "history" : "closed"}
          onKeyDownFirst={composerPanelKeyDown}
          onKeyDownExtra={(event) => {
            if (
              (event.key === "Backspace" || event.key === "Delete") &&
              localDraft.length === 0 &&
              attachments.length > 0
            ) {
              event.preventDefault();
              removeAttachment(attachments[attachments.length - 1].id);
            }
          }}
          inputLeading={
            <div className="composer-inline-actions composer-attach flex shrink-0 items-center text-muted-foreground">
              <ComposerIcon
                label="Attach file"
                icon={Paperclip}
                disabled={!attachmentsEnabled || nativeInputBusy}
                active={attachmentMenuOpen}
                ariaExpanded={attachmentMenuOpen ? true : undefined}
                ariaControls={attachmentMenuOpen ? attachmentMenuId : undefined}
                preserveFocus
                onClick={handleAttachButtonClick}
              />
            </div>
          }
          boxHeader={
            <>
              {boxLead}
              {browserPage && !isExtensionInlinePopover() && (
                /* The page this message goes with: not a file, a page the Agent reads (`xmatrix browse`). It is
                   drawn as the conversation's page bookmarks are (conversation-page-cards.tsx). */
                <div className="px-2 pt-2">
                  <div className="conversation-page-bookmark composer-browser-page flex flex-1 items-start gap-1.5 min-w-[13rem] max-w-[22rem] px-2 py-1.5 border-0 rounded-lg bg-transparent text-foreground text-left cursor-default transition-colors duration-120 hover:bg-white [&_.app-page-reference-chip-icon]:flex-none [&_.app-page-reference-chip-icon]:size-[14px] [&_.app-page-reference-chip-icon]:mt-[3px] [&_.app-page-reference-chip-icon]:mr-0 [&_.app-page-reference-chip-icon]:text-muted-foreground [&_.app-page-reference-chip-label]:flex [&_.app-page-reference-chip-label]:flex-1 [&_.app-page-reference-chip-label]:flex-col [&_.app-page-reference-chip-label]:gap-[1px] [&_.app-page-reference-chip-label]:min-w-0 [&_.app-page-reference-chip-label]:[overflow-wrap:normal]" title={browserPage.href}>
                    <span className="app-page-reference-chip-icon [&_svg]:block [&_svg]:size-full" aria-hidden="true"><Globe /></span>
                    <span className="app-page-reference-chip-label min-w-0">
                      <span className="conversation-page-bookmark-head flex min-w-0 items-baseline gap-2">
                        <span className="conversation-page-bookmark-title flex-1 min-w-0 truncate text-[13px] font-medium leading-[20px]">
                          {browserPage.title || new URL(browserPage.href).host}
                        </span>
                      </span>
                      <span className="conversation-page-bookmark-detail truncate text-[12px] leading-[18px] text-muted-foreground">{new URL(browserPage.href).host}</span>
                    </span>
                    <button type="button" title="Don't send this page" aria-label="Don't send this page"
                      onClick={leaveOutEmbedBrowserPage}
                      className="-my-0.5 -mr-1.5 flex size-6 flex-none shrink-0 self-center items-center justify-center rounded-[6px] text-muted-foreground hover:text-foreground">
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {(attachments.some((attachment) => !inlinedPictures.has(attachment.id))
                || pendingAttachments.some((attachment) => !attachment.replacesId && !inlinedPictures.has(attachment.id))) && (
                <div ref={attachmentStripRef} className="flex gap-2 overflow-x-auto px-3 py-3">
                  {pendingAttachments.filter((attachment) => !attachment.replacesId && !inlinedPictures.has(attachment.id))
                    .map((attachment) => renderPendingAttachment(attachment))}
                  {attachments.filter((attachment) => !inlinedPictures.has(attachment.id)).map(renderDraftAttachment)}
                </div>
              )}
              {openComposerImage && (
                <ImageGalleryLightbox
                  images={composerImages}
                  activeId={openComposerImage.id}
                  onActiveChange={setOpenComposerImageId}
                  onClose={() => setOpenComposerImageId(null)}
                  originFor={(id) => composerRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(id)}"]`) ?? null}
                />
              )}
            </>
          }
          afterSend={afterSend}
          inputTrailing={
            inlineActions ? (
              <div className="composer-inline-actions flex shrink-0 items-center gap-1 text-muted-foreground">
                {inlineActions}
              </div>
            ) : null
          }
        />
    </div>
  );
});

export function ComposerIcon({
  label,
  icon: Icon,
  disabled,
  active,
  ariaExpanded,
  ariaControls,
  preserveFocus,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  active?: boolean;
  ariaExpanded?: boolean;
  ariaControls?: string;
  preserveFocus?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      disabled={disabled}
      onMouseDown={preserveFocus ? (event) => event.preventDefault() : undefined}
      onClick={onClick}
      className={cn(
        "composer-icon app-composer-inline-icon flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
        active && "!bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)] hover:!bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)] !shadow-none ![backdrop-filter:none] ![-webkit-backdrop-filter:none] text-foreground"
      )}
    >
      <Icon className="size-[18px] stroke-[1.75]" />
    </button>
  );
}

/** Messages or in-place edits landed since a summary was written (backed by MoonBit core). */
function summaryStaleness(
  source: ChannelSummarySource | undefined,
  historyHeadSequence: number | undefined,
  currentContentRevision: number | undefined,
): { newerMessages: number; editedSince: boolean } {
  const { newerMessages, editedSince } = channelAboutWatermarkStaleness({
    hasSummary: true,
    hasSource: source !== undefined,
    currentSequence: historyHeadSequence ?? 0,
    ...(source?.throughSequence !== undefined ? { throughSequence: source.throughSequence } : {}),
    ...(currentContentRevision !== undefined ? { currentContentRevision } : {}),
    ...(source?.throughContentRevision !== undefined
      ? { throughContentRevision: source.throughContentRevision }
      : {}),
  });
  return { newerMessages, editedSince };
}

export const ChannelDetails = memo(function ChannelDetails({
  channel: catalogChannel,
  space,
  workspaces,
  token,
  connectorRevision,
  currentUserMemberId,
  currentUserId,
  timeline,
  timelineScrollRef,
  events,
  stoppingAgentInstanceIds,
  reborningAgentInstanceIds,
  onStopAgentInstance,
  onInterruptAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onOpenAgentTrace,
  onJumpToMessage,
  onRunChannelCommand,
  onPrefillCommand,
  onManageApps,
  onRenameChannel,
  renamingChannel = false,
  onVisibilityChange,
  updatingVisibility = false,
  onDeleteChannel,
  onOpenSearch,
  onOpenPage,
  wideOnly = false,
  mobileOverlayOpen = false,
  mobileOverlayMode = "details",
  onCloseMobileOverlay,
  canEditCollaborators = false,
  collaboratorMachines,
  webPages = [],
  channelCreating = false,
  hasOlderMessages = true,
}: ChannelDetailsAgentControlsProps & {
  /**
   * The web pages this reader was on when they wrote here (the Chrome side panel's browserPage), latest first:
   * a way back to the page the conversation is about. The reader's own only (Daniel 2026-11-24): someone else's
   * browsing is not shown to them here.
   */
  webPages?: readonly { title: string; href: string }[];
  channel: ChannelSnapshot | null;
  space: SerializedSpace | null;
  /** Registered working directories, the only record that knows a repository. */
  workspaces: SerializedWorkspace[];
  token?: string;
  connectorRevision?: string;
  currentUserMemberId: string;
  currentUserId?: string;
  timelineScrollRef?: React.RefObject<HTMLDivElement | null>;
  /**
   * Post a command (`@github:subscribe:…`, `@agent:1 /model …`) as a message in
   * this channel. One decision is one message; a command that needs several
   * statements writes them as lines of that one message.
   */
  onRunChannelCommand?: (body: string) => void;
  onManageApps: () => void;
  onRenameChannel?: (name: string) => void;
  renamingChannel?: boolean;
  onVisibilityChange?: (mode: "open" | "closed") => void;
  updatingVisibility?: boolean;
  onDeleteChannel?: () => void;
  onOpenSearch?: () => void;
  onOpenPage?: (pageId: string, blockId?: string | null) => void;
  wideOnly?: boolean;
  /** Mobile "More" or Collaborators entry: present this rail as a full-screen paper sheet. */
  mobileOverlayOpen?: boolean;
  mobileOverlayMode?: "details" | "runs" | "collaborators";
  onCloseMobileOverlay?: () => void;
  canEditCollaborators?: boolean;
  collaboratorMachines?: readonly { readonly id?: string; readonly machineId?: string; readonly name?: string; readonly displayName?: string }[];
  channelCreating?: boolean;
  hasOlderMessages?: boolean;
}) {
  // The catalog's copy carries no Instances; the Agents list reads the live store.
  const channel = useRealtimeChannel(catalogChannel);
  const machineCatalog = useAgentRegistrationCatalog(space?.id ?? "", token ?? "", Boolean(space?.id && token));
  const [aboutSummaryBusy, setAboutSummaryBusy] = useState(false);
  const [aboutSummaryError, setAboutSummaryError] = useState<string | null>(null);
  const [mobileEditingName, setMobileEditingName] = useState(false);
  const [mobileDraftName, setMobileDraftName] = useState("");
  const [mobileConfirmPrivate, setMobileConfirmPrivate] = useState(false);
  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;
  useEffect(() => {
    setAboutSummaryError(null);
    setMobileEditingName(false);
    setMobileConfirmPrivate(false);
  }, [channelId]);

  const closeOverlayOnPhoneOnly = useCallback(() => {
    if (!onCloseMobileOverlay) return;
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) return;
    onCloseMobileOverlay();
  }, [onCloseMobileOverlay]);
  const handlePrefillInDetails = useMemo(
    () => mobileOverlayOpen && onCloseMobileOverlay && onPrefillCommand
      ? (commandPrefix: string) => {
          onCloseMobileOverlay();
          onPrefillCommand(commandPrefix);
        }
      : onPrefillCommand,
    [mobileOverlayOpen, onCloseMobileOverlay, onPrefillCommand],
  );
  const handleRunCommandInDetails = useMemo(
    () => mobileOverlayOpen && onCloseMobileOverlay && onRunChannelCommand
      ? (body: string) => {
          closeOverlayOnPhoneOnly();
          onRunChannelCommand(body);
        }
      : onRunChannelCommand,
    [closeOverlayOnPhoneOnly, mobileOverlayOpen, onCloseMobileOverlay, onRunChannelCommand],
  );
  const handleSelectCollaboratorTagOption = useCallback(
    async (instance: SerializedAgentInstance, selection: AgentInstanceTagSelection) => {
      if (!token || !channel) return;
      const declaration = buildCollaboratorAttributeUpdateDeclaration({
        channel,
        instance,
        chipId: selection.chipId,
        value: selection.value,
        machines: collaboratorMachines,
      });
      if (!declaration) {
        throw new Error(`Couldn't locate collaborator slot for ${selection.chipId}`);
      }
      const payload = await xmatrixApiRequest<CollaboratorReconcileResponse>({
        url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channel.id),
        token,
        method: "POST",
        body: { declaration },
      });
      if (!payload.ok) {
        const firstError =
          payload.applied?.find((entry) => entry.status === "error")?.detail ||
          payload.errors?.[0]?.message ||
          `Couldn't update ${selection.chipId}`;
        throw new Error(firstError);
      }
    },
    [channel, collaboratorMachines, token],
  );
  const renderAgentChips = useCallback(
    ({ instance, usageLimit }: {
      instance: SerializedAgentInstance;
      usageLimit?: UsageLimitSummary;
      mention?: string;
      onAfterPrefill?: () => void;
    }) => (
      <LiveAgentPresentationChips
        instance={instance}
        usageLimit={usageLimit}
        onSelectTagOption={
          canEditCollaborators && token
            ? (selection) => handleSelectCollaboratorTagOption(instance, selection)
            : undefined
        }
      />
    ),
    [canEditCollaborators, handleSelectCollaboratorTagOption, token],
  );
  const connectorsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: currentUserMemberId || "anonymous" },
      "channel-app-connections",
      [channelSpaceId ?? null, channelId ?? null, connectorRevision ?? null],
    ),
    staleTime: 60_000,
    queryFn: ({ signal }) => xmatrixHubRead<{
      connections?: SerializedAppConnectorConnection[];
    }>({
      hubPath: HUB_ROUTES.space_app_connections(channelSpaceId!, channelId!),
      webUrl: WEB_PROXY_ROUTES.space_app_connections(channelSpaceId!, channelId!),
      token: token ?? "",
      signal,
    }).then((payload) => payload.connections ?? []),
    enabled: Boolean(token && channelId && channelSpaceId && !channelCreating),
  });
  const queryClient = useQueryClient();
  const connectorConnections = connectorsQuery.data ?? [];
  const linkedMemoryPages = useConversationPages({
    spaceId: channelSpaceId ?? "",
    conversationId: channelId ?? "",
    token: channelSpaceId && channelId && !channelCreating ? (token ?? null) : null,
  });
  const unlinkMemoryMutation = useMutation({
    mutationFn: (pageId: string) =>
      pageApi.unlinkPage(channelSpaceId!, token!, { conversationId: channelId!, pageId }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain(
          { userId: currentUserId ?? "anonymous" },
          "conversation-page-links",
          [channelSpaceId ?? "", channelId ?? ""],
        ),
      }),
  });
  const runsOnlyOverlay = Boolean(
    mobileOverlayOpen && (mobileOverlayMode === "runs" || mobileOverlayMode === "collaborators"),
  );
  const channelOutlineQuery = useQuery({
    queryKey: ["channel-outline", channelId],
    enabled: Boolean(channelId && !runsOnlyOverlay && !channelCreating && hasOlderMessages),
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      xmatrixHubRead<ChannelOutlineResponse>({
        hubPath: HUB_ROUTES.channel_outline(channelId!),
        webUrl: WEB_PROXY_ROUTES.channel_outline(channelId!),
        token: token ?? "",
        signal,
      }).then((result) => (Array.isArray(result?.entries) ? result.entries : [])),
  });
  const channelOutlineEntries = useMemo(
    () => mergeChannelOutlineEntries(
      channelOutlineQuery.data,
      timeline ?? [],
      (row) => messageAnchorId(row as TimelineItem),
    ),
    [channelOutlineQuery.data, timeline],
  );
  const timelineRowsByAnchorId = useMemo(() => {
    const map = new Map<string, TimelineItem>();
    for (const row of timeline ?? []) {
      const anchorId = messageAnchorId(row);
      if (anchorId) map.set(anchorId, row);
    }
    return map;
  }, [timeline]);
  const getChannelOutlineScrollContainer = useCallback(
    () =>
      timelineScrollRef?.current
      ?? (typeof document !== "undefined" ? document.querySelector<HTMLElement>(".app-message-timeline") : null),
    [timelineScrollRef],
  );
  const measureChannelOutlineHeadings = useCallback(
    (container: HTMLElement): readonly OutlineHeadingSample[] => {
      const containerTop = container.getBoundingClientRect().top;
      const samples: OutlineHeadingSample[] = [];
      const headingsByHost = new Map<string, NodeListOf<HTMLElement> | null>();
      for (const entry of channelOutlineEntries) {
        if (!entry.anchorId) continue;
        let headings = headingsByHost.get(entry.anchorId);
        if (headings === undefined) {
          const host = document.getElementById(entry.anchorId);
          headings = host && container.contains(host) ? host.querySelectorAll<HTMLElement>("h1, h2, h3") : null;
          headingsByHost.set(entry.anchorId, headings);
        }
        if (!headings) continue;
        const target = typeof entry.headingIndexInMessage === "number"
          ? headings[entry.headingIndexInMessage] ?? null
          : null;
        if (!target) continue;
        samples.push({ id: entry.id, topOffsetPx: target.getBoundingClientRect().top - containerTop });
      }
      return samples;
    },
    [channelOutlineEntries],
  );
  const getTopVisibleChannelRowOrder = useCallback(
    (container: HTMLElement) => {
      const containerTop = container.getBoundingClientRect().top;
      const mountedRows = container.querySelectorAll<HTMLElement>("[id^='message:']");
      for (const rowEl of mountedRows) {
        if (rowEl.getBoundingClientRect().bottom <= containerTop + 4) continue;
        const row = timelineRowsByAnchorId.get(rowEl.id);
        if (row) return { position: row.position, sequence: row.sequence };
      }
      return null;
    },
    [timelineRowsByAnchorId],
  );
  const { activeId: activeChannelOutlineId, notifyJumpToEntry: notifyChannelOutlineJump } =
    useDocumentOutlineScrollSpy({
      entries: runsOnlyOverlay ? [] : channelOutlineEntries,
      getScrollContainer: getChannelOutlineScrollContainer,
      measureHeadings: measureChannelOutlineHeadings,
      getTopVisibleRowOrder: getTopVisibleChannelRowOrder,
      resyncKey: `${channelId ?? ""}:${timeline?.length ?? 0}:${channelOutlineEntries.length}`,
    });

  const requestAboutSummary = useCallback(async () => {
    if (!token || !channel || aboutSummaryBusy) return;
    setAboutSummaryBusy(true);
    setAboutSummaryError(null);
    try {
      await requestChannelAboutReview({ token, channel });
    } catch (error) {
      setAboutSummaryError(userErrorMessage(error, "Couldn't request the summary"));
    } finally {
      setAboutSummaryBusy(false);
    }
  }, [aboutSummaryBusy, channel, token]);

  useEffect(() => {
    if (!mobileOverlayOpen || !onCloseMobileOverlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-rail-agent-popover]")) return;
      onCloseMobileOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOverlayOpen, onCloseMobileOverlay]);

  if (!channel) return null;

  const summaryParagraphs = channel.summary?.trim()
    ? channel.summary.trim().split(/\n{2,}/u)
    : [];
  const currentContentRevision = (() => {
    const catalogRev = channelCatalogContentRevision(channel);
    const appliedRev = latestChannelContentRevision(channel.id);
    if (catalogRev === undefined) return appliedRev;
    if (appliedRev === undefined) return catalogRev;
    return Math.max(catalogRev, appliedRev);
  })();
  const { newerMessages: summaryBehind, editedSince: summaryEditedSince } = summaryStaleness(
    channel.summarySource,
    channel.historyHeadSequence,
    currentContentRevision,
  );
  const handleJumpInDetails = mobileOverlayOpen && onCloseMobileOverlay && onJumpToMessage
    ? (messageId: string, sequence?: number, actorKey?: string) => {
        onCloseMobileOverlay();
        onJumpToMessage(messageId, sequence, actorKey);
      }
    : onJumpToMessage;
  const handleSelectChannelOutlineEntry = (entry: DocumentOutlineEntry) => {
    notifyChannelOutlineJump(entry.id);
    closeOverlayOnPhoneOnly();
    if (entry.messageId && onJumpToMessage) {
      onJumpToMessage(entry.messageId, entry.sequence, undefined, {
        kind: "heading",
        headingIndexInMessage: entry.headingIndexInMessage ?? 0,
      });
      return;
    }
    if (entry.anchorId) {
      const host = document.getElementById(entry.anchorId);
      const container = host?.closest<HTMLElement>(".app-message-timeline") ?? null;
      if (host && container) {
        const target = findHeadingElementInMessageRow(host, entry.headingIndexInMessage) ?? host;
        scrollElementIntoContainerTop(target, container);
      }
    }
  };
  const handleOpenTraceInDetails = mobileOverlayOpen && onCloseMobileOverlay
    ? (target: AgentTraceTarget) => {
        closeOverlayOnPhoneOnly();
        onOpenAgentTrace(target);
      }
    : onOpenAgentTrace;
  const handleHandoffInDetails = mobileOverlayOpen && onCloseMobileOverlay && onHandoffAgentInstance
    ? (agentId: string, instance: SerializedAgentInstance, agentLabel: string) => {
        closeOverlayOnPhoneOnly();
        onHandoffAgentInstance(agentId, instance, agentLabel);
      }
    : onHandoffAgentInstance;

  const detailsBody = (
      <div className="app-material-scroll-viewport min-h-0 flex-1 overflow-y-auto">
        <div className="app-material-scroll-content min-h-full space-y-4 p-4">
          {!runsOnlyOverlay && (summaryParagraphs.length > 0 || aboutSummaryBusy || aboutSummaryError) && (
          <DetailBlock
            title="Summary"
            icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
            action={
              <button
                type="button"
                title="Regenerate Summary"
                aria-label="Regenerate Summary"
                disabled={aboutSummaryBusy}
                onClick={() => void requestAboutSummary()}
                className="-mr-1 flex size-6 items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                <AnimatedIcon icon={RefreshCw} className={aboutSummaryBusy ? "size-3.5 animate-spin" : "size-3.5"} />
              </button>
            }
          >
            {summaryParagraphs.length > 0 ? (
              <div
                className={cn(
                  "space-y-2 text-[13.5px] font-normal leading-[1.7] text-foreground [overflow-wrap:anywhere] transition-opacity",
                  aboutSummaryBusy && "opacity-55",
                )}
              >
                {summaryParagraphs.map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-line">{paragraph}</p>
                ))}
              </div>
            ) : aboutSummaryBusy ? (
              <div className="space-y-2 py-0.5" aria-busy="true" aria-label="Updating summary">
                <span className="app-skeleton-bar block h-3.5 w-full rounded-sm" />
                <span className="app-skeleton-bar block h-3.5 w-[92%] rounded-sm" />
                <span className="app-skeleton-bar block h-3.5 w-3/4 rounded-sm" />
              </div>
            ) : null}
            {summaryParagraphs.length > 0 && (channel.summarySource || aboutSummaryBusy) && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11.5px] font-normal leading-4 text-muted-foreground tabular-nums"
                title={channel.summarySource?.generatedAt}
              >
                {aboutSummaryBusy ? (
                  <span className="inline-flex items-center gap-1.5">
                    <AnimatedIcon icon={RefreshCw} className="size-3 shrink-0 animate-spin text-muted-foreground/70" />
                    <span>Updating summary…</span>
                  </span>
                ) : channel.summarySource ? (
                  <>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span
                        className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground/85"
                        title={`Summarized by ${channel.summarySource.author.agentName}`}
                      >
                        <Face
                          of={{
                            kind: "agent",
                            name: channel.summarySource.author.agentName,
                            harness: channel.summarySource.author.agentName,
                          }}
                          size="xs"
                          shape="circle"
                          glass={false}
                          className="shrink-0 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!text-[9px]"
                        />
                        <span className="truncate">{channel.summarySource.author.agentName}</span>
                      </span>
                      {channel.summarySource.throughSequence ? (
                        <span
                          className="inline-flex items-center gap-1 text-muted-foreground"
                          title={`Summarized through message #${channel.summarySource.throughSequence}`}
                        >
                          <MessageSquareText className="size-3 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                          <span>#{channel.summarySource.throughSequence}</span>
                        </span>
                      ) : null}
                      {summaryBehind > 0 ? (
                        <span
                          className="inline-flex items-center gap-1 font-medium text-[oklch(0.5_0.11_65)]"
                          title={`${summaryBehind} newer ${summaryBehind === 1 ? "message" : "messages"} since this summary`}
                        >
                          <MessageSquarePlus className="size-3 shrink-0" aria-hidden="true" />
                          <span>{summaryBehind} newer</span>
                        </span>
                      ) : summaryEditedSince ? (
                        <span
                          className="inline-flex items-center gap-1 font-medium text-[oklch(0.5_0.11_65)]"
                          title="Edited since this summary"
                        >
                          <MessageSquarePlus className="size-3 shrink-0" aria-hidden="true" />
                          <span>edited</span>
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 text-muted-foreground/75"
                      title={channel.summarySource.generatedAt}
                    >
                      <Clock className="size-3 shrink-0 text-muted-foreground/65" aria-hidden="true" />
                      <span>{relativeTime(channel.summarySource.generatedAt)}</span>
                    </span>
                  </>
                ) : null}
              </div>
            )}
            {aboutSummaryError && (
              <p role="alert" className="mt-2.5 text-xs leading-relaxed text-destructive">{aboutSummaryError}</p>
            )}
          </DetailBlock>
          )}

          {!runsOnlyOverlay && channelOutlineEntries.length > 0 && (
            <DocumentHeadingOutline
              entries={channelOutlineEntries}
              activeId={activeChannelOutlineId}
              onSelect={handleSelectChannelOutlineEntry}
              getEntryLink={(entry) =>
                entry.sectionSlug
                  ? absoluteChannelDocumentUrl(
                      channel,
                      space ? [space] : [],
                      {
                        kind: "section",
                        slug: entry.sectionSlug,
                        occurrence: entry.sectionOccurrence ?? 0,
                      },
                    )
                  : null
              }
            />
          )}

          {!runsOnlyOverlay && linkedMemoryPages.length > 0 && onOpenPage && (
            <DetailBlock
              title="Memory"
              icon={<FileText className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
            >
              <div className="space-y-1" data-testid="channel-details-memory">
                {linkedMemoryPages.map((entry) => (
                  <div
                    key={entry.pageId}
                    data-testid="channel-details-memory-row"
                    className="group flex items-start gap-1.5 rounded-md px-1 py-1 hover:bg-foreground/5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        closeOverlayOnPhoneOnly();
                        onOpenPage(entry.pageId, entry.blockId || null);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    >
                      <FileText aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {entry.page.title}
                          {entry.section ? (
                            <span className="font-normal text-muted-foreground"> › {entry.section.title}</span>
                          ) : null}
                        </span>
                        {entry.quote ? (
                          <span className="block truncate text-xs italic text-muted-foreground">“{entry.quote}”</span>
                        ) : null}
                      </span>
                    </button>
                    {token && channelSpaceId && channelId && (
                      <button
                        type="button"
                        title={`Unlink ${entry.page.title}`}
                        aria-label={`Unlink ${entry.page.title}`}
                        disabled={unlinkMemoryMutation.isPending}
                        onClick={() => unlinkMemoryMutation.mutate(entry.pageId)}
                        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-60 transition-opacity hover:bg-foreground/10 hover:text-foreground group-hover:opacity-100 disabled:opacity-30"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </DetailBlock>
          )}

          {!runsOnlyOverlay && webPages.length > 0 && (
          <DetailBlock
            title={webPages.length > 1 ? "Web pages" : "Web page"}
            icon={<Globe className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
          >
            <div className="space-y-1">
              {webPages.map((page) => (
                <a key={page.href} href={page.href} target="_blank" rel="noreferrer" title={page.href}
                  // Switch back to the tab showing the page (side panel or Web app with the extension), not a new tab.
                  onClick={(event) => openWebPageLink(event, page.href)}
                  className="flex min-w-0 items-start gap-2 rounded-md px-1 py-1 hover:bg-foreground/5">
                  <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {page.title || new URL(page.href).host}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{new URL(page.href).host}</span>
                  </span>
                </a>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Only you see this.</p>
          </DetailBlock>
          )}

          <ChannelDetailsAgents
            channel={channel}
            space={space}
            workspaces={workspaces}
            registrations={machineCatalog.data?.registrations ?? []}
            machines={collaboratorMachines}
            canEditCollaborators={canEditCollaborators}
            token={token}
            currentUserId={currentUserId}
            timeline={timeline}
            events={events}
            stoppingAgentInstanceIds={stoppingAgentInstanceIds}
            reborningAgentInstanceIds={reborningAgentInstanceIds}
            onStopAgentInstance={onStopAgentInstance}
            onInterruptAgentInstance={onInterruptAgentInstance}
            onRebornAgentInstance={onRebornAgentInstance}
            onHandoffAgentInstance={handleHandoffInDetails}
            onRunChannelCommand={handleRunCommandInDetails}
            onPrefillCommand={handlePrefillInDetails}
            onOpenAgentTrace={handleOpenTraceInDetails}
            onJumpToMessage={handleJumpInDetails}
            renderChips={renderAgentChips}
          />

          {!runsOnlyOverlay && (
            <ChannelSubscriptionsBlock
              connections={connectorConnections}
              channelId={channelId}
              connectorRevision={connectorRevision}
              onRunConnectorCommand={onRunChannelCommand}
              onManageApps={onManageApps}
            />
          )}

          {/* Mobile channel settings: inline rename & visibility (hidden in desktop rail where ChannelHeader owns them). */}
          {!runsOnlyOverlay && mobileOverlayOpen && (onRenameChannel || onVisibilityChange) && (
            <div className="space-y-3 border-t border-border/50 pt-3 md:hidden" data-testid="mobile-channel-settings">
              {onRenameChannel && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Channel name
                  </span>
                  {mobileEditingName ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const nextName = mobileDraftName.trim();
                        if (nextName && nextName !== channelTitle(channel)) {
                          onRenameChannel(nextName);
                        }
                        setMobileEditingName(false);
                      }}
                    >
                      <input
                        autoFocus
                        aria-label="Channel name"
                        value={mobileDraftName}
                        disabled={renamingChannel}
                        onChange={(event) => setMobileDraftName(event.target.value)}
                        onKeyDown={(event) => {
                          if (isImeKeyDown(event.nativeEvent)) return;
                          if (event.key === "Escape") {
                            event.preventDefault();
                            setMobileEditingName(false);
                          }
                        }}
                        className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm font-medium outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={renamingChannel || !mobileDraftName.trim()}
                        className="inline-flex h-10 shrink-0 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDraftName(channelTitle(channel));
                        setMobileEditingName(true);
                      }}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-left text-sm font-medium text-foreground active:bg-foreground/[0.08]"
                    >
                      <span className="truncate">#{channelTitle(channel)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">Rename</span>
                    </button>
                  )}
                </div>
              )}
              {onVisibilityChange && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-foreground">
                    {channel.mode === "closed" ? "Private channel" : "Open channel"}
                  </span>
                  {channel.mode === "open" && mobileConfirmPrivate ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={updatingVisibility}
                        onClick={() => {
                          setMobileConfirmPrivate(false);
                          onVisibilityChange("closed");
                        }}
                        className="inline-flex min-h-9 items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background disabled:opacity-50"
                      >
                        Confirm private
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileConfirmPrivate(false)}
                        className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingVisibility}
                      onClick={() => {
                        if (channel.mode === "open") {
                          setMobileConfirmPrivate(true);
                          return;
                        }
                        onVisibilityChange("open");
                      }}
                      className="inline-flex min-h-9 items-center rounded-lg bg-foreground/[0.06] px-3 text-xs font-medium text-foreground disabled:opacity-50"
                    >
                      {channel.mode === "closed" ? "Make open" : "Make private"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {/* The desktop title carries delete; the phone has no title icons. */}
          {!runsOnlyOverlay && onDeleteChannel && mobileOverlayOpen && <button type="button" onClick={onDeleteChannel}
            className="text-sm font-medium text-destructive hover:underline">Delete Channel…</button>}
        </div>
      </div>
  );

  if (mobileOverlayOpen && onCloseMobileOverlay) {
    // Precompute so the mobile sheet can show the channel name without the
    // desktop rail pattern that layout tests forbid (`#{channelTitle(...)}`).
    const mobileOverlayChannelLabel = `#${channelTitle(channel)}`;
    const overlayHeading = mobileOverlayMode === "collaborators"
      ? "Collaborators"
      : runsOnlyOverlay
        ? "Runs"
        : "Channel details";
    return createPortal(
      <div
        className="xmatrix-app fixed inset-0 z-[var(--z-overlay)] flex justify-end bg-black/15"
        role="dialog"
        aria-modal="true"
        aria-label={overlayHeading}
        data-mobile-overlay-mode={mobileOverlayMode}
        onClick={(event) => {
          if (event.target === event.currentTarget) onCloseMobileOverlay();
        }}
      >
        <div
          data-details-drawer="overlay"
          className="app-details app-mobile-channel-details-surface flex min-h-0 w-full flex-col bg-background md:max-w-[22rem] md:border-l md:border-border md:shadow-xl"
        >
          <header className="app-detail-sheet app-paper-tile app-mobile-channel-details-header flex shrink-0 items-center gap-2 px-4 py-3">
            <button
              type="button"
              title="Back to channel"
              aria-label="Back to channel"
              onClick={onCloseMobileOverlay}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted/30 hover:text-foreground"
            >
              <ChevronLeft className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold">{overlayHeading}</h2>
              <p className="truncate text-sm text-muted-foreground" title={mobileOverlayChannelLabel}>
                {mobileOverlayChannelLabel}
              </p>
            </div>
            {!runsOnlyOverlay && onOpenSearch && (
              <button
                type="button"
                title="Search workspace"
                aria-label="Search workspace"
                onClick={() => {
                  onCloseMobileOverlay();
                  onOpenSearch();
                }}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground active:opacity-70"
              >
                <Search className="size-5" aria-hidden="true" />
              </button>
            )}
          </header>
          <div className="app-mobile-channel-details-sheet flex min-h-0 flex-1 flex-col">
            {detailsBody}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return (
    <aside
      aria-label="Channel details"
      data-details-drawer="docked"
      className={cn(
        DESKTOP_DETAILS_DRAWER_CLASS_NAME,
        wideOnly ? "2xl:flex" : "xl:flex"
      )}
    >
      {detailsBody}
    </aside>
  );
});

/**
 * Presentation metadata in the Details rail is deliberately read from the
 * connected instance. Message headers retain their send-time snapshots, but
 * this panel follows the current channel-presence update for the instance.
 *
 * Every element here is the element the message header uses, so one metric
 * looks the same wherever it appears.
 */
const LiveAgentPresentationChips = memo(function LiveAgentPresentationChips({
  instance,
  usageLimit,
  onSelectTagOption,
}: {
  instance: SerializedAgentInstance;
  /** Shown on the tag of the window it is about, not as a tag of its own. */
  usageLimit?: UsageLimitSummary;
  onSelectTagOption?: (selection: AgentInstanceTagSelection) => void | Promise<void>;
}) {
  const limitChipId = usageLimit?.window ? `quota:${usageLimit.window.toLowerCase()}` : undefined;
  const noteTone = usageLimit?.credits ? "yellow" as const : usageLimit?.severity === "limit" ? "red" as const : undefined;
  const verdict = { ...(usageLimit?.note ? { note: usageLimit.note } : {}), ...(noteTone ? { noteTone } : {}) };
  const withVerdict = (tag: Omit<Tag, "title">): Tag => ({ ...tag, title: usageLimit?.title ?? "", ...verdict });
  const existingModelChip = instance.statusChips?.find((chip) => chip.id?.toLowerCase() === "model")?.value;
  const activeModel = agentModelEntry(instance.models, instance.model);
  const modelLabel = instance.model ? agentModelLabel(instance.model, instance.models, existingModelChip) : undefined;
  const statusChips = cleanStatusChips(instance.statusChips, modelLabel, instance.effort)
    ?.map((chip) => chip.id === limitChipId ? { ...chip, ...verdict } : chip);
  const branch = instance.gitBranch?.trim();
  const statusChipIds = new Set(statusChips?.map((chip) => chip.id) || []);
  // A runtime normally promotes its quota/context metrics into status chips.
  // Preserve reported quota/context meters here too, so a partial presentation
  // update cannot make the live instance card look as if it has no usage.
  const usageMeterTags = instance.usage
    ? tagsFromUsage(instance.usage, activeModel).filter((tag) => {
        if (tag.key === BALANCE_TAG_KEY) return true;
        if (tag.percent === undefined) return false;
        const statusChipId = tag.key === "ctx" ? "ctx" : `quota:${tag.label.toLowerCase()}`;
        return !statusChipIds.has(statusChipId);
      }).map((tag) => `quota:${tag.label.toLowerCase()}` === limitChipId ? withVerdict(tag) : tag)
    : [];
  // The verdict may come from the account's quota another instance reported;
  // this instance then has no tag for the window, so the verdict draws one.
  if (usageLimit?.window && limitChipId && !statusChipIds.has(limitChipId)
    && !usageMeterTags.some((tag) => `quota:${tag.label.toLowerCase()}` === limitChipId)) {
    usageMeterTags.push(withVerdict({ key: limitChipId, label: usageLimit.window, percent: usageLimit.percent }));
  }

  if (!instance.goal && !branch && !statusChips?.length && usageMeterTags.length === 0) return null;

  return (
    <div
      className="app-live-agent-header-chips mt-1.5 flex flex-wrap items-center gap-2"
      aria-label="Live agent status"
      data-live-agent-header-chips
    >
      {instance.goal ? <GoalStatusBadge goal={instance.goal} presentation="live" /> : null}
      {branch ? <BranchBadge branch={branch} live /> : null}
      {statusChips?.length ? (
        <AgentInstanceTagChips
          instance={instance}
          chips={statusChips}
          onSelectTagOption={onSelectTagOption}
        />
      ) : null}
      <TagRow tags={usageMeterTags} compact />
    </div>
  );
});


/** Lays out tags. It does not know or care what they describe. */
export function TagRow({
  tags,
  className,
  compact = false,
}: {
  tags: Tag[];
  className?: string;
  compact?: boolean;
}) {
  if (tags.length === 0) return null;

  return (
    <div data-tag-row className={cn("flex flex-wrap items-center gap-1", className)}>
      {tags.map((tag) =>
        tag.percent === undefined ? (
          <span
            key={tag.key}
            title={tag.title}
            className={cn(
              "inline-flex items-center font-medium tabular-nums text-muted-foreground",
              COUNT_CHIP_MATERIAL_CLASS,
              compact ? "h-5 px-1.5 text-[10px] leading-none" : "h-6 px-2 text-[11px] leading-none"
            )}
          >
            {tag.label}
          </span>
        ) : (
          <MeterTag
            key={tag.key}
            label={tag.label}
            percent={tag.percent}
            resetLabel={tag.resetLabel}
            note={tag.note}
            noteTone={tag.noteTone}
            title={tag.title}
            compact={compact}
          />
        )
      )}
    </div>
  );
}

export function MeterTag({
  label,
  percent,
  resetLabel,
  note,
  noteTone,
  title,
  compact,
}: {
  label: string;
  percent?: number;
  resetLabel?: string;
  /** The limit verdict's word on this window: when it resets, or the credits paying past it. */
  note?: string;
  noteTone?: "yellow" | "red";
  title: string;
  compact: boolean;
}) {
  const clamped =
    percent === undefined ? undefined : Math.max(0, Math.min(100, percent));
  // Color and fill use the rounded value so 89.6% and 90.2% both cross the
  // >=90 threshold together, avoiding red/amber flicker. The text formats the
  // unrounded value: `formatPercent` already rounds at 10% and above (so both
  // still read "90%"), and below 10% it keeps one decimal, which a pre-rounded
  // value would fake (4.65% read as "5.0%", 0.4% as "0.0%").
  const displayPercent = clamped === undefined ? undefined : Math.round(clamped);
  const fillTone =
    displayPercent === undefined
      ? undefined
      : noteTone ?? (displayPercent >= 90
        ? "red"
        : displayPercent >= 70
          ? "yellow"
          : "green");
  const textClass =
    displayPercent === undefined
      ? ""
      : displayPercent >= 70
        ? "text-white"
        : "text-foreground/90";
  // Compact chips (Agents sidebar / status column): label + percent only.
  // Reset time stays in the tooltip so the pill does not feel cramped.
  // The verdict's note names the reset itself, so the plain reset steps aside.
  const showReset = Boolean(resetLabel) && !compact && !note;
  /* The tooltip is drawn here rather than left to the native `title`: that one
     waits out a browser delay, needs a still pointer, and restarts whenever a
     presence update rewrites the chip, so the reset time often never showed.
     It is portalled and fixed because the agent rail clips its overflow. */
  const [tipAnchor, setTipAnchor] = useState<DOMRect | null>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  // The rail sits at the window's right edge; keep the whole tip on screen.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !tipAnchor) return;
    const maxLeft = window.innerWidth - tip.offsetWidth - 8;
    tip.style.left = `${Math.max(8, Math.min(tipAnchor.left, maxLeft))}px`;
  }, [tipAnchor]);

  // `inline-flex` in both sizes, like every `Tag`: the final glass override in
  // globals.css skips `.inline-flex`, so a `flex` meter took a different fill
  // from the chips beside it.
  return (
    <span
      data-usage-meter-chip
      aria-label={title}
      onPointerEnter={(event) => setTipAnchor(event.currentTarget.getBoundingClientRect())}
      onPointerLeave={() => setTipAnchor(null)}
      className={cn(
        "relative inline-flex shrink-0 items-center overflow-hidden font-medium",
        COUNT_CHIP_MATERIAL_CLASS,
        compact
          ? "h-5 w-full px-2 text-[10px] leading-none"
          : "h-6 gap-1.5 px-2 text-[11px] leading-none"
      )}
    >
      {displayPercent !== undefined && fillTone ? (
        <UsageMeterFill percent={displayPercent} tone={fillTone} />
      ) : null}
      <span
        className={cn(
          "relative z-[1] w-full",
          compact ? "flex items-center justify-between gap-2" : "inline-flex items-center gap-1.5",
          textClass
        )}
      >
        <span className="shrink-0">{label}</span>
        {showReset ? (
          <span className="shrink-0 text-muted-foreground">· {resetLabel}</span>
        ) : null}
        {clamped !== undefined ? (
          <span className="shrink-0 tabular-nums">{formatPercent(clamped)}</span>
        ) : null}
        {note ? <span className="shrink-0 tabular-nums">· {note}</span> : null}
      </span>
      {tipAnchor && typeof document !== "undefined"
        ? createPortal(
            <span
              ref={tipRef}
              role="tooltip"
              data-usage-meter-tip
              className="xmatrix-app app-hint-tooltip pointer-events-none fixed z-50 max-w-72 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium leading-4"
              style={{ left: tipAnchor.left, top: tipAnchor.bottom + 4 }}
            >
              {title}
            </span>,
            document.body
          )
        : null}
    </span>
  );
}

export {
  agentInstanceDisplayName,
} from "./workspace-shell-message-model";

export function agentTraceTargetRequestKey(target: AgentTraceTarget): string {
  return [
    target.id || "",
    target.channelId || "",
    ...agentTraceExactInstanceIds(target).sort(),
  ].join(":");
}

export function agentTraceGroupsForTarget(
  traceReplicas: AgentTraceReplica[],
  target: AgentTraceTarget,
  channelId?: string
): AgentTraceGroup[] {
  const groups: AgentTraceGroup[] = [];

  for (const replica of traceReplicas) {
    if (!agentTraceScopeMatchesTarget(replica.scope, target, channelId)) continue;

    const latest = replica.events.at(-1);
    const channelInstanceLabel = latest ? traceEventChannelInstanceLabel(latest) : "";
    groups.push({
      key: `${replica.scope.channelId}:${replica.scope.agentId}:${replica.scope.instanceId}`,
      label: `${latest?.agentName || target.name}:${channelInstanceLabel || shortId(replica.scope.instanceId)}`,
      events: replica.events,
    });
  }

  return groups.sort((left, right) => {
    const leftTime = latestEventTimestampMs(left.events);
    const rightTime = latestEventTimestampMs(right.events);
    return leftTime - rightTime || left.key.localeCompare(right.key);
  });
}

function ReadyAttachmentDetails({ attachment, separator, onRemove }: {
  attachment: { name: string; size: number }; separator: string; onRemove: () => void;
}) {
  return <>
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2 py-2">
      <div className="truncate text-xs font-bold text-foreground" title={attachment.name}>{attachment.name}</div>
      <div className="text-[11px] text-muted-foreground">Ready {separator} {formatFileSize(attachment.size)}</div>
    </div>
    <button type="button" title="Remove attachment" aria-label={`Remove ${attachment.name}`} onClick={onRemove}
      className="absolute right-1 top-1 z-20 flex size-6 items-center justify-center rounded-full bg-background text-foreground shadow ring-1 ring-border hover:bg-muted">
      <X className="size-3.5" />
    </button>
  </>;
}
