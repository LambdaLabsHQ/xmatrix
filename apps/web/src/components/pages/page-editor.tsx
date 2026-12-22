"use client";

import { EDITABLE_LINK_CLASS, activatesDocumentLink, reserveLinkPress } from "../document/document-link";
import { startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { ErrorSlip } from "@/components/ui/error-notice";
import { selectionToolbarCapabilities } from "@xmatrix/core-mbt";
import {
  markdownToPageDoc, passageBasis, pageDocBlockAt, pageDocBlocks, pageSchema, type PageDocBlock,
} from "@xmatrix/protocol/page-document";
import {
  Code2, FileCode2, ImagePlus, Heading1, Heading2, Heading3,
  FileText, Hash, List, ListChecks, ListOrdered, Minus, Pilcrow, Quote, Table,
} from "lucide-react";
import { toggleMark } from "prosemirror-commands";
import type { Node as DocNode } from "prosemirror-model";
import { EditorState, Selection, TextSelection, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { redo as yRedo, undo as yUndo, yCursorPluginKey } from "y-prosemirror";
import {
  channelReferenceToken, faceKey, gitHubFileReferenceFrom, gitHubFileReferenceHref, pageBlocks, pageReferenceToken,
  staticFace, type FaceOf, type PageProgramStatus, type PageSummary, type SerializedSpace, type SerializedWorkspace,
} from "@xmatrix/protocol";
import { PlugZap } from "lucide-react";
import { useComposerCompletion } from "@/components/dashboard/composer-completion";
import { openNativeAttachmentPanel } from "@/components/dashboard/composer-attachment-picker";
import { keyEvent, type ComposerField } from "@/components/dashboard/editor-mention-decorations";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { Face, FaceSpaceContext } from "@/components/dashboard/face";
import {
  computeCaretPopoverPosition,
  readCaretViewportRect,
  subscribeViewportReposition,
} from "@/components/dashboard/live-block-completion-position";
import {
  attachTcbDomInputEnvelope,
  flatTextOffsetOfProseMirrorPos,
  proseMirrorPosOfFlatTextOffset,
  sealKernelTransaction,
  type DomEnvelopeController,
} from "@/components/dashboard/tcb-editor-input-bridge";
import { planStaleSafeCompletionPatch } from "@/components/dashboard/tcb-editor-pure-reducers";
import { DocumentCompletionPortal } from "@/components/document/document-completion-portal";
import {
  activeTextblockSnapshot,
  createTextblockCompletionField,
  type ActiveTextblockSnapshot,
} from "@/components/document/document-textblock-completion";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { applyDocumentTransaction, sealDocumentCommand } from "@/components/document/document-transaction";
import { remoteChangesKey } from "@/components/document/document-editor-plugins";
import {
  createDocumentImeGuard,
  dispatchDeferredImeMetas,
  flushViewDomObserver,
  type DocumentImeGuard,
} from "@/components/document/document-ime-guard";
import { DocumentLinkPopover, DocumentSelectionToolbar } from "@/components/document/document-selection-toolbar";
import { commentableTableCell, DocumentTableToolbar, measureTableToolbarPosition } from "@/components/document/document-table-toolbar";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { useAuthToken } from "@/lib/auth-context";
import { faceDirectory } from "@/lib/faces/face-directory";
import type { ChannelReference } from "@/components/dashboard/message-reference-catalog";
import {
  channelReferenceCandidates, pageReferenceCandidates, sectionReferenceCandidates, type ReferenceCandidate,
} from "@/components/dashboard/reference-complete";
import { PaperPopover } from "@/components/ui/material-surfaces";
import type { SelectionFormatMark } from "@/components/ui/selection-toolbar-popover";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { sameValue } from "@/lib/same-value";
import type { PageLiveSession } from "@/lib/pages/page-live-session";
import { isNodeInsideForeignEditorUi, isTargetOwnedByEditorDom } from "@/components/document/editor-foreign-ui";
import { programsKey, type AnswerPageProgramCard } from "./page-program-chips";
import { LocalHumanEditorCursor } from "./local-human-editor-cursor";
import { resolveWorkingCursorColor } from "../dashboard/working-cursor-state";
import type { ReadGitHubFile } from "./page-github-file-embeds";
import {
  insertPageMediaFiles, PAGE_MEDIA_ACCEPT, resolvePageFileDownloadHref, type LocalMedia, type PageMediaInsertAt, type PageMediaUrl, type UploadPageMedia,
} from "./page-media";
import { referencesKey, type PageReferenceTargets } from "./page-reference-chips";
import type { PageCommentComposerContext, PageCommentText } from "./page-comment-box";
import { PageAuthorGutterLayer, type PageBlameSource } from "./page-blame";
import { mountSummonChip, PageMentionSummons, type PageSummons } from "./page-mention-summons";
import type { PageSessionChanges } from "./page-session-changes";
import {
  anchorOffsets, anchorPosition, caretBlockAnchor, discussionsKey,
  editorPlugins, insertRule, insertTable, linkAt, nodeViews, readEditorSelectionContext, readEditorSelectionViewportCoords, scrollToSection,
  rangeAnchor, selectionAnchor, setBlockKind, setLink, sharedPosition, type CursorAppearanceResolver, type CursorPresence, type Discussion,
  type ReadCard,
} from "./page-editor-setup";
import {
  pageInlineCommentsKey,
  pageInlineCommentsPlugin,
  usePageInlineComments,
  type PageInlineCommentDraft,
  type PageInlineCommentHandlers,
} from "./page-inline-comments";
import { insertReference, triggersKey, type PageTrigger } from "./page-triggers";
import { syntaxKey } from "./page-editor-syntax";
import type { WriteAgent } from "./page-writers";
import { instanceMention, type PageInstance } from "./page-instances";
import {
  currentSuggestionTop, leaveSuggestion, pageSuggestions, showSuggestions, stepSuggestion, suggestionsKey,
  takeSuggestion, type PageSuggestion, type SuggestionsReport,
} from "./page-suggestions";
import {
  ensureRecentDiffScrolled, pageRecentDiff, recentDiffKey, showRecentDiff, stepRecentDiff,
  type RecentDiffControl, type RecentDiffReport,
} from "./page-recent-diff";
import {
  commentAnchorKey,
  reconcileCommentDraftAfterSend,
  shouldRestoreCommentDraftAfterFailure,
  stashUnsentComment,
  type UnsentCommentStash,
} from "./page-session-state";

/** The page's own controls over the suggestions laid over it. */
export interface SuggestionControl { take(): void; leave(): void; step(by: -1 | 0 | 1): void }
export type { CursorPresence, Discussion };

/**
 * The page, edited as a document (docs/design/pages-live-document.md §4):
 * markdown is typed, and the caret's line shows its markers. People and
 * Agents share one document with named cursors; the page session keeps its
 * markdown for Agents, revisions and git.
 */

export interface PageSectionActions {
  /** A conversation about the section; from a selection, anchored to that text. */
  discuss?: (blockId: string, anchor?: PassageAnchor) => void;
  /** An in-place comment anchored directly on a Page passage. */
  comment?: (blockId: string, anchor: PassageAnchor, comment: PageCommentText) => void | Promise<void>;
  /** What the inline `@` composer completes from. */
  commentComposer?: PageCommentComposerContext;
}

type PassageAnchor = import("@xmatrix/protocol").PageLinkAnchor;

const EMPTY_FORMAT_MARKS: Record<SelectionFormatMark, boolean> = {
  strong: false,
  em: false,
  code: false,
  strike: false,
};

function enclosingTablePos(state: EditorState): number {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.spec.tableRole === "table") return $from.before(depth);
  }
  return -1;
}

interface Toolbar {
  link: string | null;
  empty: boolean;
  focused: boolean;
  composing: boolean;
  whollyInCodeBlock: boolean;
  hasInlineCodeMark: boolean;
  quote: string;
  /** The selection is in a table, which shows its row and column controls. */
  inTable: boolean;
  canCommentOnCell: boolean;
  /** Start position of the enclosing table node (`-1` outside tables) so moving inside one table avoids re-rendering. */
  tablePos: number;
  trigger: PageTrigger | null;
  /** The marks the selection carries anywhere, which its button then takes off, as the shortcut does. */
  marks: Record<SelectionFormatMark, boolean>;
}

function readToolbar(view: EditorView, composing = view.composing, needLink = false): Toolbar {
  const { state } = view;
  const { from, to, empty } = state.selection;
  const tablePos = enclosingTablePos(state);
  const focused = view.hasFocus();
  const trigger = triggersKey.getState(state) ?? null;
  // Collapsed caret with no link popover open never renders formatting or selection actions;
  // skip all 5 mark scans, link scan, and selection text extraction so arrow navigation stays O(1).
  if (empty && !needLink) {
    return {
      marks: EMPTY_FORMAT_MARKS,
      link: null,
      empty: true,
      inTable: tablePos >= 0,
      canCommentOnCell: commentableTableCell(state.selection),
      tablePos,
      focused,
      composing,
      whollyInCodeBlock: false,
      hasInlineCodeMark: false,
      quote: "",
      trigger,
    };
  }
  const has = (mark: SelectionFormatMark) => state.doc.rangeHasMark(from, to, pageSchema.marks[mark]);
  const selCtx = empty
    ? { whollyInCodeBlock: false, hasInlineCodeMark: false, quote: "" }
    : readEditorSelectionContext(state);
  return {
    marks: empty ? EMPTY_FORMAT_MARKS : { strong: has("strong"), em: has("em"), code: has("code"), strike: has("strike") },
    link: linkAt(state),
    empty,
    inTable: tablePos >= 0,
    canCommentOnCell: commentableTableCell(state.selection),
    tablePos,
    focused,
    composing,
    whollyInCodeBlock: selCtx.whollyInCodeBlock,
    hasInlineCodeMark: selCtx.hasInlineCodeMark,
    quote: selCtx.quote,
    trigger,
  };
}

interface InsertItem { label: string; hint: string; keywords: string; icon: ReactNode; requiresMediaUpload?: boolean; run: Command }

