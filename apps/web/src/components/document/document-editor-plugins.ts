import { sealDocumentCommand, sealKeymapCommands } from "./document-transaction";
import { pageSchema } from "@xmatrix/protocol/page-document";
import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, wrapInList } from "prosemirror-schema-list";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, tableEditing } from "prosemirror-tables";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "prosemirror-view";
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, yCursorPluginKey, ySyncPlugin, ySyncPluginKey } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { liveBlockTableView, tableHorizontalScrollPlugin } from "@/components/dashboard/live-block-node-views";
import { rememberTaskPress, taskPressMatches } from "@/components/dashboard/task-checkbox-edit";
import { buildPageCursorElement } from "@/components/pages/collaborative-cursor";
import { computeCursorGlide, CURSOR_GLIDE_MAX_AGE_MS, findVerticalScrollContainer } from "@/components/pages/cursor-motion";
import { observeFloatingCursorFlags } from "@/components/pages/floating-cursor-flags";
import { codeHighlight } from "@/components/pages/page-code-highlight";
import { buildUnifiedPageSelectionAttrs, formatPageAwarenessActivity, isPrimaryAgentAwarenessClient, syncPageCursorStatusNode, type PageCursorAwarenessUser, type PageCursorRenderOptions } from "@/components/pages/page-cursor-dom";
import { markdownShortcuts, typoraKeymap } from "@/components/pages/page-editor-syntax";
import { referenceChips, type PageReferenceTargets } from "@/components/pages/page-reference-chips";
import { tableCells } from "@/components/pages/page-table-cells-plugin";
import { observeAnimationVisibility } from "@/components/ui/animation-visibility";
import { findFocusedTaskItemIndex, resolveTaskHeaderTone, resolveTaskStepState, summarizeTaskItems, type TaskItemPosRange, type TaskListSummary, type TaskStepState } from "./task-list-model";
import { TASK_CARD_CLASS, TASK_LIST_CLASS, TASK_LIST_HAS_ACTIVE_CLASS, TASK_SUBLIST_CLASS, taskCheckboxClass } from "./task-card-classes";
import { createTaskCardHeaderDom, syncTaskCardHeaderDom, type TaskCardHeaderRefs } from "./task-card-dom";
import { taskListFoldKey, type DocumentBlockFoldStore } from "./block-fold-store";
import { isElementOwnedByEditorRoot, isTargetOwnedByEditorDom } from "./editor-foreign-ui";
import { attributedQuotePlugin } from "./attributed-quote-dom";
import { BlockquoteCalloutView, calloutMarkerPlugin } from "./callout-dom";
import { liveBlockMediaSelectionPlugin } from "./flow-media-selection";
import { mathBlockFocusPlugin, mathBlockNodeView, mathInlineNodeView } from "./math-node-views";
import {
  docComputeCursorDocCoords, docHasRemoteAwarenessChange, docIsLiveCursorActivity, docNormalizeTaskPreview,
  docPlanBulletListUpdate, docPlanCursorGlidePrune, docPlanDeleteAdjacentInlineAtom, docPlanLocalCursorPublishSchedule,
  docPlanPasteLink, docPlanRemoteChangeDeco, docPlanRemoteChangeExpiry, docPlanSetBlockKind, docPlanSetLink,
  docPlanSharedYjsCursorApply, docPlanSharedYjsCursorDeco, docPlanTaskShortcut, docResolveBlockKind, docResolveTaskPreviewText,
} from "#mbt/editor_bridge_models";

export { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, isInTable };

const { nodes, marks } = pageSchema;

export type BlockKind = "paragraph" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "quote" | "code";
export type CursorPresence = (state: object) => "active" | "idle" | null;
export type CursorAppearanceResolver = (state: object) => PageCursorRenderOptions | undefined;

function listItemDepth(state: EditorState): number | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === nodes.list_item) return depth;
  return null;
}

export function blockKind(state: EditorState): BlockKind {
  const { $from } = state.selection;
  const item = listItemDepth(state);
  let inBlockquote = false;
  if (item === null) {
    for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === nodes.blockquote) { inBlockquote = true; break; }
  }
  return docResolveBlockKind(
    item !== null, item !== null ? $from.node(item).attrs.checked === null : true,
    item !== null ? $from.node(item - 1).type === nodes.ordered_list : false,
    inBlockquote, $from.parent.type.name, typeof $from.parent.attrs.level === "number" ? $from.parent.attrs.level : 0,
  ) as BlockKind;
}

function setTask(checked: boolean | null): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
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
    if (node.type === nodes.list_item && node.attrs.checked === null) tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: false });
  });
  return tr;
}

export function setBlockKind(kind: BlockKind): Command {
  return (state, dispatch, view) => {
    const plan = docPlanSetBlockKind(kind, blockKind(state));
    switch (plan.action) {
      case "lift_list_item": return liftListItem(nodes.list_item)(state, dispatch, view);
      case "lift_blockquote": return lift(state, dispatch);
      case "set_paragraph": return setBlockType(nodes.paragraph)(state, dispatch, view);
      case "set_heading": return setBlockType(nodes.heading, { level: plan.heading_level })(state, dispatch, view);
      case "set_code": return setBlockType(nodes.code_block)(state, dispatch, view);
      case "wrap_blockquote": return wrapIn(nodes.blockquote)(state, dispatch, view);
      case "set_task": return setTask(false)(state, dispatch, view);
      case "wrap_task_list": return wrapInList(nodes.bullet_list)(state, dispatch && ((tr) => dispatch(markTasks(tr))), view);
      case "convert_list": {
        const type = plan.list_is_ordered ? nodes.ordered_list : nodes.bullet_list;
        const depth = listItemDepth(state)! - 1;
        const { $from } = state.selection;
        const tight = $from.node(depth).attrs.tight;
        const tr = state.tr.setNodeMarkup($from.before(depth), type, plan.list_is_ordered ? { order: 1, tight } : { tight });
        $from.node(depth).forEach((item, offset) => {
          if (item.attrs.checked !== null) tr.setNodeMarkup($from.start(depth) + offset, undefined, { ...item.attrs, checked: null });
        });
        dispatch?.(tr);
        return true;
      }
      default: return wrapInList(plan.list_is_ordered ? nodes.ordered_list : nodes.bullet_list)(state, dispatch, view);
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
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map(state.selection.from, -1) + 3))).scrollIntoView());
  return true;
};

