import { trailingAsciiSpaces } from "@xmatrix/core-mbt";
import { markdownToPageDoc, pageSchema } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { EditorState, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { LiveBlockCaretTarget } from "./live-block-editor";
import { proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import type { LiveBlockMediaPortalTarget } from "./live-block-node-views";
import type { DocumentAttachmentUploadStatus } from "./workspace-shell-recovered";

export interface DocSnapshot {
  readonly doc: DocNode;
  readonly from: number;
  readonly to: number;
}

export function detectLiveMediaKind(file: { kind?: string; type?: string; mimeType?: string; name?: string }): "video" | "image" | "file" {
  const mime = file.mimeType ?? file.type ?? "";
  const name = file.name ?? "";
  if (file.kind === "video" || mime.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv|mkv|avi|mpe?g)$/iu.test(name)) {
    return "video";
  }
  if (file.kind === "image" || mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif)$/iu.test(name)) {
    return "image";
  }
  return "file";
}

export function uploadProgressLabel(status: DocumentAttachmentUploadStatus, progress: number): string {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  if (status === "compressing") return `Compressing ${pct}%`;
  if (status === "uploading") return `Uploading ${pct}%`;
  return "Preparing…";
}

export function sameStringSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

const UNDO_GROUP_MS = 600;
const MAX_UNDO_STEPS = 80;

export class BlockHistory {
  private undoStack: DocSnapshot[] = [];
  private redoStack: DocSnapshot[] = [];
  private lastRecordedAt = 0;

  record(snapshot: DocSnapshot): void {
    const now = Date.now();
    if (this.undoStack.length > 0 && now - this.lastRecordedAt < UNDO_GROUP_MS) {
      this.redoStack = [];
      return;
    }
    this.undoStack.push(snapshot);
    if (this.undoStack.length > MAX_UNDO_STEPS) this.undoStack.shift();
    this.redoStack = [];
    this.lastRecordedAt = now;
  }

  undo(current: DocSnapshot): DocSnapshot | undefined {
    const prev = this.undoStack.pop();
    if (!prev) return undefined;
    this.redoStack.push(current);
    this.lastRecordedAt = 0;
    return prev;
  }

  redo(current: DocSnapshot): DocSnapshot | undefined {
    const next = this.redoStack.pop();
    if (!next) return undefined;
    this.undoStack.push(current);
    this.lastRecordedAt = 0;
    return next;
  }
}

/**
 * Resolves selections that depend only on the ProseMirror document (no DOM layout),
 * so `EditorState.create` can initialize them directly without a post-mount dispatch.
 * Returns `null` for layout-dependent targets (`coords`, `boundary`).
 */
export function resolveStaticInitialSelection(
  doc: DocNode,
  target?: LiveBlockCaretTarget,
  options?: { readonly defaultToStart?: boolean },
): Selection | null {
  if (!target) return options?.defaultToStart ? Selection.atStart(doc) : Selection.atEnd(doc);
  if (target.kind === "end") return Selection.atEnd(doc);
  if (target.kind === "start") return Selection.atStart(doc);
  if (target.kind === "offset") {
    const pos = proseMirrorPosOfMarkdownOffset(doc, target.offset);
    return TextSelection.near(doc.resolve(Math.min(pos, doc.content.size)));
  }
  if (target.kind === "range") {
    const pmStart = Math.max(0, Math.min(proseMirrorPosOfMarkdownOffset(doc, target.start), doc.content.size));
    const pmEnd = Math.max(pmStart, Math.min(proseMirrorPosOfMarkdownOffset(doc, target.end), doc.content.size));
    return TextSelection.create(doc, pmStart, pmEnd);
  }
  return null;
}

