"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from "react";
import { createPortal } from "react-dom";
import {
  channelEditFocusPreventScroll,
  liveInsertAcceptsDraftChange,
  liveInsertCommitResolvedAction,
  liveInsertPostCommitAction,
  liveInsertUnmountFlushAction,
  liveMediaCanRevokeLocalUrl,
  liveMediaShouldClearEditorBuffer,
  selectionToolbarCapabilities,
} from "@xmatrix/core-mbt";
import {
  channelPresenceInstances,
  hasIncompleteAgentDeclaration,
  isAutoSummonCandidateBody,
  landedCommandProjection,
  pendingBlockCommands,
  resolveBlockFlushPlan,
  shouldBufferCollaborationDeclarationEdit,
  type AgentInvocationSelection,
  type ChannelAttachment,
  type ChannelSnapshot,
  type FaceOf,
  type LiveBlockDraftInput,
  type PageProgramStatus,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { pageSchema, preserveLiveEmptyParagraphs } from "@xmatrix/protocol/page-document";
import { ImagePlus, Paperclip, X } from "lucide-react";
import { chainCommands, splitBlock, toggleMark } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { Fragment, type Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import { EditorState, Plugin, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { goToNextCell } from "prosemirror-tables";
import { DecorationSet, EditorView } from "prosemirror-view";
import {
  redo as yRedo,
  undo as yUndo,
  yCursorPluginKey,
  ySyncPluginKey,
  yUndoPlugin,
  yXmlFragmentToProseMirrorRootNode,
} from "y-prosemirror";
import { githubFileEmbeds, type ReadGitHubFile } from "@/components/pages/page-github-file-embeds";
import {
  attachTcbDomInputEnvelope,
  clearTokenAnchor,
  createTcbInputGuardPlugin,
  createTcbTokenPinPlugin,
  dispatchPinnedCompletionFromLiveAnchor,
  flatTextOffsetOfProseMirrorPos,
  pinTokenAnchor,
  proseMirrorPosOfFlatTextOffset,
  readEditableDomText,
  sealKernelTransaction,
  sealKeymapCommands,
  type DomEnvelopeController,
} from "./tcb-editor-input-bridge";
import { buildProgramsMap, programChips, programsKey, type AnswerPageProgramCard } from "@/components/pages/page-program-chips";
import { DocumentCompletionPortal } from "@/components/document/document-completion-portal";
import {
  activeTextblockSnapshot,
  createMarkdownBlockComposerField,
  createTextblockCompletionField,
  isTextblockSummonLanded,
  planTextblockCompletionEdit,
  resolveTextblockSelectionMarkdownSpan,
  type ActiveTextblockSnapshot,
  type TextblockCompletionApplyResult,
} from "@/components/document/document-textblock-completion";
import type { DocumentBlockFoldStore } from "@/components/document/block-fold-store";
import {
  buildSharedFormattingBindings,
  buildSharedMarkdownPlugins,
  buildSharedYjsCursorPlugins,
  createSharedDocumentNodeViews,
  documentRemoteChanges,
  isInTable,
  linkAt,
  remoteChangesKey,
  setLink,
  taskPlanLiveKey,
  taskPlanLivePlugin,
} from "@/components/document/document-editor-plugins";
import { isFullBlockSelected } from "@/components/document/document-flow-continuity";
import {
  createDocumentImeGuard,
  dispatchDeferredImeMetas,
  flushViewDomObserver,
  type DocumentImeGuard,
} from "@/components/document/document-ime-guard";
import {
  DocumentLinkPopover,
  DocumentSelectionToolbar,
  type DocumentSelectionAnchor,
} from "@/components/document/document-selection-toolbar";
import {
  DocumentTableToolbar,
  measureTableToolbarPosition,
  type TableToolbarCoords,
} from "@/components/document/document-table-toolbar";
import { PaperPopover } from "@/components/ui/material-surfaces";
import type { SelectionFormatMark } from "@/components/ui/selection-toolbar-popover";
import { useAuth } from "@/lib/auth-context";
import { getDesktopBridge, type NativeAttachmentPickerSource } from "@/lib/desktop/bridge";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import { LocalHumanEditorCursor } from "../pages/local-human-editor-cursor";
import {
  readEditorSelectionContext,
  readEditorSelectionViewportCoords,
} from "../pages/page-editor-setup";
import { ImageGalleryLightbox, type GalleryImage } from "./attachment-lightbox";
import { useLiveBlockComments } from "./live-block-comments";
import type { InlineCommentAnchorAlignment } from "./inline-comment-anchor-layout";
import { findAnchorQuoteRange, type AnchorTextRange, type ReductionAnchorReference } from "./reduction-request";
import { referencesKey, type PageReferenceTargets } from "../pages/page-reference-chips";
import {
  ChannelBlockYjsSession,
  createChannelBlockLocalUndoManager,
} from "./channel-block-yjs-client";
import type { ChannelBlockYjsPool } from "./channel-block-yjs-pool";
import { extractTransferFiles } from "./composer-attachment-drop";
import { readNativeClipboardImageFiles, shouldQueryNativeClipboardImages } from "./native-clipboard-images";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import { ComposerAttachmentPanel } from "./composer-attachment-panel";
import {
  isAttachmentPickerActive,
  openBrowserFileInput,
  openNativeAttachmentPanel,
  subscribeNativeAttachmentPanel,
} from "./composer-attachment-picker";
import { COMPLETION_PORTAL_CLASS, CompletionPopover, useComposerCompletion } from "./composer-completion";
import {
  buildMentionSpanDecorations,
  keyEvent,
  type ComposerField,
  type MentionDecorationInputs,
} from "./composer-editor";
import {
  composerSendDraft,
  invocationSelectionsEnvelope,
  isAgentBinding,
  selectComposerInvocation,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
} from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
import { faceIdentityKey, MentionChipFace } from "./mention-chip-face";
import { sentPictures } from "./inline-attachments";
import {
  buildCaretPopoverStyle,
  computeCaretPopoverPosition,
  readCaretViewportRect,
  subscribeViewportReposition,
  type CaretRect,
} from "./live-block-completion-position";
import {
  applyLiveBlockTransaction,
  decideCrdtAttach,
  detectActiveMentionQuery,
  editableMarkdownOf,
  filterMentionCandidates,
  isLiveBlockCodeSelection,
  LIVE_BLOCK_AUTOCOMMIT_MS,
  LIVE_BLOCK_AUTO_SUMMON_SETTLE_MS,
  LIVE_BLOCK_EDIT_NOTIFY_SETTLE_MS,
  LIVE_BLOCK_BROADCAST_THROTTLE_MS,
  LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS,
  LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
  LIVE_BLOCK_CRDT_SYNC_WAIT_MS,
  LIVE_BLOCK_KEEPALIVE_MS,
  markdownCursorOffsetsOf,
  minimalDocDiffTransaction,
  planReferenceBindingRewrites,
  proseMirrorPosOfMarkdownOffset,
  reconcileCrdtAttachBody,
  remapMarkdownOffsetAcrossDiff,
  liveBlockPauseLanding,
  shouldBufferLiveBlockAutoCommit,
  shouldKeepLiveBlockOpenOnBlur,
  textblockMayActivateCompletion,
  type ActiveMentionQuery,
} from "./live-block-editor-helpers";
import {
  caretLineHoldsEditingCommand,
  commandFenceDecorations,
  landHintDecoration,
  liveBlockCommandState,
  type LiveBlockCommandState,
} from "./live-block-command-state";
import {
  createLiveBlockWriteLoop,
  planLiveBlockCommit,
  type LiveBlockCommitRequest,
} from "./live-block-write-pipeline";
import {
  buildMentionReadMessageScope,
  useChannelBlockInvocationScope,
  useMentionReadIndex,
  type MentionReadMessageScope,
} from "./mention-read-chip";
import {
  adjacentInvocationSpanForDelete,
  buildLiveBlockInvocationDecorations,
  collectLiveBlockInvocationSegments,
  computeInvocationSpanRemovalRange,
  computeLiveBlockInvocationSpans,
  liveBlockInvocationSpanSignature,
  selectionEntersInvocationSpan,
  stepIntoInvocationSpan,
  type LiveBlockInvocationSpan,
} from "./live-block-invocation-spans";
import {
  createLiveBlockInvocationPortals,
  LiveBlockInvocationPortals,
  LiveBlockPortalRegistry,
  type LiveBlockArmedDeleteState,
} from "./live-block-invocation-widgets";
import {
  LiveBlockCollaborativeCursorPortals,
  LiveBlockCollaborativeCursorRegistry,
  createLiveBlockCollaborativeOverlayPlugin,
  liveBlockCollaborativeOverlayKey,
  resolveLiveBlockTaskPlanState,
} from "./live-block-collaborative-decorations";
import { registerLiveBlockEditorView } from "./live-block-view-registry";
import {
  BlockHistory,
  buildInitialDoc,
  detectLiveMediaKind,
  docHasTable,
  isAtVisualBoundary,
  isInsideCompletionSurface,
  mediaPortalTargetKey,
  resolveInitialSelection,
  resolveStaticInitialSelection,
  sameStringSet,
  uploadProgressLabel,
  type DocSnapshot,
} from "./live-block-editor-utils";
import type { CollaborativeSelectionRange } from "./collaborative-selection";
import type { RichMessageCollaborativeCursor } from "./workspace-shell-rich-message";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { useLiveBlockReferenceTargets } from "./use-live-block-reference-targets";
import { armPointerDownEditIntent, clearPointerDownEditIntent, isCrossDocumentPointerIntent } from "./live-block-dom-helpers";
import { isSafeMessageImageSrc } from "./attachment-media-type";
import {
  flowInlineEmbedsKey,
  flowInlineEmbedsPlugin,
  type FlowEditInlineEmbedsConfig,
} from "./flow-inline-embeds";
import {
  externalWorkingCursorsKey,
  externalWorkingCursorsPlugin,
} from "./live-block-external-cursors";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
import {
  attachmentIdFromImageSrc,
  captureTableScrollOffsets,
  inlineImageAttachmentIdsOfDoc,
  liveBlockCodeBlockView,
  liveBlockImageView,
  liveBlockPictureRowDecorations,
  restoreTableScrollOffsets,
  type LiveBlockImageResolver,
  type LiveBlockImageViewHandle,
  type LiveBlockMediaPortalTarget,
} from "./live-block-node-views";
import { MessageMarkdownImage } from "./message-markdown-image";
import { TIMELINE_HOST_REPARENTING_ATTR } from "./timeline-opening-tail";
import type { MediaDownloadProgressSnapshot } from "./message-media-frame";
import {
  channelMentionCandidates,
  type MentionInstanceTargetScope,
  type MentionLocalContext,
} from "./mention-complete";
import { buildMentionReadIndex, busyMentionInstances } from "./mention-read-state";
import { useChannelForComposer } from "./realtime-channels";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import { useReportHumanWorkingCursor, useSendLiveBlockDraft } from "./use-working-cursor";
import { resolveWorkingCursorColor } from "./working-cursor-state";
import {
  type DocumentAttachmentUploadOptions,
  type DocumentAttachmentUploadStatus,
} from "./workspace-shell-recovered";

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
  | { readonly kind: "start" }
  | { readonly kind: "end" };

export interface LiveBlockCommitMeta {
  readonly reason: "pause" | "keepup" | "blur" | "shortcut" | "navigate";
  readonly notifyAgents: boolean;
  readonly baseBody?: string;
  /** Pre-edit baseline from the last notifying commit, preserved across silent saves. */
  readonly diffPreviousBody?: string;
  readonly selections?: AgentInvocationSelection[];
  readonly attachments?: readonly ChannelAttachment[];
  /** Explicit false defers automatic Agent launch while a draft is still mid-typing. */
  readonly launch?: boolean;
  /** True when the edit was already persisted directly through `CHANNEL_BLOCK_YJS_MSG_FLUSH`. */
  readonly crdtFlushed?: boolean;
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
  readonly uploadFiles: (files: readonly File[]) => void;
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
  readonly initialInvocationDraft?: ComposerInvocationDraft;
  readonly initialCaret?: LiveBlockCaretTarget;
  /** Working-presence cursors (e.g. Agent cursors) anchored to this block so they stay visible inline while editing. */
  readonly externalCursors?: readonly BlockAttachedCursorItem[];
  readonly onExternalCursorClick?: (cursor: BlockAttachedCursorItem, event: MouseEvent) => void;
  readonly commentAnchors?: readonly ReductionAnchorReference[];
  readonly renderCommentSlot?: (
    ids: readonly string[],
    anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>,
  ) => React.ReactNode;
  readonly onStartComment?: (anchor: { readonly quote: string; readonly range: AnchorTextRange }) => void;
  /** Horizontal `scrollLeft` offsets captured from view-mode `.message-table-scroll` wrappers for 0px jump on enter. */
  readonly initialTableScrollOffsets?: readonly number[];
  /** Captures `.message-table-scroll` `scrollLeft` offsets right before unmount so view mode resumes at the same horizontal scroll. */
  readonly onCaptureTableScrollOffsets?: (offsets: readonly number[]) => void;
  readonly initialDirty?: boolean;
  readonly initialFiles?: readonly File[];
  /** Existing block attachments (1-based `attachment:<n>`) resolved to renderable URLs and live state for WYSIWYG edit parity. */
  readonly existingAttachments?: readonly {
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
  /** Show the quiet inline media attach icon below the editor (defaults to `mode === "insert"` so clicking an existing block has 0px shift). */
  readonly showAttachButton?: boolean;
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
  readonly onBodyChange?: (body: string) => void;
  readonly onInvocationDraftChange?: (draft: ComposerInvocationDraft | undefined) => void;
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
  readonly onReleaseBoundBlock?: (blockId: string) => void;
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
  readonly onMergeWithPrevious?: (currentBody: string) => boolean;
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
  readonly seedEarlyInputRef?: MutableRefObject<((text: string, focus?: boolean) => void) | null>;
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

interface PendingLiveUpload {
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

function buildDraftPayload(
  props: LiveBlockEditorProps,
  doc: DocNode,
  from: number,
  to: number,
  head: number,
  active: boolean,
): LiveBlockDraftInput {
  const { markdown, caretOffset, selectionStart, selectionEnd } = active
    ? markdownCursorOffsetsOf(doc, from, to, head)
    : { markdown: "", caretOffset: 0, selectionStart: 0, selectionEnd: 0 };
  const anchor = props.mode === "edit"
    ? { blockId: props.blockId }
    : {
        ...(props.afterBlockId ? { afterBlockId: props.afterBlockId } : {}),
        ...(props.underBlockId ? { underBlockId: props.underBlockId } : {}),
      };
  return {
    draftId: props.draftId,
    mode: props.mode,
    ...anchor,
    body: active ? markdown : "",
    caretOffset: active ? caretOffset : 0,
    ...(active ? { selectionStart, selectionEnd } : {}),
    active,
  };
}

// Prose typography (`h1..h6`, `p`, `ul`, `ol`, `li`, `blockquote`, `a`, `s`, `hr`, inline `code`, `table`/`th`/`td`,
// first-child resets) comes from the single shared `DOCUMENT_PROSE_CONTAINER_CLASS` inside `RICH_MESSAGE_CLASS_NAME`,
// and fenced code blocks use the shared `code-block-frame.ts` wrapper via `LiveBlockCodeBlockNodeView`.
// This constant holds ONLY ProseMirror-editor-specific rules (focus outline & picture-row separator).
const LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS = cn(
  "app-live-block-editor outline-none pb-0 whitespace-normal [font-variant-ligatures:normal] [font-feature-settings:inherit] [line-break:auto]",
  // Horizontal multi-attachment picture row (matches read-mode `.message-picture-row`; pull ProseMirror-separator out of flex flow so gap-2 never offsets pictures)
  "[&_p.message-picture-row]:relative [&_p.message-picture-row]:mt-2.5 [&_p.message-picture-row:first-child]:mt-0 [&>.ProseMirror-gapcursor:first-child+p.message-picture-row]:mt-0 [&>.ProseMirror-widget:first-child+p.message-picture-row]:mt-0 [&_p.message-picture-row]:flex [&_p.message-picture-row]:flex-wrap [&_p.message-picture-row]:gap-2 [&_p.message-picture-row]:whitespace-normal [&_p.message-picture-row+*]:mt-2.5 [&_p.message-picture-row>:is(.message-image-attachment,.message-video-attachment,.message-picture)]:m-0 [&_p.message-picture-row>br]:hidden [&_p.message-picture-row>img.ProseMirror-separator]:absolute [&_p.message-picture-row>img.ProseMirror-separator]:pointer-events-none",
);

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
export function LiveBlockEditor(props: LiveBlockEditorProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const { user } = useAuth();
  const documentSessionPool = useDocumentSessionPool();
  const docCacheRef = useRef(documentSessionPool?.pool ?? null);
  docCacheRef.current = documentSessionPool?.pool ?? null;
  const authUserRef = useRef(user);
  authUserRef.current = user;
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
  const syncedMentionDecorationsRef = useRef<{
    mentionReadIndex: unknown;
    busyInstances: unknown;
    currentUserIdentityId: string | undefined;
    referenceRanges: unknown;
    hasMentionToken: boolean;
    invocationCandidateSignature: string;
  } | null>(null);
  const collabCursorRegistry = useMemo(() => new LiveBlockCollaborativeCursorRegistry(), []);
  const focusEditorAtRef = useRef<(caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => void>(() => {});
  const syncExternalBodyRef = useRef<(nextBody: string) => void>(() => {});
  const lastAppliedFocusSeedRef = useRef<number>(props.focusRequest?.seed ?? 0);
  const {
    decorationsFor: commentDecorations,
    notifyDocChanged: notifyCommentDocChanged,
    portals: commentPortals,
  } = useLiveBlockComments(editorView, props.commentAnchors, props.renderCommentSlot);
  const commentDecorationsRef = useRef(commentDecorations);
  commentDecorationsRef.current = commentDecorations;
  const notifyCommentDocChangedRef = useRef(notifyCommentDocChanged);
  notifyCommentDocChangedRef.current = notifyCommentDocChanged;
  const [selectionBar, setSelectionBar] = useState<{
    readonly anchor: DocumentSelectionAnchor;
    readonly showFormatting: boolean;
    readonly showComment: boolean;
    readonly hideLocalCursorFlag: boolean;
    readonly marks: Record<SelectionFormatMark, boolean>;
    readonly link: string | null;
    readonly selectedText: string;
  } | null>(null);
  const [tableToolbarPos, setTableToolbarPos] = useState<TableToolbarCoords | null>(null);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const linkDraftRef = useRef<string | null>(null);
  linkDraftRef.current = linkDraft;
  const lastTableToolbarRef = useRef<{ readonly doc: DocNode; readonly tablePos: number } | null>(null);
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
      if (!prevTable || prevTable.doc !== state.doc || prevTable.tablePos !== tablePos) {
        lastTableToolbarRef.current = { doc: state.doc, tablePos };
        const nextTablePos = measureTableToolbarPosition(current, editorHostWrapRef.current, state.selection.$from);
        setTableToolbarPos((prev) =>
          prev && nextTablePos && prev.left === nextTablePos.left && prev.top === nextTablePos.top
            ? prev
            : nextTablePos,
        );
      }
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
      canComment: Boolean(propsRef.current.onStartComment),
      quoteLen: selCtx.quoteLen,
      minCommentQuoteLen: 2,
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
    const selectedText = state.doc.textBetween(from, to, " ").replace(/\s+/gu, " ").trim();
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
      selectedText,
    });
  };
  const localCursorSyncRef = useRef<(() => void) | null>(null);
  const completionFieldRef = useRef<ComposerField | null>(null);
  const activeCompletionBlockRef = useRef<ActiveTextblockSnapshot | null>(null);
  const imeGuardRef = useRef<DocumentImeGuard | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadFilesRef = useRef<(files: readonly File[]) => void>(() => {});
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
  const [attachedFiles, setAttachedFiles] = useState<ChannelAttachment[]>([]);
  const [inlineImageIds, setInlineImageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingUploads, setPendingUploads] = useState<PendingLiveUpload[]>([]);
  const pendingUploadsRef = useRef<Map<string, PendingLiveUpload>>(new Map());
  const [openDraftImageId, setOpenDraftImageId] = useState<string | null>(null);
  const openDraftImageIdRef = useRef<string | null>(null);
  openDraftImageIdRef.current = openDraftImageId;
  const [isEmptyDoc, setIsEmptyDoc] = useState(() => !initialOpenMarkdown.trim());
  const [commitError, setCommitError] = useState<string | null>(null);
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
    onCandidates: (candidates) => {
      const files = candidates.map((candidate) => candidate.file);
      if (files.length > 0) uploadFilesRef.current(files);
    },
  });

  const removeInlineImageBySrcRef = useRef<(src: string) => void>(() => {});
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
  const readerLocaleRef = useRef(readerLocale);
  readerLocaleRef.current = readerLocale;
  const [armedDelete, setArmedDelete] = useState<LiveBlockArmedDeleteState | null>(null);
  const armedDeleteRef = useRef<LiveBlockArmedDeleteState | null>(null);
  const setArmedDeleteState = (next: LiveBlockArmedDeleteState | null) => {
    armedDeleteRef.current = next;
    setArmedDelete(next);
  };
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
  const [boundBlockIdState, setBoundBlockIdState] = useState<string | null>(() => (
    props.mode === "edit" ? (props.blockId ?? null) : null
  ));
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
  const knownUploadedImagesRef = useRef<Map<string, ChannelAttachment>>(new Map());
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
      if (attachedFilesRef.current.some((item) => item.id === refId)) return false;
      if (/^[1-9][0-9]*$/u.test(refId)) {
        const place = Number(refId);
        return Boolean(propsRef.current.existingAttachments?.[place - 1]);
      }
      return Boolean(propsRef.current.existingAttachments?.some((item) => item.id === refId));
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
      const fresh = attachedFilesRef.current.find((item) => item.id === refId)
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
          const url = existing?.url || (typeof committed?.url === "string" && committed.url ? committed.url : undefined);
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
      const existingById = propsRef.current.existingAttachments?.find((item) => item.id === refId);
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
      return null;
    },
    onOpen: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      setOpenDraftImageId(refId);
    },
    onRemove: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      if (openDraftImageIdRef.current === refId) {
        setOpenDraftImageId(null);
      }
      if (pendingUploadsRef.current.has(refId)) {
        cancelPendingUpload(refId);
        return;
      }
      setAttachedFiles((prev) => prev.filter((item) => item.id !== refId));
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
    (next: string, nextCursor?: number, base?: string, selected?: { readonly start: number; readonly end: number; readonly text: string }) => TextblockCompletionApplyResult | null
  >(() => null);
  const resumeAutoCommitRef = useRef<() => void>(() => {});

  const completionEnabled = Boolean(props.completion?.enabled);
  const liveChannel = useChannelForComposer(props.completion?.channel ?? null);
  const liveChannelRef = useRef(liveChannel);
  liveChannelRef.current = liveChannel;

  const draftGalleryImages = useMemo<GalleryImage[]>(() => {
    const seen = new Set<string>();
    const items: GalleryImage[] = [];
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
  const openDraftImage = openDraftImageId
    ? (draftGalleryImages.find((image) => image.id === openDraftImageId) ?? null)
    : null;
  useEffect(() => {
    if (openDraftImageId && !draftGalleryImages.some((image) => image.id === openDraftImageId)) {
      setOpenDraftImageId(null);
    }
  }, [draftGalleryImages, openDraftImageId]);

  useEffect(() => {
    refreshImageViews();
  }, [props.existingAttachments, attachedFiles, pendingUploads]);
  const timelineMentionIndex = useMentionReadIndex();
  const instanceTargetScope = props.completion?.instanceTargetScope ?? "channel";
  const hasMentionToken = /[@＠]/u.test(draftText);
  const hasMentionTokenRef = useRef(hasMentionToken);
  hasMentionTokenRef.current = hasMentionToken;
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
  const referenceRanges = useMemo(
    () => picks?.bindings.filter((binding) => !isAgentBinding(binding)),
    [picks],
  );
  const currentUserIdentityId = user ? `user:${user.id}` : undefined;
  const latestDecorationInputsRef = useRef<MentionDecorationInputs>({
    mentionIndex: mentionReadIndex,
    busyInstances,
    currentUserIdentityId,
    references: referenceRanges,
  });
  latestDecorationInputsRef.current = {
    mentionIndex: mentionReadIndex,
    busyInstances,
    currentUserIdentityId,
    references: referenceRanges,
  };
  const decorationInputsRef = useRef<MentionDecorationInputs>(latestDecorationInputsRef.current);
  const activeInvocationBlockId = boundBlockIdState ?? (props.mode === "edit" ? (props.blockId ?? null) : null);
  const invocationScope = useChannelBlockInvocationScope(activeInvocationBlockId, draftText, localLandedAt);
  const invocationScopeRef = useRef<MentionReadMessageScope | null>(invocationScope);
  invocationScopeRef.current = invocationScope;
  const invocationCandidateSignature = useMemo(() => {
    if (!hasMentionToken || !invocationScope) return "";
    return liveBlockInvocationSpanSignature(collectLiveBlockInvocationSegments(draftText, invocationScope));
  }, [hasMentionToken, draftText, invocationScope]);
  const invocationCandidateSignatureRef = useRef(invocationCandidateSignature);
  invocationCandidateSignatureRef.current = invocationCandidateSignature;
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
    onInvocationSelect: (next, selected, label) => {
      const applied = applyExternalDraftRef.current(next, undefined, completionDraft.text, selected);
      if (!applied) return;
      updateCompletionDraft(applied.blockText, applied.allowSlash);
      updatePicks(applied.selectedMdSpan
        ? selectComposerInvocation(picksRef.current, applied.fullMarkdown, { ...selected, ...applied.selectedMdSpan }, label)
        : updateComposerInvocationDraft(picksRef.current, applied.fullMarkdown));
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

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const history = new BlockHistory();
    const initialDoc = buildInitialDoc(propsRef.current.initialBody, docCacheRef.current);
    const initialOpenBody = editableMarkdownOf(initialDoc);
    let baselineMarkdown = propsRef.current.initialBaselineBody !== undefined
      ? editableMarkdownOf(buildInitialDoc(propsRef.current.initialBaselineBody, docCacheRef.current))
      : initialOpenBody;
    // The landed body: commands it holds keep their landed look; any other is drawn editing.
    let commandRefreshQueued = false;
    const syncLandedDraft = () => {
      setLandedDraft(landedMarkdown());
    };
    const landBaseline = (next: string, targetView?: EditorView) => {
      baselineMarkdown = next;
      syncLandedDraft();
      if (commandRefreshQueued) return;
      commandRefreshQueued = true;
      queueMicrotask(() => {
        commandRefreshQueued = false;
        const currentView = targetView ?? viewRef.current;
        if (currentView && !currentView.isDestroyed) currentView.setProps({});
      });
    };
    let lastConfirmedServerBody = baselineMarkdown;
    let lastNotifiedServerBody = baselineMarkdown;
    // Commands compare against what has landed; a fresh insert has landed nothing until
    // its first commit, even while that POST is still on its way to binding the block.
    const landedMarkdown = (): string =>
      propsRef.current.mode === "edit" || boundBlockId !== null || committedOnce ? baselineMarkdown : "";
    let preHttpCommitServerBody = baselineMarkdown;
    let hasLocalHttpCommit = false;
    let hasReceivedPostCommitSync = false;
    let hasUserDocChange = Boolean(propsRef.current.initialDirty);
    let deferredCommitAfterIme: { reason: LiveBlockCommitMeta["reason"]; closeAfter: boolean } | null = null;
    let dismissed = false;
    let boundBlockId: string | null = propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null;
    setBoundBlockIdState(boundBlockId);
    localLandedAtRef.current = undefined;
    setLocalLandedAt(undefined);
    let latestResolvedBlockId: string | null = boundBlockId;
    let unmountFlushSnapshot: {
      readonly markdown: string;
      readonly attachments: readonly ChannelAttachment[];
      readonly picks: ComposerInvocationDraft | undefined;
      readonly pendingNotifySettle: boolean;
    } | null = null;
    const committedAttachmentIds = new Set<string>();
    let committedOnce = false;
    // Once an insert editor begins persisting (`committedOnce`) or binds in place
    // (`boundBlockId`), its text belongs to that server block — never re-publish
    // mid-flight edits into the unsent draft store (which would spawn a duplicate block).
    const canPublishDraft = () => liveInsertAcceptsDraftChange(dismissed, boundBlockId !== null || committedOnce);
    canPublishDraftRef.current = canPublishDraft;
    let pendingAutoSummonSettle = false;
    let pendingEditNotifySettle = false;
    let crdtAttachTimer: number | null = null;
    let crdtSyncWaitTimer: number | null = null;
    let broadcastTimer: number | null = null;
    let keepaliveTimer: number | null = null;
    let blurCommitTimer: number | null = null;
    let pointerDownOutside = false;
    let pendingBlurCommit = false;
    let restoreFocusOnWindowReturn = false;
    let lastBroadcastAt = 0;
    let lastUserInputAt = 0;
    let crdtSession: ChannelBlockYjsSession | null = null;
    let crdtUnsubscribe: (() => void) | null = null;
    let crdtAttached = false;
    let pendingCrdtAttach = false;
    let crdtFallback = false;
    let flushedBeforeDestroy = false;
    let skipParkOnUnmount = false;

    const isCrdtActive = (): boolean => Boolean(
      crdtSession && crdtAttached && !crdtFallback && crdtSession.synced,
    );

    const initialPicks = updateComposerInvocationDraft(propsRef.current.initialInvocationDraft, initialOpenBody);
    const prevPicks = picksRef.current;
    picksRef.current = initialPicks;
    if (
      prevPicks !== initialPicks
      && !(prevPicks?.body === initialPicks?.body && prevPicks?.bindings.length === initialPicks?.bindings.length && initialPicks?.bindings.length === 0)
    ) {
      setPicks(initialPicks);
    }
    setDraftText(initialOpenBody);
    syncLandedDraft();
    setIsEmptyDoc(!initialOpenBody.trim());
    setCommitError(null);
    const isPersistentEdit = () => Boolean(propsRef.current.persistent && propsRef.current.mode === "edit");
    let hadFocusSinceMount = !isPersistentEdit() || propsRef.current.autoFocus !== false;
    let emittedActiveDraft = false;
    let reportedEditingCursor = false;
    let windowListenersAttached = false;

    const clearEditTimers = () => {
      writeLoop.cancelTimers();
      for (const timer of [crdtAttachTimer, broadcastTimer]) {
        if (timer !== null) window.clearTimeout(timer);
      }
      crdtAttachTimer = null;
      broadcastTimer = null;
    };

    const clearTimers = () => {
      clearEditTimers();
      if (crdtSyncWaitTimer !== null) {
        window.clearTimeout(crdtSyncWaitTimer);
        crdtSyncWaitTimer = null;
      }
      if (keepaliveTimer !== null) {
        window.clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
      if (blurCommitTimer !== null) {
        window.clearTimeout(blurCommitTimer);
        blurCommitTimer = null;
      }
    };

    const isAttachTriggerNode = (node: Node | null): boolean => {
      if (!node) return false;
      const el = node instanceof Element ? node : node.parentElement;
      return Boolean(el?.closest('[data-live-block-attach-trigger="true"]'));
    };

    const isInsideEditorSurface = (node: Node | null): boolean => Boolean(
      node && (
        host.contains(node)
        || wrapRef.current?.contains(node)
        || menuRef.current?.contains(node)
        || isInsideCompletionSurface(node)
        || isAttachTriggerNode(node)
        || Boolean((node instanceof Element ? node : node.parentElement)?.closest(".app-attachment-lightbox, .app-invocation-popup, .app-invocation-inspector"))
      ),
    );

    const scheduleBlurCommit = () => {
      if (blurCommitTimer !== null) {
        window.clearTimeout(blurCommitTimer);
      }
      blurCommitTimer = window.setTimeout(() => {
        blurCommitTimer = null;
        pendingBlurCommit = false;
        if (dismissed || view.isDestroyed) return;
        if (openDraftImageIdRef.current !== null) return;
        if (isInsideEditorSurface(document.activeElement)) return;
        const attachmentPickerOpen = isAttachmentPickerActive();
        if (
          shouldKeepLiveBlockOpenOnBlur({
            hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
            hasRelatedTarget: false,
            pointerDownOutside,
            attachmentPickerOpen,
          })
        ) {
          if (!attachmentPickerOpen) {
            restoreFocusOnWindowReturn = true;
            if (uploadingCountRef.current === 0) {
              commitIfDirty("pause", false);
            }
          }
          return;
        }
        if (propsRef.current.completion?.enabled) {
          completionRef.current.setCursor(-1);
        }
        setMentionQuery(null);
        if (uploadingCountRef.current > 0) return;
        deferredCommitAfterIme = null;
        flushViewDomObserver(view);
        imeGuard.settleNow(view);
        if (dismissed || view.isDestroyed) return;
        commitIfDirty("blur", true);
        if (isPersistentEdit() && !view.hasFocus() && !restoreFocusOnWindowReturn && !hasUserDocChange) {
          detachActiveWindowListeners();
          stopKeepaliveTimer();
        }
      }, 0);
    };

    const onWindowPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (isInsideEditorSurface(target)) return;
      restoreFocusOnWindowReturn = false;
      pointerDownOutside = true;
    };
    const onWindowPointerEnd = () => {
      if (!pointerDownOutside) return;
      pointerDownOutside = false;
      if (pendingBlurCommit) {
        scheduleBlurCommit();
      }
    };
    const onWindowFocus = () => {
      if (!restoreFocusOnWindowReturn || dismissed || view.isDestroyed) return;
      restoreFocusOnWindowReturn = false;
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement || host.contains(active)) {
        view.dom.focus({ preventScroll: true });
        view.focus();
      }
    };
    const attachActiveWindowListeners = () => {
      if (windowListenersAttached) return;
      windowListenersAttached = true;
      window.addEventListener("pointerdown", onWindowPointerDown, true);
      window.addEventListener("pointerup", onWindowPointerEnd, true);
      window.addEventListener("pointercancel", onWindowPointerEnd, true);
      window.addEventListener("blur", onWindowPointerEnd);
      window.addEventListener("focus", onWindowFocus);
    };
    const detachActiveWindowListeners = () => {
      if (!windowListenersAttached) return;
      windowListenersAttached = false;
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("pointerup", onWindowPointerEnd, true);
      window.removeEventListener("pointercancel", onWindowPointerEnd, true);
      window.removeEventListener("blur", onWindowPointerEnd);
      window.removeEventListener("focus", onWindowFocus);
    };
    const ensureKeepaliveTimer = () => {
      if (keepaliveTimer !== null || dismissed) return;
      keepaliveTimer = window.setInterval(() => {
        if (document.hidden) return;
        if (!dismissed && !view.isDestroyed && !isImeBusy() && (!isPersistentEdit() || view.hasFocus() || hasUserDocChange)) {
          emitDraft(true, true);
        }
      }, LIVE_BLOCK_KEEPALIVE_MS);
    };
    const stopKeepaliveTimer = () => {
      if (keepaliveTimer !== null) {
        window.clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
    };
    if (!isPersistentEdit() || propsRef.current.autoFocus !== false) {
      attachActiveWindowListeners();
    }

    const currentMarkdown = (targetView: EditorView = view) => editableMarkdownOf(targetView.state.doc);
    let stagedAppendAnchorMd: string | null = null;
    let lastSeenStagedAppend: string | null = null;

    const ensureStagedAppendAnchor = (targetView: EditorView = view) => {
      const nextAppend = propsRef.current.stagedAppendMarkdown || null;
      if (nextAppend !== lastSeenStagedAppend) {
        lastSeenStagedAppend = nextAppend;
        stagedAppendAnchorMd = nextAppend ? currentMarkdown(targetView) : null;
      }
    };

    const insertStagedAppendAtEnd = (targetView: EditorView, trailingText = ""): boolean => {
      const appendMd = propsRef.current.stagedAppendMarkdown;
      if (!appendMd || targetView.isDestroyed) return false;
      const baseMd = currentMarkdown(targetView).trimEnd();
      const combined = baseMd
        ? `${baseMd}\n\n${appendMd}${trailingText}`
        : `${appendMd}${trailingText}`;
      const nextDoc = buildInitialDoc(combined);
      const tr = targetView.state.tr.replaceWith(0, targetView.state.doc.content.size, nextDoc.content);
      tr.setSelection(Selection.atEnd(tr.doc));
      tr.setMeta("liveBlockSync", true);
      tr.setMeta("liveBlockExternal", true);
      targetView.dispatch(sealKernelTransaction(tr));
      hasUserDocChange = true;
      setDraftText(editableMarkdownOf(targetView.state.doc));
      setIsEmptyDoc(false);
      stagedAppendAnchorMd = null;
      lastSeenStagedAppend = null;
      propsRef.current.onStagedAppendConsumed?.();
      propsRef.current.onUserInputEngaged?.();
      return true;
    };

    const materializeStagedLeadInView = (targetView: EditorView = view): string | null => {
      const lead = propsRef.current.stagedLeadMarkdown;
      if (!lead || propsRef.current.mode !== "insert" || boundBlockId !== null) return null;
      if (!targetView.isDestroyed) {
        const leadDoc = buildInitialDoc(lead.trimEnd());
        if (leadDoc.content.size > 0) {
          const tr = targetView.state.tr.insert(0, leadDoc.content);
          tr.setMeta("liveBlockSync", true);
          tr.setMeta("liveBlockExternal", true);
          targetView.dispatch(sealKernelTransaction(tr));
          const updatedMd = editableMarkdownOf(targetView.state.doc);
          setDraftText(updatedMd);
          setIsEmptyDoc(updatedMd.trim().length === 0);
        }
      }
      propsRef.current.onStagedLeadConsumed?.();
      return lead;
    };

    const materializeLeadRef = propsRef.current.materializeLeadRef;
    if (materializeLeadRef) {
      materializeLeadRef.current = () => {
        if (dismissed || view.isDestroyed) return false;
        return materializeStagedLeadInView(view) !== null;
      };
    }

    const reportConfirmedDraft = (targetView: EditorView = view) => {
      if (
        dismissed
        || targetView.isDestroyed
        || propsRef.current.mode !== "insert"
        || boundBlockId !== null
        || committedOnce
        || isImeBusy(targetView)
        || !propsRef.current.onConfirmedDraftChange
      ) {
        return;
      }
      const rawMd = currentMarkdown(targetView).trim();
      if (!rawMd) {
        propsRef.current.onConfirmedDraftChange("");
        return;
      }
      const lead = propsRef.current.stagedLeadMarkdown ?? "";
      propsRef.current.onConfirmedDraftChange(lead ? `${lead}${rawMd}` : rawMd);
    };

    let earlyInsertedCount = 0;

    const seedEarlyInputRef = propsRef.current.seedEarlyInputRef;
    if (seedEarlyInputRef) {
      seedEarlyInputRef.current = (text: string, shouldFocus = false) => {
        if (dismissed || view.isDestroyed || !text) return;
        ensureStagedAppendAnchor(view);
        if (propsRef.current.stagedAppendMarkdown && insertStagedAppendAtEnd(view, text)) {
          if (shouldFocus) {
            view.dom.focus({ preventScroll: true });
            view.focus();
          }
          scheduleAutoCommit(view);
          return;
        }
        // Every early-input chunk came strictly BEFORE keystrokes typed directly into
        // ProseMirror, so insert at the advancing prefix cursor (`startPos + earlyInsertedCount`)
        // to preserve exact character order even across a 1-frame focus handoff.
        const startPos = Selection.atStart(view.state.doc).from;
        const endPos = Selection.atEnd(view.state.doc).from;
        const insertPos = Math.min(endPos, startPos + earlyInsertedCount);
        const wasAtEnd = view.state.selection.from >= endPos;
        const tr = view.state.tr.insertText(text, insertPos, insertPos);
        earlyInsertedCount += text.length;
        if (wasAtEnd || shouldFocus) {
          tr.setSelection(Selection.atEnd(tr.doc));
        }
        view.dispatch(sealKernelTransaction(tr));
        if (shouldFocus) {
          view.dom.focus({ preventScroll: true });
          view.focus();
        }
        reportConfirmedDraft(view);
        scheduleAutoCommit(view);
      };
    }

    const syncUiAfterIme = (activeView: EditorView) => {
      ensureStagedAppendAnchor(activeView);
      const pendingAppend = propsRef.current.stagedAppendMarkdown;
      if (pendingAppend && stagedAppendAnchorMd !== null) {
        const nowMd = currentMarkdown(activeView);
        if (nowMd.length > stagedAppendAnchorMd.length && nowMd.startsWith(stagedAppendAnchorMd)) {
          const added = nowMd.slice(stagedAppendAnchorMd.length);
          if (added.trim().length > 0) {
            const base = stagedAppendAnchorMd.trimEnd();
            const combined = base ? `${base}\n\n${pendingAppend}${added}` : `${pendingAppend}${added}`;
            const nextDoc = buildInitialDoc(combined);
            const tr = activeView.state.tr.replaceWith(0, activeView.state.doc.content.size, nextDoc.content);
            tr.setSelection(Selection.atEnd(tr.doc));
            tr.setMeta("liveBlockSync", true);
            tr.setMeta("liveBlockExternal", true);
            activeView.dispatch(sealKernelTransaction(tr));
            hasUserDocChange = true;
            setDraftText(editableMarkdownOf(activeView.state.doc));
            setIsEmptyDoc(false);
            stagedAppendAnchorMd = null;
            lastSeenStagedAppend = null;
            propsRef.current.onStagedAppendConsumed?.();
          }
        }
      }
      if (deferredCommitAfterIme) {
        const deferred = deferredCommitAfterIme;
        deferredCommitAfterIme = null;
        const committed = commitIfDirty(deferred.reason, deferred.closeAfter);
        if (committed && deferred.closeAfter) return;
      }
      if (pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
        scheduleCrdtAttach();
      }
      if (propsRef.current.completion?.enabled || hasMentionTokenRef.current) {
        decorationInputsRef.current = latestDecorationInputsRef.current;
        activeView.setProps({});
      }
      updateMentionMenu(activeView);
      syncSelectionBarRef.current(activeView);
      emitDraft(true, false, activeView);
      reportConfirmedDraft(activeView);
      scheduleAutoCommit(activeView);
    };
    const imeGuard = createDocumentImeGuard({
      getView: () => viewRef.current,
      onEnterComposition: () => {
        if (propsRef.current.completion?.enabled) {
          completionRef.current.dismissLaunchContinuation();
        }
        clearEditTimers();
        ensureStagedAppendAnchor(view);
        propsRef.current.onUserInputEngaged?.();
      },
      onBareImeKey: () => {
        writeLoop.cancelTimers();
        if (crdtAttachTimer !== null) {
          window.clearTimeout(crdtAttachTimer);
          crdtAttachTimer = null;
        }
      },
      onBareImeKeySettled: (activeView) => {
        if (dismissed) return;
        crdtSession?.flushPendingIfReady();
        syncUiAfterIme(activeView);
      },
      onSettled: (activeView, deferredMetas) => {
        if (dismissed) return;
        crdtSession?.flushPendingIfReady();
        if (deferredMetas.length > 0) {
          dispatchDeferredImeMetas(activeView, deferredMetas);
        }
        syncUiAfterIme(activeView);
      },
    });
    imeGuardRef.current = imeGuard;
    let tcbDomEnvelope: DomEnvelopeController | null = null;
    const isImeBusy = (targetView: EditorView = view): boolean => {
      const tcbPhase = tcbDomEnvelope?.getImeState().core.phase;
      return (
        imeGuard.isBusy(targetView)
        || tcbPhase === "composing"
        || tcbPhase === "uncertain_candidate"
      );
    };
    const isAnyCompletionOpen = () => Boolean(
      (propsRef.current.completion?.enabled && (completionRef.current.isCompletionOpen || completionRef.current.isCompletionLoading))
      || mentionOpenRef.current,
    );

    const emitDraft = (active: boolean, immediate = false, targetView: EditorView = view, selectionOnly = false) => {
      const p = propsRef.current;
      if (p.suppressChannelPresence) return;
      const sendNow = () => {
        broadcastTimer = null;
        if (targetView.isDestroyed) return;
        if (active) emittedActiveDraft = true;
        lastBroadcastAt = Date.now();
        const { from, to, head } = targetView.state.selection;
        sendDraftRef.current(buildDraftPayload(p, targetView.state.doc, from, to, head, active));
      };
      if (!active || immediate) {
        if (broadcastTimer !== null) {
          window.clearTimeout(broadcastTimer);
          broadcastTimer = null;
        }
        sendNow();
        return;
      }
      const throttleMs = selectionOnly ? LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS : LIVE_BLOCK_BROADCAST_THROTTLE_MS;
      const elapsed = Date.now() - lastBroadcastAt;
      if (elapsed >= throttleMs) {
        sendNow();
      } else if (broadcastTimer === null) {
        broadcastTimer = window.setTimeout(sendNow, throttleMs - elapsed);
      }
    };

    const buildCommitPayload = (
      rawMd: string,
      reason: LiveBlockCommitMeta["reason"],
      attachments: readonly ChannelAttachment[],
      notifyAgents = true,
      keepOpen = false,
    ) => {
      const trimmed = rawMd.trim();
      const sent = trimmed ? composerSendDraft(picksRef.current, trimmed) : { body: "", selections: [] };
      const meta: LiveBlockCommitMeta = {
        reason,
        notifyAgents,
        ...(keepOpen ? { keepOpen } : {}),
        ...(sent.selections.length > 0 ? { selections: sent.selections } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
      };
      return { body: sent.body, meta };
    };

    const isZeroAgentChannel = (): boolean => {
      const live = liveChannelRef.current;
      if (live) return channelPresenceInstances(live.presence).length === 0;
      return Boolean(propsRef.current.startsConversation);
    };

    const scheduleAutoSummonSettle = () => {
      if (!pendingAutoSummonSettle || dismissed || !isZeroAgentChannel()) return;
      writeLoop.scheduleSettle(LIVE_BLOCK_AUTO_SUMMON_SETTLE_MS, () => {
        if (!pendingAutoSummonSettle || !canAutoCommitNow("auto_summon")) return;
        commitIfDirty("pause", false, true);
      });
    };

    const scheduleEditNotifySettle = () => {
      if (!pendingEditNotifySettle || dismissed || propsRef.current.mode !== "edit") return;
      writeLoop.scheduleSettle(LIVE_BLOCK_EDIT_NOTIFY_SETTLE_MS, () => {
        if (!pendingEditNotifySettle || dismissed) return;
        if (!canAutoCommitNow("edit_notify")) {
          if (isImeBusy() || writeLoop.isInFlight()) scheduleEditNotifySettle();
          return;
        }
        commitIfDirty("pause", false, false, true);
      });
    };

    const buildAttachmentPlaceMap = (
      newAttachments: readonly ChannelAttachment[],
    ): { readonly totalCount: number; readonly placeById: Map<string, number> } => {
      const placeById = new Map<string, number>();
      const existing = propsRef.current.existingAttachments ?? [];
      let totalCount = existing.length;
      for (let i = 0; i < existing.length; i += 1) {
        const id = existing[i]?.id;
        if (id && !placeById.has(id)) placeById.set(id, i + 1);
      }
      for (const [place, item] of committedAttachmentsByPlaceRef.current) {
        if (place > totalCount) totalCount = place;
        if (item.id && !placeById.has(item.id)) placeById.set(item.id, place);
      }
      for (const item of newAttachments) {
        if (!item.id || placeById.has(item.id)) continue;
        totalCount += 1;
        placeById.set(item.id, totalCount);
      }
      return { totalCount, placeById };
    };

    const normalizeAttachmentRefs = (markdown: string, newAttachments: readonly ChannelAttachment[]): string => {
      if (!markdown.includes("](attachment:")) return markdown;
      const { totalCount, placeById } = buildAttachmentPlaceMap(newAttachments);
      if (totalCount === 0) return markdown;
      return sentPictures(
        { body: markdown, selections: [] },
        (ref) => {
          if (/^[1-9][0-9]*$/u.test(ref)) {
            const idx = Number(ref);
            return idx >= 1 && idx <= totalCount ? idx : undefined;
          }
          return placeById.get(ref);
        },
      ).body;
    };

    const rewriteInlineAttachmentRefsInDoc = (placeById: ReadonlyMap<string, number>) => {
      if (view.isDestroyed || placeById.size === 0) return;
      const updates: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
      view.state.doc.descendants((node, pos) => {
        if (node.type.name !== "image") return true;
        const refId = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
        if (!refId || /^[1-9][0-9]*$/u.test(refId)) return true;
        const place = placeById.get(refId);
        if (place === undefined) return true;
        updates.push({
          pos,
          attrs: {
            ...node.attrs,
            src: `attachment:${place}`,
          },
        });
        return true;
      });
      if (updates.length === 0) return;
      const tr = view.state.tr;
      for (const update of updates) {
        tr.setNodeMarkup(update.pos, undefined, update.attrs);
      }
      tr.setMeta("liveBlockSync", true);
      tr.setMeta("liveBlockAttachmentRewrite", true);
      view.dispatch(sealKernelTransaction(tr));
    };

    const releaseBoundOwnership = () => {
      if (propsRef.current.mode === "insert" && boundBlockId) {
        const released = boundBlockId;
        boundBlockId = null;
        setBoundBlockIdState(null);
        if (!view.isDestroyed) {
          view.dom.setAttribute("data-live-block-editor", propsRef.current.mode);
          if (propsRef.current.blockId) {
            view.dom.setAttribute("data-live-block-id", propsRef.current.blockId);
          } else {
            view.dom.removeAttribute("data-live-block-id");
          }
        }
        propsRef.current.onReleaseBoundBlock?.(released);
      }
    };


    let detachCrdtIfIdle: () => void = () => {};
    let ensureCrdtSession: () => void = () => {};
    let pointerDownActive = false;
    let pendingUnfocusedCellClick: { readonly left: number; readonly top: number; readonly cell: HTMLElement } | null = null;

    const settlePersistentIdle = (blurView = false) => {
      clearTimers();
      emitDraft(false, true);
      if (blurView && !view.isDestroyed && view.hasFocus()) {
        view.dom.blur();
      }
      detachCrdtIfIdle();
    };

    const dismissAndClose = () => {
      if (isPersistentEdit()) {
        settlePersistentIdle(true);
        return;
      }
      dismissed = true;
      writeLoop.stop();
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
      propsRef.current.onCancel();
    };

    const recordCommittedAttachments = (
      boundAttachments: readonly ChannelAttachment[],
      placeById: ReadonlyMap<string, number> | null,
      clearEditorBuffer: boolean,
    ) => {
      const committedIds = new Set(boundAttachments.map((item) => item.id));
      for (const id of committedIds) committedAttachmentIds.add(id);
      if (placeById && boundAttachments.length > 0) {
        for (const item of boundAttachments) {
          const place = placeById.get(item.id);
          if (place !== undefined) {
            committedAttachmentsByPlaceRef.current.set(place, item);
          }
        }
        rewriteInlineAttachmentRefsInDoc(placeById);
        landBaseline(normalizeAttachmentRefs(baselineMarkdown, boundAttachments));
      }
      if (clearEditorBuffer && boundAttachments.length > 0) {
        const nextAttached = attachedFilesRef.current.filter((item) => !committedIds.has(item.id));
        attachedFilesRef.current = nextAttached;
        setAttachedFiles(nextAttached);
      }
    };

    const canonicalizeReferenceBindingsInDoc = (): string => {
      const currentMd = currentMarkdown();
      const planned = planReferenceBindingRewrites(currentMd, picksRef.current);
      if (planned.rewritesDescending.length === 0) return currentMd;
      const tr = view.state.tr;
      for (const rewrite of planned.rewritesDescending) {
        const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.start, currentMd);
        const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.end, currentMd);
        tr.insertText(rewrite.reference, pmFrom, pmTo);
      }
      tr.setMeta("liveBlockSync", true);
      view.dispatch(sealKernelTransaction(tr));
      updatePicks(planned.nextDraft);
      return currentMarkdown();
    };

    const clearCommittedAgentPicks = () => {
      const current = picksRef.current;
      if (!current?.bindings.some(isAgentBinding)) return;
      const remaining = current.bindings.filter((binding) => !isAgentBinding(binding));
      updatePicks(remaining.length > 0 ? { body: current.body, bindings: remaining } : undefined);
    };

    let openingCommitNeedsRetry = false;
    const rollbackFailedCommit = (
      error: unknown,
      prevBaseline: string,
      prevDirty: boolean,
      restoreAttachments?: readonly ChannelAttachment[],
      restorePicks?: ComposerInvocationDraft,
      prevLocalLandedAt?: string,
    ) => {
      if (propsRef.current.mode === "insert" && !boundBlockId) committedOnce = false;
      writeLoop.clearQueued();
      localLandedAtRef.current = prevLocalLandedAt;
      setLocalLandedAt(prevLocalLandedAt);
      landBaseline(prevBaseline);
      hasUserDocChange = prevDirty || true;
      dismissed = false;
      if (restoreAttachments && restoreAttachments.length > 0) setAttachedFiles([...restoreAttachments]);
      if (restorePicks) updatePicks(restorePicks);
      setCommitError(userErrorMessage(error, "That didn't work"));
      if (!view.isDestroyed) {
        if (canPublishDraft()) propsRef.current.onBodyChange?.(currentMarkdown());
        emitDraft(true, true);
        view.focus();
      }
    };

    const executeCommitRequest = (request: LiveBlockCommitRequest): boolean | Promise<void> => {
      const { reason, settleAutoSummon = false, settleEditNotify = false } = request;
      // First reconcile the immutable opening send, then land any later typing
      // as an edit to its block. Closing here would drop that later typing.
      const persistentEdit = isPersistentEdit();
      const closeAfter = request.closeAfter && !openingCommitNeedsRetry && !persistentEdit;
      const shouldSettlePersistentAfter = request.closeAfter && persistentEdit;
      if (dismissed || uploadingCountRef.current > 0 || view.isDestroyed) return false;
      if (openingCommitNeedsRetry && reason !== "shortcut") return false;
      const isBoundInsert = propsRef.current.mode === "insert" && boundBlockId !== null;
      const rawMd = currentMarkdown();
      const allAttachments = attachedFilesRef.current;
      const attachments = isBoundInsert
        ? allAttachments.filter((item) => !committedAttachmentIds.has(item.id))
        : allAttachments;
      const remainingExistingFileAttachments = (propsRef.current.existingAttachments ?? [])
        .filter((item) => detectLiveMediaKind(item) === "file")
        .length;
      const canDeleteEmpty = Boolean(
        (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
        || (isBoundInsert && propsRef.current.onDeleteBoundBlock),
      );
      const zeroAgentChannel = isZeroAgentChannel();

      const decision = planLiveBlockCommit({
        mode: propsRef.current.mode,
        isBoundInsert,
        committedOnce,
        reason,
        closeAfter,
        settleAutoSummon,
        settleEditNotify,
        rawMd,
        baselineMarkdown,
        landedMarkdown: landedMarkdown(),
        hasUserDocChange,
        initialDirty: Boolean(propsRef.current.initialDirty),
        allowUnchangedShortcutCommit: propsRef.current.allowUnchangedShortcutCommit,
        totalAttachmentCount: allAttachments.length + remainingExistingFileAttachments,
        pendingAttachmentCount: attachments.length,
        pendingAutoSummonSettle,
        pendingEditNotifySettle,
        isZeroAgentChannel: zeroAgentChannel,
        isAutoSummonCandidate: isAutoSummonCandidateBody(rawMd),
        canDeleteEmpty,
        startsConversation: Boolean(propsRef.current.startsConversation),
      });

      if (decision.kind === "reject_incomplete") {
        setCommitError(decision.errorMessage);
        return false;
      }
      if (decision.kind === "noop" || decision.kind === "hold") {
        if (decision.shouldDismiss) dismissAndClose();
        return false;
      }
      if (decision.kind === "delete_empty") {
        const flushReason = reason === "keepup" ? "pause" : reason;
        if (isCrdtActive() && propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock) {
          const deleteFlush = crdtSession!.flushDelete(flushReason);
          if (deleteFlush) {
            flushedBeforeDestroy = true;
            skipParkOnUnmount = true;
            dismissed = true;
            writeLoop.stop();
            clearTimers();
            emitDraft(false, true);
            releaseBoundOwnership();
            void propsRef.current.onDeleteEmptyBlock({
              crdtFlushed: true,
              settled: deleteFlush.settled,
              commandId: deleteFlush.commandId,
              ...(deleteFlush.expectedEntityVersion !== undefined
                ? { expectedEntityVersion: deleteFlush.expectedEntityVersion }
                : {}),
            });
            return true;
          }
        }
        const activeBoundId = isBoundInsert ? boundBlockId : null;
        skipParkOnUnmount = true;
        dismissed = true;
        writeLoop.stop();
        clearTimers();
        emitDraft(false, true);
        releaseBoundOwnership();
        if (activeBoundId && propsRef.current.onDeleteBoundBlock) {
          void propsRef.current.onDeleteBoundBlock(activeBoundId);
          return true;
        }
        if (propsRef.current.onDeleteEmptyBlock) {
          void propsRef.current.onDeleteEmptyBlock({ crdtFlushed: false });
          return true;
        }
        propsRef.current.onCancel();
        return true;
      }

      const {
        body: md,
        holdsCommands,
        shouldCloseAfter,
        landsInPlace,
        suppressAutoSummon,
        deferAutoSummon,
        deferEditNotify,
        notifyAgents,
        hasPendingShortcutCommands,
        settleFlush,
      } = decision;
      pendingAutoSummonSettle = decision.nextPendingAutoSummonSettle;
      pendingEditNotifySettle = decision.nextPendingEditNotifySettle;
      if (reason === "shortcut" && propsRef.current.completion?.enabled) {
        completionRef.current.dismissCompletion();
      }

      const prevLocalLandedAt = localLandedAtRef.current;
      const recordCommandLanding = (landedBody: string) => {
        if (!notifyAgents || holdsCommands) return;
        if (!hasPendingShortcutCommands && !/[@＠]/u.test(landedBody)) return;
        const landedAt = new Date().toISOString();
        localLandedAtRef.current = landedAt;
        setLocalLandedAt(landedAt);
      };

      // Single-writer per-block Y.Doc CRDT flush path: once CRDT is active, ALL edits
      // (prose, #channel/[[page]] references, attachments, and @agent selections) flow
      // strictly through Y.Doc + FLUSH — never a racing HTTP body PATCH.
      const hasExplicitSelections = !holdsCommands && Boolean(picksRef.current?.bindings.some(isAgentBinding));
      const hasReferenceBindings = Boolean(picksRef.current?.bindings.some((binding) => !isAgentBinding(binding)));
      const selectionSpaceId = propsRef.current.completion?.space?.id ?? propsRef.current.completion?.channel?.spaceId;
      const canAttachViaCrdt = attachments.length === 0 || Boolean(propsRef.current.crdtSession?.onAttachAttachments);
      if (isCrdtActive() && canAttachViaCrdt && (!hasExplicitSelections || Boolean(selectionSpaceId))) {
        if (!hasUserDocChange && !hasPendingShortcutCommands && !settleFlush && attachments.length === 0) {
          if (shouldCloseAfter || shouldSettlePersistentAfter) dismissAndClose();
          return false;
        }
        const flushReason = reason === "keepup" ? "pause" : reason;
        let flushMd = md;
        if (hasReferenceBindings) {
          const canonicalDocMd = canonicalizeReferenceBindingsInDoc();
          const refreshedPlan = resolveBlockFlushPlan(reason, landedMarkdown(), canonicalDocMd);
          flushMd = refreshedPlan.action === "commit" ? refreshedPlan.body : canonicalDocMd;
        }
        const finalizeCrdtFlush = (committedBody: string, meta: LiveBlockCommitMeta) => {
          if (!holdsCommands) clearCommittedAgentPicks();
          if (shouldCloseAfter) {
            flushedBeforeDestroy = true;
            dismissed = true;
            writeLoop.stop();
            clearTimers();
            emitDraft(false, true);
            return propsRef.current.onCommit(committedBody, { ...meta, crdtFlushed: true });
          }
          if (shouldSettlePersistentAfter) {
            clearTimers();
            emitDraft(false, true);
            const result = propsRef.current.onCommit(committedBody, { ...meta, crdtFlushed: true, keepOpen: true });
            void Promise.resolve(result).finally(() => {
              if (!view.isDestroyed && !view.hasFocus() && !hasUserDocChange) detachCrdtIfIdle();
            });
            return result;
          }
          // Notify parent row immediately on pause/keepup/unmount CRDT flushes so Read mode
          // holds the flushed body even if the user clicks away before Hub's `committed` notice
          // arrives (preventing a flash or apparent loss back to the previous PG snapshot).
          propsRef.current.onCommit(committedBody, { ...meta, crdtFlushed: true, keepOpen: true });
          if (deferAutoSummon) scheduleAutoSummonSettle();
          else if (deferEditNotify) scheduleEditNotifySettle();
          return undefined;
        };
        if (attachments.length === 0 && !hasExplicitSelections) {
          const sent = crdtSession!.flush({
            notifyAgents,
            reason: flushReason,
          });
          if (sent) {
            recordCommandLanding(flushMd);
            landBaseline(flushMd);
            hasUserDocChange = holdsCommands;
            setCommitError(null);
            const { body, meta } = buildCommitPayload(flushMd, reason, attachments, notifyAgents, landsInPlace);
            void finalizeCrdtFlush(body, meta);
            return true;
          }
        } else {
          const prevBaseline = baselineMarkdown;
          const prevDirty = hasUserDocChange;
          const prevPicks = picksRef.current;
          const attachmentPlaceMap = attachments.length > 0 ? buildAttachmentPlaceMap(attachments).placeById : null;
          const { body: builtBody, meta } = buildCommitPayload(flushMd, reason, attachments, notifyAgents, landsInPlace);
          const wireBody = attachments.length > 0 ? normalizeAttachmentRefs(builtBody, attachments) : builtBody;
          const selectedTargets = meta.selections ?? [];
          recordCommandLanding(flushMd);
          landBaseline(flushMd);
          hasUserDocChange = holdsCommands;
          setCommitError(null);
          return (async () => {
            try {
              if (attachments.length > 0) {
                await propsRef.current.crdtSession!.onAttachAttachments!(attachments);
                recordCommittedAttachments(
                  attachments,
                  attachmentPlaceMap,
                  liveMediaShouldClearEditorBuffer(shouldCloseAfter, true),
                );
              }
              const invocationSelections = hasExplicitSelections && selectionSpaceId && selectedTargets.length > 0
                ? await invocationSelectionsEnvelope(wireBody, selectedTargets, selectionSpaceId)
                : undefined;
              if (!dismissed && isCrdtActive()) {
                const sent = crdtSession!.flush({
                  notifyAgents,
                  reason: flushReason,
                  ...(invocationSelections !== undefined ? { invocationSelections } : {}),
                });
                if (sent) {
                  await finalizeCrdtFlush(wireBody, meta);
                  return;
                }
              }
              if (view.isDestroyed) return;
              // XMATRIX-WEB-1F / WEB-1E: a dropped live CRDT socket while uploading attachments
              // or preparing selections is a retryable connection problem, not a client defect.
              throw new UserFacingProblem("The live editing connection dropped before saving. Try again.", true);
            } catch (error: unknown) {
              rollbackFailedCommit(error, prevBaseline, prevDirty, undefined, prevPicks, prevLocalLandedAt);
            }
          })();
        }
      }

      const prevBaseline = baselineMarkdown;
      const prevDirty = hasUserDocChange;
      const prevPicks = picksRef.current;
      const httpBaseBody = lastConfirmedServerBody;
      let consumedStagedLead: string | null = null;
      if (propsRef.current.mode === "insert" && !isBoundInsert && propsRef.current.stagedLeadMarkdown) {
        consumedStagedLead = materializeStagedLeadInView(view);
      }
      const effectiveMd = consumedStagedLead ? `${consumedStagedLead}${md}` : md;
      if (propsRef.current.mode === "edit") {
        hasReceivedPostCommitSync = false;
      }
      if (propsRef.current.mode === "insert" && !isBoundInsert) committedOnce = true;
      recordCommandLanding(effectiveMd);
      landBaseline(effectiveMd);
      hasUserDocChange = holdsCommands;
      setCommitError(null);
      if (shouldCloseAfter) {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
      }
      const rawBuilt = buildCommitPayload(md, reason, attachments, notifyAgents, landsInPlace);
      const builtBody = consumedStagedLead ? `${consumedStagedLead}${rawBuilt.body}` : rawBuilt.body;
      const meta: LiveBlockCommitMeta = consumedStagedLead && rawBuilt.meta.selections?.length
        ? {
            ...rawBuilt.meta,
            selections: rawBuilt.meta.selections.map((sel) => ({
              ...sel,
              start: sel.start + consumedStagedLead!.length,
              end: sel.end + consumedStagedLead!.length,
            })),
          }
        : rawBuilt.meta;
      const attachmentPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert) && attachments.length > 0
        ? buildAttachmentPlaceMap(attachments).placeById
        : null;
      const wireBody = isBoundInsert || propsRef.current.mode === "edit"
        ? normalizeAttachmentRefs(builtBody, attachments)
        : builtBody;
      const effectiveMeta: LiveBlockCommitMeta = {
        ...meta,
        ...(shouldSettlePersistentAfter ? { keepOpen: true } : {}),
        ...((deferAutoSummon || suppressAutoSummon) && !isBoundInsert && propsRef.current.mode === "insert" ? { launch: false } : {}),
      };
      const commitMeta: LiveBlockCommitMeta =
        propsRef.current.mode === "edit" || isBoundInsert
          ? {
              ...effectiveMeta,
              baseBody: httpBaseBody,
              ...(notifyAgents && lastNotifiedServerBody !== wireBody
                ? { diffPreviousBody: lastNotifiedServerBody }
                : {}),
            }
          : effectiveMeta;
      const committedIds = new Set(attachments.map((item) => item.id));
      // Z3-proved media buffer invariant: NEVER clear `attachedFiles` while the
      // editor stays mounted during channel-create / POST / bound edit PATCH.
      if (attachments.length > 0 && liveMediaShouldClearEditorBuffer(shouldCloseAfter, false)) {
        setAttachedFiles((prev) => prev.filter((item) => !committedIds.has(item.id)));
      }
      const activeBoundId = isBoundInsert ? boundBlockId : null;
      const commitPromise = activeBoundId && propsRef.current.onEditBoundBlock
        ? Promise.resolve(propsRef.current.onEditBoundBlock(activeBoundId, wireBody, commitMeta)).then((res) => res ?? activeBoundId)
        : Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta));
      if (shouldCloseAfter && activeBoundId) {
        releaseBoundOwnership();
        propsRef.current.onCancel();
      }
      return (async () => {
        try {
          const receipt = await commitPromise;
          const opening = receipt && typeof receipt === "object" ? receipt : null;
          const isOpeningReplayReceipt = Boolean(opening && propsRef.current.mode === "insert" && !isBoundInsert);
          const committedId = opening?.blockId ?? receipt;
          if (isOpeningReplayReceipt && opening) {
            landBaseline(opening.body);
            openingCommitNeedsRetry = false;
          }
          if (typeof committedId === "string" && committedId.length > 0) {
            latestResolvedBlockId = committedId;
          }
          preHttpCommitServerBody = httpBaseBody;
          lastConfirmedServerBody = normalizeAttachmentRefs(
            isOpeningReplayReceipt && opening ? opening.body : wireBody,
            isOpeningReplayReceipt && opening?.attachments ? opening.attachments : attachments,
          );
          if (notifyAgents) {
            lastNotifiedServerBody = lastConfirmedServerBody;
          }
          recordCommittedAttachments(
            opening?.attachments ?? attachments,
            (propsRef.current.mode === "edit" || isBoundInsert) ? attachmentPlaceMap : null,
            propsRef.current.mode === "edit" && liveMediaShouldClearEditorBuffer(shouldCloseAfter, true),
          );
          if (deferAutoSummon && !shouldCloseAfter) {
            scheduleAutoSummonSettle();
          } else if (deferEditNotify && !shouldCloseAfter) {
            scheduleEditNotifySettle();
          }
          if (propsRef.current.mode === "edit") {
            hasLocalHttpCommit = true;
            hasReceivedPostCommitSync = false;
          }
          if (!holdsCommands && (!opening || currentMarkdown().trim() === opening.body.trim())) {
            clearCommittedAgentPicks();
          }
          if (activeBoundId) return;
          const hasBlockId = typeof committedId === "string" && committedId.length > 0 && !view.isDestroyed;
          const queuedCloseClean = writeLoop.hasQueuedClose()
            && currentMarkdown().trim() === (opening?.body ?? builtBody).trim();
          const resolvedAction = liveInsertCommitResolvedAction({
            isInsert: propsRef.current.mode === "insert",
            closeAfter: shouldCloseAfter,
            dismissed,
            queuedCloseAfter: queuedCloseClean,
            hasBlockId,
            hasBindHandler: Boolean(propsRef.current.onEditBoundBlock),
          });
          if (resolvedAction === "bind_in_place" && hasBlockId) {
            boundBlockId = committedId;
            setBoundBlockIdState(committedId);
            syncLandedDraft();
            if (!view.isDestroyed) {
              view.dom.setAttribute("data-live-block-editor", "edit");
              view.dom.setAttribute("data-live-block-id", committedId);
            }
            propsRef.current.onBindBlock?.(committedId);
          } else if (resolvedAction === "dismiss") {
            dismissAndClose();
          }
        } catch (error: unknown) {
          if (propsRef.current.startsConversation && !shouldCloseAfter && !boundBlockId) {
            openingCommitNeedsRetry = true;
          }
          rollbackFailedCommit(error, prevBaseline, prevDirty, attachments, prevPicks, prevLocalLandedAt);
        }
      })();
    };

    const flushUnmountSnapshot = (
      targetBlockId: string,
      snapshot: {
        readonly markdown: string;
        readonly attachments: readonly ChannelAttachment[];
        readonly picks: ComposerInvocationDraft | undefined;
        readonly pendingNotifySettle: boolean;
      },
    ) => {
      const remainingAttachments = snapshot.attachments.filter((item) => !committedAttachmentIds.has(item.id));
      const trimmedSnapshot = snapshot.markdown.trim();
      if (!trimmedSnapshot && remainingAttachments.length === 0) return;
      const needsSettleNotify = snapshot.pendingNotifySettle || pendingEditNotifySettle || pendingAutoSummonSettle;
      if (!needsSettleNotify && trimmedSnapshot === baselineMarkdown.trim() && remainingAttachments.length === 0) return;
      const landed = landedMarkdown();
      if (liveBlockPauseLanding("edit", landed, snapshot.markdown) === null) return;
      const plan = resolveBlockFlushPlan("blur", landed, snapshot.markdown);
      if (plan.action !== "commit") return;
      if (!needsSettleNotify && plan.holdsCommands && remainingAttachments.length === 0 && plan.body.trim() === baselineMarkdown.trim()) {
        return;
      }
      const sent = plan.body.trim()
        ? composerSendDraft(snapshot.picks, plan.body.trim())
        : { body: "", selections: [] };
      const wireBody = normalizeAttachmentRefs(sent.body, remainingAttachments);
      if (!wireBody.trim() && remainingAttachments.length === 0) return;
      const notifyAgents = !plan.diff.hasIncomplete && !plan.holdsCommands;
      const commitMeta: LiveBlockCommitMeta = {
        reason: "blur",
        notifyAgents,
        baseBody: lastConfirmedServerBody,
        ...(notifyAgents && lastNotifiedServerBody !== wireBody ? { diffPreviousBody: lastNotifiedServerBody } : {}),
        ...(sent.selections.length > 0 ? { selections: sent.selections } : {}),
        ...(remainingAttachments.length > 0 ? { attachments: remainingAttachments } : {}),
      };
      if (propsRef.current.mode === "insert" && propsRef.current.onEditBoundBlock) {
        void Promise.resolve(propsRef.current.onEditBoundBlock(targetBlockId, wireBody, commitMeta)).catch(() => {
          /* best-effort unmount follow-up for in-flight insert */
        });
      } else if (propsRef.current.mode === "edit") {
        void Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta)).catch(() => {
          /* best-effort unmount follow-up for in-flight edit */
        });
      }
    };

    const reconcilePostCommit = () => {
      const docDiverged = !view.isDestroyed && currentMarkdown().trim() !== baselineMarkdown.trim();
      const hasUnsentAttachments = boundBlockId !== null
        ? attachedFilesRef.current.some((item) => !committedAttachmentIds.has(item.id))
        : attachedFilesRef.current.length > 0;
      const targetBlockId = boundBlockId ?? latestResolvedBlockId;
      const hasBoundOrEditTarget = Boolean(
        targetBlockId && (propsRef.current.mode === "edit" || propsRef.current.onEditBoundBlock),
      );
      const action = liveInsertPostCommitAction({
        dismissed,
        hasQueuedCommit: writeLoop.hasQueued(),
        hasUnmountSnapshot: unmountFlushSnapshot !== null,
        docDiverged,
        hasUnsentAttachments,
        hasBoundOrEditTarget,
      });
      if (action === "schedule_auto_commit") {
        if (docDiverged) hasUserDocChange = true;
        if (!openingCommitNeedsRetry) scheduleAutoCommit();
      } else if (action === "flush_unmount_snapshot" && unmountFlushSnapshot && targetBlockId) {
        const snapshot = unmountFlushSnapshot;
        unmountFlushSnapshot = null;
        flushUnmountSnapshot(targetBlockId, snapshot);
      }
      if (!dismissed && pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
        scheduleCrdtAttach();
      }
      if (isPersistentEdit() && !view.isDestroyed && !view.hasFocus() && !hasUserDocChange && !writeLoop.isInFlight()) {
        detachCrdtIfIdle();
      }
    };

    const writeLoop = createLiveBlockWriteLoop({
      execute: executeCommitRequest,
      onQueuedShortcut: () => {
        if (propsRef.current.completion?.enabled) {
          completionRef.current.dismissCompletion();
        }
      },
      onIdle: reconcilePostCommit,
      onSettled: reconcilePostCommit,
    });

    const commitIfDirty = (
      reason: LiveBlockCommitMeta["reason"],
      closeAfter: boolean,
      settleAutoSummon = false,
      settleEditNotify = false,
    ): boolean => {
      if (dismissed || uploadingCountRef.current > 0) return false;
      // Never flush uncommitted IME pinyin/pre-edit text to PostgreSQL or wake Agents.
      // Auto-commit pause/keepup ticks are simply skipped (re-scheduled after compositionend);
      // explicit blur/shortcut/navigate commits defer until ProseMirror finishes settling.
      if (isImeBusy()) {
        if (reason !== "pause" && reason !== "keepup") {
          deferredCommitAfterIme = {
            reason,
            closeAfter: closeAfter || Boolean(deferredCommitAfterIme?.closeAfter),
          };
        }
        return false;
      }
      return writeLoop.submit({
        reason,
        closeAfter,
        ...(settleAutoSummon ? { settleAutoSummon: true } : {}),
        ...(settleEditNotify ? { settleEditNotify: true } : {}),
        ...(reason === "shortcut" ? { shortcutBody: currentMarkdown().trim() } : {}),
      });
    };

    const canAutoCommitNow = (
      settleMode: "none" | "auto_summon" | "edit_notify" = "none",
      targetView: EditorView = view,
    ): boolean => {
      if (
        dismissed
        || writeLoop.isInFlight()
        || isImeBusy(targetView)
        || isAnyCompletionOpen()
        || uploadingCountRef.current > 0
        || isAttachmentPickerActive()
      ) {
        return false;
      }
      const raw = currentMarkdown(targetView);
      if (settleMode === "auto_summon") {
        const plan = resolveBlockFlushPlan("pause", landedMarkdown(), raw);
        return plan.action === "commit" && plan.allowAutoSummon;
      }
      if (settleMode === "edit_notify") {
        const plan = resolveBlockFlushPlan("pause", landedMarkdown(), raw);
        return plan.action === "commit" && !plan.diff.hasIncomplete && !plan.holdsCommands;
      }
      return (
        !shouldBufferLiveBlockAutoCommit("edit", landedMarkdown(), raw)
        // A fresh insert closes when it lands on a pause, so it never lands without its commands.
        && (propsRef.current.mode === "edit" || boundBlockId !== null || propsRef.current.onEditBoundBlock !== undefined
          || liveBlockPauseLanding("edit", "", raw) === raw)
      );
    };

    const scheduleAutoCommit = (_targetView: EditorView = view) => {
      if (propsRef.current.autoCommitMs === 0) {
        writeLoop.cancelTimers();
        return;
      }
      if (openingCommitNeedsRetry) return;
      const unsentCount = boundBlockId !== null
        ? attachedFilesRef.current.filter((item) => !committedAttachmentIds.has(item.id)).length
        : attachedFilesRef.current.length;
      if (!hasUserDocChange && unsentCount === 0) return;
      writeLoop.cancelTimers();
      const delay = propsRef.current.autoCommitMs ?? LIVE_BLOCK_AUTOCOMMIT_MS;
      writeLoop.scheduleDebounce(delay, () => {
        if (!canAutoCommitNow()) return;
        const closeAfter = propsRef.current.mode === "insert" && !propsRef.current.onEditBoundBlock;
        commitIfDirty("pause", closeAfter);
      });
    };
    resumeAutoCommitRef.current = () => scheduleAutoCommit();

    const cancelAndRevertIfBuffered = () => {
      const effectiveBaseline = propsRef.current.mode === "edit" ? baselineMarkdown : "";
      if (
        hasUserDocChange
        && !view.isDestroyed
        && shouldBufferCollaborationDeclarationEdit(effectiveBaseline, currentMarkdown())
      ) {
        const baselineDoc = buildInitialDoc(effectiveBaseline);
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, baselineDoc.content);
        tr.setMeta("liveBlockExternal", true);
        tr.setMeta("liveBlockSync", true);
        view.dispatch(sealKernelTransaction(tr));
        hasUserDocChange = false;
        setDraftText(effectiveBaseline);
      }
      setCommitError(null);
      dismissAndClose();
    };

    // Esc drops what has not landed of the commands only: an edited command goes
    // back to its landed text, a new one goes away, and the prose stays.
    const dropPendingCommands = (): boolean => {
      if (view.isDestroyed) return false;
      const current = currentMarkdown();
      const landing = landedCommandProjection(landedMarkdown(), current);
      if (landing === null) return false;
      if (landing !== current) {
        const landingDoc = buildInitialDoc(landing);
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, landingDoc.content);
        tr.setMeta("liveBlockExternal", true);
        tr.setMeta("liveBlockSync", true);
        view.dispatch(sealKernelTransaction(tr));
        setDraftText(landing);
      }
      setCommitError(null);
      return true;
    };
    const escapeEditing = () => {
      if (!dropPendingCommands()) {
        cancelAndRevertIfBuffered();
        return;
      }
      if (hasUserDocChange && currentMarkdown().trim() !== baselineMarkdown.trim()) {
        commitIfDirty("shortcut", true);
        if (propsRef.current.persistent && !view.isDestroyed) {
          view.dom.blur();
        }
        return;
      }
      dismissAndClose();
    };

    const activePendingUploads = pendingUploadsRef.current;
    const activeCommittedAttachmentsByPlace = committedAttachmentsByPlaceRef.current;
    const findImagePosBySrc = (src: string): { pos: number; node: DocNode } | null => {
      if (view.isDestroyed) return null;
      let found: { pos: number; node: DocNode } | null = null;
      view.state.doc.descendants((node, pos) => {
        if (found) return false;
        if (node.type.name === "image" && node.attrs.src === src) {
          found = { pos, node };
          return false;
        }
        return true;
      });
      return found;
    };
    const updateInlineImageIds = (nextIds: ReadonlySet<string>) => {
      setInlineImageIds((prev) => (sameStringSet(prev, nextIds) ? prev : nextIds));
    };
    const removeInlineImageBySrc = (src: string) => {
      const found = findImagePosBySrc(src);
      if (!found || view.isDestroyed) return;
      const tr = view.state.tr.delete(found.pos, found.pos + found.node.nodeSize);
      tr.setMeta("liveBlockSync", true);
      view.dispatch(sealKernelTransaction(tr));
      updateInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
    };
    removeInlineImageBySrcRef.current = removeInlineImageBySrc;

    /**
     * Places media as its own paragraph and always leaves an empty paragraph
     * below with the caret, so paste/upload placeholders never trap typing.
     */
    const insertInlineMediaAtCaret = (items: ReadonlyArray<{ src: string; alt: string }>) => {
      if (view.isDestroyed || items.length === 0) return;
      const mediaContent = Fragment.from(
        items.map(({ src, alt }) => pageSchema.nodes.image.create({ src, alt })),
      );
      const mediaPara = pageSchema.nodes.paragraph.create(null, mediaContent);
      const emptyPara = pageSchema.nodes.paragraph.create();
      const { $from, empty } = view.state.selection;
      const replaceEmpty = empty
        && $from.parent.type === pageSchema.nodes.paragraph
        && $from.parent.content.size === 0;
      let tr;
      if (replaceEmpty) {
        const from = $from.before($from.depth);
        const to = $from.after($from.depth);
        tr = view.state.tr.replaceWith(from, to, Fragment.from([mediaPara, emptyPara]));
        tr.setSelection(TextSelection.create(tr.doc, from + mediaPara.nodeSize + 1));
      } else {
        const insertPos = $from.depth > 0 ? $from.after(1) : view.state.doc.content.size;
        const next = view.state.doc.nodeAt(insertPos);
        const reuseEmpty = next?.type === pageSchema.nodes.paragraph && next.content.size === 0;
        tr = reuseEmpty
          ? view.state.tr.insert(insertPos, mediaPara)
          : view.state.tr.insert(insertPos, Fragment.from([mediaPara, emptyPara]));
        tr.setSelection(TextSelection.create(tr.doc, insertPos + mediaPara.nodeSize + 1));
      }
      view.dispatch(sealKernelTransaction(tr.scrollIntoView()));
      updateInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
    };
    const insertInlineImageAtCaret = (src: string, alt: string) => {
      insertInlineMediaAtCaret([{ src, alt }]);
    };

    const uploadFiles = (files: readonly File[]) => {
      const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
      if (!uploader || files.length === 0) return;
      setCommitError(null);
      const entries: Array<{ file: File; pending: PendingLiveUpload }> = files.map((file) => {
        const kind = detectLiveMediaKind(file);
        const previewUrl = kind === "video" || kind === "image" ? URL.createObjectURL(file) : null;
        const pending: PendingLiveUpload = {
          id: crypto.randomUUID(),
          name: file.name || (kind === "video" ? "video" : kind === "image" ? "image" : "attachment"),
          kind,
          previewUrl,
          status: "preparing",
          progress: 0,
          controller: new AbortController(),
          request: null,
        };
        pendingUploadsRef.current.set(pending.id, pending);
        return { file, pending };
      });
      uploadingCountRef.current = pendingUploadsRef.current.size;
      setPendingUploads((prev) => [...prev, ...entries.map((item) => item.pending)]);

      const mediaPlaceholders = entries
        .filter(({ pending }) => pending.kind === "image" || pending.kind === "video")
        .map(({ pending }) => ({ src: `attachment:${pending.id}`, alt: pending.name }));
      if (mediaPlaceholders.length > 0 && !view.isDestroyed) {
        insertInlineMediaAtCaret(mediaPlaceholders);
      }

      for (const { file, pending } of entries) {
        const updatePending = (patch: Partial<Pick<PendingLiveUpload, "status" | "progress" | "width" | "height">>) => {
          const live = pendingUploadsRef.current.get(pending.id);
          if (!live || live.controller.signal.aborted || dismissed) return;
          const next: PendingLiveUpload = { ...live, ...patch };
          pendingUploadsRef.current.set(pending.id, next);
          // Media tiles render inside ProseMirror NodeViews rather than React file chips;
          // updating them directly avoids re-rendering the entire editor on every 1% tick.
          if (next.kind === "file") {
            setPendingUploads((prev) => prev.map((item) => (item.id === pending.id ? next : item)));
          } else {
            refreshImageViews();
          }
        };
        const finishPending = (keepPreviewUrl = false) => {
          const existing = pendingUploadsRef.current.get(pending.id);
          if (!existing) return false;
          pendingUploadsRef.current.delete(pending.id);
          uploadingCountRef.current = pendingUploadsRef.current.size;
          if (existing.previewUrl && liveMediaCanRevokeLocalUrl(keepPreviewUrl, false)) {
            URL.revokeObjectURL(existing.previewUrl);
          }
          setPendingUploads((prev) => prev.filter((item) => item.id !== pending.id));
          return true;
        };

        void uploader(file, {
          signal: pending.controller.signal,
          onProgress: ({ status, progress }) => updatePending({ status, progress }),
          onRequest: (request) => {
            const live = pendingUploadsRef.current.get(pending.id);
            if (!live || live.controller.signal.aborted || dismissed) return false;
            live.request = request;
          },
        }).then((uploaded) => {
          const pendingLive = pendingUploadsRef.current.get(pending.id);
          const reusePreviewUrl = Boolean(
            uploaded
            && pendingLive?.previewUrl
            && (pending.kind === "image" || pending.kind === "video")
            && !pending.controller.signal.aborted
            && !dismissed,
          );
          const shouldRemoveInline = !pendingLive || !uploaded || pending.controller.signal.aborted || dismissed;
          if (shouldRemoveInline) {
            removeInlineImageBySrc(`attachment:${pending.id}`);
          }
          const wasActive = finishPending(reusePreviewUrl);
          if (!wasActive || pending.controller.signal.aborted || dismissed) {
            if (uploaded?.url) URL.revokeObjectURL(uploaded.url);
            return;
          }
          if (!uploaded) {
            setCommitError(`Couldn't upload ${file.name || "file"}`);
            return;
          }
          // Preserve the live preview blob URL so <img>/<video> elements stay mounted
          // on the exact same URL string with zero reload or flicker.
          let mergedUploaded: ChannelAttachment = uploaded;
          if (reusePreviewUrl && pendingLive?.previewUrl) {
            if (uploaded.url && uploaded.url !== pendingLive.previewUrl && uploaded.url.startsWith("blob:")) {
              URL.revokeObjectURL(uploaded.url);
            }
            mergedUploaded = {
              ...uploaded,
              url: pendingLive.previewUrl,
              ...(uploaded.width === undefined && pendingLive.width !== undefined ? { width: pendingLive.width } : {}),
              ...(uploaded.height === undefined && pendingLive.height !== undefined ? { height: pendingLive.height } : {}),
            };
          }
          const uploadedKind = detectLiveMediaKind(mergedUploaded);
          if (uploadedKind === "image" || uploadedKind === "video") {
            knownUploadedImagesRef.current.set(mergedUploaded.id, mergedUploaded);
          }
          const nextAttached = [...attachedFilesRef.current, mergedUploaded];
          attachedFilesRef.current = nextAttached;
          setAttachedFiles(nextAttached);
          if ((uploadedKind === "image" || uploadedKind === "video") && !view.isDestroyed) {
            const pendingSrc = `attachment:${pending.id}`;
            const found = findImagePosBySrc(pendingSrc);
            if (found) {
              const tr = view.state.tr.setNodeMarkup(found.pos, undefined, {
                ...found.node.attrs,
                src: `attachment:${mergedUploaded.id}`,
                alt: mergedUploaded.name || found.node.attrs.alt || (uploadedKind === "video" ? "video" : "image"),
              });
              tr.setMeta("liveBlockSync", true);
              view.dispatch(sealKernelTransaction(tr));
              updateInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
            } else {
              insertInlineImageAtCaret(
                `attachment:${mergedUploaded.id}`,
                mergedUploaded.name || (uploadedKind === "video" ? "video" : "image"),
              );
            }
          }
          hasUserDocChange = true;
          scheduleAutoCommit();
        }, (error: unknown) => {
          // Tear down `<video>` before revoking the blob URL so hardware decoders release cleanly.
          removeInlineImageBySrc(`attachment:${pending.id}`);
          const wasActive = finishPending(false);
          if (!wasActive || pending.controller.signal.aborted || dismissed) return;
          if (error instanceof DOMException && error.name === "AbortError") return;
          setCommitError(userErrorMessage(error, "That didn't work") ?? "Couldn't upload file");
        });
      }
    };
    uploadFilesRef.current = uploadFiles;
    const uploadHandle = propsRef.current.uploadHandleRef;
    const liveUploadHandle: LiveBlockUploadHandle = {
      uploadFiles,
      openPicker: () => handleAttachButtonClickRef.current(),
    };
    if (uploadHandle) {
      uploadHandle.current = liveUploadHandle;
    }

    const syncCompletionBlock = (targetView: EditorView) => {
      const snap = activeTextblockSnapshot(targetView.state);
      activeCompletionBlockRef.current = snap;
      if (!snap) { if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1); return; }
      updateCompletionDraft(snap.text, snap.isFirstTopLevelBlock);
      if (completionFieldRef.current) completionRef.current.syncCursor(completionFieldRef.current);
    };

    const updateMentionMenu = (targetView: EditorView = view) => {
      const { selection, doc } = targetView.state;
      if (propsRef.current.completion?.enabled) {
        // Pause completion churn while IME composes so intermediate pinyin
        // letters never flash the `@` dropdown; `compositionend` syncs once settled.
        if (isImeBusy(targetView)) return;
        if (!selection.empty || isLiveBlockCodeSelection(targetView.state)) {
          activeCompletionBlockRef.current = null;
          if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1);
          return;
        }
        if (
          !anyCompletionPopoverOpenRef.current
          && !completionRef.current.isCompletionOpen
          && !textblockMayActivateCompletion(targetView.state)
        ) {
          activeCompletionBlockRef.current = null;
          if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1);
          return;
        }
        syncCompletionBlock(targetView);
        if (anyCompletionPopoverOpenRef.current) syncCaretRectRef.current();
        return;
      }
      if (!selection.empty || isImeBusy(targetView)) {
        setMentionQuery(null);
        clearTokenAnchor(targetView);
        return;
      }
      const found = detectActiveMentionQuery(doc, selection.from);
      setMentionQuery(found);
      if (found) {
        pinTokenAnchor(targetView, found.from, found.to, `@${found.query}`);
        setMentionIndex(0);
        syncCaretRectRef.current();
      } else {
        clearTokenAnchor(targetView);
      }
    };

    const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
      if (!snap) return true;
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content);
      const maxPos = tr.doc.content.size;
      tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos)));
      tr.setMeta("liveBlockUndo", true);
      view.dispatch(sealKernelTransaction(tr));
      return true;
    };

    const handleMentionEnter = (): boolean => {
      if (isImeBusy()) return false;
      if (armedDeleteRef.current) {
        invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key);
        return true;
      }
      if (mentionOpenRef.current) {
        const picked = filteredMentionsRef.current[mentionIndexRef.current];
        if (picked) {
          applyMentionRef.current(picked);
          return true;
        }
      }
      return landCommandOnEnter();
    };

    // `↵` on a line holding a command that has not landed lands it and keeps the
    // caret where it is, so the next `↵` (nothing left to land) writes a new line.
    // Anywhere else (prose, a code block) `↵` writes a new line at once. A fresh
    // message that is not bound to a block yet is sent, as ⌘↵ sends it.
    // Runs only once the completion menu and the mention picker have let `↵` through:
    // a passive launch-field hint left open after a pick must not stop the command landing.
    const landCommandOnEnter = (): boolean => {
      const { state } = view;
      const commands = commandStateOf(state);
      if (commands.inline.length === 0 && !commands.hasDeletedCommand) return false;
      const text = editableMarkdownOf(state.doc);
      const holds = caretLineHoldsEditingCommand(
        caretLineOf(state),
        commands.inline,
        (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text),
        commands.hasDeletedCommand,
      );
      if (!holds) return false;
      // If an earlier Enter already queued a shortcut landing for this exact body
      // while a prior HTTP commit was in flight, let the next Enter split the line
      // instead of swallowing keystrokes until the network finishes.
      if (writeLoop.isInFlight() && writeLoop.queuedShortcutBody() === text.trim()) {
        return false;
      }
      const sendsMessage = propsRef.current.mode === "insert" && boundBlockId === null
        && propsRef.current.onEditBoundBlock === undefined;
      if (commitIfDirty("shortcut", sendsMessage)) {
        if (propsRef.current.completion?.enabled) {
          completionRef.current.dismissCompletion();
        }
        return true;
      }
      // Hold Enter only while an incomplete command displays its error or an
      // in-flight commit queued this landing; never swallow Enter when nothing landed.
      return hasIncompleteAgentDeclaration(text) || writeLoop.isInFlight();
    };

    const handleSplitEnter = (): boolean => {
      if (isImeBusy()) return false;
      if (
        propsRef.current.mode === "insert"
        && boundBlockId === null
        && currentMarkdown().trim().length === 0
        && propsRef.current.onEmptyEnter?.()
      ) {
        return true;
      }
      if (propsRef.current.stagedAppendMarkdown && view.state.selection.empty && view.state.selection.from >= Selection.atEnd(view.state.doc).from) {
        if (insertStagedAppendAtEnd(view, "")) {
          scheduleAutoCommit(view);
          return true;
        }
      }
      return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(
        view.state,
        (tr) => view.dispatch(sealKernelTransaction(tr)),
        view,
      );
    };

    const handleAdjacentInvocationDelete = (direction: "backward" | "forward"): boolean => {
      if (armedDeleteRef.current) {
        invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key);
        return true;
      }
      const { selection, doc } = view.state;
      if (!selection.empty) return false;
      if (decoCache && decoCache.doc === doc && decoCache.invocationSpans.length > 0) {
        const adjacent = adjacentInvocationSpanForDelete(decoCache.invocationSpans, selection.from, direction);
        if (adjacent) {
          setArmedDeleteState({ key: adjacent.key, byKeyboard: true });
          return true;
        }
      }
      return false;
    };

    const handleBackspace = (): boolean => {
      if (isImeBusy()) return false;
      if (handleAdjacentInvocationDelete("backward")) return true;
      const { state } = view;
      const { selection, doc } = state;
      if (!selection.empty) return false;
      const atStart = selection.from <= Selection.atStart(doc).from;
      if (!atStart || !propsRef.current.onMergeWithPrevious) return false;
      const md = propsRef.current.mode === "insert" && currentMarkdown().trim().length === 0
        ? ""
        : currentMarkdown();
      const handled = propsRef.current.onMergeWithPrevious(md);
      if (!handled) return false;
      skipParkOnUnmount = true;
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
      return true;
    };

    const handleDelete = (): boolean => {
      if (isImeBusy()) return false;
      if (handleAdjacentInvocationDelete("forward")) return true;
      const { state } = view;
      const { selection, doc } = state;
      if (!selection.empty) return false;
      const atEnd = selection.to >= Selection.atEnd(doc).to;
      if (!atEnd || !propsRef.current.onMergeWithNext) return false;
      const handled = propsRef.current.onMergeWithNext(currentMarkdown());
      if (!handled) return false;
      if (!isPersistentEdit()) dismissed = true;
      clearTimers();
      emitDraft(false, true);
      return true;
    };

    const handleSelectAll = (): boolean => {
      if (isImeBusy()) return false;
      const { state } = view;
      if (!isFullBlockSelected(state)) {
        const start = Selection.atStart(state.doc).from;
        const end = Selection.atEnd(state.doc).to;
        view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start, end)));
        return true;
      }
      if (!propsRef.current.onSelectAllDocument?.()) return true;
      commitIfDirty("navigate", false);
      if (isPersistentEdit()) {
        settlePersistentIdle(true);
      } else {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
        releaseBoundOwnership();
      }
      return true;
    };

    const navigateAcrossBoundary = (direction: "up" | "down", goalX: number): boolean => {
      if (!propsRef.current.onNavigateAdjacent) return false;
      const md = currentMarkdown();
      const moved = propsRef.current.onNavigateAdjacent(direction, goalX, md);
      if (!moved) return false;
      commitIfDirty("navigate", false);
      if (isPersistentEdit()) {
        settlePersistentIdle(false);
      } else {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
        releaseBoundOwnership();
      }
      return true;
    };

    const handleVerticalNav = (direction: "up" | "down"): boolean => {
      if (isImeBusy()) return false;
      if (mentionOpenRef.current) {
        const count = filteredMentionsRef.current.length;
        if (count > 0) {
          setMentionIndex((idx) => (idx + (direction === "down" ? 1 : count - 1)) % count);
          return true;
        }
      }
      if (!propsRef.current.onNavigateAdjacent || !isAtVisualBoundary(view, direction)) return false;
      const coords = view.coordsAtPos(view.state.selection.from);
      return navigateAcrossBoundary(direction, coords.left);
    };

    const handleHorizontalNav = (direction: "left" | "right"): boolean => {
      if (isImeBusy() || mentionOpenRef.current) return false;
      const { selection, doc } = view.state;
      if (!selection.empty) return false;
      if (decoCache && decoCache.doc === doc && decoCache.invocationSpans.length > 0) {
        const stepped = stepIntoInvocationSpan(decoCache.invocationSpans, selection.from, direction);
        if (stepped !== null) {
          view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, stepped)));
          return true;
        }
      }
      if (!propsRef.current.onNavigateAdjacent) return false;
      if (direction === "left") {
        if (selection.from !== TextSelection.atStart(doc).from) return false;
        return navigateAcrossBoundary("up", Number.MAX_SAFE_INTEGER);
      }
      if (selection.to !== TextSelection.atEnd(doc).to) return false;
      return navigateAcrossBoundary("down", 0);
    };

    let decoBaseCache: {
      doc: DocNode;
      inputs: MentionDecorationInputs;
      landed: string;
      invocationScopeKey: string;
      commands: LiveBlockCommandState;
      allInvocationSpans: readonly LiveBlockInvocationSpan[];
    } | null = null;
    let decoCache: {
      doc: DocNode;
      inputs: MentionDecorationInputs;
      landed: string;
      invocationScopeKey: string;
      revealedMask: string;
      commands: LiveBlockCommandState;
      invocationSpans: readonly LiveBlockInvocationSpan[];
      set: DecorationSet;
    } | null = null;
    const commandStateOf = (state: EditorState): LiveBlockCommandState => {
      const landed = landedMarkdown();
      if (decoCache && decoCache.doc === state.doc && decoCache.landed === landed) return decoCache.commands;
      return liveBlockCommandState(landed, editableMarkdownOf(state.doc));
    };
    const caretLineOf = (state: EditorState) => {
      const { $from } = state.selection;
      const inCode = $from.parent.type.spec.code === true;
      return {
        lineStart: $from.start(),
        lineEnd: $from.end(),
        inCode,
        ...(inCode ? { codeLanguage: String($from.parent.attrs.language ?? ""), codeText: $from.parent.textContent } : {}),
      };
    };
    const mentionDecorations = (state: EditorState): DecorationSet => {
      const inputs = decorationInputsRef.current;
      const landed = landedMarkdown();
      const currentView = viewRef.current;
      const editable = currentView ? currentView.editable : true;
      const docText = editableMarkdownOf(state.doc);
      const hasAt = /[@＠]/u.test(docText);
      const scopeNow = invocationScopeRef.current;
      const effectiveScope = hasAt
        ? (scopeNow
          ?? (localLandedAtRef.current
            ? buildMentionReadMessageScope({ displayBody: docText, localLandedAt: localLandedAtRef.current })
            : null))
        : null;
      const invocationScopeKey = effectiveScope
        ? `${effectiveScope.sequence ?? 0}:${effectiveScope.launches?.length ?? 0}:${effectiveScope.rejections?.length ?? 0}:${effectiveScope.continuations?.length ?? 0}:${effectiveScope.stops?.length ?? 0}:${effectiveScope.controls?.length ?? 0}:${effectiveScope.notices?.length ?? 0}:${effectiveScope.interrupts?.length ?? 0}:${effectiveScope.launchStatusUnavailable ? 1 : 0}:${editable ? 1 : 0}`
        : "";
      if (
        !decoBaseCache
        || decoBaseCache.doc !== state.doc
        || decoBaseCache.landed !== landed
        || decoBaseCache.invocationScopeKey !== invocationScopeKey
        || decoBaseCache.inputs.mentionIndex !== inputs.mentionIndex
        || decoBaseCache.inputs.busyInstances !== inputs.busyInstances
        || decoBaseCache.inputs.currentUserIdentityId !== inputs.currentUserIdentityId
        || decoBaseCache.inputs.references !== inputs.references
      ) {
        const commands = liveBlockCommandState(landed, docText);
        const posOf = (offset: number) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText);
        const allInvocationSpans = docText && effectiveScope
          ? computeLiveBlockInvocationSpans({
              doc: state.doc,
              text: docText,
              posOf,
              scope: effectiveScope,
              mentionIndex: inputs.mentionIndex,
              editingCommands: commands.inline,
              selection: { from: -1, to: -1 },
              editable: false,
            })
          : [];
        decoBaseCache = {
          doc: state.doc,
          inputs,
          landed,
          invocationScopeKey,
          commands,
          allInvocationSpans,
        };
      }
      const { commands, allInvocationSpans } = decoBaseCache;
      let revealedMask = "";
      if (editable && allInvocationSpans.length > 0) {
        for (let i = 0; i < allInvocationSpans.length; i += 1) {
          const span = allInvocationSpans[i]!;
          if (selectionEntersInvocationSpan(state.selection, span.from, span.to)) {
            revealedMask += revealedMask ? `,${i}` : `${i}`;
          }
        }
      }
      let set: DecorationSet;
      if (
        decoCache &&
        decoCache.doc === state.doc &&
        decoCache.landed === landed &&
        decoCache.invocationScopeKey === invocationScopeKey &&
        decoCache.revealedMask === revealedMask &&
        decoCache.inputs.mentionIndex === inputs.mentionIndex &&
        decoCache.inputs.busyInstances === inputs.busyInstances &&
        decoCache.inputs.currentUserIdentityId === inputs.currentUserIdentityId &&
        decoCache.inputs.references === inputs.references
      ) {
        set = decoCache.set;
      } else {
        const posOf = (offset: number) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText);
        const invocationSpans = editable && revealedMask
          ? allInvocationSpans.filter((span) => !selectionEntersInvocationSpan(state.selection, span.from, span.to))
          : allInvocationSpans;
        const invocationDecorations = invocationSpans.length > 0
          ? buildLiveBlockInvocationDecorations(invocationSpans, invocationPortals)
          : [];
        set = docText
          ? buildMentionSpanDecorations(state.doc, docText, posOf, inputs, commands.inline, invocationSpans, mentionFacePortals)
            .add(state.doc, [
              ...commandFenceDecorations(state.doc, docText, commands.fences),
              ...invocationDecorations,
            ])
          : DecorationSet.empty;
        decoCache = {
          doc: state.doc,
          inputs,
          landed,
          invocationScopeKey,
          revealedMask,
          commands,
          invocationSpans,
          set,
        };
      }
      if (
        (commands.inline.length === 0 && commands.fences.length === 0 && !commands.hasDeletedCommand)
        || !currentView
        || currentView.isDestroyed
        || !currentView.hasFocus()
      ) {
        return set;
      }
      const text = editableMarkdownOf(state.doc);
      const hint = landHintDecoration(
        caretLineOf(state),
        commands,
        (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text),
        text,
        {
          locale: readerLocaleRef.current,
          onConfirm: () => {
            if (view.isDestroyed) return;
            if (!landCommandOnEnter()) {
              const sendsMessage = propsRef.current.mode === "insert" && boundBlockId === null
                && propsRef.current.onEditBoundBlock === undefined;
              commitIfDirty("shortcut", sendsMessage);
            }
          },
          onCancel: () => {
            if (view.isDestroyed) return;
            dropPendingCommands();
            view.focus();
          },
        },
      );
      return hint ? set.add(state.doc, [hint]) : set;
    };

    const resolveInvocationSpan = (spanKey: string): LiveBlockInvocationSpan | undefined => {
      if (decoCache && decoCache.doc === view.state.doc) {
        const hit = decoCache.invocationSpans.find((span) => span.key === spanKey);
        if (hit) return hit;
      }
      const text = editableMarkdownOf(view.state.doc);
      const scopeNow = invocationScopeRef.current;
      if (!text || !scopeNow) return undefined;
      const spans = computeLiveBlockInvocationSpans({
        doc: view.state.doc,
        text,
        posOf: (offset) => proseMirrorPosOfMarkdownOffset(view.state.doc, offset, text),
        scope: scopeNow,
        mentionIndex: decorationInputsRef.current.mentionIndex,
        editingCommands: commandStateOf(view.state).inline,
        selection: view.state.selection,
        editable: true,
      });
      return spans.find((span) => span.key === spanKey);
    };

    invocationSpanActionsRef.current = {
      onEdit: (spanKey: string) => {
        if (view.isDestroyed) return;
        const span = resolveInvocationSpan(spanKey);
        if (!span) return;
        setArmedDeleteState(null);
        const targetPos = Math.min(span.from + 1, span.to);
        view.focus();
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, targetPos)));
      },
      onArmDelete: (spanKey: string) => {
        if (view.isDestroyed) return;
        setArmedDeleteState({ key: spanKey, byKeyboard: false });
      },
      onConfirmDelete: (spanKey: string) => {
        if (view.isDestroyed) return;
        const span = resolveInvocationSpan(spanKey);
        setArmedDeleteState(null);
        if (!span) return;
        const range = computeInvocationSpanRemovalRange(view.state.doc, span.from, span.to);
        const tr = sealKernelTransaction(view.state.tr.delete(range.from, range.to));
        view.dispatch(tr);
        commitIfDirty("shortcut", false);
      },
      onCancelDelete: () => {
        setArmedDeleteState(null);
      },
    };

    const runUndo = () => {
      if (crdtAttached) {
        yUndo(view.state);
        return true;
      }
      return restoreSnapshot(history.undo({
        doc: view.state.doc,
        from: view.state.selection.from,
        to: view.state.selection.to,
      }));
    };

    const runRedo = () => {
      if (crdtAttached) {
        yRedo(view.state);
        return true;
      }
      return restoreSnapshot(history.redo({
        doc: view.state.doc,
        from: view.state.selection.from,
        to: view.state.selection.to,
      }));
    };

    const buildBasePlugins = (): Plugin[] => [
      createTcbInputGuardPlugin(),
      createTcbTokenPinPlugin(),
      keymap(sealKeymapCommands(buildSharedFormattingBindings({
        "Mod-a": handleSelectAll,
        "Mod-z": runUndo,
        "Mod-Shift-z": runRedo,
        "Mod-y": runRedo,
        "Mod-Enter": () => {
          if (isImeBusy()) return false;
          if (
            propsRef.current.mode === "insert"
            && boundBlockId === null
            && currentMarkdown().trim().length === 0
            && propsRef.current.onEmptyEnter?.()
          ) {
            return true;
          }
          commitIfDirty("shortcut", true);
          return true;
        },
        Escape: () => {
          if (isImeBusy()) return false;
          if (armedDeleteRef.current) {
            setArmedDeleteState(null);
            return true;
          }
          if (propsRef.current.completion?.enabled && completionRef.current.isCompletionOpen) {
            completionRef.current.dismissCompletion();
            scheduleAutoCommit();
            return true;
          }
          if (mentionOpenRef.current) {
            setMentionQuery(null);
            scheduleAutoCommit();
            return true;
          }
          if (
            propsRef.current.mode === "insert" &&
            boundBlockId === null &&
            (currentMarkdown().trim().length > 0 || attachedFilesRef.current.length > 0)
          ) {
            return true;
          }
          if (propsRef.current.mode === "insert" && boundBlockId !== null) {
            // A command typed after the draft bound to its block is cancelled, never sent.
            if (dropPendingCommands()) commitIfDirty("shortcut", true);
            else cancelAndRevertIfBuffered();
            return true;
          }
          escapeEditing();
          return true;
        },
        Tab: () => {
          if (isImeBusy()) return false;
          if (mentionOpenRef.current) {
            const picked = filteredMentionsRef.current[mentionIndexRef.current];
            if (picked) {
              applyMentionRef.current(picked);
              return true;
            }
          }
          return chainCommands(goToNextCell(1), sinkListItem(pageSchema.nodes.list_item))(
            view.state,
            (tr) => view.dispatch(sealKernelTransaction(tr)),
          );
        },
        "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(pageSchema.nodes.list_item)),
        Enter: handleMentionEnter,
        ArrowUp: () => handleVerticalNav("up"),
        ArrowDown: () => handleVerticalNav("down"),
        ArrowLeft: () => handleHorizontalNav("left"),
        ArrowRight: () => handleHorizontalNav("right"),
      }))),
      ...buildSharedMarkdownPlugins({
        references: () => referenceTargetsRef.current,
        preMarkdownPlugins: [
          keymap(sealKeymapCommands({
            Enter: handleSplitEnter,
            Backspace: handleBackspace,
            Delete: handleDelete,
          })),
        ],
        postMarkdownPlugins: [
          liveBlockPictureRowDecorations(),
          githubFileEmbeds(() => propsRef.current.readGitHubFile),
          flowInlineEmbedsPlugin(() => propsRef.current.inlineEmbeds),
          createLiveBlockCollaborativeOverlayPlugin(
            () => ({
              cursor: propsRef.current.collaborativeCursor,
              selections: propsRef.current.collaborativeSelections,
            }),
            collabCursorRegistry,
            () => crdtSession?.awareness,
          ),
          taskPlanLivePlugin((doc) =>
            resolveLiveBlockTaskPlanState(doc, propsRef.current.collaborativeCursor, propsRef.current.externalCursors),
          ),
          externalWorkingCursorsPlugin({
            getCursors: () => propsRef.current.externalCursors,
            getMarkdown: (doc) => editableMarkdownOf(doc),
            getOnClick: () => propsRef.current.onExternalCursorClick,
            getYjsAwareness: () => crdtSession?.awareness,
          }),
          programChips(
            (conversationId) => propsRef.current.onOpenConversation?.(conversationId),
            () => {},
            (answer) => propsRef.current.onAnswerOpenCard?.(answer) ?? Promise.resolve(undefined),
          ),
        ],
      }),
    ];

    const buildCrdtPlugins = (session: ChannelBlockYjsSession): Plugin[] => {
      const undoManager = createChannelBlockLocalUndoManager(session.fragment);
      return [
        ...buildSharedYjsCursorPlugins(session.fragment, session.awareness, {
          defaultActivity: "editing",
          cursorAppearance: () => (state) => {
            const peerUser = (state as { user?: PageCursorAwarenessUser }).user;
            return peerUser ? propsRef.current.crdtSession?.resolveCursorFace?.(peerUser) : undefined;
          },
        }),
        yUndoPlugin({ undoManager }),
        documentRemoteChanges(session.fragment, session.awareness),
      ];
    };

    const attachCrdt = () => {
      if (!crdtSession || crdtAttached || crdtFallback || dismissed || view.isDestroyed) return;
      const preSyncDoc = view.state.doc;
      const preSyncMd = editableMarkdownOf(preSyncDoc);
      const preSyncBaseline = baselineMarkdown;
      const preSyncHasUserChange = hasUserDocChange;
      const preSyncHasLocalHttpCommit = hasLocalHttpCommit;
      const preSyncPreHttpServerBody = preHttpCommitServerBody;
      const { from, to, head } = view.state.selection;
      const preSyncOffsets = markdownCursorOffsetsOf(preSyncDoc, from, to, head);
      const hadFocus = view.hasFocus();

      const syncedDoc = crdtSession.fragment.length > 0
        ? yXmlFragmentToProseMirrorRootNode(crdtSession.fragment, pageSchema)
        : preSyncDoc;
      const crdtPlugins = buildCrdtPlugins(crdtSession);

      crdtAttached = true;
      pendingCrdtAttach = false;
      const initialCrdtSelection = syncedDoc.eq(preSyncDoc)
        ? TextSelection.create(
            syncedDoc,
            Math.max(0, Math.min(from, syncedDoc.content.size)),
            Math.max(0, Math.min(to, syncedDoc.content.size)),
          )
        : undefined;
      const nextState = EditorState.create({
        schema: pageSchema,
        doc: syncedDoc,
        ...(initialCrdtSelection ? { selection: initialCrdtSelection } : {}),
        plugins: [...crdtPlugins, ...buildBasePlugins()],
      });
      view.updateState(nextState);
      if (propsRef.current.programs?.length) {
        view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
      }
      view.dom.dataset.liveBlockCrdt = "active";

      const syncedMd = editableMarkdownOf(view.state.doc);
      landBaseline(syncedMd);
      lastConfirmedServerBody = syncedMd;
      if (crdtSyncWaitTimer !== null) {
        window.clearTimeout(crdtSyncWaitTimer);
        crdtSyncWaitTimer = null;
      }
      setIsEmptyDoc(syncedMd.trim().length === 0);

      const hasStructuralLocalDiff = !preSyncDoc.eq(syncedDoc);
      const reconciled = reconcileCrdtAttachBody({
        initialOpenBody,
        preSyncBaseline,
        preHttpCommitServerBody: preSyncPreHttpServerBody,
        preSyncMd,
        syncedMd,
        hasUserDocChange: preSyncHasUserChange,
        hasLocalHttpCommit: preSyncHasLocalHttpCommit,
        hasStructuralLocalDiff,
      });
      if (reconciled.action === "restore_local") {
        const diffTr = minimalDocDiffTransaction(view.state, preSyncDoc);
        if (diffTr) {
          diffTr.setMeta("liveBlockSync", true);
          diffTr.setMeta("liveBlockCrdtReconcile", true);
          view.dispatch(sealKernelTransaction(diffTr));
        }
        hasUserDocChange = preSyncHasUserChange;
        setIsEmptyDoc(editableMarkdownOf(view.state.doc).trim().length === 0);
      } else if (reconciled.action === "merge") {
        const reconciledDoc = preserveLiveEmptyParagraphs(preSyncDoc, buildInitialDoc(reconciled.body));
        const diffTr = minimalDocDiffTransaction(view.state, reconciledDoc);
        if (diffTr) {
          diffTr.setMeta("liveBlockSync", true);
          diffTr.setMeta("liveBlockCrdtReconcile", true);
          view.dispatch(sealKernelTransaction(diffTr));
        }
        setIsEmptyDoc(editableMarkdownOf(view.state.doc).trim().length === 0);
      } else {
        setDraftText(syncedMd);
        if (canPublishDraft()) {
          propsRef.current.onBodyChange?.(syncedMd);
        }
      }

      let pmStart: number;
      let pmEnd: number;
      if (view.state.doc.eq(preSyncDoc)) {
        pmStart = Math.max(0, Math.min(from, view.state.doc.content.size));
        pmEnd = Math.max(pmStart, Math.min(to, view.state.doc.content.size));
      } else {
        const activeMd = editableMarkdownOf(view.state.doc);
        const mappedStart = remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionStart);
        const mappedEnd = preSyncOffsets.selectionStart === preSyncOffsets.selectionEnd
          ? mappedStart
          : remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionEnd);
        pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, mappedStart, activeMd);
        pmEnd = mappedStart === mappedEnd
          ? pmStart
          : proseMirrorPosOfMarkdownOffset(view.state.doc, mappedEnd, activeMd);
      }
      if (view.state.selection.from !== pmStart || view.state.selection.to !== pmEnd) {
        view.dispatch(
          view.state.tr
            .setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd))
            .setMeta("liveBlockSync", true),
        );
      }
      if (hadFocus) {
        if (channelEditFocusPreventScroll(
          propsRef.current.mode === "edit",
          propsRef.current.initialCaret?.kind === "coords"
            || (propsRef.current.initialCaret?.kind === "offset"
              && typeof propsRef.current.initialCaret.anchorViewportTop === "number"),
        )) {
          view.dom.focus({ preventScroll: true });
        }
        view.focus();
      }
    };

    const scheduleCrdtAttach = () => {
      if (!crdtSession || crdtAttached || crdtFallback || dismissed || view.isDestroyed || !crdtSession.synced) {
        return;
      }
      const syncedMd = crdtSession.fragment.length > 0
        ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(crdtSession.fragment, pageSchema))
        : editableMarkdownOf(view.state.doc);
      const expectedEntityVersion = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
      const isLaggingCrdtVersion =
        expectedEntityVersion > 0
        && crdtSession.entityVersion > 0
        && crdtSession.entityVersion < expectedEntityVersion
        && syncedMd.trim() !== editableMarkdownOf(view.state.doc).trim();
      const decision = isLaggingCrdtVersion
        ? { action: "defer" as const, reason: "awaiting_http_sync" as const }
        : decideCrdtAttach({
            composing: isImeBusy(),
            committing: writeLoop.isInFlight(),
            lastUserInputAt,
            now: Date.now(),
            quietMs: LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
            hasLocalHttpCommit,
            preHttpCommitServerBody,
            lastConfirmedServerBody,
            syncedMd,
            hasReceivedPostCommitSync,
          });
      if (decision.action === "defer") {
        pendingCrdtAttach = true;
        if (decision.reason === "quiet_window") {
          if (crdtAttachTimer !== null) window.clearTimeout(crdtAttachTimer);
          crdtAttachTimer = window.setTimeout(() => {
            crdtAttachTimer = null;
            scheduleCrdtAttach();
          }, decision.waitMs);
        } else if (decision.reason === "awaiting_http_sync" && crdtSyncWaitTimer === null) {
          crdtSyncWaitTimer = window.setTimeout(() => {
            crdtSyncWaitTimer = null;
            if (crdtAttached || crdtFallback || dismissed || view.isDestroyed) return;
            crdtFallback = true;
            pendingCrdtAttach = false;
            view.dom.dataset.liveBlockCrdt = "fallback";
            crdtUnsubscribe?.();
            crdtUnsubscribe = null;
            crdtSession?.destroy();
            crdtSession = null;
          }, LIVE_BLOCK_CRDT_SYNC_WAIT_MS);
        }
        return;
      }
      if (crdtSyncWaitTimer !== null) {
        window.clearTimeout(crdtSyncWaitTimer);
        crdtSyncWaitTimer = null;
      }
      attachCrdt();
    };

    let crdtPoolRef: ChannelBlockYjsPool | null = null;
    let crdtChannelId: string | null = null;
    let crdtBlockId: string | null = null;
    let crdtToken: string | null = null;
    let mountDoc = initialDoc;
    let mountPlugins = buildBasePlugins();

    const acquireCrdtSession = (): ChannelBlockYjsSession | null => {
      if (crdtSession) return crdtSession;
      if (dismissed || propsRef.current.mode !== "edit" || !propsRef.current.blockId) return null;
      const crdtConfig = propsRef.current.crdtSession;
      if (!crdtConfig || !crdtConfig.channelId || !crdtConfig.token) return null;
      const currentUser = authUserRef.current;
      const displayName = currentUser?.name?.trim()
        || currentUser?.email?.split("@")[0]?.trim()
        || "You";
      const resolvedColor = crdtConfig.userColor
        || resolveWorkingCursorColor({
          kind: "user",
          id: currentUser?.id ?? "me",
          name: displayName,
        });
      const sessionInput = {
        channelId: crdtConfig.channelId,
        blockId: propsRef.current.blockId,
        token: crdtConfig.token,
        user: {
          ...(currentUser?.id ? { id: currentUser.id } : {}),
          name: displayName,
          color: resolvedColor,
        },
      };
      crdtChannelId = crdtConfig.channelId;
      crdtBlockId = propsRef.current.blockId;
      crdtToken = crdtConfig.token;
      if (crdtConfig.sessionPool) {
        crdtPoolRef = crdtConfig.sessionPool;
        crdtSession = crdtConfig.sessionPool.acquire(
          sessionInput,
          (input) => new ChannelBlockYjsSession(input),
        ).session;
      } else {
        crdtSession = new ChannelBlockYjsSession(sessionInput);
        crdtSession.start();
      }
      crdtSession.bindComposingGate(() => imeGuard.isComposing());
      return crdtSession;
    };

    const shouldEagerlyAcquireCrdt = !isPersistentEdit()
      || propsRef.current.autoFocus !== false
      || Boolean(propsRef.current.initialDirty);

    if (shouldEagerlyAcquireCrdt && propsRef.current.mode === "edit" && propsRef.current.blockId) {
      const initialCrdt = acquireCrdtSession();
      if (initialCrdt) {
        const expectedEntityVersion = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
        const isFrameZeroLaggingCrdt =
          expectedEntityVersion > 0
          && initialCrdt.entityVersion > 0
          && initialCrdt.entityVersion < expectedEntityVersion;
        const canMountCrdtFrameZero = Boolean(
          initialCrdt.synced
          && !initialCrdt.fallback
          && !isFrameZeroLaggingCrdt
          && initialCrdt.fragment.length > 0
          && !propsRef.current.initialDirty
          && propsRef.current.initialBaselineBody === undefined,
        );
        if (canMountCrdtFrameZero) {
          mountDoc = yXmlFragmentToProseMirrorRootNode(initialCrdt.fragment, pageSchema);
          mountPlugins = [...buildCrdtPlugins(initialCrdt), ...mountPlugins];
          crdtAttached = true;
          const frameZeroMd = editableMarkdownOf(mountDoc);
          baselineMarkdown = frameZeroMd;
          lastConfirmedServerBody = frameZeroMd;
          lastNotifiedServerBody = frameZeroMd;
          preHttpCommitServerBody = frameZeroMd;
          setDraftText(frameZeroMd);
          setLandedDraft(frameZeroMd);
          setIsEmptyDoc(frameZeroMd.trim().length === 0);
        }
      }
    }

    const staticInitialSelection = resolveStaticInitialSelection(mountDoc, propsRef.current.initialCaret, {
      defaultToStart: isPersistentEdit() && propsRef.current.autoFocus === false,
    });
    // Build ProseMirror's initial DOM (130+ classes, attributes, nodes, syntax inks)
    // detached off-DOM, then attach in one atomic appendChild so Blink never runs
    // per-class style invalidation or MutationObserver floods on a live subtree.
    let mountedEditorDom: HTMLElement | null = null;
    const view: EditorView = new EditorView((dom) => {
      mountedEditorDom = dom;
    }, {
      state: EditorState.create({
        schema: pageSchema,
        doc: mountDoc,
        ...(staticInitialSelection ? { selection: staticInitialSelection } : {}),
        plugins: mountPlugins,
      }),
      attributes: {
        class: cn(
          LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS,
          RICH_MESSAGE_CLASS_NAME,
        ),
        role: "textbox",
        "aria-multiline": "true",
        ...(propsRef.current.ariaLabel ? { "aria-label": propsRef.current.ariaLabel } : {}),
        spellcheck: "true",
        "data-live-block-editor": propsRef.current.mode,
        ...(propsRef.current.blockId ? { "data-live-block-id": propsRef.current.blockId } : {}),
        ...(propsRef.current.afterBlockId ? { "data-live-after-block-id": propsRef.current.afterBlockId } : {}),
        ...(propsRef.current.underBlockId ? { "data-live-under-block-id": propsRef.current.underBlockId } : {}),
      },
      nodeViews: createSharedDocumentNodeViews(
        {
          image: liveBlockImageView(
            () => imageResolverRef.current,
            imageViewsRef.current,
            {
              mount: (element, target) => attachmentPortals.mount(element, target),
              unmount: (element) => attachmentPortals.unmount(element),
            },
          ),
          code_block: liveBlockCodeBlockView(() => propsRef.current.blockFoldStore),
        },
        { getBlockFoldStore: () => propsRef.current.blockFoldStore },
      ),
      decorations(state) {
        const mentions = mentionDecorations(state);
        const comments = commentDecorationsRef.current(state.doc);
        return comments.length > 0 ? mentions.add(state.doc, comments) : mentions;
      },
      handleKeyDown: (_view, event) => {
        if (imeGuard.handleKeyDown(event)) return false;
        if (isImeBusy()) return false;
        if (!propsRef.current.completion?.enabled || !completionRef.current.isCompletionOpen) return false;
        return completionRef.current.handleCompletionKeyDown(keyEvent(event));
      },
      handleTextInput: (inputView, from, _to, text) => {
        if (isImeBusy(inputView)) return false;
        ensureStagedAppendAnchor(inputView);
        if (
          propsRef.current.stagedAppendMarkdown
          && inputView.state.selection.empty
          && from >= Selection.atEnd(inputView.state.doc).from
          && text.length > 0
        ) {
          if (insertStagedAppendAtEnd(inputView, text)) {
            scheduleAutoCommit(inputView);
            return true;
          }
        }
        return false;
      },
      handlePaste: (pasteView, event) => {
        const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
        if (!uploader) return false;
        const files = extractTransferFiles(event.clipboardData);
        if (files.length === 0) {
          const bridge = getDesktopBridge();
          if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) {
            return false;
          }
          const fallbackPlainText = event.clipboardData
            ? (event.clipboardData.getData("text/plain") || event.clipboardData.getData("text"))
            : "";
          event.preventDefault();
          void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles, error }) => {
            if (dismissed || pasteView.isDestroyed) return;
            if (nativeFiles.length > 0) {
              uploadFiles(nativeFiles);
              return;
            }
            if (error) {
              setCommitError(error);
              return;
            }
            if (fallbackPlainText) {
              const { from, to } = pasteView.state.selection;
              pasteView.dispatch(sealKernelTransaction(pasteView.state.tr.insertText(fallbackPlainText, from, to)));
            }
          });
          return true;
        }
        // Copying files from Finder/Explorer can also put their filenames in text/plain;
        // if clipboard holds unrelated non-filename text alongside a non-image file, paste the text instead.
        const plainText = event.clipboardData?.getData("text/plain").trim() ?? "";
        const names = new Set(files.map((file) => file.name).filter(Boolean));
        if (plainText && !plainText.split(/\r?\n/u).every((line) => names.has(line.trim()))) {
          const allImages = files.every((file) => file.type.startsWith("image/"));
          if (!allImages) return false;
        }
        event.preventDefault();
        uploadFiles(files);
        return true;
      },
      handleDrop: (_view, event) => {
        const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
        if (!uploader || !event.dataTransfer) return false;
        const files = extractTransferFiles(event.dataTransfer);
        if (files.length === 0) return false;
        event.preventDefault();
        event.stopPropagation();
        uploadFiles(files);
        return true;
      },
      handleDOMEvents: {
        ...imeGuard.domEvents,
        touchstart: (touchView, event) => {
          if (!isPersistentEdit()) return false;
          const target = event.target instanceof Element ? event.target : null;
          if (target?.closest("[data-memory-embed='true']") && !touchView.dom.closest("[data-memory-embed='true']")) {
            return false;
          }
          const touch = (event as TouchEvent).touches?.[0];
          armPointerDownEditIntent({
            targetKey: propsRef.current.draftId,
            anchor: null,
            clientX: touch?.clientX ?? 0,
            clientY: touch?.clientY ?? 0,
          }, touchView.dom.ownerDocument);
          return false;
        },
        pointerdown: (ptrView, event) => {
          propsRef.current.onUserInputEngaged?.();
          const pe = event as PointerEvent;
          if (!isPersistentEdit() || pe.button !== 0) return false;
          const target = event.target instanceof Element ? event.target : null;
          if (target?.closest("[data-memory-embed='true']") && !ptrView.dom.closest("[data-memory-embed='true']")) {
            return false;
          }
          pointerDownActive = true;
          const clickedCell = !ptrView.hasFocus() ? target?.closest<HTMLElement>("td, th") ?? null : null;
          pendingUnfocusedCellClick = clickedCell && ptrView.dom.contains(clickedCell)
            ? { left: pe.clientX, top: pe.clientY, cell: clickedCell }
            : null;
          armPointerDownEditIntent({
            targetKey: propsRef.current.draftId,
            anchor: null,
            clientX: pe.clientX,
            clientY: pe.clientY,
          }, ptrView.dom.ownerDocument);
          // Warm the CRDT transport on pointerdown without mutating EditorState mid-click,
          // so the browser's click caret lands cleanly inside table cells before Yjs attaches.
          if (!crdtSession) acquireCrdtSession();
          return false;
        },
        click: (clickedView, event) => {
          const target = event.target instanceof Element ? event.target : null;
          if (target?.closest("[data-flow-embed-slot-key], [data-inline-comment-slot], [data-live-block-collab-cursor]")) {
            return false;
          }
          if (isPersistentEdit() && isCrossDocumentPointerIntent(propsRef.current.draftId, clickedView.dom.ownerDocument)) {
            event.preventDefault();
            event.stopPropagation();
            clearPointerDownEditIntent(clickedView.dom.ownerDocument);
            clickedView.dom.blur();
            return true;
          }
          const anchor = target?.closest<HTMLAnchorElement>("a[href]");
          if (!anchor || !clickedView.dom.contains(anchor)) return false;
          event.preventDefault();
          if ((event as MouseEvent).button !== 0 || !clickedView.dom.ownerDocument.getSelection()?.isCollapsed) {
            return true;
          }
          if (!["http:", "https:", "mailto:", "tel:"].includes(anchor.protocol)) return true;
          if (propsRef.current.onOpenInternalAppLink?.(anchor.href)) return true;
          window.open(anchor.href, "_blank", "noopener,noreferrer");
          return true;
        },
        focus: (focusedView) => {
          if (isPersistentEdit() && isCrossDocumentPointerIntent(propsRef.current.draftId, focusedView.dom.ownerDocument)) {
            clearPointerDownEditIntent(focusedView.dom.ownerDocument);
            focusedView.dom.blur();
            return true;
          }
          hadFocusSinceMount = true;
          attachActiveWindowListeners();
          ensureKeepaliveTimer();
          setEditorFocused(true);
          setEditorView((prev) => (prev === focusedView ? prev : focusedView));
          focusedView.dom.dataset.liveBlockFocused = "true";
          propsRef.current.onFocusChange?.(true);
          if (isPersistentEdit()) {
            // If focus came from an active pointer click, wait for pointerup/mouseup so
            // Chromium & ProseMirror finish placing the click caret before Yjs attaches.
            if (!crdtSession) acquireCrdtSession();
            if (!pointerDownActive) {
              queueMicrotask(() => {
                if (!dismissed && !view.isDestroyed && view.hasFocus()) {
                  ensureCrdtSession();
                }
              });
            }
            if (propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
              reportedEditingCursor = true;
              reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
            }
          }
          syncSelectionBarRef.current(focusedView);
          const cmds = commandStateOf(focusedView.state);
          if (cmds.inline.length > 0 || cmds.fences.length > 0 || cmds.hasDeletedCommand) {
            focusedView.setProps({});
          }
          return false;
        },
        mouseup: (mouseView) => {
          const wasPointerDown = pointerDownActive;
          const cellClick = pendingUnfocusedCellClick;
          pointerDownActive = false;
          pendingUnfocusedCellClick = null;
          if (isPersistentEdit() && cellClick && !dismissed && !mouseView.isDestroyed) {
            const domSel = mouseView.dom.ownerDocument.getSelection();
            const anchorEl = domSel?.anchorNode instanceof Element ? domSel.anchorNode : domSel?.anchorNode?.parentElement;
            if ((!domSel || domSel.isCollapsed) && (!anchorEl || !cellClick.cell.contains(anchorEl))) {
              const targetSel = resolveInitialSelection(mouseView, {
                kind: "coords",
                left: cellClick.left,
                top: cellClick.top,
              });
              mouseView.dispatch(
                mouseView.state.tr
                  .setSelection(targetSel)
                  .setMeta("liveBlockSync", true),
              );
            }
          }
          if (isPersistentEdit() && (wasPointerDown || cellClick)) {
            queueMicrotask(() => {
              if (!dismissed && !mouseView.isDestroyed && mouseView.hasFocus()) {
                ensureCrdtSession();
              }
            });
          }
          syncSelectionBarRef.current(mouseView);
          if (!mouseView.hasFocus()) {
            window.requestAnimationFrame(() => {
              if (!mouseView.isDestroyed) syncSelectionBarRef.current(mouseView);
            });
          }
          return false;
        },
        pointerup: (pointerView) => {
          syncSelectionBarRef.current(pointerView);
          if (!pointerView.hasFocus()) {
            window.requestAnimationFrame(() => {
              if (!pointerView.isDestroyed) syncSelectionBarRef.current(pointerView);
            });
          }
          return false;
        },
        keyup: (keyView) => {
          syncSelectionBarRef.current(keyView);
          return false;
        },
        blur: (_view, event) => {
          if (host.closest?.(`[${TIMELINE_HOST_REPARENTING_ATTR}="true"]`)) {
            return false;
          }
          const nextFocus = (event as FocusEvent).relatedTarget;
          if (isInsideEditorSurface(nextFocus instanceof Node ? nextFocus : null)) {
            return false;
          }
          const attachmentPickerOpen = isAttachmentPickerActive();
          if (
            shouldKeepLiveBlockOpenOnBlur({
              hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
              hasRelatedTarget: nextFocus instanceof Node,
              pointerDownOutside,
              attachmentPickerOpen,
            })
          ) {
            if (!attachmentPickerOpen) {
              restoreFocusOnWindowReturn = true;
              if (uploadingCountRef.current === 0) {
                commitIfDirty("pause", false);
              }
            }
            return false;
          }
          if (propsRef.current.completion?.enabled) {
            completionRef.current.setCursor(-1);
          }
          if (armedDeleteRef.current) setArmedDeleteState(null);
          setMentionQuery(null);
          setSelectionBar(null);
          setTableToolbarPos(null);
          delete _view.dom.dataset.liveBlockFocused;
          setEditorFocused(false);
          propsRef.current.onFocusChange?.(false);
          pendingBlurCommit = true;
          // While a pointer press is in flight outside this editor, defer
          // closing/shrinking until after pointerup + click so clicking another
          // block or the tail below never gets eaten by a layout shift.
          if (!pointerDownOutside) {
            scheduleBlurCommit();
          }
          return false;
        },
      },
      // Called as the view (possibly while it is still being constructed, e.g. when frame-zero
      // warm CRDT mounts ySyncPlugin and its view() lifecycle calls _forceRerender() synchronously).
      dispatchTransaction(this: EditorView, transaction: Transaction) {
        if (imeGuard.deferTransaction(transaction, this, [yCursorPluginKey, referencesKey, programsKey, remoteChangesKey, flowInlineEmbedsKey, externalWorkingCursorsKey])) {
          return;
        }
        const applied = applyLiveBlockTransaction(this, transaction);
        if (!applied) return;
        if ((transaction.docChanged || transaction.selectionSet) && armedDeleteRef.current) {
          setArmedDeleteState(null);
        }
        if (transaction.docChanged || transaction.selectionSet || transaction.storedMarksSet) {
          localCursorSyncRef.current?.();
          syncSelectionBarRef.current(this);
        }
        const { before, next: nextState } = applied;
        if (transaction.docChanged) {
          tcbDomEnvelope?.markTransactionApplied(transaction);
          notifyCommentDocChangedRef.current(this);
          const ySyncMeta = transaction.getMeta(ySyncPluginKey) as
            | { isChangeOrigin?: boolean; isUndoRedoOperation?: boolean }
            | undefined;
          const isRemoteYjsChange = Boolean(ySyncMeta?.isChangeOrigin && !ySyncMeta?.isUndoRedoOperation);
          const nextMd = editableMarkdownOf(nextState.doc);
          const nextInlineImageIds = inlineImageAttachmentIdsOfDoc(nextState.doc);
          updateInlineImageIds(nextInlineImageIds);
          if (!transaction.getMeta("liveBlockSync")) {
            for (const [pendingId, pendingItem] of pendingUploadsRef.current) {
              if (
                (pendingItem.kind === "image" || pendingItem.kind === "video")
                && !nextInlineImageIds.has(pendingId)
              ) {
                cancelPendingUpload(pendingId);
              }
            }
          }
          const currentAttached = attachedFilesRef.current;
          const removedImageIds = new Set<string>();
          for (const item of currentAttached) {
            const kind = detectLiveMediaKind(item);
            if ((kind === "image" || kind === "video") && !nextInlineImageIds.has(item.id)) {
              removedImageIds.add(item.id);
            }
          }
          const restoredImages: ChannelAttachment[] = [];
          for (const id of nextInlineImageIds) {
            if (!currentAttached.some((item) => item.id === id)) {
              const cached = knownUploadedImagesRef.current.get(id);
              if (cached) restoredImages.push(cached);
            }
          }
          if (removedImageIds.size > 0 || restoredImages.length > 0) {
            const nextAttached = [
              ...currentAttached.filter((item) => !removedImageIds.has(item.id)),
              ...restoredImages,
            ];
            attachedFilesRef.current = nextAttached;
            setAttachedFiles(nextAttached);
          }
          setIsEmptyDoc(nextMd.trim().length === 0);
          if (isRemoteYjsChange || transaction.getMeta("liveBlockAttachmentRewrite") || transaction.getMeta("liveBlockCrdtReconcile")) {
            if (isRemoteYjsChange && !hasUserDocChange) landBaseline(nextMd, this);
            setDraftText(nextMd);
            if (canPublishDraft()) {
              propsRef.current.onBodyChange?.(nextMd);
            }
            updateMentionMenu(this);
            return;
          }
          hasUserDocChange = true;
          lastUserInputAt = Date.now();
          if (!transaction.getMeta("liveBlockExternal") && !transaction.getMeta("liveBlockSync")) {
            propsRef.current.onUserInputEngaged?.();
          }
          if (pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
            scheduleCrdtAttach();
          }
          if (!crdtAttached && !transaction.getMeta("liveBlockUndo")) {
            history.record({ doc: before.doc, from: before.selection.from, to: before.selection.to });
          }
          if (!transaction.getMeta("liveBlockExternal")) {
            updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd));
            setDraftText(nextMd);
          }
          if (canPublishDraft()) {
            propsRef.current.onBodyChange?.(nextMd);
          }
          updateMentionMenu(this);
          if (!isImeBusy(this)) {
            emitDraft(true, false, this);
            reportConfirmedDraft(this);
            if (transaction.getMeta("liveBlockTaskToggle") && !this.hasFocus()) {
              commitIfDirty("pause", false);
            } else {
              scheduleAutoCommit(this);
            }
          }
        } else if (transaction.selectionSet) {
          if (!transaction.getMeta("liveBlockInit") && !transaction.getMeta("liveBlockSync")) {
            updateMentionMenu(this);
          }
          if (
            !isImeBusy(this)
            && !transaction.getMeta("liveBlockInit")
            && !transaction.getMeta("liveBlockSync")
            && (!isPersistentEdit() || this.hasFocus() || hasUserDocChange)
          ) {
            emitDraft(true, false, this, true);
          }
        }
      },
    });
    if (mountedEditorDom) {
      host.appendChild(mountedEditorDom);
    }
    viewRef.current = view;
    syncedProgramsRef.current = propsRef.current.programs;
    syncedReferenceTargetsRef.current = referenceTargetsRef.current;
    syncedInlineEmbedsRef.current = propsRef.current.inlineEmbeds;
    syncedCollabCursorRef.current = propsRef.current.collaborativeCursor;
    syncedCollabSelectionsRef.current = propsRef.current.collaborativeSelections;
    syncedExternalCursorsRef.current = propsRef.current.externalCursors;
    syncedExternalBodyRef.current = propsRef.current.initialBody;
    syncedMentionDecorationsRef.current = {
      mentionReadIndex: latestDecorationInputsRef.current.mentionIndex,
      busyInstances: latestDecorationInputsRef.current.busyInstances,
      currentUserIdentityId: latestDecorationInputsRef.current.currentUserIdentityId,
      referenceRanges: latestDecorationInputsRef.current.references,
      hasMentionToken: hasMentionTokenRef.current,
      invocationCandidateSignature: invocationCandidateSignatureRef.current,
    };
    if (
      !isPersistentEdit()
      || propsRef.current.autoFocus !== false
      || Boolean(propsRef.current.commentAnchors?.length)
      || Boolean(propsRef.current.focusRequest)
    ) {
      setEditorView(view);
    }
    const unregisterLiveView = registerLiveBlockEditorView(view.dom, view);

    (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = createMarkdownBlockComposerField({
      view,
      onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
      onFocusEndWithoutCompletion: () => {
        if (propsRef.current.completion?.enabled) {
          completionRef.current.dismissCompletion();
          completionRef.current.setCursor(-1);
        }
        setMentionQuery(null);
      },
    });
    completionFieldRef.current = createTextblockCompletionField({
      view,
      isDisabled: () => false,
      onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
    });

    applyExternalDraftRef.current = (nextBlockText, nextCursor, baseBlockText, selectedSpan) => {
      if (view.isDestroyed) return null;
      const snap = activeTextblockSnapshot(view.state);
      if (!snap) return null;
      const planned = planTextblockCompletionEdit({ snap, nextBlockText, nextCursor, baseBlockText, selectedSpan });
      if (planned.kind !== "apply") {
        return { blockText: snap.text, fullMarkdown: editableMarkdownOf(view.state.doc), allowSlash: snap.isFirstTopLevelBlock };
      }
      const tr = sealKernelTransaction(view.state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo));
      if (planned.targetCaretPos !== null) {
        const clamped = Math.max(0, Math.min(planned.targetCaretPos, tr.doc.content.size));
        tr.setSelection(TextSelection.near(tr.doc.resolve(clamped)));
      }
      tr.setMeta("liveBlockExternal", true);
      view.dispatch(tr);
      view.focus();
      const updatedSnap = activeTextblockSnapshot(view.state);
      activeCompletionBlockRef.current = updatedSnap;
      const fullMarkdown = editableMarkdownOf(view.state.doc);
      const selectedMdSpan = selectedSpan && planned.selectedLocalSpan
        ? resolveTextblockSelectionMarkdownSpan(view.state.doc, fullMarkdown, snap.blockStart, planned.selectedLocalSpan, selectedSpan.text)
        : undefined;
      return { blockText: updatedSnap?.text ?? nextBlockText, fullMarkdown, allowSlash: updatedSnap?.isFirstTopLevelBlock ?? snap.isFirstTopLevelBlock, selectedMdSpan };
    };

    applyMentionRef.current = (candidate: InlineMentionCandidate) => {
      if (!mentionQueryRef.current || view.isDestroyed) return;
      const insertText = `@${candidate.token} `;
      const result = dispatchPinnedCompletionFromLiveAnchor(view, insertText);
      setMentionQuery(null);
      view.focus();
      if (result.allowed) scheduleAutoCommit();
    };

    restoreTableScrollOffsets(view.dom, propsRef.current.initialTableScrollOffsets);
    tcbDomEnvelope = attachTcbDomInputEnvelope(view.dom, {
      readAuthoritativeText: () => (view.isDestroyed ? "" : view.state.doc.textContent),
      applyTrustedInsert: (from, to, text, txToken) => {
        if (view.isDestroyed || text.length === 0) return;
        // Dedup is enforced by transaction identity (`txToken`) inside `attachTcbDomInputEnvelope`,
        // NEVER by peeking at adjacent characters (so inserting a duplicate "字" at `a|字z` produces `a字字z`).
        const selFrom = view.state.selection.from;
        const pmFrom = from === to && flatTextOffsetOfProseMirrorPos(view.state.doc, selFrom) === from
          ? selFrom
          : proseMirrorPosOfFlatTextOffset(view.state.doc, from, from < to);
        const pmTo = to === from
          ? pmFrom
          : Math.max(pmFrom, proseMirrorPosOfFlatTextOffset(view.state.doc, to, false));
        view.dispatch(
          sealKernelTransaction(
            view.state.tr.insertText(text, pmFrom, pmTo),
            { txToken },
          ),
        );
      },
      applyHistoryIntent: (dir) => {
        if (dir === "undo") runUndo();
        else runRedo();
      },
      reconcileDomFromAuthoritative: () => {
        if (view.isDestroyed) return;
        // Force ProseMirror to re-sync DOM from authoritative `view.state.doc` without altering doc state.
        view.updateState(view.state);
      },
      onImeEffect: (effect) => {
        if (effect.kind === "emit_authored_insert" && !view.isDestroyed) {
          scheduleAutoCommit();
        }
      },
    });
    if (propsRef.current.programs?.length) {
      view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
    }
    if (!staticInitialSelection) {
      const initialSelection = resolveInitialSelection(view, propsRef.current.initialCaret);
      view.dispatch(view.state.tr.setSelection(initialSelection).setMeta("liveBlockInit", true));
    }
    const focusEditorView = () => {
      const preventScroll = channelEditFocusPreventScroll(
        propsRef.current.mode === "edit",
        propsRef.current.initialCaret?.kind === "coords"
          || (propsRef.current.initialCaret?.kind === "offset"
            && typeof propsRef.current.initialCaret.anchorViewportTop === "number"),
      );
      if (preventScroll) {
        view.dom.focus({ preventScroll: true });
      }
      view.focus();
    };
    const alignAnchoredCaretViewportTop = () => {
      const caret = propsRef.current.initialCaret;
      if (caret?.kind !== "offset" || typeof caret.anchorViewportTop !== "number") return;
      const scrollHost = view.dom.closest<HTMLElement>(".app-message-timeline, [data-virtuoso-scroller]");
      if (!scrollHost) return;
      try {
        const landed = view.coordsAtPos(view.state.selection.from);
        const residualDelta = landed.top - caret.anchorViewportTop;
        if (Math.abs(residualDelta) >= 0.5 && Math.abs(residualDelta) < 2000) {
          scrollHost.scrollTop = Math.max(0, scrollHost.scrollTop + residualDelta);
        }
      } catch {
        // Ignore coordsAtPos errors on detached/mocked DOM nodes.
      }
    };
    let focusRaf = 0;
    if (propsRef.current.autoFocus !== false) {
      focusEditorView();
      recommitFocusedSelection(view.dom);
      alignAnchoredCaretViewportTop();
      focusRaf = window.requestAnimationFrame(() => {
        focusRaf = 0;
        if (dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
        const active = document.activeElement;
        if (
          !active
          || active === document.body
          || active === document.documentElement
          || (propsRef.current.mode === "insert" && active instanceof HTMLButtonElement)
        ) {
          focusEditorView();
          recommitFocusedSelection(view.dom);
        }
      });
    }
    if (propsRef.current.completion?.enabled) {
      // Opening an existing block in edit mode (including post-pause promotion
      // from insert -> edit) must never spontaneously pop open `@` completion.
      if (propsRef.current.mode === "insert") {
        syncCompletionBlock(view);
      } else {
        activeCompletionBlockRef.current = null;
        completionRef.current.setCursor(-1);
      }
    }
    if (propsRef.current.initialFiles?.length) {
      uploadFiles(propsRef.current.initialFiles);
    }
    if (hasUserDocChange) {
      scheduleAutoCommit();
    }

    const bindCrdtEvents = () => {
      if (!crdtSession || crdtUnsubscribe) return;
      view.dom.dataset.liveBlockCrdt = crdtAttached
        ? "active"
        : crdtSession.fallback
          ? "fallback"
          : "connecting";
      crdtUnsubscribe = crdtSession.on((event) => {
        if (dismissed || view.isDestroyed) return;
        if (event.type === "synced") {
          scheduleCrdtAttach();
          return;
        }
        if (event.type === "fallback") {
          crdtFallback = true;
          view.dom.dataset.liveBlockCrdt = "fallback";
          return;
        }
        if (event.type === "committed") {
          const currentMd = currentMarkdown();
          const isStaleCommitNotice =
            !hasUserDocChange
            && event.body.trim() !== currentMd.trim()
            && baselineMarkdown.trim() === currentMd.trim();
          if (!isStaleCommitNotice) {
            lastConfirmedServerBody = event.body;
            if (!hasUserDocChange) {
              const alreadyLandedAll = pendingBlockCommands(baselineMarkdown, currentMd).length === 0;
              const stalePauseAck = alreadyLandedAll && pendingBlockCommands(event.body, currentMd).length > 0;
              if (!stalePauseAck) landBaseline(event.body);
            }
          }
          if (!crdtAttached && pendingCrdtAttach) {
            if (!hasLocalHttpCommit || event.body.trim() === lastConfirmedServerBody.trim()) {
              hasReceivedPostCommitSync = true;
            }
            scheduleCrdtAttach();
          }
          propsRef.current.crdtSession?.onCommitted?.(event.body, event.entityVersion);
          return;
        }
        if (event.type === "external_sync") {
          if (crdtAttached) {
            if (!hasUserDocChange) {
              const syncedNow = currentMarkdown();
              landBaseline(syncedNow);
              lastConfirmedServerBody = syncedNow;
            }
          } else {
            const syncedFragmentMd = crdtSession && crdtSession.fragment.length > 0
              ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(crdtSession.fragment, pageSchema))
              : "";
            if (!hasLocalHttpCommit || syncedFragmentMd.trim() === lastConfirmedServerBody.trim()) {
              hasReceivedPostCommitSync = true;
            }
            if (pendingCrdtAttach) {
              scheduleCrdtAttach();
            }
          }
          propsRef.current.crdtSession?.onExternalSync?.({
            entityVersion: event.entityVersion,
            authorLabel: event.authorLabel,
            hadConflict: event.hadConflict,
          });
          return;
        }
        if (event.type === "closed") {
          if (isPersistentEdit()) {
            detachCrdtIfIdle();
            return;
          }
          dismissed = true;
          clearTimers();
          emitDraft(false, true);
          propsRef.current.onCancel();
          return;
        }
        if (event.type === "error") {
          if (!crdtAttached) {
            crdtFallback = true;
            view.dom.dataset.liveBlockCrdt = "fallback";
          } else {
            setCommitError(event.message);
          }
        }
      });
      if (!crdtAttached && !crdtFallback && crdtSession.synced) {
        scheduleCrdtAttach();
      }
    };

    ensureCrdtSession = () => {
      if (dismissed || view.isDestroyed) return;
      if (!crdtSession) {
        acquireCrdtSession();
      }
      bindCrdtEvents();
    };

    detachCrdtIfIdle = () => {
      if (!isPersistentEdit() || view.isDestroyed || !crdtSession) return;
      if (view.hasFocus() || hasUserDocChange || writeLoop.isInFlight()) return;
      if (crdtAttachTimer !== null) {
        window.clearTimeout(crdtAttachTimer);
        crdtAttachTimer = null;
      }
      if (crdtSyncWaitTimer !== null) {
        window.clearTimeout(crdtSyncWaitTimer);
        crdtSyncWaitTimer = null;
      }
      crdtUnsubscribe?.();
      crdtUnsubscribe = null;
      if (crdtAttached) {
        const preservedDoc = view.state.doc;
        crdtAttached = false;
        const baseState = EditorState.create({
          schema: pageSchema,
          doc: preservedDoc,
          plugins: buildBasePlugins(),
        });
        view.updateState(baseState);
        if (propsRef.current.programs?.length) {
          view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
        }
      }
      pendingCrdtAttach = false;
      crdtFallback = false;
      delete view.dom.dataset.liveBlockCrdt;
      const sessionToRelease = crdtSession;
      crdtSession = null;
      sessionToRelease.bindComposingGate(null);
      const shouldDrainFlush = flushedBeforeDestroy || sessionToRelease.hasPendingFlush;
      if (
        crdtPoolRef
        && crdtChannelId
        && crdtBlockId
        && crdtToken
        && sessionToRelease.canPark()
      ) {
        crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, sessionToRelease, {
          drainFlush: shouldDrainFlush,
        });
      } else {
        if (crdtPoolRef && crdtChannelId && crdtBlockId) {
          crdtPoolRef.evict(crdtChannelId, crdtBlockId);
        }
        sessionToRelease.destroy({ drainFlush: shouldDrainFlush });
      }
    };

    focusEditorAtRef.current = (caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => {
      if (dismissed || view.isDestroyed) return;
      if (bodyOverride !== undefined) {
        const nextDoc = buildInitialDoc(bodyOverride);
        const nextMd = editableMarkdownOf(nextDoc);
        const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
        if (diffTr) {
          diffTr.setMeta("liveBlockSync", true);
          diffTr.setMeta("liveBlockExternal", true);
          view.dispatch(sealKernelTransaction(diffTr));
        }
        const resolvedBase = baselineBody !== undefined ? editableMarkdownOf(buildInitialDoc(baselineBody)) : nextMd;
        landBaseline(resolvedBase);
        lastConfirmedServerBody = nextMd;
        lastNotifiedServerBody = nextMd;
        preHttpCommitServerBody = resolvedBase;
        hasUserDocChange = nextMd.trim() !== resolvedBase.trim();
        setDraftText(nextMd);
        setIsEmptyDoc(nextMd.trim().length === 0);
      }
      const targetSel = resolveInitialSelection(view, caret);
      view.dispatch(view.state.tr.setSelection(targetSel).setMeta("liveBlockInit", true));
      view.dom.focus({ preventScroll: true });
      view.focus();
      recommitFocusedSelection(view.dom);
      ensureCrdtSession();
    };

    syncExternalBodyRef.current = (nextBody: string) => {
      if (!isPersistentEdit() || dismissed || view.isDestroyed) return;
      if (view.hasFocus() || hasUserDocChange || crdtAttached || writeLoop.isInFlight()) return;
      const nextDoc = buildInitialDoc(nextBody, docCacheRef.current);
      const nextMd = editableMarkdownOf(nextDoc);
      const currentMd = editableMarkdownOf(view.state.doc);
      if (nextMd === currentMd && nextDoc.eq(view.state.doc)) return;
      const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
      if (diffTr) {
        diffTr.setMeta("liveBlockSync", true);
        diffTr.setMeta("liveBlockExternal", true);
        view.dispatch(sealKernelTransaction(diffTr));
      }
      landBaseline(nextMd);
      lastConfirmedServerBody = nextMd;
      lastNotifiedServerBody = nextMd;
      preHttpCommitServerBody = nextMd;
      setDraftText(nextMd);
      setIsEmptyDoc(nextMd.trim().length === 0);
    };

    if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
      if (!propsRef.current.suppressChannelPresence && (!isPersistentEdit() || propsRef.current.autoFocus !== false)) {
        reportedEditingCursor = true;
        reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
      }
      if (crdtSession) {
        bindCrdtEvents();
      }
    }
    const unsubscribeAttachmentPicker = subscribeNativeAttachmentPanel(() => {
      if (dismissed || view.isDestroyed) return;
      if (isAttachmentPickerActive()) {
        writeLoop.cancelTimers();
        pendingBlurCommit = false;
        if (blurCommitTimer !== null) {
          window.clearTimeout(blurCommitTimer);
          blurCommitTimer = null;
        }
        return;
      }
      if (uploadingCountRef.current === 0 && hasUserDocChange) {
        scheduleAutoCommit();
      }
    });
    if (
      !propsRef.current.suppressChannelPresence
      && (
        isPersistentEdit()
          ? (propsRef.current.autoFocus !== false || hasUserDocChange)
          : (propsRef.current.mode === "edit" || hasUserDocChange || currentMarkdown().trim().length > 0)
      )
    ) {
      emitDraft(true, true);
      ensureKeepaliveTimer();
    }

    return () => {
      if (materializeLeadRef) {
        materializeLeadRef.current = null;
      }
      if (seedEarlyInputRef) {
        seedEarlyInputRef.current = null;
      }
      if (propsRef.current.onCaptureTableScrollOffsets && docHasTable(view.state.doc)) {
        propsRef.current.onCaptureTableScrollOffsets(captureTableScrollOffsets(view.dom));
      }
      detachActiveWindowListeners();
      unsubscribeAttachmentPicker();
      if (focusRaf) window.cancelAnimationFrame(focusRaf);
      const untouchedPersistent = isPersistentEdit() && !hasUserDocChange && !hadFocusSinceMount;
      const blurredBeforeUnmount =
        pendingBlurCommit
        || deferredCommitAfterIme !== null
        || (!view.isDestroyed && !view.hasFocus());
      const activeImeComposing =
        !untouchedPersistent
        && !blurredBeforeUnmount
        && (imeGuard.isComposing() || (!view.isDestroyed && view.composing));
      if (!untouchedPersistent && !view.isDestroyed && !activeImeComposing) {
        // Verify pending DOM batch against the captured trusted `beforeinput` envelope
        // before reading `DOMObserver`, purging any untrusted DOM tamper while preserving
        // finalized trusted user edits.
        tcbDomEnvelope?.verifyDomBatchOrRecover(readEditableDomText(view.dom));
        flushViewDomObserver(view);
      }
      const currentMdOnUnmount = view.isDestroyed ? "" : currentMarkdown();
      const isBoundOrEdit = propsRef.current.mode === "edit" || boundBlockId !== null;
      const unsentOnUnmount = isBoundOrEdit
        ? attachedFilesRef.current.filter((item) => !committedAttachmentIds.has(item.id))
        : attachedFilesRef.current;
      const remainingExistingFileAttachmentsOnUnmount = (propsRef.current.existingAttachments ?? [])
        .filter((item) => detectLiveMediaKind(item) === "file")
        .length;
      const canDeleteEmptyOnUnmount = Boolean(
        (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
        || (boundBlockId !== null && propsRef.current.onDeleteBoundBlock),
      );
      const hasEmptyDeleteOnUnmount =
        isBoundOrEdit
        && canDeleteEmptyOnUnmount
        && hasUserDocChange
        && currentMdOnUnmount.trim().length === 0
        && unsentOnUnmount.length === 0
        && remainingExistingFileAttachmentsOnUnmount === 0;
      const hasPendingSettleOnUnmount =
        (pendingEditNotifySettle && propsRef.current.mode === "edit")
        || (pendingAutoSummonSettle && isBoundOrEdit && isZeroAgentChannel());
      const hasDirtyOnUnmount =
        (currentMdOnUnmount.trim().length > 0 && currentMdOnUnmount.trim() !== baselineMarkdown.trim())
        || unsentOnUnmount.length > 0
        || (hasUserDocChange && (currentMdOnUnmount.trim().length > 0 || unsentOnUnmount.length > 0))
        || hasPendingSettleOnUnmount
        || hasEmptyDeleteOnUnmount;
      const unmountAction = liveInsertUnmountFlushAction({
        dismissed,
        activeImeComposing,
        uploading: uploadingCountRef.current > 0,
        hasDirtyContent: hasDirtyOnUnmount,
        isBoundOrEdit,
        committing: writeLoop.isInFlight(),
        shouldCommitOnUnmount: propsRef.current.shouldCommitOnUnmount?.() ?? true,
      });
      if (unmountAction === "commit_now") {
        pendingBlurCommit = false;
        imeGuard.destroy();
        crdtSession?.bindComposingGate(null);
        const flushed = commitIfDirty("blur", propsRef.current.mode === "insert" && boundBlockId === null);
        if (flushed && isCrdtActive()) {
          flushedBeforeDestroy = true;
        }
      } else if (unmountAction === "capture_for_inflight") {
        pendingBlurCommit = false;
        unmountFlushSnapshot = {
          markdown: currentMdOnUnmount,
          attachments: unsentOnUnmount,
          picks: picksRef.current,
          pendingNotifySettle: hasPendingSettleOnUnmount || propsRef.current.mode === "edit",
        };
      } else {
        if (!dismissed && hasDirtyOnUnmount && canPublishDraft()) {
          propsRef.current.onBodyChange?.(currentMdOnUnmount);
        }
        if (!activeImeComposing) {
          crdtSession?.bindComposingGate(null);
        }
      }
      deferredCommitAfterIme = null;
      if (!dismissed) {
        dismissed = true;
        if (emittedActiveDraft) {
          emitDraft(false, true);
        }
      }
      writeLoop.stop();
      clearTimers();
      tcbDomEnvelope?.destroy();
      tcbDomEnvelope = null;
      imeGuard.destroy();
      if (imeGuardRef.current === imeGuard) imeGuardRef.current = null;
      crdtUnsubscribe?.();
      crdtUnsubscribe = null;
      releaseBoundOwnership();
      if (reportedEditingCursor && propsRef.current.mode === "edit" && propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
        reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
      }
      const pendingPreviewUrlsToRevoke: string[] = [];
      for (const item of activePendingUploads.values()) {
        item.controller.abort();
        item.request?.abort();
        if (item.previewUrl) pendingPreviewUrlsToRevoke.push(item.previewUrl);
      }
      activePendingUploads.clear();
      activeCommittedAttachmentsByPlace.clear();
      uploadingCountRef.current = 0;
      delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
      if (uploadHandle?.current === liveUploadHandle) {
        uploadHandle.current = null;
      }
      completionFieldRef.current = null;
      activeCompletionBlockRef.current = null;
      viewRef.current = null;
      setEditorView(null);
      unregisterLiveView();
      delete view.dom.dataset.liveBlockFocused;
      // Destroy ProseMirror view BEFORE parking and before revoking preview URLs so
      // ySyncPlugin detaches cleanly and `<video>` NodeViews release hardware decoders first.
      view.destroy();
      if (view.dom.parentNode === host) {
        host.removeChild(view.dom);
      }
      for (const url of pendingPreviewUrlsToRevoke) {
        URL.revokeObjectURL(url);
      }
      if (crdtSession) {
        const shouldDrainFlush = flushedBeforeDestroy || crdtSession.hasPendingFlush;
        if (
          !skipParkOnUnmount
          && crdtPoolRef
          && crdtChannelId
          && crdtBlockId
          && crdtToken
          && !crdtFallback
          && crdtSession.canPark()
        ) {
          crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, crdtSession, {
            drainFlush: shouldDrainFlush,
          });
        } else {
          if (crdtPoolRef && crdtChannelId && crdtBlockId) {
            crdtPoolRef.evict(crdtChannelId, crdtBlockId);
          }
          crdtSession.destroy({ drainFlush: shouldDrainFlush });
        }
        crdtSession = null;
      }
    };
  }, [attachmentPortals, collabCursorRegistry, invocationPortals, mentionFacePortals, props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId]);

  useLayoutEffect(() => {
    if (props.commentAnchors?.length && !editorView && viewRef.current && !viewRef.current.isDestroyed) {
      setEditorView(viewRef.current);
    }
  }, [props.commentAnchors?.length, editorView]);

  useEffect(() => {
    const current = viewRef.current;
    if (!current || current.isDestroyed || !props.programs) return;
    if (syncedProgramsRef.current === props.programs) return;
    syncedProgramsRef.current = props.programs;
    current.dispatch(current.state.tr.setMeta(programsKey, buildProgramsMap(props.programs)));
  }, [props.programs]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (
      !view
      || view.isDestroyed
      || (imeGuardRef.current?.isBusy(view) ?? view.composing)
      || (!hasMentionToken && !referenceRanges?.length)
    ) {
      return;
    }
    const prev = syncedMentionDecorationsRef.current;
    if (
      prev
      && prev.mentionReadIndex === mentionReadIndex
      && prev.busyInstances === busyInstances
      && prev.currentUserIdentityId === currentUserIdentityId
      && prev.referenceRanges === referenceRanges
      && prev.hasMentionToken === hasMentionToken
      && prev.invocationCandidateSignature === invocationCandidateSignature
    ) {
      return;
    }
    syncedMentionDecorationsRef.current = {
      mentionReadIndex,
      busyInstances,
      currentUserIdentityId,
      referenceRanges,
      hasMentionToken,
      invocationCandidateSignature,
    };
    decorationInputsRef.current = latestDecorationInputsRef.current;
    view.setProps({});
  }, [mentionReadIndex, busyInstances, currentUserIdentityId, referenceRanges, hasMentionToken, invocationCandidateSignature]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed || !referenceTargets) return;
    if (syncedReferenceTargetsRef.current === referenceTargets) return;
    syncedReferenceTargetsRef.current = referenceTargets;
    // Routed through dispatchTransaction -> imeGuard.deferTransaction so IME never drops a refresh.
    view.dispatch(view.state.tr.setMeta(referencesKey, true));
  }, [referenceTargets]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed) return;
    if (syncedInlineEmbedsRef.current === props.inlineEmbeds) return;
    syncedInlineEmbedsRef.current = props.inlineEmbeds;
    view.dispatch(view.state.tr.setMeta(flowInlineEmbedsKey, true));
  }, [props.inlineEmbeds]);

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
  }, [props.collaborativeCursor, props.collaborativeSelections]);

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
  }, [props.externalCursors]);

  useEffect(() => {
    if (!props.persistent || props.mode !== "edit") return;
    if (syncedExternalBodyRef.current === props.initialBody) return;
    syncedExternalBodyRef.current = props.initialBody;
    syncExternalBodyRef.current(props.initialBody);
  }, [props.initialBody, props.persistent, props.mode]);

  useEffect(() => {
    const req = props.focusRequest;
    if (!req || req.seed === lastAppliedFocusSeedRef.current) return;
    lastAppliedFocusSeedRef.current = req.seed;
    focusEditorAtRef.current(req.caret, req.bodyOverride, req.baselineBody);
  }, [props.focusRequest, editorView]);

  useEffect(() => {
    if (!completion.isCompletionOpen && !completion.isCompletionLoading) {
      resumeAutoCommitRef.current();
    }
  }, [completion.isCompletionLoading, completion.isCompletionOpen]);

  useEffect(() => {
    setMentionIndex((index) => (filteredMentions.length === 0 ? 0 : Math.min(index, filteredMentions.length - 1)));
  }, [filteredMentions.length]);

  const selectedAgents = useMemo(
    () => picks?.bindings.filter(isAgentBinding) ?? [],
    [picks],
  );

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

  return (
    <div
      ref={wrapRef}
      className={cn("relative min-w-0 max-w-full", props.className)}
      data-live-block-editor-wrap={props.mode}
      onClick={(event) => event.stopPropagation()}
    >
      {selectedAgents.length > 0 && (
        <div aria-label="Selected Agents" className="sr-only">
          {selectedAgents.map((binding) => (
            <span key={`${binding.start}:${binding.end}`}>
              {binding.label ?? binding.text}
            </span>
          ))}
        </div>
      )}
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
      <div ref={editorHostWrapRef} className="relative min-w-0 max-w-full">
        {props.placeholder && isEmptyDoc && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 mt-0.5 text-[15px] leading-[1.75] text-muted-foreground/45 select-none"
          >
            {props.placeholder}
          </div>
        )}
        <div ref={hostRef} className="min-w-0 max-w-full" />
        {commentPortals}
        {tableToolbarPos && (
          <DocumentTableToolbar
            position={tableToolbarPos}
            testId="live-block-table-tools"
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
              onClick: () => {
                const current = viewRef.current;
                if (!current || current.isDestroyed) return;
                const { from, to, head } = current.state.selection;
                const quote = current.state.doc.textBetween(from, to, " ").replace(/\s+/gu, " ").trim();
                if (quote.length < 2) return;
                const offsets = markdownCursorOffsetsOf(current.state.doc, from, to, head);
                const rawRange = offsets.selectionEnd > offsets.selectionStart
                  ? { start: offsets.selectionStart, end: offsets.selectionEnd }
                  : undefined;
                const range = findAnchorQuoteRange(offsets.markdown, quote, rawRange) ?? rawRange;
                if (!range) return;
                setSelectionBar(null);
                props.onStartComment?.({ quote, range });
              },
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
            face={localCursorIdentity.face}
            hasPlaceholder={Boolean(props.placeholder && isEmptyDoc)}
            editable
            // A name flag above an empty insertion would cover the previous line.
            hideFlag={Boolean(selectionBar?.hideLocalCursorFlag || (props.mode === "insert" && !props.startsConversation && isEmptyDoc))}
            typingStatusText={props.mode === "edit" ? "正在改" : "正在写"}
            idleStatusText={props.mode === "edit" ? "在看" : "正在写"}
          />
        )}
      </div>
      {/* Images/videos render only as inline document nodes (same as read). Non-media files stay as chips. */}
      {(
        attachedFiles.some((file) => detectLiveMediaKind(file) === "file" && !inlineImageIds.has(file.id))
        || pendingUploads.some((item) => item.kind === "file")
      ) && (
        <div
          className="mt-2 flex w-full max-w-[min(42rem,100%)] min-w-0 flex-wrap gap-2"
          data-testid="live-block-attachments"
        >
          {attachedFiles
            .filter((file) => detectLiveMediaKind(file) === "file" && !inlineImageIds.has(file.id))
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
        <div className="mt-1 text-xs font-medium text-destructive" role="alert">
          {commitError}
        </div>
      )}
      {(props.showAttachButton ?? props.mode === "insert") && (props.onUploadFile || props.onUploadImage) && (
        <div
          ref={attachMenuRef}
          className={cn(
            "relative mt-1.5 flex items-center text-muted-foreground",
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
      <LiveBlockCollaborativeCursorPortals registry={collabCursorRegistry} />
      <LiveBlockInvocationPortals
        portals={invocationPortals}
        text={draftText}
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
