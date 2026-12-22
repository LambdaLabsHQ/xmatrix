import { sealDocumentCommand, sealKeymapCommands } from "./document-transaction";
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
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  yCursorPluginKey,
  ySyncPlugin,
  ySyncPluginKey,
} from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { liveBlockTableView, tableHorizontalScrollPlugin } from "@/components/dashboard/live-block-node-views";
import { rememberTaskPress, taskPressMatches } from "@/components/dashboard/task-checkbox-edit";
import { buildPageCursorElement } from "@/components/pages/collaborative-cursor";
import { computeCursorGlide, CURSOR_GLIDE_MAX_AGE_MS, findVerticalScrollContainer } from "@/components/pages/cursor-motion";
import { observeFloatingCursorFlags } from "@/components/pages/floating-cursor-flags";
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
import { observeAnimationVisibility } from "@/components/ui/animation-visibility";
import {
  findFocusedTaskItemIndex,
  resolveTaskHeaderTone,
  resolveTaskStepState,
  summarizeTaskItems,
  type TaskItemPosRange,
  type TaskListSummary,
  type TaskStepState,
} from "./task-list-model";
import {
  TASK_CARD_CLASS,
  TASK_LIST_CLASS,
  TASK_LIST_HAS_ACTIVE_CLASS,
  TASK_SUBLIST_CLASS,
  taskCheckboxClass,
} from "./task-card-classes";
import {
  createTaskCardHeaderDom,
  syncTaskCardHeaderDom,
  type TaskCardHeaderRefs,
} from "./task-card-dom";
import { taskListFoldKey, type DocumentBlockFoldStore } from "./block-fold-store";
import { isElementOwnedByEditorRoot, isTargetOwnedByEditorDom } from "./editor-foreign-ui";
import { attributedQuotePlugin } from "./attributed-quote-dom";
import { BlockquoteCalloutView, calloutMarkerPlugin } from "./callout-dom";
import { liveBlockMediaSelectionPlugin } from "./flow-media-selection";
import { mathBlockFocusPlugin, mathBlockNodeView, mathInlineNodeView } from "./math-node-views";

export { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, isInTable };

const { nodes, marks } = pageSchema;

export type BlockKind = "paragraph" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "quote" | "code";
export type CursorPresence = (state: object) => "active" | "idle" | null;
export type CursorAppearanceResolver = (state: object) => PageCursorRenderOptions | undefined;

type YSyncPluginState = {
  doc?: Y.Doc;
  type?: Y.XmlFragment;
  snapshot?: unknown;
  prevSnapshot?: unknown;
  isChangeOrigin?: boolean;
  binding?: { mapping: Map<unknown, unknown> };
};

function getYSyncState(state: EditorState): YSyncPluginState | undefined {
  return ySyncPluginKey.getState(state) as YSyncPluginState | undefined;
}

function listItemDepth(state: EditorState): number | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === nodes.list_item) return depth;
  return null;
}

export function blockKind(state: EditorState): BlockKind {
  const { $from } = state.selection;
  const item = listItemDepth(state);
  if (item !== null) {
    if ($from.node(item).attrs.checked !== null) return "task";
    return $from.node(item - 1).type === nodes.ordered_list ? "ordered" : "bullet";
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
        return (inList ? liftListItem(nodes.list_item) : setBlockType(nodes.paragraph))(state, dispatch, view);
      case "h1":
      case "h2":
      case "h3":
        return setBlockType(nodes.heading, { level: Number(kind[1]) })(state, dispatch, view);
      case "code":
        return setBlockType(nodes.code_block)(state, dispatch, view);
      case "quote":
        return wrapIn(nodes.blockquote)(state, dispatch, view);
      case "task":
        return inList
          ? setTask(false)(state, dispatch, view)
          : wrapInList(nodes.bullet_list)(state, dispatch && ((tr) => dispatch(markTasks(tr))), view);
      case "bullet":
      case "ordered": {
        const type = kind === "bullet" ? nodes.bullet_list : nodes.ordered_list;
        if (!inList) return wrapInList(type)(state, dispatch, view);
        const depth = listItemDepth(state)! - 1;
        const { $from } = state.selection;
        const tight = $from.node(depth).attrs.tight;
        const tr = state.tr.setNodeMarkup($from.before(depth), type, type === nodes.ordered_list ? {
          order: 1,
          tight,
        } : { tight });
        $from.node(depth).forEach((item, offset) => {
          if (item.attrs.checked !== null) {
            tr.setNodeMarkup($from.start(depth) + offset, undefined, { ...item.attrs, checked: null });
          }
        });
        dispatch?.(tr);
        return true;
      }
    }
  };
}

export const insertRule: Command = (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(nodes.horizontal_rule.create()).scrollIntoView());
  return true;
};

export const insertTable: Command = (state, dispatch) => {
  const row = (header: boolean) => {
    const cell = header ? nodes.table_header : nodes.table_cell;
    return nodes.table_row.create(null, [cell.create(), cell.create(), cell.create()]);
  };
  if (!dispatch) return true;
  const tr = state.tr.replaceSelectionWith(nodes.table.create(null, [row(true), row(false), row(false)]));
  const inserted = tr.mapping.map(state.selection.from, -1);
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(inserted + 3))).scrollIntoView());
  return true;
};

