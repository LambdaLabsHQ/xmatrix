import { anchorPosition, sharedPosition } from "../document/document-relative-passage";
export { anchorPosition, sharedPosition };
import { sealDocumentCommand } from "../document/document-transaction";
import { createTcbInputGuardPlugin, createTcbTokenPinPlugin, sealKeymapCommands } from "../dashboard/tcb-editor-input-bridge";
import type { PageLinkAnchor } from "@xmatrix/protocol";
import {
  pageDocBlockAt, pageDocBlocks, pageSchema, markdownToPageDocSources, pageDocToMarkdown, sourceRangeOfPassage,
} from "@xmatrix/protocol/page-document";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { splitListItem } from "prosemirror-schema-list";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { createSharedYjsUndoManager } from "../document/yjs-undo-manager";
import { redo, undo, ySyncPluginKey, yUndoPlugin } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import {
  addColumnAfter,
  addRowAfter,
  blockKind,
  buildSharedFormattingBindings,
  buildSharedMarkdownPlugins,
  buildSharedYjsCursorPlugins,
  createSharedDocumentNodeViews,
  deleteColumn,
  deleteRow,
  deleteTable,
  documentRemoteChanges,
  hardBreakCommand,
  insertRule,
  insertTable,
  isInTable,
  linkAt,
  ListItemView,
  pasteLink,
  REMOTE_CHANGE_MS,
  setBlockKind,
  setLink,
  taskShortcut,
  yMapping,
  type BlockKind,
  type CursorAppearanceResolver,
  type CursorPresence,
} from "@/components/document/document-editor-plugins";
import { pageMermaidCodeBlockView } from "@/components/dashboard/live-block-node-views";
import type { SelectionFormatMark } from "@/components/ui/selection-toolbar-popover";
import { programChips, type AnswerPageProgramCard } from "./page-program-chips";
import { PageSessionChanges, type PageChangeItems, type PageChangeWriter } from "./page-session-changes";
import { type PageReferenceTargets } from "./page-reference-chips";
import { githubFileEmbeds, type ReadGitHubFile } from "./page-github-file-embeds";
import { imageView, pageMediaPaste, type LocalMedia, type PageMediaSource, type UploadPageMedia } from "./page-media";
import { syntaxPlugin } from "./page-editor-syntax";
import { pageTriggers } from "./page-triggers";
import { collectEditorHeadings, positionPageFocusElement, resolvePageFocusElement } from "./page-focus-target";

const NEW_PAGE_TITLE = "Untitled";
const PAGE_PLACEHOLDER = "Write the current state of this area…";
const TALK_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

export {
  addColumnAfter,
  addRowAfter,
  blockKind,
  deleteColumn,
  deleteRow,
  deleteTable,
  insertRule,
  insertTable,
  isInTable,
  linkAt,
  ListItemView,
  pasteLink,
  REMOTE_CHANGE_MS,
  setBlockKind,
  setLink,
  taskShortcut,
  type BlockKind,
  type CursorAppearanceResolver,
  type CursorPresence,
};

const { nodes } = pageSchema;

export interface PageWrites {
  readonly synced: boolean;
  on(listener: (notice: { type: string }) => void): () => void;
}

