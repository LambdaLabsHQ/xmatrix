import { PAGE_AGENT_INK_MS } from "@xmatrix/protocol";
import {
  pageDocBlockAt, pageDocBlocks, pageSchema,
} from "@xmatrix/protocol/page-document";
import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import {
  addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, tableEditing,
} from "prosemirror-tables";

export { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, isInTable };
import { Decoration, DecorationSet, type EditorView, type NodeView } from "prosemirror-view";
import {
  absolutePositionToRelativePosition, defaultDeleteFilter, defaultProtectedNodes, redo, relativePositionToAbsolutePosition,
  undo, yCursorPlugin, ySyncPlugin, ySyncPluginKey, yUndoPlugin,
} from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { buildPageCursorElement } from "./collaborative-cursor";
import { computeCursorGlide, CURSOR_GLIDE_MAX_AGE_MS } from "./cursor-motion";
import {
  buildUnifiedPageSelectionAttrs,
  formatPageAwarenessActivity,
  isPrimaryAgentAwarenessClient,
  resolvePageCursorPillPlacement,
  syncPageCursorStatusNode,
  type PageCursorAwarenessUser,
  type PageCursorRenderOptions,
} from "./page-cursor-dom";
import { programChips, type AnswerPageProgramCard } from "./page-program-chips";
import { PageSessionChanges, type PageChangeItems, type PageChangeWriter } from "./page-session-changes";
import { referenceChips, type PageReferenceTargets } from "./page-reference-chips";
import { githubFileEmbeds, type ReadGitHubFile } from "./page-github-file-embeds";
import { imageView, pageMediaPaste, type LocalMedia, type PageMediaSource, type UploadPageMedia } from "./page-media";
import { markdownShortcuts, syntaxPlugin, typoraKeymap } from "./page-editor-syntax";
import { codeHighlight } from "./page-code-highlight";
import { pageTriggers } from "./page-triggers";
import { tableCells } from "./page-table-cells-plugin";
import { NEW_PAGE_TITLE } from "./page-creation";
import { collectEditorHeadings, positionPageFocusElement, resolvePageFocusElement } from "./page-focus-target";
import { liveBlockTableView, tableHorizontalScrollPlugin } from "@/components/dashboard/live-block-node-views";

/**
 * The page editor's behaviour (docs/design/pages-live-document.md §4): one
 * shared document, named cursors, and markdown typed the way Typora does.
 * Nothing here writes markdown; the page session derives it from the document.
 */
const { nodes, marks } = pageSchema;

export type BlockKind = "paragraph" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "quote" | "code";

function listItemDepth(state: EditorState): number | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === nodes.list_item) return depth;
  return null;
}

/** What the block the selection starts in is. */
export function blockKind(state: EditorState): BlockKind {
  const { $from } = state.selection;
  const item = listItemDepth(state);
  if (item !== null) {
    const list = $from.node(item - 1);
    if ($from.node(item).attrs.checked !== null) return "task";
    return list.type === nodes.ordered_list ? "ordered" : "bullet";
  }
  for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === nodes.blockquote) return "quote";
  const parent = $from.parent;
  if (parent.type === nodes.heading) return parent.attrs.level === 1 ? "h1" : parent.attrs.level === 2 ? "h2" : "h3";
  if (parent.type === nodes.code_block) return "code";
  return "paragraph";
}

/** Marks every list item in the selection as a task (or back to a plain item). */
function setTask(checked: boolean | null): Command {
  return (state, dispatch) => {
    const { from, to } = state.selection;
    const tr = state.tr;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type === nodes.list_item) tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked });
    });
    if (!tr.docChanged) return false;
    dispatch?.(tr);
    return true;
  };
}

/** Makes the list items around the selection tasks, in the same transaction that created them. */
function markTasks(tr: Transaction): Transaction {
  const { from, to } = tr.selection;
  tr.doc.nodesBetween(Math.max(0, from - 2), Math.min(tr.doc.content.size, to), (node, pos) => {
    if (node.type === nodes.list_item && node.attrs.checked === null) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: false });
    }
  });
  return tr;
}