const INSERT_ITEMS: InsertItem[] = [
  { label: "Photo or video", hint: "Upload", keywords: "image video photo media upload picture clip mp4 mov webm file 视频 图片 上传", icon: <ImagePlus />,
    requiresMediaUpload: true,
    run: (_state, dispatch, editor) => {
      if (dispatch) editor?.dom.dispatchEvent(new CustomEvent("xmatrix-insert-media", { bubbles: true }));
      return true;
    } },
  { label: "Text", hint: "Plain paragraph", keywords: "text paragraph normal", icon: <Pilcrow />, run: setBlockKind("paragraph") },
  { label: "Heading 1", hint: "#", keywords: "heading title h1", icon: <Heading1 />, run: setBlockKind("h1") },
  { label: "Heading 2", hint: "##", keywords: "heading section h2", icon: <Heading2 />, run: setBlockKind("h2") },
  { label: "Heading 3", hint: "###", keywords: "heading subsection h3", icon: <Heading3 />, run: setBlockKind("h3") },
  { label: "Bulleted list", hint: "-", keywords: "bullet list unordered", icon: <List />, run: setBlockKind("bullet") },
  { label: "Numbered list", hint: "1.", keywords: "numbered ordered list", icon: <ListOrdered />, run: setBlockKind("ordered") },
  { label: "Checklist", hint: "[ ]", keywords: "todo task checklist checkbox", icon: <ListChecks />, run: setBlockKind("task") },
  { label: "Quote", hint: ">", keywords: "quote blockquote", icon: <Quote />, run: setBlockKind("quote") },
  { label: "Code", hint: "```", keywords: "code snippet", icon: <Code2 />, run: setBlockKind("code") },
  { label: "Table", hint: "3 × 3", keywords: "table grid", icon: <Table />, run: insertTable },
  { label: "Divider", hint: "---", keywords: "divider rule line hr", icon: <Minus />, run: insertRule },
  { label: "GitHub file", hint: "Embed", keywords: "github file embed repository code markdown", icon: <FileCode2 />,
    run: (_state, dispatch, editor) => {
      if (dispatch) editor?.dom.dispatchEvent(new CustomEvent("xmatrix-embed-github-file", { bubbles: true }));
      return true;
    } },
];

/** Puts a GitHub file's embed at the caret: a link the editor draws with the file below it (pages-live-document.md §6.5). */
function embedGitHubFile(text: string): Command | null {
  const reference = gitHubFileReferenceFrom(text);
  if (!reference) return null;
  return (state, dispatch) => {
    if (dispatch) {
      const link = pageSchema.marks.link.create({ href: gitHubFileReferenceHref(reference) });
      // Labelled with the file's name; the embed's header names its repository and path.
      const name = reference.path.slice(reference.path.lastIndexOf("/") + 1);
      dispatch(sealDocumentCommand(state.tr.replaceSelectionWith(pageSchema.text(name, [link]), false)));
    }
    return true;
  };
}

/** What `[[`, `#` and `@` complete on a page, and what picking an Agent does. */
export interface PageCompletion {
  spaceId: string;
  pages: readonly PageSummary[];
  channels: readonly ChannelReference[];
  /** When a channel was last active, so `#` ranks recent channels first. */
  channelActivityMs?: (channelId: string) => number;
  agents: readonly WriteAgent[];
  /** The live Instances in this page's conversations, which an `@` calls by name instead of starting one. */
  instances: readonly PageInstance[];
  /** A page's title and markdown, for its sections after `[[page#`. */
  readPage: (pageId: string) => Promise<{ pageId: string; title: string; body: string }>;
  /**
   * `@` picked an Agent: it comes to co-write the page from where it was mentioned, told nothing more. `at` is
   * where the `@` is, as a Yjs relative position, so the `@` can show how the call goes.
   */
  summonAgent: (
    harness: string,
    blockId: string,
    at: unknown,
    options?: { mentionText?: string },
  ) => void;
  /** `@` picked a live Instance: it is told in its own conversation to co-write the page from where it was mentioned. */
  summonInstance: (instance: PageInstance, blockId: string, at: unknown) => void;
}

/** What takes down the chip drawn into a summoned `@`'s widget. */
const summonChips = new WeakMap<HTMLElement, () => void>();

/** One row of the menu typing opened. */
interface MenuItem {
  key: string; label: string; hint: string; icon: ReactNode; run: (view: EditorView) => void;
  /** A word after the label on what the item is doing now, as a busy Instance's "Busy". */
  note?: string;
}

type PageSections = { pageId: string; title: string; blocks: ReturnType<typeof pageBlocks> };

function referenceItem(trigger: PageTrigger, candidate: ReferenceCandidate): MenuItem {
  const token = candidate.kind === "channel" ? channelReferenceToken(candidate.channelId)
    : pageReferenceToken(candidate.pageId, candidate.blockId);
  return {
    key: candidate.id, label: candidate.label, hint: candidate.detail,
    icon: candidate.kind === "channel" ? <Hash /> : <FileText />,
    run: (view) => { insertReference(trigger, token)(view.state, view.dispatch, view); },
  };
}

function liveTriggerRange(view: EditorView, trigger: PageTrigger): { readonly from: number; readonly to: number } {
  const live = triggersKey.getState(view.state);
  const active = live && live.kind === trigger.kind ? live : trigger;
  const size = view.state.doc.content.size;
  const from = Math.max(0, Math.min(active.from, size));
  const to = Math.max(from, Math.min(active.to, size));
  return { from, to };
}

function triggerItems(trigger: PageTrigger, completion: PageCompletion | undefined,
  sections: ReadonlyMap<string, PageSections>, fragment: PageLiveSession["fragment"],
  space: SerializedSpace | null = null, canUploadMedia = false): MenuItem[] {
  if (trigger.kind === "insert") {
    return matchingItems(trigger.query, canUploadMedia).map((item) => ({ key: item.label, label: item.label, hint: item.hint, icon: item.icon,
      run: (view) => {
        const { from, to } = liveTriggerRange(view, trigger);
        view.dispatch(sealDocumentCommand(view.state.tr.delete(from, to).setMeta(triggersKey, "close")));
        item.run(view.state, (tr) => view.dispatch(sealDocumentCommand(tr)), view);
      } }));
  }
  if (!completion) return [];
  if (trigger.kind === "channel") {
    return channelReferenceCandidates(completion.channels, trigger.query, completion.spaceId, null, completion.channelActivityMs)
      .map((candidate) => referenceItem(trigger, candidate));
  }
  if (trigger.kind === "page") {
    if (trigger.section === null) {
      return pageReferenceCandidates(completion.pages, trigger.query).map((candidate) => referenceItem(trigger, candidate));
    }
    const page = sectionPage(trigger, completion);
    const read = page ? sections.get(page) : undefined;
    return read ? sectionReferenceCandidates(read, read.blocks, trigger.section)
      .map((candidate) => referenceItem(trigger, candidate)) : [];
  }
  const wanted = trigger.query.toLowerCase();
  const matching = <Item,>(items: readonly Item[], name: (item: Item) => string) =>
    items.filter((item) => name(item).toLowerCase().includes(wanted))
      .sort((a, b) => Number(!name(a).toLowerCase().startsWith(wanted)) - Number(!name(b).toLowerCase().startsWith(wanted)));
  // An Instance already at work comes first: calling it keeps its context, where a harness starts a new one. Each
  // says its conversation, since names repeat across conversations, and whether it is free: a busy one answers only
  // after what it is doing, so the free ones come first.
  const free = (instance: PageInstance) => Number(instance.status === "busy");
  const instances = matching(completion.instances, (instance) => instance.name)
    .sort((a, b) => free(a) - free(b)).map((instance): MenuItem => ({
    key: `instance:${instance.conversationId}:${instance.name}`, label: instance.name, hint: `# ${instance.conversation}`,
    ...(instance.status === "busy" ? { note: "Busy" } : {}),
    icon: <Face of={{ kind: "agent", name: instance.name, harness: instance.harness }} status={instance.status} size="xs"
      shape="circle" glass={false} className="pointer-events-none rounded-full" />,
    run: (view) => {
      const { from } = liveTriggerRange(view, trigger);
      const blockId = pageDocBlockAt(view.state.doc, from);
      insertReference(trigger, instanceMention(instance))(view.state, view.dispatch, view);
      completion.summonInstance(instance, blockId, sharedPosition(view.state, fragment, from));
    },
  }));
  const agentRows: MenuItem[] = [...instances, ...matching(completion.agents, (agent) => agent.harness)
    .map((agent): MenuItem => ({
      key: agent.harness, label: agent.harness, hint: completion.instances.length ? "New Instance" : "Agent",
      icon: <Face of={{ kind: "agent", name: agent.harness, harness: agent.harness }} size="xs" shape="circle" glass={false}
        className="pointer-events-none rounded-full" />,
      // The mention stays in the page, and calls the Agent to co-write from there.
      run: (view) => {
        const { from } = liveTriggerRange(view, trigger);
        const blockId = pageDocBlockAt(view.state.doc, from);
        insertReference(trigger, `@${agent.harness}`)(view.state, view.dispatch, view);
        completion.summonAgent(agent.harness, blockId, sharedPosition(view.state, fragment, from));
      },
    }))];
  const seenKeys = new Set(agentRows.map((item) => item.label.toLowerCase()));
  if (completion.agents.length > 0 && "auto".includes(wanted) && !seenKeys.has("auto")) {
    agentRows.push({
      key: "agent:auto", label: "auto", hint: "Auto route",
      icon: <Face of={{ kind: "agent", name: "auto" }} size="xs" shape="circle" glass={false}
        className="pointer-events-none rounded-full" />,
      run: (view) => {
        const { from } = liveTriggerRange(view, trigger);
        const blockId = pageDocBlockAt(view.state.doc, from);
        insertReference(trigger, "@auto")(view.state, view.dispatch, view);
        completion.summonAgent("auto", blockId, sharedPosition(view.state, fragment, from));
      },
    });
  }
  const humanRows: MenuItem[] = matching(space?.members ?? [], (m) => m.name || m.handle || m.userId)
    .filter((m) => {
      const handle = (m.handle || m.name || m.userId).trim();
      return Boolean(handle) && !seenKeys.has(handle.toLowerCase());
    })
    .slice(0, 6)
    .map((member): MenuItem => {
      const label = (member.name || member.handle || member.userId).trim();
      const handle = (member.handle || label).replace(/\s+/gu, "");
      return {
        key: `user:${member.userId}`, label, hint: "Member",
        icon: <Face of={{ kind: "user", id: member.userId, name: label }} size="xs" shape="circle" glass={false}
          className="pointer-events-none rounded-full" />,
        run: (view) => { insertReference(trigger, `@${handle}`)(view.state, view.dispatch, view); },
      };
    });
  const appRows: MenuItem[] = wanted.length > 0
    ? matching(APP_CONNECTORS, (app) => `${app.id} ${app.name}`)
        .slice(0, 4)
        .map((app): MenuItem => ({
          key: `app:${app.id}`, label: app.id, hint: app.name,
          icon: <PlugZap className="size-4 text-muted-foreground" />,
          run: (view) => { insertReference(trigger, `@${app.id}`)(view.state, view.dispatch, view); },
        }))
    : [];
  return [...agentRows, ...humanRows, ...appRows];
}

/** The page `[[page#` names: the best match for what was typed before the `#`. */
function sectionPage(trigger: PageTrigger & { kind: "page" }, completion: PageCompletion): string | null {
  const best = pageReferenceCandidates(completion.pages, trigger.query)[0];
  return best?.kind === "page" ? best.pageId : null;
}

const MENU_LABELS: Record<PageTrigger["kind"], string> = {
  insert: "Insert", page: "Pages", channel: "Channels", agent: "Agents",
};

