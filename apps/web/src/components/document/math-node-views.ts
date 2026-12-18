import { parseMathMarkdownSource } from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, TextSelection } from "prosemirror-state";
import type { EditorView, NodeView } from "prosemirror-view";
import { sealDocumentCommand } from "./document-transaction";
import {
  MATH_BLOCK_CLASS,
  MATH_INLINE_CLASS,
  hydrateMathElement,
} from "./math-renderer";

const MATH_BLOCK_EDIT_PRE_CLASS =
  "mt-1.5 rounded-[10px] bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)] px-3.5 py-2.5 font-mono text-[0.88em] leading-[1.55] text-foreground whitespace-pre-wrap outline-none";

const MATH_INLINE_EDIT_WRAP_CLASS =
  "inline-flex items-baseline gap-0.5 rounded-[5px] bg-[color-mix(in_oklch,var(--foreground)_6%,transparent)] px-1.5 py-0 font-mono text-[0.88em] text-foreground ring-1 ring-primary/40";

const MATH_INLINE_EDIT_INPUT_CLASS =
  "min-w-[3ch] border-0 bg-transparent p-0 font-mono text-inherit text-foreground outline-none";

const mathBlockViewsByEditor = new WeakMap<EditorView, Set<MathBlockNodeView>>();

function registerMathBlockView(view: EditorView, instance: MathBlockNodeView): void {
  let set = mathBlockViewsByEditor.get(view);
  if (!set) {
    set = new Set();
    mathBlockViewsByEditor.set(view, set);
  }
  set.add(instance);
}

function unregisterMathBlockView(view: EditorView, instance: MathBlockNodeView): void {
  const set = mathBlockViewsByEditor.get(view);
  if (!set) return;
  set.delete(instance);
  if (set.size === 0) mathBlockViewsByEditor.delete(view);
}

function isSelectionInsideNode(
  view: EditorView,
  getPos: () => number | undefined,
  node: DocNode,
): boolean {
  if (!view.editable) return false;
  const pos = getPos();
  if (typeof pos !== "number") return false;
  const { from, to } = view.state.selection;
  return from >= pos && to <= pos + node.nodeSize;
}