/** Ctrl+Z steps back through everyone's writes since the page opened, grouped per writer. */
export function pageUndo(
  fragment: Y.XmlFragment,
  session: PageWrites,
  awareness: Awareness,
  onChanges?: (changes: PageSessionChanges | null) => void,
): Plugin[] {
  const undoManager = createSharedYjsUndoManager(fragment);
  const opened = () => undoManager.addTrackedOrigin(session);
  const writerOf = (origin: unknown, insertions: PageChangeItems): PageChangeWriter | null => {
    if (origin !== session) {
      const user = awareness.getLocalState()?.user as { color?: string } | undefined;
      return { name: "You", color: user?.color ?? null, kind: "user", self: true };
    }
    for (const client of insertions.clients.keys()) {
      const user = awareness.getStates().get(client)?.user as { name?: string; color?: string; kind?: string } | undefined;
      if (user?.name) return { name: user.name, color: user.color ?? null, kind: user.kind === "agent" ? "agent" : "user", self: false };
    }
    return null;
  };
  let last: unknown = null;
  const writer = (tr: Y.Transaction) => {
    if (!undoManager.trackedOrigins.has(tr.origin)) return;
    if (tr.origin !== last) undoManager.stopCapturing();
    last = tr.origin;
  };
  return [
    yUndoPlugin({ undoManager }),
    new Plugin({
      view: () => {
        let stop = () => {};
        if (session.synced) opened();
        else stop = session.on((notice) => { if (notice.type === "synced") {
          opened();
          stop();
        } });
        fragment.doc!.on("beforeTransaction", writer);
        const changes = new PageSessionChanges(undoManager, writerOf);
        onChanges?.(changes);
        return {
          destroy: () => {
            stop();
            fragment.doc!.off("beforeTransaction", writer);
            changes.destroy();
            onChanges?.(null);
          },
        };
      },
    }),
  ];
}

const titleLineKey = new PluginKey<{
  readonly titleLine: boolean;
  readonly decorations: DecorationSet | null
}>("page-title-line");

const isRemoteTr = (tr: Transaction) =>
  Boolean((tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin);

function emptyPage(doc: DocNode): boolean {
  if (doc.childCount !== 1 || doc.firstChild!.content.size > 0) return false;
  const first = doc.firstChild!;
  return first.type === nodes.paragraph || (first.type === nodes.heading && first.attrs.level === 1);
}

function titleHeading(doc: DocNode): { node: DocNode; pos: number } | null {
  for (let index = 0, pos = 0; index < doc.childCount; pos += doc.child(index).nodeSize, index++) {
    const node = doc.child(index);
    if (node.type === nodes.heading && node.attrs.level === 1) return { node, pos };
  }
  return null;
}

function untitledWidget(view: EditorView): HTMLElement {
  const title = document.createElement("h1");
  title.className = "page-untitled";
  title.textContent = NEW_PAGE_TITLE;
  title.dataset.testid = "page-title";
  title.contentEditable = "false";
  title.addEventListener("mousedown", (event) => {
    if (!view.editable) return;
    event.preventDefault();
    const tr = view.state.tr.insert(0, nodes.heading.create({ level: 1 }));
    view.dispatch(sealDocumentCommand(tr.setSelection(TextSelection.create(tr.doc, 1)).scrollIntoView()));
    view.focus();
  });
  return title;
}

function buildPlaceholderDecorations(
  doc: DocNode,
  titleLine: boolean,
  asked: string | undefined,
): DecorationSet | null {
  if (asked !== undefined && emptyPage(doc)) {
    return DecorationSet.create(doc, [Decoration.node(0, doc.content.size, {
      class: "page-placeholder", "data-testid": "page-title", "data-placeholder": asked,
    })]);
  }
  if (titleLine && doc.childCount === 1 && doc.firstChild!.type === nodes.paragraph) {
    return DecorationSet.create(doc, [Decoration.node(0, doc.content.size, {
      nodeName: "h1", "data-testid": "page-title", "data-placeholder": NEW_PAGE_TITLE,
      class: doc.firstChild!.content.size ? "" : "page-placeholder",
    })]);
  }
  const title = titleHeading(doc);
  if (!title) {
    return DecorationSet.create(doc, [Decoration.widget(0, untitledWidget, {
      side: -1,
      key: "untitled",
      stopEvent: () => true,
    })]);
  }
  if (!title.node.content.size) {
    return DecorationSet.create(doc, [Decoration.node(title.pos, title.pos + title.node.nodeSize, {
      class: "page-placeholder", "data-testid": "page-title", "data-placeholder": NEW_PAGE_TITLE,
    })]);
  }
  if (doc.childCount !== 2 || doc.firstChild!.type !== nodes.heading || doc.lastChild!.type !== nodes.paragraph || doc.lastChild!.content.size) {
    return null;
  }
  return DecorationSet.create(doc, [Decoration.node(doc.content.size - doc.lastChild!.nodeSize, doc.content.size, {
    class: "page-placeholder", "data-placeholder": asked ?? PAGE_PLACEHOLDER,
  })]);
}

function placeholder(hint: () => string | undefined): Plugin {
  return new Plugin({
    key: titleLineKey,
    state: {
      init: (_config, state) => {
        const titleLine = emptyPage(state.doc);
        return { titleLine, decorations: buildPlaceholderDecorations(state.doc, titleLine, hint()) };
      },
      apply(tr, prev, _old, state) {
        if (!tr.docChanged && tr.getMeta("placeholder") === undefined) return prev;
        const titleLine = emptyPage(state.doc)
          ? true
          : prev.titleLine && state.doc.childCount === 1 && state.doc.firstChild!.type === nodes.paragraph && !(tr.docChanged && isRemoteTr(tr));
        return { titleLine, decorations: buildPlaceholderDecorations(state.doc, titleLine, hint()) };
      },
    },
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged && !isRemoteTr(tr))) return null;
      if (transactions.some((tr) => tr.getMeta("composition") !== undefined)) return null;
      const first = state.doc.firstChild!;
      if (!titleLineKey.getState(state)?.titleLine || state.doc.childCount !== 1 || first.type !== nodes.paragraph || !first.textContent.trim()) {
        return null;
      }
      return sealDocumentCommand(state.tr.setNodeMarkup(0, nodes.heading, { level: 1 }));
    },
    props: { decorations: (state) => titleLineKey.getState(state)?.decorations ?? null },
  });
}