export function setLink(href: string): Command {
  return (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (!dispatch) return true;
    const trimmed = href.trim();
    if (empty) {
      if (!trimmed) return false;
      dispatch(state.tr.replaceSelectionWith(state.schema.text(trimmed, [marks.link.create({ href: trimmed })]), false));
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
      view.dispatch(sealDocumentCommand(view.state.tr.addMark(from, to, marks.link.create({ href: text }))));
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
    return sealDocumentCommand(state.tr
      .delete($from.start(), $from.pos)
      .setNodeMarkup($from.before($from.depth - 1), undefined, { ...item.attrs, checked: match[1] === "x" }));
  },
});

export interface TaskPlanLiveState {
  readonly liveWorking: boolean;
  readonly focusedAgentPmPos: number | null;
}

export const EMPTY_TASK_PLAN_LIVE_STATE: TaskPlanLiveState = { liveWorking: false, focusedAgentPmPos: null };
export const taskPlanLiveKey = new PluginKey<TaskPlanLiveState>("task-plan-live");

const bulletListViewsByEditor = new WeakMap<EditorView, Set<BulletListView>>();
const taskPlanLiveStatesEqual = (a: TaskPlanLiveState, b: TaskPlanLiveState) =>
  a.liveWorking === b.liveWorking && a.focusedAgentPmPos === b.focusedAgentPmPos;

export function taskPlanLivePlugin(getLiveState?: (doc: DocNode) => TaskPlanLiveState): Plugin<TaskPlanLiveState> {
  return new Plugin<TaskPlanLiveState>({
    key: taskPlanLiveKey,
    state: {
      init: (_config, state) => (getLiveState ? getLiveState(state.doc) : EMPTY_TASK_PLAN_LIVE_STATE),
      apply(tr, prev, _oldState, newState) {
        const meta = tr.getMeta(taskPlanLiveKey) as TaskPlanLiveState | undefined;
        const next = meta ?? (tr.docChanged && getLiveState ? getLiveState(newState.doc) : prev);
        return taskPlanLiveStatesEqual(prev, next) ? prev : next;
      },
    },
    view: () => ({
      update(view, prevState) {
        const prevLive = taskPlanLiveKey.getState(prevState) ?? EMPTY_TASK_PLAN_LIVE_STATE;
        const nextLive = taskPlanLiveKey.getState(view.state) ?? EMPTY_TASK_PLAN_LIVE_STATE;
        if (taskPlanLiveStatesEqual(prevLive, nextLive) && view.state.doc.eq(prevState.doc)) return;
        const views = bulletListViewsByEditor.get(view);
        if (views) for (const listView of views) listView.syncLiveState();
      },
    }),
  });
}

function checkedStatesOfBulletList(node: DocNode): (boolean | null)[] {
  const states: (boolean | null)[] = [];
  node.forEach((child) => {
    states.push(child.type === nodes.list_item
      ? (child.attrs.checked === true ? true : child.attrs.checked === false ? false : null)
      : null);
  });
  return states;
}

function resolveBulletListTaskSummary(
  view: EditorView,
  bulletListNode: DocNode,
  bulletListPos: number | undefined,
  nested: boolean,
): TaskListSummary {
  const states = checkedStatesOfBulletList(bulletListNode);
  const live = taskPlanLiveKey.getState(view.state) ?? EMPTY_TASK_PLAN_LIVE_STATE;
  let preferredActiveIndex: number | null = null;
  if (live.liveWorking && live.focusedAgentPmPos !== null && typeof bulletListPos === "number") {
    const itemRanges: TaskItemPosRange[] = [];
    let childPos = bulletListPos + 1;
    bulletListNode.forEach((child) => {
      itemRanges.push({ start: childPos, end: childPos + child.nodeSize });
      childPos += child.nodeSize;
    });
    preferredActiveIndex = findFocusedTaskItemIndex(itemRanges, live.focusedAgentPmPos);
  }
  return summarizeTaskItems(states, { liveWorking: live.liveWorking, preferredActiveIndex, nested });
}

function hasAncestorListItem(doc: DocNode, pos: number, startDepthOffset = 0): boolean {
  const $pos = doc.resolve(pos);
  for (let depth = $pos.depth - startDepthOffset; depth > 0; depth -= 1) {
    if ($pos.node(depth).type === nodes.list_item) return true;
  }
  return false;
}

function resolveListItemTaskStepState(
  view: EditorView,
  getPos: () => number | undefined,
  node: DocNode,
): TaskStepState {
  if (node.attrs.checked === true) return "done";
  if (node.attrs.checked !== false) return "pending";
  const pos = getPos();
  if (typeof pos !== "number" || pos < 0 || pos > view.state.doc.content.size) return "pending";
  const $pos = view.state.doc.resolve(pos);
  if ($pos.depth < 1 || $pos.parent.type !== nodes.bullet_list) return "pending";
  const summary = resolveBulletListTaskSummary(view, $pos.parent, $pos.before(), hasAncestorListItem(view.state.doc, pos, 1));
  return resolveTaskStepState(false, $pos.index(), summary.activeIndex);
}

