import { documentNativeKeyProps } from "../document/document-native-input";
import { editorQuoteRange } from "../dashboard/reduction-request";
import { markdownCursorOffsetsOf } from "../dashboard/live-block-editor-helpers";
import {
  pageDocBlockAt, pageDocBlocks, pageSchema,
} from "@xmatrix/protocol/page-document";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { splitListItem } from "prosemirror-schema-list";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import {
  absolutePositionToRelativePosition, defaultDeleteFilter, defaultProtectedNodes, redo, relativePositionToAbsolutePosition,
  undo, ySyncPluginKey, yUndoPlugin,
} from "y-prosemirror";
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
import { programChips, type AnswerPageProgramCard } from "./page-program-chips";
import { PageSessionChanges, type PageChangeItems, type PageChangeWriter } from "./page-session-changes";
import { type PageReferenceTargets } from "./page-reference-chips";
import { githubFileEmbeds, type ReadGitHubFile } from "./page-github-file-embeds";
import { imageView, pageMediaPaste, type LocalMedia, type PageMediaSource, type UploadPageMedia } from "./page-media";
import { syntaxPlugin } from "./page-editor-syntax";
import { pageTriggers } from "./page-triggers";
import { collectEditorHeadings, positionPageFocusElement, resolvePageFocusElement } from "./page-focus-target";

/** What an unnamed document shows above its text until a heading names it. */
const NEW_PAGE_TITLE = "Untitled";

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

/**
 * Page-specific whole-document extensions layered over the shared
 * `document-editor-plugins` core (whole-document undo, title-line placeholder,
 * section presence, anchored discussions, `norn run` chips, and GitHub embeds).
 */
const { nodes } = pageSchema;

/** The page's live session as undo sees it: the origin of the writes it brings in, and when the page it opened is in. */
export interface PageWrites {
  readonly synced: boolean;
  on(listener: (notice: { type: string }) => void): () => void;
}

/**
 * Ctrl+Z steps back through everyone's writes on the page, this person's and the others' alike, but
 * no further than the page as this person opened it: the others' writes count from the session's
 * first sync, which brings that page in. Each writer's run of writes is its own step.
 */
export function pageUndo(fragment: Y.XmlFragment, session: PageWrites, awareness: Awareness,
  onChanges?: (changes: PageSessionChanges | null) => void): Plugin[] {
  const undoManager = new Y.UndoManager(fragment, {
    trackedOrigins: new Set<unknown>([ySyncPluginKey]),
    deleteFilter: (item) => defaultDeleteFilter(item, defaultProtectedNodes),
    captureTransaction: (tr) => tr.meta.get("addToHistory") !== false,
  });
  const opened = () => undoManager.addTrackedOrigin(session);
  // This person's write is theirs; another's is named by the presence of the client that wrote it.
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
        else stop = session.on((notice) => {
          if (notice.type !== "synced") return;
          opened();
          stop();
        });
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

function editorKeymap(): Plugin {
  return keymap(buildSharedFormattingBindings({
    "Mod-z": undo,
    "Shift-Mod-z": redo,
    "Mod-y": redo,
    "Mod-Enter": hardBreakCommand,
    Enter: splitListItem(nodes.list_item),
  }));
}

interface PlaceholderPluginState {
  readonly titleLine: boolean;
  readonly decorations: DecorationSet | null;
}

/** Whether a document is still its first line, written into or not: no name and nothing else yet. */
const titleLineKey = new PluginKey<PlaceholderPluginState>("page-title-line");

/** A remote edit (another writer, or the document arriving), as y-prosemirror marks it. */
function remote(tr: Transaction): boolean {
  return Boolean((tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin);
}

/** The first line written into an empty page becomes its opening heading, the page's name. */
function nameFirstLine(state: EditorState): Transaction | null {
  const first = state.doc.firstChild!;
  if (
    !titleLineKey.getState(state)?.titleLine
    || state.doc.childCount !== 1
    || first.type !== nodes.paragraph
    || !first.content.size
    || !first.textContent.trim()
  ) {
    return null;
  }
  return state.tr.setNodeMarkup(0, nodes.heading, { level: 1 });
}

const PAGE_PLACEHOLDER = "Write the current state of this area…";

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
    // Legacy empty paragraph fallback (new pages start directly as <h1> in PageLiveSession).
    return DecorationSet.create(doc, [Decoration.node(0, doc.content.size, {
      nodeName: "h1", "data-testid": "page-title", "data-placeholder": NEW_PAGE_TITLE,
      class: doc.firstChild!.content.size ? "" : "page-placeholder",
    })]);
  }
  const title = titleHeading(doc);
  if (!title) {
    // A document without one has no name: "Untitled" above its text, named by clicking it.
    return DecorationSet.create(doc, [Decoration.widget(0, untitled, { side: -1, key: "untitled", stopEvent: () => true })]);
  }
  // A name typed and taken back again — or a freshly opened page — reads "Untitled" on the same <h1>.
  if (!title.node.content.size) {
    return DecorationSet.create(doc, [Decoration.node(title.pos, title.pos + title.node.nodeSize,
      { class: "page-placeholder", "data-testid": "page-title", "data-placeholder": NEW_PAGE_TITLE })]);
  }
  // A named page with nothing under its name yet shows what to write in the line below.
  const named = doc.childCount === 2 && doc.firstChild!.type === nodes.heading;
  if (!named || doc.lastChild!.type !== nodes.paragraph || doc.lastChild!.content.size) return null;
  const from = doc.content.size - doc.lastChild!.nodeSize;
  return DecorationSet.create(doc, [Decoration.node(from, doc.content.size,
    { class: "page-placeholder", "data-placeholder": asked ?? PAGE_PLACEHOLDER })]);
}