export function setLink(href: string): Command {
  return (state, dispatch) => {
    if (!dispatch) return true;
    const { from, to, empty } = state.selection;
    const plan = docPlanSetLink(href, empty);
    if (plan.action === "noop") return false;
    if (plan.action === "insert_text_link") {
      dispatch(state.tr.replaceSelectionWith(state.schema.text(plan.trimmed_href, [marks.link.create({ href: plan.trimmed_href })]), false));
      return true;
    }
    const tr = state.tr.removeMark(from, to, marks.link);
    if (plan.action === "replace_mark") tr.addMark(from, to, marks.link.create({ href: plan.trimmed_href }));
    dispatch(tr);
    return true;
  };
}

export function linkAt(state: EditorState): string | null {
  const { $from, from, to, empty } = state.selection;
  const found = empty ? marks.link.isInSet($from.marks()) : null;
  if (found) return found.attrs.href as string;
  let href: string | null = null;
  state.doc.nodesBetween(from, to, (node) => { const mark = marks.link.isInSet(node.marks); if (mark) href = mark.attrs.href as string; });
  return href;
}

export const pasteLink = new Plugin({
  props: {
    handlePaste(view, event) {
      const { empty, from, to, $from } = view.state.selection;
      const plan = docPlanPasteLink(event.clipboardData?.getData("text/plain") ?? "", empty, Boolean($from.parent.type.spec.code));
      if (!plan.should_link) return false;
      view.dispatch(sealDocumentCommand(view.state.tr.addMark(from, to, marks.link.create({ href: plan.trimmed_url }))));
      return true;
    },
  },
});

export const taskShortcut = new Plugin({
  appendTransaction(transactions, _old, state) {
    if (!transactions.some((tr) => tr.docChanged)) return null;
    const { $from } = state.selection;
    const item = $from.depth >= 2 ? $from.node($from.depth - 1) : null;
    const plan = docPlanTaskShortcut(item?.type === nodes.list_item, item?.attrs.checked !== null, $from.parent.textContent, $from.parentOffset);
    if (!plan.matched || !item) return null;
    return sealDocumentCommand(state.tr.delete($from.start(), $from.pos).setNodeMarkup($from.before($from.depth - 1), undefined, { ...item.attrs, checked: plan.checked }));
  },
});

export interface TaskPlanLiveState { readonly liveWorking: boolean; readonly focusedAgentPmPos: number | null }
export const EMPTY_TASK_PLAN_LIVE_STATE: TaskPlanLiveState = { liveWorking: false, focusedAgentPmPos: null };
export const taskPlanLiveKey = new PluginKey<TaskPlanLiveState>("task-plan-live");

const bulletListViewsByEditor = new WeakMap<EditorView, Set<BulletListView>>();
function taskPlanLiveStatesEqual(a: TaskPlanLiveState, b: TaskPlanLiveState): boolean {
  return a.liveWorking === b.liveWorking && a.focusedAgentPmPos === b.focusedAgentPmPos;
}

