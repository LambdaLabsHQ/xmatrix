"use client";

import { parseChannelMedia } from "@xmatrix/protocol";
import { mediaPlace, documentFileReference, documentMediaUrl } from "./inline-attachments";
import { DOCUMENT_EDITOR_PLACEHOLDER_CLASS } from "@/components/document/document-layout-contract";
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./live-block-view";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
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
import { isSessionEndedMessage } from "@/lib/user-facing-error";
import { getDesktopBridge, type NativeAttachmentPickerSource } from "@/lib/desktop/bridge";
import { cn } from "@/lib/utils";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import { LocalHumanEditorCursor } from "../pages/local-human-editor-cursor";
import { readEditorSelectionContext, readEditorSelectionViewportCoords } from "../pages/page-editor-setup";
import { ImageGalleryLightbox, type GalleryImage } from "./attachment-lightbox";
import { useLiveBlockComments } from "./live-block-comments";
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { blockCommentDraft, editorQuoteRange, findAnchorQuoteRange, tableCellCommentAnchor, type CommentDraftAnchor, type ReductionAnchorReference } from "./reduction-request";
import { referencesKey, type PageReferenceTargets } from "../pages/page-reference-chips";
import type { ChannelBlockYjsPool } from "./channel-block-yjs-pool";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import { ComposerAttachmentPanel } from "./composer-attachment-panel";
import { openBrowserFileInput, openNativeAttachmentPanel } from "./composer-attachment-picker";
import { COMPLETION_PORTAL_CLASS, CompletionPopover, useComposerCompletion } from "./composer-completion";
import { type ComposerField } from "./composer-editor";
import { RotatingComposerHint } from "./composer-hint-display";
import { updateComposerInvocationDraft, type ComposerInvocationDraft } from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
import { faceIdentityKey, MentionChipFace } from "./mention-chip-face";
import { buildCaretPopoverStyle, computeCaretPopoverPosition, readCaretViewportRect, subscribeViewportReposition, type CaretRect } from "./live-block-completion-position";
import { editableMarkdownOf, filterMentionCandidates, markdownCursorOffsetsOf, type ActiveMentionQuery } from "./live-block-editor-helpers";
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
import { attachmentIdFromImageSrc, type LiveBlockImageResolver, type LiveBlockImageViewHandle, type LiveBlockMediaPortalTarget } from "./live-block-node-views";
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
  /** Pre-trim, pre-normalization editor markdown published to `onBodyChange` so draft conservation clears exact sent text (including `attachment:<uuid>` refs). */
  readonly rawText?: string;
  /** Explicit false defers automatic Agent launch while a draft is still mid-typing. */
  readonly launch?: boolean;
  /** Sent through the shared document session, awaiting this operation’s receipt. */
  readonly flushId?: string;
  /**
   * True when `↵` landed a command in place: the editor stays open with the
   * caret where it was, so the host keeps it mounted as it does on a pause.
   */
  readonly keepOpen?: boolean;
  /** Exact `recoveryOpId`s whose reinserted conflict text is live in this committed snapshot. */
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
  readonly channelId: string;
  readonly token: string;
  /** Authoritative persisted entityVersion already known for this block; a lagging CRDT session with a lower version may NEVER overwrite it. */
  readonly expectedEntityVersion?: number;
  readonly userColor?: string;
  readonly sessionPool?: ChannelBlockYjsPool;
  readonly resolveCursorFace?: (user: PageCursorAwarenessUser) => PageCursorRenderOptions | undefined;
  readonly onAttachAttachments?: (attachments: readonly ChannelAttachment[]) => Promise<void>;
  readonly onCommitted?: (body: string, entityVersion: number) => void;
  readonly onExternalSync?: (notice: {
    readonly entityVersion: number;
    readonly authorLabel: string;
    readonly hadConflict: boolean;
  }) => void;
}

export interface LiveBlockUploadHandle {
  readonly uploadFiles: (files: readonly File[], at?: number | null) => void;
  readonly openPicker: () => void;
}