export const IDLE_AFTER_MS = 10 * 60_000;

function presence(awareness: Awareness, onBlockChange?: (blockId: string) => void): Plugin {
  let lastBlock: string | null = null;
  let lastActivity: string | null = null;
  return new Plugin({
    view: () => {
      let away: number | undefined;
      const visibility = () => {
        window.clearTimeout(away);
        if (document.visibilityState === "hidden") {
          away = window.setTimeout(() => awareness.setLocalStateField("idle", true), IDLE_AFTER_MS);
        } else if (awareness.getLocalState()?.idle) {
          awareness.setLocalStateField("idle", false);
        }
      };
      document.addEventListener("visibilitychange", visibility);
      return {
        destroy: () => { document.removeEventListener("visibilitychange", visibility); window.clearTimeout(away); },
        update(view, previous) {
          const changed = !view.state.doc.eq(previous.doc);
          if (!changed && view.state.selection.eq(previous.selection)) return;
          const block = pageDocBlockAt(view.state.doc, view.state.selection.head);
          const activity = changed ? "editing" : "viewing";
          const hadComment = Boolean(awareness.getLocalState()?.commentId);
          if (block === lastBlock && activity === lastActivity && !hadComment) return;
          lastBlock = block;
          lastActivity = activity;
          if (hadComment) awareness.setLocalStateField("commentId", null);
          awareness.setLocalStateField("block", block);
          awareness.setLocalStateField("activity", activity);
          onBlockChange?.(block);
        },
      };
    },
  });
}

export interface Discussion { linkId: string; conversationId: string; name: string; from: unknown; to: unknown }
export interface ReadCard { conversationId: string; blockId: string }

export const discussionsKey = new PluginKey<{
  discussions: Discussion[];
  focused: string | null;
  read: ReadCard | null;
  decorations: DecorationSet;
}>("page-discussions");