export function taskPlanLivePlugin(getLiveState?: (doc: DocNode) => TaskPlanLiveState): Plugin<TaskPlanLiveState> {
  return new Plugin<TaskPlanLiveState>({
    key: taskPlanLiveKey,
    state: {
      init: (_config, state) => (getLiveState ? getLiveState(state.doc) : EMPTY_TASK_PLAN_LIVE_STATE),
      apply(tr, prev, _oldState, newState) {
        const next = (tr.getMeta(taskPlanLiveKey) as TaskPlanLiveState | undefined) ?? (tr.docChanged && getLiveState ? getLiveState(newState.doc) : prev);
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
  node.forEach((child) => states.push(child.type === nodes.list_item ? (child.attrs.checked === true ? true : child.attrs.checked === false ? false : null) : null));
  return states;
}

function isBulletListNested(view: EditorView, getPos: () => number | undefined): boolean {
  const pos = getPos();
  if (typeof pos !== "number" || pos < 0 || pos > view.state.doc.content.size) return false;
  const $pos = view.state.doc.resolve(pos);
  for (let depth = $pos.depth; depth > 0; depth -= 1) if ($pos.node(depth).type === nodes.list_item) return true;
  return false;
}

function previewsOfBulletList(node: DocNode): string[] {
  const previews: string[] = [];
  node.forEach((child) => { if (child.type === nodes.list_item) previews.push(docNormalizeTaskPreview(child.textContent)); });
  return previews;
}

function resolveBulletListTaskSummary(view: EditorView, bulletListNode: DocNode, bulletListPos: number | undefined, nested: boolean): TaskListSummary {
  const states = checkedStatesOfBulletList(bulletListNode);
  const live = taskPlanLiveKey.getState(view.state) ?? EMPTY_TASK_PLAN_LIVE_STATE;
  let preferredActiveIndex: number | null = null;
  if (live.liveWorking && live.focusedAgentPmPos !== null && typeof bulletListPos === "number") {
    const itemRanges: TaskItemPosRange[] = [];
    let childPos = bulletListPos + 1;
    bulletListNode.forEach((child) => { itemRanges.push({ start: childPos, end: childPos + child.nodeSize }); childPos += child.nodeSize; });
    preferredActiveIndex = findFocusedTaskItemIndex(itemRanges, live.focusedAgentPmPos);
  }
  return summarizeTaskItems(states, { liveWorking: live.liveWorking, preferredActiveIndex, nested });
}

function resolveListItemTaskStepState(view: EditorView, getPos: () => number | undefined, node: DocNode): TaskStepState {
  if (node.attrs.checked === true) return "done";
  if (node.attrs.checked !== false) return "pending";
  const pos = getPos();
  if (typeof pos !== "number" || pos < 0 || pos > view.state.doc.content.size) return "pending";
  const $pos = view.state.doc.resolve(pos);
  if ($pos.depth < 1 || $pos.parent.type !== nodes.bullet_list) return "pending";
  let nested = false;
  for (let depth = $pos.depth - 1; depth > 0; depth -= 1) if ($pos.node(depth).type === nodes.list_item) { nested = true; break; }
  return resolveTaskStepState(false, $pos.index(), resolveBulletListTaskSummary(view, $pos.parent, $pos.before(), nested).activeIndex);
}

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
      box.type = "checkbox"; box.contentEditable = "false";
      box.dataset.taskCheckbox = this.node.attrs.checked === true ? "checked" : "unchecked";
      box.checked = this.node.attrs.checked === true; box.dataset.stepState = stepState;
      box.className = taskCheckboxClass(stepState) ?? "";
      box.addEventListener("pointerdown", () => rememberTaskPress(box, this.view.state.doc));
      box.addEventListener("mousedown", (e) => e.preventDefault());
      box.addEventListener("click", (e) => {
        e.preventDefault();
        const pos = this.getPos();
        if (pos === undefined || !this.view.editable || !taskPressMatches(box, this.view.state.doc)) return;
        this.view.dispatch(sealDocumentCommand(this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, checked: !this.node.attrs.checked }).setMeta("liveBlockTaskToggle", true)));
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
    else if (this.box && stepState) {
      this.box.checked = node.attrs.checked === true;
      this.box.dataset.taskCheckbox = node.attrs.checked === true ? "checked" : "unchecked";
      this.box.dataset.stepState = stepState;
      this.box.className = taskCheckboxClass(stepState) ?? "";
    }
    this.dom.dataset.checked = task ? String(node.attrs.checked) : "";
    this.dom.dataset.stepState = stepState ?? "";
    return true;
  }

  ignoreMutation(mutation: { type: string; target: Node }) { return mutation.type === "attributes" || mutation.target === this.box; }
}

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

  constructor(private node: DocNode, private view: EditorView, private getPos: () => number | undefined, getFoldStore?: () => DocumentBlockFoldStore | undefined) {
    this.getFoldStore = getFoldStore;
    this.nested = isBulletListNested(view, getPos);
    const summary = resolveBulletListTaskSummary(view, node, getPos(), this.nested);
    this.isTaskList = summary.isTaskList; this.showHeader = summary.showHeader;
    const previews = previewsOfBulletList(node);
    this.foldKey = taskListFoldKey(previews);
    const ul = document.createElement("ul");
    this.contentDOM = ul;
    if (!this.isTaskList) { this.dom = ul; return; }
    let set = bulletListViewsByEditor.get(view);
    if (!set) { set = new Set(); bulletListViewsByEditor.set(view, set); }
    set.add(this);
    if (this.nested) { ul.className = TASK_SUBLIST_CLASS; this.dom = ul; return; }
    const foldStore = this.getFoldStore?.();
    this.collapsed = Boolean(this.showHeader && foldStore?.collapsedTaskLists.has(this.foldKey));
    const card = document.createElement("div");
    card.className = TASK_CARD_CLASS; card.dataset.taskCard = "true"; ul.className = TASK_LIST_CLASS;
    if (this.showHeader) {
      this.headerRefs = createTaskCardHeaderDom(document, summary, foldStore ? {
        onToggleCollapse: () => {
          this.collapsed = !this.collapsed;
          const store = this.getFoldStore?.();
          if (store) { if (this.collapsed) store.collapsedTaskLists.add(this.foldKey); else store.collapsedTaskLists.delete(this.foldKey); }
          this.syncVisualState(resolveBulletListTaskSummary(this.view, this.node, this.getPos(), this.nested), previewsOfBulletList(this.node));
        },
      } : undefined);
      card.append(this.headerRefs.header);
    }
    card.append(ul);
    this.dom = card;
    this.syncVisualState(summary, previews);
  }

  private syncChildStepStates(summary: TaskListSummary) {
    const states = checkedStatesOfBulletList(this.node);
    const children = this.contentDOM.children;
    if (children.length !== states.length) return;
    for (let i = 0; i < states.length; i += 1) {
      const li = children[i];
      if (!(li instanceof HTMLLIElement) || !li.classList.contains("page-task")) continue;
      const stepState = resolveTaskStepState(states[i] === true, i, summary.activeIndex);
      if (li.dataset.stepState !== stepState) li.dataset.stepState = stepState;
      const input = li.firstElementChild;
      if (input instanceof HTMLInputElement && input.type === "checkbox") {
        if (input.dataset.stepState !== stepState) input.dataset.stepState = stepState;
        const nextClass = taskCheckboxClass(stepState) ?? "";
        if (input.className !== nextClass) input.className = nextClass;
      }
    }
  }

  private syncVisualState(summary: TaskListSummary, previews: readonly string[]) {
    this.syncChildStepStates(summary);
    if (this.nested) return;
    const hasActive = summary.activeIndex !== null;
    this.dom.dataset.taskTone = resolveTaskHeaderTone(summary);
    if (hasActive) this.dom.dataset.hasActive = "true"; else delete this.dom.dataset.hasActive;
    const nextListClass = hasActive ? `${TASK_LIST_CLASS} ${TASK_LIST_HAS_ACTIVE_CLASS}` : TASK_LIST_CLASS;
    if (this.contentDOM.className !== nextListClass) this.contentDOM.className = nextListClass;
    if (this.collapsed) { this.dom.dataset.collapsed = "true"; this.contentDOM.hidden = true; }
    else { delete this.dom.dataset.collapsed; this.contentDOM.hidden = false; }
    if (this.headerRefs) {
      const states = checkedStatesOfBulletList(this.node).map((s) => (s === true ? 1 : s === false ? 0 : -1));
      syncTaskCardHeaderDom(this.headerRefs, summary, { collapsed: this.collapsed, previewText: docResolveTaskPreviewText(hasActive, summary.activeIndex ?? -1, states, [...previews]) || undefined });
    }
  }

  syncLiveState() {
    if (this.isTaskList) this.syncVisualState(resolveBulletListTaskSummary(this.view, this.node, this.getPos(), this.nested), previewsOfBulletList(this.node));
  }

  update(node: DocNode) {
    const nextNested = isBulletListNested(this.view, this.getPos);
    const summary = resolveBulletListTaskSummary(this.view, node, this.getPos(), nextNested);
    const previews = this.isTaskList && summary.isTaskList ? previewsOfBulletList(node) : [];
    const nextKey = previews.length > 0 && !nextNested ? taskListFoldKey(previews) : this.foldKey;
    const plan = docPlanBulletListUpdate(node.type === this.node.type, this.isTaskList, summary.isTaskList, this.nested, nextNested, this.showHeader, summary.showHeader, this.foldKey, nextKey, this.collapsed);
    if (!plan.accept) return false;
    this.node = node;
    if (this.isTaskList) {
      if (!this.nested && nextKey !== this.foldKey) {
        const store = this.getFoldStore?.();
        if (store && plan.migrate_fold_key) { store.collapsedTaskLists.delete(this.foldKey); store.collapsedTaskLists.add(nextKey); }
        this.foldKey = nextKey;
      }
      this.syncVisualState(summary, previews);
    }
    return true;
  }

  destroy() {
    const set = bulletListViewsByEditor.get(this.view);
    if (set) { set.delete(this); if (set.size === 0) bulletListViewsByEditor.delete(this.view); }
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
    "Mod-b": toggleMark(marks.strong), "Mod-i": toggleMark(marks.em), "Mod-e": toggleMark(marks.code),
    "Mod-Shift-s": toggleMark(marks.strike), "Shift-Mod-x": toggleMark(marks.strike),
    "Mod-Alt-0": setBlockKind("paragraph"), "Mod-Alt-1": setBlockKind("h1"), "Mod-Alt-2": setBlockKind("h2"), "Mod-Alt-3": setBlockKind("h3"),
    "Shift-Mod-7": setBlockKind("ordered"), "Shift-Mod-8": setBlockKind("bullet"), "Shift-Mod-9": setBlockKind("task"),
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
    const plan = docPlanDeleteAdjacentInlineAtom(empty, Boolean(node), Boolean(node?.isInline), Boolean(node?.isAtom), Boolean(node?.isText), $from.pos, node?.nodeSize ?? 0, backward);
    if (!plan.should_delete) return false;
    dispatch?.(state.tr.delete(plan.from, plan.to).scrollIntoView());
    return true;
  };
}

export function buildSharedMarkdownPlugins(options: {
  readonly references: () => PageReferenceTargets | undefined;
  readonly preMarkdownPlugins?: readonly Plugin[];
  readonly postMarkdownPlugins?: readonly Plugin[];
  readonly preBaseKeymapPlugins?: readonly Plugin[];
}): Plugin[] {
  const sharedBaseKeymap: Record<string, Command> = {
    ...baseKeymap,
    Backspace: chainCommands(baseKeymap.Backspace!, deleteAdjacentInlineAtom(true)),
    Delete: chainCommands(baseKeymap.Delete!, deleteAdjacentInlineAtom(false)),
  };
  return [
    typoraKeymap(), ...(options.preMarkdownPlugins ?? []), markdownShortcuts(), taskShortcut, pasteLink,
    codeHighlight(), mathBlockFocusPlugin(), calloutMarkerPlugin(), attributedQuotePlugin(),
    tableEditing(), tableCells(), tableHorizontalScrollPlugin(), liveBlockMediaSelectionPlugin(),
    referenceChips(options.references), ...(options.postMarkdownPlugins ?? []), ...(options.preBaseKeymapPlugins ?? []),
    keymap(sealKeymapCommands(sharedBaseKeymap)), dropCursor(), gapCursor(),
  ];
}

export function createSharedDocumentNodeViews<TExtra extends Record<string, (node: DocNode, view: EditorView, getPos: () => number | undefined) => NodeView>>(
  extra: TExtra, options?: { readonly getBlockFoldStore?: () => DocumentBlockFoldStore | undefined },
) {
  return {
    blockquote: (node: DocNode) => new BlockquoteCalloutView(node),
    bullet_list: (node: DocNode, view: EditorView, getPos: () => number | undefined) => new BulletListView(node, view, getPos, options?.getBlockFoldStore),
    list_item: (node: DocNode, view: EditorView, getPos: () => number | undefined) => new ListItemView(node, view, getPos),
    markdown: mathBlockNodeView(), markdown_inline: mathInlineNodeView(), table: liveBlockTableView(), ...extra,
  };
}

export function yMapping(state: EditorState): Map<unknown, unknown> | null {
  return (ySyncPluginKey.getState(state) as { binding?: { mapping: Map<unknown, unknown> } } | undefined)?.binding?.mapping ?? null;
}

function everyCaret(update: (cursor: HTMLElement, clientId: number) => void): Plugin {
  return new Plugin({
    view: (initialView) => {
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      return {
        update: () => {
          for (let i = 0; i < liveCursors.length; i += 1) {
            const c = liveCursors[i];
            if (c instanceof HTMLElement && c.dataset.client !== undefined && !c.hasAttribute("data-external-working-cursor") && isElementOwnedByEditorRoot(initialView.dom, c)) {
              update(c, Number(c.dataset.client));
            }
          }
        },
      };
    },
  });
}

const cursorIdle = (presenceOf: (clientId: number) => "active" | "idle" | null) =>
  everyCaret((cursor, clientId) => cursor.classList.toggle("is-idle", presenceOf(clientId) === "idle"));

const cursorStatus = (awareness: Awareness, defaultActivity?: string, cursorLocale?: () => "en" | "zh") =>
  everyCaret((cursor, clientId) => {
    const state = awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
    const activity = typeof state?.activity === "string" ? state.activity : defaultActivity;
    const isIdle = cursor.classList.contains("is-idle");
    cursor.toggleAttribute("data-live", docIsLiveCursorActivity(activity ?? "", isIdle));
    syncPageCursorStatusNode(cursor, formatPageAwarenessActivity(activity, isIdle, cursorLocale?.()));
  });

const LOCAL_CURSOR_AWARENESS_COALESCE_MS = 60;

function buildSharedYjsCursorDecorations(
  state: EditorState, awareness: Awareness,
  awarenessFilter: (ownClientId: number, clientId: number, state: Record<string, unknown>) => boolean,
  cursorBuilder: (user: Record<string, unknown>, clientId: number) => HTMLElement,
  selectionBuilder: (user: Record<string, unknown>, clientId: number) => Record<string, string>,
): DecorationSet {
  const ystate = ySyncPluginKey.getState(state) as { doc?: Y.Doc; type?: Y.XmlFragment; snapshot?: unknown; prevSnapshot?: unknown; binding?: { mapping: Map<unknown, unknown> } } | undefined;
  if (!ystate?.doc || !ystate.type || !ystate.binding || ystate.snapshot != null || ystate.prevSnapshot != null || ystate.binding.mapping.size === 0) return DecorationSet.empty;
  const y = ystate.doc; const mapping = ystate.binding.mapping;
  const maxsize = Math.max(state.doc.content.size - 1, 0);
  const decorations: Decoration[] = [];
  awareness.getStates().forEach((rawAw, clientId) => {
    const aw = rawAw as Record<string, unknown>;
    if (!awarenessFilter(y.clientID, clientId, aw)) return;
    const cursor = aw.cursor as { anchor?: unknown; head?: unknown } | null | undefined;
    if (!cursor?.anchor || !cursor.head) return;
    const rawUser = (aw.user as Record<string, unknown> | undefined) ?? {};
    const anchor = relativePositionToAbsolutePosition(y, ystate.type!, Y.createRelativePositionFromJSON(cursor.anchor), mapping as never);
    const head = relativePositionToAbsolutePosition(y, ystate.type!, Y.createRelativePositionFromJSON(cursor.head), mapping as never);
    const plan = docPlanSharedYjsCursorDeco(
      rawUser.color != null, typeof rawUser.color === "string", typeof rawUser.color === "string" ? rawUser.color : "",
      rawUser.name != null, typeof rawUser.name === "string" ? rawUser.name : String(rawUser.name ?? ""),
      clientId, anchor !== null, anchor ?? 0, head !== null, head ?? 0, maxsize,
    );
    if (!plan.valid) return;
    const user = plan.needs_user_patch ? { ...rawUser, color: rawUser.color != null ? rawUser.color : plan.color, name: rawUser.name ?? plan.name } : rawUser;
    decorations.push(Decoration.widget(plan.head, () => cursorBuilder(user, clientId), { key: String(clientId), side: 10, ignoreSelection: true }));
    if (plan.has_selection) decorations.push(Decoration.inline(plan.sel_from, plan.sel_to, selectionBuilder(user, clientId), { inclusiveEnd: true, inclusiveStart: false }));
  });
  return decorations.length > 0 ? DecorationSet.create(state.doc, decorations) : DecorationSet.empty;
}

function sharedYjsCursorPlugin(
  awareness: Awareness,
  options: {
    readonly awarenessStateFilter: (ownClientId: number, clientId: number, state: Record<string, unknown>) => boolean;
    readonly cursorBuilder: (user: Record<string, unknown>, clientId: number) => HTMLElement;
    readonly selectionBuilder: (user: Record<string, unknown>, clientId: number) => Record<string, string>;
  },
): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: yCursorPluginKey,
    state: {
      init: (_config, state) => buildSharedYjsCursorDecorations(state, awareness, options.awarenessStateFilter, options.cursorBuilder, options.selectionBuilder),
      apply(tr, prevState, _oldState, newState) {
        const ystate = ySyncPluginKey.getState(newState) as { isChangeOrigin?: boolean } | undefined;
        const yCursorMeta = tr.getMeta(yCursorPluginKey) as { awarenessUpdated?: boolean } | undefined;
        const action = docPlanSharedYjsCursorApply(Boolean(ystate?.isChangeOrigin), Boolean(yCursorMeta?.awarenessUpdated), tr.docChanged);
        if (action === "rebuild") return buildSharedYjsCursorDecorations(newState, awareness, options.awarenessStateFilter, options.cursorBuilder, options.selectionBuilder);
        return action === "map" ? prevState.map(tr.mapping, tr.doc) : prevState;
      },
    },
    props: { decorations: (state) => yCursorPluginKey.getState(state) as DecorationSet | undefined },
    view: (view) => {
      let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
      let lastPublishedAt = 0;
      const clearCoalesceTimer = () => { if (coalesceTimer !== null) { clearTimeout(coalesceTimer); coalesceTimer = null; } };
      const awarenessListener = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
        if (!docHasRemoteAwarenessChange(changes.added, changes.updated, changes.removed, awareness.clientID)) return;
        if ((view as EditorView & { docView?: unknown }).docView && !view.isDestroyed) view.dispatch(view.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true }));
      };
      const publishCursorNow = () => {
        clearCoalesceTimer();
        if (view.isDestroyed) return;
        const ystate = ySyncPluginKey.getState(view.state) as { doc?: Y.Doc; type?: Y.XmlFragment; binding?: { mapping: Map<unknown, unknown> } } | undefined;
        if (!ystate?.doc || !ystate.type || !ystate.binding) return;
        const current = (awareness.getLocalState() ?? {}) as { cursor?: { anchor?: unknown; head?: unknown } | null };
        if (view.hasFocus()) {
          const sel = view.state.selection;
          const head = absolutePositionToRelativePosition(sel.head, ystate.type, ystate.binding.mapping as never);
          const anchor = sel.anchor === sel.head ? head : absolutePositionToRelativePosition(sel.anchor, ystate.type, ystate.binding.mapping as never);
          if (current.cursor == null || !Y.compareRelativePositions(Y.createRelativePositionFromJSON(current.cursor.anchor), anchor) || !Y.compareRelativePositions(Y.createRelativePositionFromJSON(current.cursor.head), head)) {
            lastPublishedAt = Date.now(); awareness.setLocalStateField("cursor", { anchor, head });
          }
        } else if (current.cursor != null && relativePositionToAbsolutePosition(ystate.doc, ystate.type, Y.createRelativePositionFromJSON(current.cursor.anchor), ystate.binding.mapping as never) !== null) {
          lastPublishedAt = Date.now(); awareness.setLocalStateField("cursor", null);
        }
      };
      const onFocusChange = (event: FocusEvent) => { if (isTargetOwnedByEditorDom(view.dom, event.target)) publishCursorNow(); };
      awareness.on("change", awarenessListener);
      view.dom.addEventListener("focusin", onFocusChange);
      view.dom.addEventListener("focusout", onFocusChange);
      return {
        update: (currentView, prevState) => {
          const docChanged = currentView.state.doc !== prevState.doc;
          if (!docChanged && currentView.state.selection.eq(prevState.selection)) return;
          const sched = docPlanLocalCursorPublishSchedule(docChanged, Date.now() - lastPublishedAt, LOCAL_CURSOR_AWARENESS_COALESCE_MS, coalesceTimer !== null);
          if (sched.action === "publish_now") publishCursorNow();
          else if (sched.action === "schedule_timer") coalesceTimer = setTimeout(publishCursorNow, sched.delay_ms);
        },
        destroy: () => {
          clearCoalesceTimer();
          view.dom.removeEventListener("focusin", onFocusChange); view.dom.removeEventListener("focusout", onFocusChange);
          awareness.off("change", awarenessListener); awareness.setLocalStateField("cursor", null);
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
            if (cursor.hasAttribute("data-external-working-cursor") || !isElementOwnedByEditorRoot(view.dom, cursor)) continue;
            cursor.classList.remove("is-active");
            requestAnimationFrame(() => { if (!view.isDestroyed && !view.composing && view.dom.dataset.composing === undefined) cursor.classList.add("is-active"); });
          }
        }
      };
      awareness.on("change", changed);
      return { destroy: () => awareness.off("change", changed) };
    },
  });
}