class MathBlockNodeView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private node: DocNode;
  private view: EditorView;
  private getPos: () => number | undefined;
  private isMath: boolean;
  private previewEl: HTMLDivElement | null = null;
  private cancelHydrate: (() => void) | null = null;
  private lastTex: string | null = null;
  private editingSource = false;

  constructor(node: DocNode, view: EditorView, getPos: () => number | undefined) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    const parsed = parseMathMarkdownSource(node.textContent, true);
    this.isMath = parsed !== null;

    if (!this.isMath) {
      const pre = document.createElement("pre");
      pre.setAttribute("data-markdown", "");
      this.dom = pre;
      this.contentDOM = pre;
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.dataset.mathBlockView = "true";

    const preview = document.createElement("div");
    preview.contentEditable = "false";
    preview.dataset.mathFormula = "block";
    preview.className = `${MATH_BLOCK_CLASS}${view.editable ? " cursor-pointer rounded-[10px] transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)]" : ""}`;
    preview.addEventListener("mousedown", (event) => {
      if (!this.view.editable || event.button !== 0) return;
      const pos = this.getPos();
      if (typeof pos !== "number") return;
      event.preventDefault();
      this.editingSource = true;
      this.syncEditVisibility();
      const targetPos = Math.min(pos + 1, this.view.state.doc.content.size);
      this.view.dispatch(
        this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, targetPos)),
      );
      this.view.focus();
    });

    const pre = document.createElement("pre");
    pre.setAttribute("data-markdown", "");
    pre.className = MATH_BLOCK_EDIT_PRE_CLASS;
    pre.hidden = true;

    wrapper.append(preview, pre);
    this.dom = wrapper;
    this.previewEl = preview;
    this.contentDOM = pre;

    registerMathBlockView(view, this);
    this.syncMathContent();
    this.syncEditVisibility();
    this.syncSelectionState();
  }

  private syncMathContent(): void {
    if (!this.previewEl) return;
    const raw = this.node.textContent;
    const parsed = parseMathMarkdownSource(raw, true);
    if (!parsed) {
      this.cancelHydrate?.();
      this.cancelHydrate = null;
      this.lastTex = null;
      this.previewEl.textContent = raw;
      this.previewEl.dataset.mathState = "error";
      return;
    }
    if (this.lastTex === parsed.tex && this.previewEl.dataset.mathState === "ready") return;
    this.lastTex = parsed.tex;
    this.cancelHydrate?.();
    this.cancelHydrate = hydrateMathElement(this.previewEl, parsed.tex, true, raw);
  }

  private syncEditVisibility(): void {
    if (!this.isMath) return;
    this.contentDOM.hidden = !this.editingSource;
    this.dom.dataset.mathEditing = this.editingSource ? "true" : "false";
  }

  syncSelectionState(): void {
    if (!this.isMath) return;
    const inside = isSelectionInsideNode(this.view, this.getPos, this.node);
    if (inside !== this.editingSource) {
      this.editingSource = inside;
      this.syncEditVisibility();
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const nextIsMath = parseMathMarkdownSource(node.textContent, true) !== null;
    // Stay in math view while actively editing source even if the user momentarily
    // clears/edits the delimiters; once unfocused, revert non-math nodes cleanly.
    if (this.isMath && !nextIsMath && !this.editingSource) return false;
    if (!this.isMath && nextIsMath) return false;
    this.node = node;
    if (this.isMath) {
      this.syncMathContent();
      this.syncSelectionState();
    }
    return true;
  }

  destroy(): void {
    this.cancelHydrate?.();
    this.cancelHydrate = null;
    if (this.isMath) unregisterMathBlockView(this.view, this);
  }

  stopEvent(event: Event): boolean {
    if (!this.isMath || !this.previewEl) return false;
    const target = event.target instanceof Node ? event.target : null;
    return Boolean(target && this.previewEl.contains(target));
  }

  ignoreMutation(mutation: MutationRecord | { type: string; target: Node }): boolean {
    if (!this.isMath) return false;
    const target = mutation.target;
    if (this.previewEl && (this.previewEl === target || this.previewEl.contains(target))) return true;
    return mutation.type === "attributes" && (target === this.dom || target === this.contentDOM);
  }
}

class MathInlineNodeView implements NodeView {
  dom: HTMLElement;
  private isMath: boolean;
  private cancelHydrate: (() => void) | null = null;
  private editingInput: HTMLInputElement | null = null;
  private lastSource: string;

  constructor(
    private node: DocNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
  ) {
    this.lastSource = String(node.attrs.source ?? "");
    const parsed = parseMathMarkdownSource(this.lastSource, false);
    this.isMath = parsed !== null;

    if (!this.isMath) {
      const code = document.createElement("code");
      code.setAttribute("data-markdown", "");
      code.textContent = this.lastSource;
      this.dom = code;
      return;
    }

    const span = document.createElement("span");
    span.contentEditable = "false";
    span.dataset.mathFormula = "inline";
    span.className = `${MATH_INLINE_CLASS}${view.editable ? " cursor-pointer rounded-[4px] px-[1px] transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_5%,transparent)]" : ""}`;
    span.addEventListener("mousedown", (event) => {
      if (!this.view.editable || event.button !== 0 || this.editingInput) return;
      event.preventDefault();
      event.stopPropagation();
      this.openInlineEditor();
    });
    this.dom = span;
    this.renderDisplay();
  }

  private renderDisplay(): void {
    this.editingInput = null;
    const raw = String(this.node.attrs.source ?? "");
    const parsed = parseMathMarkdownSource(raw, false);
    this.dom.className = `${MATH_INLINE_CLASS}${this.view.editable ? " cursor-pointer rounded-[4px] px-[1px] transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_5%,transparent)]" : ""}`;
    this.dom.dataset.mathEditing = "false";
    if (!parsed) {
      this.dom.textContent = raw;
      this.dom.dataset.mathState = "error";
      return;
    }
    this.cancelHydrate?.();
    this.cancelHydrate = hydrateMathElement(this.dom, parsed.tex, false, raw);
  }