function discussionDecorations(
  state: EditorState,
  fragment: Y.XmlFragment,
  discussions: Discussion[],
  focused: string | null,
  read: ReadCard | null,
  openConversation: (conversationId: string) => void,
): DecorationSet {
  const decorations: Decoration[] = [];
  let section = read?.blockId ?? "";
  let passage = false;
  for (const discussion of discussions) {
    const from = anchorPosition(state, fragment, discussion.from);
    const to = anchorPosition(state, fragment, discussion.to);
    const valid = from !== null && to !== null && to > from;
    if (read && discussion.conversationId === read.conversationId) {
      if (valid) passage = true;
      else if (from !== null) section = pageDocBlockAt(state.doc, from) || section;
    }
    if (!valid) continue;
    decorations.push(
      Decoration.inline(from, to, {
        class: discussion.conversationId === focused ? "page-discussion page-discussion-focus" : "page-discussion",
        "data-link": discussion.linkId,
        "data-conversation": discussion.conversationId,
      }),
      Decoration.widget(to, () => {
        const bubble = document.createElement("button");
        bubble.type = "button";
        bubble.className = "page-discussion-bubble";
        bubble.title = `Open the discussion ${discussion.name}`;
        bubble.setAttribute("aria-label", bubble.title);
        bubble.innerHTML = TALK_ICON_SVG;
        bubble.contentEditable = "false";
        bubble.dataset.link = discussion.linkId;
        bubble.addEventListener("mousedown", (event) => event.preventDefault());
        bubble.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          openConversation(discussion.conversationId);
        });
        return bubble;
      }, {
        side: 1,
        ignoreSelection: true,
        stopEvent: () => true,
        key: `discussion:${discussion.linkId}:${discussion.name}`,
      }),
    );
  }
  if (section && !passage) {
    const blocks = pageDocBlocks(state.doc);
    const at = blocks.findIndex((block) => block.id === section);
    if (at >= 0) {
      decorations.push(Decoration.inline(blocks[at]!.pos, blocks[at + 1]?.pos ?? state.doc.content.size, { class: "page-section-focus" }));
    }
  }
  return DecorationSet.create(state.doc, decorations);
}

function discussionOverlay(
  fragment: Y.XmlFragment,
  openConversation: (conversationId: string) => void,
  focusConversation: (conversationId: string) => void,
): Plugin {
  return new Plugin({
    key: discussionsKey,
    state: {
      init: (_config, state) => ({
        discussions: [] as Discussion[],
        focused: null as string | null,
        read: null as ReadCard | null,
        decorations: DecorationSet.create(state.doc, []),
      }),
      apply(tr, value, _old, state) {
        const meta = tr.getMeta(discussionsKey) as {
          discussions?: Discussion[];
          focused?: string | null;
          read?: ReadCard | null
        } | undefined;
        const discussions = meta?.discussions ?? value.discussions;
        const focused = meta && "focused" in meta ? meta.focused ?? null : value.focused;
        const read = meta && "read" in meta ? meta.read ?? null : value.read;
        if (discussions === value.discussions && focused === value.focused && read === value.read && !tr.docChanged) return value;
        return {
          discussions,
          focused,
          read,
          decorations: discussionDecorations(state, fragment, discussions, focused, read, openConversation),
        };
      },
    },
    props: {
      decorations: (state) => discussionsKey.getState(state)?.decorations,
      handleClick: (_view, _pos, event) => {
        const passage = (event.target as HTMLElement | null)?.closest<HTMLElement>(".page-discussion");
        if (passage?.dataset.conversation) focusConversation(passage.dataset.conversation);
        return false;
      },
    },
  });
}

export function anchorOffsets(
  view: EditorView,
  fragment: Y.XmlFragment,
  frame: HTMLElement,
  discussions: readonly Discussion[],
  awareness: Awareness,
): Map<string, number> {
  const origin = frame.getBoundingClientRect().top;
  const text = view.dom.getBoundingClientRect();
  const out = new Map<string, number>([["page", text.top - origin], ["end", text.bottom - origin]]);
  const recordPos = (key: string, pos: number, side?: number) => {
    try { out.set(key, view.coordsAtPos(pos, side).top - origin); } catch { /* mid-update */ }
  };
  for (const block of pageDocBlocks(view.state.doc)) {
    const dom = view.nodeDOM(block.pos);
    if (dom instanceof HTMLElement) out.set(`block:${block.id}`, dom.getBoundingClientRect().top - origin);
  }
  for (const discussion of discussions) {
    const from = anchorPosition(view.state, fragment, discussion.from);
    if (from !== null) recordPos(`text:${discussion.linkId}`, from);
  }
  for (const [clientId, state] of awareness.getStates()) {
    const head = (state as { cursor?: { head?: unknown } | null }).cursor?.head;
    if (clientId === awareness.clientID || !head) continue;
    const at = anchorPosition(view.state, fragment, head);
    if (at !== null) recordPos(`client:${clientId}`, at, view.state.doc.resolve(at).parentOffset > 0 ? -1 : 1);
  }
  return out;
}