const REMOTE_CURSOR_TYPING_SETTLE_MS = 450;

function cursorGlide(awareness: Awareness, observeFloatingFlags = true): Plugin {
  return new Plugin({
    view: (initialView) => {
      const releaseFlags = !observeFloatingFlags || initialView.dom.closest(".app-message-timeline") ? undefined : observeFloatingCursorFlags(initialView.dom);
      const liveCursors = initialView.dom.getElementsByClassName("ProseMirror-yjs-cursor");
      const anchors = new Map<number, { docX: number; docY: number; scrollEl: HTMLElement | null; node: HTMLElement; at: number }>();
      const activeAnims = new Map<number, Animation>();
      const typingTimers = new Map<number, number>();
      const visibilityCleanups = new Map<HTMLElement, () => void>();
      let scrollTarget: EventTarget | null = null;
      let scrollElRef: HTMLElement | null = null;
      let awarenessDirty = true;

      const onAwarenessChange = (c: { added: number[]; updated: number[]; removed: number[] }) => {
        if (docHasRemoteAwarenessChange(c.added, c.updated, c.removed, awareness.clientID)) awarenessDirty = true;
      };
      awareness.on("change", onAwarenessChange);
      const syncCursorVisibility = (activeNodes: ReadonlySet<HTMLElement>) => {
        for (const [node, unobserve] of visibilityCleanups) if (!activeNodes.has(node) || !node.isConnected) { unobserve(); visibilityCleanups.delete(node); }
        for (const node of activeNodes) if (!visibilityCleanups.has(node)) { const u = observeAnimationVisibility(node); if (u) visibilityCleanups.set(node, u); }
      };
      const clearTyping = (clientId: number) => { const t = typingTimers.get(clientId); if (t !== undefined) { window.clearTimeout(t); typingTimers.delete(clientId); } };
      const cancelAllAnims = () => { for (const anim of activeAnims.values()) anim.cancel(); activeAnims.clear(); };
      const attachScroll = (nextScrollEl: HTMLElement | null) => {
        const nextTarget: EventTarget = nextScrollEl ?? window;
        if (scrollTarget === nextTarget) return;
        scrollTarget?.removeEventListener("scroll", cancelAllAnims);
        scrollTarget = nextTarget; scrollElRef = nextScrollEl;
        scrollTarget.addEventListener("scroll", cancelAllAnims, { passive: true });
      };
      const measure = (cursor: HTMLElement, scrollEl: HTMLElement | null, now: number) => {
        const r = cursor.getBoundingClientRect();
        const hr = scrollEl ? scrollEl.getBoundingClientRect() : null;
        const c = docComputeCursorDocCoords(r.width, r.height, r.left, r.top, Boolean(scrollEl), hr?.left ?? 0, hr?.top ?? 0, scrollEl?.scrollLeft ?? 0, scrollEl?.scrollTop ?? 0, window.scrollX, window.scrollY);
        return c.valid ? { docX: c.doc_x, docY: c.doc_y, scrollEl, node: cursor, at: now } : null;
      };
      const pruneAnchors = (seenClients: number[], now: number) => {
        if (anchors.size === 0) return;
        const entries = Array.from(anchors.entries());
        for (const cid of docPlanCursorGlidePrune(entries.map(([id]) => id), entries.map(([, a]) => now - a.at), seenClients, Array.from(awareness.getStates().keys()), CURSOR_GLIDE_MAX_AGE_MS)) {
          anchors.delete(cid); activeAnims.get(cid)?.cancel(); activeAnims.delete(cid); clearTyping(cid);
        }
      };
      const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      return {
        update: (view: EditorView, prevState: EditorState) => {
          const docChanged = !prevState.doc.eq(view.state.doc);
          if (liveCursors.length === 0) {
            awarenessDirty = false;
            if (visibilityCleanups.size > 0) syncCursorVisibility(new Set());
            pruneAnchors([], Date.now());
            return;
          }
          if (!docChanged && !awarenessDirty) return;
          awarenessDirty = false;
          const now = Date.now();
          const scrollEl = scrollElRef?.isConnected ? scrollElRef : findVerticalScrollContainer(initialView.dom);
          attachScroll(scrollEl);
          const seenClients: number[] = [];
          const seenNodes = new Set<HTMLElement>();
          for (let i = 0; i < liveCursors.length; i += 1) {
            const cursor = liveCursors[i];
            if (!(cursor instanceof HTMLElement) || cursor.dataset.client === undefined || cursor.hasAttribute("data-external-working-cursor") || !isElementOwnedByEditorRoot(initialView.dom, cursor)) continue;
            seenNodes.add(cursor);
            const clientId = Number(cursor.dataset.client);
            seenClients.push(clientId);
            const existingAnim = activeAnims.get(clientId);
            const prev = anchors.get(clientId);
            const origin = existingAnim?.playState === "running" && prev?.node.isConnected ? (measure(prev.node, scrollEl, now) ?? prev) : prev;
            if (existingAnim && prev?.node === cursor) { existingAnim.cancel(); activeAnims.delete(clientId); }
            const current = measure(cursor, scrollEl, now);
            if (!current) continue;
            anchors.set(clientId, current);
            if (origin && origin.scrollEl === current.scrollEl && typeof cursor.animate === "function") {
              const plan = computeCursorGlide({ dx: origin.docX - current.docX, dy: origin.docY - current.docY, ageMs: now - origin.at, reducedMotion: reducedMotion() });
              if (plan) {
                if (existingAnim) { existingAnim.cancel(); activeAnims.delete(clientId); }
                cursor.dataset.typing = "true"; clearTyping(clientId);
                typingTimers.set(clientId, window.setTimeout(() => { typingTimers.delete(clientId); if (cursor.isConnected) delete cursor.dataset.typing; }, REMOTE_CURSOR_TYPING_SETTLE_MS));
                const anim = cursor.animate(
                  [{ transform: `translate3d(${plan.dx}px, ${plan.dy}px, 0)`, ...(plan.fromOpacity < 1 ? { opacity: plan.fromOpacity } : {}) }, { transform: "translate3d(0, 0, 0)", ...(plan.fromOpacity < 1 ? { opacity: 1 } : {}) }],
                  { duration: plan.durationMs, easing: plan.easing, fill: "none" },
                );
                activeAnims.set(clientId, anim);
                const finish = () => { if (activeAnims.get(clientId) === anim) activeAnims.delete(clientId); };
                anim.addEventListener("finish", finish, { once: true }); anim.addEventListener("cancel", finish, { once: true });
              }
            }
          }
          syncCursorVisibility(seenNodes);
          pruneAnchors(seenClients, now);
        },
        destroy: () => {
          releaseFlags?.(); awareness.off("change", onAwarenessChange);
          for (const u of visibilityCleanups.values()) u(); visibilityCleanups.clear();
          cancelAllAnims(); for (const t of typingTimers.values()) window.clearTimeout(t); typingTimers.clear();
          anchors.clear(); scrollTarget?.removeEventListener("scroll", cancelAllAnims); scrollTarget = null;
        },
      };
    },
  });
}