/** Turns the selection's blocks into `kind`, or back to paragraphs when they already are. */
export function setBlockKind(kind: BlockKind): Command {
  return (state, dispatch, view) => {
    const current = blockKind(state);
    const inList = current === "bullet" || current === "ordered" || current === "task";
    if (kind === current && kind !== "paragraph") {
      if (inList) return liftListItem(nodes.list_item)(state, dispatch, view);
      if (kind === "quote") return lift(state, dispatch);
      return setBlockType(nodes.paragraph)(state, dispatch, view);
    }
    switch (kind) {
      case "paragraph": return inList ? liftListItem(nodes.list_item)(state, dispatch, view)
        : setBlockType(nodes.paragraph)(state, dispatch, view);
      case "h1": case "h2": case "h3":
        return setBlockType(nodes.heading, { level: Number(kind[1]) })(state, dispatch, view);
      case "code": return setBlockType(nodes.code_block)(state, dispatch, view);
      case "quote": return wrapIn(nodes.blockquote)(state, dispatch, view);
      case "task":
        if (inList) return setTask(false)(state, dispatch, view);
        return wrapInList(nodes.bullet_list)(state, dispatch && ((tr) => dispatch(markTasks(tr))), view);
      case "bullet": case "ordered": {
        const type = kind === "bullet" ? nodes.bullet_list : nodes.ordered_list;
        if (inList) {
          // Switch the enclosing list's type, and drop task boxes when leaving a task list.
          const depth = listItemDepth(state)! - 1;
          const { $from } = state.selection;
          const tr = state.tr.setNodeMarkup($from.before(depth), type, type === nodes.ordered_list
            ? { order: 1, tight: $from.node(depth).attrs.tight } : { tight: $from.node(depth).attrs.tight });
          $from.node(depth).forEach((item, offset) => {
            if (item.attrs.checked !== null) {
              tr.setNodeMarkup($from.start(depth) + offset, undefined, { ...item.attrs, checked: null });
            }
          });
          dispatch?.(tr);
          return true;
        }
        return wrapInList(type)(state, dispatch, view);
      }
    }
  };
}

export const insertRule: Command = (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(nodes.horizontal_rule.create()).scrollIntoView());
  return true;
};

export const insertTable: Command = (state, dispatch) => {
  const cell = (header: boolean) => (header ? nodes.table_header : nodes.table_cell).create();
  const row = (header: boolean) => nodes.table_row.create(null, [cell(header), cell(header), cell(header)]);
  const table = nodes.table.create(null, [row(true), row(false), row(false)]);
  if (!dispatch) return true;
  const tr = state.tr.replaceSelectionWith(table);
  const inserted = tr.mapping.map(state.selection.from, -1);
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(inserted + 3))).scrollIntoView());
  return true;
};

/** Sets or clears the link on the selection; an empty href removes it. */
export function setLink(href: string): Command {
  return (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (!dispatch) return true;
    const trimmed = href.trim();
    if (empty) {
      if (!trimmed) return false;
      const text = state.schema.text(trimmed, [marks.link.create({ href: trimmed })]);
      dispatch(state.tr.replaceSelectionWith(text, false));
      return true;
    }
    const tr = state.tr.removeMark(from, to, marks.link);
    if (trimmed) tr.addMark(from, to, marks.link.create({ href: trimmed }));
    dispatch(tr);
    return true;
  };
}

export function linkAt(state: EditorState): string | null {
  const { $from, from, to, empty } = state.selection;
  const found = empty ? marks.link.isInSet($from.marks()) : null;
  if (found) return found.attrs.href as string;
  let href: string | null = null;
  state.doc.nodesBetween(from, to, (node) => {
    const mark = marks.link.isInSet(node.marks);
    if (mark) href = mark.attrs.href as string;
  });
  return href;
}

/** Pasting a URL over selected text links the text instead of replacing it. */
export const pasteLink = new Plugin({
  props: {
    handlePaste(view, event) {
      const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
      const { empty, from, to } = view.state.selection;
      if (empty || !/^https?:\/\/\S+$/u.test(text) || view.state.selection.$from.parent.type.spec.code) return false;
      view.dispatch(view.state.tr.addMark(from, to, marks.link.create({ href: text })));
      return true;
    },
  },
});

/** A `- [ ] ` typed at the start of an item makes the item a task. */
export const taskShortcut = new Plugin({
  appendTransaction(transactions, _old, state) {
    if (!transactions.some((tr) => tr.docChanged)) return null;
    const { $from } = state.selection;
    const item = $from.depth >= 2 ? $from.node($from.depth - 1) : null;
    if (item?.type !== nodes.list_item || item.attrs.checked !== null) return null;
    const match = /^\[( |x)\] $/u.exec($from.parent.textContent);
    if (!match || $from.parentOffset !== match[0].length) return null;
    return state.tr.delete($from.start(), $from.pos)
      .setNodeMarkup($from.before($from.depth - 1), undefined, { ...item.attrs, checked: match[1] === "x" });
  },
});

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
  const hardBreak: Command = chainCommands(exitCode, (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());
    return true;
  });
  return keymap({
    "Mod-z": undo, "Shift-Mod-z": redo, "Mod-y": redo,
    "Mod-b": toggleMark(marks.strong), "Mod-i": toggleMark(marks.em), "Mod-e": toggleMark(marks.code),
    "Shift-Mod-x": toggleMark(marks.strike),
    "Mod-Alt-0": setBlockKind("paragraph"), "Mod-Alt-1": setBlockKind("h1"), "Mod-Alt-2": setBlockKind("h2"),
    "Mod-Alt-3": setBlockKind("h3"),
    "Shift-Mod-7": setBlockKind("ordered"), "Shift-Mod-8": setBlockKind("bullet"), "Shift-Mod-9": setBlockKind("task"),
    "Shift-Enter": hardBreak, "Mod-Enter": hardBreak,
    Enter: splitListItem(nodes.list_item),
    Tab: chainCommands(goToNextCell(1), sinkListItem(nodes.list_item)),
    "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(nodes.list_item)),
  });
}