/** A menu starts again at its first row when what it lists changes. */
function triggerKey(trigger: PageTrigger | null): string {
  if (!trigger) return "";
  return `${trigger.kind}:${trigger.from}:${trigger.query}:${trigger.kind === "page" ? trigger.section ?? "" : ""}`;
}

function matchingItems(query: string, canUploadMedia: boolean): InsertItem[] {
  const available = canUploadMedia ? INSERT_ITEMS : INSERT_ITEMS.filter((item) => !item.requiresMediaUpload);
  const needle = query.toLowerCase();
  return needle ? available.filter((item) => item.keywords.includes(needle) || item.label.toLowerCase().includes(needle))
    : available;
}

const NO_PAGE_WORKSPACES: SerializedWorkspace[] = [];

/** Structural session contract required by `PageEditor`, satisfied by `PageLiveSession` and local preview stages. */
export type PageEditorSession = Pick<
  PageLiveSession,
  "doc" | "awareness" | "fragment" | "synced" | "on" | "bindComposingGate" | "flushComposingUpdates"
> & Partial<Pick<PageLiveSession, "bindInboundDeferGate" | "flushDeferredInbound" | "currentDocEpoch">>;

export interface PageEditorProps {
  session: PageEditorSession;
  /** Who wrote what, revealed on hover in the left margin gutter. */
  blame?: PageBlameSource;
  /** What an empty page asks for instead of its title: someone co-writing it asks for its first line. */
  placeholder?: string;
  canEdit: boolean;
  /** True once the editor wrapper is visible (not `hidden`) so coordinate-based focus can run safely. */
  visible?: boolean;
  /** Click coordinates captured on the static preview before live sync finished; applied on first visible frame. */
  pendingCaret?: { readonly left: number; readonly top: number; readonly seq: number } | null;
  onPendingCaretApplied?: (seq: number) => void;
  onBlockChange?: (blockId: string) => void;
  /** The page's sections, whenever they change. */
  onBlocks?: (blocks: PageDocBlock[]) => void;
  actions?: PageSectionActions;
  /** A section or specific focus line to bring into view; a new `seq` follows again. */
  follow?: {
    blockId: string;
    seq: number;
    align?: "center" | "start";
    focusTexts?: readonly string[];
    behavior?: "instant" | "smooth";
    highlight?: boolean;
  } | null;
  onFollowApplied?: (seq: number) => void;
  /** Each new value puts the writer's caret at the end of the text, to go on writing there. */
  writeOn?: number;
  onOpenConversation?: (conversationId: string) => void;
  /** Open discussions anchored in the text. */
  discussions?: Discussion[];
  /** How each `norn run` block of the page stands, by its name. */
  programs?: Map<string, PageProgramStatus>;
  onProgramsPresent?: (present: boolean) => void;
  /** Answers an open Norn request card rendered inline under a `norn run` block. */
  onAnswerOpenCard?: AnswerPageProgramCard;
  /** The conversation or comment whose passage is highlighted as focused. */
  focusedConversationId?: string | null;
  /** The conversation whose section is marked when its passage is gone. */
  readCard?: ReadCard | null;
  onFocusConversation?: (conversationId: string | null) => void;
  /** Inline persisted Page comments rendered directly below their anchored visual line. */
  inlineComments?: PageInlineCommentHandlers;
  /** Where anchors are from the top of the editor (used for suggestions & collaborator jump). */
  onAnchorOffsets?: (offsets: Map<string, number>) => void;
  /** Which others' carets show, and which of them are idle; carets are drawn again when it changes. */
  cursorPresence?: CursorPresence;
  /** Resolves the collaborator Face for a Pages awareness state so cursors draw the 20px concentric avatar. */
  cursorFace?: (state: object) => FaceOf | null;
  /** The editor is drawn and may take the place of the page's preview. */
  onReady?: () => void;
  /** Suggestions waiting on the page, laid over it change by change until the reader takes or leaves each. */
  suggestions?: readonly PageSuggestion[] | null;
  /** How many changes are left, which is in front of the reader, and whose. */
  onSuggestions?: (report: SuggestionsReport) => void;
  /** Lets the page's own controls take, leave or step through the changes. */
  suggestionControl?: MutableRefObject<SuggestionControl | null>;
  /** Baseline markdown body to diff against inline in the live document; null disables the overlay. */
  recentDiffBaseline?: string | null;
  /** Active hunk index carried over from `PageDocumentStatic` when swapping into the live editor. */
  recentDiffInitialIndex?: number;
  /** True when `PageDocumentStatic` already positioned the viewport on the active diff hunk. */
  recentDiffSkipInitialScroll?: boolean;
  /** Reports total inline diff hunks and the active hunk index. */
  onRecentDiff?: (report: RecentDiffReport) => void;
  /** Lets the top-right diff stepper step up/down through inline diffs in the live document. */
  recentDiffControl?: MutableRefObject<RecentDiffControl | null>;
  /** The changes Ctrl+Z steps back through, everyone's since the page opened; null once the editor is gone. */
  onChanges?: (changes: PageSessionChanges | null) => void;
  /** Reads a GitHub file the page embeds, through the Hub. */
  readGitHubFile?: ReadGitHubFile;
  /** What `page:<id>` and `channel:<id>` in the text name and open. */
  references?: PageReferenceTargets;
  /** What typing `[[`, `#` and `@` offers. */
  completion?: PageCompletion;
  /** The `@`s this reader called Agents with, each drawn with how its call goes. */
  summons?: PageSummons;
  /** Where the page reads an image or video pasted into it. */
  mediaUrl?: PageMediaUrl;
  /** Uploads an image or video pasted or dropped into the page. */
  uploadMedia?: UploadPageMedia;
  /** Imperative handle for toolbar buttons to open the inline photo/video picker at the caret or trailing paragraph. */
  insertMediaRef?: MutableRefObject<(() => void) | null>;
  /** Imperative handle for the sticky PageHeader to rename the document's leading `# H1` in Yjs. */
  renameTitleRef?: MutableRefObject<((title: string) => void) | null>;
  /** Called when the reader clicks an Agent's solid-color collaborative cursor pill in the document. */
  onAgentCursorClick?: (info: { readonly clientId: number; readonly point: { readonly x: number; readonly y: number } }) => void;
  /** Intercepts clicks on internal xMatrix links (`/p/…`, `/f/…`, `/app/…`) before opening a new tab. */
  onOpenInternalLink?: (href: string) => boolean;
}

