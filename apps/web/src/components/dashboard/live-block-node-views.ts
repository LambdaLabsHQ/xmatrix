import { parseMarkdown } from "@xmatrix/protocol";
import type { Nodes } from "mdast";
import type { Node as DocNode } from "prosemirror-model";
import type { EditorView, NodeView } from "prosemirror-view";
import { codeLanguageLabel } from "./code-highlight";

export interface LiveBlockResolvedImage {
  readonly url?: string;
  readonly name?: string;
  readonly removable?: boolean;
}

export interface LiveBlockImageResolver {
  readonly resolve: (src: string) => LiveBlockResolvedImage | null;
  readonly onRemove?: (src: string) => void;
}

const ATTACHMENT_SRC_PATTERN = /^attachment:([^\s()]+)$/u;

export function attachmentIdFromImageSrc(src: string): string | null {
  const match = ATTACHMENT_SRC_PATTERN.exec(src);
  return match ? match[1] ?? null : null;
}

/**
 * Collects all `attachment:<id>` references currently present as ProseMirror
 * `image` nodes inside `doc`.
 */
export function inlineImageAttachmentIdsOfDoc(doc: DocNode): Set<string> {
  const ids = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name !== "image") return true;
    const id = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
    if (id) ids.add(id);
    return true;
  });
  return ids;
}

class LiveBlockImageNodeView implements NodeView {
  dom: HTMLElement;
  private node: DocNode;
  private view: EditorView;
  private getPos: () => number | undefined;
  private getResolver: () => LiveBlockImageResolver;

  constructor(
    node: DocNode,
    view: EditorView,
    getPos: () => number | undefined,
    getResolver: () => LiveBlockImageResolver,
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.getResolver = getResolver;
    this.dom = document.createElement("span");
    this.dom.className = "group/img relative my-1 mr-2 inline-block max-w-[min(16rem,100%)] overflow-hidden rounded-lg align-top [&.ProseMirror-selectednode]:outline-2 [&.ProseMirror-selectednode]:outline-offset-2 [&.ProseMirror-selectednode]:outline-primary";
    this.dom.contentEditable = "false";
    this.dom.dataset.testid = "live-block-inline-image";
    this.render();
  }

  private render(): void {
    this.dom.replaceChildren();
    const rawSrc = String(this.node.attrs.src ?? "");
    const rawAlt = String(this.node.attrs.alt ?? "");
    const isAttachment = ATTACHMENT_SRC_PATTERN.test(rawSrc);
    const resolver = this.getResolver();
    const resolved = isAttachment ? resolver.resolve(rawSrc) : null;
    const effectiveUrl = isAttachment ? resolved?.url : rawSrc;
    const label = resolved?.name || rawAlt || "image";
    this.dom.dataset.attachmentSrc = rawSrc;

    if (effectiveUrl) {
      const img = document.createElement("img");
      img.src = effectiveUrl;
      img.alt = label;
      img.draggable = false;
      img.className = "block max-h-48 max-w-full rounded-lg object-cover";
      this.dom.append(img);
    } else {
      const fallback = document.createElement("span");
      fallback.className = "inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground";
      fallback.textContent = label;
      this.dom.append(fallback);
    }

    if (resolved?.removable) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "absolute right-1.5 top-1.5 z-10 inline-flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition-opacity hover:bg-black/85 group-hover/img:opacity-100 group-focus-within/img:opacity-100";
      remove.setAttribute("aria-label", `Remove ${label}`);
      remove.innerHTML =
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
      remove.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const pos = this.getPos();
        if (pos !== undefined && !this.view.isDestroyed) {
          this.view.dispatch(this.view.state.tr.delete(pos, pos + this.node.nodeSize));
        }
        this.getResolver().onRemove?.(rawSrc);
      });
      this.dom.append(remove);
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const sameAttrs = node.attrs.src === this.node.attrs.src
      && node.attrs.alt === this.node.attrs.alt
      && node.attrs.title === this.node.attrs.title;
    this.node = node;
    if (!sameAttrs) {
      this.render();
    }
    return true;
  }

  stopEvent(event: Event): boolean {
    return event.target instanceof Element && Boolean(event.target.closest("button"));
  }

  ignoreMutation(): boolean {
    return true;
  }
}

export function liveBlockImageView(
  getResolver: () => LiveBlockImageResolver,
): (node: DocNode, view: EditorView, getPos: () => number | undefined) => NodeView {
  return (node, view, getPos) => new LiveBlockImageNodeView(node, view, getPos, getResolver);
}

class LiveBlockCodeBlockNodeView implements NodeView {
  dom: HTMLPreElement;
  contentDOM: HTMLElement;
  private node: DocNode;

  constructor(node: DocNode) {
    this.node = node;
    this.dom = document.createElement("pre");
    this.contentDOM = document.createElement("code");
    this.dom.append(this.contentDOM);
    this.syncLanguage(node);
  }

  private syncLanguage(node: DocNode): void {
    const language = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    if (language) {
      this.dom.dataset.language = language;
      this.dom.dataset.languageLabel = codeLanguageLabel(language).name;
    } else {
      delete this.dom.dataset.language;
      delete this.dom.dataset.languageLabel;
    }
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const prevLang = this.node.attrs.language;
    this.node = node;
    if (prevLang !== node.attrs.language) {
      this.syncLanguage(node);
    }
    return true;
  }
}

export function liveBlockCodeBlockView(): (node: DocNode) => NodeView {
  return (node) => new LiveBlockCodeBlockNodeView(node);
}

/**
 * Toggles the `checkboxIndex`-th GFM task list item (`[ ]` <-> `[x]`) in
 * `markdown` using the shared mdast tree so code fences and literal text are
 * never altered. Returns null when the index does not match a task item.
 */
export function toggleMarkdownTaskCheckbox(markdown: string, checkboxIndex: number): string | null {
  if (checkboxIndex < 0 || !markdown) return null;
  const tree = parseMarkdown(markdown);
  const taskLines: Array<{ line: number; checked: boolean }> = [];
  const visit = (node: Nodes) => {
    if (node.type === "listItem" && typeof node.checked === "boolean" && node.position) {
      taskLines.push({ line: node.position.start.line - 1, checked: node.checked });
    }
    if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(tree);

  const target = taskLines[checkboxIndex];
  if (!target) return null;
  const lines = markdown.split("\n");
  const rawLine = lines[target.line];
  if (rawLine === undefined) return null;
  const match = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/u.exec(rawLine);
  if (!match) return null;
  const nextMark = target.checked ? " " : "x";
  lines[target.line] = `${match[1]}${nextMark}${match[3]}${rawLine.slice(match[0].length)}`;
  return lines.join("\n");
}