export function buildSharedYjsCursorPlugins(
  fragment: Y.XmlFragment, awareness: Awareness,
  options: { readonly cursorPresence?: () => CursorPresence; readonly cursorAppearance?: () => CursorAppearanceResolver | undefined; readonly cursorLocale?: () => "en" | "zh"; readonly defaultActivity?: string; readonly openCommentIds?: () => ReadonlySet<string>; readonly observeFloatingFlags?: boolean } = {},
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
        if (!isPrimaryAgentAwarenessClient(awareness.getStates(), clientId, { ownClientId: own, presenceOf, meta: awareness.meta })) return false;
        const cid = typeof (awareness.getStates().get(clientId) as { commentId?: unknown } | undefined)?.commentId === "string" ? ((awareness.getStates().get(clientId) as { commentId: string }).commentId).trim() : "";
        return !(cid && options.openCommentIds?.().has(cid));
      },
      cursorBuilder: (user, clientId) => {
        const state = awareness.getStates().get(clientId) as { activity?: unknown } | undefined;
        const appearance = state ? options.cursorAppearance?.()?.(state) : undefined;
        const activity = typeof state?.activity === "string" ? state.activity : options.defaultActivity;
        const locale = options.cursorLocale?.();
        return buildPageCursorElement(
          user as PageCursorAwarenessUser,
          clientId,
          presenceOf(clientId) === "idle",
          activity || locale ? { ...appearance, ...(activity ? { activity } : {}), ...(locale ? { locale } : {}) } : appearance,
        );
      },
      selectionBuilder: (user) => buildUnifiedPageSelectionAttrs(user),
    }),
    cursorActivity(awareness), cursorIdle(presenceOf), cursorStatus(awareness, options.defaultActivity, options.cursorLocale), cursorGlide(awareness, options.observeFloatingFlags ?? true),
  ];
}