function syncTaskCheckboxDom(box: HTMLInputElement, checked: boolean, stepState: TaskStepState): void {
  box.checked = checked;
  box.dataset.taskCheckbox = checked ? "checked" : "unchecked";
  if (box.dataset.stepState !== stepState) box.dataset.stepState = stepState;
  const nextClass = taskCheckboxClass(stepState) ?? "";
  if (box.className !== nextClass) box.className = nextClass;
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
    const stepState = task ? resolveListItemTaskStepState(this.view, this.getPos, this.node) : null;
    this.dom.className = task ? "page-task" : "";
    this.dom.dataset.checked = task ? String(this.node.attrs.checked) : "";
    this.dom.dataset.stepState = stepState ?? "";
    this.box = null;
    if (task && stepState) {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.contentEditable = "false";
      syncTaskCheckboxDom(box, this.node.attrs.checked === true, stepState);
      box.addEventListener("pointerdown", () => rememberTaskPress(box, this.view.state.doc));
      box.addEventListener("mousedown", (event) => event.preventDefault());
      box.addEventListener("click", (event) => {
        event.preventDefault();
        const pos = this.getPos();
        if (pos === undefined || !this.view.editable || !taskPressMatches(box, this.view.state.doc)) return;
        this.view.dispatch(
          sealDocumentCommand(this.view.state.tr
            .setNodeMarkup(pos, undefined, { ...this.node.attrs, checked: !this.node.attrs.checked })
            .setMeta("liveBlockTaskToggle", true)),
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
    const task = node.attrs.checked !== null;
    const stepState = task ? resolveListItemTaskStepState(this.view, this.getPos, node) : null;
    if (wasTask !== task) this.render();
    else if (this.box && stepState) syncTaskCheckboxDom(this.box, node.attrs.checked === true, stepState);
    this.dom.dataset.checked = task ? String(node.attrs.checked) : "";
    this.dom.dataset.stepState = stepState ?? "";
    return true;
  }

  ignoreMutation(mutation: { type: string; target: Node }) {
    return mutation.type === "attributes" || mutation.target === this.box;
  }
}

function isBulletListNested(view: EditorView, getPos: () => number | undefined): boolean {
  const pos = getPos();
  return typeof pos === "number" && pos >= 0 && pos <= view.state.doc.content.size && hasAncestorListItem(view.state.doc, pos);
}

function previewsOfBulletList(node: DocNode): string[] {
  const previews: string[] = [];
  node.forEach((child) => {
    if (child.type === nodes.list_item) previews.push(child.textContent.replace(/\s+/gu, " ").trim().slice(0, 140));
  });
  return previews;
}

/** Shared NodeView for `bullet_list`: plain `<ul>` or editorial `.page-task-card` for GFM task lists. */
export class BulletListView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLUListElement;
  private isTaskList: boolean;
  private nested: boolean;
  private showHeader: boolean;
  private collapsed = false;
  private foldKey: string;
  private headerRefs: TaskCardHeaderRefs | null = null;
  private getFoldStore?: () => DocumentBlockFoldStore | undefined;

  constructor(
    private node: DocNode,
    private view: EditorView,
    private getPos: () => number | undefined,
    getFoldStore?: () => DocumentBlockFoldStore | undefined,
  ) {
    this.getFoldStore = getFoldStore;
    this.nested = isBulletListNested(view, getPos);
    const summary = resolveBulletListTaskSummary(view, node, getPos(), this.nested);
    this.isTaskList = summary.isTaskList;
    this.showHeader = summary.showHeader;
    const previews = previewsOfBulletList(node);
    this.foldKey = taskListFoldKey(previews);

    const ul = document.createElement("ul");
    this.contentDOM = ul;
    if (!this.isTaskList) {
      this.dom = ul;
      return;
    }
    let set = bulletListViewsByEditor.get(view);
    if (!set) {
      set = new Set();
      bulletListViewsByEditor.set(view, set);
    }
    set.add(this);
    if (this.nested) {
      ul.className = TASK_SUBLIST_CLASS;
      this.dom = ul;
      return;
    }

    const foldStore = this.getFoldStore?.();
    this.collapsed = Boolean(this.showHeader && foldStore?.collapsedTaskLists.has(this.foldKey));
    const card = document.createElement("div");
    card.className = TASK_CARD_CLASS;
    card.dataset.taskCard = "true";
    ul.className = TASK_LIST_CLASS;

    if (this.showHeader) {
      this.headerRefs = createTaskCardHeaderDom(
        document,
        summary,
        foldStore
          ? {
              onToggleCollapse: () => {
                this.collapsed = !this.collapsed;
                const store = this.getFoldStore?.();
                if (store) {
                  if (this.collapsed) store.collapsedTaskLists.add(this.foldKey);
                  else store.collapsedTaskLists.delete(this.foldKey);
                }
                this.syncLiveState();
              },
            }
          : undefined,
      );
      card.append(this.headerRefs.header);
    }
    card.append(ul);
    this.dom = card;
    this.syncVisualState(summary, previews);
  }

  private syncChildStepStates(summary: TaskListSummary, states: readonly (boolean | null)[]) {
    const children = this.contentDOM.children;
    if (children.length !== states.length) return;
    for (let i = 0; i < states.length; i += 1) {
      const li = children[i];
      if (!(li instanceof HTMLLIElement) || !li.classList.contains("page-task")) continue;
      const stepState = resolveTaskStepState(states[i] === true, i, summary.activeIndex);
      if (li.dataset.stepState !== stepState) li.dataset.stepState = stepState;
      const input = li.firstElementChild;
      if (input instanceof HTMLInputElement && input.type === "checkbox") {
        syncTaskCheckboxDom(input, states[i] === true, stepState);
      }
    }
  }

  private syncVisualState(summary: TaskListSummary, previews: readonly string[]) {
    const states = checkedStatesOfBulletList(this.node);
    this.syncChildStepStates(summary, states);
    if (this.nested) return;
    const hasActive = summary.activeIndex !== null;
    this.dom.dataset.taskTone = resolveTaskHeaderTone(summary);
    if (hasActive) this.dom.dataset.hasActive = "true";
    else delete this.dom.dataset.hasActive;
    const nextListClass = hasActive ? `${TASK_LIST_CLASS} ${TASK_LIST_HAS_ACTIVE_CLASS}` : TASK_LIST_CLASS;
    if (this.contentDOM.className !== nextListClass) this.contentDOM.className = nextListClass;
    if (this.collapsed) this.dom.dataset.collapsed = "true";
    else delete this.dom.dataset.collapsed;
    this.contentDOM.hidden = this.collapsed;
    if (this.headerRefs) {
      const firstOpenIndex = states.findIndex((s) => s === false);
      syncTaskCardHeaderDom(this.headerRefs, summary, {
        collapsed: this.collapsed,
        previewText: hasActive ? previews[summary.activeIndex!] : firstOpenIndex >= 0 ? previews[firstOpenIndex] : previews[0],
      });
    }
  }

  syncLiveState() {
    if (!this.isTaskList) return;
    this.syncVisualState(
      resolveBulletListTaskSummary(this.view, this.node, this.getPos(), this.nested),
      previewsOfBulletList(this.node),
    );
  }

  update(node: DocNode) {
    if (node.type !== this.node.type) return false;
    const nextNested = isBulletListNested(this.view, this.getPos);
    const summary = resolveBulletListTaskSummary(this.view, node, this.getPos(), nextNested);
    if (summary.isTaskList !== this.isTaskList || nextNested !== this.nested || summary.showHeader !== this.showHeader) {
      return false;
    }
    this.node = node;
    if (this.isTaskList) {
      const previews = previewsOfBulletList(node);
      if (!this.nested) {
        const nextKey = taskListFoldKey(previews);
        if (nextKey !== this.foldKey) {
          const store = this.getFoldStore?.();
          if (store && this.collapsed) {
            store.collapsedTaskLists.delete(this.foldKey);
            store.collapsedTaskLists.add(nextKey);
          }
          this.foldKey = nextKey;
        }
      }
      this.syncVisualState(summary, previews);
    }
    return true;
  }

  destroy() {
    const set = bulletListViewsByEditor.get(this.view);
    if (!set) return;
    set.delete(this);
    if (set.size === 0) bulletListViewsByEditor.delete(this.view);
  }

  stopEvent(event: Event): boolean {
    const header = this.headerRefs?.header;
    return Boolean(header && event.target instanceof Node && (event.target === header || header.contains(event.target)));
  }

  ignoreMutation(mutation: { type: string; target: Node }) {
    const header = this.headerRefs?.header;
    if (header && (mutation.target === header || header.contains(mutation.target))) return true;
    return mutation.type === "attributes" && (mutation.target === this.dom || mutation.target === this.contentDOM);
  }
}

export const hardBreakCommand: Command = chainCommands(exitCode, (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());
  return true;
});

export function buildSharedFormattingBindings(overrides: Record<string, Command> = {}): Record<string, Command> {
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

export function deleteAdjacentInlineAtom(backward: boolean): Command {
  return (state, dispatch) => {
    const { empty, $from } = state.selection;
    const node = backward ? $from.nodeBefore : $from.nodeAfter;
    if (!empty || !node?.isInline || !node.isAtom || node.isText) return false;
    const start = backward ? $from.pos - node.nodeSize : $from.pos;
    dispatch?.(state.tr.delete(start, start + node.nodeSize).scrollIntoView());
    return true;
  };
}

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
    mathBlockFocusPlugin(),
    calloutMarkerPlugin(),
    attributedQuotePlugin(),
    tableEditing(),
    tableCells(),
    tableHorizontalScrollPlugin(),
    liveBlockMediaSelectionPlugin(),
    referenceChips(options.references),
    ...(options.postMarkdownPlugins ?? []),
    ...(options.preBaseKeymapPlugins ?? []),
    keymap(sealKeymapCommands({
      ...baseKeymap,
      Backspace: chainCommands(baseKeymap.Backspace!, deleteAdjacentInlineAtom(true)),
      Delete: chainCommands(baseKeymap.Delete!, deleteAdjacentInlineAtom(false)),
    })),
    dropCursor(),
    gapCursor(),
  ];
}