  private openInlineEditor(): void {
    const raw = String(this.node.attrs.source ?? "");
    const parsed = parseMathMarkdownSource(raw, false);
    if (!parsed) return;
    const isDouble = raw.startsWith("$$") && raw.endsWith("$$");
    const delim = isDouble ? "$$" : "$";

    this.cancelHydrate?.();
    this.cancelHydrate = null;
    this.dom.replaceChildren();
    this.dom.className = MATH_INLINE_EDIT_WRAP_CLASS;
    this.dom.dataset.mathEditing = "true";

    const openDelim = document.createElement("span");
    openDelim.className = "text-muted-foreground/70 select-none";
    openDelim.textContent = delim;

    const input = document.createElement("input");
    input.type = "text";
    input.value = parsed.tex;
    input.className = MATH_INLINE_EDIT_INPUT_CLASS;
    input.setAttribute("aria-label", "Edit math formula");
    const syncWidth = () => {
      input.style.width = `${Math.max(3, input.value.length + 1)}ch`;
    };
    syncWidth();

    const closeDelim = document.createElement("span");
    closeDelim.className = "text-muted-foreground/70 select-none";
    closeDelim.textContent = delim;

    let finished = false;
    const finish = (commit: boolean) => {
      if (finished) return;
      finished = true;
      this.editingInput = null;
      const nextTex = input.value.trim();
      const pos = this.getPos();
      if (commit && typeof pos === "number" && !this.view.isDestroyed) {
        if (!nextTex) {
          this.view.dispatch(
            sealDocumentCommand(
              this.view.state.tr.delete(pos, pos + this.node.nodeSize),
            ),
          );
          this.view.focus();
          return;
        }
        const nextSource = `${delim}${nextTex}${delim}`;
        if (nextSource !== raw) {
          const tr = this.view.state.tr.setNodeMarkup(pos, undefined, {
            ...this.node.attrs,
            source: nextSource,
          });
          const afterPos = Math.min(pos + this.node.nodeSize, tr.doc.content.size);
          tr.setSelection(TextSelection.near(tr.doc.resolve(afterPos)));
          this.view.dispatch(sealDocumentCommand(tr));
          this.view.focus();
          return;
        }
      }
      this.renderDisplay();
      if (!this.view.isDestroyed) {
        if (typeof pos === "number") {
          const afterPos = Math.min(pos + this.node.nodeSize, this.view.state.doc.content.size);
          this.view.dispatch(
            this.view.state.tr.setSelection(TextSelection.near(this.view.state.doc.resolve(afterPos))),
          );
        }
        this.view.focus();
      }
    };

    input.addEventListener("input", syncWidth);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));

    this.editingInput = input;
    this.dom.append(openDelim, input, closeDelim);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const nextSource = String(node.attrs.source ?? "");
    const nextIsMath = parseMathMarkdownSource(nextSource, false) !== null;
    if (nextIsMath !== this.isMath) return false;
    this.node = node;
    if (nextSource === this.lastSource) return true;
    this.lastSource = nextSource;
    if (!this.isMath) {
      this.dom.textContent = nextSource;
      return true;
    }
    if (!this.editingInput) {
      this.renderDisplay();
    }
    return true;
  }

  destroy(): void {
    this.cancelHydrate?.();
    this.cancelHydrate = null;
    this.editingInput = null;
  }

  stopEvent(event: Event): boolean {
    if (!this.isMath) return false;
    if (this.editingInput) return true;
    return event.type === "mousedown";
  }

  ignoreMutation(): boolean {
    return true;
  }
}

export function mathBlockNodeView(): (
  node: DocNode,
  view: EditorView,
  getPos: () => number | undefined,
) => NodeView {
  return (node, view, getPos) => new MathBlockNodeView(node, view, getPos);
}

export function mathInlineNodeView(): (
  node: DocNode,
  view: EditorView,
  getPos: () => number | undefined,
) => NodeView {
  return (node, view, getPos) => new MathInlineNodeView(node, view, getPos);
}

/** Keeps display math block views synced with the active ProseMirror selection. */
export function mathBlockFocusPlugin(): Plugin {
  return new Plugin({
    view: () => ({
      update(view, prevState) {
        if (view.state.doc === prevState.doc && view.state.selection.eq(prevState.selection)) return;
        const instances = mathBlockViewsByEditor.get(view);
        if (!instances || instances.size === 0) return;
        for (const instance of instances) {
          instance.syncSelectionState();
        }
      },
    }),
  });
}