/** A task item draws a checkbox that anyone who can edit may tick. */
export class ListItemView implements NodeView {
  dom: HTMLLIElement;
  contentDOM: HTMLElement;
  private box: HTMLInputElement | null = null;

  constructor(private node: DocNode, private view: EditorView, private getPos: () => number | undefined) {
    this.dom = document.createElement("li");
    this.contentDOM = document.createElement("div");
    this.render();
  }

  private render() {
    this.dom.replaceChildren();
    const task = this.node.attrs.checked !== null;
    this.dom.className = task ? "page-task" : "";
    this.dom.dataset.checked = task ? String(this.node.attrs.checked) : "";
    this.box = null;
    if (task) {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.contentEditable = "false";
      box.checked = this.node.attrs.checked === true;
      box.addEventListener("mousedown", (event) => event.preventDefault());
      box.addEventListener("click", (event) => {
        event.preventDefault();
        const pos = this.getPos();
        if (pos === undefined || !this.view.editable) return;
        this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined,
          { ...this.node.attrs, checked: !this.node.attrs.checked }));
      });
      this.box = box;
      this.dom.append(box);
    }
    this.dom.append(this.contentDOM);
  }

  update(node: DocNode) {
    if (node.type !== this.node.type) return false;
    const wasTask = this.node.attrs.checked !== null;
    this.node = node;
    if (wasTask !== (node.attrs.checked !== null)) this.render();
    else if (this.box) this.box.checked = node.attrs.checked === true;
    this.dom.dataset.checked = node.attrs.checked === null ? "" : String(node.attrs.checked);
    return true;
  }

  ignoreMutation(mutation: { type: string; target: Node }) {
    return mutation.type === "attributes" || mutation.target === this.box;
  }
}

/** Whether a document is still its first line, written into or not: no name and nothing else yet. */
const titleLineKey = new PluginKey<boolean>("page-title-line");