/**
 * As in Notion, an empty page opens on its title: its first line is drawn as the page's heading, with
 * "Untitled" until something is written there, and what is written there is the heading (pages-live-document.md
 * §4.1). Nothing is written by drawing it, so a page left empty stays unmade. Once named, an empty line below the
 * name shows what to write. `hint` replaces both while it is set: a page being co-written asks for its first line.
 */
function placeholder(hint: () => string | undefined): Plugin {
  return new Plugin<PlaceholderPluginState>({
    key: titleLineKey,
    state: {
      init: (_config, state) => {
        const titleLine = emptyPage(state.doc);
        return { titleLine, decorations: buildPlaceholderDecorations(state.doc, titleLine, hint()) };
      },
      apply(tr, prev, _old, state) {
        const hintChanged = tr.getMeta("placeholder") !== undefined;
        if (!tr.docChanged && !hintChanged) return prev;
        let titleLine: boolean;
        if (emptyPage(state.doc)) {
          titleLine = true;
        } else {
          const only = state.doc.childCount === 1 && state.doc.firstChild!.type === nodes.paragraph;
          titleLine = prev.titleLine && only && !(tr.docChanged && remote(tr));
        }
        return { titleLine, decorations: buildPlaceholderDecorations(state.doc, titleLine, hint()) };
      },
    },
    // Typed letters name the page at once; an IME's text once it is composed (composing in a line redrawn breaks it).
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged && !remote(tr))) return null;
      if (transactions.some((tr) => tr.getMeta("composition") !== undefined)) return null;
      return nameFirstLine(state);
    },
    props: {
      decorations(state) {
        return titleLineKey.getState(state)?.decorations ?? null;
      },
    },
  });
}

/** The name a document without one shows above its text; clicking it starts the heading that names it. */
function untitled(view: EditorView): HTMLElement {
  const title = document.createElement("h1");
  title.className = "page-untitled";
  title.textContent = NEW_PAGE_TITLE;
  title.dataset.testid = "page-title";
  title.contentEditable = "false";
  title.addEventListener("mousedown", (event) => {
    if (!view.editable) return;
    event.preventDefault();
    const tr = view.state.tr.insert(0, nodes.heading.create({ level: 1 }));
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, 1)).scrollIntoView());
    view.focus();
  });
  return title;
}