export function PageEditor({ session, canEdit, visible = true, pendingCaret = null, onPendingCaretApplied,
  onBlockChange, onBlocks, actions, follow, onFollowApplied, writeOn,
  onOpenConversation, discussions, programs, onProgramsPresent, onAnswerOpenCard, focusedConversationId = null, readCard = null,
  onFocusConversation, inlineComments,
  onAnchorOffsets, cursorPresence, cursorFace, onReady,
  suggestions = null, onSuggestions, suggestionControl,
  recentDiffBaseline = null, recentDiffInitialIndex = 0, recentDiffSkipInitialScroll = false, onRecentDiff, recentDiffControl,
  readGitHubFile, references, completion, placeholder, mediaUrl,
  uploadMedia, insertMediaRef, renameTitleRef, onChanges, blame, summons, onAgentCursorClick, onOpenInternalLink }: PageEditorProps) {
  const frame = useRef<HTMLDivElement | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<EditorView | null>(null);
  const documentSessionPool = useDocumentSessionPool();
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const parseRecentDiffDocRef = useRef((source: string) =>
    documentSessionPool?.pool.getOrParseDoc(source, markdownToPageDoc) ?? markdownToPageDoc(source));
  parseRecentDiffDocRef.current = (source: string) =>
    documentSessionPool?.pool.getOrParseDoc(source, markdownToPageDoc) ?? markdownToPageDoc(source);
  const recentDiffInitRef = useRef({
    baseline: recentDiffBaseline,
    initialCurrent: recentDiffInitialIndex,
    skipInitialScroll: recentDiffSkipInitialScroll,
  });
  recentDiffInitRef.current = {
    baseline: recentDiffBaseline,
    initialCurrent: recentDiffInitialIndex,
    skipInitialScroll: recentDiffSkipInitialScroll,
  };
  const onAgentCursorClickRef = useRef(onAgentCursorClick);
  onAgentCursorClickRef.current = onAgentCursorClick;
  const onOpenInternalLinkRef = useRef(onOpenInternalLink);
  onOpenInternalLinkRef.current = onOpenInternalLink;
  const localCursorSyncRef = useRef<(() => void) | null>(null);
  const spaceId = useContext(FaceSpaceContext);
  const authToken = useAuthToken();
  const faceContextRef = useRef({ spaceId, token: authToken });
  faceContextRef.current = { spaceId, token: authToken };
  const cursorFaceRef = useRef(cursorFace);
  cursorFaceRef.current = cursorFace;
  const cursorFaceUnsubsRef = useRef<Map<string, () => void>>(new Map());
  useEffect(() => () => {
    for (const unsub of cursorFaceUnsubsRef.current.values()) unsub();
    cursorFaceUnsubsRef.current.clear();
  }, []);
  const cursorAppearanceRef = useRef<CursorAppearanceResolver>((state) => {
    const rawUser = (state as { user?: { id?: string; name?: string; kind?: string; harness?: string | null } }).user;
    const face = cursorFaceRef.current?.(state)
      ?? (rawUser?.kind === "agent"
        ? { kind: "agent" as const, name: rawUser.name ?? "Agent", harness: rawUser.harness ?? null, id: rawUser.id ?? null }
        : rawUser?.id
          ? { kind: "user" as const, id: rawUser.id, name: rawUser.name ?? "Someone" }
          : null);
    if (!face) return undefined;
    const fixed = staticFace(face);
    if (fixed) return { face, imageUrl: fixed.imageUrl ?? null };
    if (face.kind === "user" || face.kind === "agent") {
      const key = faceKey(face);
      const entry = faceDirectory.get(key);
      const { spaceId: currentSpaceId, token } = faceContextRef.current;
      if (currentSpaceId && token) {
        faceDirectory.want(key, currentSpaceId, token);
        if (!cursorFaceUnsubsRef.current.has(key)) {
          const unsubscribe = faceDirectory.subscribeKey(key, () => {
            const current = view.current;
            if (current && !current.isDestroyed) {
              current.dispatch(current.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
            }
          });
          cursorFaceUnsubsRef.current.set(key, unsubscribe);
        }
      }
      return { face, imageUrl: entry?.imageUrl ?? null };
    }
    return { face, imageUrl: null };
  });
  // Publish immutable document changes to overlays; the view itself keeps the same identity.
  const [drawn, setDrawn] = useState<{ view: EditorView; doc: DocNode } | null>(null);
  const placeholderText = useRef(placeholder);
  useEffect(() => {
    placeholderText.current = placeholder;
    // Decorations are read on a transaction: an empty one draws the new hint.
    view.current?.dispatch(view.current.state.tr.setMeta("placeholder", placeholder));
  }, [placeholder]);
  const editable = useRef(canEdit);
  const imeGuardRef = useRef<DocumentImeGuard | null>(null);
  const lastAppliedEditableRef = useRef<boolean | null>(null);
  const pendingEditableSyncRef = useRef<boolean | null>(null);
  const blockChange = useRef(onBlockChange);
  blockChange.current = onBlockChange;
  const blocksChange = useRef(onBlocks);
  blocksChange.current = onBlocks;
  const openConversation = useRef(onOpenConversation);
  openConversation.current = onOpenConversation;
  const programsPresent = useRef(onProgramsPresent);
  programsPresent.current = onProgramsPresent;
  const answerOpenCard = useRef(onAnswerOpenCard);
  answerOpenCard.current = onAnswerOpenCard;
  const focusConversation = useRef(onFocusConversation);
  focusConversation.current = onFocusConversation;
  const ready = useRef(onReady);
  ready.current = onReady;
  const readFile = useRef(readGitHubFile);
  readFile.current = readGitHubFile;
  const summonList = useRef(summons?.list);
  summonList.current = summons?.list;
  // A summoned `@` is the one whose shared position still falls on it.
  const summonAt = (state: EditorState, from: number, to: number) => {
    const summon = summonList.current?.find((item) => {
      const at = anchorPosition(state, session.fragment, item.at);
      return at !== null && at >= from && at < to;
    });
    return summon ? { key: `summon:${summon.id}`, destroy: (element: HTMLElement) => summonChips.get(element)?.(),
      draw: () => {
        const element = document.createElement("span");
        element.className = "page-mention-summon";
        element.contentEditable = "false";
        // Opening the summon popover leaves the editor's selection outside the `@mention`,
        // otherwise ProseMirror's mousedown moves the caret into the raw mention and unmounts the chip.
        element.addEventListener("mousedown", (event) => event.preventDefault());
        summonChips.set(element, mountSummonChip(element, summon.id));
        return element;
      } } : null;
  };
  const referenceTargets = useRef(references && { ...references, summonAt });
  referenceTargets.current = references && { ...references, summonAt };
  const media = useRef({ url: mediaUrl, upload: uploadMedia });
  media.current = { url: mediaUrl, upload: uploadMedia };
  // The files this writer pasted, shown from their own copy; let go with the editor.
  const [localMedia] = useState(() => new Map<string, LocalMedia>());
  useEffect(() => () => {
    for (const local of localMedia.values()) URL.revokeObjectURL(local.url);
    localMedia.clear();
  }, [localMedia]);
  const [selectionChanged, setSelectionChanged] = useState(false);
  const [mediaFailure, setMediaFailure] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const pendingMediaInsertAtRef = useRef<PageMediaInsertAt>(null);
  const [mediaPickerOwnerId] = useState(() => `page-media:${crypto.randomUUID()}`);
  const deliverPickedMedia = useCallback((files: readonly File[], at: PageMediaInsertAt) => {
    const editor = view.current;
    if (!editor || editor.isDestroyed || !editable.current || files.length === 0) return;
    void insertPageMediaFiles(editor, files, at, {
      upload: () => media.current.upload,
      local: localMedia,
      onFailure: setMediaFailure,
      reportUnsupported: true,
    }).catch(() => setMediaFailure("The file could not be read."));
  }, [localMedia]);
  const openMediaPicker = useCallback((mode: "caret" | "auto") => {
    const editor = view.current;
    if (!editor || editor.isDestroyed || !editable.current || !media.current.upload) return;
    let targetAt: PageMediaInsertAt = null;
    if (mode === "auto") {
      const { $from } = editor.state.selection;
      const isLeadingHeading = $from.parent.type === pageSchema.nodes.heading && $from.index(0) === 0;
      targetAt = !editor.hasFocus() || $from.parent.type.spec.code || isLeadingHeading ? "end" : null;
    }
    if (getDesktopBridge()?.nativeAttachmentOpenPanel) {
      openNativeAttachmentPanel({
        multiple: true,
        accept: PAGE_MEDIA_ACCEPT,
        origin: { ownerId: mediaPickerOwnerId, draftRevision: 0, scope: session.doc.guid },
        deliver: (files) => {
          if (files && files.length > 0) deliverPickedMedia(Array.from(files), targetAt);
        },
      });
      return;
    }
    pendingMediaInsertAtRef.current = targetAt;
    mediaInputRef.current?.click();
  }, [deliverPickedMedia, mediaPickerOwnerId, session.doc.guid]);
  const passageActions = useRef(actions);
  passageActions.current = actions;
  const [commentDraft, setCommentDraftState] = useState<PageInlineCommentDraft | null>(null);
  const draftRef = useRef<PageInlineCommentDraft | null>(null);
  const nextDraftIdRef = useRef(0);
  /** Comments closed before being confirmed, keyed per anchored passage (`anchorKey`). */
  const unsent = useRef<Map<string, UnsentCommentStash>>(new Map());
  const latestDraftIdByAnchorRef = useRef<Map<string, number>>(new Map());
  const sendingDraftIdsRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    unsent.current.clear();
    latestDraftIdByAnchorRef.current.clear();
    sendingDraftIdsRef.current.clear();
  }, [session]);
  const setCommentDraft = useCallback((next: PageInlineCommentDraft | null) => {
    draftRef.current = next;
    setCommentDraftState(next);
  }, []);
  const anchorsChange = useRef(onAnchorOffsets);
  anchorsChange.current = onAnchorOffsets;
  const presenceOf = useRef<CursorPresence>(cursorPresence ?? (() => "active"));
  presenceOf.current = cursorPresence ?? (() => "active");
  const discussionList = useRef<Discussion[]>(discussions ?? []);
  discussionList.current = discussions ?? [];
  const measureFrame = useRef(0);
  const lastOffsets = useRef("");
  // Anchors move with typing, remote edits, decorations and resizes; one measure per frame follows them.
  const measure = useCallback(() => {
    if (!anchorsChange.current || measureFrame.current) return;
    measureFrame.current = requestAnimationFrame(() => {
      measureFrame.current = 0;
      const current = view.current;
      if (!current || !frame.current || !anchorsChange.current) return;
      const offsets = anchorOffsets(current, session.fragment, frame.current, discussionList.current,
        session.awareness);
      // The change in front of the reader, where the face of the Agent that suggested it stands.
      const suggested = currentSuggestionTop(current);
      if (suggested !== null) offsets.set("suggestion", suggested - frame.current.getBoundingClientRect().top);
      const key = JSON.stringify([...offsets].map(([anchor, top]) => [anchor, Math.round(top)]));
      if (key === lastOffsets.current) return;
      lastOffsets.current = key;
      anchorsChange.current(offsets);
    });
  }, [session]);
  const [toolbar, setToolbar] = useState<Toolbar | null>(null);
  const shownToolbar = useRef<Toolbar | null>(null);
  const showToolbar = useCallback((next: Toolbar) => {
    shownToolbar.current = next;
    setToolbar(next);
  }, []);
  const [menuIndex, setMenuIndex] = useState(0);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const linkDraftRef = useRef<string | null>(null);
  linkDraftRef.current = linkDraft;
  // A GitHub file link being pasted to embed, and why the last one was not a file.
  const [fileDraft, setFileDraft] = useState<string | null>(null);
  const [fileDraftError, setFileDraftError] = useState(false);
  const menu = useRef({ trigger: null as PageTrigger | null, items: [] as MenuItem[], index: 0 });
  // The sections of pages `[[page#` named, as they are read.
  const [sectionsRead, setSectionsRead] = useState<ReadonlyMap<string, PageSections>>(() => new Map());

  // Full `@` / launch-condition (`machine:` / `model:` / `effort:` / `repo:` / `workspace:`) & App completion
  // ported directly onto the active Yjs textblock of the Page editor.
  const activeBlockRef = useRef<ActiveTextblockSnapshot | null>(null);
  const [blockDraftText, setBlockDraftText] = useState("");
  const pageFieldRef = useRef<ComposerField | null>(null);
  const applyPageBlockDraft = useCallback((nextText: string, nextCursor?: number): boolean => {
    const current = view.current;
    const snap = activeBlockRef.current;
    if (!current || current.isDestroyed || !snap || imeGuardRef.current?.isBusy(current)) return false;
    const latest = activeTextblockSnapshot(current.state);
    if (!latest) return false;
    const patch = planStaleSafeCompletionPatch(latest.text, snap.text, nextText);
    if (!patch.allowed) return false;
    const from = latest.blockStart + patch.start;
    const to = latest.blockStart + patch.oldEnd;
    const tr = current.state.tr.insertText(patch.insert, from, to);
    if (nextCursor !== undefined) {
      const targetPos = Math.max(latest.blockStart, Math.min(latest.blockStart + nextCursor, tr.doc.content.size));
      tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos)));
    }
    current.dispatch(sealDocumentCommand(tr));
    current.focus();
    return true;
  }, []);
  const pageComposerContext = actions?.commentComposer;
  const pageComposerCompletion = useComposerCompletion({
    draft: blockDraftText,
    onDraftChange: (next, nextCursor) => {
      if (!applyPageBlockDraft(next, nextCursor)) return;
      setBlockDraftText(next);
    },
    onSummonSelect: (next, summon) => {
      if (!applyPageBlockDraft(next)) return;
      setBlockDraftText(next);
      const current = view.current;
      if (!current || current.isDestroyed || !completion) return;
      const latest = activeTextblockSnapshot(current.state);
      const pos = latest ? Math.min(latest.blockStart + summon.start, current.state.doc.content.size) : current.state.selection.from;
      const blockId = pageDocBlockAt(current.state.doc, pos);
      completion.summonAgent(summon.harness, blockId, sharedPosition(current.state, session.fragment, pos), {
        mentionText: summon.text,
      });
    },
    channel: null,
    space: pageComposerContext?.space ?? null,
    token: pageComposerContext?.token ?? null,
    workspaces: pageComposerContext?.workspaces ?? NO_PAGE_WORKSPACES,
    localContext: pageComposerContext?.localContext ?? null,
    enabled: Boolean(canEdit && pageComposerContext?.space),
    instanceTargetScope: "none",
    panelPlacement: "popover",
    allowSlashCommands: false,
    onConfigureAppConnector: () => {
      const spaceId = pageComposerContext?.space?.id;
      if (spaceId) pageComposerContext?.onOpenAppsForSpace?.(spaceId);
    },
    onEditHarnessProfile: pageComposerContext?.onEditHarnessProfile,
    fieldRef: pageFieldRef,
  });
  const pageComposerCompletionRef = useRef(pageComposerCompletion);
  pageComposerCompletionRef.current = pageComposerCompletion;

  const run = useCallback((command: Command) => {
    const current = view.current;
    if (!current) return;
    command(current.state, (tr) => current.dispatch(sealDocumentCommand(tr)), current);
    current.focus();
  }, []);

  const applyItem = useCallback((item: MenuItem) => {
    const current = view.current;
    if (!current) return;
    item.run(current);
    current.focus();
  }, []);

  /** Opens the inline comment box directly below the selection (or caret's paragraph). */
  const openComment = useCallback((current: EditorView, target: "selection" | "cell" | "shortcut") => {
    if (!passageActions.current?.comment) return false;
    const { selection } = current.state;
    if (target === "cell" && !commentableTableCell(selection)) return false;
    const selected = target === "cell" ? null : selectionAnchor(current.state, session.fragment);
    const anchor = selected ?? (target !== "selection" ? caretBlockAnchor(current.state, session.fragment) : null);
    if (!anchor) return false;
    const from = selected ? selection.from : selection.$from.start();
    const blockId = pageDocBlockAt(current.state.doc, from);
    const anchorKey = commentAnchorKey(blockId, anchor);
    // If another passage's draft is currently open with text, stash it before switching passages.
    const prevDraft = draftRef.current;
    if (prevDraft && prevDraft.text.trim()) {
      const prevKey = commentAnchorKey(prevDraft.blockId, prevDraft.anchor);
      if (prevKey !== anchorKey) {
        const prevDraftId = prevDraft.draftId ?? ++nextDraftIdRef.current;
        latestDraftIdByAnchorRef.current.set(prevKey, prevDraftId);
        stashUnsentComment(unsent.current, {
          draftId: prevDraftId,
          anchorKey: prevKey,
          quote: prevDraft.anchor.quote,
          text: prevDraft.text,
        });
      }
    }
    const restored = unsent.current.get(anchorKey) ?? null;
    const draftId = restored ? restored.draftId : ++nextDraftIdRef.current;
    const text = restored ? restored.text : "";
    latestDraftIdByAnchorRef.current.set(anchorKey, draftId);
    setSelectionChanged(false);
    setCommentDraft({ draftId, blockId, anchor, text });
    return true;
  }, [session, setCommentDraft]);

  /**
   * Closes the inline comment box. Sent (`collapse`) or left for somewhere else (`away`),
   * the passage is no longer selected so typing next does not replace it.
   */
  const closeComment = useCallback(({ collapse = false, away = false } = {}) => {
    const draft = draftRef.current;
    if (!draft) return;
    const draftAnchorKey = commentAnchorKey(draft.blockId, draft.anchor);
    if (!collapse && draft.text.trim()) {
      const draftId = draft.draftId ?? ++nextDraftIdRef.current;
      latestDraftIdByAnchorRef.current.set(draftAnchorKey, draftId);
      stashUnsentComment(unsent.current, {
        draftId,
        anchorKey: draftAnchorKey,
        quote: draft.anchor.quote,
        text: draft.text,
      });
    } else {
      if (!collapse) {
        // User explicitly emptied and closed this passage's draft: advance the watermark
        // so any earlier in-flight failure for this passage cannot resurrect cleared text.
        latestDraftIdByAnchorRef.current.set(draftAnchorKey, ++nextDraftIdRef.current);
      }
      const existing = unsent.current.get(draftAnchorKey);
      if (existing && (!collapse || existing.draftId === draft.draftId)) {
        unsent.current.delete(draftAnchorKey);
      }
    }
    setCommentDraft(null);
    const current = view.current;
    if (!current || current.isDestroyed) return;
    if (collapse || away) {
      current.dispatch(current.state.tr.setSelection(TextSelection.create(current.state.doc, current.state.selection.to)));
    }
    if (!away) current.focus();
  }, [setCommentDraft]);

  const handleDraftText = useCallback((text: string) => {
    const draft = draftRef.current;
    if (!draft) return;
    if (text === draft.text) return;
    const nextDraftId = ++nextDraftIdRef.current;
    latestDraftIdByAnchorRef.current.set(commentAnchorKey(draft.blockId, draft.anchor), nextDraftId);
    setCommentDraft({ ...draft, draftId: nextDraftId, text });
  }, [setCommentDraft]);
  const handleDraftSend = useCallback((comment: PageCommentText) => {
    const sentDraft = draftRef.current;
    if (!sentDraft) return;
    const sentId = sentDraft.draftId ?? ++nextDraftIdRef.current;
    const normalizedSentDraft = sentDraft.draftId === sentId ? sentDraft : { ...sentDraft, draftId: sentId };
    const sentAnchorKey = commentAnchorKey(normalizedSentDraft.blockId, normalizedSentDraft.anchor);
    if (!latestDraftIdByAnchorRef.current.has(sentAnchorKey)) {
      latestDraftIdByAnchorRef.current.set(sentAnchorKey, sentId);
    }
    if (sendingDraftIdsRef.current.has(sentId)) return;
    const submit = passageActions.current?.comment;
    if (!submit) return;
    const state = view.current?.state;
    if (!state) return;
    const from = anchorPosition(state, session.fragment, sentDraft.anchor.from);
    const to = anchorPosition(state, session.fragment, sentDraft.anchor.to);
    const live = from !== null && to !== null && from < to ? rangeAnchor(state, session.fragment, from, to) : null;
    if (!live || live.quote !== sentDraft.anchor.quote) {
      setSelectionChanged(true);
      return;
    }
    sendingDraftIdsRef.current.add(sentId);
    void passageBasis(state.doc).then(basis =>
      submit(pageDocBlockAt(state.doc, from!), { ...live, basis }, comment)).then(
      () => {
        sendingDraftIdsRef.current.delete(sentId);
        const decision = reconcileCommentDraftAfterSend(draftRef.current, normalizedSentDraft, unsent.current);
        if (decision.clearUnsent) {
          unsent.current.delete(decision.sentAnchorKey);
        }
        if (decision.closeCurrentDraft) {
          closeComment({ collapse: true });
        }
      },
      () => {
        sendingDraftIdsRef.current.delete(sentId);
        const failureDecision = shouldRestoreCommentDraftAfterFailure(
          draftRef.current,
          normalizedSentDraft,
          unsent.current,
          latestDraftIdByAnchorRef.current,
        );
        if (failureDecision.restoreToUnsent) {
          stashUnsentComment(unsent.current, {
            draftId: sentId,
            anchorKey: failureDecision.sentAnchorKey,
            quote: normalizedSentDraft.anchor.quote,
            text: normalizedSentDraft.text,
          });
        }
      },
    );
  }, [closeComment, session]);
  const handleDraftClose = useCallback((away?: boolean) => {
    closeComment({ away });
  }, [closeComment]);

  const localCursorIdentity = useMemo(() => {
    const localUser = session.awareness.getLocalState()?.user as
      | { id?: string; name?: string; color?: string }
      | undefined;
    const label = localUser?.name?.trim() || "You";
    const userId = localUser?.id?.trim() || label;
    const color = localUser?.color?.trim()
      || resolveWorkingCursorColor({ kind: "user", id: userId, name: label });
    const face: FaceOf = { kind: "user", id: userId, name: label };
    return { label, color, face };
  }, [session]);

  const [sessionDocEpoch, setSessionDocEpoch] = useState<string | null>(() => session.currentDocEpoch ?? null);
  useEffect(() => {
    setSessionDocEpoch(session.currentDocEpoch ?? null);
    return session.on((notice) => {
      if (notice.type === "session" || notice.type === "synced" || notice.type === "session-reset") {
        setSessionDocEpoch(session.currentDocEpoch ?? null);
      }
    });
  }, [session]);

  const inlineCommentState = usePageInlineComments({
    view: drawn?.view ?? null,
    doc: drawn?.doc ?? null,
    fragment: session.fragment,
    awareness: session.awareness,
    docEpoch: sessionDocEpoch,
    localCursor: localCursorIdentity,
    cursorPresence: () => presenceOf.current,
    cursorAppearance: () => cursorAppearanceRef.current,
    handlers: inlineComments,
    draft: commentDraft,
    focusedConversationId,
    onFocusConversation,
    onDraftText: handleDraftText,
    onDraftSend: handleDraftSend,
    onDraftClose: handleDraftClose,
  });
  const inlineCommentDecorationsRef = useRef(inlineCommentState.getDecorations);
  inlineCommentDecorationsRef.current = inlineCommentState.getDecorations;
  const openCommentIdsRef = useRef(inlineCommentState.openCommentIds);
  openCommentIdsRef.current = inlineCommentState.openCommentIds;

  useEffect(() => {
    const current = view.current;
    if (current && !current.isDestroyed) {
      current.dispatch(current.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
    }
  }, [inlineCommentState.openCommentIds]);

  const sessionChanges = useRef(onChanges);
  sessionChanges.current = onChanges;
  useLayoutEffect(() => {
    if (!host.current) return;
    const PAGE_DEFERRABLE_IME_KEYS: readonly unknown[] = [
      yCursorPluginKey,
      discussionsKey,
      pageInlineCommentsKey,
      programsKey,
      referencesKey,
      remoteChangesKey,
      suggestionsKey,
      recentDiffKey,
      syntaxKey,
      "placeholder",
    ];
    let editorRef: EditorView | null = null;
    let tcbDomEnvelope: DomEnvelopeController | null = null;
    const clearComposingPlaceholderAttr = (activeView: EditorView | null) => {
      if (activeView && !activeView.isDestroyed) {
        delete activeView.dom.dataset.composing;
      }
    };
    const syncAfterIme = (activeView: EditorView) => {
      clearComposingPlaceholderAttr(activeView);
      if (pendingEditableSyncRef.current !== null && !activeView.isDestroyed) {
        const nextEditable = pendingEditableSyncRef.current;
        pendingEditableSyncRef.current = null;
        if (lastAppliedEditableRef.current !== nextEditable) {
          editable.current = nextEditable;
          lastAppliedEditableRef.current = nextEditable;
          activeView.setProps({ editable: () => nextEditable });
          activeView.dom.dataset.editable = nextEditable ? "true" : "false";
        }
      }
      if (!activeView.isDestroyed) {
        showToolbar(readToolbar(activeView, imeGuard.isBusy(activeView), linkDraftRef.current !== null));
      }
      if (pageFieldRef.current) {
        if (activeBlockRef.current) pageComposerCompletionRef.current.syncCursor(pageFieldRef.current);
        else pageComposerCompletionRef.current.setCursor(-1);
      }
    };
    const imeGuard = createDocumentImeGuard({
      getView: () => editorRef,
      getCandidatePhase: () => tcbDomEnvelope?.getImeState().core.phase,
      onEnterComposition: () => {
        if (!editorRef || editorRef.isDestroyed) return;
        const at = editorRef.domAtPos(editorRef.state.selection.from).node;
        const line = (at instanceof Element ? at : at.parentElement)?.closest(".page-placeholder");
        if (line && editorRef.dom.contains(line)) {
          editorRef.dom.dataset.composing = "";
        }
      },
      onBareImeKeySettled: syncAfterIme,
      onSettled: (activeView, deferredMetas) => {
        session.flushComposingUpdates();
        session.flushDeferredInbound?.();
        dispatchDeferredImeMetas(activeView, deferredMetas);
        syncAfterIme(activeView);
      },
      onInputIdle: (activeView, deferredMetas) => {
        session.flushDeferredInbound?.();
        dispatchDeferredImeMetas(activeView, deferredMetas);
        syncAfterIme(activeView);
      },
    });
    imeGuardRef.current = imeGuard;
    session.bindComposingGate(() => imeGuard.isBusy());
    session.bindInboundDeferGate?.(() => imeGuard.isInputProtected());

    const handleKeyDown = (_view: EditorView, event: KeyboardEvent) => {
      if (imeGuard.isBusy(_view)) return false;
      // As in Google Docs: ⌘⌥M comments on the selection, or on the caret's paragraph.
      if (event.code === "KeyM" && event.altKey && (event.metaKey || event.ctrlKey) && openComment(_view, "shortcut")) return true;
      const trigger = menu.current.trigger;
      if (!trigger && pageComposerCompletionRef.current.isCompletionOpen) {
        if (pageComposerCompletionRef.current.handleCompletionKeyDown(keyEvent(event))) return true;
      }
      // As in Cursor: Tab takes the suggested change in front of the reader, Escape leaves it.
      if (!trigger && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey
        && suggestionsKey.getState(_view.state)?.hunks.length) {
        if (event.key === "Tab") return takeSuggestion(_view);
        if (event.key === "Escape") return leaveSuggestion(_view);
      }
      const items = menu.current.items;
      if (!trigger || !items.length) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = (menu.current.index + step + items.length) % items.length;
        menu.current.index = next;
        setMenuIndex(next);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        applyItem(items[Math.min(menu.current.index, items.length - 1)]!);
        return true;
      }
      if (event.key === "Escape") {
        _view.dispatch(_view.state.tr.setMeta(triggersKey, "close"));
        return true;
      }
      return false;
    };
    let lastBlocks = "";
    const readBlocks = (current: EditorView) => {
      const blocks = pageDocBlocks(current.state.doc);
      const key = blocks.map((block) => `${block.id}\u0000${block.depth}\u0000${block.title}`).join("\u0001");
      if (key === lastBlocks) return;
      lastBlocks = key;
      blocksChange.current?.(blocks);
    };

    const hostEl = host.current;
    let mountedEditorDom: HTMLElement | null = null;
    const editor = new EditorView((dom) => {
      mountedEditorDom = dom;
    }, {
      state: EditorState.create({ schema: pageSchema, plugins: [...editorPlugins({
        fragment: session.fragment, awareness: session.awareness, session, handleKeyDown, isImeBusy: imeGuard.isBusy,
        onChanges: (changes) => sessionChanges.current?.(changes),
        placeholder: () => placeholderText.current,
        onBlockChange: (blockId) => blockChange.current?.(blockId),
        openConversation: (conversationId) => openConversation.current?.(conversationId),
        onProgramsPresent: (present) => programsPresent.current?.(present),
        onAnswerOpenCard: (input) => answerOpenCard.current?.(input) ?? Promise.resolve(undefined),
        focusConversation: (conversationId) => focusConversation.current?.(conversationId),
        cursorPresence: () => presenceOf.current,
        cursorAppearance: () => cursorAppearanceRef.current,
        readGitHubFile: () => readFile.current,
        references: () => referenceTargets.current,
        uploadMedia: () => media.current.upload,
        localMedia,
        onMediaFailure: setMediaFailure,
        openCommentIds: () => openCommentIdsRef.current,
        extraPlugins: [pageInlineCommentsPlugin(() => inlineCommentDecorationsRef.current)],
      }), pageSuggestions(() => suggestionReport.current), pageRecentDiff(() => recentDiffReport.current, {
        parseDoc: () => parseRecentDiffDocRef.current,
        isVisible: () => visibleRef.current,
      })] }),
      nodeViews: nodeViews(() => media.current.url
        ? { url: media.current.url, local: (file) => localMedia.get(file) } : undefined),
      editable: () => editable.current,
      attributes: { class: "page-document", spellcheck: "true", "data-editable": editable.current ? "true" : "false" },
      // Called as the view (possibly while it is still being constructed, when the document first syncs).
      dispatchTransaction(this: EditorView, tr) {
        // Collaboration can still deliver a transaction after the page unmounted the editor.
        if (this.isDestroyed) return;
        // Remote readers, presence ticks, and overlay refreshes mutate decoration DOM inside
        // contenteditable and abort active CJK IME composition; defer until compositionend.
        if (imeGuard.deferTransaction(tr, this, PAGE_DEFERRABLE_IME_KEYS)) return;
        const applied = applyDocumentTransaction(this, tr);
        if (!applied) return;
        if (applied.docChanged || applied.selectionSet) {
          localCursorSyncRef.current?.();
        }
        if (applied.docChanged) {
          readBlocks(this);
          const nextDoc = this.state.doc;
          startTransition(() => setDrawn({ view: this, doc: nextDoc }));
        }
        const next = readToolbar(this, imeGuard.isBusy(this), linkDraftRef.current !== null);
        if (triggerKey(next.trigger) !== triggerKey(menu.current.trigger)) {
          menu.current.index = 0;
          setMenuIndex(0);
        }
        menu.current.trigger = next.trigger;
        const blockSnap = activeTextblockSnapshot(this.state);
        activeBlockRef.current = blockSnap;
        const nextBlockText = blockSnap?.text ?? "";
        const hasMentionBeforeCaret = Boolean(
          blockSnap && (
            nextBlockText.lastIndexOf("@", blockSnap.start) !== -1
            || nextBlockText.lastIndexOf("＠", blockSnap.start) !== -1
          ),
        );
        if (hasMentionBeforeCaret || pageComposerCompletionRef.current.isCompletionOpen) {
          setBlockDraftText((prev) => (prev === nextBlockText ? prev : nextBlockText));
          if (!imeGuard.isBusy(this) && pageFieldRef.current) {
            if (blockSnap) pageComposerCompletionRef.current.syncCursor(pageFieldRef.current);
            else pageComposerCompletionRef.current.setCursor(-1);
          }
        } else if (pageComposerCompletionRef.current.cursor !== -1) {
          pageComposerCompletionRef.current.setCursor(-1);
        }
        // Metadata-only transactions do not move the selection menu. Reposition on document/selection
        // changes only when a caret-anchored surface (selection bar or trigger menu) is active;
        // moving inside the same table keeps the table toolbar anchored without re-rendering.
        const needsReposition = !next.empty || Boolean(next.trigger) || (next.inTable && applied.docChanged);
        if ((needsReposition && (applied.docChanged || applied.selectionSet || applied.storedMarksSet)) || !sameValue(shownToolbar.current, next)) {
          showToolbar(next);
        }
        if (applied.docChanged || applied.transactions.some((accepted) =>
          accepted.getMeta(discussionsKey) !== undefined || accepted.getMeta(suggestionsKey) !== undefined)) {
          measure();
        }
      },
      handleDOMEvents: {
        keydown: (_view, event) => {
          imeGuard.handleKeyDown(event as KeyboardEvent);
          return false;
        },
        ...imeGuard.domEvents,
        mousedown: reserveLinkPress,
        focus: (focused) => { recommitFocusedSelection(focused.dom); showToolbar(readToolbar(focused, imeGuard.isBusy(focused), linkDraftRef.current !== null)); return false; },
        blur: (blurred, event) => {
          const nextFocus = event.relatedTarget as Node | null;
          // Leaving for the page's own menus outside the ProseMirror root keeps them open,
          // while moving focus into a foreign widget inside `host` (inline comment box, Norn
          // open card, GitHub embed) must settle IME and dismiss stale editor toolbars.
          if (
            nextFocus
            && frame.current?.contains(nextFocus)
            && !isNodeInsideForeignEditorUi(blurred.dom, nextFocus)
          ) {
            return false;
          }
          imeGuard.settleNow(blurred);
          imeGuard.releaseInputProtection(blurred);
          showToolbar(readToolbar(blurred, imeGuard.isBusy(blurred), linkDraftRef.current !== null));
          return false;
        },
        click: (current, event) => {
          const agentCursor = (event.target as HTMLElement | null)?.closest<HTMLElement>(".ProseMirror-yjs-cursor[data-agent]");
          if (agentCursor && onAgentCursorClickRef.current) {
            const clientId = Number(agentCursor.dataset.client);
            if (Number.isFinite(clientId)) {
              event.preventDefault();
              event.stopPropagation();
              const pill = agentCursor.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-label") ?? agentCursor;
              const rect = pill.getBoundingClientRect();
              onAgentCursorClickRef.current({ clientId, point: { x: rect.left, y: rect.bottom } });
              return true;
            }
          }
          if (!isTargetOwnedByEditorDom(current.dom, event.target)) return false;
          const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
          if (!anchor) return false;
          event.preventDefault();
          if (event.button !== 0 || !current.dom.ownerDocument.getSelection()?.isCollapsed) return true;
          const pageFile = resolvePageFileDownloadHref(anchor.getAttribute("href") ?? "", media.current.url, anchor.textContent);
          if (pageFile) {
            const downloadLink = current.dom.ownerDocument.createElement("a");
            downloadLink.href = pageFile.href;
            downloadLink.download = pageFile.filename;
            downloadLink.rel = "noreferrer";
            downloadLink.style.display = "none";
            current.dom.ownerDocument.body.appendChild(downloadLink);
            downloadLink.click();
            downloadLink.remove();
            return true;
          }
          if (current.editable && !activatesDocumentLink(event)) return true;
          if (!["http:", "https:", "mailto:", "tel:"].includes(anchor.protocol)) return true;
          if (onOpenInternalLinkRef.current?.(anchor.href)) return true;
          window.open(anchor.href, "_blank", "noopener,noreferrer");
          return true;
        },
      },
    });
    if (mountedEditorDom) {
      hostEl.appendChild(mountedEditorDom);
    }
    editorRef = editor;
    view.current = editor;
    tcbDomEnvelope = attachTcbDomInputEnvelope(editor.dom, {
      readAuthoritativeText: () => (editor.isDestroyed ? "" : editor.state.doc.textContent),
      applyTrustedInsert: (from, to, text, txToken) => {
        if (editor.isDestroyed || text.length === 0) return;
        const curSel = editor.state.selection.from;
        const startPos = from === to && flatTextOffsetOfProseMirrorPos(editor.state.doc, curSel) === from
          ? curSel
          : proseMirrorPosOfFlatTextOffset(editor.state.doc, from, from < to);
        const endPos = to === from
          ? startPos
          : Math.max(startPos, proseMirrorPosOfFlatTextOffset(editor.state.doc, to, false));
        editor.dispatch(sealKernelTransaction(editor.state.tr.insertText(text, startPos, endPos), { txToken }));
      },
      applyHistoryIntent: (dir) => {
        if (editor.isDestroyed) return;
        const histCmd = dir === "undo" ? yUndo : yRedo;
        histCmd(editor.state);
      },
      reconcileDomFromAuthoritative: () => {
        if (!editor.isDestroyed) editor.updateState(editor.state);
      },
      onNativeImeCommit: () => {
        if (!editor.isDestroyed && !editor.composing && !imeGuard.isComposing()) {
          session.flushComposingUpdates();
        }
      },
    });
    lastAppliedEditableRef.current = editable.current;
    pendingEditableSyncRef.current = null;
    const adapter = createTextblockCompletionField({
      view: editor,
      isDisabled: () => !editable.current,
      onValueSet: (next) => applyPageBlockDraft(next),
      onSelectionSync: (field) => pageComposerCompletionRef.current.syncCursor(field),
    });
    pageFieldRef.current = adapter;
    setDrawn({ view: editor, doc: editor.state.doc });
    showToolbar(readToolbar(editor, imeGuard.isBusy(editor)));
    readBlocks(editor);
    const resized = new ResizeObserver(() => measure());
    resized.observe(editor.dom);
    // Others' carets move without the document changing; ignore local-only awareness ticks.
    const measureOnRemoteAwareness = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
      const own = session.doc.clientID;
      for (const id of changes.added) if (id !== own) { measure(); return; }
      for (const id of changes.updated) if (id !== own) { measure(); return; }
      for (const id of changes.removed) if (id !== own) { measure(); return; }
    };
    session.awareness.on("change", measureOnRemoteAwareness);
    measure();
    if (recentDiffInitRef.current.baseline !== null) {
      prevRecentDiffEmptyRef.current = false;
      showRecentDiff(editor, recentDiffInitRef.current.baseline, {
        initialCurrent: recentDiffInitRef.current.initialCurrent,
        skipInitialScroll: recentDiffInitRef.current.skipInitialScroll,
      });
    }
    ready.current?.();
    return () => {
      const activeFocusedIme = editor.hasFocus() && (imeGuard.isComposing() || editor.composing);
      if (!activeFocusedIme) {
        flushViewDomObserver(editor);
      }
      tcbDomEnvelope?.destroy();
      tcbDomEnvelope = null;
      imeGuard.destroy();
      session.bindComposingGate(null);
      session.bindInboundDeferGate?.(null);
      if (imeGuardRef.current === imeGuard) imeGuardRef.current = null;
      pendingEditableSyncRef.current = null;
      resized.disconnect();
      session.awareness.off("change", measureOnRemoteAwareness);
      cancelAnimationFrame(measureFrame.current);
      measureFrame.current = 0;
      editor.destroy();
      if (editor.dom.parentNode === hostEl) {
        hostEl.removeChild(editor.dom);
      }
      editorRef = null;
      pageFieldRef.current = null;
      view.current = null;
      setDrawn(null);
    };
    // The editor binds one session for its lifetime; the parent remounts it per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    if (!renameTitleRef) return;
    renameTitleRef.current = canEdit
      ? (nextTitle: string) => {
          const current = view.current;
          const trimmed = nextTitle.trim();
          if (!current || current.isDestroyed || !trimmed) return;
          const first = current.state.doc.firstChild;
          const titleNode = pageSchema.text(trimmed);
          const tr = first && first.type === pageSchema.nodes.heading && first.attrs.level === 1
            ? current.state.tr.replaceWith(1, 1 + first.content.size, titleNode)
            : current.state.tr.insert(0, pageSchema.nodes.heading.create({ level: 1 }, titleNode));
          current.dispatch(sealDocumentCommand(tr));
        }
      : null;
    return () => { renameTitleRef.current = null; };
  }, [canEdit, renameTitleRef]);

  const appliedFollowSeqRef = useRef(0);
  const onFollowAppliedRef = useRef(onFollowApplied);
  onFollowAppliedRef.current = onFollowApplied;
  useLayoutEffect(() => {
    if (!follow || !visible) return;
    if (appliedFollowSeqRef.current === follow.seq) return;
    const current = view.current;
    if (!current || current.isDestroyed) return;
    const landed = scrollToSection(current, follow.blockId, follow.align ?? "center", {
      focusTexts: follow.focusTexts,
      behavior: follow.behavior ?? "smooth",
      highlight: follow.highlight,
    });
    if (landed) {
      appliedFollowSeqRef.current = follow.seq;
      onFollowAppliedRef.current?.(follow.seq);
    }
  }, [follow, visible, drawn]);
  useEffect(() => {
    const current = view.current;
    if (!current || !writeOn) return;
    current.dispatch(current.state.tr.setSelection(Selection.atEnd(current.state.doc)).scrollIntoView());
    current.focus();
  }, [writeOn]);

  const appliedPendingCaretSeqRef = useRef(0);
  const onPendingCaretAppliedRef = useRef(onPendingCaretApplied);
  onPendingCaretAppliedRef.current = onPendingCaretApplied;
  useEffect(() => {
    if (!pendingCaret || !visible || !canEdit) return;
    if (appliedPendingCaretSeqRef.current === pendingCaret.seq) return;
    const current = view.current;
    if (!current || current.isDestroyed) return;
    appliedPendingCaretSeqRef.current = pendingCaret.seq;
    const coords = current.posAtCoords({ left: pendingCaret.left, top: pendingCaret.top });
    const targetSelection = coords
      ? TextSelection.near(
          current.state.doc.resolve(Math.max(0, Math.min(coords.pos, current.state.doc.content.size))),
        )
      : Selection.atEnd(current.state.doc);
    current.dispatch(current.state.tr.setSelection(targetSelection));
    current.focus();
    localCursorSyncRef.current?.();
    onPendingCaretAppliedRef.current?.(pendingCaret.seq);
  }, [pendingCaret, visible, canEdit, drawn]);

  const suggestionReport = useRef(onSuggestions);
  suggestionReport.current = onSuggestions;
  const prevSuggestionsEmptyRef = useRef(true);
  useEffect(() => {
    const list = suggestions ?? [];
    if (list.length === 0 && prevSuggestionsEmptyRef.current) return;
    prevSuggestionsEmptyRef.current = list.length === 0;
    if (view.current) showSuggestions(view.current, list);
  }, [suggestions, session]);
  useEffect(() => {
    if (!suggestionControl) return;
    suggestionControl.current = {
      take: () => { if (view.current) takeSuggestion(view.current); },
      leave: () => { if (view.current) leaveSuggestion(view.current); },
      step: (by) => { if (view.current) stepSuggestion(view.current, by); },
    };
    return () => { suggestionControl.current = null; };
  }, [suggestionControl, session]);

  const recentDiffReport = useRef(onRecentDiff);
  recentDiffReport.current = onRecentDiff;
  const prevRecentDiffEmptyRef = useRef(true);
  useLayoutEffect(() => {
    const current = view.current;
    if (!current || current.isDestroyed) return;
    if (recentDiffBaseline === null && prevRecentDiffEmptyRef.current) return;
    prevRecentDiffEmptyRef.current = recentDiffBaseline === null;
    showRecentDiff(current, recentDiffBaseline, {
      initialCurrent: recentDiffInitialIndex,
      skipInitialScroll: recentDiffSkipInitialScroll,
    });
  }, [recentDiffBaseline, recentDiffInitialIndex, recentDiffSkipInitialScroll, session, drawn]);
  const recentDiffScrolledVisibleRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!visible) return;
    if (recentDiffBaseline === null) {
      recentDiffScrolledVisibleRef.current = null;
      return;
    }
    const current = view.current;
    if (!current || current.isDestroyed) return;
    const state = recentDiffKey.getState(current.state);
    if (state?.ready) {
      recentDiffReport.current?.({ count: state.hunks.length, current: state.current, ready: true });
    }
    if (recentDiffScrolledVisibleRef.current === recentDiffBaseline) return;
    if (ensureRecentDiffScrolled(current, recentDiffSkipInitialScroll)) {
      recentDiffScrolledVisibleRef.current = recentDiffBaseline;
    }
  }, [visible, recentDiffBaseline, recentDiffSkipInitialScroll, drawn]);
  useEffect(() => {
    if (!recentDiffControl) return;
    const handle: RecentDiffControl = {
      step: (by) => { if (view.current) stepRecentDiff(view.current, by); },
    };
    recentDiffControl.current = handle;
    return () => { if (recentDiffControl.current === handle) recentDiffControl.current = null; };
  }, [recentDiffControl, session]);

  useEffect(() => {
    // An Agent's Run going to sleep or waking changes whose carets show, with no awareness change.
    const current = view.current;
    if (current) current.dispatch(current.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
  }, [cursorPresence, cursorFace]);

  const prevDiscussionsEmptyRef = useRef(true);
  useEffect(() => {
    const isEmpty = !discussions || discussions.length === 0;
    if (isEmpty && prevDiscussionsEmptyRef.current) return;
    prevDiscussionsEmptyRef.current = isEmpty;
    const current = view.current;
    if (current && discussions) current.dispatch(current.state.tr.setMeta(discussionsKey, { discussions }));
  }, [discussions]);

  const prevProgramsEmptyRef = useRef(true);
  useEffect(() => {
    const isEmpty = !programs || programs.size === 0;
    if (isEmpty && prevProgramsEmptyRef.current) return;
    prevProgramsEmptyRef.current = isEmpty;
    const current = view.current;
    if (current && programs) current.dispatch(current.state.tr.setMeta(programsKey, programs));
  }, [programs]);

  useEffect(() => {
    const current = view.current;
    if (current) current.dispatch(current.state.tr.setMeta(referencesKey, true));
  }, [references, summons?.list]);

  useEffect(() => {
    const current = view.current;
    if (current) current.dispatch(current.state.tr.setMeta(discussionsKey, { focused: focusedConversationId, read: readCard }));
  }, [focusedConversationId, readCard]);

  useEffect(() => {
    if (!insertMediaRef) return;
    insertMediaRef.current = canEdit && uploadMedia ? () => openMediaPicker("auto") : null;
    return () => { insertMediaRef.current = null; };
  }, [canEdit, insertMediaRef, openMediaPicker, uploadMedia]);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const onEdit = (event: Event) => {
      setLinkDraft((event as CustomEvent<{ href?: string }>).detail?.href ?? "");
    };
    const onEmbed = () => {
      setFileDraft("");
      setFileDraftError(false);
    };
    const onInsertMedia = () => {
      openMediaPicker("caret");
    };
    node.addEventListener("xmatrix-edit-link", onEdit);
    node.addEventListener("xmatrix-embed-github-file", onEmbed);
    node.addEventListener("xmatrix-insert-media", onInsertMedia);
    return () => {
      node.removeEventListener("xmatrix-edit-link", onEdit);
      node.removeEventListener("xmatrix-embed-github-file", onEmbed);
      node.removeEventListener("xmatrix-insert-media", onInsertMedia);
    };
  }, [openMediaPicker]);

  useEffect(() => {
    // `editable` is read on every update; skip redundant setProps and defer during IME so
    // `NEW_PAGE_ID -> pageId` materialization never toggles contenteditable mid-composition.
    const current = view.current;
    if (!current || lastAppliedEditableRef.current === canEdit) return;
    if (imeGuardRef.current?.isInputProtected(current) ?? current.composing) {
      pendingEditableSyncRef.current = canEdit;
      return;
    }
    editable.current = canEdit;
    lastAppliedEditableRef.current = canEdit;
    current.setProps({ editable: () => canEdit });
    current.dom.dataset.editable = canEdit ? "true" : "false";
  }, [canEdit]);

  const current = view.current;
  const place = (pos: number) => {
    if (!current || !frame.current) return null;
    const box = frame.current.getBoundingClientRect();
    const at = readEditorSelectionViewportCoords(current, pos);
    if (!at) return null;
    return { left: at.left - box.left, top: at.top - box.top, bottom: at.bottom - box.top, viewportTop: at.top };
  };
  const section = current ? pageDocBlockAt(current.state.doc, current.state.selection.from) : "";
  const selectionActions = Boolean(actions?.discuss || actions?.comment);
  const selectionCaps = toolbar && current
    ? selectionToolbarCapabilities({
        hasNonEmptySelection: !toolbar.empty,
        hasFocus: toolbar.focused,
        isComposing: toolbar.composing,
        hasActiveDraft: Boolean(commentDraft) || linkDraft !== null,
        whollyInCodeBlock: toolbar.whollyInCodeBlock,
        hasInlineCodeMark: toolbar.hasInlineCodeMark,
        canEdit,
        canComment: selectionActions,
        quoteLen: toolbar.quote.length,
      })
    : null;
  const selectionMenu = selectionCaps?.showToolbar && current ? place(current.state.selection.from) : null;
  const tableAt = toolbar?.inTable && current
    ? measureTableToolbarPosition(current, frame.current, current.state.selection.$from)
    : null;
  const linkAtPos = linkDraft !== null && current ? place(current.state.selection.from) : null;
  const fileAtPos = fileDraft !== null && current ? place(current.state.selection.from) : null;
  const trigger = canEdit && !toolbar?.composing && toolbar?.trigger && toolbar.focused ? toolbar.trigger : null;
  const menuItems = trigger && current
    ? triggerItems(trigger, completion, sectionsRead, session.fragment, pageComposerContext?.space ?? null, Boolean(uploadMedia)) : [];
  menu.current.items = menuItems;
  const menuAt = trigger && menuItems.length ? place(trigger.from) : null;
  const composerCompletionOpen = Boolean(
    canEdit && toolbar?.focused && !trigger && !commentDraft && pageComposerCompletion.isCompletionOpen,
  );
  const [, setComposerPopoverTick] = useState(0);
  useEffect(() => {
    if (!composerCompletionOpen) return;
    return subscribeViewportReposition(() => setComposerPopoverTick((tick) => tick + 1));
  }, [composerCompletionOpen]);
  const composerCaretRect = composerCompletionOpen && current ? readCaretViewportRect(current) : null;
  const composerPopoverPos = composerCaretRect && typeof window !== "undefined"
    ? computeCaretPopoverPosition(composerCaretRect, { width: window.innerWidth, height: window.innerHeight })
    : null;
  const composerMenuAt = composerCompletionOpen && current && !composerPopoverPos
    ? place(current.state.selection.from)
    : null;
  const namedPage = trigger?.kind === "page" && trigger.section !== null && completion ? sectionPage(trigger, completion) : null;
  const readPage = completion?.readPage;
  useEffect(() => {
    if (!namedPage || !readPage || sectionsRead.has(namedPage)) return;
    let live = true;
    void readPage(namedPage).then((read) => {
      if (live) setSectionsRead((known) => new Map(known).set(read.pageId, { ...read, blocks: pageBlocks(read.body) }));
    }, () => undefined);
    return () => { live = false; };
  }, [namedPage, readPage, sectionsRead]);

  return (
    <div ref={frame} className="relative" data-testid="page-editor">
      {canEdit && uploadMedia && (
        <input
          ref={mediaInputRef}
          type="file"
          multiple
          accept={PAGE_MEDIA_ACCEPT}
          className="hidden"
          data-testid="page-media-file-input"
          onChange={(event) => {
            const files = event.currentTarget.files ? Array.from(event.currentTarget.files) : [];
            const targetAt = pendingMediaInsertAtRef.current;
            pendingMediaInsertAtRef.current = null;
            event.currentTarget.value = "";
            if (files.length > 0) deliverPickedMedia(files, targetAt);
          }}
        />
      )}
      {summons && <PageMentionSummons summons={summons} />}
      {inlineCommentState.portals}
      {/* Surfaces are slips of the page's paper (PaperPopover); the wrappers place them. */}
      {/* Over the page, above the table: taking room in the page would move the text under the pointer. */}
      {canEdit && toolbar?.inTable && tableAt && (
        <DocumentTableToolbar
          position={tableAt}
          onRun={run}
          cellComment={actions?.comment && current ? {
            enabled: toolbar.canCommentOnCell && toolbar.focused && !toolbar.composing && !commentDraft && linkDraft === null,
            onClick: () => { openComment(current, "cell"); },
          } : undefined}
        />
      )}
      {linkDraft !== null && (
        <DocumentLinkPopover
          value={linkDraft}
          hasExistingLink={Boolean(toolbar?.link)}
          anchor={linkAtPos}
          onChange={setLinkDraft}
          onApply={() => {
            run(setLink(linkDraft));
            setLinkDraft(null);
          }}
          onRemove={() => {
            run(setLink(""));
            setLinkDraft(null);
          }}
          onCancel={() => {
            setLinkDraft(null);
            view.current?.focus();
          }}
        />
      )}
      {fileDraft !== null && (
        <div className={fileAtPos ? "absolute z-30" : "mb-2"}
          style={fileAtPos ? { left: Math.max(0, fileAtPos.left - 8), top: fileAtPos.top - 6, transform: "translateY(-100%)" } : undefined}>
        <PaperPopover as="form" className="flex w-[min(32rem,80vw)] flex-col gap-1 p-2"
          data-testid="page-embed-github-file"
          onSubmit={(event) => {
            event.preventDefault();
            const command = embedGitHubFile(fileDraft);
            if (!command) { setFileDraftError(true); return; }
            run(command);
            setFileDraft(null);
          }}>
          <div className="flex items-center gap-2">
            <FileCode2 className="size-4 shrink-0 text-muted-foreground" />
            <input autoFocus value={fileDraft} onChange={(event) => { setFileDraft(event.target.value); setFileDraftError(false); }}
              placeholder="Paste a link to a file on GitHub" aria-label="GitHub file link"
              className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
              onKeyDown={(event) => { if (event.key === "Escape") { setFileDraft(null); view.current?.focus(); } }} />
            <button type="submit" className="text-sm font-semibold">Embed</button>
          </div>
          {fileDraftError && (
            <p className="text-xs text-muted-foreground">Paste a file link, like https://github.com/owner/repo/blob/main/README.md</p>
          )}
        </PaperPopover>
        </div>
      )}
      {selectionChanged && commentDraft && (
        <ErrorSlip density="compact" message="The selected text changed. Your draft is still here."
          onDismiss={() => setSelectionChanged(false)} />
      )}
      {mediaFailure !== null && (
        <ErrorSlip
          density="compact"
          testId="page-media-failure"
          className="sticky top-2 z-20 mb-2"
          message={mediaFailure}
          onDismiss={() => setMediaFailure(null)}
        />
      )}
      <div ref={host} className={canEdit ? `min-h-[50vh] [@media(hover:hover)]:cursor-text ${EDITABLE_LINK_CLASS}` : "min-h-[50vh]"} />
      <LocalHumanEditorCursor
        view={drawn?.view ?? null}
        containerRef={frame}
        syncRef={localCursorSyncRef}
        label={localCursorIdentity.label}
        color={localCursorIdentity.color}
        face={localCursorIdentity.face}
        editable={canEdit}
        hideFlag={Boolean(selectionMenu && selectionCaps?.hideLocalCursorFlag)}
        typingStatusText="正在改"
        idleStatusText="在看"
      />
      {selectionMenu && selectionCaps && toolbar && current && (() => {
        const formatting = selectionCaps.showFormatting
          ? {
              marks: toolbar.marks,
              link: toolbar.link,
              onToggleMark: (mark: SelectionFormatMark) => run(toggleMark(pageSchema.marks[mark])),
              onOpenLink: () => setLinkDraft(toolbar.link ?? ""),
            }
          : null;
        const primaryAction = selectionCaps.showComment
          ? (actions?.comment
              ? {
                  label: "Comment",
                  onClick: () => { openComment(current, "selection"); },
                }
              : actions?.discuss
                ? {
                    label: "Discuss",
                    onClick: () => actions.discuss!(section, selectionAnchor(current.state, session.fragment) ?? undefined),
                  }
                : null)
          : null;
        return (
          <DocumentSelectionToolbar
            anchor={selectionMenu}
            testId="page-selection-menu"
            formatting={formatting}
            primaryAction={primaryAction}
            mobileQuote={toolbar.quote}
          />
        );
      })()}
      {blame && drawn && <PageAuthorGutterLayer view={drawn.view} doc={drawn.doc} frame={frame} source={blame} />}
      {composerCompletionOpen && (composerPopoverPos || composerMenuAt) && (
        <DocumentCompletionPortal
          position={composerPopoverPos}
          fallbackClassName="absolute z-30 w-[min(23rem,calc(100vw-1.5rem))]"
          fallbackStyle={composerMenuAt ? { left: Math.max(0, composerMenuAt.left), top: composerMenuAt.bottom + 6 } : undefined}
          testId="page-composer-completion"
          onMouseDown={(event) => event.preventDefault()}
        >
          {pageComposerCompletion.renderOverlays()}
        </DocumentCompletionPortal>
      )}
      {trigger && menuAt && (
        <div className="absolute z-20 w-64" style={{ left: menuAt.left, top: menuAt.bottom + 4 }}>
        <PaperPopover role="listbox" aria-label={MENU_LABELS[trigger.kind]} data-testid={`page-${trigger.kind}-menu`}
          className="max-h-80">
          {menuItems.map((item, index) => (
            <button key={item.key} type="button" role="option" aria-selected={index === menuIndex}
              onMouseDown={(event) => event.preventDefault()} onClick={() => applyItem(item)}
              onMouseEnter={() => { menu.current.index = index; setMenuIndex(index); }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm [&_svg]:size-4
                [&_svg]:shrink-0 [&_svg]:text-muted-foreground`}>
              {item.icon}
              <span className="min-w-0 flex-1 truncate">{item.label}
                {item.note && <span className="ml-1.5 text-xs text-muted-foreground">{item.note}</span>}</span>
              <span className="max-w-[45%] truncate text-xs text-muted-foreground">{item.hint}</span>
            </button>
          ))}
        </PaperPopover>
        </div>
      )}
    </div>
  );
}