export function selectionAnchor(state: EditorState, fragment: Y.XmlFragment): PageLinkAnchor | null {
  const { from, to, empty } = state.selection;
  return empty ? null : rangeAnchor(state, fragment, from, to);
}

export function caretBlockAnchor(state: EditorState, fragment: Y.XmlFragment): PageLinkAnchor | null {
  const { $from } = state.selection;
  return $from.parent.isTextblock ? rangeAnchor(state, fragment, $from.start(), $from.end()) : null;
}

export function rangeAnchor(
  state: EditorState,
  fragment: Y.XmlFragment,
  from: number,
  to: number,
): PageLinkAnchor | null {
  if (!yMapping(state)) return null;
  const quote = state.doc.textBetween(from, to, " ", " ").trim();
  if (!quote) return null;
  const range = sourceRangeOfPassage(markdownToPageDocSources(pageDocToMarkdown(state.doc)), from, to);
  return {
    passage: { kind: "tree", from, to },
    quote: quote.slice(0, 1000),
    from: sharedPosition(state, fragment, from),
    to: sharedPosition(state, fragment, to, true),
    ...(range ? { range } : {}),
  };
}

export function scrollToSection(
  view: EditorView,
  blockId: string,
  align: "center" | "start" = "center",
  options?: {
    readonly focusTexts?: readonly string[];
    readonly behavior?: "instant" | "smooth";
    readonly highlight?: boolean
  },
): boolean {
  const resolved = resolvePageFocusElement(view.dom, collectEditorHeadings(view), {
    blockId,
    focusTexts: options?.focusTexts,
  });
  const element = resolved?.element ?? (blockId ? null : view.nodeDOM(0) instanceof HTMLElement ? view.nodeDOM(0) as HTMLElement : null);
  if (!element) return false;
  positionPageFocusElement(element, element.closest<HTMLElement>(".app-page-article, .app-mobile-page-article"), {
    kind: resolved?.kind ?? "heading",
    align,
    behavior: options?.behavior ?? "smooth",
    highlight: options?.highlight,
  });
  return true;
}

export function edgeRoom(beside: "suggestion"): HTMLElement {
  const element = document.createElement("span");
  element.className = `page-edge-room is-${beside} max-md:w-10!`;
  element.contentEditable = "false";
  element.setAttribute("aria-hidden", "true");
  return element;
}

export function edgeRoomAt(doc: DocNode, from: number, to: number, beside: "suggestion"): Decoration[] {
  let first: number | null = null;
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) first ??= pos + 1;
    return first === null;
  });
  return first === null ? [] : [Decoration.widget(first, () => edgeRoom(beside), {
    side: -1, ignoreSelection: true, marks: [], key: `${beside}-room`,
  })];
}