export function createSharedDocumentNodeViews<
  TExtra extends Record<string, (node: DocNode, view: EditorView, getPos: () => number | undefined) => NodeView>,
>(
  extra: TExtra,
  options?: { readonly getBlockFoldStore?: () => DocumentBlockFoldStore | undefined },
) {
  return {
    blockquote: (node: DocNode) => new BlockquoteCalloutView(node),
    bullet_list: (node: DocNode, view: EditorView, getPos: () => number | undefined) =>
      new BulletListView(node, view, getPos, options?.getBlockFoldStore),
    list_item: (node: DocNode, view: EditorView, getPos: () => number | undefined) => new ListItemView(node, view, getPos),
    markdown: mathBlockNodeView(),
    markdown_inline: mathInlineNodeView(),
    table: liveBlockTableView(),
    ...extra,
  };
}

export function yMapping(state: EditorState): Map<unknown, unknown> | null {
  return getYSyncState(state)?.binding?.mapping ?? null;
}

function isOwnedYjsCursor(root: HTMLElement, el: Element | null | undefined): el is HTMLElement {
  return el instanceof HTMLElement
    && el.dataset.client !== undefined
    && !el.hasAttribute("data-external-working-cursor")
    && isElementOwnedByEditorRoot(root, el);
}

/** Combined idle + status sync for owned `.ProseMirror-yjs-cursor` widgets in a single DOM pass. */
function cursorPresenceSync(
  awareness: Awareness,
  presenceOf: (clientId: number) => "active" | "idle" | null,
  defaultActivity?: string,
): Plugin {
  return new Plugin({
    view: (initialView) => {
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      return {
        update: () => {
          if (liveCursors.length === 0) return;
          for (let i = 0; i < liveCursors.length; i += 1) {
            const cursor = liveCursors[i];
            if (!isOwnedYjsCursor(initialView.dom, cursor)) continue;
            const clientId = Number(cursor.dataset.client);
            const isIdle = presenceOf(clientId) === "idle";
            cursor.classList.toggle("is-idle", isIdle);
            const state = awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
            const activity = typeof state?.activity === "string" ? state.activity : defaultActivity;
            cursor.toggleAttribute("data-live", !isIdle && (activity === "editing" || activity === "writing" || activity === "thinking"));
            syncPageCursorStatusNode(cursor, formatPageAwarenessActivity(activity, isIdle));
          }
        },
      };
    },
  });
}

