"use client";

import {
  EDITABLE_LINK_CLASS, activatesDocumentLink, isDirectOpenDocumentLink, isExternalDocumentLinkProtocol,
  isOpenableDocumentLinkProtocol, reserveLinkPress, resolveDocumentLinkHref,
} from "../document/document-link";
import { startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { ErrorSlip } from "@/components/ui/error-notice";
import { selectionToolbarCapabilities } from "@xmatrix/core-mbt";
import {
  markdownToPageDoc, passageBasis, pageDocBlockAt, pageDocBlocks, pageSchema, type PageDocBlock,
} from "@xmatrix/protocol/page-document";
import {
  Code2, FileCode2, ImagePlus, Heading1, Heading2, Heading3,
  FileText, Hash, List, ListChecks, ListOrdered, Minus, Pilcrow, Quote, Sparkles, Table, PlugZap,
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
import { findEnclosingTablePos } from "@/components/dashboard/live-block-node-views";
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
import { checkSpaceDocAiEnabled } from "@/lib/doc-ai/doc-ai-client";
import { faceDirectory } from "@/lib/faces/face-directory";
import { useReaderLocale } from "@/lib/onboarding-locale";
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
  insertPageMediaFiles, PAGE_MEDIA_ACCEPT, pageMediaOwnKey, resolvePageFileDownloadHref, type LocalMedia, type PageMediaInsertAt, type PageMediaUrl, type UploadPageMedia,
} from "./page-media";
import { referencesKey, type PageReferenceTargets } from "./page-reference-chips";
import type { PageCommentComposerContext, PageCommentText } from "./page-comment-box";
import { PageAuthorGutterLayer, type PageBlameSource } from "./page-blame";
import { mountSummonChip, PageMentionSummons, type PageSummons } from "./page-mention-summons";
import type { PageSessionChanges } from "./page-session-changes";
import {
  anchorOffsets,
  anchorPosition,
  caretBlockAnchor,
  discussionsKey,
  EMPTY_SELECTION_FORMAT_MARKS,
  editorPlugins,
  insertRule,
  insertTable,
  linkAt,
  nodeViews,
  readEditorSelectionContext,
  readEditorSelectionMarks,
  readEditorSelectionViewportCoords,
  scrollToSection,
  rangeAnchor,
  selectionAnchor,
  setBlockKind,
  setLink,
  sharedPosition,
  type CursorAppearanceResolver,
  type CursorPresence,
  type Discussion,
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
import {
  applySelectionAiResult,
  captureSelectionAiDraft,
  resolveSelectionAiTargetRange,
  type PageSelectionAiDraft,
} from "./page-selection-ai-model";
import { PageSelectionAiPopover } from "./page-selection-ai-popover";

export interface SuggestionControl { take(): void; leave(): void; step(by: -1 | 0 | 1): void }
export type { CursorPresence, Discussion };

export interface PageSectionActions {
  discuss?: (blockId: string, anchor?: PassageAnchor) => void;
  comment?: (blockId: string, anchor: PassageAnchor, comment: PageCommentText) => void | Promise<void>;
  commentComposer?: PageCommentComposerContext;
}

type PassageAnchor = import("@xmatrix/protocol").PageLinkAnchor;

interface Toolbar {
  link: string | null;
  empty: boolean;
  focused: boolean;
  composing: boolean;
  whollyInCodeBlock: boolean;
  hasInlineCodeMark: boolean;
  quote: string;
  inTable: boolean;
  canCommentOnCell: boolean;
  tablePos: number;
  trigger: PageTrigger | null;
  marks: Record<SelectionFormatMark, boolean>;
}

function readToolbar(view: EditorView, composing = view.composing, needLink = false): Toolbar {
  const { state } = view;
  const { empty } = state.selection;
  const tablePos = findEnclosingTablePos(state);
  const base = {
    empty,
    inTable: tablePos >= 0,
    canCommentOnCell: commentableTableCell(state.selection),
    tablePos,
    focused: view.hasFocus(),
    composing,
    trigger: triggersKey.getState(state) ?? null,
  };
  if (empty && !needLink) {
    return {
      ...base,
      marks: EMPTY_SELECTION_FORMAT_MARKS,
      link: null,
      whollyInCodeBlock: false,
      hasInlineCodeMark: false,
      quote: "",
    };
  }
  const selCtx = empty ? {
    whollyInCodeBlock: false,
    hasInlineCodeMark: false,
    quote: "",
  } : readEditorSelectionContext(state);
  return { ...base, marks: readEditorSelectionMarks(state), link: linkAt(state), ...selCtx };
}

interface InsertItem { label: string; hint: string; keywords: string; icon: ReactNode; requiresMediaUpload?: boolean; run: Command }

const dispatchCustomEditorEvent = (name: string): Command => (_state, dispatch, editor) => {
  if (dispatch) editor?.dom.dispatchEvent(new CustomEvent(name, { bubbles: true }));
  return true;
};

const INSERT_ITEMS: InsertItem[] = [
  {
    label: "Photo or video",
    hint: "Upload",
    keywords: "image video photo media upload picture clip mp4 mov webm file 视频 图片 上传",
    icon: <ImagePlus />,
    requiresMediaUpload: true,
    run: dispatchCustomEditorEvent("xmatrix-insert-media"),
  },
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
  {
    label: "GitHub file",
    hint: "Embed",
    keywords: "github file embed repository code markdown",
    icon: <FileCode2 />,
    run: dispatchCustomEditorEvent("xmatrix-embed-github-file"),
  },
];

function embedGitHubFile(text: string): Command | null {
  const reference = gitHubFileReferenceFrom(text);
  if (!reference) return null;
  return (state, dispatch) => {
    if (dispatch) {
      const link = pageSchema.marks.link.create({ href: gitHubFileReferenceHref(reference) });
      const name = reference.path.slice(reference.path.lastIndexOf("/") + 1);
      dispatch(sealDocumentCommand(state.tr.replaceSelectionWith(pageSchema.text(name, [link]), false)));
    }
    return true;
  };
}

export interface PageCompletion {
  spaceId: string;
  pages: readonly PageSummary[];
  channels: readonly ChannelReference[];
  channelActivityMs?: (channelId: string) => number;
  agents: readonly WriteAgent[];
  instances: readonly PageInstance[];
  readPage: (pageId: string) => Promise<{ pageId: string; title: string; body: string }>;
  summonAgent: (harness: string, blockId: string, at: unknown, options?: { mentionText?: string }) => void;
  summonInstance: (instance: PageInstance, blockId: string, at: unknown) => void;
}

const summonChips = new WeakMap<HTMLElement, () => void>();

interface MenuItem {
  key: string;
  label: string;
  hint: string;
  icon: ReactNode;
  run: (view: EditorView) => void;
  note?: string;
}

type PageSections = { pageId: string; title: string; blocks: ReturnType<typeof pageBlocks> };

function referenceItem(trigger: PageTrigger, candidate: ReferenceCandidate): MenuItem {
  const token = candidate.kind === "channel"
    ? channelReferenceToken(candidate.channelId)
    : pageReferenceToken(candidate.pageId, candidate.blockId);
  return {
    key: candidate.id,
    label: candidate.label,
    hint: candidate.detail,
    icon: candidate.kind === "channel" ? <Hash /> : <FileText />,
    run: (view) => { insertReference(trigger, token)(view.state, view.dispatch, view); },
  };
}

function liveTriggerRange(view: EditorView, trigger: PageTrigger) {
  const live = triggersKey.getState(view.state);
  const active = live && live.kind === trigger.kind ? live : trigger;
  const size = view.state.doc.content.size;
  const from = Math.max(0, Math.min(active.from, size));
  return { from, to: Math.max(from, Math.min(active.to, size)) };
}

function menuFace(of: FaceOf, status?: PageInstance["status"]) {
  return <Face
    of={of}
    status={status}
    size="xs"
    shape="circle"
    glass={false}
    className="pointer-events-none rounded-full"
  />;
}

function sectionPage(trigger: PageTrigger & { kind: "page" }, completion: PageCompletion): string | null {
  const best = pageReferenceCandidates(completion.pages, trigger.query)[0];
  return best?.kind === "page" ? best.pageId : null;
}

function triggerItems(
  trigger: PageTrigger,
  completion: PageCompletion | undefined,
  sections: ReadonlyMap<string, PageSections>,
  fragment: PageLiveSession["fragment"],
  space: SerializedSpace | null = null,
  canUploadMedia = false,
): MenuItem[] {
  if (trigger.kind === "insert") {
    const available = canUploadMedia ? INSERT_ITEMS : INSERT_ITEMS.filter((item) => !item.requiresMediaUpload);
    const needle = trigger.query.toLowerCase();
    const matched = needle ? available.filter((item) => item.keywords.includes(needle) || item.label.toLowerCase().includes(needle)) : available;
    return matched.map((item) => ({
      key: item.label,
      label: item.label,
      hint: item.hint,
      icon: item.icon,
      run: (view) => {
        const { from, to } = liveTriggerRange(view, trigger);
        view.dispatch(sealDocumentCommand(view.state.tr.delete(from, to).setMeta(triggersKey, "close")));
        item.run(view.state, (tr) => view.dispatch(sealDocumentCommand(tr)), view);
      },
    }));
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
    return read ? sectionReferenceCandidates(read, read.blocks, trigger.section).map((candidate) => referenceItem(trigger, candidate)) : [];
  }
  const wanted = trigger.query.toLowerCase();
  const matching = <Item,>(items: readonly Item[], name: (item: Item) => string) =>
    items
      .filter((item) => name(item).toLowerCase().includes(wanted))
      .sort((a, b) => Number(!name(a).toLowerCase().startsWith(wanted)) - Number(!name(b).toLowerCase().startsWith(wanted)));
  const runSummon = (view: EditorView, text: string, onSummon: (blockId: string, at: unknown) => void) => {
    const { from } = liveTriggerRange(view, trigger);
    const blockId = pageDocBlockAt(view.state.doc, from);
    insertReference(trigger, text)(view.state, view.dispatch, view);
    onSummon(blockId, sharedPosition(view.state, fragment, from));
  };
  const instances = matching(completion.instances, (i) => i.name)
    .sort((a, b) => Number(a.status === "busy") - Number(b.status === "busy"))
    .map((instance): MenuItem => ({
      key: `instance:${instance.conversationId}:${instance.name}`,
      label: instance.name,
      hint: `# ${instance.conversation}`,
      ...(instance.status === "busy" ? { note: "Busy" } : {}),
      icon: menuFace({ kind: "agent", name: instance.name, harness: instance.harness }, instance.status),
      run: (view) => runSummon(view, instanceMention(instance), (blockId, at) => completion.summonInstance(instance, blockId, at)),
    }));
  const agentRows: MenuItem[] = [
    ...instances,
    ...matching(completion.agents, (agent) => agent.harness).map((agent): MenuItem => ({
      key: agent.harness,
      label: agent.harness,
      hint: completion.instances.length ? "New Instance" : "Agent",
      icon: menuFace({ kind: "agent", name: agent.harness, harness: agent.harness }),
      run: (view) => runSummon(view, `@${agent.harness}`, (blockId, at) => completion.summonAgent(agent.harness, blockId, at)),
    })),
  ];
  const seenKeys = new Set(agentRows.map((item) => item.label.toLowerCase()));
  if (completion.agents.length > 0 && "auto".includes(wanted) && !seenKeys.has("auto")) {
    agentRows.push({
      key: "agent:auto",
      label: "auto",
      hint: "Auto route",
      icon: menuFace({ kind: "agent", name: "auto" }),
      run: (view) => runSummon(view, "@auto", (blockId, at) => completion.summonAgent("auto", blockId, at)),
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
        key: `user:${member.userId}`,
        label,
        hint: "Member",
        icon: menuFace({ kind: "user", id: member.userId, name: label }),
        run: (view) => { insertReference(trigger, `@${handle}`)(view.state, view.dispatch, view); },
      };
    });
  const appRows: MenuItem[] = wanted.length > 0
    ? matching(APP_CONNECTORS, (app) => `${app.id} ${app.name}`).slice(0, 4).map((app): MenuItem => ({
        key: `app:${app.id}`,
        label: app.id,
        hint: app.name,
        icon: <PlugZap className="size-4 text-muted-foreground" />,
        run: (view) => { insertReference(trigger, `@${app.id}`)(view.state, view.dispatch, view); },
      }))
    : [];
  return [...agentRows, ...humanRows, ...appRows];
}

const MENU_LABELS: Record<PageTrigger["kind"], string> = {
  insert: "Insert",
  page: "Pages",
  channel: "Channels",
  agent: "Agents",
};

const triggerKey = (trigger: PageTrigger | null): string =>
  trigger ? `${trigger.kind}:${trigger.from}:${trigger.query}:${trigger.kind === "page" ? trigger.section ?? "" : ""}` : "";

const NO_PAGE_WORKSPACES: SerializedWorkspace[] = [];

export type PageEditorSession = Pick<
  PageLiveSession,
  "doc" | "awareness" | "fragment" | "synced" | "on" | "bindComposingGate" | "flushComposingUpdates"
> & Partial<Pick<PageLiveSession, "bindInboundDeferGate" | "flushDeferredInbound" | "currentDocEpoch" | "pageId">>;

export interface PageEditorProps {
  session: PageEditorSession;
  blame?: PageBlameSource;
  placeholder?: string;
  canEdit: boolean;
  visible?: boolean;
  pendingCaret?: { readonly left: number; readonly top: number; readonly seq: number } | null;
  onPendingCaretApplied?: (seq: number) => void;
  onBlockChange?: (blockId: string) => void;
  onBlocks?: (blocks: PageDocBlock[]) => void;
  actions?: PageSectionActions;
  follow?: {
    blockId: string;
    seq: number;
    align?: "center" | "start";
    focusTexts?: readonly string[];
    behavior?: "instant" | "smooth";
    highlight?: boolean;
  } | null;
  onFollowApplied?: (seq: number) => void;
  writeOn?: number;
  onOpenConversation?: (conversationId: string) => void;
  discussions?: Discussion[];
  programs?: Map<string, PageProgramStatus>;
  onProgramsPresent?: (present: boolean) => void;
  onAnswerOpenCard?: AnswerPageProgramCard;
  focusedConversationId?: string | null;
  readCard?: ReadCard | null;
  onFocusConversation?: (conversationId: string | null) => void;
  inlineComments?: PageInlineCommentHandlers;
  onAnchorOffsets?: (offsets: Map<string, number>) => void;
  cursorPresence?: CursorPresence;
  cursorFace?: (state: object) => FaceOf | null;
  onReady?: () => void;
  suggestions?: readonly PageSuggestion[] | null;
  onSuggestions?: (report: SuggestionsReport) => void;
  suggestionControl?: MutableRefObject<SuggestionControl | null>;
  recentDiffBaseline?: string | null;
  recentDiffInitialIndex?: number;
  recentDiffSkipInitialScroll?: boolean;
  onRecentDiff?: (report: RecentDiffReport) => void;
  recentDiffControl?: MutableRefObject<RecentDiffControl | null>;
  onChanges?: (changes: PageSessionChanges | null) => void;
  readGitHubFile?: ReadGitHubFile;
  references?: PageReferenceTargets;
  completion?: PageCompletion;
  summons?: PageSummons;
  mediaUrl?: PageMediaUrl;
  uploadMedia?: UploadPageMedia;
  insertMediaRef?: MutableRefObject<(() => void) | null>;
  renameTitleRef?: MutableRefObject<((title: string) => void) | null>;
  onAgentCursorClick?: (info: { readonly clientId: number; readonly point: { readonly x: number; readonly y: number } }) => void;
  onOpenInternalLink?: (href: string) => boolean;
}

export function PageEditor(props: PageEditorProps) {
  const {
    session,
    canEdit,
    visible = true,
    pendingCaret = null,
    onPendingCaretApplied,
    actions,
    follow,
    onFollowApplied,
    writeOn,
    discussions,
    programs,
    focusedConversationId = null,
    readCard = null,
    onFocusConversation,
    inlineComments,
    cursorPresence,
    cursorFace,
    suggestions = null,
    suggestionControl,
    recentDiffBaseline = null,
    recentDiffInitialIndex = 0,
    recentDiffSkipInitialScroll = false,
    recentDiffControl,
    references,
    completion,
    placeholder,
    uploadMedia,
    insertMediaRef,
    renameTitleRef,
    blame,
    summons,
  } = props;

  const frame = useRef<HTMLDivElement | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<EditorView | null>(null);
  const documentSessionPool = useDocumentSessionPool();
  const localCursorSyncRef = useRef<(() => void) | null>(null);
  const spaceId = useContext(FaceSpaceContext);
  const authToken = useAuthToken();
  const readerLocale = useReaderLocale();

  const live = {
    props,
    visible,
    spaceId,
    token: authToken,
    readerLocale,
    parseRecentDiffDoc: (source: string) =>
      documentSessionPool?.pool.getOrParseDoc(source, markdownToPageDoc) ?? markdownToPageDoc(source),
    recentDiffInit: {
      baseline: recentDiffBaseline,
      initialCurrent: recentDiffInitialIndex,
      skipInitialScroll: recentDiffSkipInitialScroll,
    },
  };
  const liveRef = useRef(live);
  liveRef.current = live;

  const cursorFaceUnsubsRef = useRef<Map<string, () => void>>(new Map());
  useEffect(() => () => {
    for (const unsub of cursorFaceUnsubsRef.current.values()) unsub();
    cursorFaceUnsubsRef.current.clear();
  }, []);

  const cursorAppearanceRef = useRef<CursorAppearanceResolver>((state) => {
    const rawUser = (state as { user?: { id?: string; name?: string; kind?: string; harness?: string | null } }).user;
    const face = liveRef.current.props.cursorFace?.(state)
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
      const { spaceId: currentSpaceId, token } = liveRef.current;
      if (currentSpaceId && token) {
        faceDirectory.want(key, currentSpaceId, token);
        if (!cursorFaceUnsubsRef.current.has(key)) {
          cursorFaceUnsubsRef.current.set(key, faceDirectory.subscribeKey(key, () => {
            const current = view.current;
            if (current && !current.isDestroyed) current.dispatch(current.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
          }));
        }
      }
      return { face, imageUrl: entry?.imageUrl ?? null };
    }
    return { face, imageUrl: null };
  });

  const [drawn, setDrawn] = useState<{ view: EditorView; doc: DocNode } | null>(null);
  const editable = useRef(canEdit);
  const imeGuardRef = useRef<DocumentImeGuard | null>(null);
  const lastAppliedEditableRef = useRef<boolean | null>(null);
  const pendingEditableSyncRef = useRef<boolean | null>(null);

  useEffect(() => {
    view.current?.dispatch(view.current.state.tr.setMeta("placeholder", placeholder));
  }, [placeholder]);

  const summonAt = (state: EditorState, from: number, to: number) => {
    const summon = liveRef.current.props.summons?.list.find((item) => {
      const at = anchorPosition(state, session.fragment, item.at);
      return at !== null && at >= from && at < to;
    });
    return summon ? {
      key: `summon:${summon.id}`,
      destroy: (element: HTMLElement) => summonChips.get(element)?.(),
      draw: () => {
        const element = document.createElement("span");
        element.className = "page-mention-summon";
        element.contentEditable = "false";
        element.addEventListener("mousedown", (event) => event.preventDefault());
        summonChips.set(element, mountSummonChip(element, summon.id));
        return element;
      },
    } : null;
  };
  const referenceTargets = useRef(references && { ...references, summonAt });
  referenceTargets.current = references && { ...references, summonAt };

  const [localMedia] = useState(() => new Map<string, LocalMedia>());
  useEffect(() => () => {
    for (const local of localMedia.values()) URL.revokeObjectURL(local.url);
    localMedia.clear();
  }, [localMedia]);
  const [mediaFailure, setMediaFailure] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const pendingMediaInsertAtRef = useRef<PageMediaInsertAt>(null);
  const [mediaPickerOwnerId] = useState(() => `page-media:${crypto.randomUUID()}`);

  const deliverPickedMedia = useCallback((files: readonly File[], at: PageMediaInsertAt) => {
    const editor = view.current;
    if (!editor || editor.isDestroyed || !editable.current || files.length === 0) return;
    void insertPageMediaFiles(editor, files, at, {
      upload: () => liveRef.current.props.uploadMedia,
      local: localMedia,
      onFailure: setMediaFailure,
      reportUnsupported: true,
    }).catch(() => setMediaFailure("The file could not be read."));
  }, [localMedia]);

  const openMediaPicker = useCallback((mode: "caret" | "auto") => {
    const editor = view.current;
    if (!editor || editor.isDestroyed || !editable.current || !liveRef.current.props.uploadMedia) return;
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
        deliver: (files) => { if (files && files.length > 0) deliverPickedMedia(Array.from(files), targetAt); },
      });
      return;
    }
    pendingMediaInsertAtRef.current = targetAt;
    mediaInputRef.current?.click();
  }, [deliverPickedMedia, mediaPickerOwnerId, session.doc.guid]);

  const [commentDraft, setCommentDraftState] = useState<PageInlineCommentDraft | null>(null);
  const draftRef = useRef<PageInlineCommentDraft | null>(null);
  const nextDraftIdRef = useRef(0);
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

  const stashDraft = useCallback((draft: PageInlineCommentDraft, key: string, forcedId?: number) => {
    const draftId = forcedId ?? draft.draftId ?? ++nextDraftIdRef.current;
    latestDraftIdByAnchorRef.current.set(key, draftId);
    stashUnsentComment(unsent.current, {
      draftId,
      anchorKey: key,
      quote: draft.anchor.quote,
      text: draft.text,
    });
  }, []);

  const measureFrame = useRef(0);
  const lastOffsets = useRef("");
  const measure = useCallback(() => {
    if (!liveRef.current.props.onAnchorOffsets || measureFrame.current) return;
    measureFrame.current = requestAnimationFrame(() => {
      measureFrame.current = 0;
      const current = view.current;
      const onAnchorOffsets = liveRef.current.props.onAnchorOffsets;
      if (!current || !frame.current || !onAnchorOffsets) return;
      const offsets = anchorOffsets(current, session.fragment, frame.current, liveRef.current.props.discussions ?? [], session.awareness);
      const suggested = currentSuggestionTop(current);
      if (suggested !== null) offsets.set("suggestion", suggested - frame.current.getBoundingClientRect().top);
      const key = JSON.stringify([...offsets].map(([anchor, top]) => [anchor, Math.round(top)]));
      if (key !== lastOffsets.current) {
        lastOffsets.current = key;
        onAnchorOffsets(offsets);
      }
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
  const [selectionAiDraft, setSelectionAiDraft] = useState<PageSelectionAiDraft | null>(null);
  const [docAiEnabled, setDocAiEnabled] = useState(false);
  const [fileDraft, setFileDraft] = useState<string | null>(null);
  const [fileDraftError, setFileDraftError] = useState(false);

  const effectiveDocAiSpaceId = spaceId ?? completion?.spaceId ?? null;
  const effectiveDocAiToken = authToken || actions?.commentComposer?.token || "";
  useEffect(() => {
    if (!canEdit) setSelectionAiDraft(null);
  }, [canEdit]);
  useEffect(() => {
    if (!canEdit || !effectiveDocAiSpaceId || !effectiveDocAiToken) {
      setDocAiEnabled(false);
      return;
    }
    const controller = new AbortController();
    void checkSpaceDocAiEnabled(effectiveDocAiSpaceId, effectiveDocAiToken, controller.signal).then((enabled) => {
      if (!controller.signal.aborted) setDocAiEnabled(enabled);
    });
    return () => controller.abort();
  }, [canEdit, effectiveDocAiSpaceId, effectiveDocAiToken]);
  const menu = useRef({ trigger: null as PageTrigger | null, items: [] as MenuItem[], index: 0 });
  const [sectionsRead, setSectionsRead] = useState<ReadonlyMap<string, PageSections>>(() => new Map());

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
    const tr = current.state.tr.insertText(patch.insert, latest.blockStart + patch.start, latest.blockStart + patch.oldEnd);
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
      if (applyPageBlockDraft(next, nextCursor)) setBlockDraftText(next);
    },
    onSummonSelect: (next, summon) => {
      if (!applyPageBlockDraft(next)) return;
      setBlockDraftText(next);
      const current = view.current;
      if (!current || current.isDestroyed || !completion) return;
      const latest = activeTextblockSnapshot(current.state);
      const pos = latest ? Math.min(latest.blockStart + summon.start, current.state.doc.content.size) : current.state.selection.from;
      completion.summonAgent(summon.harness, pageDocBlockAt(current.state.doc, pos), sharedPosition(current.state, session.fragment, pos), {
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
      const sid = pageComposerContext?.space?.id;
      if (sid) pageComposerContext?.onOpenAppsForSpace?.(sid);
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

  const openComment = useCallback((current: EditorView, target: "selection" | "cell" | "shortcut") => {
    if (!liveRef.current.props.actions?.comment) return false;
    const { selection } = current.state;
    if (target === "cell" && !commentableTableCell(selection)) return false;
    const selected = target === "cell" ? null : selectionAnchor(current.state, session.fragment);
    const anchor = selected ?? (target !== "selection" ? caretBlockAnchor(current.state, session.fragment) : null);
    if (!anchor) return false;
    const blockId = pageDocBlockAt(current.state.doc, selected ? selection.from : selection.$from.start());
    const anchorKey = commentAnchorKey(blockId, anchor);
    const prevDraft = draftRef.current;
    if (prevDraft?.text.trim()) {
      const prevKey = commentAnchorKey(prevDraft.blockId, prevDraft.anchor);
      if (prevKey !== anchorKey) stashDraft(prevDraft, prevKey);
    }
    const restored = unsent.current.get(anchorKey) ?? null;
    const draftId = restored ? restored.draftId : ++nextDraftIdRef.current;
    latestDraftIdByAnchorRef.current.set(anchorKey, draftId);
    setCommentDraft({ draftId, blockId, anchor, text: restored?.text ?? "" });
    return true;
  }, [session, setCommentDraft, stashDraft]);

  const closeComment = useCallback(({ collapse = false, away = false } = {}) => {
    const draft = draftRef.current;
    if (!draft) return;
    const draftAnchorKey = commentAnchorKey(draft.blockId, draft.anchor);
    if (!collapse && draft.text.trim()) {
      stashDraft(draft, draftAnchorKey);
    } else {
      if (!collapse) latestDraftIdByAnchorRef.current.set(draftAnchorKey, ++nextDraftIdRef.current);
      const existing = unsent.current.get(draftAnchorKey);
      if (existing && (!collapse || existing.draftId === draft.draftId)) unsent.current.delete(draftAnchorKey);
    }
    setCommentDraft(null);
    const current = view.current;
    if (!current || current.isDestroyed) return;
    if (collapse || away) {
      current.dispatch(current.state.tr.setSelection(TextSelection.create(current.state.doc, current.state.selection.to)));
    }
    if (!away) current.focus();
  }, [setCommentDraft, stashDraft]);

  const handleDraftText = useCallback((text: string) => {
    const draft = draftRef.current;
    if (!draft || text === draft.text) return;
    const nextDraftId = ++nextDraftIdRef.current;
    latestDraftIdByAnchorRef.current.set(commentAnchorKey(draft.blockId, draft.anchor), nextDraftId);
    setCommentDraft({ ...draft, draftId: nextDraftId, text });
  }, [setCommentDraft]);

  const handleDraftSend = useCallback((comment: PageCommentText) => {
    const sentDraft = draftRef.current;
    const submit = liveRef.current.props.actions?.comment;
    const state = view.current?.state;
    if (!sentDraft || !submit || !state) return;
    const sentId = sentDraft.draftId ?? ++nextDraftIdRef.current;
    const normalizedSentDraft = sentDraft.draftId === sentId ? sentDraft : { ...sentDraft, draftId: sentId };
    const sentAnchorKey = commentAnchorKey(normalizedSentDraft.blockId, normalizedSentDraft.anchor);
    if (!latestDraftIdByAnchorRef.current.has(sentAnchorKey)) latestDraftIdByAnchorRef.current.set(sentAnchorKey, sentId);
    if (sendingDraftIdsRef.current.has(sentId)) return;
    const from = anchorPosition(state, session.fragment, sentDraft.anchor.from);
    const to = anchorPosition(state, session.fragment, sentDraft.anchor.to);
    const live = from !== null && to !== null && from < to ? rangeAnchor(state, session.fragment, from, to) : null;
    sendingDraftIdsRef.current.add(sentId);
    const submitPromise = live
      ? passageBasis(state.doc).then((basis) => submit(pageDocBlockAt(state.doc, from!), { ...live, basis }, comment))
      : Promise.resolve().then(() => submit(
          from !== null ? pageDocBlockAt(state.doc, from) : sentDraft.blockId,
          { quote: sentDraft.anchor.quote, from: {}, to: {}, passage: { kind: "detached" } },
          comment,
        ));
    void submitPromise.then(
      () => {
        sendingDraftIdsRef.current.delete(sentId);
        const decision = reconcileCommentDraftAfterSend(draftRef.current, normalizedSentDraft, unsent.current);
        if (decision.clearUnsent) unsent.current.delete(decision.sentAnchorKey);
        if (decision.closeCurrentDraft) closeComment({ collapse: true });
      },
      () => {
        sendingDraftIdsRef.current.delete(sentId);
        const failureDecision = shouldRestoreCommentDraftAfterFailure(
          draftRef.current,
          normalizedSentDraft,
          unsent.current,
          latestDraftIdByAnchorRef.current,
        );
        if (failureDecision.restoreToUnsent) stashDraft(normalizedSentDraft, failureDecision.sentAnchorKey, sentId);
      },
    );
  }, [closeComment, session, stashDraft]);

  const localCursorIdentity = useMemo(() => {
    const localUser = session.awareness.getLocalState()?.user as {
      id?: string;
      name?: string;
      color?: string
    } | undefined;
    const label = localUser?.name?.trim() || "You";
    const userId = localUser?.id?.trim() || label;
    return {
      label,
      color: localUser?.color?.trim() || resolveWorkingCursorColor({ kind: "user", id: userId, name: label }),
      face: { kind: "user" as const, id: userId, name: label },
    };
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
    cursorPresence: () => liveRef.current.props.cursorPresence ?? (() => "active"),
    cursorAppearance: () => cursorAppearanceRef.current,
    handlers: inlineComments,
    draft: commentDraft,
    focusedConversationId,
    onFocusConversation,
    onDraftText: handleDraftText,
    onDraftSend: handleDraftSend,
    onDraftClose: useCallback((away?: boolean) => closeComment({ away }), [closeComment]),
  });
  const inlineCommentDecorationsRef = useRef(inlineCommentState.getDecorations);
  inlineCommentDecorationsRef.current = inlineCommentState.getDecorations;
  const openCommentIdsRef = useRef(inlineCommentState.openCommentIds);
  openCommentIdsRef.current = inlineCommentState.openCommentIds;

  useEffect(() => {
    const current = view.current;
    if (current && !current.isDestroyed) current.dispatch(current.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
  }, [inlineCommentState.openCommentIds, cursorPresence, cursorFace, readerLocale]);

  useLayoutEffect(() => {
    if (!host.current) return;
    const PAGE_DEFERRABLE_IME_KEYS: readonly unknown[] = [
      yCursorPluginKey, discussionsKey, pageInlineCommentsKey, programsKey,
      referencesKey, remoteChangesKey, suggestionsKey, recentDiffKey, syntaxKey, "placeholder",
    ];
    let editorRef: EditorView | null = null;
    let tcbDomEnvelope: DomEnvelopeController | null = null;
    const syncAfterIme = (activeView: EditorView) => {
      if (!activeView.isDestroyed) {
        delete activeView.dom.dataset.composing;
        if (pendingEditableSyncRef.current !== null) {
          const nextEditable = pendingEditableSyncRef.current;
          pendingEditableSyncRef.current = null;
          if (lastAppliedEditableRef.current !== nextEditable) {
            editable.current = nextEditable;
            lastAppliedEditableRef.current = nextEditable;
            activeView.setProps({ editable: () => nextEditable });
            activeView.dom.dataset.editable = nextEditable ? "true" : "false";
          }
        }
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
        if (line && editorRef.dom.contains(line)) editorRef.dom.dataset.composing = "";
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

    const handleKeyDown = (keyView: EditorView, event: KeyboardEvent) => {
      if (imeGuard.isBusy(keyView)) return false;
      if (event.code === "KeyM" && event.altKey && (event.metaKey || event.ctrlKey) && openComment(keyView, "shortcut")) return true;
      const activeTrigger = menu.current.trigger;
      if (!activeTrigger && pageComposerCompletionRef.current.isCompletionOpen) {
        if (pageComposerCompletionRef.current.handleCompletionKeyDown(keyEvent(event))) return true;
      }
      if (!activeTrigger && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey
        && suggestionsKey.getState(keyView.state)?.hunks.length) {
        if (event.key === "Tab") return takeSuggestion(keyView);
        if (event.key === "Escape") return leaveSuggestion(keyView);
      }
      const items = menu.current.items;
      if (!activeTrigger || !items.length) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const next = (menu.current.index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        menu.current.index = next;
        setMenuIndex(next);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        items[Math.min(menu.current.index, items.length - 1)]!.run(keyView);
        keyView.focus();
        return true;
      }
      if (event.key === "Escape") {
        keyView.dispatch(keyView.state.tr.setMeta(triggersKey, "close"));
        return true;
      }
      return false;
    };

    let lastBlocks = "";
    const readBlocks = (current: EditorView) => {
      const blocks = pageDocBlocks(current.state.doc);
      const key = blocks.map((block) => `${block.id}\u0000${block.depth}\u0000${block.title}`).join("\u0001");
      if (key !== lastBlocks) {
        lastBlocks = key;
        liveRef.current.props.onBlocks?.(blocks);
      }
    };

    const hostEl = host.current;
    let mountedEditorDom: HTMLElement | null = null;
    const editor = new EditorView((dom) => { mountedEditorDom = dom; }, {
      state: EditorState.create({
        schema: pageSchema,
        plugins: [
          ...editorPlugins({
            fragment: session.fragment,
            awareness: session.awareness,
            session,
            handleKeyDown,
            isImeBusy: imeGuard.isBusy,
            onChanges: (changes) => liveRef.current.props.onChanges?.(changes),
            placeholder: () => liveRef.current.props.placeholder,
            onBlockChange: (blockId) => liveRef.current.props.onBlockChange?.(blockId),
            openConversation: (conversationId) => liveRef.current.props.onOpenConversation?.(conversationId),
            onProgramsPresent: (present) => liveRef.current.props.onProgramsPresent?.(present),
            onAnswerOpenCard: (input) => liveRef.current.props.onAnswerOpenCard?.(input) ?? Promise.resolve(undefined),
            focusConversation: (conversationId) => liveRef.current.props.onFocusConversation?.(conversationId),
            cursorPresence: () => liveRef.current.props.cursorPresence ?? (() => "active"),
            cursorAppearance: () => cursorAppearanceRef.current,
            cursorLocale: () => liveRef.current.readerLocale,
            readGitHubFile: () => liveRef.current.props.readGitHubFile,
            references: () => referenceTargets.current,
            uploadMedia: () => liveRef.current.props.uploadMedia,
            localMedia,
            onMediaFailure: setMediaFailure,
            openCommentIds: () => openCommentIdsRef.current,
            extraPlugins: [pageInlineCommentsPlugin(() => inlineCommentDecorationsRef.current)],
          }),
          pageSuggestions(() => liveRef.current.props.onSuggestions),
          pageRecentDiff(() => liveRef.current.props.onRecentDiff, {
            parseDoc: () => liveRef.current.parseRecentDiffDoc,
            isVisible: () => liveRef.current.visible,
          }),
        ],
      }),
      nodeViews: nodeViews(() => liveRef.current.props.mediaUrl
        ? { url: liveRef.current.props.mediaUrl, local: (file) => localMedia.get(file) }
        : undefined),
      editable: () => editable.current,
      attributes: { class: "page-document", spellcheck: "true", "data-editable": editable.current ? "true" : "false" },
      dispatchTransaction(this: EditorView, tr) {
        if (this.isDestroyed || imeGuard.deferTransaction(tr, this, PAGE_DEFERRABLE_IME_KEYS)) return;
        const applied = applyDocumentTransaction(this, tr);
        if (!applied) return;
        if (applied.docChanged || applied.selectionSet || applied.transactions.some((a) => a.getMeta(pageMediaOwnKey) !== undefined)) {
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
          blockSnap && (nextBlockText.lastIndexOf("@", blockSnap.start) !== -1 || nextBlockText.lastIndexOf("＠", blockSnap.start) !== -1),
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
        const needsReposition = !next.empty || Boolean(next.trigger) || (next.inTable && applied.docChanged);
        if ((needsReposition && (applied.docChanged || applied.selectionSet || applied.storedMarksSet)) || !sameValue(shownToolbar.current, next)) {
          showToolbar(next);
        }
        if (applied.docChanged || applied.transactions.some((a) => a.getMeta(discussionsKey) !== undefined || a.getMeta(suggestionsKey) !== undefined)) {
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
        focus: (focused) => {
          recommitFocusedSelection(focused.dom);
          showToolbar(readToolbar(focused, imeGuard.isBusy(focused), linkDraftRef.current !== null));
          return false;
        },
        blur: (blurred, event) => {
          const nextFocus = event.relatedTarget as Node | null;
          if (nextFocus && frame.current?.contains(nextFocus) && !isNodeInsideForeignEditorUi(blurred.dom, nextFocus)) {
            return false;
          }
          imeGuard.settleNow(blurred);
          imeGuard.releaseInputProtection(blurred);
          showToolbar(readToolbar(blurred, imeGuard.isBusy(blurred), linkDraftRef.current !== null));
          return false;
        },
        click: (current, event) => {
          const agentCursor = (event.target as HTMLElement | null)?.closest<HTMLElement>(".ProseMirror-yjs-cursor[data-agent]");
          if (agentCursor && liveRef.current.props.onAgentCursorClick) {
            const clientId = Number(agentCursor.dataset.client);
            if (Number.isFinite(clientId)) {
              event.preventDefault();
              event.stopPropagation();
              const rect = (agentCursor.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-label") ?? agentCursor).getBoundingClientRect();
              liveRef.current.props.onAgentCursorClick({ clientId, point: { x: rect.left, y: rect.bottom } });
              return true;
            }
          }
          if (!isTargetOwnedByEditorDom(current.dom, event.target)) return false;
          const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
          if (!anchor) return false;
          event.preventDefault();
          if (event.button !== 0 || !current.dom.ownerDocument.getSelection()?.isCollapsed) return true;
          const pageFile = resolvePageFileDownloadHref(anchor.getAttribute("href") ?? "", liveRef.current.props.mediaUrl, anchor.textContent);
          if (pageFile) {
            const dl = current.dom.ownerDocument.createElement("a");
            dl.href = pageFile.href;
            dl.download = pageFile.filename;
            dl.rel = "noreferrer";
            dl.style.display = "none";
            current.dom.ownerDocument.body.appendChild(dl);
            dl.click();
            dl.remove();
            return true;
          }
          if (current.editable && !isDirectOpenDocumentLink(anchor) && !activatesDocumentLink(event)) return true;
          if (!isOpenableDocumentLinkProtocol(anchor.protocol)) return true;
          const targetHref = resolveDocumentLinkHref(anchor);
          if (liveRef.current.props.onOpenInternalLink?.(targetHref)) return true;
          if (isExternalDocumentLinkProtocol(anchor.protocol)) {
            window.open(anchor.href, "_blank", "noopener,noreferrer");
          }
          return true;
        },
      },
    });
    if (mountedEditorDom) hostEl.appendChild(mountedEditorDom);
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
        if (!editor.isDestroyed) (dir === "undo" ? yUndo : yRedo)(editor.state);
      },
      reconcileDomFromAuthoritative: () => {
        if (!editor.isDestroyed) editor.updateState(editor.state);
      },
      onNativeImeCommit: () => {
        if (!editor.isDestroyed && !editor.composing && !imeGuard.isComposing()) session.flushComposingUpdates();
      },
    });
    lastAppliedEditableRef.current = editable.current;
    pendingEditableSyncRef.current = null;
    pageFieldRef.current = createTextblockCompletionField({
      view: editor,
      isDisabled: () => !editable.current,
      onValueSet: (next) => applyPageBlockDraft(next),
      onSelectionSync: (field) => pageComposerCompletionRef.current.syncCursor(field),
    });
    setDrawn({ view: editor, doc: editor.state.doc });
    showToolbar(readToolbar(editor, imeGuard.isBusy(editor)));
    readBlocks(editor);
    const resized = new ResizeObserver(() => measure());
    resized.observe(editor.dom);
    const measureOnRemoteAwareness = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
      if (
        changes.added.some((id) => id !== session.doc.clientID)
        || changes.updated.some((id) => id !== session.doc.clientID)
        || changes.removed.some((id) => id !== session.doc.clientID)
      ) {
        measure();
      }
    };
    session.awareness.on("change", measureOnRemoteAwareness);
    measure();
    if (liveRef.current.recentDiffInit.baseline !== null) {
      prevRecentDiffEmptyRef.current = false;
      showRecentDiff(editor, liveRef.current.recentDiffInit.baseline, {
        initialCurrent: liveRef.current.recentDiffInit.initialCurrent,
        skipInitialScroll: liveRef.current.recentDiffInit.skipInitialScroll,
      });
    }
    liveRef.current.props.onReady?.();
    return () => {
      if (!(editor.hasFocus() && (imeGuard.isComposing() || editor.composing))) flushViewDomObserver(editor);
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
      if (editor.dom.parentNode === hostEl) hostEl.removeChild(editor.dom);
      editorRef = null;
      pageFieldRef.current = null;
      view.current = null;
      setDrawn(null);
    };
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
          const tr = first?.type === pageSchema.nodes.heading && first.attrs.level === 1
            ? current.state.tr.replaceWith(1, 1 + first.content.size, titleNode)
            : current.state.tr.insert(0, pageSchema.nodes.heading.create({ level: 1 }, titleNode));
          current.dispatch(sealDocumentCommand(tr));
        }
      : null;
    return () => { renameTitleRef.current = null; };
  }, [canEdit, renameTitleRef]);

  const appliedFollowSeqRef = useRef(0);
  useLayoutEffect(() => {
    if (!follow || !visible || appliedFollowSeqRef.current === follow.seq) return;
    const current = view.current;
    if (!current || current.isDestroyed) return;
    if (scrollToSection(current, follow.blockId, follow.align ?? "center", {
      focusTexts: follow.focusTexts,
      behavior: follow.behavior ?? "smooth",
      highlight: follow.highlight,
    })) {
      appliedFollowSeqRef.current = follow.seq;
      liveRef.current.props.onFollowApplied?.(follow.seq);
    }
  }, [follow, visible, drawn, onFollowApplied]);

  useEffect(() => {
    const current = view.current;
    if (!current || !writeOn) return;
    current.dispatch(current.state.tr.setSelection(Selection.atEnd(current.state.doc)).scrollIntoView());
    current.focus();
  }, [writeOn]);

  const appliedPendingCaretSeqRef = useRef(0);
  useEffect(() => {
    if (!pendingCaret || !visible || !canEdit || appliedPendingCaretSeqRef.current === pendingCaret.seq) return;
    const current = view.current;
    if (!current || current.isDestroyed) return;
    appliedPendingCaretSeqRef.current = pendingCaret.seq;
    const coords = current.posAtCoords({ left: pendingCaret.left, top: pendingCaret.top });
    const targetSelection = coords
      ? TextSelection.near(current.state.doc.resolve(Math.max(0, Math.min(coords.pos, current.state.doc.content.size))))
      : Selection.atEnd(current.state.doc);
    current.dispatch(current.state.tr.setSelection(targetSelection));
    current.focus();
    localCursorSyncRef.current?.();
    liveRef.current.props.onPendingCaretApplied?.(pendingCaret.seq);
  }, [pendingCaret, visible, canEdit, drawn, onPendingCaretApplied]);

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

  const prevRecentDiffEmptyRef = useRef(true);
  useLayoutEffect(() => {
    const current = view.current;
    if (!current || current.isDestroyed || (recentDiffBaseline === null && prevRecentDiffEmptyRef.current)) return;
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
    if (state?.ready) liveRef.current.props.onRecentDiff?.({
      count: state.hunks.length,
      current: state.current,
      ready: true,
    });
    if (recentDiffScrolledVisibleRef.current !== recentDiffBaseline && ensureRecentDiffScrolled(current, recentDiffSkipInitialScroll)) {
      recentDiffScrolledVisibleRef.current = recentDiffBaseline;
    }
  }, [visible, recentDiffBaseline, recentDiffSkipInitialScroll, drawn]);

  useEffect(() => {
    if (!recentDiffControl) return;
    const handle: RecentDiffControl = { step: (by) => { if (view.current) stepRecentDiff(view.current, by); } };
    recentDiffControl.current = handle;
    return () => { if (recentDiffControl.current === handle) recentDiffControl.current = null; };
  }, [recentDiffControl, session]);

  const prevDiscussionsEmptyRef = useRef(true);
  useEffect(() => {
    if ((!discussions || discussions.length === 0) && prevDiscussionsEmptyRef.current) return;
    prevDiscussionsEmptyRef.current = !discussions || discussions.length === 0;
    if (view.current && discussions) view.current.dispatch(view.current.state.tr.setMeta(discussionsKey, { discussions }));
  }, [discussions]);

  const prevProgramsEmptyRef = useRef(true);
  useEffect(() => {
    if ((!programs || programs.size === 0) && prevProgramsEmptyRef.current) return;
    prevProgramsEmptyRef.current = !programs || programs.size === 0;
    if (view.current && programs) view.current.dispatch(view.current.state.tr.setMeta(programsKey, programs));
  }, [programs]);

  useEffect(() => {
    view.current?.dispatch(view.current.state.tr.setMeta(referencesKey, true));
  }, [references, summons?.list]);

  useEffect(() => {
    view.current?.dispatch(view.current.state.tr.setMeta(discussionsKey, {
      focused: focusedConversationId,
      read: readCard,
    }));
  }, [focusedConversationId, readCard]);

  useEffect(() => {
    if (!insertMediaRef) return;
    insertMediaRef.current = canEdit && uploadMedia ? () => openMediaPicker("auto") : null;
    return () => { insertMediaRef.current = null; };
  }, [canEdit, insertMediaRef, openMediaPicker, uploadMedia]);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const onEdit = (event: Event) => setLinkDraft((event as CustomEvent<{ href?: string }>).detail?.href ?? "");
    const onEmbed = () => {
      setFileDraft("");
      setFileDraftError(false);
    };
    const onInsertMedia = () => openMediaPicker("caret");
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
    return at ? {
      left: at.left - box.left,
      top: at.top - box.top,
      bottom: at.bottom - box.top,
      viewportTop: at.top,
    } : null;
  };
  const section = current ? pageDocBlockAt(current.state.doc, current.state.selection.from) : "";
  const selectionCaps = toolbar && current
    ? selectionToolbarCapabilities({
        hasNonEmptySelection: !toolbar.empty,
        hasFocus: toolbar.focused,
        isComposing: toolbar.composing,
        hasActiveDraft: Boolean(commentDraft) || linkDraft !== null || selectionAiDraft !== null,
        whollyInCodeBlock: toolbar.whollyInCodeBlock,
        hasInlineCodeMark: toolbar.hasInlineCodeMark,
        canEdit,
        canComment: Boolean(actions?.discuss || actions?.comment),
        quoteLen: toolbar.quote.length,
      })
    : null;
  const selectionMenu = selectionCaps?.showToolbar && current ? place(current.state.selection.from) : null;
  const tableAt = toolbar?.inTable && current ? measureTableToolbarPosition(current, frame.current, current.state.selection.$from) : null;
  const linkAtPos = linkDraft !== null && current ? place(current.state.selection.from) : null;
  const fileAtPos = fileDraft !== null && current ? place(current.state.selection.from) : null;
  const trigger = canEdit && !toolbar?.composing && toolbar?.trigger && toolbar.focused ? toolbar.trigger : null;
  const menuItems = trigger && current
    ? triggerItems(trigger, completion, sectionsRead, session.fragment, pageComposerContext?.space ?? null, Boolean(uploadMedia))
    : [];
  menu.current.items = menuItems;
  const menuAt = trigger && menuItems.length ? place(trigger.from) : null;
  const composerCompletionOpen = Boolean(canEdit && toolbar?.focused && !trigger && !commentDraft && !selectionAiDraft && pageComposerCompletion.isCompletionOpen);
  const [, setComposerPopoverTick] = useState(0);
  useEffect(() => {
    if (!composerCompletionOpen) return;
    return subscribeViewportReposition(() => setComposerPopoverTick((tick) => tick + 1));
  }, [composerCompletionOpen]);
  const composerCaretRect = composerCompletionOpen && current ? readCaretViewportRect(current) : null;
  const composerPopoverPos = composerCaretRect && typeof window !== "undefined"
    ? computeCaretPopoverPosition(composerCaretRect, { width: window.innerWidth, height: window.innerHeight })
    : null;
  const composerMenuAt = composerCompletionOpen && current && !composerPopoverPos ? place(current.state.selection.from) : null;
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
        <div
          className={fileAtPos ? "absolute z-30" : "mb-2"}
          style={fileAtPos ? {
            left: Math.max(0, fileAtPos.left - 8),
            top: fileAtPos.top - 6,
            transform: "translateY(-100%)",
          } : undefined}
        >
          <PaperPopover
            as="form"
            className="flex w-[min(32rem,80vw)] flex-col gap-1 p-2"
            data-testid="page-embed-github-file"
            onSubmit={(event) => {
              event.preventDefault();
              const command = embedGitHubFile(fileDraft);
              if (!command) {
                setFileDraftError(true);
                return;
              }
              run(command);
              setFileDraft(null);
            }}
          >
            <div className="flex items-center gap-2">
              <FileCode2 className="size-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={fileDraft}
                onChange={(event) => {
                  setFileDraft(event.target.value);
                  setFileDraftError(false);
                }}
                placeholder="Paste a link to a file on GitHub"
                aria-label="GitHub file link"
                className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                onKeyDown={(event) => { if (event.key === "Escape") {
                  setFileDraft(null);
                  view.current?.focus();
                } }}
              />
              <button type="submit" className="text-sm font-semibold">Embed</button>
            </div>
            {fileDraftError && (
              <p className="text-xs text-muted-foreground">Paste a file link, like https://github.com/owner/repo/blob/main/README.md</p>
            )}
          </PaperPopover>
        </div>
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
        typingStatusText={readerLocale === "zh" ? "正在改" : "Editing"}
        idleStatusText={readerLocale === "zh" ? "在看" : "Viewing"}
      />
      {selectionMenu && selectionCaps && toolbar && current && (
        <DocumentSelectionToolbar
          anchor={selectionMenu}
          testId="page-selection-menu"
          formatting={selectionCaps.showFormatting ? {
            marks: toolbar.marks,
            link: toolbar.link,
            onToggleMark: (mark: SelectionFormatMark) => run(toggleMark(pageSchema.marks[mark])),
            onOpenLink: () => setLinkDraft(toolbar.link ?? ""),
          } : null}
          secondaryAction={canEdit && docAiEnabled && effectiveDocAiSpaceId && effectiveDocAiToken && !toolbar.empty && toolbar.quote.length > 0
            ? {
              label: "AI",
              icon: <Sparkles aria-hidden="true" />,
              ariaLabel: readerLocale === "zh" ? "AI 划词编辑" : "Edit selection with AI",
              title: readerLocale === "zh" ? "AI 划词编辑（润色 / 扩写 / 总结 / 翻译）" : "Edit selection with AI",
              dataAction: "page-selection-ai",
              onClick: () => {
                const { from, to } = current.state.selection;
                const draft = captureSelectionAiDraft(current.state, from, to, selectionMenu, session.fragment);
                if (!draft) return;
                setLinkDraft(null);
                setSelectionAiDraft(draft);
              },
            }
            : null}
          primaryAction={selectionCaps.showComment
            ? (actions?.comment
                ? { label: "Comment", onClick: () => { openComment(current, "selection"); } }
                : actions?.discuss
                  ? {
                    label: "Discuss",
                    onClick: () => actions.discuss!(section, selectionAnchor(current.state, session.fragment) ?? undefined),
                  }
                  : null)
            : null}
          mobileQuote={toolbar.quote}
        />
      )}
      {selectionAiDraft && canEdit && effectiveDocAiSpaceId && effectiveDocAiToken && (
        <PageSelectionAiPopover
          draft={selectionAiDraft}
          editorFrameRef={frame}
          readSelectionViewportRect={() => {
            const editor = view.current;
            if (!editor || editor.isDestroyed) return null;
            const resolved = resolveSelectionAiTargetRange(editor.state, selectionAiDraft, session.fragment);
            const from = resolved?.from ?? Math.min(selectionAiDraft.from, editor.state.doc.content.size);
            const to = resolved?.to ?? Math.min(selectionAiDraft.to, editor.state.doc.content.size);
            const start = readEditorSelectionViewportCoords(editor, from);
            const end = readEditorSelectionViewportCoords(editor, to);
            if (!start && !end) return null;
            const top = start && end ? Math.min(start.top, end.top) : (start ?? end)!.top;
            const bottom = start && end ? Math.max(start.bottom, end.bottom) : (start ?? end)!.bottom;
            return { left: (start ?? end)!.left, top, bottom };
          }}
          spaceId={effectiveDocAiSpaceId}
          pageId={session.pageId ?? null}
          token={effectiveDocAiToken}
          onApply={(resultMarkdown, mode) => {
            const editor = view.current;
            if (!editor || editor.isDestroyed || !editable.current) return "selection_changed";
            const applied = applySelectionAiResult(editor.state, selectionAiDraft, resultMarkdown, mode, session.fragment);
            if (!applied.ok) return applied.reason;
            editor.dispatch(applied.tr);
            editor.focus();
            return "ok";
          }}
          onClose={() => {
            setSelectionAiDraft(null);
            view.current?.focus();
          }}
        />
      )}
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
          <PaperPopover
            role="listbox"
            aria-label={MENU_LABELS[trigger.kind]}
            data-testid={`page-${trigger.kind}-menu`}
            className="max-h-80"
          >
            {menuItems.map((item, index) => (
              <button
                key={item.key}
                type="button"
                role="option"
                aria-selected={index === menuIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { if (view.current) {
                  item.run(view.current);
                  view.current.focus();
                } }}
                onMouseEnter={() => {
                  menu.current.index = index;
                  setMenuIndex(index);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
              >
                {item.icon}
                <span className="min-w-0 flex-1 truncate">
                  {item.label}
                  {item.note && <span className="ml-1.5 text-xs text-muted-foreground">{item.note}</span>}
                </span>
                <span className="max-w-[45%] truncate text-xs text-muted-foreground">{item.hint}</span>
              </button>
            ))}
          </PaperPopover>
        </div>
      )}
    </div>
  );
}