/** A remote edit (another writer, or the document arriving), as y-prosemirror marks it. */
function remote(tr: Transaction): boolean {
  return Boolean((tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin);
}

/** The first line written into an empty page becomes its opening heading, the page's name. */
function nameFirstLine(state: EditorState): Transaction | null {
  const first = state.doc.firstChild!;
  if (!titleLineKey.getState(state) || state.doc.childCount !== 1 || first.type !== nodes.paragraph || !first.content.size) {
    return null;
  }
  return state.tr.setNodeMarkup(0, nodes.heading, { level: 1 });
}

const PAGE_PLACEHOLDER = "Write the current state of this area…";

/**
 * As in Notion, an empty page opens on its title: its first line is drawn as the page's heading, with
 * "Untitled" until something is written there, and what is written there is the heading (pages-live-document.md
 * §4.1). Nothing is written by drawing it, so a page left empty stays unmade. Once named, an empty line below the
 * name shows what to write. `hint` replaces both while it is set: a page being co-written asks for its first line.
 */
function placeholder(hint: () => string | undefined): Plugin {
  return new Plugin<boolean>({
    key: titleLineKey,
    state: {
      init: (_config, state) => emptyPage(state.doc),
      apply(tr, titleLine, _old, state) {
        if (emptyPage(state.doc)) return true;
        const only = state.doc.childCount === 1 && state.doc.firstChild!.type === nodes.paragraph;
        return titleLine && only && !(tr.docChanged && remote(tr));
      },
    },
    // Typed letters name the page at once; an IME's text once it is composed (composing in a line redrawn breaks it).
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged && !remote(tr))) return null;
      if (transactions.some((tr) => tr.getMeta("composition") !== undefined)) return null;
      return nameFirstLine(state);
    },
    props: {
      handleDOMEvents: {
        // An IME draws its marked text (or macOS its predicted text) in the line before the editor reads any of
        // it in, so the line still counts as empty and its placeholder stands under the text: hide it until done.
        compositionstart(view) {
          const at = view.domAtPos(view.state.selection.from).node;
          const line = (at instanceof Element ? at : at.parentElement)?.closest(".page-placeholder");
          if (line && view.dom.contains(line)) view.dom.dataset.composing = "";
          return false;
        },
        compositionend(view) {
          delete view.dom.dataset.composing;
          return false;
        },
      },
      decorations(state) {
        const doc = state.doc;
        const asked = hint();
        if (asked !== undefined && emptyPage(doc)) {
          return DecorationSet.create(doc, [Decoration.node(0, doc.content.size, {
            class: "page-placeholder", "data-testid": "page-title", "data-placeholder": asked,
          })]);
        }
        if (titleLineKey.getState(state) && doc.childCount === 1 && doc.firstChild!.type === nodes.paragraph) {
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
  button.addEventListener("click", (event) => { event.preventDefault(); run(); });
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

function yMapping(state: EditorState): Map<unknown, unknown> | null {
  const sync = ySyncPluginKey.getState(state) as { binding?: { mapping: Map<unknown, unknown> } } | undefined;
  return sync?.binding?.mapping ?? null;
}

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
    }, { side: 1, ignoreSelection: true, key: `discussion:${discussion.linkId}:${discussion.name}` }));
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

type DiscussionAnchor = { quote: string; from: unknown; to: unknown };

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
  return {
    quote: quote.slice(0, 1000),
    from: Y.relativePositionToJSON(absolutePositionToRelativePosition(from, fragment, mapping as never)),
    to: Y.relativePositionToJSON(absolutePositionToRelativePosition(to, fragment, mapping as never)),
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
 * How someone else's caret shows, from their awareness: hidden, or shown and
 * whether they are idle. An Agent's caret rests at its last edit only while
 * its Run is live; a person's is idle while their page sits in a hidden tab.
 */
export type CursorPresence = (state: object) => "active" | "idle" | null;

/** Resolves the collaborator avatar options for an awareness state when drawing its Pages cursor. */
export type CursorAppearanceResolver = (state: object) => PageCursorRenderOptions | undefined;

/**
 * Someone else's caret with their pure solid-color `24px` concentric avatar pill,
 * unified with Channel's `#2512` collaborative cursor design.
 */
function namedCursor(
  user: PageCursorAwarenessUser,
  clientId: number,
  idle: boolean,
  options?: PageCursorRenderOptions,
): HTMLElement {
  return buildPageCursorElement(user, clientId, idle, options);
}

/**
 * Updates every caret the editor shows after each change. The cursor plugin keeps a caret's
 * element for as long as it shows, so what a caret says is set on its element.
 */
function everyCaret(update: (cursor: HTMLElement, clientId: number) => void): Plugin {
  return new Plugin({
    view: (initialView) => {
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      return {
        update: () => {
          if (liveCursors.length === 0) return;
          for (let index = 0; index < liveCursors.length; index += 1) {
            const cursor = liveCursors[index];
            if (cursor instanceof HTMLElement && cursor.dataset.client !== undefined) {
              update(cursor, Number(cursor.dataset.client));
            }
          }
        },
      };
    },
  });
}

/** Dims a caret while its owner is idle. */
function cursorIdle(presenceOf: (clientId: number) => "active" | "idle" | null): Plugin {
  return everyCaret((cursor, clientId) => cursor.classList.toggle("is-idle", presenceOf(clientId) === "idle"));
}

/**
 * Marks both Human and Agent carets as live while editing/writing/thinking and keeps
 * each pill's concise status (`· 在看` / `· 正在改` / `· 正在写` / `· 思考中`) in sync.
 */
function cursorStatus(awareness: Awareness): Plugin {
  return everyCaret((cursor, clientId) => {
    const state = awareness.getStates().get(clientId) as { user?: { kind?: string }; activity?: unknown } | undefined;
    const activity = state?.activity;
    const isIdle = cursor.classList.contains("is-idle");
    cursor.toggleAttribute(
      "data-live",
      !isIdle && (activity === "editing" || activity === "writing" || activity === "thinking"),
    );
    syncPageCursorStatusNode(cursor, formatPageAwarenessActivity(activity, isIdle));
  });
}

/** Shows a person's cursor name again whenever their awareness changes (they moved or typed). */
function cursorActivity(awareness: Awareness): Plugin {
  return new Plugin({
    view: (view) => {
      const changed = ({ updated, added }: { updated: number[]; added: number[] }) => {
        for (const clientId of [...added, ...updated]) {
          for (const cursor of view.dom.querySelectorAll<HTMLElement>(`.ProseMirror-yjs-cursor[data-client="${clientId}"]`)) {
            cursor.classList.remove("is-active");
            // Restart the fade: the class comes back on the next frame.
            requestAnimationFrame(() => cursor.classList.add("is-active"));
          }
        }
      };
      awareness.on("change", changed);
      return { destroy: () => awareness.off("change", changed) };
    },
  });
}

function findVerticalScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return node;
    node = node.parentElement;
  }
  return null;
}

function hasTextAfterCursorOnSameLine(cursor: HTMLElement, cursorRect: DOMRect): boolean {
  const block = cursor.closest("p, h1, h2, h3, h4, h5, h6, li, pre, th, td, blockquote");
  if (!block) return false;
  const doc = cursor.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let passedCursor = false;
  let node: Node | null = walker.nextNode();
  while (node) {
    if (cursor.contains(node)) {
      passedCursor = true;
      node = walker.nextNode();
      continue;
    }
    if (!passedCursor) {
      if ((cursor.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
        passedCursor = true;
      } else {
        node = walker.nextNode();
        continue;
      }
    }
    if (node.parentElement?.closest(".ProseMirror-yjs-cursor")) {
      node = walker.nextNode();
      continue;
    }
    const raw = node.nodeValue ?? "";
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i]!;
      if (ch === "\u2060" || ch === "\u200B" || ch === "\uFEFF" || /\s/u.test(ch)) continue;
      try {
        const range = doc.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const charRect = range.getClientRects()[0] ?? range.getBoundingClientRect();
        if (charRect.width === 0 && charRect.height === 0) return true;
        return Math.abs(charRect.top - cursorRect.top) < Math.max(12, cursorRect.height * 0.7);
      } catch {
        return true;
      }
    }
    node = walker.nextNode();
  }
  return false;
}