export function hasRemoteAwarenessChange(
  changes: { readonly added: readonly number[]; readonly updated: readonly number[]; readonly removed: readonly number[] },
  ownClientId: number,
): boolean {
  for (const id of changes.added) if (id !== ownClientId) return true;
  for (const id of changes.updated) if (id !== ownClientId) return true;
  for (const id of changes.removed) if (id !== ownClientId) return true;
  return false;
}

const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/u;
const LOCAL_CURSOR_AWARENESS_COALESCE_MS = 60;

function buildSharedYjsCursorDecorations(
  state: EditorState,
  awareness: Awareness,
  awarenessFilter: (ownClientId: number, clientId: number, state: Record<string, unknown>) => boolean,
  cursorBuilder: (user: Record<string, unknown>, clientId: number) => HTMLElement,
  selectionBuilder: (user: Record<string, unknown>, clientId: number) => Record<string, string>,
): DecorationSet {
  const ystate = getYSyncState(state);
  if (!ystate?.doc || !ystate.type || !ystate.binding || ystate.snapshot != null || ystate.prevSnapshot != null || ystate.binding.mapping.size === 0) {
    return DecorationSet.empty;
  }
  const { doc: y, type, binding: { mapping } } = ystate;
  const maxsize = Math.max(state.doc.content.size - 1, 0);
  const decorations: Decoration[] = [];
  awareness.getStates().forEach((rawAw, clientId) => {
    const aw = rawAw as Record<string, unknown>;
    if (!awarenessFilter(y.clientID, clientId, aw)) return;
    const cursor = aw.cursor as { anchor?: unknown; head?: unknown } | null | undefined;
    if (!cursor?.anchor || !cursor.head) return;
    const rawUser = (aw.user as Record<string, unknown> | undefined) ?? {};
    const user = rawUser.color == null || rawUser.name == null
      ? {
          ...rawUser,
          color: typeof rawUser.color === "string" && VALID_HEX_COLOR_RE.test(rawUser.color)
            ? rawUser.color
            : (rawUser.color ?? "#ffa500"),
          name: rawUser.name ?? `User: ${clientId}`,
        }
      : rawUser;
    const rawAnchor = relativePositionToAbsolutePosition(y, type, Y.createRelativePositionFromJSON(cursor.anchor), mapping as never);
    const rawHead = relativePositionToAbsolutePosition(y, type, Y.createRelativePositionFromJSON(cursor.head), mapping as never);
    if (rawAnchor === null || rawHead === null) return;
    const anchor = Math.min(rawAnchor, maxsize);
    const head = Math.min(rawHead, maxsize);
    decorations.push(Decoration.widget(head, () => cursorBuilder(user, clientId), {
      key: String(clientId),
      side: 10,
      ignoreSelection: true,
    }));
    const from = Math.min(anchor, head);
    const to = Math.max(anchor, head);
    if (to > from) {
      decorations.push(Decoration.inline(from, to, selectionBuilder(user, clientId), {
        inclusiveEnd: true,
        inclusiveStart: false,
      }));
    }
  });
  return decorations.length > 0 ? DecorationSet.create(state.doc, decorations) : DecorationSet.empty;
}

/**
 * High-throughput drop-in replacement for `y-prosemirror`'s `yCursorPlugin`:
 * ignores local-only awareness mutations, coalesces rapid local cursor broadcasts,
 * and skips `DecorationSet.map()` on selection-only transactions.
 */
