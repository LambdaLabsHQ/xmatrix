import { pageSchema } from "@xmatrix/protocol/page-document";
import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, wrapInList } from "prosemirror-schema-list";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import {
  addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, tableEditing,
} from "prosemirror-tables";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "prosemirror-view";
import {
  relativePositionToAbsolutePosition, yCursorPlugin, ySyncPlugin, ySyncPluginKey,
} from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { liveBlockTableView, tableHorizontalScrollPlugin } from "@/components/dashboard/live-block-node-views";
import { buildPageCursorElement } from "@/components/pages/collaborative-cursor";
import { codeHighlight } from "@/components/pages/page-code-highlight";
import {
  buildUnifiedPageSelectionAttrs,
  formatPageAwarenessActivity,
  isPrimaryAgentAwarenessClient,
  syncPageCursorStatusNode,
  type PageCursorAwarenessUser,
  type PageCursorRenderOptions,
} from "@/components/pages/page-cursor-dom";
import { markdownShortcuts, typoraKeymap } from "@/components/pages/page-editor-syntax";
import { referenceChips, type PageReferenceTargets } from "@/components/pages/page-reference-chips";
import { tableCells } from "@/components/pages/page-table-cells-plugin";

export { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, isInTable };

const { nodes, marks } = pageSchema;

export type BlockKind = "paragraph" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "quote" | "code";

/** How someone else's caret shows, from their awareness: hidden, active, or idle. */
export type CursorPresence = (state: object) => "active" | "idle" | null;

/** Resolves collaborator avatar options for an awareness state when drawing its unified cursor. */
export type CursorAppearanceResolver = (state: object) => PageCursorRenderOptions | undefined;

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
      case "paragraph":
        return inList
          ? liftListItem(nodes.list_item)(state, dispatch, view)
          : setBlockType(nodes.paragraph)(state, dispatch, view);
      case "h1":
      case "h2":
      case "h3":
        return setBlockType(nodes.heading, { level: Number(kind[1]) })(state, dispatch, view);
      case "code":
        return setBlockType(nodes.code_block)(state, dispatch, view);
      case "quote":
        return wrapIn(nodes.blockquote)(state, dispatch, view);
      case "task":
        if (inList) return setTask(false)(state, dispatch, view);
        return wrapInList(nodes.bullet_list)(state, dispatch && ((tr) => dispatch(markTasks(tr))), view);
      case "bullet":
      case "ordered": {
        const type = kind === "bullet" ? nodes.bullet_list : nodes.ordered_list;
        if (inList) {
          const depth = listItemDepth(state)! - 1;
          const { $from } = state.selection;
          const tr = state.tr.setNodeMarkup(
            $from.before(depth),
            type,
            type === nodes.ordered_list
              ? { order: 1, tight: $from.node(depth).attrs.tight }
              : { tight: $from.node(depth).attrs.tight },
          );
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
    return state.tr
      .delete($from.start(), $from.pos)
      .setNodeMarkup($from.before($from.depth - 1), undefined, { ...item.attrs, checked: match[1] === "x" });
  },
});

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
        this.view.dispatch(
          this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, checked: !this.node.attrs.checked }),
        );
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

/** Shared hard-break command used by Shift+Enter (and Mod+Enter in whole-document mode). */
export const hardBreakCommand: Command = chainCommands(exitCode, (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());
  return true;
});

/** Shared formatting & structure keymap bindings consumed by both Memory and Flow editors. */
export function buildSharedFormattingBindings(
  overrides: Record<string, Command> = {},
): Record<string, Command> {
  return {
    "Mod-b": toggleMark(marks.strong),
    "Mod-i": toggleMark(marks.em),
    "Mod-e": toggleMark(marks.code),
    "Mod-Shift-s": toggleMark(marks.strike),
    "Shift-Mod-x": toggleMark(marks.strike),
    "Mod-Alt-0": setBlockKind("paragraph"),
    "Mod-Alt-1": setBlockKind("h1"),
    "Mod-Alt-2": setBlockKind("h2"),
    "Mod-Alt-3": setBlockKind("h3"),
    "Shift-Mod-7": setBlockKind("ordered"),
    "Shift-Mod-8": setBlockKind("bullet"),
    "Shift-Mod-9": setBlockKind("task"),
    "Shift-Enter": hardBreakCommand,
    Tab: chainCommands(goToNextCell(1), sinkListItem(nodes.list_item)),
    "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(nodes.list_item)),
    ...overrides,
  };
}

/** Shared markdown, table, reference-chip, and base editing plugin core for both Memory and Flow. */
export function buildSharedMarkdownPlugins(options: {
  readonly references: () => PageReferenceTargets | undefined;
  readonly preMarkdownPlugins?: readonly Plugin[];
  readonly postMarkdownPlugins?: readonly Plugin[];
  readonly preBaseKeymapPlugins?: readonly Plugin[];
}): Plugin[] {
  return [
    typoraKeymap(),
    ...(options.preMarkdownPlugins ?? []),
    markdownShortcuts(),
    taskShortcut,
    pasteLink,
    codeHighlight(),
    tableEditing(),
    tableCells(),
    tableHorizontalScrollPlugin(),
    referenceChips(options.references),
    ...(options.postMarkdownPlugins ?? []),
    ...(options.preBaseKeymapPlugins ?? []),
    keymap(baseKeymap),
    dropCursor(),
    gapCursor(),
  ];
}

