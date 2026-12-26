"use client";

import { parseChannelMedia } from "@xmatrix/protocol";
import { mediaPlace, documentFileReference, documentMediaUrl } from "./inline-attachments";
import { DOCUMENT_EDITOR_PLACEHOLDER_CLASS } from "@/components/document/document-layout-contract";
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./live-block-view";
import { RICH_MESSAGE_CLASS_NAME, TAIL_ATTACHMENT_ROW_CLASS_NAME, TAIL_TOUCH_ATTACHMENT_CLASS_NAME } from "./row-frames";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from "react";
import type { TaskCheckboxEdit } from "./task-checkbox-edit";
import { canUseRestingLiveBlockSurface, RestingLiveBlockSurface } from "./resting-live-block-surface";
import { createPortal, flushSync } from "react-dom";
import { selectionToolbarCapabilities } from "@xmatrix/core-mbt";
import { type ChannelAttachment, type ChannelSnapshot, type FaceOf, type PageProgramStatus, type SerializedSpace, type SerializedWorkspace } from "@xmatrix/protocol";
import { pageSchema } from "@xmatrix/protocol/page-document";
import { ImagePlus, Paperclip, X } from "lucide-react";
import { toggleMark } from "prosemirror-commands";
import { type Node as DocNode } from "prosemirror-model";
import { type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { type ReadGitHubFile } from "@/components/pages/page-github-file-embeds";
import { sealKernelTransaction } from "./tcb-editor-input-bridge";
import { buildProgramsMap, programsKey, type AnswerPageProgramCard } from "@/components/pages/page-program-chips";
import { DocumentCompletionPortal } from "@/components/document/document-completion-portal";
import { isTextblockSummonLanded, type ActiveTextblockSnapshot, type TextblockCompletionApplyResult } from "@/components/document/document-textblock-completion";
import type { DocumentBlockFoldStore } from "@/components/document/block-fold-store";
import { isInTable, linkAt, setLink, taskPlanLiveKey } from "@/components/document/document-editor-plugins";
import { isTargetOwnedByEditorDom } from "@/components/document/editor-foreign-ui";
import { type DocumentImeGuard } from "@/components/document/document-ime-guard";
import { DocumentLinkPopover, DocumentSelectionToolbar, type DocumentSelectionAnchor } from "@/components/document/document-selection-toolbar";
import { commentableTableCell, DocumentTableToolbar, measureTableToolbarPosition, type TableToolbarCoords } from "@/components/document/document-table-toolbar";
import { ErrorSlip } from "@/components/ui/error-notice";
import { PaperPopover } from "@/components/ui/material-surfaces";
import type { SelectionFormatMark } from "@/components/ui/selection-toolbar-popover";
import { useAuth } from "@/lib/auth-context";
import { describeError, isSessionEndedMessage } from "@/lib/user-facing-error";
import { getDesktopBridge, type NativeAttachmentPickerSource } from "@/lib/desktop/bridge";
import { cn } from "@/lib/utils";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import { LocalHumanEditorCursor } from "../pages/local-human-editor-cursor";
import {
  readEditorSelectionContext,
  readEditorSelectionMarks,
  readEditorSelectionViewportCoords,
} from "../pages/page-editor-setup";
import { ImageGalleryLightbox, type GalleryImage } from "./attachment-lightbox";
import { useLiveBlockComments } from "./live-block-comments";
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import type { CommentDraftAnchor, ReductionAnchorReference } from "./reduction-request";
import { referencesKey, type PageReferenceTargets } from "../pages/page-reference-chips";
import type { ChannelBlockYjsPool } from "./channel-block-yjs-pool";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import { ComposerAttachmentPanel } from "./composer-attachment-panel";
import { openBrowserFileInput, openNativeAttachmentPanel } from "./composer-attachment-picker";
import { COMPLETION_PORTAL_CLASS, CompletionPopover, useComposerCompletion } from "./composer-completion";
import { type ComposerField } from "./editor-mention-decorations";
import { RotatingComposerHint } from "./composer-hint-display";
import { updateComposerInvocationDraft, type ComposerInvocationDraft } from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
import { faceIdentityKey, MentionChipFace } from "./mention-chip-face";
import { buildCaretPopoverStyle, computeCaretPopoverPosition, readCaretViewportRect, subscribeViewportReposition, type CaretRect } from "./live-block-completion-position";
import { editableMarkdownOf, filterMentionCandidates, type ActiveMentionQuery } from "./live-block-editor-helpers";
import { useChannelBlockInvocationScope, useMentionReadIndex, type MentionReadMessageScope } from "./mention-read-chip";
import { collectLiveBlockInvocationSegments, liveBlockInvocationSpanSignature } from "./live-block-invocation-spans";
import { createLiveBlockInvocationPortals, LiveBlockInvocationPortals, LiveBlockPortalRegistry, type LiveBlockArmedDeleteState } from "./live-block-invocation-widgets";
import { LiveBlockCollaborativeCursorPortals, LiveBlockCollaborativeCursorRegistry, liveBlockCollaborativeOverlayKey, resolveLiveBlockTaskPlanState } from "./live-block-collaborative-decorations";
import { buildInitialDoc, detectLiveMediaKind, mediaPortalTargetKey, uploadProgressLabel } from "./live-block-editor-utils";
import type { CollaborativeSelectionRange } from "./collaborative-selection";
import type { RichMessageCollaborativeCursor } from "./workspace-shell-rich-message";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { TouchCommandBar, useTouchCommands } from "./live-block-command-bar";
import { liveBlockCommandState, pendingCommandActionCopy, resolvePendingCommandAction } from "./live-block-command-state";
import { useLiveBlockReferenceTargets } from "./use-live-block-reference-targets";
import { isSafeMessageImageSrc } from "./attachment-media-type";
import { flowInlineEmbedsKey } from "./live-block-decorations";
import type { FlowEditInlineEmbedsConfig } from "./flow-inline-embeds";
import { externalWorkingCursorsKey } from "./live-block-external-cursors";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
import {
  attachmentIdFromImageSrc,
  findEnclosingTablePos,
  type LiveBlockImageResolver,
  type LiveBlockImageViewHandle,
  type LiveBlockMediaPortalTarget,
  type LiveBlockResolvedImage,
} from "./live-block-node-views";
import { MessageMarkdownImage } from "./message-markdown-image";
import type { MediaDownloadProgressSnapshot } from "./message-media-frame";
import { channelMentionCandidates, type MentionInstanceTargetScope, type MentionLocalContext } from "./mention-complete";
import { buildMentionReadIndex, busyMentionInstances } from "./mention-read-state";
import { useChannelForComposer } from "./realtime-channels";
import { useReportHumanWorkingCursor, useSendLiveBlockDraft } from "./use-working-cursor";
import { resolveWorkingCursorColor } from "./working-cursor-state";
import { type DocumentAttachmentUploadOptions, type DocumentAttachmentUploadStatus } from "./workspace-shell-recovered";
import { mountLiveBlockEditor } from "./live-block-session";

const NO_WORKSPACES: SerializedWorkspace[] = [];

export interface LiveBlockCompletionContext {
  readonly channel: ChannelSnapshot | null;
  readonly space: SerializedSpace | null;
  readonly token: string | null;
  readonly workspaces: SerializedWorkspace[];
  readonly localContext?: MentionLocalContext | null;
  readonly enabled: boolean;
  readonly instanceTargetScope?: MentionInstanceTargetScope;
  readonly onOpenAppsForSpace?: (spaceId: string) => void;
  readonly onEditHarnessProfile?: (harness: string) => void;
}

export type LiveBlockCaretTarget =
  | { readonly kind: "coords"; readonly left: number; readonly top: number }
  | { readonly kind: "edge"; readonly edge: "top" | "bottom"; readonly goalX: number }
  | { readonly kind: "offset"; readonly offset: number; readonly anchorViewportTop?: number }
  | { readonly kind: "range"; readonly start: number; readonly end: number }
  | { readonly kind: "start" }
  | { readonly kind: "end" };

export interface LiveBlockCommitMeta {
  readonly reason: "pause" | "keepup" | "blur" | "shortcut" | "navigate";
  readonly baseBody?: string;
  readonly attachments?: readonly ChannelAttachment[];
  readonly rawText?: string;
  readonly launch?: boolean;
  readonly flushId?: string;
  readonly keepOpen?: boolean;
  readonly recoveryOpIds?: readonly string[];
}

export interface LiveBlockOpeningReceipt {
  readonly blockId: string;
  readonly body: string;
  readonly attachments: readonly ChannelAttachment[];
  readonly settledRecoveryOpIds?: readonly string[];
}

export interface LiveBlockCrdtSessionConfig {
  readonly appendAtTail?: boolean;
  readonly captureAppend?: () => (blockId: string) => void;
  readonly runAppend?: (
    seamlessBind: boolean,
    append: (clientMessageId?: string) => Promise<string | null>,
  ) => Promise<string | null>;
  readonly channelId: string;
  readonly token: string;
  readonly expectedEntityVersion?: number;
  readonly userColor?: string;
  readonly sessionPool?: ChannelBlockYjsPool;
  readonly resolveCursorFace?: (user: PageCursorAwarenessUser) => PageCursorRenderOptions | undefined;
  readonly onAttachAttachments?: (attachments: readonly ChannelAttachment[]) => Promise<void>;
  readonly onCommitted?: (body: string, entityVersion: number) => void;
  readonly onExternalSync?: (notice: {
    readonly entityVersion: number;
    readonly authorLabel: string;
    readonly hadConflict: boolean
  }) => void;
}

export interface LiveBlockUploadHandle {
  readonly uploadFiles: (files: readonly File[], at?: number | null) => void;
  readonly openPicker: () => void;
}

export interface LiveBlockEditorProps {
  readonly draftId: string;
  readonly mode: "edit" | "insert";
  readonly startsConversation?: boolean;
  readonly blockId?: string;
  readonly afterBlockId?: string;
  readonly underBlockId?: string;
  readonly initialBody: string;
  readonly initialBaselineBody?: string;
  readonly initialDraftAttachments?: readonly ChannelAttachment[];
  readonly initialInvocationDraft?: ComposerInvocationDraft;
  readonly initialCaret?: LiveBlockCaretTarget;
  readonly externalCursors?: readonly BlockAttachedCursorItem[];
  readonly onExternalCursorClick?: (cursor: BlockAttachedCursorItem, event: MouseEvent) => void;
  readonly commentAnchors?: readonly ReductionAnchorReference[];
  readonly commentSourceBody?: string;
  readonly commentPreviousBody?: string;
  readonly renderCommentSlot?: (ids: readonly string[], anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>) => React.ReactNode;
  readonly onStartComment?: (anchor: CommentDraftAnchor) => void;
  readonly initialTableScrollOffsets?: readonly number[];
  readonly onCaptureTableScrollOffsets?: (offsets: readonly number[]) => void;
  readonly initialDirty?: boolean;
  readonly initialFiles?: readonly File[];
  readonly existingAttachments?: readonly {
    readonly contentHash?: string;
    readonly id: string;
    readonly name: string;
    readonly kind?: string;
    readonly mimeType?: string;
    readonly url?: string;
    readonly poster?: string;
    readonly width?: number;
    readonly height?: number;
    readonly downloadProgress?: MediaDownloadProgressSnapshot;
    readonly loadFailed?: boolean;
  }[];
  readonly renderExistingAttachment?: (refId: string) => React.ReactNode;
  readonly showAttachButton?: boolean | "touch";
  readonly suppressChannelPresence?: boolean;
  readonly shouldCommitOnUnmount?: () => boolean;
  readonly uploadHandleRef?: MutableRefObject<LiveBlockUploadHandle | null>;
  readonly autoFocus?: boolean;
  readonly allowUnchangedShortcutCommit?: boolean;
  readonly ariaLabel?: string;
  readonly placeholder?: string;
  readonly rotatingHint?: { readonly active: boolean; readonly commands: boolean; readonly channels: boolean };
  readonly completion?: LiveBlockCompletionContext;
  readonly crdtSession?: LiveBlockCrdtSessionConfig;
  readonly localCursorColor?: string;
  readonly mentionCandidates?: readonly InlineMentionCandidate[];
  readonly onUploadImage?: (file: File, options?: DocumentAttachmentUploadOptions) => Promise<ChannelAttachment | null>;
  readonly onUploadFile?: (file: File, options?: DocumentAttachmentUploadOptions) => Promise<ChannelAttachment | null>;
  readonly onBodyChange?: (body: string, attachments: readonly ChannelAttachment[]) => void;
  readonly onInvocationDraftChange?: (draft: ComposerInvocationDraft | undefined) => void;
  readonly onTaskEdit?: (edit: TaskCheckboxEdit) => void;
  readonly onCommit: (body: string, meta: LiveBlockCommitMeta) =>
    void | string | null | LiveBlockOpeningReceipt | Promise<void | string | null | LiveBlockOpeningReceipt>;
  readonly onBindBlock?: (blockId: string) => void;
  readonly onEditBoundBlock?: (blockId: string, body: string, meta: LiveBlockCommitMeta) => void | Promise<LiveBlockOpeningReceipt | void>;
  readonly onReleaseBoundBlock?: (blockId?: string) => void;
  readonly onDeleteEmptyBlock?: (meta: {
    readonly crdtFlushed: boolean;
    readonly settled?: Promise<void>;
    readonly commandId?: string;
    readonly expectedEntityVersion?: number
  }) => void | Promise<void>;
  readonly onDeleteBoundBlock?: (blockId: string) => void | Promise<void>;
  readonly onCancel: () => void;
  readonly onMergeWithPrevious?: (currentBody: string, boundBlockId?: string) => boolean;
  readonly onMergeWithNext?: (currentBody: string) => boolean;
  readonly onSelectAllDocument?: () => boolean;
  readonly onNavigateAdjacent?: (direction: "up" | "down", goalX: number, currentBody: string) => boolean;
  readonly readGitHubFile?: ReadGitHubFile;
  readonly inlineEmbeds?: FlowEditInlineEmbedsConfig;
  readonly blockFoldStore?: DocumentBlockFoldStore;
  readonly programs?: readonly PageProgramStatus[];
  readonly onOpenConversation?: (conversationId: string) => void;
  readonly onAnswerOpenCard?: AnswerPageProgramCard;
  readonly persistent?: boolean;
  readonly focusRequest?: {
    readonly seed: number;
    readonly caret?: LiveBlockCaretTarget;
    readonly bodyOverride?: string;
    readonly baselineBody?: string;
    readonly files?: readonly File[];
  } | null;
  readonly onFocusChange?: (focused: boolean) => void;
  readonly stagedLeadMarkdown?: string | null;
  readonly onStagedLeadConsumed?: () => void;
  readonly stagedAppendMarkdown?: string | null;
  readonly onStagedAppendConsumed?: () => void;
  readonly onEmptyEnter?: () => boolean;
  readonly onUserInputEngaged?: () => void;
  readonly materializeLeadRef?: MutableRefObject<(() => boolean) | null>;
  readonly focusComposerRef?: MutableRefObject<(() => void) | null>;
  readonly seedEarlyInputRef?: MutableRefObject<((text: string, focus?: boolean, appendAtEnd?: boolean) => void) | null>;
  readonly onConfirmedDraftChange?: (fullBody: string) => void;
  readonly onOpenInternalAppLink?: (href: string) => boolean;
  readonly collaborativeCursor?: RichMessageCollaborativeCursor;
  readonly collaborativeSelections?: readonly CollaborativeSelectionRange[];
  readonly className?: string;
}

export interface PendingLiveUpload {
  readonly id: string;
  readonly name: string;
  readonly kind: "video" | "image" | "file";
  readonly previewUrl: string | null;
  readonly width?: number;
  readonly height?: number;
  readonly status: DocumentAttachmentUploadStatus;
  readonly progress: number;
  readonly controller: AbortController;
  request: XMLHttpRequest | null;
}

export interface LiveBlockCommitError {
  readonly flushId?: string;
  readonly text: string;
  readonly retryable: boolean;
  readonly requiresSignIn: boolean;
  readonly reference?: string;
  readonly report?: string;
  readonly canRetryCommit?: boolean;
  readonly failedAccountId?: string | null;
  readonly failedAccessToken?: string | null;
}

export function plainLiveBlockCommitError(text: string | null): LiveBlockCommitError | null {
  return text ? { text, retryable: false, requiresSignIn: isSessionEndedMessage(text) } : null;
}

export function liveBlockCommitErrorFrom(
  error: unknown,
  fallbackAction: Parameters<typeof describeError>[1],
  auth: { readonly accountId?: string | null; readonly accessToken?: string | null },
  canRetryCommit: boolean,
): LiveBlockCommitError | null {
  const described = describeError(error, fallbackAction);
  if (!described) return null;
  return {
    text: described.message,
    retryable: described.retryable,
    requiresSignIn: Boolean(described.requiresSignIn),
    ...(described.reference ? { reference: described.reference } : {}),
    ...(described.report ? { report: described.report } : {}),
    canRetryCommit,
    failedAccountId: auth.accountId ?? null,
    failedAccessToken: auth.accessToken ?? null,
  };
}

type ExistingAttachmentInfo = NonNullable<LiveBlockEditorProps["existingAttachments"]>[number];

function resolveExistingAttachmentMedia(
  existing: ExistingAttachmentInfo | undefined,
  committed?: ChannelAttachment,
): LiveBlockResolvedImage | null {
  const resolved = existing ?? committed;
  if (!resolved) return null;
  const kind = detectLiveMediaKind(resolved);
  const committedUrl = typeof committed?.url === "string" && committed.url ? committed.url : undefined;
  const width = existing?.width ?? committed?.width;
  const height = existing?.height ?? committed?.height;
  return {
    ...(committed ? { galleryId: committed.id } : {}),
    url: committedUrl || existing?.url,
    ...(existing?.poster ? { poster: existing.poster } : {}),
    name: resolved.name || (kind === "video" ? "video" : "image"),
    kind: kind === "video" ? "video" : "image",
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(existing?.downloadProgress ? { downloadProgress: existing.downloadProgress } : {}),
    ...(existing?.loadFailed ? { loadFailed: true } : {}),
    removable: false,
  };
}

function useLiveBlockBindings(props: LiveBlockEditorProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const { user, session } = useAuth();
  const documentSessionPool = useDocumentSessionPool();
  const docCacheRef = useRef(documentSessionPool?.pool ?? null);
  docCacheRef.current = documentSessionPool?.pool ?? null;
  const authUserRef = useRef(user);
  authUserRef.current = user;
  const authAccessTokenRef = useRef<string | null>(session?.access_token ?? null);
  authAccessTokenRef.current = session?.access_token ?? null;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const editorHostWrapRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [editorView, setEditorView] = useState<EditorView | null>(null);
  const [editorFocused, setEditorFocused] = useState<boolean>(() => !props.persistent || props.autoFocus !== false);
  const editorActive = !props.persistent || editorFocused;
  const syncedProgramsRef = useRef<typeof props.programs>(props.programs);
  const syncedReferenceTargetsRef = useRef<PageReferenceTargets | undefined>(undefined);
  const syncedInlineEmbedsRef = useRef<typeof props.inlineEmbeds>(props.inlineEmbeds);
  const syncedCollabCursorRef = useRef<typeof props.collaborativeCursor>(props.collaborativeCursor);
  const syncedCollabSelectionsRef = useRef<typeof props.collaborativeSelections>(props.collaborativeSelections);
  const syncedExternalCursorsRef = useRef<typeof props.externalCursors>(props.externalCursors);
  const syncedExternalBodyRef = useRef<string>(props.initialBody);
  const collabCursorRegistry = useMemo(() => new LiveBlockCollaborativeCursorRegistry(), []);
  const focusEditorAtRef = useRef<(caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => void>(() => {});
  const syncExternalBodyRef = useRef<(nextBody: string) => boolean>(() => false);
  const lastAppliedFocusSeedRef = useRef<number>(props.focusRequest?.seed ?? 0);
  const [editorStateVersion, setEditorStateVersion] = useState(0);
  const bumpEditorStateVersion = useCallback(() => setEditorStateVersion((v) => v + 1), []);
  const {
    commentSource,
    decorationsFor: commentDecorations,
    notifyDocChanged: notifyCommentDocChanged,
    portals: commentPortals,
  } = useLiveBlockComments(
    editorView,
    props.commentAnchors,
    props.renderCommentSlot,
    props.commentPreviousBody,
    props.commentSourceBody,
    editorStateVersion,
  );
  const commentDecorationsRef = useRef(commentDecorations);
  commentDecorationsRef.current = commentDecorations;
  const notifyCommentDocChangedRef = useRef(notifyCommentDocChanged);
  notifyCommentDocChangedRef.current = notifyCommentDocChanged;
  const [boundBlockIdState, setBoundBlockIdState] = useState<string | null>(() => (
    props.mode === "edit" ? (props.blockId ?? null) : null
  ));
  const canComment = Boolean(props.onStartComment && boundBlockIdState);
  const [selectionBar, setSelectionBar] = useState<{
    readonly anchor: DocumentSelectionAnchor;
    readonly showFormatting: boolean;
    readonly showComment: boolean;
    readonly hideLocalCursorFlag: boolean;
    readonly marks: Record<SelectionFormatMark, boolean>;
    readonly link: string | null;
    readonly selectedText: string;
  } | null>(null);
  const [tableToolbarPos, setTableToolbarPos] = useState<(TableToolbarCoords & { canCommentOnCell: boolean }) | null>(null);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const linkDraftRef = useRef<string | null>(null);
  linkDraftRef.current = linkDraft;
  const lastTableToolbarRef = useRef<{ readonly doc: DocNode; readonly tablePos: number; readonly coords: TableToolbarCoords | null } | null>(null);
  const syncSelectionBarRef = useRef<(view: EditorView) => void>(() => {});
  syncSelectionBarRef.current = (current: EditorView) => {
    if (current.isDestroyed || !editorHostWrapRef.current) {
      lastTableToolbarRef.current = null;
      setSelectionBar((prev) => (prev === null ? prev : null));
      setTableToolbarPos((prev) => (prev === null ? prev : null));
      return;
    }
    const { state } = current;
    const focused = current.hasFocus();
    const composingNow = imeGuardRef.current?.isBusy(current) ?? current.composing;
    if (focused && current.editable && !composingNow && isInTable(state)) {
      const tablePos = findEnclosingTablePos(state);
      const prevTable = lastTableToolbarRef.current;
      const coords = prevTable?.doc === state.doc && prevTable.tablePos === tablePos
        ? prevTable.coords
        : measureTableToolbarPosition(current, editorHostWrapRef.current, state.selection.$from);
      lastTableToolbarRef.current = { doc: state.doc, tablePos, coords };
      const canCommentOnCell = commentableTableCell(state.selection);
      setTableToolbarPos((prev) =>
        prev && coords && prev.left === coords.left && prev.top === coords.top && prev.canCommentOnCell === canCommentOnCell
          ? prev
          : coords && { ...coords, canCommentOnCell },
      );
    } else {
      lastTableToolbarRef.current = null;
      setTableToolbarPos((prev) => (prev === null ? prev : null));
    }
    const { from, empty } = state.selection;
    if (empty && linkDraftRef.current === null) {
      setSelectionBar((prev) => (prev === null ? prev : null));
      return;
    }
    const selCtx = readEditorSelectionContext(state);
    const caps = selectionToolbarCapabilities({
      hasNonEmptySelection: !empty,
      hasFocus: focused,
      isComposing: composingNow,
      hasActiveDraft: linkDraftRef.current !== null,
      whollyInCodeBlock: selCtx.whollyInCodeBlock,
      hasInlineCodeMark: selCtx.hasInlineCodeMark,
      canEdit: current.editable,
      canComment,
      quoteLen: selCtx.quote.length,
    });
    if (!caps.showToolbar) {
      setSelectionBar(null);
      return;
    }
    const box = editorHostWrapRef.current.getBoundingClientRect();
    const coords = readEditorSelectionViewportCoords(current, from);
    if (!coords) {
      setSelectionBar(null);
      return;
    }
    setSelectionBar({
      anchor: {
        left: coords.left - box.left,
        top: coords.top - box.top,
        bottom: coords.bottom - box.top,
        viewportTop: coords.top,
      },
      showFormatting: caps.showFormatting,
      showComment: caps.showComment,
      hideLocalCursorFlag: caps.hideLocalCursorFlag,
      marks: readEditorSelectionMarks(state),
      link: linkAt(state),
      selectedText: selCtx.quote,
    });
  };
  useLayoutEffect(() => {
    const current = viewRef.current;
    if (current && !current.isDestroyed && !current.state.selection.empty) syncSelectionBarRef.current(current);
  }, [canComment]);

  const localCursorSyncRef = useRef<(() => void) | null>(null);
  const completionFieldRef = useRef<ComposerField | null>(null);
  const activeCompletionBlockRef = useRef<ActiveTextblockSnapshot | null>(null);
  const imeGuardRef = useRef<DocumentImeGuard | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadFilesRef = useRef<(files: readonly File[], at?: number | null) => void>(() => {});
  const uploadingCountRef = useRef(0);
  const [initialOpenMarkdown] = useState<string>(() => editableMarkdownOf(buildInitialDoc(props.initialBody, docCacheRef.current)));
  const [picks, setPicks] = useState<ComposerInvocationDraft | undefined>(() =>
    updateComposerInvocationDraft(props.initialInvocationDraft, initialOpenMarkdown),
  );
  const picksRef = useRef<ComposerInvocationDraft | undefined>(picks);
  const canPublishDraftRef = useRef<() => boolean>(() => false);
  const updatePicks = (next: ComposerInvocationDraft | undefined) => {
    picksRef.current = next;
    setPicks(next);
    if (canPublishDraftRef.current()) propsRef.current.onInvocationDraftChange?.(next);
  };
  const sendDraftRef = useRef(useSendLiveBlockDraft());
  sendDraftRef.current = useSendLiveBlockDraft();
  const reportHumanCursorRef = useRef(useReportHumanWorkingCursor());
  reportHumanCursorRef.current = useReportHumanWorkingCursor();

  const [draftText, setDraftText] = useState(() => initialOpenMarkdown);
  const [completionDraft, setCompletionDraft] = useState<{ readonly text: string; readonly allowSlash: boolean }>({ text: "", allowSlash: true });
  const [landedDraft, setLandedDraft] = useState<string>(() => (
    props.mode === "edit"
      ? (props.initialBaselineBody !== undefined
          ? editableMarkdownOf(buildInitialDoc(props.initialBaselineBody, docCacheRef.current))
          : initialOpenMarkdown)
      : ""
  ));
  const [mentionQuery, setMentionQuery] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [caretRect, setCaretRect] = useState<CaretRect | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<ChannelAttachment[]>(() => [...(props.initialDraftAttachments ?? [])]);
  const [inlineImageIds, setInlineImageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingUploads, setPendingUploads] = useState<PendingLiveUpload[]>([]);
  const pendingUploadsRef = useRef<Map<string, PendingLiveUpload>>(new Map());
  const [openDraftImageId, setOpenDraftImageId] = useState<string | null>(null);
  const openDraftImageIdRef = useRef<string | null>(null);
  openDraftImageIdRef.current = openDraftImageId;
  const [isEmptyDoc, setIsEmptyDoc] = useState(() => !initialOpenMarkdown.trim());
  const [commitError, setCommitError] = useState<LiveBlockCommitError | null>(null);
  const retryCommitRef = useRef<(() => void) | null>(null);
  const currentAccessToken = session?.access_token ?? null;
  const currentUserId = user?.id ?? null;

  useEffect(() => {
    if (!commitError?.requiresSignIn || !currentAccessToken) return;
    if (commitError.failedAccessToken && currentAccessToken === commitError.failedAccessToken) return;
    const diffAccount = Boolean(commitError.failedAccountId && currentUserId && currentUserId !== commitError.failedAccountId);
    setCommitError({
      text: diffAccount
        ? "You signed in with a different account. Copy your text before posting it here."
        : "Signed back in. Click Try again or press ⌘/Ctrl+Enter to send your message.",
      retryable: !diffAccount,
      requiresSignIn: false,
      canRetryCommit: !diffAccount && (commitError.canRetryCommit ?? true),
    });
  }, [commitError, currentAccessToken, currentUserId]);

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const [attachOwnerId] = useState(() => `live-block-attach:${crypto.randomUUID()}`);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node && attachMenuRef.current?.contains(event.target))) setAttachMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setAttachMenuOpen(false); };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [attachMenuOpen]);

  const referenceTargets = useLiveBlockReferenceTargets(
    props.mode,
    editorActive || /(?:page:|channel:|xmatrix:connector\/)/iu.test(draftText),
    props.onOpenInternalAppLink,
  );
  const referenceTargetsRef = useRef<PageReferenceTargets | undefined>(referenceTargets);
  referenceTargetsRef.current = referenceTargets;

  useAttachmentDropSink({
    id: attachOwnerId,
    active: Boolean(editorActive && (props.onUploadFile || props.onUploadImage) && (props.mode === "edit" || props.afterBlockId || props.underBlockId)),
    priority: 30,
    label: props.mode === "edit" ? "this block" : "this reply",
    canAccept: (_target, point) => {
      if (typeof document === "undefined") return true;
      const other = document.elementFromPoint(point.clientX, point.clientY)?.closest?.('[data-coeditable-block="true"]');
      return !(other && wrapRef.current && !other.contains(wrapRef.current) && !wrapRef.current.contains(other));
    },
    onCandidates: (candidates, point) => {
      const files = candidates.map((candidate) => candidate.file);
      if (files.length === 0) return;
      let at: number | null = null;
      const currentView = viewRef.current;
      if (currentView && !currentView.isDestroyed) {
        const rect = currentView.dom.getBoundingClientRect();
        if (point.clientX >= rect.left && point.clientX <= rect.right && point.clientY >= rect.top && point.clientY <= rect.bottom) {
          at = currentView.posAtCoords({ left: point.clientX, top: point.clientY })?.pos ?? null;
        }
      }
      uploadFilesRef.current(files, at);
    },
  });

  const removeInlineImageBySrcRef = useRef<(src: string, pos?: number) => void>(() => {});
  const imageViewsRef = useRef<Set<LiveBlockImageViewHandle>>(new Set());
  const [attachmentPortals] = useState(() => new LiveBlockPortalRegistry<LiveBlockMediaPortalTarget>("media-portal", mediaPortalTargetKey));
  const attachmentPortalEntries = useSyncExternalStore(attachmentPortals.subscribe, attachmentPortals.snapshot, attachmentPortals.snapshot);
  const [invocationPortals] = useState(() => createLiveBlockInvocationPortals());
  const [mentionFacePortals] = useState(() => new LiveBlockPortalRegistry<FaceOf>("live-mention-face", faceIdentityKey));
  const mentionFacePortalEntries = useSyncExternalStore(mentionFacePortals.subscribe, mentionFacePortals.snapshot, mentionFacePortals.snapshot);
  const readerLocale = useReaderLocale();
  const readerLocaleRef = useRef(readerLocale);
  readerLocaleRef.current = readerLocale;
  const [armedDelete, setArmedDelete] = useState<LiveBlockArmedDeleteState | null>(null);
  const armedDeleteRef = useRef<LiveBlockArmedDeleteState | null>(null);
  const setArmedDeleteState = (next: LiveBlockArmedDeleteState | null) => {
    armedDeleteRef.current = next;
    setArmedDelete(next);
  };
  const commandBarRef = useRef<HTMLDivElement | null>(null);
  const commandActionsRef = useRef({ onConfirm: () => {}, onCancel: () => {} });
  const invocationSpanActionsRef = useRef({
    onEdit: (_spanKey: string) => {},
    onArmDelete: (_spanKey: string) => {},
    onConfirmDelete: (_spanKey: string) => {},
    onCancelDelete: () => {},
  });
  const [localLandedAt, setLocalLandedAt] = useState<string | undefined>(undefined);
  const localLandedAtRef = useRef<string | undefined>(undefined);
  localLandedAtRef.current = localLandedAt;
  const refreshImageViews = () => { for (const handle of imageViewsRef.current) handle.refresh(); };

  const cancelPendingUpload = (id: string) => {
    const entry = pendingUploadsRef.current.get(id);
    if (!entry) return;
    pendingUploadsRef.current.delete(id);
    uploadingCountRef.current = pendingUploadsRef.current.size;
    entry.controller.abort();
    entry.request?.abort();
    removeInlineImageBySrcRef.current(`attachment:${id}`);
    if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
    setPendingUploads((prev) => prev.filter((item) => item.id !== id));
  };

  const pickNativeAttachment = (source: NativeAttachmentPickerSource) => {
    setAttachMenuOpen(false);
    openNativeAttachmentPanel({
      source,
      multiple: true,
      origin: { ownerId: attachOwnerId, draftRevision: 0, scope: props.draftId },
      deliver: (files) => { if (files && files.length > 0) uploadFilesRef.current(Array.from(files)); },
    });
  };
  const handleAttachButtonClick = () => {
    if (getDesktopBridge()?.nativeAttachmentOpenPanel) setAttachMenuOpen((open) => !open);
    else openBrowserFileInput(fileInputRef.current);
  };
  const handleAttachButtonClickRef = useRef(handleAttachButtonClick);
  handleAttachButtonClickRef.current = handleAttachButtonClick;

  const syncCaretRect = () => {
    const next = readCaretViewportRect(viewRef.current, hostRef.current);
    setCaretRect((prev) => (
      (!next && !prev)
      || (next && prev && Math.abs(next.left - prev.left) < 0.5 && Math.abs(next.top - prev.top) < 0.5 && Math.abs(next.bottom - prev.bottom) < 0.5)
        ? prev
        : next
    ));
  };
  const syncCaretRectRef = useRef(syncCaretRect);
  syncCaretRectRef.current = syncCaretRect;

  const computePopoverPos = useCallback((opts?: { preferredWidth?: number; maxHeight?: number }) => (
    caretRect && typeof window !== "undefined"
      ? computeCaretPopoverPosition(
          caretRect,
          {
            width: window.visualViewport?.width ?? window.innerWidth,
            height: window.visualViewport?.height ?? window.innerHeight,
          },
          opts,
        )
      : null
  ), [caretRect]);
  const caretPopoverPos = useMemo(() => computePopoverPos(), [computePopoverPos]);
  const fallbackMentionPopoverPos = useMemo(() => computePopoverPos({
    preferredWidth: 256,
    maxHeight: 224,
  }), [computePopoverPos]);

  const mentionOpenRef = useRef(false);
  const mentionQueryRef = useRef<ActiveMentionQuery | null>(null);
  const mentionIndexRef = useRef(0);
  const attachedFilesRef = useRef<ChannelAttachment[]>([]);
  attachedFilesRef.current = attachedFiles;
  const knownUploadedImagesRef = useRef<Map<string, ChannelAttachment>>(new Map(props.initialDraftAttachments?.map((file) => [file.id, file])));
  const committedAttachmentsByPlaceRef = useRef<Map<number, ChannelAttachment>>(new Map());
  const imageResolverRef = useRef<LiveBlockImageResolver>({ resolve: () => null });
  imageResolverRef.current = {
    canRenderViaPortal: (refId: string) => {
      if (!propsRef.current.renderExistingAttachment || pendingUploadsRef.current.has(refId) || mediaPlace(attachedFilesRef.current, refId)) {
        return false;
      }
      if (/^[1-9][0-9]*$/u.test(refId)) {
        const place = Number(refId);
        const committed = committedAttachmentsByPlaceRef.current.get(place);
        if (committed && typeof committed.url === "string" && committed.url) return false;
        return Boolean(propsRef.current.existingAttachments?.[place - 1]);
      }
      if (mediaPlace([...committedAttachmentsByPlaceRef.current.values()], refId)?.url) return false;
      return Boolean(mediaPlace(propsRef.current.existingAttachments, refId));
    },
    canRenderMarkdownImageViaPortal: (src: string) => isSafeMessageImageSrc(src),
    resolve: (src, alt) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return null;
      const pending = pendingUploadsRef.current.get(refId);
      if (pending) {
        const pct = Math.max(0, Math.min(100, Math.round(pending.progress)));
        return {
          url: pending.previewUrl ?? undefined,
          name: pending.name || (pending.kind === "video" ? "video" : "image"),
          kind: pending.kind === "video" ? "video" : "image",
          width: pending.width,
          height: pending.height,
          removable: true,
          progress: {
            label: uploadProgressLabel(pending.status, pct),
            pct,
            measured: pending.status === "uploading" || pending.status === "compressing",
          },
        };
      }
      const fresh = mediaPlace(attachedFilesRef.current, refId, alt)
        ?? mediaPlace([...committedAttachmentsByPlaceRef.current.values()], refId, alt)
        ?? mediaPlace([...knownUploadedImagesRef.current.values()], refId, alt);
      if (fresh) {
        const kind = detectLiveMediaKind(fresh);
        return {
          galleryId: fresh.id,
          url: typeof fresh.url === "string" && fresh.url ? fresh.url : undefined,
          name: fresh.name || (kind === "video" ? "video" : "image"),
          kind: kind === "video" ? "video" : "image",
          width: fresh.width,
          height: fresh.height,
          removable: true,
        };
      }
      if (/^[1-9][0-9]*$/u.test(refId)) {
        const place = Number(refId);
        const resolved = resolveExistingAttachmentMedia(
          propsRef.current.existingAttachments?.[place - 1],
          committedAttachmentsByPlaceRef.current.get(place),
        );
        if (resolved) return resolved;
      }
      const byId = resolveExistingAttachmentMedia(mediaPlace(propsRef.current.existingAttachments, refId));
      if (byId) return byId;
      const media = parseChannelMedia(src);
      const url = media && documentMediaUrl(propsRef.current.crdtSession?.channelId, src);
      return media && url ? {
        url,
        name: media.file,
        kind: media.video ? "video" : "image",
        removable: false,
      } : null;
    },
    onOpen: setOpenDraftImageId,
    onRemove: (src, pos) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      if (openDraftImageIdRef.current === refId) setOpenDraftImageId(null);
      removeInlineImageBySrcRef.current(src, pos);
    },
    onVideoMetadata: (src, dimensions) => {
      const refId = attachmentIdFromImageSrc(src);
      const pending = refId ? pendingUploadsRef.current.get(refId) : undefined;
      if (!pending || (pending.width === dimensions.width && pending.height === dimensions.height)) return;
      pendingUploadsRef.current.set(refId!, { ...pending, ...dimensions });
      refreshImageViews();
    },
  };
  const applyExternalDraftRef = useRef<(next: string, nextCursor?: number, base?: string) => TextblockCompletionApplyResult | null>(() => null);
  const resumeAutoCommitRef = useRef<() => void>(() => {});

  const completionEnabled = Boolean(props.completion?.enabled);
  const liveChannel = useChannelForComposer(props.completion?.channel ?? null);
  const liveChannelRef = useRef(liveChannel);
  liveChannelRef.current = liveChannel;

  const draftGalleryImages = useMemo<GalleryImage[]>(() => {
    const seen = new Set<string>();
    const items: GalleryImage[] = [];
    for (const item of [...committedAttachmentsByPlaceRef.current.values(), ...attachedFiles]) {
      if (detectLiveMediaKind(item) !== "image" || typeof item.url !== "string" || !item.url || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push({ id: item.id, name: item.name || "image", src: item.url });
    }
    for (const item of pendingUploads) {
      if (item.kind !== "image" || !item.previewUrl || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push({ id: item.id, name: item.name || "image", src: item.previewUrl });
    }
    return items;
  }, [attachedFiles, pendingUploads]);
  const openDraftImage = draftGalleryImages.find((image) => image.id === openDraftImageId);
  useEffect(() => { if (openDraftImageId && !openDraftImage) setOpenDraftImageId(null); }, [openDraftImage, openDraftImageId]);
  useEffect(() => { refreshImageViews(); }, [props.existingAttachments, attachedFiles, pendingUploads]);

  const instanceTargetScope = props.completion?.instanceTargetScope ?? "channel";
  const hasMentionToken = /[@＠]/u.test(draftText);
  const timelineMentionIndex = useMentionReadIndex(hasMentionToken && completionEnabled && instanceTargetScope === "channel");
  const fallbackMentionCandidates = props.mentionCandidates;
  const mentionReadIndex = useMemo(() => {
    if (!hasMentionToken) return null;
    if (completionEnabled) {
      if (timelineMentionIndex && instanceTargetScope === "channel") return timelineMentionIndex;
      return buildMentionReadIndex(
        channelMentionCandidates(liveChannel, props.completion?.localContext ?? null, [], props.completion?.space ?? null, instanceTargetScope),
        instanceTargetScope === "channel" ? liveChannel?.presence : undefined,
      );
    }
    if (!fallbackMentionCandidates?.length) return null;
    return buildMentionReadIndex(fallbackMentionCandidates.map((c) => ({
      id: c.id,
      name: c.label,
      kind: c.kind,
      status: "online" as const,
      mention: c.token,
      face: c.face,
    })));
  }, [hasMentionToken, completionEnabled, timelineMentionIndex, instanceTargetScope, liveChannel, props.completion?.localContext, props.completion?.space, fallbackMentionCandidates]);

  const busyInstances = useMemo(
    () => (completionEnabled && props.mode === "insert" && hasMentionToken ? busyMentionInstances(liveChannel, instanceTargetScope) : []),
    [completionEnabled, props.mode, hasMentionToken, liveChannel, instanceTargetScope],
  );
  const referenceRanges = picks?.bindings;
  const currentUserIdentityId = user ? `user:${user.id}` : undefined;
  const activeInvocationBlockId = boundBlockIdState ?? (props.mode === "edit" ? (props.blockId ?? null) : null);
  const invocationScope = useChannelBlockInvocationScope(activeInvocationBlockId, draftText, localLandedAt);
  const invocationScopeRef = useRef<MentionReadMessageScope | null>(invocationScope);
  invocationScopeRef.current = invocationScope;
  const invocationCandidates = useMemo(() => {
    if (!hasMentionToken || !invocationScope) return null;
    const spans = collectLiveBlockInvocationSegments(draftText, invocationScope, mentionReadIndex);
    if (spans.length === 0) return null;
    return {
      signature: liveBlockInvocationSpanSignature(spans),
      byKey: new Map(spans.map(({ key, segment }) => [key, segment] as const)),
    };
  }, [hasMentionToken, draftText, invocationScope, mentionReadIndex]);
  const invocationCandidateSignature = invocationCandidates?.signature ?? "";
  const mentionDecorations = useMemo(
    () => ({
      mentionIndex: mentionReadIndex,
      busyInstances,
      currentUserIdentityId,
      references: referenceRanges,
      hasMentionToken,
      invocationCandidateSignature,
    }),
    [mentionReadIndex, busyInstances, currentUserIdentityId, referenceRanges, hasMentionToken, invocationCandidateSignature],
  );
  const latestDecorationInputsRef = useRef(mentionDecorations);
  const decorationInputsRef = useRef(mentionDecorations);
  const syncMentionDecorations = useCallback((view: EditorView) => {
    const prev = decorationInputsRef.current;
    const next = latestDecorationInputsRef.current;
    if (prev === next || view.isDestroyed || (imeGuardRef.current?.isBusy(view) ?? view.composing)) return;
    decorationInputsRef.current = next;
    if (next.hasMentionToken || prev.hasMentionToken || next.references?.length || prev.references?.length) view.setProps({});
  }, []);
  const updateCompletionDraft = (text: string, allowSlash: boolean) => {
    setCompletionDraft((prev) => (prev.text === text && prev.allowSlash === allowSlash ? prev : { text, allowSlash }));
  };
  const completion = useComposerCompletion({
    draft: completionDraft.text,
    landedDraft,
    allowSlashCommands: completionDraft.allowSlash,
    isSummonLanded: (summon) => {
      const currentView = viewRef.current;
      const snap = activeCompletionBlockRef.current;
      return Boolean(currentView && !currentView.isDestroyed && snap)
        && isTextblockSummonLanded(currentView!.state.doc, landedDraft, snap!.blockStart, completionDraft.text, summon);
    },
    onDraftChange: (next, nextCursor) => {
      const applied = applyExternalDraftRef.current(next, nextCursor, completionDraft.text);
      if (!applied) return;
      updateCompletionDraft(applied.blockText, applied.allowSlash);
      updatePicks(updateComposerInvocationDraft(picksRef.current, applied.fullMarkdown));
      setDraftText(applied.fullMarkdown);
    },
    channel: liveChannel,
    space: props.completion?.space ?? null,
    token: props.completion?.token ?? null,
    workspaces: props.completion?.workspaces ?? NO_WORKSPACES,
    localContext: props.completion?.localContext ?? null,
    enabled: completionEnabled && editorActive,
    instanceTargetScope,
    panelPlacement: "popover",
    onConfigureAppConnector: () => {
      const spaceId = props.completion?.space?.id;
      if (spaceId) props.completion?.onOpenAppsForSpace?.(spaceId);
    },
    onEditHarnessProfile: props.completion?.onEditHarnessProfile,
    fieldRef: completionFieldRef,
  });
  const completionRef = useRef(completion);
  completionRef.current = completion;

  const filteredMentions = useMemo(
    () => (!completionEnabled && mentionQuery ? filterMentionCandidates(props.mentionCandidates ?? [], mentionQuery.query) : []),
    [completionEnabled, mentionQuery, props.mentionCandidates],
  );
  const filteredMentionsRef = useRef(filteredMentions);
  filteredMentionsRef.current = filteredMentions;
  mentionOpenRef.current = Boolean(!completionEnabled && mentionQuery && filteredMentions.length > 0);
  mentionQueryRef.current = mentionQuery;
  mentionIndexRef.current = mentionIndex;
  const anyCompletionPopoverOpen = Boolean((completionEnabled && completion.isCompletionOpen) || mentionOpenRef.current);
  const anyCompletionPopoverOpenRef = useRef(anyCompletionPopoverOpen);
  anyCompletionPopoverOpenRef.current = anyCompletionPopoverOpen;

  useLayoutEffect(() => {
    if (!anyCompletionPopoverOpen) return;
    syncCaretRectRef.current();
    return subscribeViewportReposition(() => syncCaretRectRef.current());
  }, [anyCompletionPopoverOpen, draftText]);

  const applyMentionRef = useRef<(candidate: InlineMentionCandidate) => void>(() => {});

  return {
    completion,
    user,
    propsRef,
    docCacheRef,
    authUserRef,
    authAccessTokenRef,
    wrapRef,
    editorHostWrapRef,
    hostRef,
    menuRef,
    commandBarRef,
    viewRef,
    editorView,
    setEditorView,
    bumpEditorStateVersion,
    setEditorFocused,
    editorFocused,
    editorActive,
    syncedProgramsRef,
    syncedReferenceTargetsRef,
    syncedInlineEmbedsRef,
    syncedCollabCursorRef,
    syncedCollabSelectionsRef,
    syncedExternalCursorsRef,
    syncedExternalBodyRef,
    mentionDecorations,
    syncMentionDecorations,
    collabCursorRegistry,
    focusEditorAtRef,
    syncExternalBodyRef,
    lastAppliedFocusSeedRef,
    commentPortals,
    commentSource,
    commentDecorationsRef,
    notifyCommentDocChangedRef,
    selectionBar,
    setSelectionBar,
    tableToolbarPos,
    setTableToolbarPos,
    linkDraft,
    setLinkDraft,
    syncSelectionBarRef,
    imeGuardRef,
    localCursorSyncRef,
    completionFieldRef,
    activeCompletionBlockRef,
    fileInputRef,
    uploadFilesRef,
    uploadingCountRef,
    picks,
    setPicks,
    picksRef,
    canPublishDraftRef,
    updatePicks,
    sendDraftRef,
    reportHumanCursorRef,
    draftText,
    setDraftText,
    landedDraft,
    setLandedDraft,
    mentionQuery,
    setMentionQuery,
    mentionIndex,
    setMentionIndex,
    attachedFiles,
    setAttachedFiles,
    inlineImageIds,
    setInlineImageIds,
    pendingUploads,
    setPendingUploads,
    pendingUploadsRef,
    openDraftImage,
    setOpenDraftImageId,
    openDraftImageIdRef,
    isEmptyDoc,
    setIsEmptyDoc,
    commitError,
    setCommitError,
    retryCommitRef,
    attachMenuOpen,
    attachMenuRef,
    attachOwnerId,
    referenceTargets,
    referenceTargetsRef,
    removeInlineImageBySrcRef,
    imageViewsRef,
    attachmentPortals,
    attachmentPortalEntries,
    invocationPortals,
    mentionFacePortals,
    mentionFacePortalEntries,
    readerLocale,
    readerLocaleRef,
    armedDelete,
    armedDeleteRef,
    setArmedDeleteState,
    commandActionsRef,
    invocationSpanActionsRef,
    boundBlockIdState,
    setBoundBlockIdState,
    setLocalLandedAt,
    localLandedAtRef,
    refreshImageViews,
    cancelPendingUpload,
    pickNativeAttachment,
    handleAttachButtonClick,
    handleAttachButtonClickRef,
    syncCaretRectRef,
    caretPopoverPos,
    fallbackMentionPopoverPos,
    mentionOpenRef,
    mentionQueryRef,
    mentionIndexRef,
    attachedFilesRef,
    knownUploadedImagesRef,
    committedAttachmentsByPlaceRef,
    imageResolverRef,
    applyExternalDraftRef,
    resumeAutoCommitRef,
    completionEnabled,
    liveChannelRef,
    draftGalleryImages,
    latestDecorationInputsRef,
    decorationInputsRef,
    invocationScope,
    invocationCandidates,
    invocationScopeRef,
    updateCompletionDraft,
    completionRef,
    filteredMentions,
    filteredMentionsRef,
    anyCompletionPopoverOpenRef,
    applyMentionRef,
  };
}

export type LiveBlockBindings = ReturnType<typeof useLiveBlockBindings>;

function canDeferFirstFrameEmptyInsert(props: LiveBlockEditorProps): boolean {
  if (
    props.mode !== "insert" || props.startsConversation || props.autoFocus !== false || props.initialBody
    || props.initialDirty || props.initialDraftAttachments?.length || props.initialFiles?.length
    || props.initialInvocationDraft || props.stagedLeadMarkdown || props.stagedAppendMarkdown
    || props.focusRequest || props.crdtSession || props.showAttachButton === true
  ) {
    return false;
  }
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && !window.matchMedia("(pointer: coarse)").matches;
}

export function LiveBlockEditor(props: LiveBlockEditorProps) {
  const [promoted, setPromoted] = useState<{
    readonly draftId: string;
    readonly caret?: LiveBlockCaretTarget
  } | null>(null);
  const [hydratedInsertDraftId, setHydratedInsertDraftId] = useState<string | null>(null);
  // Monotonically latch mounted LiveBlockEditorActive per draftId so remote overlays clearing never unmount active focus/IME.
  const latchedActiveDraftRef = useRef<string | null>(null);
  const pendingEarlySeedRef = useRef<{ text: string; focus?: boolean; appendAtEnd?: boolean } | null>(null);
  const promotedForDraft = promoted && promoted.draftId === props.draftId ? promoted : null;
  const shouldRenderResting = !promotedForDraft
    && latchedActiveDraftRef.current !== props.draftId
    && Boolean(props.onTaskEdit)
    && canUseRestingLiveBlockSurface(props);
  const shouldDeferEmptyInsert = !shouldRenderResting
    && !promotedForDraft
    && hydratedInsertDraftId !== props.draftId
    && latchedActiveDraftRef.current !== props.draftId
    && canDeferFirstFrameEmptyInsert(props);

  useLayoutEffect(() => {
    if (!shouldRenderResting && !shouldDeferEmptyInsert) {
      latchedActiveDraftRef.current = props.draftId;
      if (pendingEarlySeedRef.current && props.seedEarlyInputRef?.current) {
        const queued = pendingEarlySeedRef.current;
        pendingEarlySeedRef.current = null;
        props.seedEarlyInputRef.current(queued.text, queued.focus, queued.appendAtEnd);
      }
    }
  }, [props.draftId, props.seedEarlyInputRef, shouldDeferEmptyInsert, shouldRenderResting]);

  const { draftId, focusComposerRef, seedEarlyInputRef, uploadHandleRef } = props;
  useLayoutEffect(() => {
    if (!shouldDeferEmptyInsert) return;
    const promoteNow = () => flushSync(() => setPromoted({ draftId }));
    const deferredSeed = (text: string, focus?: boolean, appendAtEnd?: boolean) => {
      pendingEarlySeedRef.current = { text, focus, appendAtEnd };
      promoteNow();
    };
    const deferredUploadHandle: LiveBlockUploadHandle = {
      uploadFiles: (files, at) => {
        promoteNow();
        uploadHandleRef?.current?.uploadFiles(files, at);
      },
      openPicker: () => {
        promoteNow();
        uploadHandleRef?.current?.openPicker();
      },
    };
    if (focusComposerRef) focusComposerRef.current = promoteNow;
    if (seedEarlyInputRef) seedEarlyInputRef.current = deferredSeed;
    if (uploadHandleRef) uploadHandleRef.current = deferredUploadHandle;
    return () => {
      if (focusComposerRef && focusComposerRef.current === promoteNow) focusComposerRef.current = null;
      if (seedEarlyInputRef && seedEarlyInputRef.current === deferredSeed) seedEarlyInputRef.current = null;
      if (uploadHandleRef && uploadHandleRef.current === deferredUploadHandle) uploadHandleRef.current = null;
    };
  }, [draftId, focusComposerRef, seedEarlyInputRef, uploadHandleRef, shouldDeferEmptyInsert]);

  if (shouldRenderResting && props.onTaskEdit) {
    return (
      <RestingLiveBlockSurface
        draftId={props.draftId}
        blockId={props.blockId}
        initialBody={props.initialBody}
        ariaLabel={props.ariaLabel}
        className={cn("ProseMirror", LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME)}
        collaborativeCursor={props.collaborativeCursor}
        onTaskEdit={props.onTaskEdit}
        onOpenInternalAppLink={props.onOpenInternalAppLink}
        onPromote={(caret) => flushSync(() => setPromoted({ draftId: props.draftId, caret }))}
      />
    );
  }
  if (shouldDeferEmptyInsert) {
    return (
      <div className={cn("relative w-full min-w-0", props.className)} data-testid="live-block-editor" data-mode="insert">
        <div className="relative w-full min-w-0">
          {props.placeholder ? <div
            aria-hidden="true"
            className={DOCUMENT_EDITOR_PLACEHOLDER_CLASS}
          >{props.placeholder}</div> : null}
          <div className="min-w-0 max-w-full">
            <div
              role="textbox"
              tabIndex={0}
              aria-label={props.ariaLabel}
              aria-multiline="true"
              className={cn("ProseMirror", LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME)}
              onPointerEnter={() => setHydratedInsertDraftId(props.draftId)}
              onPointerDown={() => flushSync(() => setPromoted({ draftId: props.draftId }))}
              onFocus={() => flushSync(() => setPromoted({ draftId: props.draftId }))}
            >
              <p><br className="ProseMirror-trailingBreak" /></p>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <LiveBlockEditorActive
      {...props}
      initialCaret={promotedForDraft?.caret ?? props.initialCaret}
      autoFocus={promotedForDraft ? true : props.autoFocus}
    />
  );
}

function LiveBlockEditorActive(props: LiveBlockEditorProps) {
  const b = useLiveBlockBindings(props);
  const {
    attachmentPortals,
    collabCursorRegistry,
    invocationPortals,
    mentionFacePortals,
    editorView,
    setEditorView,
    viewRef,
    syncedProgramsRef,
    latestDecorationInputsRef,
    mentionDecorations,
    syncMentionDecorations,
    referenceTargets,
    syncedReferenceTargetsRef,
    syncedInlineEmbedsRef,
    syncedCollabCursorRef,
    syncedCollabSelectionsRef,
    syncedExternalCursorsRef,
    propsRef,
    syncedExternalBodyRef,
    syncExternalBodyRef,
    lastAppliedFocusSeedRef,
    focusEditorAtRef,
    uploadFilesRef,
    completion,
    resumeAutoCommitRef,
    filteredMentions,
    setMentionIndex,
  } = b;
  const mountBindings = useRef(b);
  mountBindings.current = b;
  useLayoutEffect(
    () => mountLiveBlockEditor(mountBindings.current),
    [attachmentPortals, collabCursorRegistry, invocationPortals, mentionFacePortals, props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId],
  );

  useLayoutEffect(() => {
    if (props.commentAnchors?.length && !editorView && viewRef.current && !viewRef.current.isDestroyed) {
      setEditorView(viewRef.current);
    }
  }, [props.commentAnchors?.length, editorView, setEditorView, viewRef]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed || !props.programs || syncedProgramsRef.current === props.programs) return;
    syncedProgramsRef.current = props.programs;
    view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(props.programs)));
  }, [props.programs, syncedProgramsRef, viewRef]);

  useLayoutEffect(() => {
    latestDecorationInputsRef.current = mentionDecorations;
    if (viewRef.current) syncMentionDecorations(viewRef.current);
  }, [mentionDecorations, latestDecorationInputsRef, syncMentionDecorations, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed) return;
    if (referenceTargets && syncedReferenceTargetsRef.current !== referenceTargets) {
      syncedReferenceTargetsRef.current = referenceTargets;
      view.dispatch(view.state.tr.setMeta(referencesKey, true));
    }
    if (syncedInlineEmbedsRef.current !== props.inlineEmbeds) {
      syncedInlineEmbedsRef.current = props.inlineEmbeds;
      view.dispatch(view.state.tr.setMeta(flowInlineEmbedsKey, true));
    }
    if (syncedCollabCursorRef.current !== props.collaborativeCursor || syncedCollabSelectionsRef.current !== props.collaborativeSelections) {
      syncedCollabCursorRef.current = props.collaborativeCursor;
      syncedCollabSelectionsRef.current = props.collaborativeSelections;
      view.dispatch(
        view.state.tr
          .setMeta(liveBlockCollaborativeOverlayKey, {
            cursor: props.collaborativeCursor,
            selections: props.collaborativeSelections,
          })
          .setMeta(taskPlanLiveKey, resolveLiveBlockTaskPlanState(view.state.doc, props.collaborativeCursor, propsRef.current.externalCursors)),
      );
    }
    if (syncedExternalCursorsRef.current !== props.externalCursors) {
      syncedExternalCursorsRef.current = props.externalCursors;
      view.dispatch(
        view.state.tr
          .setMeta(externalWorkingCursorsKey, true)
          .setMeta(taskPlanLiveKey, resolveLiveBlockTaskPlanState(view.state.doc, propsRef.current.collaborativeCursor, props.externalCursors)),
      );
    }
  }, [
    referenceTargets,
    props.inlineEmbeds,
    props.collaborativeCursor,
    props.collaborativeSelections,
    props.externalCursors,
    syncedReferenceTargetsRef,
    syncedInlineEmbedsRef,
    syncedCollabCursorRef,
    syncedCollabSelectionsRef,
    syncedExternalCursorsRef,
    propsRef,
    viewRef,
  ]);

  useEffect(() => {
    if (!props.persistent || props.mode !== "edit" || syncedExternalBodyRef.current === props.initialBody) return;
    if (syncExternalBodyRef.current(props.initialBody)) syncedExternalBodyRef.current = props.initialBody;
  }, [props.initialBody, props.persistent, props.mode, syncedExternalBodyRef, syncExternalBodyRef]);

  useEffect(() => {
    const req = props.focusRequest;
    if (!req || req.seed === lastAppliedFocusSeedRef.current) return;
    lastAppliedFocusSeedRef.current = req.seed;
    focusEditorAtRef.current(req.caret, req.bodyOverride, req.baselineBody);
    if (req.files?.length) uploadFilesRef.current(req.files);
  }, [props.focusRequest, editorView, lastAppliedFocusSeedRef, focusEditorAtRef, uploadFilesRef]);

  useEffect(() => {
    if (!completion.isCompletionOpen && !completion.isCompletionLoading) resumeAutoCommitRef.current();
  }, [completion.isCompletionLoading, completion.isCompletionOpen, resumeAutoCommitRef]);

  useEffect(() => {
    setMentionIndex((index) => (filteredMentions.length === 0 ? 0 : Math.min(index, filteredMentions.length - 1)));
  }, [filteredMentions.length, setMentionIndex]);

  const [imeComposing, setImeComposing] = useState(false);
  const pendingCommandAction = useMemo(
    () => resolvePendingCommandAction(liveBlockCommandState(b.landedDraft, b.draftText)),
    [b.landedDraft, b.draftText],
  );
  const pendingCommandCopy = pendingCommandAction
    ? pendingCommandActionCopy(pendingCommandAction, b.readerLocale, typeof navigator !== "undefined" && /Mac/u.test(navigator.platform) ? "⌘" : "Ctrl")
    : null;
  const unboundInsert = props.mode === "insert" && !b.boundBlockIdState;
  const showAttachButton = Boolean((b.attachMenuOpen || (props.showAttachButton ?? unboundInsert)) && (props.onUploadFile || props.onUploadImage));
  const touch = useTouchCommands(Boolean(pendingCommandCopy));
  const desktopCommand = touch ? null : pendingCommandCopy;
  const showFooterRow = showAttachButton || Boolean(desktopCommand);

  const localCursorIdentity = useMemo(() => {
    const displayName = b.user?.name?.trim() || b.user?.email?.split("@")[0]?.trim() || "You";
    const userId = b.user?.id ?? "me";
    return {
      label: displayName,
      color: props.crdtSession?.userColor || props.localCursorColor || resolveWorkingCursorColor({
        kind: "user",
        id: userId,
        name: displayName,
      }),
      face: { kind: "user" as const, id: userId, name: displayName },
    };
  }, [b.user?.id, b.user?.name, b.user?.email, props.crdtSession?.userColor, props.localCursorColor]);

  const runEditorCommand = (command: Command, syncBar = false) => {
    const current = b.viewRef.current;
    if (!current || current.isDestroyed) return;
    command(current.state, (tr) => current.dispatch(sealKernelTransaction(tr)), current);
    current.focus();
    if (syncBar) b.syncSelectionBarRef.current(current);
  };

  function startComment(target: "selection" | "cell") {
    const current = b.viewRef.current;
    const targetMessageId = b.boundBlockIdState;
    if (!current || current.isDestroyed || !props.onStartComment || !targetMessageId) return;
    const { doc, selection } = current.state;
    if (target === "cell" && !commentableTableCell(selection)) return;
    const { from, to } = target === "cell" ? {
      from: selection.$from.start(),
      to: selection.$from.end(),
    } : selection;
    const draft = b.commentSource(doc).draft(targetMessageId, from, to, target === "cell", current);
    if (!draft) return;
    b.setSelectionBar(null);
    if (props.mode === "insert") current.dom.blur();
    props.onStartComment(draft);
  }

  const showRotatingHint = Boolean(props.rotatingHint?.active && b.isEmptyDoc && !imeComposing);
  const showStaticPlaceholder = Boolean(!showRotatingHint && props.placeholder && b.isEmptyDoc && !imeComposing);
  const isSoloDraftCaret = Boolean((props.startsConversation && !props.crdtSession) || (props.mode === "insert" && b.isEmptyDoc));
  const localCursorBarColor = isSoloDraftCaret ? "color-mix(in oklab, var(--primary) 78%, transparent)" : localCursorIdentity.color;
  const nonInlineAttachedFiles = b.attachedFiles.filter(
    (file) => detectLiveMediaKind(file) === "file" && !b.inlineImageIds.has(file.id) && !b.inlineImageIds.has(documentFileReference(file) ?? ""),
  );
  const pendingFileUploads = b.pendingUploads.filter((item) => item.kind === "file");

  return (
    <div
      ref={b.wrapRef}
      className={cn("relative min-w-0 max-w-full", props.className)}
      data-live-block-editor-wrap={props.mode}
      onClick={(event) => event.stopPropagation()}
    >
      {(props.onUploadFile || props.onUploadImage) && (
        <input
          ref={b.fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = event.currentTarget.files;
            if (files && files.length > 0) b.uploadFilesRef.current(Array.from(files));
            event.currentTarget.value = "";
          }}
        />
      )}
      <div
        ref={b.editorHostWrapRef}
        className="relative min-w-0 max-w-full"
        onCompositionStart={(event) => {
          const dom = b.viewRef.current?.dom;
          if (!dom || isTargetOwnedByEditorDom(dom, event.target)) setImeComposing(true);
        }}
        onCompositionEnd={(event) => {
          const dom = b.viewRef.current?.dom;
          if (!dom || isTargetOwnedByEditorDom(dom, event.target)) setImeComposing(false);
        }}
      >
        {showRotatingHint && props.rotatingHint && (
          <div aria-hidden="true" className={cn(DOCUMENT_EDITOR_PLACEHOLDER_CLASS, "truncate")}>
            <RotatingComposerHint
              active={showRotatingHint}
              commands={props.rotatingHint.commands}
              channels={props.rotatingHint.channels}
            />
          </div>
        )}
        {showStaticPlaceholder && (
          <div aria-hidden="true" className={DOCUMENT_EDITOR_PLACEHOLDER_CLASS}>{props.placeholder}</div>
        )}
        <div ref={b.hostRef} className="min-w-0 max-w-full" />
        {b.tableToolbarPos && (
          <DocumentTableToolbar
            position={b.tableToolbarPos}
            testId="live-block-table-tools"
            cellComment={props.onStartComment && b.boundBlockIdState ? {
              enabled: b.tableToolbarPos.canCommentOnCell && b.linkDraft === null,
              onClick: () => startComment("cell"),
            } : undefined}
            onRun={(command) => runEditorCommand(command, true)}
          />
        )}
        {b.linkDraft !== null && (
          <DocumentLinkPopover
            value={b.linkDraft}
            hasExistingLink={Boolean(b.selectionBar?.link)}
            anchor={b.selectionBar ? {
              left: b.selectionBar.anchor.left,
              top: b.selectionBar.anchor.top,
            } : {
              left: 8,
              top: 6,
            }}
            onChange={b.setLinkDraft}
            onApply={() => {
              runEditorCommand(setLink(b.linkDraft!));
              b.setLinkDraft(null);
            }}
            onRemove={() => {
              runEditorCommand(setLink(""));
              b.setLinkDraft(null);
            }}
            onCancel={() => {
              b.setLinkDraft(null);
              b.viewRef.current?.focus();
            }}
          />
        )}
        {b.selectionBar && b.linkDraft === null && (
          <DocumentSelectionToolbar
            anchor={b.selectionBar.anchor}
            testId="live-block-selection-menu"
            mobileQuote={b.selectionBar.selectedText}
            formatting={b.selectionBar.showFormatting ? {
              marks: b.selectionBar.marks,
              link: b.selectionBar.link,
              onToggleMark: (mark) => runEditorCommand(toggleMark(pageSchema.marks[mark]), true),
              onOpenLink: () => b.setLinkDraft(b.selectionBar!.link ?? ""),
            } : null}
            primaryAction={b.selectionBar.showComment && props.onStartComment ? {
              label: b.readerLocale === "zh" ? "评论" : "Comment",
              ariaLabel: b.readerLocale === "zh" ? "评论" : "Comment",
              title: b.readerLocale === "zh" ? "评论" : "Comment",
              dataAction: "start-reduction-request",
              onClick: () => startComment("selection"),
            } : null}
          />
        )}
        {b.editorView && b.editorActive && (
          <LocalHumanEditorCursor
            view={b.editorView}
            containerRef={b.editorHostWrapRef}
            syncRef={b.localCursorSyncRef}
            label={localCursorIdentity.label}
            color={localCursorIdentity.color}
            barColor={localCursorBarColor}
            face={localCursorIdentity.face}
            editable
            hideFlag={Boolean(
              b.selectionBar?.hideLocalCursorFlag
              || (props.mode === "insert" && b.isEmptyDoc)
              || (props.startsConversation && !props.crdtSession),
            )}
            typingStatusText={props.mode === "edit" ? (b.readerLocale === "zh" ? "正在改" : "Editing") : (b.readerLocale === "zh" ? "正在写" : "Writing")}
            idleStatusText={props.mode === "edit" ? (b.readerLocale === "zh" ? "在看" : "Viewing") : (b.readerLocale === "zh" ? "正在写" : "Writing")}
          />
        )}
      </div>
      {(nonInlineAttachedFiles.length > 0 || pendingFileUploads.length > 0) && (
        <div
          className="mt-2 flex w-full max-w-[min(42rem,100%)] min-w-0 flex-wrap gap-2"
          data-testid="live-block-attachments"
        >
          {[
            ...nonInlineAttachedFiles.map((file) => ({
              id: file.id,
              label: file.name || "attachment",
              maxClass: "max-w-[14rem]",
              ariaLabel: `Remove ${file.name || "attachment"}`,
              onDismiss: () => b.setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id)),
              testId: undefined as string | undefined,
              statusText: undefined as string | undefined,
            })),
            ...pendingFileUploads.map((item) => ({
              id: item.id,
              label: item.name,
              maxClass: "max-w-[12rem]",
              ariaLabel: `Cancel ${item.name}`,
              onDismiss: () => b.cancelPendingUpload(item.id),
              testId: "live-block-upload-placeholder",
              statusText: uploadProgressLabel(item.status, Math.max(0, Math.min(100, Math.round(item.progress)))),
            })),
          ].map((chip) => (
            <span
              key={chip.id}
              data-testid={chip.testId}
              className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-muted/65 px-2.5 py-1.5 text-xs text-foreground/85"
            >
              <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className={`${chip.maxClass} truncate`}>{chip.label}</span>
              {chip.statusText && (
                <span className="shrink-0 text-muted-foreground tabular-nums" data-testid="live-block-uploading">
                  {chip.statusText}
                </span>
              )}
              <button
                type="button"
                aria-label={chip.ariaLabel}
                onMouseDown={(event) => event.preventDefault()}
                onClick={chip.onDismiss}
                className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full hover:bg-foreground/10"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {b.commitError && (
        <ErrorSlip
          className="mt-2"
          density="compact"
          testId="live-block-commit-error"
          message={b.commitError.text}
          requiresSignIn={b.commitError.requiresSignIn}
          preserveDraftOnSignIn
          onRetry={b.commitError.retryable && b.commitError.canRetryCommit ? () => b.retryCommitRef.current?.() : undefined}
          onDismiss={() => b.setCommitError(null)}
          meta={(b.commitError.reference || b.commitError.report) ? (
            <>
              {b.commitError.reference ? <span className="text-[11px] text-muted-foreground">Error code: {b.commitError.reference}</span> : null}
              {b.commitError.report ? <span className="select-all text-[11px] text-muted-foreground">Report: {b.commitError.report}</span> : null}
            </>
          ) : null}
        />
      )}
      {touch && b.editorFocused && b.editorView && pendingCommandCopy && (
        <TouchCommandBar
          view={b.editorView}
          barRef={b.commandBarRef}
          copy={pendingCommandCopy}
          composing={imeComposing}
          onConfirm={() => b.commandActionsRef.current.onConfirm()}
          onCancel={() => b.commandActionsRef.current.onCancel()}
        />
      )}
      {showFooterRow && (
        <div
          className={cn(
            "relative flex items-center gap-2 text-muted-foreground",
            TAIL_ATTACHMENT_ROW_CLASS_NAME,
            desktopCommand && "mt-2",
            !desktopCommand && props.showAttachButton !== true && TAIL_TOUCH_ATTACHMENT_CLASS_NAME,
          )}
        >
          {showAttachButton && (
            <div
              ref={b.attachMenuRef}
              className={cn("relative flex items-center", props.showAttachButton !== true && TAIL_TOUCH_ATTACHMENT_CLASS_NAME)}
            >
              <button
                type="button"
                aria-label="Attach photo or video"
                title="Attach photo, video, or file"
                aria-expanded={b.attachMenuOpen ? true : undefined}
                data-testid="live-block-attach-button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={b.handleAttachButtonClick}
                className="-ml-2 inline-flex size-8 items-center justify-center rounded-full text-muted-foreground/55 transition-colors hover:bg-muted/60 hover:text-foreground"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
              {b.attachMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-60 max-w-[calc(100vw-2rem)]">
                  <PaperPopover className="overflow-hidden">
                    <ComposerAttachmentPanel
                      id={`${b.attachOwnerId}:menu`}
                      active={-1}
                      onSelect={b.pickNativeAttachment}
                    />
                  </PaperPopover>
                </div>
              )}
            </div>
          )}
          {desktopCommand && (
            <span
              role="status"
              data-testid="live-block-command-land-hint"
              data-command-action-kind={pendingCommandAction?.kind}
              className={cn("pointer-events-none select-none text-xs leading-5", desktopCommand.tone === "destructive" && "text-destructive")}
            >
              {desktopCommand.desktopHint}
            </span>
          )}
        </div>
      )}
      {b.completionEnabled && b.completion.isCompletionOpen && (
        <DocumentCompletionPortal
          containerRef={b.menuRef}
          position={b.caretPopoverPos}
          fallbackClassName="absolute left-0 top-full z-40 mt-1.5 w-[min(23rem,100%)]"
          testId="live-block-mention-menu"
          liveBlockMarker
          onClick={(event) => event.stopPropagation()}
        >
          {b.completion.renderOverlays()}
        </DocumentCompletionPortal>
      )}
      {b.openDraftImage && (
        <ImageGalleryLightbox
          images={b.draftGalleryImages}
          activeId={b.openDraftImage.id}
          onActiveChange={b.setOpenDraftImageId}
          onClose={() => b.setOpenDraftImageId(null)}
          originFor={(id) => b.wrapRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(id)}"]`) ?? null}
        />
      )}
      {b.attachmentPortalEntries.map((entry) =>
        createPortal(
          entry.target.kind === "attachment"
            ? (props.renderExistingAttachment?.(entry.target.refId) ?? null)
            : <MessageMarkdownImage src={entry.target.src} alt={entry.target.alt} />,
          entry.element,
          entry.key,
        ),
      )}
      {b.mentionFacePortalEntries.map((entry) => createPortal(<MentionChipFace of={entry.target} />, entry.element, entry.key))}
      {b.commentPortals}
      <LiveBlockCollaborativeCursorPortals registry={b.collabCursorRegistry} />
      <LiveBlockInvocationPortals
        portals={b.invocationPortals}
        segmentsByKey={b.invocationCandidates?.byKey}
        scope={b.invocationScope}
        editable={true}
        armedDelete={b.armedDelete}
        onEditSpan={(spanKey) => b.invocationSpanActionsRef.current.onEdit(spanKey)}
        onArmDeleteSpan={(spanKey) => b.invocationSpanActionsRef.current.onArmDelete(spanKey)}
        onConfirmDeleteSpan={(spanKey) => b.invocationSpanActionsRef.current.onConfirmDelete(spanKey)}
        onCancelDeleteSpan={() => b.invocationSpanActionsRef.current.onCancelDelete()}
      />
      {!b.completionEnabled && b.mentionQuery && b.filteredMentions.length > 0 && (() => {
        const popover = (
          <div
            ref={b.menuRef}
            className={b.fallbackMentionPopoverPos ? COMPLETION_PORTAL_CLASS : "absolute left-0 top-full z-40 mt-1 w-64"}
            style={b.fallbackMentionPopoverPos ? buildCaretPopoverStyle(b.fallbackMentionPopoverPos) : undefined}
            data-testid="live-block-mention-menu"
            data-completion-placement={b.fallbackMentionPopoverPos?.placement ?? "below"}
            onClick={(event) => event.stopPropagation()}
          >
            <CompletionPopover className="max-h-56 overflow-y-auto py-1.5">
              {b.filteredMentions.map((candidate, index) => (
                <button
                  key={`${candidate.kind}:${candidate.id}`}
                  type="button"
                  data-mention-candidate={candidate.token}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    b.applyMentionRef.current(candidate);
                  }}
                  className={cn(
                    "flex min-h-[34px] w-full items-center gap-2.5 rounded-none px-3 py-[6px] text-left text-[13.5px] leading-[1.35] transition-colors",
                    index === b.mentionIndex ? "bg-foreground/[0.085] text-foreground" : "text-foreground/90 hover:bg-foreground/[0.06]",
                  )}
                >
                  <Face
                    of={candidate.face}
                    size="xs"
                    shape="circle"
                    showKindBadge={false}
                    glass={false}
                    className="app-usage-face size-5! shrink-0 rounded-full"
                  />
                  <span className="truncate font-medium tracking-[-0.005em]">@{candidate.label}</span>
                  {candidate.detail && <span className="ml-auto truncate text-[12px] text-foreground/55">{candidate.detail}</span>}
                </button>
              ))}
            </CompletionPopover>
          </div>
        );
        return b.fallbackMentionPopoverPos && typeof document !== "undefined" ? createPortal(popover, document.body) : popover;
      })()}
    </div>
  );
}