function sharedYjsCursorPlugin(
  awareness: Awareness,
  options: {
    readonly awarenessStateFilter: (ownClientId: number, clientId: number, state: Record<string, unknown>) => boolean;
    readonly cursorBuilder: (user: Record<string, unknown>, clientId: number) => HTMLElement;
    readonly selectionBuilder: (user: Record<string, unknown>, clientId: number) => Record<string, string>;
  },
): Plugin<DecorationSet> {
  const build = (state: EditorState) =>
    buildSharedYjsCursorDecorations(state, awareness, options.awarenessStateFilter, options.cursorBuilder, options.selectionBuilder);
  return new Plugin<DecorationSet>({
    key: yCursorPluginKey,
    state: {
      init: (_config, state) => build(state),
      apply: (tr, prevState, _oldState, newState) => {
        const ystate = getYSyncState(newState);
        const yCursorMeta = tr.getMeta(yCursorPluginKey) as { awarenessUpdated?: boolean } | undefined;
        if (ystate?.isChangeOrigin || yCursorMeta?.awarenessUpdated) return build(newState);
        return tr.docChanged ? prevState.map(tr.mapping, tr.doc) : prevState;
      },
    },
    props: { decorations: (state) => yCursorPluginKey.getState(state) as DecorationSet | undefined },
    view: (view) => {
      let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
      let lastPublishedAt = 0;

      const clearCoalesceTimer = () => {
        if (coalesceTimer !== null) {
          clearTimeout(coalesceTimer);
          coalesceTimer = null;
        }
      };

      const awarenessListener = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
        if (!hasRemoteAwarenessChange(changes, awareness.clientID)) return;
        if ((view as EditorView & { docView?: unknown }).docView && !view.isDestroyed) {
          view.dispatch(view.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
        }
      };

      const publishCursorNow = () => {
        clearCoalesceTimer();
        if (view.isDestroyed) return;
        const ystate = getYSyncState(view.state);
        if (!ystate?.doc || !ystate.type || !ystate.binding) return;
        const current = (awareness.getLocalState() ?? {}) as { cursor?: { anchor?: unknown; head?: unknown } | null };
        if (view.hasFocus()) {
          const { anchor: selAnchor, head: selHead } = view.state.selection;
          const head = absolutePositionToRelativePosition(selHead, ystate.type, ystate.binding.mapping as never);
          const anchor = selAnchor === selHead
            ? head
            : absolutePositionToRelativePosition(selAnchor, ystate.type, ystate.binding.mapping as never);
          if (
            current.cursor == null
            || !Y.compareRelativePositions(Y.createRelativePositionFromJSON(current.cursor.anchor), anchor)
            || !Y.compareRelativePositions(Y.createRelativePositionFromJSON(current.cursor.head), head)
          ) {
            lastPublishedAt = Date.now();
            awareness.setLocalStateField("cursor", { anchor, head });
          }
        } else if (
          current.cursor != null
          && relativePositionToAbsolutePosition(
            ystate.doc,
            ystate.type,
            Y.createRelativePositionFromJSON(current.cursor.anchor),
            ystate.binding.mapping as never,
          ) !== null
        ) {
          lastPublishedAt = Date.now();
          awareness.setLocalStateField("cursor", null);
        }
      };

      const onFocusChange = (event: FocusEvent) => {
        if (isTargetOwnedByEditorDom(view.dom, event.target)) publishCursorNow();
      };
      awareness.on("change", awarenessListener);
      view.dom.addEventListener("focusin", onFocusChange);
      view.dom.addEventListener("focusout", onFocusChange);
      return {
        update: (currentView, prevState) => {
          const docChanged = currentView.state.doc !== prevState.doc;
          if (!docChanged && currentView.state.selection.eq(prevState.selection)) return;
          const elapsed = Date.now() - lastPublishedAt;
          if (docChanged || elapsed >= LOCAL_CURSOR_AWARENESS_COALESCE_MS) publishCursorNow();
          else if (coalesceTimer === null) coalesceTimer = setTimeout(publishCursorNow, LOCAL_CURSOR_AWARENESS_COALESCE_MS - elapsed);
        },
        destroy: () => {
          clearCoalesceTimer();
          view.dom.removeEventListener("focusin", onFocusChange);
          view.dom.removeEventListener("focusout", onFocusChange);
          awareness.off("change", awarenessListener);
          awareness.setLocalStateField("cursor", null);
        },
      };
    },
  });
}

function cursorActivity(awareness: Awareness): Plugin {
  return new Plugin({
    view: (view) => {
      const liveCursors = view.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      const changed = ({ updated, added }: { updated: number[]; added: number[] }) => {
        if (view.isDestroyed || view.composing || view.dom.dataset.composing !== undefined || liveCursors.length === 0) return;
        for (const clientId of [...added, ...updated]) {
          if (clientId === awareness.clientID) continue;
          for (const cursor of view.dom.querySelectorAll<HTMLElement>(`.ProseMirror-yjs-cursor[data-client="${clientId}"]`)) {
            if (!isOwnedYjsCursor(view.dom, cursor)) continue;
            cursor.classList.remove("is-active");
            requestAnimationFrame(() => {
              if (!view.isDestroyed && !view.composing && view.dom.dataset.composing === undefined) {
                cursor.classList.add("is-active");
              }
            });
          }
        }
      };
      awareness.on("change", changed);
      return { destroy: () => awareness.off("change", changed) };
    },
  });
}

const REMOTE_CURSOR_TYPING_SETTLE_MS = 450;