/** Shared NodeView map (`list_item` task checkboxes + horizontal-scrolling `table`) with host overrides. */
export function createSharedDocumentNodeViews<
  TExtra extends Record<string, (node: DocNode, view: EditorView, getPos: () => number | undefined) => NodeView>,
>(extra: TExtra) {
  return {
    list_item: (node: DocNode, view: EditorView, getPos: () => number | undefined) => new ListItemView(node, view, getPos),
    table: liveBlockTableView(),
    ...extra,
  };
}

export function yMapping(state: EditorState): Map<unknown, unknown> | null {
  const sync = ySyncPluginKey.getState(state) as { binding?: { mapping: Map<unknown, unknown> } } | undefined;
  return sync?.binding?.mapping ?? null;
}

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

function cursorIdle(presenceOf: (clientId: number) => "active" | "idle" | null): Plugin {
  return everyCaret((cursor, clientId) => cursor.classList.toggle("is-idle", presenceOf(clientId) === "idle"));
}

function cursorStatus(awareness: Awareness, defaultActivity?: string): Plugin {
  return everyCaret((cursor, clientId) => {
    const state = awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
    const activity = typeof state?.activity === "string" ? state.activity : defaultActivity;
    const isIdle = cursor.classList.contains("is-idle");
    cursor.toggleAttribute(
      "data-live",
      !isIdle && (activity === "editing" || activity === "writing" || activity === "thinking"),
    );
    syncPageCursorStatusNode(cursor, formatPageAwarenessActivity(activity, isIdle));
  });
}

function cursorActivity(awareness: Awareness): Plugin {
  return new Plugin({
    view: (view) => {
      const changed = ({ updated, added }: { updated: number[]; added: number[] }) => {
        for (const clientId of [...added, ...updated]) {
          for (const cursor of view.dom.querySelectorAll<HTMLElement>(`.ProseMirror-yjs-cursor[data-client="${clientId}"]`)) {
            cursor.classList.remove("is-active");
            requestAnimationFrame(() => cursor.classList.add("is-active"));
          }
        }
      };
      awareness.on("change", changed);
      return { destroy: () => awareness.off("change", changed) };
    },
  });
}

/**
 * Shared Yjs collaborative cursor stack used by both Memory and Flow CRDT sessions:
 * `ySyncPlugin` + `yCursorPlugin` (Single-Attention Axiom + unified 24px solid pill) +
 * live activity/idle/status sync (`· 在看` / `· 正在改` / `· 正在写` / `· 思考中`).
 */
export function buildSharedYjsCursorPlugins(
  fragment: Y.XmlFragment,
  awareness: Awareness,
  options: {
    readonly cursorPresence?: () => CursorPresence;
    readonly cursorAppearance?: () => CursorAppearanceResolver | undefined;
    readonly defaultActivity?: string;
    readonly openCommentIds?: () => ReadonlySet<string>;
  } = {},
): Plugin[] {
  const presenceOf = (clientId: number): "active" | "idle" | null => {
    const state = awareness.getStates().get(clientId);
    if (!state) return null;
    if (options.cursorPresence) return options.cursorPresence()(state);
    return (state as { idle?: unknown }).idle ? "idle" : "active";
  };

  return [
    ySyncPlugin(fragment),
    yCursorPlugin(awareness, {
      awarenessStateFilter: (own: number, clientId: number) => {
        if (
          !isPrimaryAgentAwarenessClient(awareness.getStates(), clientId, {
            ownClientId: own,
            presenceOf,
            meta: awareness.meta,
          })
        ) {
          return false;
        }
        const state = awareness.getStates().get(clientId) as { commentId?: unknown } | undefined;
        if (typeof state?.commentId === "string" && state.commentId.trim()) {
          const openIds = options.openCommentIds?.();
          if (openIds?.has(state.commentId.trim())) return false;
        }
        return true;
      },
      cursorBuilder: (user, clientId) => {
        const state = awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
        const appearance = state ? options.cursorAppearance?.()?.(state) : undefined;
        const activity = typeof state?.activity === "string" ? state.activity : options.defaultActivity;
        return buildPageCursorElement(
          user as PageCursorAwarenessUser,
          clientId,
          presenceOf(clientId) === "idle",
          activity ? { ...appearance, activity } : appearance,
        );
      },
      selectionBuilder: (user) => buildUnifiedPageSelectionAttrs(user),
    }),
    cursorActivity(awareness),
    cursorIdle(presenceOf),
    cursorStatus(awareness, options.defaultActivity),
  ];
}

/** Duration (ms) a newly arriving remote edit stays softly tinted before returning to clean paper. */
export const REMOTE_CHANGE_MS = 4000;