const REMOTE_CURSOR_TYPING_SETTLE_MS = 450;

/**
 * Unifies Pages remote Human/Agent cursors with Flow's `PageCollaborativeCursor` and
 * `LocalHumanEditorCursor`: places pills inline at line ends to avoid covering text above,
 * and glides `.ProseMirror-yjs-cursor` smoothly via Web Animations API FLIP whenever a
 * collaborator moves across characters, lines, or sections.
 */
function cursorGlide(awareness: Awareness): Plugin {
  return new Plugin({
    view: (initialView) => {
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      const anchors = new Map<number, {
        docX: number;
        docY: number;
        scrollEl: HTMLElement | null;
        node: HTMLElement;
        at: number;
      }>();
      const activeAnims = new Map<number, Animation>();
      const typingTimers = new Map<number, number>();
      let scrollTarget: EventTarget | null = null;
      let scrollElRef: HTMLElement | null = null;

      const clearTyping = (clientId: number) => {
        const timer = typingTimers.get(clientId);
        if (timer !== undefined) {
          window.clearTimeout(timer);
          typingTimers.delete(clientId);
        }
      };

      const markMoving = (clientId: number, cursor: HTMLElement) => {
        cursor.dataset.typing = "true";
        clearTyping(clientId);
        typingTimers.set(clientId, window.setTimeout(() => {
          typingTimers.delete(clientId);
          if (cursor.isConnected) delete cursor.dataset.typing;
        }, REMOTE_CURSOR_TYPING_SETTLE_MS));
      };

      const cancelAllAnims = () => {
        for (const anim of activeAnims.values()) anim.cancel();
        activeAnims.clear();
      };

      const handleScroll = () => {
        cancelAllAnims();
      };

      const attachScroll = (nextScrollEl: HTMLElement | null) => {
        const nextTarget: EventTarget = nextScrollEl ?? window;
        if (scrollTarget === nextTarget) return;
        scrollTarget?.removeEventListener("scroll", handleScroll);
        scrollTarget = nextTarget;
        scrollElRef = nextScrollEl;
        scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
      };

      const measure = (cursor: HTMLElement, scrollEl: HTMLElement | null, now: number) => {
        const rect = cursor.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return null;
        if (scrollEl) {
          const hostRect = scrollEl.getBoundingClientRect();
          return {
            rect,
            docX: rect.left - hostRect.left + scrollEl.scrollLeft,
            docY: rect.top - hostRect.top + scrollEl.scrollTop,
            scrollEl,
            node: cursor,
            at: now,
          };
        }
        return {
          rect,
          docX: rect.left + window.scrollX,
          docY: rect.top + window.scrollY,
          scrollEl: null,
          node: cursor,
          at: now,
        };
      };

      const reducedMotion = () =>
        typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const sync = () => {
        const now = Date.now();
        const editorRect = initialView.dom.getBoundingClientRect();
        const scrollEl = scrollElRef?.isConnected ? scrollElRef : findVerticalScrollParent(initialView.dom);
        if (liveCursors.length > 0) attachScroll(scrollEl);
        const seenClients = new Set<number>();

        for (let i = 0; i < liveCursors.length; i += 1) {
          const cursor = liveCursors[i];
          if (!(cursor instanceof HTMLElement) || cursor.dataset.client === undefined) continue;
          const clientId = Number(cursor.dataset.client);
          seenClients.add(clientId);

          // Pause any running FLIP transform on this exact node before measuring its true layout coordinate.
          const existingAnim = activeAnims.get(clientId);
          const prev = anchors.get(clientId);
          let origin = prev;
          if (existingAnim && existingAnim.playState === "running" && prev?.node.isConnected) {
            const visual = measure(prev.node, scrollEl, now);
            if (visual) origin = visual;
          }
          if (existingAnim && prev?.node === cursor) {
            existingAnim.cancel();
            activeAnims.delete(clientId);
          }

          const current = measure(cursor, scrollEl, now);
          if (!current) continue;

          // Choose inline vs above pill placement so line-end AI/human carets do not cover the line above.
          const pill = cursor.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-label");
          const pillWidth = pill?.getBoundingClientRect().width ?? 0;
          const placement = resolvePageCursorPillPlacement({
            hasContentAfterOnLine: hasTextAfterCursorOnSameLine(cursor, current.rect),
            caretRightX: current.rect.right,
            pillWidth,
            containerRightX: editorRect.right,
          });
          if (cursor.dataset.pillPlacement !== placement) {
            cursor.dataset.pillPlacement = placement;
          }

          anchors.set(clientId, current);
          if (origin && origin.scrollEl === current.scrollEl && typeof cursor.animate === "function") {
            const plan = computeCursorGlide({
              dx: origin.docX - current.docX,
              dy: origin.docY - current.docY,
              ageMs: now - origin.at,
              reducedMotion: reducedMotion(),
            });
            if (plan) {
              if (existingAnim) {
                existingAnim.cancel();
                activeAnims.delete(clientId);
              }
              markMoving(clientId, cursor);
              const anim = cursor.animate(
                [
                  {
                    transform: `translate3d(${plan.dx}px, ${plan.dy}px, 0)`,
                    ...(plan.fromOpacity < 1 ? { opacity: plan.fromOpacity } : {}),
                  },
                  {
                    transform: "translate3d(0, 0, 0)",
                    ...(plan.fromOpacity < 1 ? { opacity: 1 } : {}),
                  },
                ],
                { duration: plan.durationMs, easing: plan.easing, fill: "none" },
              );
              activeAnims.set(clientId, anim);
              const finish = () => {
                if (activeAnims.get(clientId) === anim) activeAnims.delete(clientId);
              };
              anim.addEventListener("finish", finish, { once: true });
              anim.addEventListener("cancel", finish, { once: true });
            }
          }
        }

        const awarenessStates = awareness.getStates();
        for (const [clientId, anchor] of anchors) {
          if (seenClients.has(clientId)) continue;
          if (!awarenessStates.has(clientId) || now - anchor.at > CURSOR_GLIDE_MAX_AGE_MS) {
            anchors.delete(clientId);
            activeAnims.get(clientId)?.cancel();
            activeAnims.delete(clientId);
            clearTyping(clientId);
          }
        }
      };

      return {
        update: sync,
        destroy: () => {
          cancelAllAnims();
          for (const timer of typingTimers.values()) window.clearTimeout(timer);
          typingTimers.clear();
          anchors.clear();
          scrollTarget?.removeEventListener("scroll", handleScroll);
          scrollTarget = null;
        },
      };
    },
  });
}