/** Unified remote Human/Agent cursor motion & pill placement across Memory and Flow. */
function cursorGlide(awareness: Awareness, observeFloatingFlags = true): Plugin {
  return new Plugin({
    view: (initialView) => {
      const releaseFlags = !observeFloatingFlags || initialView.dom.closest(".app-message-timeline")
        ? undefined
        : observeFloatingCursorFlags(initialView.dom);
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      const anchors = new Map<number, {
        docX: number;
        docY: number;
        scrollEl: HTMLElement | null;
        node: HTMLElement;
        at: number
      }>();
      const activeAnims = new Map<number, Animation>();
      const typingTimers = new Map<number, number>();
      const visibilityCleanups = new Map<HTMLElement, () => void>();
      let scrollTarget: EventTarget | null = null;
      let scrollElRef: HTMLElement | null = null;
      let awarenessDirty = true;

      const onAwarenessChange = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
        if (hasRemoteAwarenessChange(changes, awareness.clientID)) awarenessDirty = true;
      };
      awareness.on("change", onAwarenessChange);

      const syncCursorVisibility = (activeNodes: ReadonlySet<HTMLElement>) => {
        for (const [node, unobserve] of visibilityCleanups) {
          if (!activeNodes.has(node) || !node.isConnected) {
            unobserve();
            visibilityCleanups.delete(node);
          }
        }
        for (const node of activeNodes) {
          if (!visibilityCleanups.has(node)) {
            const unobserve = observeAnimationVisibility(node);
            if (unobserve) visibilityCleanups.set(node, unobserve);
          }
        }
      };

      const clearTyping = (clientId: number) => {
        const timer = typingTimers.get(clientId);
        if (timer !== undefined) {
          window.clearTimeout(timer);
          typingTimers.delete(clientId);
        }
      };

      const pruneStaleAnchors = (now: number, seenClients?: ReadonlySet<number>) => {
        const awarenessStates = awareness.getStates();
        for (const [clientId, anchor] of anchors) {
          if (seenClients?.has(clientId)) continue;
          if (!awarenessStates.has(clientId) || now - anchor.at > CURSOR_GLIDE_MAX_AGE_MS) {
            anchors.delete(clientId);
            activeAnims.get(clientId)?.cancel();
            activeAnims.delete(clientId);
            clearTyping(clientId);
          }
        }
      };

      const cancelAllAnims = () => {
        for (const anim of activeAnims.values()) anim.cancel();
        activeAnims.clear();
      };

      const attachScroll = (nextScrollEl: HTMLElement | null) => {
        const nextTarget: EventTarget = nextScrollEl ?? window;
        if (scrollTarget === nextTarget) return;
        scrollTarget?.removeEventListener("scroll", cancelAllAnims);
        scrollTarget = nextTarget;
        scrollElRef = nextScrollEl;
        scrollTarget.addEventListener("scroll", cancelAllAnims, { passive: true });
      };

      const measure = (cursor: HTMLElement, scrollEl: HTMLElement | null, now: number) => {
        const rect = cursor.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return null;
        if (scrollEl) {
          const hostRect = scrollEl.getBoundingClientRect();
          return {
            docX: rect.left - hostRect.left + scrollEl.scrollLeft,
            docY: rect.top - hostRect.top + scrollEl.scrollTop,
            scrollEl,
            node: cursor,
            at: now,
          };
        }
        return {
          docX: rect.left + window.scrollX,
          docY: rect.top + window.scrollY,
          scrollEl: null,
          node: cursor,
          at: now,
        };
      };

      const sync = (view: EditorView, prevState: EditorState) => {
        const docChanged = !prevState.doc.eq(view.state.doc);
        if (liveCursors.length === 0) {
          awarenessDirty = false;
          if (visibilityCleanups.size > 0) syncCursorVisibility(new Set());
          if (anchors.size > 0) pruneStaleAnchors(Date.now());
          return;
        }
        if (!docChanged && !awarenessDirty) return;
        awarenessDirty = false;
        const now = Date.now();
        const scrollEl = scrollElRef?.isConnected ? scrollElRef : findVerticalScrollContainer(initialView.dom);
        attachScroll(scrollEl);
        const seenClients = new Set<number>();
        const seenNodes = new Set<HTMLElement>();
        const reducedMotion = typeof window !== "undefined"
          && typeof window.matchMedia === "function"
          && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        for (let i = 0; i < liveCursors.length; i += 1) {
          const cursor = liveCursors[i];
          if (!isOwnedYjsCursor(initialView.dom, cursor)) continue;
          seenNodes.add(cursor);
          const clientId = Number(cursor.dataset.client);
          seenClients.add(clientId);

          const existingAnim = activeAnims.get(clientId);
          const prev = anchors.get(clientId);
          let origin = prev;
          if (existingAnim && existingAnim.playState === "running" && prev?.node.isConnected) {
            origin = measure(prev.node, scrollEl, now) ?? origin;
          }
          if (existingAnim && prev?.node === cursor) {
            existingAnim.cancel();
            activeAnims.delete(clientId);
          }

          const current = measure(cursor, scrollEl, now);
          if (!current) continue;
          anchors.set(clientId, current);

          if (origin && origin.scrollEl === current.scrollEl && typeof cursor.animate === "function") {
            const plan = computeCursorGlide({
              dx: origin.docX - current.docX,
              dy: origin.docY - current.docY,
              ageMs: now - origin.at,
              reducedMotion,
            });
            if (plan) {
              existingAnim?.cancel();
              cursor.dataset.typing = "true";
              clearTyping(clientId);
              typingTimers.set(clientId, window.setTimeout(() => {
                typingTimers.delete(clientId);
                if (cursor.isConnected) delete cursor.dataset.typing;
              }, REMOTE_CURSOR_TYPING_SETTLE_MS));
              const anim = cursor.animate(
                [
                  {
                    transform: `translate3d(${plan.dx}px, ${plan.dy}px, 0)`,
                    ...(plan.fromOpacity < 1 ? { opacity: plan.fromOpacity } : {}),
                  },
                  { transform: "translate3d(0, 0, 0)", ...(plan.fromOpacity < 1 ? { opacity: 1 } : {}) },
                ],
                { duration: plan.durationMs, easing: plan.easing, fill: "none" },
              );
              activeAnims.set(clientId, anim);
              const finish = () => { if (activeAnims.get(clientId) === anim) activeAnims.delete(clientId); };
              anim.addEventListener("finish", finish, { once: true });
              anim.addEventListener("cancel", finish, { once: true });
            }
          }
        }

        syncCursorVisibility(seenNodes);
        pruneStaleAnchors(now, seenClients);
      };

      return {
        update: sync,
        destroy: () => {
          releaseFlags?.();
          awareness.off("change", onAwarenessChange);
          for (const unobserve of visibilityCleanups.values()) unobserve();
          visibilityCleanups.clear();
          cancelAllAnims();
          for (const timer of typingTimers.values()) window.clearTimeout(timer);
          typingTimers.clear();
          anchors.clear();
          scrollTarget?.removeEventListener("scroll", cancelAllAnims);
          scrollTarget = null;
        },
      };
    },
  });
}