interface RemoteChange {
  readonly client: number;
  readonly from: Y.RelativePosition;
  readonly to: Y.RelativePosition;
  readonly node: boolean;
  readonly at: number;
}

const remoteChangesKey = new PluginKey<DecorationSet>("document-remote-changes");

type RemoteUser = { color?: string; kind?: string };

function remoteUser(awareness: Awareness, client: number): RemoteUser | undefined {
  return (awareness.getStates().get(client) as { user?: RemoteUser } | undefined)?.user;
}

function textblockAt(state: EditorState, pos: number): { from: number; to: number } | null {
  const $pos = state.doc.resolve(Math.min(Math.max(pos, 0), state.doc.content.size));
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.isTextblock) return node.content.size ? { from: $pos.start(depth), to: $pos.end(depth) } : null;
  }
  const after = $pos.nodeAfter;
  return after?.isTextblock && after.content.size ? { from: $pos.pos + 1, to: $pos.pos + after.nodeSize - 1 } : null;
}

function buildRemoteChangeDecorations(
  state: EditorState,
  fragment: Y.XmlFragment,
  awareness: Awareness,
  changes: readonly RemoteChange[],
  now: number,
): DecorationSet {
  const mapping = yMapping(state);
  if (!mapping || !fragment.doc || changes.length === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  for (const change of changes) {
    if (now - change.at >= REMOTE_CHANGE_MS) continue;
    const user = remoteUser(awareness, change.client);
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
    const attrs: Record<string, string> = {
      class: "page-remote-change",
      "data-client": String(change.client),
      style: `--page-change-color: ${user.color}; --page-words-delay: -${Math.max(0, now - change.at)}ms`,
      ...(user.kind === "agent" ? { "data-agent": "" } : {}),
    };
    if (change.node) {
      const nodeAtFrom = state.doc.nodeAt(from);
      const words = nodeAtFrom?.isTextblock ? textblockAt(state, from + 1) : null;
      if (words) {
        decorations.push(Decoration.inline(words.from, words.to, attrs));
      } else if (nodeAtFrom && !nodeAtFrom.isText && !nodeAtFrom.isTextblock) {
        decorations.push(Decoration.node(from, from + nodeAtFrom.nodeSize, attrs));
      }
      continue;
    }
    const to = resolve(change.to);
    if (to !== null && to > from && to <= state.doc.content.size) {
      decorations.push(Decoration.inline(from, to, attrs));
    }
  }
  return DecorationSet.create(state.doc, decorations);
}

/**
 * Unified transient remote-edit tint shared by Memory and Flow CRDT sessions.
 * Softly tints only the exact incoming words (for both Humans and Agents) for
 * `REMOTE_CHANGE_MS` (4s) and then returns the surface to clean warm paper,
 * eliminating the legacy 5-minute full-paragraph/table `page-agent-ink` wash.
 */
export function documentRemoteChanges(fragment: Y.XmlFragment, awareness: Awareness): Plugin {
  let changes: RemoteChange[] = [];
  return new Plugin({
    key: remoteChangesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, value, _old, state) =>
        tr.docChanged || tr.getMeta(remoteChangesKey)
          ? buildRemoteChangeDecorations(state, fragment, awareness, changes, Date.now())
          : value,
    },
    props: { decorations: (state) => remoteChangesKey.getState(state) },
    view: (view) => {
      let expiry = 0;
      let redraw = 0;
      const refresh = () => {
        if (redraw) return;
        redraw = requestAnimationFrame(() => {
          redraw = 0;
          if (view.isDestroyed) return;
          const now = Date.now();
          changes = changes.filter((change) => now - change.at < REMOTE_CHANGE_MS);
          view.dispatch(view.state.tr.setMeta(remoteChangesKey, true));
          window.clearTimeout(expiry);
          const next = Math.min(...changes.map((change) => change.at + REMOTE_CHANGE_MS).filter((end) => end > now));
          if (Number.isFinite(next)) expiry = window.setTimeout(refresh, next - now + 20);
        });
      };
      const observe = (
        events: Array<Y.YEvent<Y.XmlElement | Y.XmlText | Y.XmlFragment>>,
        transaction: Y.Transaction,
      ) => {
        if (transaction.local || transaction.beforeState.size === 0) return;
        const at = Date.now();
        for (const event of events) {
          for (let item = event.target._start; item; item = item.right) {
            if (item.deleted || !item.countable || !event.adds(item)) continue;
            const { client, clock } = item.id;
            const node = item.content instanceof Y.ContentType;
            changes.push({
              client,
              node,
              at,
              from: Y.createRelativePositionFromJSON({ item: { client, clock } }),
              to: Y.createRelativePositionFromJSON({ item: { client, clock: clock + item.length - 1 }, assoc: -1 }),
            });
          }
        }
        if (changes.length > 400) changes = changes.slice(-400);
        refresh();
      };
      const presenceChanged = () => {
        if (changes.length > 0) refresh();
      };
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