export const REMOTE_CHANGE_MS = 4000;
interface RemoteChange { readonly client: number; readonly from: Y.RelativePosition; readonly to: Y.RelativePosition; readonly node: boolean; readonly at: number }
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

function buildRemoteChangeDecorations(state: EditorState, fragment: Y.XmlFragment, awareness: Awareness, changes: readonly RemoteChange[], now: number): DecorationSet {
  const mapping = yMapping(state);
  if (!mapping || !fragment.doc || changes.length === 0) return DecorationSet.empty;
  const resolve = (p: Y.RelativePosition) => { try { return relativePositionToAbsolutePosition(fragment.doc!, fragment, p, mapping as never); } catch { return null; } };
  const decorations: Decoration[] = [];
  for (const change of changes) {
    const user = (awareness.getStates().get(change.client) as { user?: { color?: string; kind?: string } } | undefined)?.user;
    const from = resolve(change.from);
    const to = change.node ? null : resolve(change.to);
    const nodeAtFrom = change.node && from !== null && from < state.doc.content.size ? state.doc.nodeAt(from) : null;
    const words = nodeAtFrom?.isTextblock ? textblockAt(state, from! + 1) : null;
    const plan = docPlanRemoteChangeDeco(
      now - change.at, REMOTE_CHANGE_MS, user?.color ?? "", user?.kind === "agent", change.client, change.node,
      from !== null, from ?? 0, to !== null, to ?? 0, state.doc.content.size,
      Boolean(words), words?.from ?? 0, words?.to ?? 0, Boolean(nodeAtFrom && !nodeAtFrom.isText && !nodeAtFrom.isTextblock), nodeAtFrom?.nodeSize ?? 0,
    );
    if (plan.kind === "none") continue;
    const attrs: Record<string, string> = { class: "page-remote-change", "data-client": String(plan.client_id), style: plan.style, ...(plan.is_agent ? { "data-agent": "" } : {}) };
    decorations.push(plan.kind === "node" ? Decoration.node(plan.from, plan.to, attrs) : Decoration.inline(plan.from, plan.to, attrs));
  }
  return DecorationSet.create(state.doc, decorations);
}