/** Shared Yjs collaborative cursor stack used by both Memory and Flow CRDT sessions. */
export function buildSharedYjsCursorPlugins(
  fragment: Y.XmlFragment,
  awareness: Awareness,
  options: {
    readonly cursorPresence?: () => CursorPresence;
    readonly cursorAppearance?: () => CursorAppearanceResolver | undefined;
    readonly defaultActivity?: string;
    readonly openCommentIds?: () => ReadonlySet<string>;
    readonly observeFloatingFlags?: boolean;
  } = {},
): Plugin[] {
  const presenceOf = (clientId: number): "active" | "idle" | null => {
    const state = awareness.getStates().get(clientId);
    if (!state) return null;
    return options.cursorPresence ? options.cursorPresence()(state) : ((state as { idle?: unknown }).idle ? "idle" : "active");
  };

  return [
    ySyncPlugin(fragment),
    sharedYjsCursorPlugin(awareness, {
      awarenessStateFilter: (own: number, clientId: number) => {
        if (!isPrimaryAgentAwarenessClient(awareness.getStates(), clientId, {
          ownClientId: own,
          presenceOf,
          meta: awareness.meta,
        })) {
          return false;
        }
        const commentId = (awareness.getStates().get(clientId) as { commentId?: unknown } | undefined)?.commentId;
        return !(typeof commentId === "string" && commentId.trim() && options.openCommentIds?.().has(commentId.trim()));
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
    cursorPresenceSync(awareness, presenceOf, options.defaultActivity),
    cursorGlide(awareness, options.observeFloatingFlags ?? true),
  ];
}

export const REMOTE_CHANGE_MS = 4000;

interface RemoteChange {
  readonly client: number;
  readonly from: Y.RelativePosition;
  readonly to: Y.RelativePosition;
  readonly node: boolean;
  readonly at: number;
}

export const remoteChangesKey = new PluginKey<DecorationSet>("document-remote-changes");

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
  const resolve = (position: Y.RelativePosition) => {
    try {
      return relativePositionToAbsolutePosition(fragment.doc!, fragment, position, mapping as never);
    } catch {
      return null;
    }
  };
  const decorations: Decoration[] = [];
  for (const change of changes) {
    if (now - change.at >= REMOTE_CHANGE_MS) continue;
    const user = (awareness.getStates().get(change.client) as { user?: {
      color?: string;
      kind?: string
    } } | undefined)?.user;
    if (!user?.color) continue;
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
      if (words) decorations.push(Decoration.inline(words.from, words.to, attrs));
      else if (nodeAtFrom && !nodeAtFrom.isText && !nodeAtFrom.isTextblock) decorations.push(Decoration.node(from, from + nodeAtFrom.nodeSize, attrs));
      continue;
    }
    const to = resolve(change.to);
    if (to !== null && to > from && to <= state.doc.content.size) decorations.push(Decoration.inline(from, to, attrs));
  }
  return DecorationSet.create(state.doc, decorations);
}

/** Unified transient remote-edit tint shared by Memory and Flow CRDT sessions. */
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
      const observe = (events: Array<Y.YEvent<Y.XmlElement | Y.XmlText | Y.XmlFragment>>, transaction: Y.Transaction) => {
        if (transaction.local || transaction.beforeState.size === 0) return;
        const at = Date.now();
        for (const event of events) {
          for (let item = event.target._start; item; item = item.right) {
            if (item.deleted || !item.countable || !event.adds(item)) continue;
            const { client, clock } = item.id;
            changes.push({
              client,
              node: item.content instanceof Y.ContentType,
              at,
              from: Y.createRelativePositionFromJSON({ item: { client, clock } }),
              to: Y.createRelativePositionFromJSON({ item: { client, clock: clock + item.length - 1 }, assoc: -1 }),
            });
          }
        }
        if (changes.length > 400) changes = changes.slice(-400);
        refresh();
      };
      const presenceChanged = (changesObj: { added: number[]; updated: number[]; removed: number[] }) => {
        if (changes.length > 0 && hasRemoteAwarenessChange(changesObj, awareness.clientID)) refresh();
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