/** The heading that names the page: its document's first top-level h1, wherever it stands (pages-live-document.md §4.1). */
function titleHeading(doc: DocNode): { node: DocNode; pos: number } | null {
  for (let index = 0, pos = 0; index < doc.childCount; pos += doc.child(index).nodeSize, index++) {
    const node = doc.child(index);
    if (node.type === nodes.heading && node.attrs.level === 1) return { node, pos };
  }
  return null;
}

function emptyPage(doc: DocNode): boolean {
  if (doc.childCount !== 1 || doc.firstChild!.content.size > 0) return false;
  const first = doc.firstChild!;
  return first.type === nodes.paragraph || (first.type === nodes.heading && first.attrs.level === 1);
}

/** How long a page sits in a hidden tab before its reader shows as idle. */
export const IDLE_AFTER_MS = 10 * 60_000;

/**
 * Tells everyone on the page which section this person is in, and whether
 * they are reading or writing it (§3 presence).
 */
function presence(awareness: Awareness, onBlockChange?: (blockId: string) => void): Plugin {
  let lastBlock: string | null = null;
  let lastActivity: string | null = null;
  return new Plugin({
    view: () => {
      // Ten minutes in a hidden tab makes this person idle, as Google Docs dims them; back on the tab, they are not.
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

// Lucide's icons, drawn here because widgets are plain DOM.
const ICONS = {
  talk: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
} as const;

function icon(name: keyof typeof ICONS, size = 14): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" `
    + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

/** A control in a widget: it acts without moving the editor's selection. */
function control(className: string, label: string, run: () => void, content: string, text?: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = content;
  if (text) button.append(text);
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); run(); });
  return button;
}

/**
 * Discussions anchored in the text (§4.3): the passage is highlighted, and
 * a bubble beside it opens the conversation. Anchors are Yjs relative positions,
 * so they follow edits; one whose text is gone is not drawn.
 */
export interface Discussion { linkId: string; conversationId: string; name: string; from: unknown; to: unknown }

/** The conversation whose section is focused when its passage is gone. */
export interface ReadCard { conversationId: string; blockId: string }

export const discussionsKey = new PluginKey<{ discussions: Discussion[]; focused: string | null;
  read: ReadCard | null; decorations: DecorationSet }>("page-discussions");

/** Where a Yjs relative position (as JSON) is in the editor's document now, or null where it is gone. */
export function anchorPosition(state: EditorState, fragment: Y.XmlFragment, position: unknown): number | null {
  const mapping = yMapping(state);
  if (!mapping || !fragment.doc) return null;
  try {
    const at = relativePositionToAbsolutePosition(fragment.doc, fragment, Y.createRelativePositionFromJSON(position),
      mapping as never);
    return at === null || at > state.doc.content.size ? null : at;
  } catch {
    return null;
  }
}

function discussionDecorations(state: EditorState, fragment: Y.XmlFragment, discussions: Discussion[],
  focused: string | null, read: ReadCard | null,
  openConversation: (conversationId: string) => void): DecorationSet {
  const decorations: Decoration[] = [];
  let section = read?.blockId ?? "";
  let passage = false;
  for (const discussion of read ? discussions.filter((entry) => entry.conversationId === read.conversationId) : []) {
    const from = anchorPosition(state, fragment, discussion.from);
    const to = anchorPosition(state, fragment, discussion.to);
    if (from !== null && to !== null && to > from) passage = true;
    else if (from !== null) section = pageDocBlockAt(state.doc, from) || section;
  }
  if (section && !passage) {
    // A section runs from its heading to the next one.
    const blocks = pageDocBlocks(state.doc);
    const at = blocks.findIndex((block) => block.id === section);
    if (at >= 0) {
      decorations.push(Decoration.inline(blocks[at]!.pos, blocks[at + 1]?.pos ?? state.doc.content.size,
        { class: "page-section-focus" }));
    }
  }
  for (const discussion of discussions) {
    const from = anchorPosition(state, fragment, discussion.from);
    const to = anchorPosition(state, fragment, discussion.to);
    if (from === null || to === null || to <= from) continue;
    decorations.push(Decoration.inline(from, to, {
      class: discussion.conversationId === focused ? "page-discussion page-discussion-focus" : "page-discussion",
      "data-link": discussion.linkId, "data-conversation": discussion.conversationId,
    }));
    decorations.push(Decoration.widget(to, () => {
      const bubble = control("page-discussion-bubble", `Open the discussion ${discussion.name}`,
        () => openConversation(discussion.conversationId), icon("talk"));
      bubble.contentEditable = "false";
      bubble.dataset.link = discussion.linkId;
      return bubble;
    }, { side: 1, ignoreSelection: true, stopEvent: () => true, key: `discussion:${discussion.linkId}:${discussion.name}` }));
  }
  return DecorationSet.create(state.doc, decorations);
}

function discussionOverlay(fragment: Y.XmlFragment, openConversation: (conversationId: string) => void,
  focusConversation: (conversationId: string) => void): Plugin {
  return new Plugin({
    key: discussionsKey,
    state: {
      init: (_config, state) => ({ discussions: [] as Discussion[], focused: null as string | null,
        read: null as ReadCard | null, decorations: DecorationSet.create(state.doc, []) }),
      apply(tr, value, _old, state) {
        const meta = tr.getMeta(discussionsKey) as { discussions?: Discussion[]; focused?: string | null;
          read?: ReadCard | null } | undefined;
        const discussions = meta?.discussions ?? value.discussions;
        const focused = meta && "focused" in meta ? meta.focused ?? null : value.focused;
        const read = meta && "read" in meta ? meta.read ?? null : value.read;
        if (discussions === value.discussions && focused === value.focused && read === value.read
          && !tr.docChanged) {
          return value;
        }
        return { discussions, focused, read,
          decorations: discussionDecorations(state, fragment, discussions, focused, read, openConversation) };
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

/**
 * Where each anchor the margin places a conversation by is (§4.4), as an
 * offset from the top of `frame`: discussions by their passage, sections by
 * their heading, the whole page by the start of the document, and where the
 * document ends as `end`, which the margin does not run past. Everyone else
 * with a caret on the page is placed by it, as `client:<awareness id>`.
 */
export function anchorOffsets(view: EditorView, fragment: Y.XmlFragment, frame: HTMLElement,
  discussions: readonly Discussion[], awareness: Awareness): Map<string, number> {
  const origin = frame.getBoundingClientRect().top;
  const text = view.dom.getBoundingClientRect();
  const out = new Map<string, number>([["page", text.top - origin], ["end", text.bottom - origin]]);
  for (const block of pageDocBlocks(view.state.doc)) {
    const dom = view.nodeDOM(block.pos);
    if (dom instanceof HTMLElement) out.set(`block:${block.id}`, dom.getBoundingClientRect().top - origin);
  }
  for (const discussion of discussions) {
    const from = anchorPosition(view.state, fragment, discussion.from);
    if (from === null) continue;
    try {
      out.set(`text:${discussion.linkId}`, view.coordsAtPos(from).top - origin);
    } catch {
      // A position the view cannot draw (mid-update) is measured on the next frame.
    }
  }
  for (const [clientId, state] of awareness.getStates()) {
    const head = (state as { cursor?: { head?: unknown } | null }).cursor?.head;
    if (clientId === awareness.clientID || !head) continue;
    const at = anchorPosition(view.state, fragment, head);
    if (at === null) continue;
    try {
      // Measured on the text before the caret where there is some: at the end of a heading, the side after it
      // is the heading's tools, which stand elsewhere.
      out.set(`client:${clientId}`, view.coordsAtPos(at, view.state.doc.resolve(at).parentOffset > 0 ? -1 : 1).top - origin);
    } catch {
      // As above.
    }
  }
  return out;
}

/** The selection as a discussion anchor: its text, and where it is in the live document. */
export function selectionAnchor(state: EditorState, fragment: Y.XmlFragment): DiscussionAnchor | null {
  const { from, to, empty } = state.selection;
  return empty ? null : rangeAnchor(state, fragment, from, to);
}

type DiscussionAnchor = {
  quote: string;
  from: unknown;
  to: unknown;
  range?: { start: number; end: number };
};

/** The paragraph (or other text block) the caret is in, as a discussion anchor. */
export function caretBlockAnchor(state: EditorState, fragment: Y.XmlFragment): DiscussionAnchor | null {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock) return null;
  return rangeAnchor(state, fragment, $from.start(), $from.end());
}

/** `pos` as a Yjs relative position (as JSON), which stays on the same character through everyone's edits. */
export function sharedPosition(state: EditorState, fragment: Y.XmlFragment, pos: number): unknown {
  const mapping = yMapping(state);
  return mapping ? Y.relativePositionToJSON(absolutePositionToRelativePosition(pos, fragment, mapping as never)) : null;
}

function rangeAnchor(state: EditorState, fragment: Y.XmlFragment, from: number, to: number): DiscussionAnchor | null {
  const mapping = yMapping(state);
  if (!mapping) return null;
  const quote = state.doc.textBetween(from, to, " ", " ").trim();
  if (!quote) return null;
  const mdOffsets = markdownCursorOffsetsOf(state.doc, from, to, to);
  const bounds = mdOffsets.selectionEnd > mdOffsets.selectionStart
    ? { start: mdOffsets.selectionStart, end: mdOffsets.selectionEnd }
    : undefined;
  const range = bounds && (editorQuoteRange(mdOffsets.markdown, quote, bounds) ?? bounds);
  return {
    quote: quote.slice(0, 1000),
    from: Y.relativePositionToJSON(absolutePositionToRelativePosition(from, fragment, mapping as never)),
    to: Y.relativePositionToJSON(absolutePositionToRelativePosition(to, fragment, mapping as never)),
    ...(range ? { range } : {}),
  };
}

/** Scrolls a section into view, for following someone on the page or jumping from Contents. */
export function scrollToSection(
  view: EditorView,
  blockId: string,
  align: "center" | "start" = "center",
  options?: {
    readonly focusTexts?: readonly string[];
    readonly behavior?: "instant" | "smooth";
    readonly highlight?: boolean;
  },
): boolean {
  const headings = collectEditorHeadings(view);
  const resolved = resolvePageFocusElement(view.dom, headings, {
    blockId,
    focusTexts: options?.focusTexts,
  });
  const element = resolved?.element ?? (blockId ? null : view.nodeDOM(0) instanceof HTMLElement ? view.nodeDOM(0) as HTMLElement : null);
  if (!element) return false;
  const scrollContainer = element.closest<HTMLElement>(".app-page-article, .app-mobile-page-article");
  positionPageFocusElement(element, scrollContainer, {
    kind: resolved?.kind ?? "heading",
    align,
    behavior: options?.behavior ?? "smooth",
    highlight: options?.highlight,
  });
  return true;
}

/**
 * Room at the right edge beside a change, where what to do with it stands over the text's edge on a phone
 * or a narrow window: the lines beside it end short of it, so no word runs under it.
 */
export function edgeRoom(beside: "suggestion"): HTMLElement {
  const element = document.createElement("span");
  element.className = `page-edge-room is-${beside} max-md:w-10!`;
  element.contentEditable = "false";
  element.setAttribute("aria-hidden", "true");
  return element;
}

/** That room, where the first line of text from `from` to `to` starts. */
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
  fragment: Y.XmlFragment; awareness: Awareness;
  /** The live session: Ctrl+Z steps back through its writes too, as far as the page as it opened. */
  session: PageWrites;
  /** The changes Ctrl+Z steps back through, for the page's list of them; null once the editor is gone. */
  onChanges?: (changes: PageSessionChanges | null) => void;
  placeholder: () => string | undefined;
  onBlockChange?: (blockId: string) => void;
  isImeBusy?: (view: EditorView) => boolean;
  handleKeyDown: (view: EditorView, event: KeyboardEvent) => boolean;
  openConversation: (conversationId: string) => void;
  /** Told whether the page holds a `norn run` block, and again when that changes. */
  onProgramsPresent: (present: boolean) => void;
  /** Answers an open Norn request card rendered inline under a `norn run` block. */
  onAnswerOpenCard?: AnswerPageProgramCard;
  /** Brings a discussion's highlight forward. */
  focusConversation: (conversationId: string) => void;
  cursorPresence: () => CursorPresence;
  cursorAppearance?: () => CursorAppearanceResolver | undefined;
  /** Reads a GitHub file the page embeds; without it an embed only links to GitHub. */
  readGitHubFile: () => ReadGitHubFile | undefined;
  /** What `page:<id>` and `channel:<id>` in the text name and open. */
  references: () => PageReferenceTargets | undefined;
  /** Uploads an image or video pasted or dropped into the page; without it they are not taken. */
  uploadMedia: () => UploadPageMedia | undefined;
  /** The files this writer pasted, drawn from their own copy while they upload. */
  localMedia: Map<string, LocalMedia>;
  onMediaFailure: (message: string) => void;
  /** Open inline comment IDs currently rendered in the page so remote peers focused inside one do not draw a duplicate prose caret. */
  openCommentIds?: () => ReadonlySet<string>;
  extraPlugins?: readonly Plugin[];
}): Plugin[] {
  return [
    ...buildSharedYjsCursorPlugins(input.fragment, input.awareness, {
      cursorPresence: input.cursorPresence,
      cursorAppearance: input.cursorAppearance,
      openCommentIds: input.openCommentIds,
    }),
    ...pageUndo(input.fragment, input.session, input.awareness, input.onChanges),
    new Plugin({ props: documentNativeKeyProps({ onKeyDown: input.handleKeyDown, isBusy: input.isImeBusy }) }),
    ...buildSharedMarkdownPlugins({
      references: input.references,
      preMarkdownPlugins: [pageTriggers()],
      postMarkdownPlugins: [
        syntaxPlugin(),
        pageMediaPaste({ upload: input.uploadMedia, local: input.localMedia, onFailure: input.onMediaFailure }),
      ],
      preBaseKeymapPlugins: [editorKeymap()],
    }),
    placeholder(input.placeholder),
    presence(input.awareness, input.onBlockChange),
    discussionOverlay(input.fragment, input.openConversation, input.focusConversation),
    ...(input.extraPlugins ?? []),
    documentRemoteChanges(input.fragment, input.awareness),
    programChips(input.openConversation, input.onProgramsPresent, input.onAnswerOpenCard),
    githubFileEmbeds(input.readGitHubFile),
  ];
}

export function nodeViews(media: () => PageMediaSource | undefined) {
  return createSharedDocumentNodeViews({
    image: imageView(media),
    code_block: pageMermaidCodeBlockView(),
  });
}

/** Shared ProseMirror selection context fed into Z3-proved `selectionToolbarCapabilities`. */
export function readEditorSelectionContext(state: EditorState): {
  readonly whollyInCodeBlock: boolean;
  readonly hasInlineCodeMark: boolean;
  readonly quote: string;
} {
  const { from, to, $from, $to, empty } = state.selection;
  const quote = empty
    ? ""
    : state.doc.textBetween(from, to, " ", " ").replace(/\s+/gu, " ").trim();
  const codeMark = pageSchema.marks.code;
  const hasInlineCodeMark = Boolean(
    codeMark && (
      state.doc.rangeHasMark(from, to, codeMark)
      || state.storedMarks?.some((mark) => mark.type === codeMark)
    ),
  );
  return {
    whollyInCodeBlock: Boolean($from.parent.type.spec.code && $to.parent.type.spec.code),
    hasInlineCodeMark,
    quote,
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