export function editorPlugins(input: {
  fragment: Y.XmlFragment;
  awareness: Awareness;
  session: PageWrites;
  onChanges?: (changes: PageSessionChanges | null) => void;
  placeholder: () => string | undefined;
  onBlockChange?: (blockId: string) => void;
  isImeBusy?: (view?: EditorView | null) => boolean;
  handleKeyDown: (view: EditorView, event: KeyboardEvent) => boolean;
  openConversation: (conversationId: string) => void;
  onProgramsPresent: (present: boolean) => void;
  onAnswerOpenCard?: AnswerPageProgramCard;
  focusConversation: (conversationId: string) => void;
  cursorPresence: () => CursorPresence;
  cursorAppearance?: () => CursorAppearanceResolver | undefined;
  cursorLocale?: () => "en" | "zh";
  readGitHubFile: () => ReadGitHubFile | undefined;
  references: () => PageReferenceTargets | undefined;
  uploadMedia: () => UploadPageMedia | undefined;
  localMedia: Map<string, LocalMedia>;
  onMediaFailure: (message: string) => void;
  openCommentIds?: () => ReadonlySet<string>;
  extraPlugins?: readonly Plugin[];
}): Plugin[] {
  return [
    ...buildSharedYjsCursorPlugins(input.fragment, input.awareness, {
      cursorPresence: input.cursorPresence,
      cursorAppearance: input.cursorAppearance,
      cursorLocale: input.cursorLocale,
      openCommentIds: input.openCommentIds,
    }),
    ...pageUndo(input.fragment, input.session, input.awareness, input.onChanges),
    createTcbInputGuardPlugin({ onKeyDown: input.handleKeyDown, isBusy: input.isImeBusy }),
    createTcbTokenPinPlugin(),
    ...buildSharedMarkdownPlugins({
      references: input.references,
      preMarkdownPlugins: [pageTriggers(input.isImeBusy ? () => Boolean(input.isImeBusy?.()) : undefined)],
      postMarkdownPlugins: [
        syntaxPlugin(),
        pageMediaPaste({ upload: input.uploadMedia, local: input.localMedia, onFailure: input.onMediaFailure }),
      ],
      preBaseKeymapPlugins: [keymap(sealKeymapCommands(buildSharedFormattingBindings({
        "Mod-z": undo,
        "Shift-Mod-z": redo,
        "Mod-y": redo,
        "Mod-Enter": hardBreakCommand,
        Enter: splitListItem(nodes.list_item),
      })))],
    }),
    placeholder(input.placeholder),
    presence(input.awareness, input.onBlockChange),
    discussionOverlay(input.fragment, input.openConversation, input.focusConversation),
    ...(input.extraPlugins ?? []),
    documentRemoteChanges(input.fragment, input.awareness),
    programChips(input.openConversation, input.onProgramsPresent, input.onAnswerOpenCard, input.cursorLocale),
    githubFileEmbeds(input.readGitHubFile),
  ];
}

export function nodeViews(media: () => PageMediaSource | undefined) {
  return createSharedDocumentNodeViews({
    image: imageView(media),
    code_block: pageMermaidCodeBlockView(),
  });
}

export const EMPTY_SELECTION_FORMAT_MARKS: Record<SelectionFormatMark, boolean> = {
  strong: false,
  em: false,
  code: false,
  strike: false,
};

export function readEditorSelectionMarks(state: EditorState): Record<SelectionFormatMark, boolean> {
  const { from, to, empty } = state.selection;
  if (empty) return EMPTY_SELECTION_FORMAT_MARKS;
  const has = (mark: SelectionFormatMark) => state.doc.rangeHasMark(from, to, pageSchema.marks[mark]);
  return { strong: has("strong"), em: has("em"), code: has("code"), strike: has("strike") };
}

/** Shared ProseMirror selection context fed into Z3-proved `selectionToolbarCapabilities`. */
export function readEditorSelectionContext(state: EditorState): {
  readonly whollyInCodeBlock: boolean;
  readonly hasInlineCodeMark: boolean;
  readonly quote: string;
} {
  const { from, to, $from, $to, empty } = state.selection;
  const codeMark = pageSchema.marks.code;
  return {
    whollyInCodeBlock: Boolean($from.parent.type.spec.code && $to.parent.type.spec.code),
    hasInlineCodeMark: Boolean(
      codeMark && (state.doc.rangeHasMark(from, to, codeMark) || state.storedMarks?.some((m) => m.type === codeMark)),
    ),
    quote: empty ? "" : state.doc.textBetween(from, to, " ", " ").replace(/\s+/gu, " ").trim(),
  };
}

/** Viewport coordinates for an active ProseMirror selection with DOM `Range` fallback. */
export function readEditorSelectionViewportCoords(
  view: EditorView,
  pos: number,
): { readonly left: number; readonly top: number; readonly bottom: number } | null {
  try {
    return view.coordsAtPos(pos);
  } catch {
    const domSel = view.dom.ownerDocument.getSelection();
    if (domSel && domSel.rangeCount > 0 && !domSel.isCollapsed) {
      const rect = domSel.getRangeAt(0).getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) return rect;
    }
    return null;
  }
}