export interface LiveBlockEditorProps {
  readonly draftId: string;
  readonly mode: "edit" | "insert";
  /** True when this insert editor is drafting the first block of a brand-new conversation. */
  readonly startsConversation?: boolean;
  readonly blockId?: string;
  readonly afterBlockId?: string;
  readonly underBlockId?: string;
  readonly initialBody: string;
  /** Authoritative committed body on the server when `initialBody` already carries unsynced local edits (e.g. post-promotion). */
  readonly initialBaselineBody?: string;
  /** Completed, unsent uploads in this channel's in-memory insert draft. */
  readonly initialDraftAttachments?: readonly ChannelAttachment[];
  readonly initialInvocationDraft?: ComposerInvocationDraft;
  readonly initialCaret?: LiveBlockCaretTarget;
  /** Working-presence cursors (e.g. Agent cursors) anchored to this block so they stay visible inline while editing. */
  readonly externalCursors?: readonly BlockAttachedCursorItem[];
  readonly onExternalCursorClick?: (cursor: BlockAttachedCursorItem, event: MouseEvent) => void;
  readonly commentAnchors?: readonly ReductionAnchorReference[];
  readonly commentPreviousBody?: string;
  readonly renderCommentSlot?: (
    ids: readonly string[],
    anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>,
  ) => React.ReactNode;
  readonly onStartComment?: (anchor: CommentDraftAnchor) => void;
  /** Horizontal `scrollLeft` offsets captured from view-mode `.message-table-scroll` wrappers for 0px jump on enter. */
  readonly initialTableScrollOffsets?: readonly number[];
  /** Captures `.message-table-scroll` `scrollLeft` offsets right before unmount so view mode resumes at the same horizontal scroll. */
  readonly onCaptureTableScrollOffsets?: (offsets: readonly number[]) => void;
  readonly initialDirty?: boolean;
  readonly initialFiles?: readonly File[];
  /** Existing block attachments (1-based `attachment:<n>`) resolved to renderable URLs and live state for WYSIWYG edit parity. */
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
  /**
   * Shared React attachment renderer from Read mode (`MessageRow.renderAttachment`)
   * mounted via React portal into ProseMirror attachment nodes so Read and Edit
   * share a single renderer with zero drift.
   */
  readonly renderExistingAttachment?: (refId: string) => React.ReactNode;
  /** Unbound inserts offer a touch picker. The document tail can retain it after binding. */
  readonly showAttachButton?: boolean | "touch";
  /** Suppresses channel-level live draft and working-cursor broadcasts (used when editing embedded Memory slices). */
  readonly suppressChannelPresence?: boolean;
  /** Optional guard called on unmount: return false (e.g. during channel switch) to preserve an unfinished draft instead of sending it. */
  readonly shouldCommitOnUnmount?: () => boolean;
  /** Live imperative handle for forwarding files dropped/pasted outside the editor or triggering its picker while mounted. */
  readonly uploadHandleRef?: MutableRefObject<LiveBlockUploadHandle | null>;
  readonly autoFocus?: boolean;
  readonly allowUnchangedShortcutCommit?: boolean;
  readonly ariaLabel?: string;
  readonly placeholder?: string;
  readonly rotatingHint?: { readonly active: boolean; readonly commands: boolean; readonly channels: boolean };
  readonly autoCommitMs?: number;
  readonly completion?: LiveBlockCompletionContext;
  readonly crdtSession?: LiveBlockCrdtSessionConfig;
  /** Optional collision-free collaborator color for the local human editing cursor when `crdtSession` is absent (e.g. `insert` mode). */
  readonly localCursorColor?: string;
  readonly mentionCandidates?: readonly InlineMentionCandidate[];
  readonly onUploadImage?: (
    file: File,
    options?: DocumentAttachmentUploadOptions,
  ) => Promise<ChannelAttachment | null>;
  readonly onUploadFile?: (
    file: File,
    options?: DocumentAttachmentUploadOptions,
  ) => Promise<ChannelAttachment | null>;
  readonly onBodyChange?: (body: string, attachments: readonly ChannelAttachment[]) => void;
  readonly onInvocationDraftChange?: (draft: ComposerInvocationDraft | undefined) => void;
  readonly onTaskEdit?: (edit: TaskCheckboxEdit) => void;
  readonly onCommit: (body: string, meta: LiveBlockCommitMeta) =>
    void | string | null | LiveBlockOpeningReceipt | Promise<void | string | null | LiveBlockOpeningReceipt>;
  /**
   * Called synchronously when an unbound `insert` editor's first `pause`/`keepup`
   * persist returns its server `blockId`. The editor stays mounted in place with
   * zero DOM teardown, zero focus change, and zero IME interruption.
   */
  readonly onBindBlock?: (blockId: string) => void;
  /**
   * Called for subsequent edits (`pause`, `keepup`, `blur`, `shortcut`, `navigate`)
   * on the same mounted editor after `onBindBlock` has bound its `blockId` in place.
   */
  readonly onEditBoundBlock?: (
    blockId: string,
    body: string,
    meta: LiveBlockCommitMeta,
  ) => void | Promise<LiveBlockOpeningReceipt | void>;
  /**
   * Called when a mounted editor that was bound in place releases ownership of its
   * `blockId` (on explicit close, blur, navigation, or unmount) so the timeline row
   * takes over display cleanly.
   */
  readonly onReleaseBoundBlock?: (blockId?: string) => void;
  /** Called when an existing edited block is emptied and committed (blur/shortcut/navigate) so the block is tombstoned instead of reverting to stale PG text. */
  readonly onDeleteEmptyBlock?: (meta: {
    readonly crdtFlushed: boolean;
    readonly settled?: Promise<void>;
    readonly commandId?: string;
    readonly expectedEntityVersion?: number;
  }) => void | Promise<void>;
  /** Called when an in-place bound insert block is emptied and committed. */
  readonly onDeleteBoundBlock?: (blockId: string) => void | Promise<void>;
  readonly onCancel: () => void;
  readonly onMergeWithPrevious?: (currentBody: string, boundBlockId?: string) => boolean;
  readonly onMergeWithNext?: (currentBody: string) => boolean;
  readonly onSelectAllDocument?: () => boolean;
  readonly onNavigateAdjacent?: (direction: "up" | "down", goalX: number, currentBody: string) => boolean;
  /** Live read-through loader for `xmatrix:github-file/…` embeds inside Flow blocks. */
  readonly readGitHubFile?: ReadGitHubFile;
  /** Persistent paragraph-level Memory/PageEdit/GitHub/Connector inline embeds shared with Read mode. */
  readonly inlineEmbeds?: FlowEditInlineEmbedsConfig;
  /** Shared per-block code-block & task-card fold/wrap state preserved across Read <-> Edit. */
  readonly blockFoldStore?: DocumentBlockFoldStore;
  /** Live Hub status for `norn run` blocks so the flow bar stays visible while editing. */
  readonly programs?: readonly PageProgramStatus[];
  readonly onOpenConversation?: (conversationId: string) => void;
  readonly onAnswerOpenCard?: AnswerPageProgramCard;
  /** Single-state always-live block: stays mounted on blur/Escape, attaches CRDT lazily on focus, and syncs external body updates while idle. */
  readonly persistent?: boolean;
  /** Imperative focus + caret placement (and optional merged body sync) into an already-mounted persistent block without remounting. */
  readonly focusRequest?: {
    readonly seed: number;
    readonly caret?: LiveBlockCaretTarget;
    readonly bodyOverride?: string;
    readonly baselineBody?: string;
    readonly files?: readonly File[];
  } | null;
  /** Notifies the host when DOM focus enters or leaves this live block. */
  readonly onFocusChange?: (focused: boolean) => void;
  /**
   * Transient staged quote Markdown (`discussionHead(...)`) waiting above an unbound
   * insert editor. Atomically prepended into the ProseMirror doc and committed body
   * only when the user actually commits real prose (never leaked while empty/IME).
   */
  readonly stagedLeadMarkdown?: string | null;
  /** Called synchronously once `stagedLeadMarkdown` has been materialized into the doc/commit. */
  readonly onStagedLeadConsumed?: () => void;
  /**
   * Transient staged quote Markdown waiting below an active writing session (multi-quote).
   * Spliced into the end of the doc only when the user commits new input or presses Enter.
   */
  readonly stagedAppendMarkdown?: string | null;
  /** Called synchronously once `stagedAppendMarkdown` has been spliced into the doc. */
  readonly onStagedAppendConsumed?: () => void;
  /**
   * Called on Enter / Mod-Enter when an unbound insert editor is empty (and not composing)
   * so a staged quote can be explicitly committed on its own.
   */
  readonly onEmptyEnter?: () => boolean;
  /** Fires on deliberate user interaction (pointerdown, IME start, or real text edit) inside the editor. */
  readonly onUserInputEngaged?: () => void;
  /** Imperative hook letting the host materialize `stagedLeadMarkdown` before staging a follow-up quote. */
  readonly materializeLeadRef?: MutableRefObject<(() => boolean) | null>;
  /** Imperative hook letting the host inject early keystrokes captured before mount into the live editor. */
  readonly focusComposerRef?: MutableRefObject<(() => void) | null>;
  readonly seedEarlyInputRef?: MutableRefObject<((text: string, focus?: boolean, appendAtEnd?: boolean) => void) | null>;
  /**
   * Notifies the host whenever an unbound `insert` editor's confirmed (non-IME)
   * body changes before its first commit — empty string clears any staged outbox guard.
   * Never fires during active IME composition or for highlight-only empty states.
   */
  readonly onConfirmedDraftChange?: (fullBody: string) => void;
  /** Intercepts internal app links on single click (dragging across a link selects text instead). */
  readonly onOpenInternalAppLink?: (href: string) => boolean;
  /** Non-Yjs collaborative cursor (Agent working/reading/parked or remote edit draft) rendered in-place. */
  readonly collaborativeCursor?: RichMessageCollaborativeCursor;
  /** Non-comment collaborative selection highlights (`reading`, `coedit`, `selection`) rendered in-place. */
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
  if (!text) return null;
  return {
    text,
    retryable: false,
    requiresSignIn: isSessionEndedMessage(text),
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
  const {
    decorationsFor: commentDecorations,
    notifyDocChanged: notifyCommentDocChanged,
    portals: commentPortals,
  } = useLiveBlockComments(
    editorView,
    props.commentAnchors,
    props.renderCommentSlot,
    props.commentPreviousBody,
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
      const { $from } = state.selection;
      let tablePos = -1;
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        if ($from.node(depth).type.spec.tableRole === "table") {
          tablePos = $from.before(depth);
          break;
        }
      }
      const prevTable = lastTableToolbarRef.current;
      const coords = prevTable?.doc === state.doc && prevTable.tablePos === tablePos
        ? prevTable.coords
        : measureTableToolbarPosition(current, editorHostWrapRef.current, $from);
      lastTableToolbarRef.current = { doc: state.doc, tablePos, coords };
      // Moving between cells can change the action without moving the table.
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
    const { from, to, empty } = state.selection;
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
    const has = (mark: SelectionFormatMark) => state.doc.rangeHasMark(from, to, pageSchema.marks[mark]);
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
      marks: { strong: has("strong"), em: has("em"), code: has("code"), strike: has("strike") },
      link: linkAt(state),
      selectedText: selCtx.quote,
    });
  };
  // The first autosave can give an insert a target while the selection stays put.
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
  const sendDraft = useSendLiveBlockDraft();
  const reportHumanCursor = useReportHumanWorkingCursor();
  const sendDraftRef = useRef(sendDraft);
  sendDraftRef.current = sendDraft;
  const reportHumanCursorRef = useRef(reportHumanCursor);
  reportHumanCursorRef.current = reportHumanCursor;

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
  const [attachedFiles, setAttachedFiles] = useState<ChannelAttachment[]>(
    () => [...(props.initialDraftAttachments ?? [])],
  );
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
    if (commitError.failedAccountId && currentUserId && currentUserId !== commitError.failedAccountId) {
      setCommitError({
        text: "You signed in with a different account. Copy your text before posting it here.",
        retryable: false,
        requiresSignIn: false,
        canRetryCommit: false,
      });
      return;
    }
    setCommitError({
      text: "Signed back in. Click Try again or press ⌘/Ctrl+Enter to send your message.",
      retryable: true,
      requiresSignIn: false,
      canRetryCommit: commitError.canRetryCommit ?? true,
    });
  }, [commitError, currentAccessToken, currentUserId]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const [attachOwnerId] = useState(() => `live-block-attach:${crypto.randomUUID()}`);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && attachMenuRef.current?.contains(event.target)) return;
      setAttachMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAttachMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [attachMenuOpen]);

  // Every change of targets dispatches a ProseMirror transaction. Keep the
  // active editor ready for input and let remote edits opt idle blocks in
  // as soon as they contain a potential reference, including inline code.
  const referenceTargets = useLiveBlockReferenceTargets(props.mode, editorActive || /(?:page|channel):/iu.test(draftText));
  const referenceTargetsRef = useRef<PageReferenceTargets | undefined>(referenceTargets);
  referenceTargetsRef.current = referenceTargets;

  useAttachmentDropSink({
    id: attachOwnerId,
    active: Boolean(
      editorActive
      && (props.onUploadFile || props.onUploadImage)
      && (props.mode === "edit" || props.afterBlockId || props.underBlockId),
    ),
    priority: 30,
    label: props.mode === "edit" ? "this block" : "this reply",
    canAccept: (_target, point) => {
      if (typeof document === "undefined") return true;
      const hit = document.elementFromPoint(point.clientX, point.clientY);
      const otherCoEditable = hit?.closest?.('[data-coeditable-block="true"]');
      if (
        otherCoEditable
        && wrapRef.current
        && !otherCoEditable.contains(wrapRef.current)
        && !wrapRef.current.contains(otherCoEditable)
      ) {
        return false;
      }
      return true;
    },
    onCandidates: (candidates, point) => {
      const files = candidates.map((candidate) => candidate.file);
      if (files.length === 0) return;
      let at: number | null = null;
      const currentView = viewRef.current;
      if (currentView && !currentView.isDestroyed) {
        const rect = currentView.dom.getBoundingClientRect();
        const inside = point.clientX >= rect.left && point.clientX <= rect.right
          && point.clientY >= rect.top && point.clientY <= rect.bottom;
        if (inside) {
          at = currentView.posAtCoords({ left: point.clientX, top: point.clientY })?.pos ?? null;
        }
      }
      uploadFilesRef.current(files, at);
    },
  });

  const removeInlineImageBySrcRef = useRef<(src: string, pos?: number) => void>(() => {});
  const imageViewsRef = useRef<Set<LiveBlockImageViewHandle>>(new Set());
  const [attachmentPortals] = useState(
    () => new LiveBlockPortalRegistry<LiveBlockMediaPortalTarget>("media-portal", mediaPortalTargetKey),
  );
  const attachmentPortalEntries = useSyncExternalStore(
    attachmentPortals.subscribe,
    attachmentPortals.snapshot,
    attachmentPortals.snapshot,
  );
  const [invocationPortals] = useState(() => createLiveBlockInvocationPortals());
  const [mentionFacePortals] = useState(
    () => new LiveBlockPortalRegistry<FaceOf>("live-mention-face", faceIdentityKey),
  );
  const mentionFacePortalEntries = useSyncExternalStore(
    mentionFacePortals.subscribe,
    mentionFacePortals.snapshot,
    mentionFacePortals.snapshot,
  );
  const readerLocale = useReaderLocale();
  const [armedDelete, setArmedDelete] = useState<LiveBlockArmedDeleteState | null>(null);
  const armedDeleteRef = useRef<LiveBlockArmedDeleteState | null>(null);
  const setArmedDeleteState = (next: LiveBlockArmedDeleteState | null) => {
    armedDeleteRef.current = next;
    setArmedDelete(next);
  };
  const commandBarRef = useRef<HTMLDivElement | null>(null);
  const commandActionsRef = useRef<{
    onConfirm: () => void;
    onCancel: () => void;
  }>({
    onConfirm: () => {},
    onCancel: () => {},
  });
  const invocationSpanActionsRef = useRef<{
    onEdit: (spanKey: string) => void;
    onArmDelete: (spanKey: string) => void;
    onConfirmDelete: (spanKey: string) => void;
    onCancelDelete: () => void;
  }>({
    onEdit: () => {},
    onArmDelete: () => {},
    onConfirmDelete: () => {},
    onCancelDelete: () => {},
  });
  const [localLandedAt, setLocalLandedAt] = useState<string | undefined>(undefined);
  const localLandedAtRef = useRef<string | undefined>(undefined);
  localLandedAtRef.current = localLandedAt;
  const refreshImageViews = () => {
    for (const handle of imageViewsRef.current) handle.refresh();
  };

  const cancelPendingUpload = (id: string) => {
    const entry = pendingUploadsRef.current.get(id);
    if (!entry) return;
    pendingUploadsRef.current.delete(id);
    uploadingCountRef.current = pendingUploadsRef.current.size;
    entry.controller.abort();
    entry.request?.abort();
    // Tear down the `<video>` NodeView before revoking its blob URL so WebKit
    // releases AVFoundation hardware decoders cleanly instead of decoding a revoked URL.
    removeInlineImageBySrcRef.current(`attachment:${id}`);
    if (entry.previewUrl) {
      URL.revokeObjectURL(entry.previewUrl);
    }
    setPendingUploads((prev) => prev.filter((item) => item.id !== id));
  };

  const pickNativeAttachment = (source: NativeAttachmentPickerSource) => {
    setAttachMenuOpen(false);
    openNativeAttachmentPanel({
      source,
      multiple: true,
      origin: { ownerId: attachOwnerId, draftRevision: 0, scope: props.draftId },
      deliver: (files) => {
        if (files && files.length > 0) uploadFilesRef.current(Array.from(files));
      },
    });
  };
  const handleAttachButtonClick = () => {
    if (getDesktopBridge()?.nativeAttachmentOpenPanel) {
      setAttachMenuOpen((open) => !open);
      return;
    }
    openBrowserFileInput(fileInputRef.current);
  };
  const handleAttachButtonClickRef = useRef(handleAttachButtonClick);
  handleAttachButtonClickRef.current = handleAttachButtonClick;

  const syncCaretRect = () => {
    const next = readCaretViewportRect(viewRef.current, hostRef.current);
    setCaretRect((prev) => {
      if (!next && !prev) return prev;
      if (
        next &&
        prev &&
        Math.abs(next.left - prev.left) < 0.5 &&
        Math.abs(next.top - prev.top) < 0.5 &&
        Math.abs(next.bottom - prev.bottom) < 0.5
      ) {
        return prev;
      }
      return next;
    });
  };
  const syncCaretRectRef = useRef(syncCaretRect);
  syncCaretRectRef.current = syncCaretRect;

  const caretPopoverPos = useMemo(
    () => (
      caretRect && typeof window !== "undefined"
        ? computeCaretPopoverPosition(caretRect, {
            width: window.visualViewport?.width ?? window.innerWidth,
            height: window.visualViewport?.height ?? window.innerHeight,
          })
        : null
    ),
    [caretRect],
  );
  const fallbackMentionPopoverPos = useMemo(
    () => (
      caretRect && typeof window !== "undefined"
        ? computeCaretPopoverPosition(
            caretRect,
            {
              width: window.visualViewport?.width ?? window.innerWidth,
              height: window.visualViewport?.height ?? window.innerHeight,
            },
            { preferredWidth: 256, maxHeight: 224 },
          )
        : null
    ),
    [caretRect],
  );

  const mentionOpenRef = useRef(false);
  const mentionQueryRef = useRef<ActiveMentionQuery | null>(null);
  const mentionIndexRef = useRef(0);
  const attachedFilesRef = useRef<ChannelAttachment[]>([]);
  attachedFilesRef.current = attachedFiles;
  // Keeps freshly uploaded image metadata across Undo -> Redo so restoring a
  // deleted inline image node immediately regains both preview and upload ref.
  const knownUploadedImagesRef = useRef<Map<string, ChannelAttachment>>(
    new Map(props.initialDraftAttachments?.map((file) => [file.id, file])),
  );
  // Maps canonical 1-based attachment slots committed via HTTP PATCH in this
  // editor session to their preview metadata so rewriting `attachment:<uuid>`
  // to `attachment:<N>` keeps the exact same `<img>`/`<video>` mounted with
  // zero reload or flicker before parent `existingAttachments` catches up.
  const committedAttachmentsByPlaceRef = useRef<Map<number, ChannelAttachment>>(new Map());
  const imageResolverRef = useRef<LiveBlockImageResolver>({
    resolve: () => null,
  });
  imageResolverRef.current = {
    canRenderViaPortal: (refId: string) => {
      if (!propsRef.current.renderExistingAttachment) return false;
      if (pendingUploadsRef.current.has(refId)) return false;
      if (mediaPlace(attachedFilesRef.current, refId)) return false;
      if (/^[1-9][0-9]*$/u.test(refId)) {
        const place = Number(refId);
        // Keep media pasted/uploaded and committed in this editor session on
        // its live imperative <img>/<video> element instead of tearing it down
        // via resetBody() -> async React portal handoff mid-edit.
        const committed = committedAttachmentsByPlaceRef.current.get(place);
        if (committed && typeof committed.url === "string" && committed.url) return false;
        return Boolean(propsRef.current.existingAttachments?.[place - 1]);
      }
      return Boolean(mediaPlace(propsRef.current.existingAttachments, refId));
    },
    canRenderMarkdownImageViaPortal: (src: string) => isSafeMessageImageSrc(src),
    resolve: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return null;
      const pending = pendingUploadsRef.current.get(refId);
      if (pending) {
        const measured = pending.status === "uploading" || pending.status === "compressing";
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
            measured,
          },
        };
      }
      const fresh = mediaPlace(attachedFilesRef.current, refId)
        ?? mediaPlace([...committedAttachmentsByPlaceRef.current.values()], refId)
        ?? knownUploadedImagesRef.current.get(refId);
      if (fresh) {
        const kind = detectLiveMediaKind(fresh);
        return {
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
        const existing = propsRef.current.existingAttachments?.[place - 1];
        const committed = committedAttachmentsByPlaceRef.current.get(place);
        const resolved = existing ?? committed;
        if (resolved) {
          const kind = detectLiveMediaKind(resolved);
          const committedUrl = typeof committed?.url === "string" && committed.url ? committed.url : undefined;
          const url = committedUrl || existing?.url;
          const width = existing?.width ?? committed?.width;
          const height = existing?.height ?? committed?.height;
          return {
            url,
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
      }
      const existingById = mediaPlace(propsRef.current.existingAttachments, refId);
      if (existingById) {
        const kind = detectLiveMediaKind(existingById);
        return {
          url: existingById.url,
          ...(existingById.poster ? { poster: existingById.poster } : {}),
          name: existingById.name || (kind === "video" ? "video" : "image"),
          kind: kind === "video" ? "video" : "image",
          ...(existingById.width !== undefined ? { width: existingById.width } : {}),
          ...(existingById.height !== undefined ? { height: existingById.height } : {}),
          ...(existingById.downloadProgress ? { downloadProgress: existingById.downloadProgress } : {}),
          ...(existingById.loadFailed ? { loadFailed: true } : {}),
          removable: false,
        };
      }
      const media = parseChannelMedia(src);
      const url = media && documentMediaUrl(propsRef.current.crdtSession?.channelId, src);
      if (media && url) return { url, name: media.file, kind: media.video ? "video" : "image", removable: false };
      return null;
    },
    onOpen: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      setOpenDraftImageId(refId);
    },
    onRemove: (src, pos) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      if (openDraftImageIdRef.current === refId) {
        setOpenDraftImageId(null);
      }
      // Let the document change reconcile pending and completed files together.
      removeInlineImageBySrcRef.current(src, pos);
    },
    onVideoMetadata: (src: string, dimensions: { width: number; height: number }) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      const pending = pendingUploadsRef.current.get(refId);
      if (!pending || (pending.width === dimensions.width && pending.height === dimensions.height)) return;
      pendingUploadsRef.current.set(refId, {
        ...pending,
        width: dimensions.width,
        height: dimensions.height,
      });
      refreshImageViews();
    },
  };
  const applyExternalDraftRef = useRef<
    (next: string, nextCursor?: number, base?: string) => TextblockCompletionApplyResult | null
  >(() => null);
  const resumeAutoCommitRef = useRef<() => void>(() => {});

  const completionEnabled = Boolean(props.completion?.enabled);
  const liveChannel = useChannelForComposer(props.completion?.channel ?? null);
  const liveChannelRef = useRef(liveChannel);
  liveChannelRef.current = liveChannel;

  const draftGalleryImages = useMemo<GalleryImage[]>(() => {
    const seen = new Set<string>();
    const items: GalleryImage[] = [];
    for (const [place, item] of committedAttachmentsByPlaceRef.current) {
      const placeId = String(place);
      if (detectLiveMediaKind(item) !== "image" || typeof item.url !== "string" || !item.url || seen.has(placeId)) continue;
      seen.add(placeId);
      seen.add(item.id);
      items.push({ id: placeId, name: item.name || "image", src: item.url });
    }
    for (const item of attachedFiles) {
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
  const openDraftImage = useMemo<GalleryImage | null>(() => {
    if (!openDraftImageId) return null;
    const direct = draftGalleryImages.find((image) => image.id === openDraftImageId);
    if (direct) return direct;
    if (/^[1-9][0-9]*$/u.test(openDraftImageId)) {
      const committed = committedAttachmentsByPlaceRef.current.get(Number(openDraftImageId));
      if (committed && detectLiveMediaKind(committed) === "image" && typeof committed.url === "string" && committed.url) {
        return { id: openDraftImageId, name: committed.name || "image", src: committed.url };
      }
    }
    return null;
  }, [draftGalleryImages, openDraftImageId]);
  useEffect(() => {
    if (openDraftImageId && !openDraftImage) {
      setOpenDraftImageId(null);
    }
  }, [openDraftImage, openDraftImageId]);

  useEffect(() => {
    refreshImageViews();
  }, [props.existingAttachments, attachedFiles, pendingUploads]);
  const instanceTargetScope = props.completion?.instanceTargetScope ?? "channel";
  const hasMentionToken = /[@＠]/u.test(draftText);
  const timelineMentionIndex = useMentionReadIndex(hasMentionToken && completionEnabled && instanceTargetScope === "channel");
  const fallbackMentionCandidates = props.mentionCandidates;
  const mentionReadIndex = useMemo(() => {
    if (!hasMentionToken) return null;
    if (completionEnabled) {
      if (timelineMentionIndex && instanceTargetScope === "channel") {
        return timelineMentionIndex;
      }
      return buildMentionReadIndex(
        channelMentionCandidates(
          liveChannel,
          props.completion?.localContext ?? null,
          [],
          props.completion?.space ?? null,
          instanceTargetScope,
        ),
      );
    }
    if (!fallbackMentionCandidates?.length) return null;
    return buildMentionReadIndex(
      fallbackMentionCandidates.map((candidate) => ({
        id: candidate.id,
        name: candidate.label,
        kind: candidate.kind,
        status: "online" as const,
        mention: candidate.token,
        face: candidate.face,
      })),
    );
  }, [
    hasMentionToken,
    completionEnabled,
    timelineMentionIndex,
    instanceTargetScope,
    liveChannel,
    props.completion?.localContext,
    props.completion?.space,
    fallbackMentionCandidates,
  ]);
  const busyInstances = useMemo(
    () => (
      completionEnabled && props.mode === "insert" && hasMentionToken
        ? busyMentionInstances(liveChannel, instanceTargetScope)
        : []
    ),
    [completionEnabled, props.mode, hasMentionToken, liveChannel, instanceTargetScope],
  );
  const referenceRanges = picks?.bindings;
  const currentUserIdentityId = user ? `user:${user.id}` : undefined;
  const activeInvocationBlockId = boundBlockIdState ?? (props.mode === "edit" ? (props.blockId ?? null) : null);
  const invocationScope = useChannelBlockInvocationScope(activeInvocationBlockId, draftText, localLandedAt);
  const invocationScopeRef = useRef<MentionReadMessageScope | null>(invocationScope);
  invocationScopeRef.current = invocationScope;
  // Use the same resolved mentions for the decoration signature and the
  // portal contents. Mounting a widget must not parse the whole block again.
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
  // React can receive many presence changes while the browser owns the IME
  // range. Only publish the latest committed inputs to ProseMirror at settle.
  const mentionDecorations = useMemo(() => ({
    mentionIndex: mentionReadIndex, busyInstances, currentUserIdentityId, references: referenceRanges,
    hasMentionToken, invocationCandidateSignature,
  }),
  [mentionReadIndex, busyInstances, currentUserIdentityId, referenceRanges, hasMentionToken, invocationCandidateSignature]);
  const latestDecorationInputsRef = useRef(mentionDecorations);
  const decorationInputsRef = useRef(mentionDecorations);
  const syncMentionDecorations = useCallback((view: EditorView) => {
    const prev = decorationInputsRef.current;
    const next = latestDecorationInputsRef.current;
    if (prev === next || view.isDestroyed || (imeGuardRef.current?.isBusy(view) ?? view.composing)) return;
    decorationInputsRef.current = next;
    if (next.hasMentionToken || prev.hasMentionToken || next.references?.length || prev.references?.length) {
      view.setProps({});
    }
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
    () => (
      !completionEnabled && mentionQuery
        ? filterMentionCandidates(props.mentionCandidates ?? [], mentionQuery.query)
        : []
    ),
    [completionEnabled, mentionQuery, props.mentionCandidates],
  );
  const filteredMentionsRef = useRef(filteredMentions);
  filteredMentionsRef.current = filteredMentions;
  mentionOpenRef.current = Boolean(!completionEnabled && mentionQuery && filteredMentions.length > 0);
  mentionQueryRef.current = mentionQuery;
  mentionIndexRef.current = mentionIndex;
  const anyCompletionPopoverOpen = Boolean(
    (completionEnabled && completion.isCompletionOpen) ||
    (!completionEnabled && mentionQuery && filteredMentions.length > 0),
  );
  const anyCompletionPopoverOpenRef = useRef(anyCompletionPopoverOpen);
  anyCompletionPopoverOpenRef.current = anyCompletionPopoverOpen;

  useLayoutEffect(() => {
    if (!anyCompletionPopoverOpen) return;
    syncCaretRectRef.current();
    return subscribeViewportReposition(() => syncCaretRectRef.current());
  }, [anyCompletionPopoverOpen, draftText]);

  const applyMentionRef = useRef<(candidate: InlineMentionCandidate) => void>(() => {});

  return {
    completion, user, propsRef, docCacheRef, authUserRef, authAccessTokenRef, wrapRef, editorHostWrapRef, hostRef,
    menuRef, commandBarRef, viewRef, editorView, setEditorView, setEditorFocused, editorFocused, editorActive, syncedProgramsRef,
    syncedReferenceTargetsRef, syncedInlineEmbedsRef, syncedCollabCursorRef,
    syncedCollabSelectionsRef, syncedExternalCursorsRef, syncedExternalBodyRef,
    mentionDecorations, syncMentionDecorations, collabCursorRegistry,
    focusEditorAtRef, syncExternalBodyRef, lastAppliedFocusSeedRef, commentPortals,
    commentDecorationsRef, notifyCommentDocChangedRef, selectionBar, setSelectionBar,
    tableToolbarPos, setTableToolbarPos, linkDraft, setLinkDraft, syncSelectionBarRef, imeGuardRef,
    localCursorSyncRef, completionFieldRef, activeCompletionBlockRef, fileInputRef, uploadFilesRef,
    uploadingCountRef, picks, setPicks, picksRef, canPublishDraftRef, updatePicks, sendDraftRef,
    reportHumanCursorRef, draftText, setDraftText, landedDraft, setLandedDraft, mentionQuery, setMentionQuery,
    mentionIndex, setMentionIndex, attachedFiles, setAttachedFiles, inlineImageIds,
    setInlineImageIds, pendingUploads, setPendingUploads, pendingUploadsRef, openDraftImage,
    setOpenDraftImageId, openDraftImageIdRef, isEmptyDoc, setIsEmptyDoc, commitError,
    setCommitError, retryCommitRef, attachMenuOpen, attachMenuRef, attachOwnerId, referenceTargets,
    referenceTargetsRef, removeInlineImageBySrcRef, imageViewsRef, attachmentPortals,
    attachmentPortalEntries, invocationPortals, mentionFacePortals, mentionFacePortalEntries,
    readerLocale, armedDelete, armedDeleteRef, setArmedDeleteState, commandActionsRef, invocationSpanActionsRef,
    boundBlockIdState, setBoundBlockIdState, setLocalLandedAt, localLandedAtRef, refreshImageViews,
    cancelPendingUpload, pickNativeAttachment, handleAttachButtonClick, handleAttachButtonClickRef,
    syncCaretRectRef, caretPopoverPos, fallbackMentionPopoverPos, mentionOpenRef, mentionQueryRef,
    mentionIndexRef, attachedFilesRef, knownUploadedImagesRef, committedAttachmentsByPlaceRef,
    imageResolverRef, applyExternalDraftRef, resumeAutoCommitRef, completionEnabled, liveChannelRef,
    draftGalleryImages, latestDecorationInputsRef, decorationInputsRef,
    invocationScope, invocationCandidates, invocationScopeRef, updateCompletionDraft,
    completionRef, filteredMentions, filteredMentionsRef, anyCompletionPopoverOpenRef,
    applyMentionRef,
  };
}

export type LiveBlockBindings = ReturnType<typeof useLiveBlockBindings>;

/**
 * Borderless WYSIWYG ProseMirror (`pageSchema`) block editor for Google Docs-style
 * click-anywhere Channel & Document co-editing:
 * - Zero box chrome, zero height/font jump (`0px` layout shift), zero Save/Send button.
 * - Uncontrolled ProseMirror DOM keeps CJK IME composition 100% intact.
 * - Full Space/Channel completion (`@` agents/humans/launch targets, `/` commands, `[[page]]`, `#channel`)
 *   when `completion` context is supplied, with fallback lightweight `@` menu.
 * - Broadcasts transient `user_live_block_draft` frames (`live_block_draft_v1`) with
 *   real-time `caretOffset` + paired `selectionStart`/`selectionEnd`.
 * - Auto-commits & hands off to Agents after 1.5s pause (paused while IME composing
 *   or completion is open), on blur, or immediately on `⌘/Ctrl+Enter`.
 */
function canDeferFirstFrameEmptyInsert(props: LiveBlockEditorProps): boolean {
  if (
    props.mode !== "insert"
    || props.startsConversation
    || props.autoFocus !== false
    || props.initialBody
    || props.initialDirty
    || props.initialDraftAttachments?.length
    || props.initialFiles?.length
    || props.initialInvocationDraft
    || props.stagedLeadMarkdown
    || props.stagedAppendMarkdown
    || props.focusRequest
    || props.crdtSession
    || props.showAttachButton === true
  ) {
    return false;
  }
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return !window.matchMedia("(pointer: coarse)").matches;
}

export function LiveBlockEditor(props: LiveBlockEditorProps) {
  const [promoted, setPromoted] = useState<{
    readonly draftId: string;
    readonly caret?: LiveBlockCaretTarget;
  } | null>(null);
  const [hydratedInsertDraftId, setHydratedInsertDraftId] = useState<string | null>(null);
  // Once LiveBlockEditorActive mounts for a draftId (e.g. while an AI cursor or
  // selection is present), never downgrade back to RestingLiveBlockSurface when
  // that remote overlay clears — downgrading would unmount the live EditorView
  // and destroy active focus, caret, and mobile voice dictation.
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
  useLayoutEffect(() => {
    if (!shouldDeferEmptyInsert) return;
    const focusRef = props.focusComposerRef;
    const seedRef = props.seedEarlyInputRef;
    const uploadRef = props.uploadHandleRef;
    const deferredFocus = () => {
      flushSync(() => setPromoted({ draftId: props.draftId }));
    };
    const deferredSeed = (text: string, focus?: boolean, appendAtEnd?: boolean) => {
      pendingEarlySeedRef.current = { text, focus, appendAtEnd };
      flushSync(() => setPromoted({ draftId: props.draftId }));
    };
    const deferredUploadHandle: LiveBlockUploadHandle = {
      uploadFiles: (files, at) => {
        flushSync(() => setPromoted({ draftId: props.draftId }));
        props.uploadHandleRef?.current?.uploadFiles(files, at);
      },
      openPicker: () => {
        flushSync(() => setPromoted({ draftId: props.draftId }));
        props.uploadHandleRef?.current?.openPicker();
      },
    };
    if (focusRef) focusRef.current = deferredFocus;
    if (seedRef) seedRef.current = deferredSeed;
    if (uploadRef) uploadRef.current = deferredUploadHandle;
    return () => {
      if (focusRef && focusRef.current === deferredFocus) focusRef.current = null;
      if (seedRef && seedRef.current === deferredSeed) seedRef.current = null;
      if (uploadRef && uploadRef.current === deferredUploadHandle) uploadRef.current = null;
    };
  }, [props.draftId, props.focusComposerRef, props.seedEarlyInputRef, props.uploadHandleRef, shouldDeferEmptyInsert]);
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
        onPromote={(caret) => {
          flushSync(() => {
            setPromoted({ draftId: props.draftId, caret });
          });
        }}
      />
    );
  }
  if (shouldDeferEmptyInsert) {
    return (
      <div className={cn("relative w-full min-w-0", props.className)} data-testid="live-block-editor" data-mode="insert">
        <div className="relative w-full min-w-0">
          {props.placeholder ? (
            <div aria-hidden="true" className={DOCUMENT_EDITOR_PLACEHOLDER_CLASS}>
              {props.placeholder}
            </div>
          ) : null}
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
  const bindings = useLiveBlockBindings(props);
  const {
    attachmentPortals, collabCursorRegistry, invocationPortals, mentionFacePortals, editorView,
    viewRef, setEditorView, syncedProgramsRef, mentionDecorations, syncMentionDecorations,
    latestDecorationInputsRef, referenceTargets,
    syncedReferenceTargetsRef, syncedInlineEmbedsRef, syncedCollabCursorRef, syncedCollabSelectionsRef,
    propsRef, syncedExternalCursorsRef, syncedExternalBodyRef, syncExternalBodyRef,
    lastAppliedFocusSeedRef, focusEditorAtRef, completion, resumeAutoCommitRef, setMentionIndex,
    filteredMentions, user, wrapRef, fileInputRef, uploadFilesRef, editorHostWrapRef,
    isEmptyDoc, hostRef, commentPortals, tableToolbarPos, syncSelectionBarRef, linkDraft, selectionBar,
    setLinkDraft, setSelectionBar, commandBarRef, editorFocused, editorActive, localCursorSyncRef, attachedFiles, inlineImageIds,
    pendingUploads, setAttachedFiles, cancelPendingUpload, commitError, setCommitError, retryCommitRef, attachMenuRef, attachMenuOpen,
    handleAttachButtonClick, attachOwnerId, pickNativeAttachment, completionEnabled, menuRef,
    caretPopoverPos, openDraftImage, draftGalleryImages, setOpenDraftImageId, attachmentPortalEntries,
    mentionFacePortalEntries, invocationCandidates, invocationScope, armedDelete, commandActionsRef, invocationSpanActionsRef,
    mentionQuery, fallbackMentionPopoverPos, applyMentionRef, mentionIndex, draftText, landedDraft, readerLocale,
  } = bindings;

  // Only a change of document identity or portal owner may recreate the editor.
  const mountBindings = useRef(bindings);
  mountBindings.current = bindings;
  useLayoutEffect(() => mountLiveBlockEditor(mountBindings.current), [attachmentPortals, collabCursorRegistry, invocationPortals, mentionFacePortals, props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId]);

  useLayoutEffect(() => {
    if (props.commentAnchors?.length && !editorView && viewRef.current && !viewRef.current.isDestroyed) {
      setEditorView(viewRef.current);
    }
  }, [props.commentAnchors?.length, editorView, setEditorView, viewRef]);

  useEffect(() => {
    const current = viewRef.current;
    if (!current || current.isDestroyed || !props.programs) return;
    if (syncedProgramsRef.current === props.programs) return;
    syncedProgramsRef.current = props.programs;
    current.dispatch(current.state.tr.setMeta(programsKey, buildProgramsMap(props.programs)));
  }, [props.programs, syncedProgramsRef, viewRef]);

  useLayoutEffect(() => {
    latestDecorationInputsRef.current = mentionDecorations;
    if (viewRef.current) syncMentionDecorations(viewRef.current);
  }, [mentionDecorations, latestDecorationInputsRef, syncMentionDecorations, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed || !referenceTargets) return;
    if (syncedReferenceTargetsRef.current === referenceTargets) return;
    syncedReferenceTargetsRef.current = referenceTargets;
    // Routed through dispatchTransaction -> imeGuard.deferTransaction so IME never drops a refresh.
    view.dispatch(view.state.tr.setMeta(referencesKey, true));
  }, [referenceTargets, syncedReferenceTargetsRef, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed) return;
    if (syncedInlineEmbedsRef.current === props.inlineEmbeds) return;
    syncedInlineEmbedsRef.current = props.inlineEmbeds;
    view.dispatch(view.state.tr.setMeta(flowInlineEmbedsKey, true));
  }, [props.inlineEmbeds, syncedInlineEmbedsRef, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed) return;
    if (
      syncedCollabCursorRef.current === props.collaborativeCursor
      && syncedCollabSelectionsRef.current === props.collaborativeSelections
    ) {
      return;
    }
    syncedCollabCursorRef.current = props.collaborativeCursor;
    syncedCollabSelectionsRef.current = props.collaborativeSelections;
    view.dispatch(
      view.state.tr
        .setMeta(liveBlockCollaborativeOverlayKey, {
          cursor: props.collaborativeCursor,
          selections: props.collaborativeSelections,
        })
        .setMeta(
          taskPlanLiveKey,
          resolveLiveBlockTaskPlanState(view.state.doc, props.collaborativeCursor, propsRef.current.externalCursors),
        ),
    );
  }, [props.collaborativeCursor, props.collaborativeSelections, syncedCollabCursorRef, syncedCollabSelectionsRef, propsRef, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed) return;
    if (syncedExternalCursorsRef.current === props.externalCursors) return;
    syncedExternalCursorsRef.current = props.externalCursors;
    view.dispatch(
      view.state.tr
        .setMeta(externalWorkingCursorsKey, true)
        .setMeta(
          taskPlanLiveKey,
          resolveLiveBlockTaskPlanState(view.state.doc, propsRef.current.collaborativeCursor, props.externalCursors),
        ),
    );
  }, [props.externalCursors, propsRef, syncedExternalCursorsRef, viewRef]);

  useEffect(() => {
    if (!props.persistent || props.mode !== "edit") return;
    if (syncedExternalBodyRef.current === props.initialBody) return;
    if (syncExternalBodyRef.current(props.initialBody)) {
      syncedExternalBodyRef.current = props.initialBody;
    }
  }, [props.initialBody, props.persistent, props.mode, syncedExternalBodyRef, syncExternalBodyRef]);

  useEffect(() => {
    const req = props.focusRequest;
    if (!req || req.seed === lastAppliedFocusSeedRef.current) return;
    lastAppliedFocusSeedRef.current = req.seed;
    focusEditorAtRef.current(req.caret, req.bodyOverride, req.baselineBody);
    if (req.files?.length) {
      uploadFilesRef.current(req.files);
    }
  }, [props.focusRequest, editorView, lastAppliedFocusSeedRef, focusEditorAtRef, uploadFilesRef]);

  useEffect(() => {
    if (!completion.isCompletionOpen && !completion.isCompletionLoading) {
      resumeAutoCommitRef.current();
    }
  }, [completion.isCompletionLoading, completion.isCompletionOpen, resumeAutoCommitRef]);

  useEffect(() => {
    setMentionIndex((index) => (filteredMentions.length === 0 ? 0 : Math.min(index, filteredMentions.length - 1)));
  }, [filteredMentions.length, setMentionIndex]);

  const [imeComposing, setImeComposing] = useState(false);
  const pendingCommandAction = useMemo(
    () => resolvePendingCommandAction(liveBlockCommandState(landedDraft, draftText)),
    [landedDraft, draftText],
  );
  const pendingCommandCopy = pendingCommandAction
    ? pendingCommandActionCopy(pendingCommandAction, readerLocale,
      typeof navigator !== "undefined" && /Mac/u.test(navigator.platform) ? "⌘" : "Ctrl")
    : null;
  // Keep an open native picker menu usable if a reply arrives during selection.
  const unboundInsert = props.mode === "insert" && !bindings.boundBlockIdState;
  const showAttachButton = Boolean(
    (attachMenuOpen || (props.showAttachButton ?? unboundInsert))
    && (props.onUploadFile || props.onUploadImage),
  );
  const touch = useTouchCommands(Boolean(pendingCommandCopy));
  const desktopCommand = touch ? null : pendingCommandCopy;
  const showFooterRow = showAttachButton || Boolean(desktopCommand);

  const localCursorIdentity = useMemo(() => {
    const displayName = user?.name?.trim()
      || user?.email?.split("@")[0]?.trim()
      || "You";
    const userId = user?.id ?? "me";
    const color = props.crdtSession?.userColor
      || props.localCursorColor
      || resolveWorkingCursorColor({ kind: "user", id: userId, name: displayName });
    const face = { kind: "user" as const, id: userId, name: displayName };
    return { label: displayName, color, face };
  }, [user?.id, user?.name, user?.email, props.crdtSession?.userColor, props.localCursorColor]);

  function startComment(target: "selection" | "cell") {
    const current = viewRef.current;
    const targetMessageId = bindings.boundBlockIdState;
    if (!current || current.isDestroyed || !props.onStartComment || !targetMessageId) return;
    const { doc, selection } = current.state;
    if (target === "cell" && !commentableTableCell(selection)) return;
    const { from, to } = target === "cell"
      ? { from: selection.$from.start(), to: selection.$from.end() }
      : selection;
    const quote = doc.textBetween(from, to, " ", " ").replace(/\s+/gu, " ").trim();
    if (!quote) return;
    const offsets = markdownCursorOffsetsOf(doc, from, to, selection.head);
    const rawRange = offsets.selectionEnd > offsets.selectionStart
      ? { start: offsets.selectionStart, end: offsets.selectionEnd }
      : undefined;
    const range = target === "cell"
      ? rawRange
      : (rawRange && editorQuoteRange(offsets.markdown, quote, rawRange))
        ?? findAnchorQuoteRange(offsets.markdown, quote, rawRange)
        ?? rawRange;
    if (!range) return;
    const anchor = target === "cell"
      ? tableCellCommentAnchor(offsets.markdown, quote, range)
      : { quote, range };
    setSelectionBar(null);
    // A saved insert still owns the block until blur hands it back to the
    // timeline row, where the inline composer is mounted.
    if (props.mode === "insert") current.dom.blur();
    props.onStartComment(blockCommentDraft(targetMessageId, offsets.markdown, anchor));
  }

  const showRotatingHint = Boolean(props.rotatingHint?.active && isEmptyDoc && !imeComposing);
  const showStaticPlaceholder = Boolean(!showRotatingHint && props.placeholder && isEmptyDoc && !imeComposing);
  const isSoloDraftCaret = Boolean(
    (props.startsConversation && !props.crdtSession)
    || (props.mode === "insert" && isEmptyDoc),
  );
  const localCursorBarColor = isSoloDraftCaret
    ? "color-mix(in oklab, var(--primary) 78%, transparent)"
    : localCursorIdentity.color;

  return (
    <div
      ref={wrapRef}
      className={cn("relative min-w-0 max-w-full", props.className)}
      data-live-block-editor-wrap={props.mode}
      onClick={(event) => event.stopPropagation()}
    >
      {(props.onUploadFile || props.onUploadImage) && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = event.currentTarget.files;
            if (files && files.length > 0) uploadFilesRef.current(Array.from(files));
            event.currentTarget.value = "";
          }}
        />
      )}
      <div
        ref={editorHostWrapRef}
        className="relative min-w-0 max-w-full"
        onCompositionStart={(event) => {
          const dom = viewRef.current?.dom;
          if (dom && !isTargetOwnedByEditorDom(dom, event.target)) return;
          setImeComposing(true);
        }}
        onCompositionEnd={(event) => {
          const dom = viewRef.current?.dom;
          if (dom && !isTargetOwnedByEditorDom(dom, event.target)) return;
          setImeComposing(false);
        }}
      >
        {showRotatingHint && props.rotatingHint && (
          <div
            aria-hidden="true"
            className={cn(DOCUMENT_EDITOR_PLACEHOLDER_CLASS, "truncate")}
          >
            <RotatingComposerHint
              active={props.rotatingHint.active && isEmptyDoc && !imeComposing}
              commands={props.rotatingHint.commands}
              channels={props.rotatingHint.channels}
            />
          </div>
        )}
        {showStaticPlaceholder && (
          <div
            aria-hidden="true"
            className={DOCUMENT_EDITOR_PLACEHOLDER_CLASS}
          >
            {props.placeholder}
          </div>
        )}
        <div ref={hostRef} className="min-w-0 max-w-full" />
        {tableToolbarPos && (
          <DocumentTableToolbar
            position={tableToolbarPos}
            testId="live-block-table-tools"
            cellComment={props.onStartComment && bindings.boundBlockIdState ? {
              enabled: tableToolbarPos.canCommentOnCell && linkDraft === null,
              onClick: () => startComment("cell"),
            } : undefined}
            onRun={(command) => {
              const current = viewRef.current;
              if (!current || current.isDestroyed) return;
              command(current.state, (tr) => current.dispatch(sealKernelTransaction(tr)), current);
              current.focus();
              syncSelectionBarRef.current(current);
            }}
          />
        )}
        {linkDraft !== null && (
          <DocumentLinkPopover
            value={linkDraft}
            hasExistingLink={Boolean(selectionBar?.link)}
            anchor={selectionBar ? { left: selectionBar.anchor.left, top: selectionBar.anchor.top } : { left: 8, top: 6 }}
            onChange={setLinkDraft}
            onApply={() => {
              const current = viewRef.current;
              if (current && !current.isDestroyed) {
                setLink(linkDraft)(current.state, (tr) => current.dispatch(sealKernelTransaction(tr)), current);
                current.focus();
              }
              setLinkDraft(null);
            }}
            onRemove={() => {
              const current = viewRef.current;
              if (current && !current.isDestroyed) {
                setLink("")(current.state, (tr) => current.dispatch(sealKernelTransaction(tr)), current);
                current.focus();
              }
              setLinkDraft(null);
            }}
            onCancel={() => {
              setLinkDraft(null);
              viewRef.current?.focus();
            }}
          />
        )}
        {selectionBar && linkDraft === null && (
          <DocumentSelectionToolbar
            anchor={selectionBar.anchor}
            testId="live-block-selection-menu"
            mobileQuote={selectionBar.selectedText}
            formatting={selectionBar.showFormatting ? {
              marks: selectionBar.marks,
              link: selectionBar.link,
              onToggleMark: (mark) => {
                const current = viewRef.current;
                if (!current || current.isDestroyed) return;
                toggleMark(pageSchema.marks[mark])(current.state, (tr) => current.dispatch(sealKernelTransaction(tr)), current);
                current.focus();
                syncSelectionBarRef.current(current);
              },
              onOpenLink: () => setLinkDraft(selectionBar.link ?? ""),
            } : null}
            primaryAction={selectionBar.showComment && props.onStartComment ? {
              label: "Comment",
              ariaLabel: "评论",
              title: "评论",
              dataAction: "start-reduction-request",
              onClick: () => startComment("selection"),
            } : null}
          />
        )}
        {editorView && editorActive && (
          <LocalHumanEditorCursor
            view={editorView}
            containerRef={editorHostWrapRef}
            syncRef={localCursorSyncRef}
            label={localCursorIdentity.label}
            color={localCursorIdentity.color}
            barColor={localCursorBarColor}
            face={localCursorIdentity.face}
            editable
            // A name flag above an empty insertion or a brand-new solo draft
            // would clutter the paper before collaboration begins.
            hideFlag={Boolean(
              selectionBar?.hideLocalCursorFlag
              || (props.mode === "insert" && isEmptyDoc)
              || (props.startsConversation && !props.crdtSession),
            )}
            typingStatusText={props.mode === "edit" ? "正在改" : "正在写"}
            idleStatusText={props.mode === "edit" ? "在看" : "正在写"}
          />
        )}
      </div>
      {/* Images/videos render only as inline document nodes (same as read). Non-media files stay as chips. */}
      {(
        attachedFiles.some((file) => detectLiveMediaKind(file) === "file" && !inlineImageIds.has(file.id) && !inlineImageIds.has(documentFileReference(file) ?? ""))
        || pendingUploads.some((item) => item.kind === "file")
      ) && (
        <div
          className="mt-2 flex w-full max-w-[min(42rem,100%)] min-w-0 flex-wrap gap-2"
          data-testid="live-block-attachments"
        >
          {attachedFiles
            .filter((file) => detectLiveMediaKind(file) === "file" && !inlineImageIds.has(file.id) && !inlineImageIds.has(documentFileReference(file) ?? ""))
            .map((file) => (
              <span
                key={file.id}
                className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-muted/65 px-2.5 py-1.5 text-xs text-foreground/85"
              >
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="max-w-[14rem] truncate">{file.name || "attachment"}</span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name || "attachment"}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))}
                  className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full hover:bg-foreground/10"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          {pendingUploads.filter((item) => item.kind === "file").map((item) => {
            const pct = Math.max(0, Math.min(100, Math.round(item.progress)));
            const statusText = uploadProgressLabel(item.status, pct);
            return (
              <span
                key={item.id}
                data-testid="live-block-upload-placeholder"
                className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-muted/65 px-2.5 py-1.5 text-xs text-foreground/85"
              >
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="max-w-[12rem] truncate">{item.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums" data-testid="live-block-uploading">
                  {statusText}
                </span>
                <button
                  type="button"
                  aria-label={`Cancel ${item.name}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => cancelPendingUpload(item.id)}
                  className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full hover:bg-foreground/10"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}
      {commitError && (
        <ErrorSlip
          className="mt-2"
          density="compact"
          testId="live-block-commit-error"
          message={commitError.text}
          requiresSignIn={commitError.requiresSignIn}
          preserveDraftOnSignIn
          onRetry={commitError.retryable && commitError.canRetryCommit ? () => retryCommitRef.current?.() : undefined}
          onDismiss={() => setCommitError(null)}
          meta={(commitError.reference || commitError.report) ? (
            <>
              {commitError.reference ? <span className="text-[11px] text-muted-foreground">Error code: {commitError.reference}</span> : null}
              {commitError.report ? <span className="select-all text-[11px] text-muted-foreground">Report: {commitError.report}</span> : null}
            </>
          ) : null}
        />
      )}
      {touch && editorFocused && editorView && pendingCommandCopy && (
        <TouchCommandBar
          view={editorView}
          barRef={commandBarRef}
          copy={pendingCommandCopy}
          composing={imeComposing}
          onConfirm={() => commandActionsRef.current.onConfirm()}
          onCancel={() => commandActionsRef.current.onCancel()}
        />
      )}
      {showFooterRow && (
        <div
          className={cn(
            "relative flex items-center gap-2 text-muted-foreground",
            desktopCommand ? "mt-2" : "mt-1.5",
            // Touch commands live outside the document. Keep the attachment row stable.
            "[@media(pointer:coarse)]:mt-2.5 [@media(pointer:coarse)]:min-h-9",
            !desktopCommand && props.showAttachButton !== true && "md:hidden [@media(hover:none)]:flex",
          )}
        >
          {showAttachButton && (
            <div
              ref={attachMenuRef}
              className={cn(
                "relative flex items-center",
                props.showAttachButton !== true && "md:hidden [@media(hover:none)]:flex",
              )}
            >
              <button
                type="button"
                aria-label="Attach photo or video"
                title="Attach photo, video, or file"
                aria-expanded={attachMenuOpen ? true : undefined}
                data-testid="live-block-attach-button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleAttachButtonClick}
                className="-ml-2 inline-flex size-8 items-center justify-center rounded-full text-muted-foreground/55 transition-colors hover:bg-muted/60 hover:text-foreground"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
              {attachMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-60 max-w-[calc(100vw-2rem)]">
                  <PaperPopover className="overflow-hidden">
                    <ComposerAttachmentPanel
                      id={`${attachOwnerId}:menu`}
                      active={-1}
                      onSelect={pickNativeAttachment}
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
              className={cn(
                "pointer-events-none select-none text-xs leading-5",
                desktopCommand.tone === "destructive" && "text-destructive",
              )}
            >
              {desktopCommand.desktopHint}
            </span>
          )}
        </div>
      )}
      {completionEnabled && completion.isCompletionOpen && (
        <DocumentCompletionPortal
          containerRef={menuRef}
          position={caretPopoverPos}
          fallbackClassName="absolute left-0 top-full z-40 mt-1.5 w-[min(23rem,100%)]"
          testId="live-block-mention-menu"
          liveBlockMarker
          onClick={(event) => event.stopPropagation()}
        >
          {completion.renderOverlays()}
        </DocumentCompletionPortal>
      )}
      {openDraftImage && (
        <ImageGalleryLightbox
          images={draftGalleryImages}
          activeId={openDraftImage.id}
          onActiveChange={setOpenDraftImageId}
          onClose={() => setOpenDraftImageId(null)}
          originFor={(id) => wrapRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(id)}"]`) ?? null}
        />
      )}
      {attachmentPortalEntries.map((entry) =>
        createPortal(
          entry.target.kind === "attachment"
            ? (props.renderExistingAttachment?.(entry.target.refId) ?? null)
            : <MessageMarkdownImage src={entry.target.src} alt={entry.target.alt} />,
          entry.element,
          entry.key,
        ),
      )}
      {mentionFacePortalEntries.map((entry) =>
        createPortal(<MentionChipFace of={entry.target} />, entry.element, entry.key),
      )}
      {commentPortals}
      <LiveBlockCollaborativeCursorPortals registry={collabCursorRegistry} />
      <LiveBlockInvocationPortals
        portals={invocationPortals}
        segmentsByKey={invocationCandidates?.byKey}
        scope={invocationScope}
        editable={true}
        armedDelete={armedDelete}
        onEditSpan={(spanKey) => invocationSpanActionsRef.current.onEdit(spanKey)}
        onArmDeleteSpan={(spanKey) => invocationSpanActionsRef.current.onArmDelete(spanKey)}
        onConfirmDeleteSpan={(spanKey) => invocationSpanActionsRef.current.onConfirmDelete(spanKey)}
        onCancelDeleteSpan={() => invocationSpanActionsRef.current.onCancelDelete()}
      />
      {!completionEnabled && mentionQuery && filteredMentions.length > 0 && (() => {
        const popover = (
          <div
            ref={menuRef}
            className={fallbackMentionPopoverPos ? COMPLETION_PORTAL_CLASS : "absolute left-0 top-full z-40 mt-1 w-64"}
            style={fallbackMentionPopoverPos ? buildCaretPopoverStyle(fallbackMentionPopoverPos) : undefined}
            data-testid="live-block-mention-menu"
            data-completion-placement={fallbackMentionPopoverPos?.placement ?? "below"}
            onClick={(event) => event.stopPropagation()}
          >
            <CompletionPopover className="max-h-56 overflow-y-auto py-1.5">
              {filteredMentions.map((candidate, index) => (
                <button
                  key={`${candidate.kind}:${candidate.id}`}
                  type="button"
                  data-mention-candidate={candidate.token}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    applyMentionRef.current(candidate);
                  }}
                  className={cn(
                    "flex min-h-[34px] w-full items-center gap-2.5 rounded-none px-3 py-[6px] text-left text-[13.5px] leading-[1.35] transition-colors",
                    index === mentionIndex ? "bg-foreground/[0.085] text-foreground" : "text-foreground/90 hover:bg-foreground/[0.06]",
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
                  {candidate.detail && (
                    <span className="ml-auto truncate text-[12px] text-foreground/55">{candidate.detail}</span>
                  )}
                </button>
              ))}
            </CompletionPopover>
          </div>
        );
        return fallbackMentionPopoverPos && typeof document !== "undefined"
          ? createPortal(popover, document.body)
          : popover;
      })()}
    </div>
  );
}