/**
 * What someone else just wrote, tinted in their caret's colour and fading out
 * (pages-live-document.md §3.1), so a person sees where an Agent or another
 * person is changing the page. Each change is kept as Yjs positions of the
 * items they added, because a remote update redraws the whole document.
 */
interface RemoteChange { client: number; from: Y.RelativePosition; to: Y.RelativePosition; node: boolean; at: number }

export const REMOTE_CHANGE_MS = 4000;
/**
 * An Agent's change stays marked far longer, over its whole paragraph, as a highlighter marks it: whoever
 * looks up from their own typing still sees what it wrote and where. Its presence names what it wrote, so
 * the mark lasts PAGE_AGENT_INK_MS, also for whoever opens the page meanwhile; an Agent whose presence does
 * not is marked from the words that arrived, this long.
 */
export const AGENT_CHANGE_MS = 20_000;
const remoteChangesKey = new PluginKey<DecorationSet>("page-remote-changes");

function appendBlockChangeDecoration(
  decorations: Decoration[], state: EditorState, from: number, attrs: Record<string, string>,
): void {
  const node = state.doc.nodeAt(from);
  if (node && !node.isText) decorations.push(Decoration.node(from, from + node.nodeSize, attrs));
}

type RemoteUser = { color?: string; kind?: string };

function remoteUser(awareness: Awareness, client: number): RemoteUser | undefined {
  return (awareness.getStates().get(client) as { user?: RemoteUser } | undefined)?.user;
}

/** How long a change stays marked: an Agent's for longer than a person's. */
function changeLife(awareness: Awareness, change: RemoteChange): number {
  return remoteUser(awareness, change.client)?.kind === "agent" ? AGENT_CHANGE_MS : REMOTE_CHANGE_MS;
}

/** The paragraph (or heading, list item…) holding `pos`, as the range of its text, or null outside text. */
function textblockAt(state: EditorState, pos: number): { from: number; to: number } | null {
  const $pos = state.doc.resolve(Math.min(Math.max(pos, 0), state.doc.content.size));
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.isTextblock) return node.content.size ? { from: $pos.start(depth), to: $pos.end(depth) } : null;
  }
  const after = $pos.nodeAfter;
  return after?.isTextblock && after.content.size ? { from: $pos.pos + 1, to: $pos.pos + after.nodeSize - 1 } : null;
}

