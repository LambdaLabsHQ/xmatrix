"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type MutableRefObject } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  channelEditFocusPreventScroll,
  channelEditMentionShowsAvatar,
  channelEditMentionShowsInterrupt,
  liveInsertAcceptsBodyChange,
  liveInsertCommitResolvedAction,
  liveMediaCanRevokeLocalUrl,
  liveMediaShouldClearEditorBuffer,
} from "@xmatrix/core-mbt";
import {
  hasIncompleteAgentDeclaration,
  shouldBufferCollaborationDeclarationEdit,
  summonMentions,
  type AgentInvocationSelection,
  type ChannelAttachment,
  type ChannelSnapshot,
  type LiveBlockDraftInput,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageSchema } from "@xmatrix/protocol/page-document";
import { ImagePlus, Paperclip, X } from "lucide-react";
import { baseKeymap, chainCommands, exitCode, splitBlock, toggleMark } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import { Fragment, Slice, type Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import { EditorState, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { goToNextCell, tableEditing } from "prosemirror-tables";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import {
  redo as yRedo,
  undo as yUndo,
  yCursorPlugin,
  yCursorPluginKey,
  ySyncPlugin,
  ySyncPluginKey,
  yUndoPlugin,
  yXmlFragmentToProseMirrorRootNode,
} from "y-prosemirror";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useAuth } from "@/lib/auth-context";
import { getDesktopBridge, type NativeAttachmentPickerSource } from "@/lib/desktop/bridge";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { codeHighlight } from "../pages/page-code-highlight";
import {
  buildUnifiedPageCursorElement,
  buildUnifiedPageSelectionAttrs,
  isPrimaryAgentAwarenessClient,
  type PageCursorAwarenessUser,
  type PageCursorRenderOptions,
} from "../pages/page-cursor-dom";
import { LocalHumanEditorCursor } from "../pages/local-human-editor-cursor";
import { markdownShortcuts, typoraKeymap } from "../pages/page-editor-syntax";
import { ListItemView, pasteLink, setBlockKind, taskShortcut } from "../pages/page-editor-setup";
import { referenceChips, referencesKey, type PageReferenceTargets } from "../pages/page-reference-chips";
import { tableCells } from "../pages/page-table-cells-plugin";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import {
  ChannelBlockYjsSession,
  createChannelBlockLocalUndoManager,
} from "./channel-block-yjs-client";
import { extractTransferFiles } from "./composer-attachment-drop";
import { useAttachmentDropSink } from "./composer-attachment-drop-zone";
import { ComposerAttachmentPanel } from "./composer-attachment-panel";
import { openNativeAttachmentPanel } from "./composer-attachment-picker";
import { COMPLETION_POPOVER_CARD_CLASS, useComposerCompletion } from "./composer-completion";
import { ComposerLaunchBar } from "./composer-launch-bar";
import { applyComposerLaunchToSend, hasManualLaunchOverride } from "./composer-launch-preview";
import {
  buildMentionSpanDecorations,
  keyEvent,
  PortalRegistry,
  type ComposerField,
  type MentionDecorationInputs,
} from "./composer-editor";
import {
  composerSendDraft,
  invocationSelectionsEnvelope,
  isAgentBinding,
  selectComposerInvocation,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
} from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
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
  isDeferrableImeDecorationTransaction,
  isLiveBlockCodeSelection,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  LIVE_BLOCK_AUTOCOMMIT_MS,
  LIVE_BLOCK_BROADCAST_THROTTLE_MS,
  LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
  LIVE_BLOCK_CRDT_SYNC_WAIT_MS,
  LIVE_BLOCK_IME_SETTLE_MS,
  LIVE_BLOCK_KEEPALIVE_MS,
  markdownCursorOffsetsOf,
  minimalTextPatch,
  proseMirrorPosOfMarkdownOffset,
  shouldBufferLiveBlockAutoCommit,
  shouldDeferLiveBlockCommit,
  type ActiveMentionQuery,
} from "./live-block-editor-helpers";
import { MENTION_CHIP_CLASS, MentionChipFace } from "./mention-chip-face";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import { usePageReferenceScope } from "./page-reference-chip";
import { channelLabel } from "./reference-complete";
import {
  attachmentIdFromImageSrc,
  inlineImageAttachmentIdsOfDoc,
  liveBlockCodeBlockView,
  liveBlockImageView,
  liveBlockPictureRowDecorations,
  liveBlockTableView,
  type LiveBlockImageResolver,
  type LiveBlockImageViewHandle,
} from "./live-block-node-views";
import {
  channelMentionCandidates,
  type MentionInstanceTargetScope,
  type MentionLocalContext,
} from "./mention-complete";
import { buildMentionReadIndex, busyMentionInstances } from "./mention-read-state";
import { useChannelForComposer } from "./realtime-channels";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import type { SentLaunchDecision } from "./sent-launch-decision";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";
import { useComposerLaunchPreview } from "./use-composer-launch-preview";
import { useReportHumanWorkingCursor, useSendLiveBlockDraft } from "./use-working-cursor";
import { resolveWorkingCursorColor } from "./working-cursor-state";
import {
  readVideoAttachmentMetadata,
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
  | { readonly kind: "offset"; readonly offset: number }
  | { readonly kind: "start" }
  | { readonly kind: "end" };

export interface LiveBlockCommitMeta {
  readonly reason: "pause" | "keepup" | "blur" | "shortcut" | "navigate";
  readonly notifyAgents: boolean;
  readonly baseBody?: string;
  readonly selections?: AgentInvocationSelection[];
  readonly attachments?: readonly ChannelAttachment[];
  /** Explicit false declines automatic first-message Agent launch. */
  readonly launch?: boolean;
  /** Handed-over in-flight Jev decision when committed before live launch preview settled. */
  readonly pendingLaunch?: SentLaunchDecision;
  /** True when the edit was already persisted directly through `CHANNEL_BLOCK_YJS_MSG_FLUSH`. */
  readonly crdtFlushed?: boolean;
}

export interface LiveBlockCrdtSessionConfig {
  readonly channelId: string;
  readonly token: string;
  readonly userColor?: string;
  readonly resolveCursorFace?: (user: PageCursorAwarenessUser) => PageCursorRenderOptions | undefined;
  readonly onCommitted?: (body: string, entityVersion: number) => void;
  readonly onExternalSync?: (notice: {
    readonly entityVersion: number;
    readonly authorLabel: string;
    readonly hadConflict: boolean;
  }) => void;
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
  readonly initialDirty?: boolean;
  readonly initialFiles?: readonly File[];
  /** Existing block attachments (1-based `attachment:<n>`) resolved to renderable URLs for WYSIWYG edit parity. */
  readonly existingAttachments?: readonly { readonly id: string; readonly name: string; readonly url?: string }[];
  /** Show the inline `Photo / Video` attach trigger below the editor (defaults to `mode === "insert"` so clicking an existing block has 0px shift). */
  readonly showAttachButton?: boolean;
  /** Optional guard called on unmount: return false (e.g. during channel switch) to preserve an unfinished draft instead of sending it. */
  readonly shouldCommitOnUnmount?: () => boolean;
  /** Live imperative handle for forwarding files dropped/pasted outside the editor while mounted. */
  readonly uploadHandleRef?: MutableRefObject<((files: readonly File[]) => void) | null>;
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
  readonly onCommit: (body: string, meta: LiveBlockCommitMeta) => void | string | null | Promise<void | string | null>;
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
  readonly onEditBoundBlock?: (blockId: string, body: string, meta: LiveBlockCommitMeta) => void | Promise<void>;
  /**
   * Called when a mounted editor that was bound in place releases ownership of its
   * `blockId` (on explicit close, blur, navigation, or unmount) so the timeline row
   * takes over display cleanly.
   */
  readonly onReleaseBoundBlock?: (blockId: string) => void;
  readonly onCancel: () => void;
  readonly onMergeWithPrevious?: (currentBody: string) => boolean;
  readonly onNavigateAdjacent?: (direction: "up" | "down", goalX: number, currentBody: string) => boolean;
  readonly className?: string;
}

interface DocSnapshot {
  readonly doc: DocNode;
  readonly from: number;
  readonly to: number;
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

function videoAspectStyle(width?: number, height?: number): CSSProperties | undefined {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return undefined;
  }
  const ratio = Math.max(0.01, Math.min(100, width / height));
  return { "--message-video-aspect": String(Number(ratio.toFixed(6))) } as CSSProperties;
}

const UPLOAD_RING_RADIUS = 15;
const UPLOAD_RING_CIRCUMFERENCE = 2 * Math.PI * UPLOAD_RING_RADIUS;

function detectLiveMediaKind(file: { kind?: string; type?: string; mimeType?: string; name?: string }): "video" | "image" | "file" {
  const mime = file.mimeType ?? file.type ?? "";
  const name = file.name ?? "";
  if (file.kind === "video" || mime.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|mkv|avi|mpe?g)$/iu.test(name)) {
    return "video";
  }
  if (file.kind === "image" || mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif)$/iu.test(name)) {
    return "image";
  }
  return "file";
}

function uploadProgressLabel(status: DocumentAttachmentUploadStatus, progress: number): string {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  if (status === "compressing") return `Compressing ${pct}%`;
  if (status === "uploading") return `Uploading ${pct}%`;
  return "Preparing…";
}

const UNDO_GROUP_MS = 600;
const MAX_UNDO_STEPS = 80;

class BlockHistory {
  private undoStack: DocSnapshot[] = [];
  private redoStack: DocSnapshot[] = [];
  private lastRecordedAt = 0;

  record(snapshot: DocSnapshot): void {
    const now = Date.now();
    if (this.undoStack.length > 0 && now - this.lastRecordedAt < UNDO_GROUP_MS) {
      this.redoStack = [];
      return;
    }
    this.undoStack.push(snapshot);
    if (this.undoStack.length > MAX_UNDO_STEPS) this.undoStack.shift();
    this.redoStack = [];
    this.lastRecordedAt = now;
  }

  undo(current: DocSnapshot): DocSnapshot | undefined {
    const prev = this.undoStack.pop();
    if (!prev) return undefined;
    this.redoStack.push(current);
    this.lastRecordedAt = 0;
    return prev;
  }