export function documentRemoteChanges(fragment: Y.XmlFragment, awareness: Awareness): Plugin {
  let changes: RemoteChange[] = [];
  return new Plugin({
    key: remoteChangesKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, value, _old, state) => (tr.docChanged || tr.getMeta(remoteChangesKey) ? buildRemoteChangeDecorations(state, fragment, awareness, changes, Date.now()) : value),
    },
    props: { decorations: (state) => remoteChangesKey.getState(state) },
    view: (view) => {
      let expiry = 0; let redraw = 0;
      const refresh = () => {
        if (redraw) return;
        redraw = requestAnimationFrame(() => {
          redraw = 0;
          if (view.isDestroyed) return;
          const now = Date.now();
          const plan = docPlanRemoteChangeExpiry(changes.map((c) => now - c.at), REMOTE_CHANGE_MS);
          changes = plan.keep_indices.map((idx) => changes[idx]!);
          view.dispatch(view.state.tr.setMeta(remoteChangesKey, true));
          window.clearTimeout(expiry);
          if (plan.has_next_expiry) expiry = window.setTimeout(refresh, plan.next_expiry_delay_ms);
        });
      };
      const observe = (events: Array<Y.YEvent<Y.XmlElement | Y.XmlText | Y.XmlFragment>>, transaction: Y.Transaction) => {
        if (transaction.local || transaction.beforeState.size === 0) return;
        const at = Date.now();
        for (const event of events) {
          for (let item = event.target._start; item; item = item.right) {
            if (item.deleted || !item.countable || !event.adds(item)) continue;
            const { client, clock } = item.id;
            changes.push({ client, node: item.content instanceof Y.ContentType, at, from: Y.createRelativePositionFromJSON({ item: { client, clock } }), to: Y.createRelativePositionFromJSON({ item: { client, clock: clock + item.length - 1 }, assoc: -1 }) });
          }
        }
        if (changes.length > 400) changes = changes.slice(-400);
        refresh();
      };
      const presenceChanged = (c: { added: number[]; updated: number[]; removed: number[] }) => {
        if (changes.length > 0 && docHasRemoteAwarenessChange(c.added, c.updated, c.removed, awareness.clientID)) refresh();
      };
      fragment.observeDeep(observe); awareness.on("change", presenceChanged);
      return { destroy: () => { fragment.unobserveDeep(observe); awareness.off("change", presenceChanged); cancelAnimationFrame(redraw); window.clearTimeout(expiry); } };
    },
  });
}