function remoteChangeDecorations(state: EditorState, fragment: Y.XmlFragment, awareness: Awareness,
  changes: readonly RemoteChange[], now: number): DecorationSet {
  const mapping = yMapping(state);
  if (!mapping || !fragment.doc) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  // Each paragraph an Agent is writing or just wrote, highlighted whole in its colour: steady while its
  // caret is there writing, then held for PAGE_AGENT_INK_MS after its last word before it fades.
  const inked = new Map<number, { to: number; color: string; client: number; at: number | null; brief: boolean }>();
  const ink = (range: { from: number; to: number } | null, client: number, color: string, at: number | null,
    brief = false) => {
    if (!range) return;
    const had = inked.get(range.from);
    if (had && (had.at === null || (at !== null && had.at >= at))) return;
    inked.set(range.from, { to: range.to, color, client, at, brief });
  };
  // Agents whose presence names what they wrote: their marks come from it, for whoever opens the page too.
  const naming = new Set<number>();
  for (const [clientId, raw] of awareness.getStates()) {
    const present = raw as { user?: RemoteUser; activity?: unknown; cursor?: { head?: unknown } | null; wrote?: unknown };
    if (clientId === awareness.clientID || present.user?.kind !== "agent" || !present.user.color) continue;
    const color = present.user.color;
    if (Array.isArray(present.wrote)) {
      naming.add(clientId);
      for (const change of present.wrote as Array<{ from?: unknown; to?: unknown; at?: unknown }>) {
        if (typeof change.at !== "number" || now - change.at >= PAGE_AGENT_INK_MS) continue;
        const from = anchorPosition(state, fragment, change.from);
        const to = anchorPosition(state, fragment, change.to);
        if (from === null || to === null || to < from) continue;
        const at = change.at;
        state.doc.nodesBetween(from, Math.min(to + 1, state.doc.content.size), (node, pos) => {
          if (!node.isTextblock) return true;
          if (node.content.size) ink({ from: pos + 1, to: pos + node.nodeSize - 1 }, clientId, color, at);
          return false;
        });
      }
    }
    if (present.activity !== "writing" || !present.cursor?.head) continue;
    const at = anchorPosition(state, fragment, present.cursor.head);
    if (at !== null) ink(textblockAt(state, at), clientId, color, null);
  }
  for (const change of changes) {
    const user = remoteUser(awareness, change.client);
    // Text from someone who has left, or the session's own merges, is not anyone's to mark.
    if (!user?.color) continue;
    const resolve = (position: Y.RelativePosition) => {
      try {
        return relativePositionToAbsolutePosition(fragment.doc!, fragment, position, mapping as never);
      } catch {
        return null;
      }
    };
    const from = resolve(change.from);
    if (from === null || from >= state.doc.content.size) continue;
    if (user.kind === "agent" && !naming.has(change.client)) {
      ink(textblockAt(state, change.node ? from + 1 : from), change.client, user.color, change.at, true);
    }
    // An Agent's new block is marked by the ink over its paragraph, not tinted whole as well.
    if (now - change.at >= REMOTE_CHANGE_MS || (change.node && user.kind === "agent")) continue;
    const attrs: Record<string, string> = { class: "page-remote-change", "data-client": String(change.client),
      style: `--page-change-color: ${user.color}; --page-words-delay: -${Math.max(0, now - change.at)}ms`,
      ...(user.kind === "agent" ? { "data-agent": "" } : {}) };
    if (change.node) {
      // A new paragraph or heading is tinted on its words, as typing is, not as a band across the page; a
      // new table or embed, which has no line of words, is tinted whole.
      const words = state.doc.nodeAt(from)?.isTextblock ? textblockAt(state, from + 1) : null;
      if (words) decorations.push(Decoration.inline(words.from, words.to, attrs));
      else if (!state.doc.nodeAt(from)?.isTextblock) appendBlockChangeDecoration(decorations, state, from, attrs);
      continue;
    }
    const to = resolve(change.to);
    if (to !== null && to > from && to <= state.doc.content.size) decorations.push(Decoration.inline(from, to, attrs));
  }
  for (const [from, { to, color, client, at, brief }] of inked) {
    const style = `--page-change-color: ${color}${at === null ? "" : `; --page-ink-delay: -${Math.max(0, now - at)}ms`}`;
    const state = at === null ? " is-writing" : brief ? " is-brief" : "";
    decorations.push(Decoration.inline(from, to, { class: `page-agent-ink${state}`, "data-client": String(client), style }));
  }
  return DecorationSet.create(state.doc, decorations);
}

function remoteChanges(fragment: Y.XmlFragment, awareness: Awareness): Plugin {
  let changes: RemoteChange[] = [];
  return new Plugin({
    key: remoteChangesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, value, _old, state) => tr.docChanged || tr.getMeta(remoteChangesKey)
        ? remoteChangeDecorations(state, fragment, awareness, changes, Date.now()) : value,
    },
    props: { decorations: (state) => remoteChangesKey.getState(state) },
    view: (view) => {
      let expiry = 0;
      let redraw = 0;
      const refresh = () => {
        if (redraw) return;
        // After the sync plugin has put the update into the editor, so the positions resolve against it.
        redraw = requestAnimationFrame(() => {
          redraw = 0;
          const now = Date.now();
          changes = changes.filter((change) => now - change.at < changeLife(awareness, change));
          view.dispatch(view.state.tr.setMeta(remoteChangesKey, true));
          window.clearTimeout(expiry);
          // Redrawn when the next mark ends: a person's words leave their tint, or an Agent's paragraph its ink.
          const next = Math.min(...changes.flatMap((change) => [change.at + REMOTE_CHANGE_MS, change.at + changeLife(awareness, change)])
            .filter((end) => end > now));
          if (Number.isFinite(next)) expiry = window.setTimeout(refresh, next - now + 20);
        });
      };
      const observe = (events: Array<Y.YEvent<Y.XmlElement | Y.XmlText | Y.XmlFragment>>, transaction: Y.Transaction) => {
        // The update that first fills the document is the page arriving, not anyone writing.
        if (transaction.local || transaction.beforeState.size === 0) return;
        const at = Date.now();
        for (const event of events) {
          // A text event reports no added items in `changes`, so each type's items are asked directly.
          for (let item = event.target._start; item; item = item.right) {
            if (item.deleted || !item.countable || !event.adds(item)) continue;
            const { client, clock } = item.id;
            const node = item.content instanceof Y.ContentType;
            changes.push({ client, node, at, from: Y.createRelativePositionFromJSON({ item: { client, clock } }),
              to: Y.createRelativePositionFromJSON({ item: { client, clock: clock + item.length - 1 }, assoc: -1 }) });
          }
        }
        // Someone typing adds an item per keystroke; the newest few hundred are plenty to draw.
        if (changes.length > 400) changes = changes.slice(-400);
        refresh();
      };
      // An Agent's change can arrive before the presence that names it, and the paragraph it writes in
      // follows its caret.
      const presenceChanged = () => refresh();
      fragment.observeDeep(observe);
      awareness.on("change", presenceChanged);
      return {
        destroy: () => {
          fragment.unobserveDeep(observe);
          awareness.off("change", presenceChanged);
          cancelAnimationFrame(redraw);
          window.clearTimeout(expiry);
        },
      };
    },
  });
}