  redo(current: DocSnapshot): DocSnapshot | undefined {
    const next = this.redoStack.pop();
    if (!next) return undefined;
    this.undoStack.push(current);
    this.lastRecordedAt = 0;
    return next;
  }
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

function resolveInitialSelection(view: EditorView, target?: LiveBlockCaretTarget): Selection {
  const doc = view.state.doc;
  if (!target || target.kind === "end") return Selection.atEnd(doc);
  if (target.kind === "start") return Selection.atStart(doc);
  if (target.kind === "offset") {
    const pos = proseMirrorPosOfMarkdownOffset(doc, target.offset);
    return TextSelection.near(doc.resolve(Math.min(pos, doc.content.size)));
  }
  if (target.kind === "coords") {
    const found = view.posAtCoords({ left: target.left, top: target.top });
    if (found) return TextSelection.near(doc.resolve(found.pos));
    return Selection.atEnd(doc);
  }
  const rect = view.dom.getBoundingClientRect();
  const y = target.edge === "top" ? rect.top + 8 : Math.max(rect.top + 8, rect.bottom - 8);
  const found = view.posAtCoords({ left: target.goalX, top: y });
  if (found) return TextSelection.near(doc.resolve(found.pos));
  return target.edge === "top" ? Selection.atStart(doc) : Selection.atEnd(doc);
}

function isAtVisualBoundary(view: EditorView, direction: "up" | "down"): boolean {
  const { selection, doc } = view.state;
  if (!selection.empty) return false;
  const pos = selection.from;
  try {
    const caretCoords = view.coordsAtPos(pos);
    const edgePos = direction === "up"
      ? Selection.atStart(doc).from
      : Selection.atEnd(doc).to;
    const edgeCoords = view.coordsAtPos(edgePos);
    return direction === "up"
      ? caretCoords.top <= edgeCoords.top + 4
      : caretCoords.bottom >= edgeCoords.bottom - 4;
  } catch {
    return direction === "up"
      ? pos <= Selection.atStart(doc).from
      : pos >= Selection.atEnd(doc).to;
  }
}

function buildInitialDoc(initialBody: string): DocNode {
  const doc = markdownToPageDoc(initialBody);
  if (initialBody.endsWith("\n\n") && doc.lastChild && doc.lastChild.content.size > 0) {
    const state = EditorState.create({ schema: pageSchema, doc });
    return state.apply(state.tr.insert(doc.content.size, pageSchema.nodes.paragraph.create())).doc;
  }
  const trailingSpaces = /[ \t]+$/u.exec(initialBody)?.[0] ?? "";
  if (!trailingSpaces) return doc;
  const plain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  if (plain.endsWith(trailingSpaces)) return doc;
  const endPos = Selection.atEnd(doc).to;
  const $end = doc.resolve(endPos);
  if (!$end.parent.isTextblock) return doc;
  const state = EditorState.create({ schema: pageSchema, doc });
  return state.apply(state.tr.insertText(trailingSpaces, endPos)).doc;
}

function isInsideCompletionSurface(node: Node | null): boolean {
  if (!(node instanceof Element)) return false;
  return Boolean(
    node.closest(
      ".app-mention-suggestions, [data-testid='composer-reference-suggestions'], [data-live-block-completion-popover], [data-testid='live-block-mention-menu'], [data-testid='message-selection-menu'], [data-details-drawer], [data-rail-agent-popover], [aria-label='Channel details'], [role='listbox'], [role='menu']",
    ),
  );
}

const LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS = cn(
  "app-live-block-editor outline-none pb-0 whitespace-normal [font-variant-ligatures:normal] [font-feature-settings:normal]",
  // Paragraphs & nested container first-child resets (matches RICH_MESSAGE_PARAGRAPH_CLASS_NAME + first:mt-0 on all blocks inside blockquote / li>div / table cells, including when a leading ProseMirror-widget/gapcursor precedes the first content node)
  "[&_p]:mt-4 [&_p]:mb-0 [&_p]:whitespace-pre-wrap [&_li>div>*:first-child]:mt-0 [&_li>div>.ProseMirror-widget:first-child+*]:mt-0 [&_blockquote>*:first-child]:mt-0 [&_blockquote>.ProseMirror-widget:first-child+*]:mt-0 [&_th>p]:mt-0 [&_td>p]:mt-0",
  // Horizontal multi-attachment picture row (matches read-mode `inline-pictures.tsx` `.message-picture-row`; pull ProseMirror-separator out of flex flow so gap-2 never offsets pictures)
  "[&_p.message-picture-row]:relative [&_p.message-picture-row]:mt-2.5 [&_p.message-picture-row:first-child]:mt-0 [&>.ProseMirror-gapcursor:first-child+p.message-picture-row]:mt-0 [&>.ProseMirror-widget:first-child+p.message-picture-row]:mt-0 [&_p.message-picture-row]:flex [&_p.message-picture-row]:flex-wrap [&_p.message-picture-row]:gap-2 [&_p.message-picture-row]:whitespace-normal [&_p.message-picture-row+*]:mt-2.5 [&_p.message-picture-row>.message-image-attachment]:m-0 [&_p.message-picture-row>br]:hidden [&_p.message-picture-row>img.ProseMirror-separator]:absolute [&_p.message-picture-row>img.ProseMirror-separator]:pointer-events-none",
  // Headings (matches createMessageMarkdownComponents h1-h6)
  "[&_h1]:mt-[1.2em] [&_h1]:text-[1.75em] [&_h1]:font-extrabold [&_h1]:leading-[1.3]",
  "[&_h2]:mt-[1.1em] [&_h2]:text-[1.35em] [&_h2]:font-[750] [&_h2]:leading-[1.35]",
  "[&_h3]:mt-[1em] [&_h3]:text-[1.12em] [&_h3]:font-bold [&_h3]:leading-[1.4]",
  "[&_h4]:mt-[0.9em] [&_h4]:text-[1em] [&_h4]:font-bold [&_h4]:leading-[1.5]",
  "[&_h5]:mt-[0.9em] [&_h5]:text-[0.95em] [&_h5]:font-bold [&_h5]:leading-[1.5]",
  "[&_h6]:mt-[0.9em] [&_h6]:text-[0.95em] [&_h6]:font-bold [&_h6]:leading-[1.5]",
  // Lists & task items (checkboxes rendered by ListItemView + page-document.css)
  "[&_ul]:mt-2.5 [&_ul]:list-disc [&_ul]:pl-[1.5em] [&_ol]:mt-2.5 [&_ol]:list-decimal [&_ol]:pl-[1.5em]",
  "[&_li+li]:mt-1 [&_li_ul]:mt-1 [&_li_ol]:mt-1",
  // Blockquotes, links, inline formatting, dividers, images (image radius owned by LiveBlockImageNodeView per image mode)
  "[&_blockquote]:mt-3 [&_blockquote]:min-w-0 [&_blockquote]:max-w-full [&_blockquote]:border-0! [&_blockquote]:rounded-[10px]! [&_blockquote]:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! [&_blockquote]:shadow-none! [&_blockquote]:px-[0.9em] [&_blockquote]:py-[0.6em]",
  "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_strong]:font-bold [&_em]:italic [&_s]:text-muted-foreground [&_s]:line-through [&_del]:text-muted-foreground [&_del]:line-through",
  "[&_hr]:my-[1.5em] [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-border [&_img]:max-w-full",
  // Inline code (matches createMessageMarkdownComponents.code)
  "[&_:not(pre)>code]:rounded-[4px] [&_:not(pre)>code]:border-0! [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-[0.3em] [&_:not(pre)>code]:py-0 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em] [&_:not(pre)>code]:[overflow-wrap:anywhere]",
  // Fenced code blocks (matches MarkdownPre + MarkdownCodeLanguage height, radius & formatted label)
  "[&_pre]:mt-4 [&_pre]:w-full [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:border-0! [&_pre]:rounded-[10px]! [&_pre]:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! [&_pre]:shadow-none! [&_pre]:px-3.5 [&_pre]:pt-2.5 [&_pre]:pb-[11px] [&_pre]:font-mono [&_pre]:text-xs [&_pre]:leading-5 [&_pre]:whitespace-pre",
  "[&_pre[data-language-label]]:before:content-[attr(data-language-label)] [&_pre[data-language-label]]:before:block [&_pre[data-language-label]]:before:mb-2 [&_pre[data-language-label]]:before:font-sans [&_pre[data-language-label]]:before:text-[12px] [&_pre[data-language-label]]:before:font-semibold [&_pre[data-language-label]]:before:leading-4 [&_pre[data-language-label]]:before:text-muted-foreground [&_pre[data-language-label]]:before:pointer-events-none [&_pre[data-language-label]]:before:select-none",
  "[&_pre>code]:block [&_pre>code]:min-w-max [&_pre>code]:whitespace-pre [&_pre>code]:border-0! [&_pre>code]:rounded-none! [&_pre>code]:bg-transparent! [&_pre>code]:shadow-none! [&_pre>code]:p-0 [&_pre>code]:pr-3.5! [&_pre>code]:font-mono [&_pre>code]:text-inherit [&_pre>code]:leading-inherit",
  // Tables: scroll wrapper comes from liveBlockTableView (same .message-table-scroll as view mode); prosemirror-tables is imported into layer(base)
  "[&_table]:table-auto [&_table]:overflow-visible",
  "[&_th]:min-w-0 [&_th]:border-0 [&_th]:border-b [&_th]:border-border [&_th]:py-[7px] [&_th]:pr-[1.2em] [&_th]:pl-0 [&_th]:text-left [&_th]:text-[0.9em] [&_th]:font-semibold [&_th]:text-muted-foreground [&_th]:align-top [&_th]:max-w-[24rem] [&_th]:whitespace-pre-wrap",
  "[&_td]:min-w-0 [&_td]:border-0 [&_td]:border-b [&_td]:border-border/70 [&_td]:py-[7px] [&_td]:pr-[1.2em] [&_td]:pl-0 [&_td]:align-top [&_td]:max-w-[24rem] [&_td]:whitespace-pre-wrap",
  "[&_th:last-child]:pr-0 [&_td:last-child]:pr-0 [&_tr:last-child>td]:border-b-0",
  // First top-level child always flush with row top (including when gapCursor() / widgets precede pos 0)
  "[&>*:first-child]:mt-0 [&>.ProseMirror-gapcursor:first-child+*]:mt-0 [&>.ProseMirror-widget:first-child+*]:mt-0 [&>.ProseMirror-widget:first-child+.ProseMirror-widget+*]:mt-0",
);

const LIVE_MENTION_KEY = new PluginKey<DecorationSet>("live-block-mentions");
const LIVE_MENTION_PATTERN = /(?:^|[\s([{"'“‘（【，。；：、！？])(@[A-Za-z0-9][A-Za-z0-9._:-]*)/gu;

function buildLiveMentionDecorations(doc: DocNode): DecorationSet {
  const codeMark = pageSchema.marks.code;
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (!node.isText || !node.text || (codeMark && codeMark.isInSet(node.marks))) return true;
    LIVE_MENTION_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LIVE_MENTION_PATTERN.exec(node.text)) !== null) {
      const token = match[1];
      if (!token) continue;
      const tokenOffset = match.index + match[0].length - token.length;
      decorations.push(Decoration.inline(pos + tokenOffset, pos + tokenOffset + token.length, {
        class: MENTION_CHIP_CLASS,
      }));
    }
    return true;
  });
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

function liveMentionDecorations(enabled: () => boolean): Plugin {
  return new Plugin<DecorationSet>({
    key: LIVE_MENTION_KEY,
    state: {
      init: (_config, state) => (enabled() ? buildLiveMentionDecorations(state.doc) : DecorationSet.empty),
      apply: (tr, set, _old, state) => (
        !enabled() ? DecorationSet.empty : tr.docChanged ? buildLiveMentionDecorations(state.doc) : set
      ),
    },
    props: {
      decorations: (state) => (enabled() ? LIVE_MENTION_KEY.getState(state) : DecorationSet.empty),
    },
  });
}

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
  const authUserRef = useRef(user);
  authUserRef.current = user;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const editorHostWrapRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [editorView, setEditorView] = useState<EditorView | null>(null);
  const localCursorSyncRef = useRef<(() => void) | null>(null);
  const fieldRef = useRef<ComposerField | null>(null);
  const composingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadFilesRef = useRef<(files: readonly File[]) => void>(() => {});
  const uploadingCountRef = useRef(0);
  const [portals] = useState(() => new PortalRegistry());
  const portalEntries = useSyncExternalStore(portals.subscribe, portals.snapshot, portals.snapshot);
  const [picks, setPicks] = useState<ComposerInvocationDraft | undefined>(() => props.initialInvocationDraft);
  const picksRef = useRef<ComposerInvocationDraft | undefined>(props.initialInvocationDraft);
  const updatePicks = (next: ComposerInvocationDraft | undefined) => {
    picksRef.current = next;
    setPicks(next);
    propsRef.current.onInvocationDraftChange?.(next);
  };
  const sendDraft = useSendLiveBlockDraft();
  const reportHumanCursor = useReportHumanWorkingCursor();
  const sendDraftRef = useRef(sendDraft);
  sendDraftRef.current = sendDraft;
  const reportHumanCursorRef = useRef(reportHumanCursor);
  reportHumanCursorRef.current = reportHumanCursor;

  const [draftText, setDraftText] = useState(() => props.initialBody);
  const [mentionQuery, setMentionQuery] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [caretRect, setCaretRect] = useState<CaretRect | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<ChannelAttachment[]>([]);
  const [inlineImageIds, setInlineImageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingUploads, setPendingUploads] = useState<PendingLiveUpload[]>([]);
  const pendingUploadsRef = useRef<Map<string, PendingLiveUpload>>(new Map());
  const [isEmptyDoc, setIsEmptyDoc] = useState(() => !props.initialBody.trim());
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

  const referenceCatalog = useMessageReferenceCatalog();
  const pageReferenceScope = usePageReferenceScope();
  const referenceTargets = useMemo<PageReferenceTargets | undefined>(() => {
    if (!referenceCatalog && !pageReferenceScope) return undefined;
    const pagesById = new Map((referenceCatalog?.pages ?? []).map((p) => [p.pageId, p.title]));
    const channelsById = new Map((referenceCatalog?.channels ?? []).map((c) => [c.id, channelLabel(c)]));
    return {
      pageTitle: (pageId) => pagesById.get(pageId) ?? null,
      channelName: (channelId) => channelsById.get(channelId) ?? null,
      openPage: (pageId, blockId) => pageReferenceScope?.onOpenPage(pageId, blockId),
      openChannel: (channelId) => referenceCatalog?.onOpenChannel(channelId),
      promoteInlineCodeReferences: true,
    };
  }, [pageReferenceScope, referenceCatalog]);
  const referenceTargetsRef = useRef<PageReferenceTargets | undefined>(referenceTargets);
  referenceTargetsRef.current = referenceTargets;

  useAttachmentDropSink({
    id: attachOwnerId,
    active: Boolean(
      (props.onUploadFile || props.onUploadImage)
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
    if (entry.previewUrl && liveMediaCanRevokeLocalUrl(false, false)) {
      URL.revokeObjectURL(entry.previewUrl);
    }
    removeInlineImageBySrcRef.current(`attachment:${id}`);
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
    fileInputRef.current?.click();
  };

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
        ? computeCaretPopoverPosition(caretRect, { width: window.innerWidth, height: window.innerHeight })
        : null
    ),
    [caretRect],
  );
  const fallbackMentionPopoverPos = useMemo(
    () => (
      caretRect && typeof window !== "undefined"
        ? computeCaretPopoverPosition(
            caretRect,
            { width: window.innerWidth, height: window.innerHeight },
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
  const imageResolverRef = useRef<LiveBlockImageResolver>({
    resolve: () => null,
  });
  imageResolverRef.current = {
    resolve: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return null;
      const pending = pendingUploadsRef.current.get(refId);
      if (pending) {
        const measured = pending.status === "uploading" || pending.status === "compressing";
        const pct = Math.max(0, Math.min(100, Math.round(pending.progress)));
        return {
          url: pending.previewUrl ?? undefined,
          name: pending.name || "image",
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
        return {
          url: typeof fresh.url === "string" && fresh.url ? fresh.url : undefined,
          name: fresh.name || "image",
          removable: true,
        };
      }
      if (/^[1-9][0-9]*$/u.test(refId)) {
        const existing = propsRef.current.existingAttachments?.[Number(refId) - 1];
        if (existing) {
          return {
            url: existing.url,
            name: existing.name || "image",
            removable: false,
          };
        }
      }
      const existingById = propsRef.current.existingAttachments?.find((item) => item.id === refId);
      if (existingById) {
        return {
          url: existingById.url,
          name: existingById.name || "image",
          removable: false,
        };
      }
      return null;
    },
    onRemove: (src: string) => {
      const refId = attachmentIdFromImageSrc(src);
      if (!refId) return;
      if (pendingUploadsRef.current.has(refId)) {
        cancelPendingUpload(refId);
        return;
      }
      setAttachedFiles((prev) => prev.filter((item) => item.id !== refId));
    },
  };
  const applyExternalDraftRef = useRef<(next: string) => void>(() => {});
  const resumeAutoCommitRef = useRef<() => void>(() => {});
  const applyBufferedCommitRef = useRef<() => void>(() => {});
  const cancelBufferedEditRef = useRef<() => void>(() => {});
  const [baselineDraftText, setBaselineDraftText] = useState(() => props.initialBaselineBody ?? props.initialBody);
  const [baselineSummonKeys, setBaselineSummonKeys] = useState<readonly string[]>(() =>
    summonMentions(props.initialBaselineBody ?? props.initialBody).map((item) => item.text.trim().toLowerCase()),
  );
  const updateBaselineSummonKeys = (markdown: string) => {
    setBaselineDraftText(markdown);
    const next = summonMentions(markdown).map((item) => item.text.trim().toLowerCase());
    setBaselineSummonKeys((prev) => (
      prev.length === next.length && prev.every((item, idx) => item === next[idx]) ? prev : next
    ));
  };

  const completionEnabled = Boolean(props.completion?.enabled);
  const liveChannel = useChannelForComposer(props.completion?.channel ?? null);
  const launchSpaceId = props.completion?.space?.id ?? props.completion?.channel?.spaceId;
  const launchToken = props.completion?.token ?? null;
  const hasNewEditSummon = useMemo(() => {
    if (props.mode !== "edit") return false;
    const currentSummons = summonMentions(draftText);
    if (baselineSummonKeys.length > 0 && currentSummons.length <= baselineSummonKeys.length) {
      return false;
    }
    const baseSet = new Set(baselineSummonKeys);
    return currentSummons.some((item) => !baseSet.has(item.text.trim().toLowerCase()));
  }, [props.mode, baselineSummonKeys, draftText]);
  const declarationEditBuffered = useMemo(
    () => props.mode === "edit" && shouldBufferCollaborationDeclarationEdit(baselineDraftText, draftText),
    [props.mode, baselineDraftText, draftText],
  );
  const declarationEditIncomplete = useMemo(
    () => declarationEditBuffered && hasIncompleteAgentDeclaration(draftText),
    [declarationEditBuffered, draftText],
  );
  const launchPreviewEnabled = Boolean(
    completionEnabled
    && launchSpaceId
    && launchToken
    && (props.mode === "insert" || hasNewEditSummon),
  );
  const launchCatalog = useAgentRegistrationCatalog(launchSpaceId ?? "", launchToken ?? "", launchPreviewEnabled);
  const launchRegistrations = useMemo(
    () => launchCatalog.data?.registrations ?? [],
    [launchCatalog.data?.registrations],
  );
  const launchTargetsQuery = useQuery(
    spaceLaunchTargetsQuery(user?.id ?? "anonymous", launchToken, launchSpaceId, launchPreviewEnabled),
  );
  const launchPreview = useComposerLaunchPreview({
    draft: draftText,
    spaceId: launchSpaceId,
    channelId: liveChannel?.id,
    token: launchToken,
    enabled: launchPreviewEnabled,
    startsConversation: Boolean(props.startsConversation && props.mode === "insert"),
    isEmptyAutoConversation: false,
    hasChannelHistory: Boolean(liveChannel && (liveChannel.messageCount ?? 0) > 0),
    composingIme: composingRef.current,
    registrations: launchRegistrations,
    targets: launchTargetsQuery.data,
    scopeKey: props.draftId,
  });
  const launchPreviewRef = useRef(launchPreview);
  launchPreviewRef.current = launchPreview;
  const launchRegistrationsRef = useRef(launchRegistrations);
  launchRegistrationsRef.current = launchRegistrations;

  useEffect(() => {
    refreshImageViews();
  }, [props.existingAttachments, attachedFiles, pendingUploads]);

  useEffect(() => {
    if (!launchPreview.loading) {
      resumeAutoCommitRef.current();
    }
  }, [launchPreview.loading, launchPreview.preview]);
  const instanceTargetScope = props.completion?.instanceTargetScope ?? "channel";
  const hasMentionToken = completionEnabled && /[@＠]/u.test(draftText);
  const mentionReadIndex = useMemo(
    () => (
      hasMentionToken
        ? buildMentionReadIndex(
            channelMentionCandidates(
              liveChannel,
              props.completion?.localContext ?? null,
              [],
              props.completion?.space ?? null,
              instanceTargetScope,
            ),
          )
        : null
    ),
    [hasMentionToken, liveChannel, props.completion?.localContext, props.completion?.space, instanceTargetScope],
  );
  const busyInstances = useMemo(
    () => (
      channelEditMentionShowsInterrupt(props.mode === "insert", hasMentionToken)
        ? busyMentionInstances(liveChannel, instanceTargetScope)
        : []
    ),
    [props.mode, hasMentionToken, liveChannel, instanceTargetScope],
  );
  const omitMentionAvatar = !channelEditMentionShowsAvatar(props.mode === "insert");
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
    omitAvatar: omitMentionAvatar,
  });
  latestDecorationInputsRef.current = {
    mentionIndex: mentionReadIndex,
    busyInstances,
    currentUserIdentityId,
    references: referenceRanges,
    omitAvatar: omitMentionAvatar,
  };
  const decorationInputsRef = useRef<MentionDecorationInputs>(latestDecorationInputsRef.current);
  if (!composingRef.current && !viewRef.current?.composing) {
    decorationInputsRef.current = latestDecorationInputsRef.current;
  }
  const completion = useComposerCompletion({
    draft: draftText,
    onDraftChange: (next) => {
      updatePicks(updateComposerInvocationDraft(picksRef.current, next));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    onInvocationSelect: (next, selected, label) => {
      updatePicks(selectComposerInvocation(picksRef.current, next, selected, label));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    onReferenceSelect: (next, selected) => {
      updatePicks(selectComposerReference(picksRef.current, next, selected));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    channel: liveChannel,
    space: props.completion?.space ?? null,
    token: props.completion?.token ?? null,
    workspaces: props.completion?.workspaces ?? NO_WORKSPACES,
    localContext: props.completion?.localContext ?? null,
    enabled: completionEnabled,
    instanceTargetScope,
    panelPlacement: "popover",
    onConfigureAppConnector: () => {
      const spaceId = props.completion?.space?.id;
      if (spaceId) props.completion?.onOpenAppsForSpace?.(spaceId);
    },
    onEditHarnessProfile: props.completion?.onEditHarnessProfile,
    fieldRef,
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
    const initialDoc = buildInitialDoc(propsRef.current.initialBody);
    let baselineMarkdown = propsRef.current.initialBaselineBody !== undefined
      ? editableMarkdownOf(buildInitialDoc(propsRef.current.initialBaselineBody))
      : editableMarkdownOf(initialDoc);
    let lastConfirmedServerBody = baselineMarkdown;
    let preHttpCommitServerBody = baselineMarkdown;
    let hasLocalHttpCommit = false;
    let hasReceivedPostCommitSync = false;
    let hasUserDocChange = Boolean(propsRef.current.initialDirty);
    let composing = false;
    let compositionSettling = false;
    let compositionSettleTimer: number | null = null;
    let imeKeyGraceTimer: number | null = null;
    let deferredCommitAfterIme: { reason: LiveBlockCommitMeta["reason"]; closeAfter: boolean } | null = null;
    let dismissed = false;
    let committing = false;
    let queuedCommit: { reason: LiveBlockCommitMeta["reason"]; closeAfter: boolean } | null = null;
    let boundBlockId: string | null = propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null;
    const committedAttachmentIds = new Set<string>();
    let committedOnce = false;
    let autoCommitTimer: number | null = null;
    let crdtAttachTimer: number | null = null;
    let crdtSyncWaitTimer: number | null = null;
    let broadcastTimer: number | null = null;
    let keepaliveTimer: number | null = null;
    let blurCommitTimer: number | null = null;
    let pointerDownOutside = false;
    let pendingBlurCommit = false;
    let lastBroadcastAt = 0;
    let lastUserInputAt = 0;
    let crdtSession: ChannelBlockYjsSession | null = null;
    let crdtUnsubscribe: (() => void) | null = null;
    let crdtAttached = false;
    let pendingCrdtAttach = false;
    let pendingAwarenessRefresh = false;
    let crdtFallback = false;
    let flushedBeforeDestroy = false;

    const isCrdtActive = (): boolean => Boolean(
      crdtSession && crdtAttached && !crdtFallback && crdtSession.synced,
    );

    const initialPicks = updateComposerInvocationDraft(propsRef.current.initialInvocationDraft, baselineMarkdown);
    picksRef.current = initialPicks;
    setPicks(initialPicks);
    setDraftText(baselineMarkdown);
    setIsEmptyDoc(!baselineMarkdown.trim());
    setCommitError(null);

    const clearEditTimers = () => {
      for (const timer of [autoCommitTimer, crdtAttachTimer, broadcastTimer]) {
        if (timer !== null) window.clearTimeout(timer);
      }
      autoCommitTimer = null;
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
      if (compositionSettleTimer !== null) {
        window.clearTimeout(compositionSettleTimer);
        compositionSettleTimer = null;
      }
      if (imeKeyGraceTimer !== null) {
        window.clearTimeout(imeKeyGraceTimer);
        imeKeyGraceTimer = null;
      }
    };

    const isInsideEditorSurface = (node: Node | null): boolean => Boolean(
      node && (host.contains(node) || wrapRef.current?.contains(node) || menuRef.current?.contains(node) || isInsideCompletionSurface(node)),
    );

    const scheduleBlurCommit = () => {
      if (blurCommitTimer !== null) {
        window.clearTimeout(blurCommitTimer);
      }
      blurCommitTimer = window.setTimeout(() => {
        blurCommitTimer = null;
        pendingBlurCommit = false;
        if (dismissed || view.isDestroyed) return;
        if (isInsideEditorSurface(document.activeElement)) return;
        if (propsRef.current.completion?.enabled) {
          completionRef.current.setCursor(-1);
        }
        setMentionQuery(null);
        if (uploadingCountRef.current > 0) return;
        commitIfDirty("blur", true);
      }, 0);
    };

    const onWindowPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (isInsideEditorSurface(target)) return;
      pointerDownOutside = true;
    };
    const onWindowPointerEnd = () => {
      if (!pointerDownOutside) return;
      pointerDownOutside = false;
      if (pendingBlurCommit) {
        scheduleBlurCommit();
      }
    };
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("pointerup", onWindowPointerEnd, true);
    window.addEventListener("pointercancel", onWindowPointerEnd, true);
    window.addEventListener("blur", onWindowPointerEnd);

    const currentMarkdown = () => editableMarkdownOf(view.state.doc);
    const isImeBusy = (): boolean =>
      shouldDeferLiveBlockCommit({
        composing,
        viewComposing: !view.isDestroyed && view.composing,
        settling: compositionSettling,
      }) || imeKeyGraceTimer !== null;
    const isAnyCompletionOpen = () => Boolean(
      (propsRef.current.completion?.enabled && (completionRef.current.isCompletionOpen || completionRef.current.isCompletionLoading))
      || mentionOpenRef.current,
    );

    const emitDraft = (active: boolean, immediate = false) => {
      const p = propsRef.current;
      const sendNow = () => {
        broadcastTimer = null;
        lastBroadcastAt = Date.now();
        const { from, to, head } = view.state.selection;
        sendDraftRef.current(buildDraftPayload(p, view.state.doc, from, to, head, active));
      };
      if (!active || immediate) {
        if (broadcastTimer !== null) {
          window.clearTimeout(broadcastTimer);
          broadcastTimer = null;
        }
        sendNow();
        return;
      }
      const elapsed = Date.now() - lastBroadcastAt;
      if (elapsed >= LIVE_BLOCK_BROADCAST_THROTTLE_MS) {
        sendNow();
      } else if (broadcastTimer === null) {
        broadcastTimer = window.setTimeout(sendNow, LIVE_BLOCK_BROADCAST_THROTTLE_MS - elapsed);
      }
    };

    const buildCommitPayload = (
      rawMd: string,
      reason: LiveBlockCommitMeta["reason"],
      attachments: readonly ChannelAttachment[],
      notifyAgents = true,
    ) => {
      const trimmed = rawMd.trim();
      const sent = trimmed ? composerSendDraft(picksRef.current, trimmed) : { body: "", selections: [] };
      const meta: LiveBlockCommitMeta = {
        reason,
        notifyAgents,
        ...(sent.selections.length > 0 ? { selections: sent.selections } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
      };
      return { body: sent.body, meta };
    };

    const applyLaunchMaterialization = (
      rawMd: string,
      reason: LiveBlockCommitMeta["reason"],
      closeAfter: boolean,
    ): {
      readonly body: string;
      readonly launch?: boolean;
      readonly pendingLaunch?: SentLaunchDecision;
      readonly rewritten: boolean;
    } => {
      const lp = launchPreviewRef.current;
      if (!lp.intent) return { body: rawMd, rewritten: false };
      const shouldApply =
        lp.intent.mode === "explicit-summon"
        || closeAfter
        || reason === "shortcut"
        || reason === "blur"
        || hasManualLaunchOverride(lp.overrides);
      if (!shouldApply) return { body: rawMd, rewritten: false };
      if (propsRef.current.mode === "insert" && closeAfter && lp.loading) {
        const handed = lp.handOver(rawMd) ?? undefined;
        if (handed) return { body: rawMd, pendingLaunch: handed, rewritten: false };
      }
      const applied = applyComposerLaunchToSend({
        body: rawMd,
        intent: lp.intent,
        preview: lp.preview,
        overrides: lp.overrides,
        registrations: launchRegistrationsRef.current,
      });
      if (applied.rewritten && applied.body !== rawMd && !view.isDestroyed) {
        const patch = minimalTextPatch(rawMd, applied.body);
        const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.start, rawMd);
        const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.oldEnd, rawMd);
        const tr = view.state.tr.insertText(patch.insert, pmFrom, pmTo);
        tr.setMeta("liveBlockExternal", true);
        tr.setMeta("liveBlockSync", true);
        view.dispatch(tr);
        setDraftText(applied.body);
      }
      if (applied.rewritten || applied.launch === false) {
        lp.reset();
      }
      return {
        body: applied.body,
        ...(applied.launch === false ? { launch: false } : {}),
        rewritten: applied.rewritten,
      };
    };

    const normalizeAttachmentRefs = (markdown: string, attachments: readonly ChannelAttachment[]): string => {
      if (attachments.length === 0 || !markdown.includes("](attachment:")) return markdown;
      return sentPictures(
        { body: markdown, selections: [] },
        (ref) => {
          const at = attachments.findIndex((item) => item.id === ref);
          return at < 0 ? undefined : at + 1;
        },
      ).body;
    };

    const releaseBoundOwnership = () => {
      if (propsRef.current.mode === "insert" && boundBlockId) {
        const released = boundBlockId;
        boundBlockId = null;
        propsRef.current.onReleaseBoundBlock?.(released);
      }
    };

    const dismissAndClose = () => {
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
      propsRef.current.onCancel();
    };

    const commitIfDirty = (reason: LiveBlockCommitMeta["reason"], closeAfter: boolean): boolean => {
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
      if (committing) {
        queuedCommit = {
          reason,
          closeAfter: closeAfter || Boolean(queuedCommit?.closeAfter),
        };
        return false;
      }
      const isBoundInsert = propsRef.current.mode === "insert" && boundBlockId !== null;
      if (propsRef.current.mode === "insert" && !isBoundInsert && committedOnce) {
        if (closeAfter) {
          dismissAndClose();
        }
        return false;
      }
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      const rawMd = currentMarkdown();
      const allAttachments = attachedFilesRef.current;
      const attachments = isBoundInsert
        ? allAttachments.filter((item) => !committedAttachmentIds.has(item.id))
        : allAttachments;
      const hasContent = rawMd.trim().length > 0 || allAttachments.length > 0;
      const allowUnchangedShortcut = reason === "shortcut"
        && (propsRef.current.allowUnchangedShortcutCommit ?? (propsRef.current.mode === "insert" && !isBoundInsert));
      const changed = (hasUserDocChange && rawMd.trim() !== baselineMarkdown.trim())
        || (Boolean(propsRef.current.initialDirty) && hasUserDocChange)
        || allowUnchangedShortcut
        || attachments.length > 0;

      if (!hasContent || !changed) {
        // Never wipe or unmount a non-empty persisted insert draft merely because
        // focus moved away without editing it (e.g. clicking an existing block above).
        if (closeAfter && !(propsRef.current.mode === "insert" && hasContent && reason === "blur")) {
          dismissAndClose();
        }
        return false;
      }
      const incompleteDeclaration = (propsRef.current.mode === "edit" || isBoundInsert)
        && hasIncompleteAgentDeclaration(rawMd);
      if (incompleteDeclaration && reason === "shortcut") {
        setCommitError("Finish the agent declaration parameters before applying, or press Esc to cancel.");
        return false;
      }
      const notifyAgents = !incompleteDeclaration;
      const launchMaterialized = applyLaunchMaterialization(rawMd, reason, closeAfter);
      const md = launchMaterialized.body;

      const drainQueuedCommit = () => {
        if (!queuedCommit || dismissed || view.isDestroyed) {
          queuedCommit = null;
          return;
        }
        const next = queuedCommit;
        queuedCommit = null;
        commitIfDirty(next.reason, next.closeAfter);
      };

      const clearCommittedAgentPicks = () => {
        const current = picksRef.current;
        if (!current?.bindings.some(isAgentBinding)) return;
        const remaining = current.bindings.filter((binding) => !isAgentBinding(binding));
        updatePicks(remaining.length > 0 ? { body: current.body, bindings: remaining } : undefined);
      };

      const rollbackFailedCommit = (
        error: unknown,
        prevBaseline: string,
        prevDirty: boolean,
        restoreAttachments?: readonly ChannelAttachment[],
        restorePicks?: ComposerInvocationDraft,
      ) => {
        baselineMarkdown = prevBaseline;
        hasUserDocChange = prevDirty || true;
        dismissed = false;
        if (propsRef.current.mode === "insert" && !boundBlockId) committedOnce = false;
        if (restoreAttachments && restoreAttachments.length > 0) setAttachedFiles([...restoreAttachments]);
        if (restorePicks) updatePicks(restorePicks);
        setCommitError(userErrorMessage(error, "That didn't work"));
        if (!view.isDestroyed) {
          emitDraft(true, true);
          view.focus();
        }
      };

      // Direct per-block Y.Doc CRDT flush path: persist on Hub via FLUSH without duplicate HTTP PATCH.
      // Explicit agent invocation selections stay on the CRDT path (encoded inside FLUSH) so
      // picking an @agent from autocomplete never races disconnect-flush against HTTP PATCH.
      // When #channel / [[page]] reference bindings are present, fall through to HTTP PATCH so
      // `composerSendDraft` rewrites display text to canonical `channel:<id>` / `page:<id>` wire
      // tokens (and `invocationSelectionsEnvelope` hashes the exact persisted body).
      const hasExplicitSelections = Boolean(picksRef.current?.bindings.some(isAgentBinding));
      const hasReferenceBindings = Boolean(picksRef.current?.bindings.some((binding) => !isAgentBinding(binding)));
      const selectionSpaceId = propsRef.current.completion?.space?.id ?? propsRef.current.completion?.channel?.spaceId;
      if (isCrdtActive() && attachments.length === 0 && !hasReferenceBindings && (!hasExplicitSelections || Boolean(selectionSpaceId))) {
        if (!hasUserDocChange) {
          if (closeAfter) {
            dismissAndClose();
          }
          return false;
        }
        const flushReason = reason === "keepup" ? "pause" : reason;
        if (!hasExplicitSelections) {
          const sent = crdtSession!.flush({ notifyAgents, reason: flushReason });
          if (sent) {
            baselineMarkdown = md;
            updateBaselineSummonKeys(md);
            hasUserDocChange = false;
            setCommitError(null);
            const { body, meta } = buildCommitPayload(md, reason, attachments, notifyAgents);
            if (closeAfter) {
              flushedBeforeDestroy = true;
              dismissed = true;
              clearTimers();
              emitDraft(false, true);
              void propsRef.current.onCommit(body, { ...meta, crdtFlushed: true });
            }
            return true;
          }
        } else if (selectionSpaceId) {
          const prevBaseline = baselineMarkdown;
          const prevDirty = hasUserDocChange;
          const prevPicks = picksRef.current;
          const { body, meta } = buildCommitPayload(md, reason, attachments, notifyAgents);
          const selectedTargets = meta.selections ?? [];
          baselineMarkdown = md;
          hasUserDocChange = false;
          committing = true;
          setCommitError(null);
          void invocationSelectionsEnvelope(body, selectedTargets, selectionSpaceId)
            .then((invocationSelections) => {
              if (!dismissed && isCrdtActive()) {
                const sent = crdtSession!.flush({
                  notifyAgents,
                  reason: flushReason,
                  invocationSelections,
                });
                if (sent) {
                  clearCommittedAgentPicks();
                  if (closeAfter) {
                    flushedBeforeDestroy = true;
                    dismissed = true;
                    clearTimers();
                    emitDraft(false, true);
                    return propsRef.current.onCommit(body, { ...meta, crdtFlushed: true });
                  }
                  return;
                }
              }
              if (closeAfter) {
                dismissed = true;
                clearTimers();
                emitDraft(false, true);
              }
              const httpBaseBody = lastConfirmedServerBody;
              return Promise.resolve(propsRef.current.onCommit(body, { ...meta, baseBody: httpBaseBody })).then(() => {
                preHttpCommitServerBody = httpBaseBody;
                lastConfirmedServerBody = body;
                if (propsRef.current.mode === "edit") {
                  hasLocalHttpCommit = true;
                  hasReceivedPostCommitSync = false;
                }
                clearCommittedAgentPicks();
              });
            })
            .catch((error: unknown) => rollbackFailedCommit(error, prevBaseline, prevDirty, undefined, prevPicks))
            .finally(() => {
              committing = false;
              drainQueuedCommit();
              if (pendingCrdtAttach && !committing && !crdtAttached && !crdtFallback && crdtSession?.synced) {
                scheduleCrdtAttach();
              }
            });
          return true;
        }
      }

      const prevBaseline = baselineMarkdown;
      const prevDirty = hasUserDocChange;
      const prevPicks = picksRef.current;
      const httpBaseBody = lastConfirmedServerBody;
      baselineMarkdown = md;
      hasUserDocChange = false;
      committing = true;
      if (propsRef.current.mode === "insert" && !isBoundInsert) committedOnce = true;
      setCommitError(null);
      if (closeAfter) {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
      }
      const { body: builtBody, meta } = buildCommitPayload(md, reason, attachments, notifyAgents);
      const wireBody = isBoundInsert ? normalizeAttachmentRefs(builtBody, allAttachments) : builtBody;
      const effectiveMeta: LiveBlockCommitMeta = {
        ...meta,
        ...(launchMaterialized.rewritten ? { selections: undefined } : {}),
        ...(launchMaterialized.launch === false ? { launch: false } : {}),
        ...(launchMaterialized.pendingLaunch ? { pendingLaunch: launchMaterialized.pendingLaunch } : {}),
      };
      const commitMeta: LiveBlockCommitMeta = propsRef.current.mode === "edit" || isBoundInsert
        ? { ...effectiveMeta, baseBody: httpBaseBody }
        : effectiveMeta;
      const committedIds = new Set(attachments.map((item) => item.id));
      // Z3-proved media buffer invariant: NEVER clear `attachedFiles` while the
      // editor stays mounted during channel-create / POST / bound edit PATCH.
      if (attachments.length > 0 && liveMediaShouldClearEditorBuffer(closeAfter, false)) {
        setAttachedFiles((prev) => prev.filter((item) => !committedIds.has(item.id)));
      }
      const activeBoundId = isBoundInsert ? boundBlockId : null;
      const commitPromise = activeBoundId && propsRef.current.onEditBoundBlock
        ? Promise.resolve(propsRef.current.onEditBoundBlock(activeBoundId, wireBody, commitMeta)).then(() => activeBoundId)
        : Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta));
      if (closeAfter && activeBoundId) {
        releaseBoundOwnership();
        propsRef.current.onCancel();
      }
      void commitPromise
        .then((committedId) => {
          preHttpCommitServerBody = httpBaseBody;
          lastConfirmedServerBody = normalizeAttachmentRefs(wireBody, allAttachments);
          updateBaselineSummonKeys(wireBody);
          for (const id of committedIds) committedAttachmentIds.add(id);
          if (propsRef.current.mode === "edit") {
            hasLocalHttpCommit = true;
            hasReceivedPostCommitSync = false;
          }
          clearCommittedAgentPicks();
          if (
            attachments.length > 0
            && propsRef.current.mode === "edit"
            && liveMediaShouldClearEditorBuffer(closeAfter, true)
          ) {
            const nextAttached = attachedFilesRef.current.filter((item) => !committedIds.has(item.id));
            attachedFilesRef.current = nextAttached;
            setAttachedFiles(nextAttached);
          }
          if (activeBoundId) return;
          const hasBlockId = typeof committedId === "string" && committedId.length > 0 && !view.isDestroyed;
          const queuedCloseClean = Boolean(queuedCommit?.closeAfter) && currentMarkdown().trim() === builtBody.trim();
          const resolvedAction = liveInsertCommitResolvedAction({
            isInsert: propsRef.current.mode === "insert",
            closeAfter,
            dismissed,
            queuedCloseAfter: queuedCloseClean,
            hasBlockId,
            hasBindHandler: Boolean(propsRef.current.onEditBoundBlock),
          });
          if (resolvedAction === "bind_in_place" && hasBlockId) {
            // Single-mount in-place binding: bind the server blockId onto THIS
            // exact mounted editor with 0 DOM unmounts, 0 EditorView recreations,
            // and 0 IME interruptions.
            boundBlockId = committedId;
            propsRef.current.onBindBlock?.(committedId);
            if (!view.isDestroyed && currentMarkdown().trim() !== baselineMarkdown.trim()) {
              hasUserDocChange = true;
              scheduleAutoCommit();
            }
          } else if (resolvedAction === "dismiss") {
            queuedCommit = null;
            dismissAndClose();
          }
        })
        .catch((error: unknown) => rollbackFailedCommit(error, prevBaseline, prevDirty, attachments, prevPicks))
        .finally(() => {
          committing = false;
          drainQueuedCommit();
          if (pendingCrdtAttach && !committing && !crdtAttached && !crdtFallback && crdtSession?.synced) {
            scheduleCrdtAttach();
          }
        });
      return true;
    };

    const canAutoCommitNow = (): boolean => (
      !dismissed &&
      !committing &&
      !isImeBusy() &&
      imeKeyGraceTimer === null &&
      !isAnyCompletionOpen() &&
      uploadingCountRef.current === 0 &&
      !(launchPreviewRef.current.intent?.mode === "explicit-summon" && launchPreviewRef.current.loading) &&
      !shouldBufferLiveBlockAutoCommit(
        propsRef.current.mode === "edit" || boundBlockId !== null ? "edit" : "insert",
        baselineMarkdown,
        currentMarkdown(),
      )
    );

    const scheduleAutoCommit = () => {
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      if (!canAutoCommitNow()) return;
      const unsentCount = boundBlockId !== null
        ? attachedFilesRef.current.filter((item) => !committedAttachmentIds.has(item.id)).length
        : attachedFilesRef.current.length;
      if (!hasUserDocChange && unsentCount === 0) return;
      const delay = propsRef.current.autoCommitMs ?? LIVE_BLOCK_AUTOCOMMIT_MS;
      autoCommitTimer = window.setTimeout(() => {
        autoCommitTimer = null;
        if (!canAutoCommitNow()) return;
        const closeAfter = propsRef.current.mode === "insert" && !propsRef.current.onEditBoundBlock;
        commitIfDirty("pause", closeAfter);
      }, delay);
    };
    resumeAutoCommitRef.current = scheduleAutoCommit;

    const cancelAndRevertIfBuffered = () => {
      if (
        propsRef.current.mode === "edit"
        && hasUserDocChange
        && !view.isDestroyed
        && shouldBufferCollaborationDeclarationEdit(baselineMarkdown, currentMarkdown())
      ) {
        const baselineDoc = buildInitialDoc(baselineMarkdown);
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, baselineDoc.content);
        tr.setMeta("liveBlockExternal", true);
        tr.setMeta("liveBlockSync", true);
        view.dispatch(tr);
        hasUserDocChange = false;
        setDraftText(baselineMarkdown);
      }
      setCommitError(null);
      dismissAndClose();
    };
    applyBufferedCommitRef.current = () => {
      if (!dismissed && !view.isDestroyed) {
        commitIfDirty("shortcut", true);
      }
    };
    cancelBufferedEditRef.current = cancelAndRevertIfBuffered;

    const activePendingUploads = pendingUploadsRef.current;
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
    const removeInlineImageBySrc = (src: string) => {
      const found = findImagePosBySrc(src);
      if (!found || view.isDestroyed) return;
      const tr = view.state.tr.delete(found.pos, found.pos + found.node.nodeSize);
      tr.setMeta("liveBlockSync", true);
      view.dispatch(tr);
      setInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
    };
    removeInlineImageBySrcRef.current = removeInlineImageBySrc;

    const insertInlineImageAtCaret = (src: string, alt: string) => {
      if (view.isDestroyed) return;
      const imageNode = pageSchema.nodes.image.create({ src, alt });
      const { $from, empty } = view.state.selection;
      const inEmptyParagraph = empty && $from.parent.type === pageSchema.nodes.paragraph && $from.parent.content.size === 0;
      const tr = inEmptyParagraph
        ? view.state.tr.replaceSelection(new Slice(Fragment.from(imageNode), 0, 0))
        : view.state.tr.insert(
            $from.depth > 0 ? $from.after(1) : view.state.doc.content.size,
            pageSchema.nodes.paragraph.create(null, Fragment.from(imageNode)),
          );
      view.dispatch(tr.scrollIntoView());
      setInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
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

      for (const { file, pending } of entries) {
        const updatePending = (patch: Partial<Pick<PendingLiveUpload, "status" | "progress" | "width" | "height">>) => {
          const live = pendingUploadsRef.current.get(pending.id);
          if (!live || live.controller.signal.aborted || dismissed) return;
          const next: PendingLiveUpload = { ...live, ...patch };
          pendingUploadsRef.current.set(pending.id, next);
          setPendingUploads((prev) => prev.map((item) => (item.id === pending.id ? next : item)));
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

        if (pending.kind === "image" && !view.isDestroyed) {
          insertInlineImageAtCaret(`attachment:${pending.id}`, pending.name);
        } else if (pending.kind === "video") {
          void readVideoAttachmentMetadata(file).then((meta) => {
            if (meta.width && meta.height) {
              updatePending({ width: meta.width, height: meta.height });
            }
          }).catch(() => undefined);
        }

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
          const wasActive = finishPending(reusePreviewUrl);
          if (!wasActive || pending.controller.signal.aborted || dismissed) {
            if (uploaded?.url) URL.revokeObjectURL(uploaded.url);
            removeInlineImageBySrc(`attachment:${pending.id}`);
            return;
          }
          if (!uploaded) {
            removeInlineImageBySrc(`attachment:${pending.id}`);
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
          if (uploadedKind === "image") {
            knownUploadedImagesRef.current.set(mergedUploaded.id, mergedUploaded);
          }
          const nextAttached = [...attachedFilesRef.current, mergedUploaded];
          attachedFilesRef.current = nextAttached;
          setAttachedFiles(nextAttached);
          if (uploadedKind === "image" && !view.isDestroyed) {
            const pendingSrc = `attachment:${pending.id}`;
            const found = findImagePosBySrc(pendingSrc);
            if (found) {
              const tr = view.state.tr.setNodeMarkup(found.pos, undefined, {
                ...found.node.attrs,
                src: `attachment:${mergedUploaded.id}`,
                alt: mergedUploaded.name || found.node.attrs.alt || "image",
              });
              tr.setMeta("liveBlockSync", true);
              view.dispatch(tr);
              setInlineImageIds(inlineImageAttachmentIdsOfDoc(view.state.doc));
            } else {
              insertInlineImageAtCaret(`attachment:${mergedUploaded.id}`, mergedUploaded.name || "image");
            }
            hasUserDocChange = true;
            scheduleAutoCommit();
          } else {
            hasUserDocChange = true;
            scheduleAutoCommit();
          }
        }, (error: unknown) => {
          const wasActive = finishPending(false);
          removeInlineImageBySrc(`attachment:${pending.id}`);
          if (!wasActive || pending.controller.signal.aborted || dismissed) return;
          if (error instanceof DOMException && error.name === "AbortError") return;
          setCommitError(userErrorMessage(error, "That didn't work") ?? "Couldn't upload file");
        });
      }
    };
    uploadFilesRef.current = uploadFiles;
    const uploadHandle = propsRef.current.uploadHandleRef;
    if (uploadHandle) {
      uploadHandle.current = uploadFiles;
    }

    const enterImeComposition = () => {
      composing = true;
      compositionSettling = false;
      composingRef.current = true;
      crdtSession?.setComposing(true);
      if (compositionSettleTimer !== null) {
        window.clearTimeout(compositionSettleTimer);
        compositionSettleTimer = null;
      }
      if (imeKeyGraceTimer !== null) {
        window.clearTimeout(imeKeyGraceTimer);
        imeKeyGraceTimer = null;
      }
      if (propsRef.current.completion?.enabled) {
        completionRef.current.dismissLaunchContinuation();
      }
      clearEditTimers();
    };

    const scheduleCompositionSettle = (attempt = 0) => {
      composing = false;
      compositionSettling = true;
      composingRef.current = true;
      if (compositionSettleTimer !== null) {
        window.clearTimeout(compositionSettleTimer);
      }
      compositionSettleTimer = window.setTimeout(() => {
        compositionSettleTimer = null;
        if (dismissed || view.isDestroyed || composing) return;
        if (view.composing && attempt < 5) {
          scheduleCompositionSettle(attempt + 1);
          return;
        }
        compositionSettling = false;
        composingRef.current = false;
        crdtSession?.setComposing(false);
        if (deferredCommitAfterIme) {
          const deferred = deferredCommitAfterIme;
          deferredCommitAfterIme = null;
          const committed = commitIfDirty(deferred.reason, deferred.closeAfter);
          if (committed && deferred.closeAfter) return;
        }
        if (pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
          scheduleCrdtAttach();
        }
        if (pendingAwarenessRefresh && crdtAttached) {
          pendingAwarenessRefresh = false;
          view.dispatch(view.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
        }
        if (propsRef.current.completion?.enabled) {
          decorationInputsRef.current = latestDecorationInputsRef.current;
          view.setProps({});
        }
        updateMentionMenu();
        emitDraft(true);
        scheduleAutoCommit();
      }, LIVE_BLOCK_IME_SETTLE_MS);
    };

    const updateMentionMenu = () => {
      const { selection, doc } = view.state;
      if (propsRef.current.completion?.enabled) {
        // Pause completion churn while IME composes so intermediate pinyin
        // letters never flash the `@` dropdown; `compositionend` syncs once settled.
        if (isImeBusy()) return;
        if (!selection.empty || isLiveBlockCodeSelection(view.state)) {
          completionRef.current.setCursor(-1);
          return;
        }
        if (fieldRef.current) completionRef.current.syncCursor(fieldRef.current);
        syncCaretRectRef.current();
        return;
      }
      if (!selection.empty || isImeBusy()) {
        setMentionQuery(null);
        return;
      }
      const found = detectActiveMentionQuery(doc, selection.from);
      setMentionQuery(found);
      if (found) {
        setMentionIndex(0);
        syncCaretRectRef.current();
      }
    };

    const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
      if (!snap) return true;
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content);
      const maxPos = tr.doc.content.size;
      tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos)));
      tr.setMeta("liveBlockUndo", true);
      view.dispatch(tr);
      return true;
    };

    const handleMentionEnter = (): boolean => {
      if (isImeBusy()) return false;
      if (mentionOpenRef.current) {
        const picked = filteredMentionsRef.current[mentionIndexRef.current];
        if (picked) {
          applyMentionRef.current(picked);
          return true;
        }
      }
      return false;
    };

    const handleSplitEnter = (): boolean => {
      if (isImeBusy()) return false;
      return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(view.state, view.dispatch, view);
    };

    const handleBackspace = (): boolean => {
      if (isImeBusy()) return false;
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
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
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
      const md = currentMarkdown();
      const moved = propsRef.current.onNavigateAdjacent(direction, coords.left, md);
      if (!moved) return false;
      commitIfDirty("navigate", false);
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
      return true;
    };

    let decoCache: { doc: DocNode; inputs: MentionDecorationInputs; set: DecorationSet } | null = null;
    const mentionDecorations = (state: EditorState): DecorationSet => {
      if (!propsRef.current.completion?.enabled) return DecorationSet.empty;
      const inputs = decorationInputsRef.current;
      if (
        decoCache &&
        decoCache.doc === state.doc &&
        decoCache.inputs.mentionIndex === inputs.mentionIndex &&
        decoCache.inputs.busyInstances === inputs.busyInstances &&
        decoCache.inputs.currentUserIdentityId === inputs.currentUserIdentityId &&
        decoCache.inputs.references === inputs.references &&
        decoCache.inputs.omitAvatar === inputs.omitAvatar
      ) {
        return decoCache.set;
      }
      const text = editableMarkdownOf(state.doc);
      const set = text
        ? buildMentionSpanDecorations(
            state.doc,
            text,
            (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text),
            inputs,
            portals,
          )
        : DecorationSet.empty;
      decoCache = { doc: state.doc, inputs, set };
      return set;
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
      keymap({
        "Mod-z": runUndo,
        "Mod-Shift-z": runRedo,
        "Mod-y": runRedo,
        "Mod-b": toggleMark(pageSchema.marks.strong),
        "Mod-i": toggleMark(pageSchema.marks.em),
        "Mod-e": toggleMark(pageSchema.marks.code),
        "Mod-Shift-s": toggleMark(pageSchema.marks.strike),
        "Shift-Mod-x": toggleMark(pageSchema.marks.strike),
        "Mod-Alt-0": setBlockKind("paragraph"),
        "Mod-Alt-1": setBlockKind("h1"),
        "Mod-Alt-2": setBlockKind("h2"),
        "Mod-Alt-3": setBlockKind("h3"),
        "Shift-Mod-7": setBlockKind("ordered"),
        "Shift-Mod-8": setBlockKind("bullet"),
        "Shift-Mod-9": setBlockKind("task"),
        "Mod-Enter": () => {
          if (isImeBusy()) return false;
          commitIfDirty("shortcut", true);
          return true;
        },
        Escape: () => {
          if (isImeBusy()) return false;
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
            commitIfDirty("shortcut", true);
            return true;
          }
          cancelAndRevertIfBuffered();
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
          return chainCommands(goToNextCell(1), sinkListItem(pageSchema.nodes.list_item))(view.state, view.dispatch);
        },
        "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(pageSchema.nodes.list_item)),
        "Shift-Enter": chainCommands(exitCode, (state, dispatch) => {
          dispatch?.(state.tr.replaceSelectionWith(pageSchema.nodes.hard_break.create()).scrollIntoView());
          return true;
        }),
        Enter: handleMentionEnter,
        ArrowUp: () => handleVerticalNav("up"),
        ArrowDown: () => handleVerticalNav("down"),
      }),
      typoraKeymap(),
      keymap({
        Enter: handleSplitEnter,
        Backspace: handleBackspace,
      }),
      markdownShortcuts(),
      taskShortcut,
      pasteLink,
      codeHighlight(),
      tableEditing(),
      tableCells(),
      referenceChips(() => referenceTargetsRef.current),
      liveBlockPictureRowDecorations(),
      liveMentionDecorations(() => !propsRef.current.completion?.enabled),
      keymap(baseKeymap),
      dropCursor(),
      gapCursor(),
    ];

    const attachCrdt = () => {
      if (!crdtSession || crdtAttached || crdtFallback || dismissed || view.isDestroyed) return;
      const preSyncMd = editableMarkdownOf(view.state.doc);
      const preSyncDirty = hasUserDocChange && preSyncMd !== baselineMarkdown;
      const preSyncBaseline = baselineMarkdown;
      const { from, to, head } = view.state.selection;
      const preSyncOffsets = markdownCursorOffsetsOf(view.state.doc, from, to, head);
      const hadFocus = view.hasFocus();

      const syncedDoc = crdtSession.fragment.length > 0
        ? yXmlFragmentToProseMirrorRootNode(crdtSession.fragment, pageSchema)
        : view.state.doc;
      const undoManager = createChannelBlockLocalUndoManager(crdtSession.fragment);
      const session = crdtSession;

      const crdtPlugins: Plugin[] = [
        ySyncPlugin(session.fragment),
        yCursorPlugin(session.awareness, {
          awarenessStateFilter: (own: number, clientId: number) =>
            isPrimaryAgentAwarenessClient(session.awareness.getStates(), clientId, {
              ownClientId: own,
              meta: session.awareness.meta,
            }),
          cursorBuilder: (peerUser, clientId) => {
            const peerState = session.awareness.getStates().get(clientId);
            const appearance = propsRef.current.crdtSession?.resolveCursorFace?.(
              peerUser as PageCursorAwarenessUser,
            );
            return buildUnifiedPageCursorElement(
              peerUser as PageCursorAwarenessUser,
              clientId,
              Boolean(peerState?.idle),
              appearance,
            );
          },
          selectionBuilder: (peerUser) => buildUnifiedPageSelectionAttrs(peerUser),
        }),
        yUndoPlugin({ undoManager }),
      ];

      crdtAttached = true;
      pendingCrdtAttach = false;
      const nextState = EditorState.create({
        schema: pageSchema,
        doc: syncedDoc,
        plugins: [...crdtPlugins, ...buildBasePlugins()],
      });
      view.updateState(nextState);
      view.dom.dataset.liveBlockCrdt = "active";

      const syncedMd = editableMarkdownOf(view.state.doc);
      baselineMarkdown = syncedMd;
      lastConfirmedServerBody = syncedMd;
      updateBaselineSummonKeys(syncedMd);
      if (crdtSyncWaitTimer !== null) {
        window.clearTimeout(crdtSyncWaitTimer);
        crdtSyncWaitTimer = null;
      }
      setIsEmptyDoc(syncedMd.trim().length === 0);

      if (preSyncDirty) {
        if (syncedMd === preSyncBaseline && preSyncMd.includes("\n")) {
          const preSyncDoc = buildInitialDoc(preSyncMd);
          view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, preSyncDoc.content));
        } else {
          const patch = minimalTextPatch(preSyncBaseline, preSyncMd);
          const startOffset = syncedMd === preSyncBaseline
            ? patch.start
            : Math.min(patch.start, syncedMd.length);
          const endOffset = syncedMd === preSyncBaseline
            ? patch.oldEnd
            : Math.min(patch.oldEnd, syncedMd.length);
          const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, startOffset, syncedMd);
          const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, endOffset, syncedMd);
          view.dispatch(view.state.tr.insertText(patch.insert, pmFrom, pmTo));
        }
      } else {
        setDraftText(syncedMd);
        if (liveInsertAcceptsBodyChange(dismissed)) {
          propsRef.current.onBodyChange?.(syncedMd);
        }
      }

      const activeMd = editableMarkdownOf(view.state.doc);
      const pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, preSyncOffsets.selectionStart, activeMd);
      const pmEnd = preSyncOffsets.selectionStart === preSyncOffsets.selectionEnd
        ? pmStart
        : proseMirrorPosOfMarkdownOffset(view.state.doc, preSyncOffsets.selectionEnd, activeMd);
      if (view.state.selection.from !== pmStart || view.state.selection.to !== pmEnd) {
        view.dispatch(
          view.state.tr
            .setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd))
            .setMeta("liveBlockSync", true),
        );
      }
      if (hadFocus && !view.hasFocus()) {
        if (channelEditFocusPreventScroll(propsRef.current.mode === "edit", propsRef.current.initialCaret?.kind === "coords")) {
          view.dom.focus({ preventScroll: true });
        }
        if (!view.hasFocus()) view.focus();
      }
    };

    const scheduleCrdtAttach = () => {
      if (!crdtSession || crdtAttached || crdtFallback || dismissed || view.isDestroyed || !crdtSession.synced) {
        return;
      }
      const syncedMd = crdtSession.fragment.length > 0
        ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(crdtSession.fragment, pageSchema))
        : editableMarkdownOf(view.state.doc);
      const decision = decideCrdtAttach({
        composing: isImeBusy(),
        committing,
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

    const view: EditorView = new EditorView(host, {
      state: EditorState.create({
        schema: pageSchema,
        doc: initialDoc,
        plugins: buildBasePlugins(),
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
      nodeViews: {
        list_item: (node, editorView, getPos) => new ListItemView(node, editorView, getPos),
        image: liveBlockImageView(() => imageResolverRef.current, imageViewsRef.current),
        code_block: liveBlockCodeBlockView(),
        table: liveBlockTableView(),
      },
      decorations: mentionDecorations,
      handleKeyDown: (_view, event) => {
        if (isLiveBlockImeKeyEvent(event)) {
          if (event.isComposing) {
            enterImeComposition();
          } else {
            // Bare `Process` / keyCode 229 before `compositionstart` (or Windows IME toggle):
            // pause pending auto-commit & promotion briefly without permanently latching `composing`.
            if (autoCommitTimer !== null) {
              window.clearTimeout(autoCommitTimer);
              autoCommitTimer = null;
            }
            if (crdtAttachTimer !== null) {
              window.clearTimeout(crdtAttachTimer);
              crdtAttachTimer = null;
            }
            if (imeKeyGraceTimer !== null) {
              window.clearTimeout(imeKeyGraceTimer);
            }
            imeKeyGraceTimer = window.setTimeout(() => {
              imeKeyGraceTimer = null;
              if (!dismissed && !view.isDestroyed && !isImeBusy()) {
                scheduleAutoCommit();
              }
            }, LIVE_BLOCK_IME_SETTLE_MS);
          }
          return false;
        }
        if (isImeBusy()) return false;
        if (!propsRef.current.completion?.enabled || !completionRef.current.isCompletionOpen) return false;
        return completionRef.current.handleCompletionKeyDown(keyEvent(event));
      },
      handlePaste: (_view, event) => {
        const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
        if (!uploader || !event.clipboardData) return false;
        const files = extractTransferFiles(event.clipboardData);
        if (files.length === 0) return false;
        // Copying files from Finder/Explorer can also put their filenames in text/plain;
        // if clipboard holds unrelated non-filename text alongside a non-image file, paste the text instead.
        const plainText = event.clipboardData.getData("text/plain").trim();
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
        beforeinput: (_view, event) => {
          if (isLiveBlockImeInputEvent(event as InputEvent)) {
            enterImeComposition();
          }
          return false;
        },
        input: (_view, event) => {
          const input = event as InputEvent;
          if (isLiveBlockImeInputEvent(input)) {
            enterImeComposition();
          } else if (composing && !view.composing) {
            scheduleCompositionSettle();
          }
          return false;
        },
        compositionstart: () => {
          enterImeComposition();
          return false;
        },
        compositionupdate: () => {
          enterImeComposition();
          return false;
        },
        compositionend: () => {
          scheduleCompositionSettle();
          return false;
        },
        blur: (_view, event) => {
          const nextFocus = (event as FocusEvent).relatedTarget;
          if (isInsideEditorSurface(nextFocus instanceof Node ? nextFocus : null)) {
            return false;
          }
          if (propsRef.current.completion?.enabled) {
            completionRef.current.setCursor(-1);
          }
          setMentionQuery(null);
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
      dispatchTransaction(transaction: Transaction) {
        const imeBusy = isImeBusy();
        if (
          isDeferrableImeDecorationTransaction(transaction, imeBusy)
          && (transaction.getMeta(yCursorPluginKey) || transaction.getMeta(referencesKey))
        ) {
          if (transaction.getMeta(yCursorPluginKey)) pendingAwarenessRefresh = true;
          return;
        }
        const applied = applyLiveBlockTransaction(view, transaction);
        if (!applied) return;
        if (transaction.docChanged || transaction.selectionSet) {
          localCursorSyncRef.current?.();
        }
        const { before, next: nextState } = applied;
        if (transaction.docChanged) {
          const ySyncMeta = transaction.getMeta(ySyncPluginKey) as
            | { isChangeOrigin?: boolean; isUndoRedoOperation?: boolean }
            | undefined;
          const isRemoteYjsChange = Boolean(ySyncMeta?.isChangeOrigin && !ySyncMeta?.isUndoRedoOperation);
          const nextMd = editableMarkdownOf(nextState.doc);
          const nextInlineImageIds = inlineImageAttachmentIdsOfDoc(nextState.doc);
          setInlineImageIds(nextInlineImageIds);
          if (!transaction.getMeta("liveBlockSync")) {
            for (const [pendingId, pendingItem] of pendingUploadsRef.current) {
              if (pendingItem.kind === "image" && !nextInlineImageIds.has(pendingId)) {
                cancelPendingUpload(pendingId);
              }
            }
          }
          const currentAttached = attachedFilesRef.current;
          const removedImageIds = new Set<string>();
          for (const item of currentAttached) {
            if (detectLiveMediaKind(item) === "image" && !nextInlineImageIds.has(item.id)) {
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
          if (isRemoteYjsChange) {
            if (!hasUserDocChange) baselineMarkdown = nextMd;
            setDraftText(nextMd);
            if (liveInsertAcceptsBodyChange(dismissed)) {
              propsRef.current.onBodyChange?.(nextMd);
            }
            updateMentionMenu();
            return;
          }
          hasUserDocChange = true;
          lastUserInputAt = Date.now();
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
          if (liveInsertAcceptsBodyChange(dismissed)) {
            propsRef.current.onBodyChange?.(nextMd);
          }
          updateMentionMenu();
          if (!isImeBusy()) {
            emitDraft(true);
            scheduleAutoCommit();
          }
        } else if (transaction.selectionSet) {
          if (!transaction.getMeta("liveBlockInit") && !transaction.getMeta("liveBlockSync")) {
            updateMentionMenu();
          }
          if (!isImeBusy()) {
            emitDraft(true);
          }
        }
      },
    });
    viewRef.current = view;
    setEditorView(view);

    const fieldAdapter: ComposerField = {
      element: view.dom,
      get value() {
        return view.isDestroyed ? "" : editableMarkdownOf(view.state.doc);
      },
      set value(next: string) {
        if (view.isDestroyed) return;
        const cur = editableMarkdownOf(view.state.doc);
        if (cur === next) return;
        const doc = buildInitialDoc(next);
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
        tr.setMeta("liveBlockExternal", true);
        view.dispatch(tr);
      },
      get selectionStart() {
        if (view.isDestroyed) return 0;
        const { from, to, head } = view.state.selection;
        return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionStart;
      },
      get selectionEnd() {
        if (view.isDestroyed) return 0;
        const { from, to, head } = view.state.selection;
        return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionEnd;
      },
      get disabled() {
        return false;
      },
      setSelectionRange(start: number, end: number) {
        if (view.isDestroyed) return;
        const md = editableMarkdownOf(view.state.doc);
        const pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, start, md);
        const pmEnd = start === end ? pmStart : proseMirrorPosOfMarkdownOffset(view.state.doc, end, md);
        const tr = view.state.tr.setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd));
        view.dispatch(tr);
        if (propsRef.current.completion?.enabled) {
          completionRef.current.syncCursor(fieldAdapter);
        }
      },
      focus(options?: FocusOptions) {
        if (view.isDestroyed) return;
        view.dom.focus(options);
        if (!view.hasFocus()) view.focus();
      },
      blur() {
        if (!view.isDestroyed) view.dom.blur();
      },
    };
    fieldRef.current = fieldAdapter;
    (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = fieldAdapter;

    applyExternalDraftRef.current = (next: string) => {
      if (view.isDestroyed) return;
      const cur = editableMarkdownOf(view.state.doc);
      if (cur === next) return;
      const patch = minimalTextPatch(cur, next);
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.start, cur);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.oldEnd, cur);
      const tr = view.state.tr.insertText(patch.insert, pmFrom, pmTo);
      tr.setMeta("liveBlockExternal", true);
      view.dispatch(tr);
      view.focus();
    };

    applyMentionRef.current = (candidate: InlineMentionCandidate) => {
      const active = mentionQueryRef.current;
      if (!active || view.isDestroyed) return;
      const insertText = `@${candidate.token} `;
      view.dispatch(view.state.tr.insertText(insertText, active.from, active.to));
      setMentionQuery(null);
      view.focus();
      scheduleAutoCommit();
    };

    const initialSelection = resolveInitialSelection(view, propsRef.current.initialCaret);
    view.dispatch(view.state.tr.setSelection(initialSelection).setMeta("liveBlockInit", true));
    const focusEditorView = () => {
      const preventScroll = channelEditFocusPreventScroll(
        propsRef.current.mode === "edit",
        propsRef.current.initialCaret?.kind === "coords",
      );
      if (preventScroll) {
        view.dom.focus({ preventScroll: true });
      }
      if (!view.hasFocus()) {
        view.focus();
      }
    };
    let focusRaf = 0;
    if (propsRef.current.autoFocus !== false) {
      focusEditorView();
      recommitFocusedSelection(view.dom);
      focusRaf = window.requestAnimationFrame(() => {
        focusRaf = 0;
        if (dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
        const active = document.activeElement;
        if (!active || active === document.body || active === document.documentElement) {
          focusEditorView();
          recommitFocusedSelection(view.dom);
        }
      });
    }
    if (propsRef.current.completion?.enabled) {
      // Opening an existing block in edit mode (including post-pause promotion
      // from insert -> edit) must never spontaneously pop open `@` completion.
      if (propsRef.current.mode === "insert") {
        completionRef.current.syncCursor(fieldAdapter);
      } else {
        completionRef.current.setCursor(-1);
      }
    }
    if (propsRef.current.initialFiles?.length) {
      uploadFiles(propsRef.current.initialFiles);
    }
    if (hasUserDocChange) {
      scheduleAutoCommit();
    }

    if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
      reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
      const crdtConfig = propsRef.current.crdtSession;
      if (crdtConfig && crdtConfig.channelId && crdtConfig.token) {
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
        view.dom.dataset.liveBlockCrdt = "connecting";
        crdtSession = new ChannelBlockYjsSession({
          channelId: crdtConfig.channelId,
          blockId: propsRef.current.blockId,
          token: crdtConfig.token,
          user: {
            ...(currentUser?.id ? { id: currentUser.id } : {}),
            name: displayName,
            color: resolvedColor,
          },
        });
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
            lastConfirmedServerBody = event.body;
            if (!hasUserDocChange) baselineMarkdown = event.body;
            if (!crdtAttached && pendingCrdtAttach) {
              hasReceivedPostCommitSync = true;
              scheduleCrdtAttach();
            }
            propsRef.current.crdtSession?.onCommitted?.(event.body, event.entityVersion);
            return;
          }
          if (event.type === "external_sync") {
            if (crdtAttached) {
              if (!hasUserDocChange) {
                const syncedNow = currentMarkdown();
                baselineMarkdown = syncedNow;
                lastConfirmedServerBody = syncedNow;
              }
            } else {
              hasReceivedPostCommitSync = true;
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
        crdtSession.start();
      }
    }
    emitDraft(true, true);
    keepaliveTimer = window.setInterval(() => {
      if (!dismissed && !view.isDestroyed && !isImeBusy()) emitDraft(true, true);
    }, LIVE_BLOCK_KEEPALIVE_MS);

    return () => {
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("pointerup", onWindowPointerEnd, true);
      window.removeEventListener("pointercancel", onWindowPointerEnd, true);
      window.removeEventListener("blur", onWindowPointerEnd);
      if (focusRaf) window.cancelAnimationFrame(focusRaf);
      if (
        pendingBlurCommit
        && !dismissed
        && !isImeBusy()
        && uploadingCountRef.current === 0
        && (propsRef.current.shouldCommitOnUnmount?.() ?? true)
      ) {
        pendingBlurCommit = false;
        commitIfDirty("blur", false);
      }
      deferredCommitAfterIme = null;
      queuedCommit = null;
      clearTimers();
      crdtUnsubscribe?.();
      crdtUnsubscribe = null;
      crdtSession?.destroy({ drainFlush: flushedBeforeDestroy });
      crdtSession = null;
      if (!dismissed) {
        dismissed = true;
        emitDraft(false, true);
      }
      releaseBoundOwnership();
      if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
        reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
      }
      for (const item of activePendingUploads.values()) {
        item.controller.abort();
        item.request?.abort();
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      activePendingUploads.clear();
      uploadingCountRef.current = 0;
      delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
      if (uploadHandle?.current === uploadFiles) {
        uploadHandle.current = null;
      }
      fieldRef.current = null;
      viewRef.current = null;
      setEditorView(null);
      view.destroy();
    };
  }, [props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId, portals]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (
      !view
      || view.isDestroyed
      || composingRef.current
      || view.composing
      || !propsRef.current.completion?.enabled
      || (!hasMentionToken && !referenceRanges?.length)
    ) {
      return;
    }
    decorationInputsRef.current = latestDecorationInputsRef.current;
    view.setProps({});
  }, [mentionReadIndex, busyInstances, currentUserIdentityId, referenceRanges, hasMentionToken]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed || composingRef.current || view.composing || !referenceTargets) return;
    view.dispatch(view.state.tr.setMeta(referencesKey, true));
  }, [referenceTargets]);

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
      className={cn("relative", props.className)}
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
      <div ref={editorHostWrapRef} className="relative">
        {props.placeholder && isEmptyDoc && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 mt-0.5 text-[15px] leading-[1.75] text-muted-foreground/45 select-none"
          >
            {props.placeholder}
          </div>
        )}
        <div ref={hostRef} />
        <LocalHumanEditorCursor
          view={editorView}
          containerRef={editorHostWrapRef}
          syncRef={localCursorSyncRef}
          label={localCursorIdentity.label}
          color={localCursorIdentity.color}
          face={localCursorIdentity.face}
          hasPlaceholder={Boolean(props.placeholder && isEmptyDoc)}
          editable
        />
      </div>
      {portalEntries.map((entry) => (
        entry.face ? createPortal(<MentionChipFace of={entry.face} />, entry.element, entry.key) : null
      ))}
      {(attachedFiles.some((file) => !inlineImageIds.has(file.id)) || pendingUploads.some((item) => item.kind !== "image" || !inlineImageIds.has(item.id))) && (
        <div
          className="mt-2 grid w-full max-w-[min(42rem,100%)] min-w-0 grid-cols-2 gap-2 sm:grid-cols-3"
          data-testid="live-block-attachments"
        >
          {attachedFiles.filter((file) => !inlineImageIds.has(file.id)).map((file) => {
            const mediaKind = detectLiveMediaKind(file);
            const isVideo = mediaKind === "video";
            const isImage = mediaKind === "image";
            const mediaUrl = typeof file.url === "string" && file.url ? file.url : null;
            const removeButton = (
              <button
                type="button"
                aria-label={`Remove ${file.name || "attachment"}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))}
                className={cn(
                  "inline-flex items-center justify-center rounded-full transition-colors",
                  (isVideo || isImage) && mediaUrl
                    ? "absolute right-2 top-2 z-20 size-7 bg-black/65 text-white hover:bg-black/85"
                    : "ml-0.5 size-4 hover:bg-foreground/10",
                )}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            );
            if (isVideo && mediaUrl) {
              return (
                <div
                  key={file.id}
                  data-testid="live-block-video-preview"
                  className="col-span-2 sm:col-span-3 min-w-0"
                >
                  <div
                    className="message-video-attachment relative overflow-hidden border border-border [--message-video-aspect:1.777778] [--message-video-max-height:28rem] [aspect-ratio:var(--message-video-aspect)] w-[min(100%,calc(var(--message-video-max-height)*var(--message-video-aspect)))] max-w-full max-h-[var(--message-video-max-height)] min-w-[min(100%,10rem)] min-h-24 rounded-[0.75rem]! bg-black! shadow-none backdrop-filter-none! before:content-none after:content-none"
                    style={videoAspectStyle(file.width, file.height)}
                  >
                    {removeButton}
                    <video
                      src={mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 block h-full w-full bg-black object-contain"
                    />
                  </div>
                </div>
              );
            }
            if (isImage && mediaUrl) {
              return (
                <div
                  key={file.id}
                  data-testid="live-block-image-preview"
                  className="message-image-attachment relative block w-full max-w-[min(12rem,100%)] overflow-hidden rounded-[0.75rem]! border border-border bg-transparent!"
                >
                  {removeButton}
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview for a freshly attached image. */}
                  <img
                    src={mediaUrl}
                    alt={file.name || "image"}
                    className="block aspect-square w-full rounded-[inherit] object-cover"
                  />
                </div>
              );
            }
            return (
              <span
                key={file.id}
                className="col-span-2 sm:col-span-3 inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-muted/65 px-2.5 py-1.5 text-xs text-foreground/85"
              >
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="max-w-[14rem] truncate">{file.name || "attachment"}</span>
                {removeButton}
              </span>
            );
          })}
          {pendingUploads.filter((item) => item.kind !== "image" || !inlineImageIds.has(item.id)).map((item) => {
            const measured = item.status === "uploading" || item.status === "compressing";
            const pct = Math.max(0, Math.min(100, Math.round(item.progress)));
            const statusText = uploadProgressLabel(item.status, pct);
            const cancelButton = (
              <button
                type="button"
                aria-label={`Cancel ${item.name}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => cancelPendingUpload(item.id)}
                className={cn(
                  "inline-flex items-center justify-center rounded-full transition-colors",
                  item.kind === "video" || item.kind === "image"
                    ? "absolute right-2 top-2 z-20 size-7 bg-black/65 text-white hover:bg-black/85"
                    : "ml-0.5 size-4 hover:bg-foreground/10",
                )}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            );
            const progressOverlay = (
              <div
                role="progressbar"
                aria-label={`${statusText} ${item.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={measured ? pct : undefined}
                data-testid="live-block-uploading"
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-black/45 px-3 text-white"
              >
                <svg viewBox="0 0 36 36" className={cn("size-9", !measured && "animate-spin")} aria-hidden="true">
                  <circle cx="18" cy="18" r={UPLOAD_RING_RADIUS} fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                  <circle
                    cx="18" cy="18" r={UPLOAD_RING_RADIUS} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
                    transform="rotate(-90 18 18)"
                    strokeDasharray={UPLOAD_RING_CIRCUMFERENCE}
                    strokeDashoffset={UPLOAD_RING_CIRCUMFERENCE * (1 - (measured ? pct : 25) / 100)}
                    className="transition-[stroke-dashoffset] duration-150"
                  />
                </svg>
                <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-medium tabular-nums">
                  {statusText}
                </span>
                <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                  <div
                    className="h-full bg-white transition-[width] duration-150"
                    style={{ width: `${measured ? pct : 15}%` }}
                  />
                </div>
              </div>
            );
            if (item.kind === "video") {
              return (
                <div
                  key={item.id}
                  data-testid="live-block-upload-placeholder"
                  className="col-span-2 sm:col-span-3 min-w-0"
                >
                  <div
                    className="message-video-attachment relative overflow-hidden border border-border [--message-video-aspect:1.777778] [--message-video-max-height:28rem] [aspect-ratio:var(--message-video-aspect)] w-[min(100%,calc(var(--message-video-max-height)*var(--message-video-aspect)))] max-w-full max-h-[var(--message-video-max-height)] min-w-[min(100%,10rem)] min-h-24 rounded-[0.75rem]! bg-black! shadow-none backdrop-filter-none! before:content-none after:content-none"
                    style={videoAspectStyle(item.width, item.height)}
                  >
                    {cancelButton}
                    {item.previewUrl && (
                      <video
                        src={item.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 block h-full w-full bg-black object-contain opacity-85"
                      />
                    )}
                    {progressOverlay}
                  </div>
                </div>
              );
            }
            if (item.kind === "image" && item.previewUrl) {
              return (
                <div
                  key={item.id}
                  data-testid="live-block-upload-placeholder"
                  className="message-image-attachment relative block w-full max-w-[min(12rem,100%)] overflow-hidden rounded-[0.75rem]! border border-border bg-muted/40"
                >
                  {cancelButton}
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview for an uploading image. */}
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="block aspect-square w-full rounded-[inherit] object-cover opacity-80"
                  />
                  {progressOverlay}
                </div>
              );
            }
            return (
              <span
                key={item.id}
                data-testid="live-block-upload-placeholder"
                className="col-span-2 sm:col-span-3 inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-muted/65 px-2.5 py-1.5 text-xs text-foreground/85"
              >
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="max-w-[12rem] truncate">{item.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums" data-testid="live-block-uploading">
                  {statusText}
                </span>
                {cancelButton}
              </span>
            );
          })}
        </div>
      )}
      {launchPreviewEnabled && launchPreview.intent && (
        <div className="mt-1">
          <ComposerLaunchBar
            intent={launchPreview.intent}
            preview={launchPreview.preview}
            loading={launchPreview.loading}
            overrides={launchPreview.overrides}
            options={launchPreview.options}
            panelPlacement="below"
            className="border-b-0 px-0 py-1"
            onUpdateOverrides={launchPreview.updateOverrides}
            onRestoreFocus={() => viewRef.current?.focus()}
          />
        </div>
      )}
      {declarationEditBuffered && (
        <div
          data-testid="live-block-declaration-buffer-bar"
          className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground"
        >
          <span>
            {declarationEditIncomplete
              ? "Editing agent declaration — finish parameters before applying"
              : "Buffered declaration edit — click outside or press ⌘↵ to apply"}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                cancelBufferedEditRef.current();
              }}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={declarationEditIncomplete}
              onMouseDown={(event) => {
                event.preventDefault();
                applyBufferedCommitRef.current();
              }}
              className="font-medium text-foreground transition-colors hover:text-primary disabled:opacity-45"
            >
              Apply
            </button>
          </div>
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
            "relative mt-2 flex items-center gap-2 text-xs text-muted-foreground",
            props.showAttachButton !== true && "md:hidden [@media(hover:none)]:flex",
          )}
        >
          <button
            type="button"
            aria-label="Attach files"
            aria-expanded={attachMenuOpen ? true : undefined}
            data-testid="live-block-attach-button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleAttachButtonClick}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
          >
            <ImagePlus className="size-4" aria-hidden="true" />
            <span>Photo / Video</span>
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
      {completionEnabled && completion.isCompletionOpen && (() => {
        const popover = (
          <div
            ref={menuRef}
            className={caretPopoverPos ? "z-50" : "absolute left-0 top-full z-40 mt-1.5 w-[min(23rem,100%)]"}
            style={caretPopoverPos ? buildCaretPopoverStyle(caretPopoverPos) : undefined}
            data-testid="live-block-mention-menu"
            data-live-block-completion-popover="true"
            data-completion-placement={caretPopoverPos?.placement ?? "below"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={COMPLETION_POPOVER_CARD_CLASS}>
              {completion.renderOverlays()}
            </div>
          </div>
        );
        return caretPopoverPos && typeof document !== "undefined"
          ? createPortal(popover, document.body)
          : popover;
      })()}
      {!completionEnabled && mentionQuery && filteredMentions.length > 0 && (() => {
        const popover = (
          <div
            ref={menuRef}
            className={fallbackMentionPopoverPos ? "z-50" : "absolute left-0 top-full z-40 mt-1 w-64"}
            style={fallbackMentionPopoverPos ? buildCaretPopoverStyle(fallbackMentionPopoverPos) : undefined}
            data-testid="live-block-mention-menu"
            data-completion-placement={fallbackMentionPopoverPos?.placement ?? "below"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={cn(COMPLETION_POPOVER_CARD_CLASS, "max-h-56 overflow-y-auto p-1.5")}>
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
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors",
                    index === mentionIndex ? "bg-foreground/[0.075] text-foreground" : "text-foreground/85 hover:bg-foreground/[0.05]",
                  )}
                >
                  <Face
                    of={candidate.face}
                    size="xs"
                    shape="circle"
                    showKindBadge={false}
                    glass={false}
                    className="size-5! shrink-0 rounded-full"
                  />
                  <span className="truncate font-medium">@{candidate.label}</span>
                  {candidate.detail && (
                    <span className="ml-auto truncate text-[11.5px] text-muted-foreground">{candidate.detail}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
        return fallbackMentionPopoverPos && typeof document !== "undefined"
          ? createPortal(popover, document.body)
          : popover;
      })()}
    </div>
  );
}