export function resolveInitialSelection(view: EditorView, target?: LiveBlockCaretTarget): Selection {
  const doc = view.state.doc;
  if (!target || target.kind === "end" || target.kind === "start" || target.kind === "offset" || target.kind === "range") {
    return resolveStaticInitialSelection(doc, target)!;
  }
  if (target.kind === "coords") {
    const found = view.posAtCoords({ left: target.left, top: target.top });
    const hitEl = view.dom.ownerDocument?.elementFromPoint?.(target.left, target.top);
    const cellEl = hitEl instanceof Element ? hitEl.closest<HTMLElement>("td, th") : null;
    if (cellEl && view.dom.contains(cellEl)) {
      try {
        const cellStart = view.posAtDOM(cellEl, 0);
        const $cell = doc.resolve(Math.max(0, Math.min(cellStart, doc.content.size)));
        for (let depth = $cell.depth; depth >= 1; depth -= 1) {
          const role = $cell.node(depth).type.spec.tableRole;
          if (role === "cell" || role === "header_cell") {
            const cellFrom = $cell.start(depth);
            const cellTo = $cell.end(depth);
            if (found && found.pos >= cellFrom && found.pos <= cellTo) {
              return TextSelection.near(doc.resolve(found.pos));
            }
            if (cellFrom === cellTo) {
              return TextSelection.create(doc, cellFrom);
            }
            const firstCharLeft = view.coordsAtPos(cellFrom).left;
            return TextSelection.create(doc, target.left <= firstCharLeft ? cellFrom : cellTo);
          }
        }
      } catch {
        // Fall through to standard posAtCoords resolution below.
      }
    }
    if (found) return TextSelection.near(doc.resolve(found.pos));
    return Selection.atEnd(doc);
  }
  const rect = view.dom.getBoundingClientRect();
  const y = target.edge === "top" ? rect.top + 8 : Math.max(rect.top + 8, rect.bottom - 8);
  const found = view.posAtCoords({ left: target.goalX, top: y });
  if (found) return TextSelection.near(doc.resolve(found.pos));
  return target.edge === "top" ? Selection.atStart(doc) : Selection.atEnd(doc);
}

export function isAtVisualBoundary(view: EditorView, direction: "up" | "down"): boolean {
  const { selection, doc } = view.state;
  if (!selection.empty) return false;
  const pos = selection.from;
  try {
    const caretCoords = view.coordsAtPos(pos);
    const edgePos = direction === "up"
      ? Selection.atStart(doc).from
      : Selection.atEnd(doc).to;
    const edgeCoords = view.coordsAtPos(edgePos);
    return direction === "up"
      ? caretCoords.top <= edgeCoords.top + 4
      : caretCoords.bottom >= edgeCoords.bottom - 4;
  } catch {
    return direction === "up"
      ? pos <= Selection.atStart(doc).from
      : pos >= Selection.atEnd(doc).to;
  }
}

const docHasTableCache = new WeakMap<DocNode, boolean>();

export interface LiveBlockDocCache {
  getOrBuildLiveDoc(markdown: string, builder: (source: string) => DocNode): DocNode;
}

export function docHasTable(doc: DocNode): boolean {
  const cached = docHasTableCache.get(doc);
  if (cached !== undefined) return cached;
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type.spec.tableRole === "table") {
      found = true;
      return false;
    }
    return !node.isTextblock;
  });
  docHasTableCache.set(doc, found);
  return found;
}

function parseInitialDocUncached(initialBody: string): DocNode {
  return restoreEditorTail(initialBody, markdownToPageDoc(initialBody));
}

export function restoreEditorTail(initialBody: string, doc: DocNode): DocNode {
  if (initialBody.endsWith("\n\n") && doc.lastChild && doc.lastChild.content.size > 0) {
    const state = EditorState.create({ schema: pageSchema, doc });
    return state.apply(state.tr.insert(doc.content.size, pageSchema.nodes.paragraph.create())).doc;
  }
  const trailingSpaces = trailingAsciiSpaces(initialBody);
  if (!trailingSpaces) return doc;
  const plain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  if (plain.endsWith(trailingSpaces)) return doc;
  const endPos = Selection.atEnd(doc).to;
  const $end = doc.resolve(endPos);
  if (!$end.parent.isTextblock) return doc;
  const state = EditorState.create({ schema: pageSchema, doc });
  return state.apply(state.tr.insertText(trailingSpaces, endPos)).doc;
}

export function buildInitialDoc(initialBody: string, cache?: LiveBlockDocCache | null): DocNode {
  return cache ? cache.getOrBuildLiveDoc(initialBody, parseInitialDocUncached) : parseInitialDocUncached(initialBody);
}

export function isInsideCompletionSurface(node: Node | null): boolean {
  if (!(node instanceof Element)) return false;
  // The row menu owns its own actions. Treating its role="menu" as an
  // editor completion would leave the previous draft open behind Write here.
  if (node.closest(".app-block-context-menu")) return false;
  return Boolean(
    node.closest(
      ".app-mention-suggestions, [data-testid='composer-reference-suggestions'], [data-live-block-completion-popover], [data-testid='live-block-mention-menu'], [data-testid='message-selection-menu'], [data-details-drawer], [data-rail-agent-popover], [aria-label='Channel details'], [role='listbox'], [role='menu']",
    ),
  );
}

export function mediaPortalTargetKey(target: LiveBlockMediaPortalTarget): string {
  return target.kind === "attachment"
    ? `attachment:${target.refId}`
    : `markdown_image:${target.src}\u0000${target.alt}`;
}