/**
 * Room at the right edge beside a change, where what to do with it stands over the text's edge on a phone
 * or a narrow window: the lines beside it end short of it, so no word runs under it.
 */
export function edgeRoom(beside: "suggestion"): HTMLElement {
  const element = document.createElement("span");
  element.className = `page-edge-room is-${beside}`;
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
  const presenceOf = (clientId: number) => {
    const state = input.awareness.getStates().get(clientId);
    return state ? input.cursorPresence()(state) : null;
  };
  return [
    ySyncPlugin(input.fragment),
    yCursorPlugin(input.awareness, {
      awarenessStateFilter: (own: number, clientId: number) => {
        if (!isPrimaryAgentAwarenessClient(input.awareness.getStates(), clientId, {
          ownClientId: own,
          presenceOf,
          meta: input.awareness.meta,
        })) {
          return false;
        }
        const state = input.awareness.getStates().get(clientId) as { commentId?: unknown } | undefined;
        if (typeof state?.commentId === "string" && state.commentId.trim()) {
          const openIds = input.openCommentIds?.();
          if (openIds?.has(state.commentId.trim())) return false;
        }
        return true;
      },
      cursorBuilder: (user, clientId) => {
        const state = input.awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
        const appearance = state ? input.cursorAppearance?.()?.(state) : undefined;
        const activity = typeof state?.activity === "string" ? state.activity : undefined;
        return namedCursor(
          user,
          clientId,
          presenceOf(clientId) === "idle",
          activity ? { ...appearance, activity } : appearance,
        );
      },
      selectionBuilder: (user) => buildUnifiedPageSelectionAttrs(user),
    }),
    cursorActivity(input.awareness),
    cursorIdle(presenceOf),
    cursorStatus(input.awareness),
    cursorGlide(input.awareness),
    ...pageUndo(input.fragment, input.session, input.awareness, input.onChanges),
    new Plugin({ props: { handleKeyDown: input.handleKeyDown } }),
    typoraKeymap(),
    pageTriggers(),
    markdownShortcuts(),
    syntaxPlugin(),
    codeHighlight(),
    taskShortcut,
    pageMediaPaste({ upload: input.uploadMedia, local: input.localMedia, onFailure: input.onMediaFailure }),
    pasteLink,
    editorKeymap(),
    keymap(baseKeymap),
    dropCursor(),
    gapCursor(),
    tableEditing(),
    tableCells(),
    tableHorizontalScrollPlugin(),
    placeholder(input.placeholder),
    presence(input.awareness, input.onBlockChange),
    discussionOverlay(input.fragment, input.openConversation, input.focusConversation),
    ...(input.extraPlugins ?? []),
    remoteChanges(input.fragment, input.awareness),
    programChips(input.openConversation, input.onProgramsPresent, input.onAnswerOpenCard),
    referenceChips(input.references),
    githubFileEmbeds(input.readGitHubFile),
  ];
}

export function nodeViews(media: () => PageMediaSource | undefined) {
  return {
    list_item: (node: DocNode, view: EditorView, getPos: () => number | undefined) => new ListItemView(node, view, getPos),
    image: imageView(media),
    // Same scroll wrapper as Channel Markdown / LiveBlockEditor so wide paper tables
    // keep a real overflow-x scrollport instead of clipping under the reading column.
    table: liveBlockTableView(),
  };
}

/** Shared ProseMirror selection context fed into Z3-proved `selectionToolbarCapabilities`. */
export function readEditorSelectionContext(state: EditorState): {
  readonly whollyInCodeBlock: boolean;
  readonly hasInlineCodeMark: boolean;
  readonly quoteLen: number;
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
    quoteLen: quote.length,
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
