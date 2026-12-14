import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { DOMSerializer, type Node as DocNode } from "prosemirror-model";
import { markdownToPageDoc, pageSchema, type PageDocHunk } from "@xmatrix/protocol/page-document";
import { computeRecentDiffHunks, stepRecentDiffIndex } from "./page-recent-changes-model";

/** Summary of the inline recent-change diffs currently overlaid on the live document. */
export interface RecentDiffReport {
  /** Total diff hunks in reading order (top to bottom). */
  readonly count: number;
  /** Zero-based index of the active diff hunk (`0 .. count - 1`). */
  readonly current: number;
  /** True once the baseline has been diffed against a hydrated live document. */
  readonly ready: boolean;
}

/** Imperative navigation handle exposed by `PageEditor` / `PageDocumentStatic` for the top-right diff stepper. */
export interface RecentDiffControl {
  step(by: -1 | 0 | 1): void;
}

interface RecentDiffState {
  readonly baseline: string | null;
  readonly baseDoc: DocNode | null;
  readonly hunks: readonly PageDocHunk[];
  readonly current: number;
  readonly ready: boolean;
  readonly decorations: DecorationSet;
}

type Meta =
  | {
      readonly baseline: string | null;
      readonly initialCurrent?: number;
      readonly skipInitialScroll?: boolean;
    }
  | { readonly hunks: readonly PageDocHunk[]; readonly ready: boolean }
  | { readonly step: -1 | 0 | 1 }
  | { readonly setCurrent: number };

export const recentDiffKey = new PluginKey<RecentDiffState>("page-recent-diff");

/** Pending scroll requests per EditorView (`true` = smooth on button clicks, `false` = instant on initial open). */
const pendingScroll = new WeakMap<EditorView, boolean>();

const domSerializer = DOMSerializer.fromSchema(pageSchema);

const DIFF_BLOCK_BAR_BASE =
  "relative after:content-[''] after:pointer-events-none after:absolute after:top-[0.15em] after:bottom-[0.15em] after:-left-[14px] after:w-[3px] after:rounded-[3px]";

const DIFF_ADDED_INLINE_BASE =
  "page-diff-added rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.17)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.22)] dark:text-[oklch(0.84_0.12_148)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";
const DIFF_ADDED_INLINE_CURRENT =
  "page-diff-added is-current rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.30)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.34)] dark:text-[oklch(0.84_0.12_148)] shadow-[inset_0_-1.5px_0_oklch(0.46_0.14_148/0.72)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";

const DIFF_ADDED_BLOCK_BASE =
  `${DIFF_BLOCK_BAR_BASE} page-diff-added is-block rounded-[4px] bg-[oklch(0.62_0.14_148/0.11)] after:bg-[oklch(0.48_0.14_148)]`;
const DIFF_ADDED_BLOCK_CURRENT =
  `${DIFF_BLOCK_BAR_BASE} page-diff-added is-block is-current rounded-[4px] bg-[oklch(0.62_0.14_148/0.20)] after:w-[4px] after:bg-[oklch(0.48_0.14_148)]`;

const DIFF_REMOVED_INLINE_BASE =
  "page-diff-removed rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.13)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";
const DIFF_REMOVED_INLINE_CURRENT =
  "page-diff-removed is-current rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.24)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";

const DIFF_REMOVED_BLOCK_BASE =
  `${DIFF_BLOCK_BAR_BASE} page-diff-removed is-block rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.10)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:bg-[oklch(0.53_0.175_24)]`;
const DIFF_REMOVED_BLOCK_CURRENT =
  `${DIFF_BLOCK_BAR_BASE} page-diff-removed is-block is-current rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.18)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:w-[4px] after:bg-[oklch(0.53_0.175_24)]`;

const DIFF_CHANGED_BLOCK_BASE =
  `${DIFF_BLOCK_BAR_BASE} page-diff-changed-block after:bg-[var(--m-ink-attention,var(--accent))]`;
const DIFF_CHANGED_BLOCK_CURRENT =
  `${DIFF_BLOCK_BAR_BASE} page-diff-changed-block is-current rounded-[4px] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_7%,transparent)] after:w-[4px] after:bg-[var(--m-ink-attention,var(--accent))]`;

const DIFF_ADDED_BLOCK_BASE_TOKENS = DIFF_ADDED_BLOCK_BASE.split(" ");
const DIFF_ADDED_BLOCK_CURRENT_TOKENS = DIFF_ADDED_BLOCK_CURRENT.split(" ");
const DIFF_CHANGED_BLOCK_BASE_TOKENS = DIFF_CHANGED_BLOCK_BASE.split(" ");
const DIFF_CHANGED_BLOCK_CURRENT_TOKENS = DIFF_CHANGED_BLOCK_CURRENT.split(" ");

function createRemovedDiffElement(
  domDocument: Document,
  tag: "div" | "span",
  block: boolean,
  current: boolean,
  index: number,
): HTMLElement {
  const el = domDocument.createElement(tag);
  el.className = block
    ? current ? DIFF_REMOVED_BLOCK_CURRENT : DIFF_REMOVED_BLOCK_BASE
    : current ? DIFF_REMOVED_INLINE_CURRENT : DIFF_REMOVED_INLINE_BASE;
  el.contentEditable = "false";
  el.dataset.diffIndex = String(index);
  el.dataset.diffKind = "removed";
  if (current) el.dataset.diffCurrent = "true";
  return el;
}

function removedBlocksWidget(
  hunk: PageDocHunk,
  current: boolean,
  index: number,
  domDocument: Document = document,
): HTMLElement {
  const el = createRemovedDiffElement(domDocument, "div", true, current, index);
  el.setAttribute("aria-label", "Removed content");
  el.append(domSerializer.serializeFragment(hunk.content, { document: domDocument }));
  return el;
}

function removedInlineWidget(
  text: string,
  block: boolean,
  current: boolean,
  index: number,
  domDocument: Document = document,
): HTMLElement {
  const el = createRemovedDiffElement(domDocument, block ? "div" : "span", block, current, index);
  el.textContent = text;
  return el;
}

function resolveTextblockStart(doc: DocNode, pos: number): number | null {
  const clamped = Math.max(0, Math.min(pos, doc.content.size));
  const $pos = doc.resolve(clamped);
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    const node = $pos.node(depth);
    if (node.isTextblock) return $pos.before(depth);
  }
  return null;
}

/**
 * Scrolls the active inline diff hunk (`[data-diff-current="true"]`) into the vertical center of
 * the reading viewport. Uses synchronous `scrollTop` assignment when `smooth === false` so calling
 * inside `useLayoutEffect` paints Frame 1 already positioned on the diff with zero flash.
 */
export function scrollRecentDiffTargetIntoView(root: HTMLElement, smooth: boolean): boolean {
  const target =
    root.querySelector<HTMLElement>('[data-diff-current="true"]:not(.page-diff-changed-block)') ??
    root.querySelector<HTMLElement>('[data-diff-current="true"]');
  if (!target) return false;
  const scrollContainer = root.closest<HTMLElement>(".app-page-article, .app-mobile-page-article");
  if (scrollContainer && !smooth) {
    const containerBox = scrollContainer.getBoundingClientRect();
    const targetBox = target.getBoundingClientRect();
    if (containerBox.height > 0 && (targetBox.height > 0 || targetBox.width > 0)) {
      const desiredTop = containerBox.top + Math.max(24, (containerBox.height - targetBox.height) / 2);
      const maxScroll = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
      const nextScrollTop = Math.max(0, Math.min(maxScroll, scrollContainer.scrollTop + (targetBox.top - desiredTop)));
      if (Math.abs(nextScrollTop - scrollContainer.scrollTop) >= 0.5) {
        scrollContainer.scrollTop = nextScrollTop;
      }
      return true;
    }
  }
  target.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  return true;
}

interface StaticBlockDiffEntry {
  readonly kind: "added" | "changed";
  readonly index: number;
}

interface StaticInlineAddedEntry {
  readonly from: number;
  readonly to: number;
  readonly index: number;
}

interface StaticRemovedEntry {
  readonly at: number;
  readonly text: string;
  readonly block: boolean;
  readonly index: number;
}

interface StaticDiffPlan {
  readonly topRemovedBlocks: Map<number, Array<{ readonly hunk: PageDocHunk; readonly index: number }>>;
  readonly blockDiffs: Map<number, StaticBlockDiffEntry>;
  readonly blockRemovedWidgets: Map<number, StaticRemovedEntry[]>;
  readonly inlineAddedByBlock: Map<number, StaticInlineAddedEntry[]>;
  readonly inlineRemovedByBlock: Map<number, StaticRemovedEntry[]>;
  readonly activeRanges: Array<{ readonly from: number; readonly to: number }>;
}

function buildStaticDiffPlan(doc: DocNode, hunks: readonly PageDocHunk[]): StaticDiffPlan {
  const topRemovedBlocks = new Map<number, Array<{ readonly hunk: PageDocHunk; readonly index: number }>>();
  const blockDiffs = new Map<number, StaticBlockDiffEntry>();
  const blockRemovedWidgets = new Map<number, StaticRemovedEntry[]>();
  const inlineAddedByBlock = new Map<number, StaticInlineAddedEntry[]>();
  const inlineRemovedByBlock = new Map<number, StaticRemovedEntry[]>();
  const activeRanges: Array<{ readonly from: number; readonly to: number }> = [];

  hunks.forEach((hunk, index) => {
    if (hunk.from === hunk.to) {
      const list = topRemovedBlocks.get(hunk.from) ?? [];
      list.push({ hunk, index });
      topRemovedBlocks.set(hunk.from, list);
      return;
    }

    activeRanges.push({ from: hunk.from, to: hunk.to });
    const wholeAddedBlocks = new Set<number>();
    const modifiedTextblocks = new Set<number>();

    for (const change of hunk.changes) {
      if (change.kind === "added") {
        if (change.block) {
          const node = doc.nodeAt(change.from);
          if (node && !node.isText) {
            wholeAddedBlocks.add(change.from);
            blockDiffs.set(change.from, { kind: "added", index });
          }
        } else if (change.from < change.to) {
          const blockStart = resolveTextblockStart(doc, change.from);
          if (blockStart !== null) {
            modifiedTextblocks.add(blockStart);
            const list = inlineAddedByBlock.get(blockStart) ?? [];
            list.push({ from: change.from, to: change.to, index });
            inlineAddedByBlock.set(blockStart, list);
          }
        }
      } else if (change.block) {
        const list = blockRemovedWidgets.get(change.at) ?? [];
        list.push({ at: change.at, text: change.text, block: true, index });
        blockRemovedWidgets.set(change.at, list);
      } else {
        const blockStart = resolveTextblockStart(doc, change.at);
        if (blockStart !== null) {
          modifiedTextblocks.add(blockStart);
          const list = inlineRemovedByBlock.get(blockStart) ?? [];
          list.push({ at: change.at, text: change.text, block: false, index });
          inlineRemovedByBlock.set(blockStart, list);
        } else {
          const list = blockRemovedWidgets.get(change.at) ?? [];
          list.push({ at: change.at, text: change.text, block: false, index });
          blockRemovedWidgets.set(change.at, list);
        }
      }
    }

    for (const blockStart of modifiedTextblocks) {
      if (wholeAddedBlocks.has(blockStart)) continue;
      const node = doc.nodeAt(blockStart);
      if (node && !node.isText) {
        blockDiffs.set(blockStart, { kind: "changed", index });
      }
    }

    if (hunk.changes.length === 0) {
      let cursor = hunk.from;
      while (cursor < hunk.to) {
        const node = doc.nodeAt(cursor);
        if (!node) break;
        const end = cursor + node.nodeSize;
        if (end <= hunk.to) blockDiffs.set(cursor, { kind: "changed", index });
        cursor = end;
      }
    }
  });

  return {
    topRemovedBlocks,
    blockDiffs,
    blockRemovedWidgets,
    inlineAddedByBlock,
    inlineRemovedByBlock,
    activeRanges,
  };
}

function overlapsActiveRange(
  ranges: ReadonlyArray<{ readonly from: number; readonly to: number }>,
  from: number,
  to: number,
): boolean {
  for (const range of ranges) {
    if (range.from < to && range.to > from) return true;
  }
  return false;
}

function appendInlineSlice(
  target: HTMLElement,
  textblock: DocNode,
  contentStart: number,
  segStart: number,
  segEnd: number,
  baseSerializer: DOMSerializer,
  domDocument: Document,
): void {
  let cursor = contentStart;
  for (let i = 0; i < textblock.childCount; i += 1) {
    const child = textblock.child(i);
    const childEnd = cursor + child.nodeSize;
    if (childEnd <= segStart) {
      cursor = childEnd;
      continue;
    }
    if (cursor >= segEnd) break;
    if (child.isText && child.text) {
      const fromOffset = Math.max(0, segStart - cursor);
      const toOffset = Math.min(child.text.length, segEnd - cursor);
      if (toOffset > fromOffset) {
        const sliceNode = pageSchema.text(child.text.slice(fromOffset, toOffset), child.marks);
        target.append(baseSerializer.serializeNode(sliceNode, { document: domDocument }));
      }
    } else if (cursor >= segStart && cursor < segEnd) {
      target.append(baseSerializer.serializeNode(child, { document: domDocument }));
    }
    cursor = childEnd;
  }
}

function applyBlockDiffAttributes(
  el: HTMLElement,
  entry: StaticBlockDiffEntry,
  isCurrent: boolean,
): void {
  const tokens = entry.kind === "added"
    ? isCurrent ? DIFF_ADDED_BLOCK_CURRENT_TOKENS : DIFF_ADDED_BLOCK_BASE_TOKENS
    : isCurrent ? DIFF_CHANGED_BLOCK_CURRENT_TOKENS : DIFF_CHANGED_BLOCK_BASE_TOKENS;
  el.classList.add(...tokens);
  el.dataset.diffIndex = String(entry.index);
  el.dataset.diffKind = entry.kind;
  if (isCurrent) el.dataset.diffCurrent = "true";
}

/**
 * Serializes `doc` into a `DocumentFragment` with the exact same inline red/green recent-change diff
 * elements and classes as the live ProseMirror plugin, so `PageDocumentStatic` renders inline diffs
 * and scrolls directly to hunk `current` on Frame 1 before the Yjs WebSocket finishes syncing.
 */
export function serializeRecentDiffDocument(
  doc: DocNode,
  hunks: readonly PageDocHunk[],
  current: number,
  baseSerializer: DOMSerializer,
  domDocument: Document,
): HTMLElement | DocumentFragment {
  if (hunks.length === 0) {
    return baseSerializer.serializeFragment(doc.content, { document: domDocument });
  }
  const plan = buildStaticDiffPlan(doc, hunks);

  const emitBlockRemovedAt = (container: HTMLElement | DocumentFragment, pos: number) => {
    const removed = plan.blockRemovedWidgets.get(pos);
    if (!removed) return;
    for (const item of removed) {
      container.append(removedInlineWidget(item.text, item.block, item.index === current, item.index, domDocument));
    }
  };

  const renderNode = (node: DocNode, pos: number): Node => {
    const blockDiff = plan.blockDiffs.get(pos);
    const nodeEnd = pos + node.nodeSize;
    const isActive = overlapsActiveRange(plan.activeRanges, pos, nodeEnd);

    if (!isActive && !blockDiff) {
      return baseSerializer.serializeNode(node, { document: domDocument });
    }

    const toDOM = baseSerializer.nodes[node.type.name];
    if (!toDOM) {
      return baseSerializer.serializeNode(node, { document: domDocument });
    }
    const { dom, contentDOM } = DOMSerializer.renderSpec(domDocument, toDOM(node));
    if (blockDiff && dom instanceof HTMLElement) {
      applyBlockDiffAttributes(dom, blockDiff, blockDiff.index === current);
    }
    if (!contentDOM || node.isLeaf) return dom;

    if (node.isTextblock) {
      const added = plan.inlineAddedByBlock.get(pos);
      const removed = plan.inlineRemovedByBlock.get(pos);
      if (!added?.length && !removed?.length) {
        contentDOM.append(baseSerializer.serializeFragment(node.content, { document: domDocument }));
        return dom;
      }
      const contentStart = pos + 1;
      const contentEnd = nodeEnd - 1;
      const points = new Set<number>([contentStart, contentEnd]);
      if (added) {
        for (const item of added) {
          points.add(Math.max(contentStart, Math.min(contentEnd, item.from)));
          points.add(Math.max(contentStart, Math.min(contentEnd, item.to)));
        }
      }
      const removedByPos = new Map<number, StaticRemovedEntry[]>();
      if (removed) {
        for (const item of removed) {
          const clamped = Math.max(contentStart, Math.min(contentEnd, item.at));
          points.add(clamped);
          const list = removedByPos.get(clamped) ?? [];
          list.push(item);
          removedByPos.set(clamped, list);
        }
      }
      const sorted = [...points].sort((a, b) => a - b);
      const emitRemovedHere = (at: number) => {
        const list = removedByPos.get(at);
        if (!list) return;
        for (const item of list) {
          contentDOM.append(removedInlineWidget(item.text, item.block, item.index === current, item.index, domDocument));
        }
      };
      for (let i = 0; i < sorted.length; i += 1) {
        const start = sorted[i]!;
        emitRemovedHere(start);
        const end = sorted[i + 1];
        if (end === undefined || end <= start) continue;
        const addedHit = added?.find((item) => item.from <= start && item.to >= end);
        if (addedHit) {
          const isCurrent = addedHit.index === current;
          const span = domDocument.createElement("span");
          span.className = isCurrent ? DIFF_ADDED_INLINE_CURRENT : DIFF_ADDED_INLINE_BASE;
          span.dataset.diffIndex = String(addedHit.index);
          span.dataset.diffKind = "added";
          if (isCurrent) span.dataset.diffCurrent = "true";
          appendInlineSlice(span, node, contentStart, start, end, baseSerializer, domDocument);
          contentDOM.append(span);
        } else {
          appendInlineSlice(contentDOM, node, contentStart, start, end, baseSerializer, domDocument);
        }
      }
      return dom;
    }

    let childPos = pos + 1;
    for (let i = 0; i < node.childCount; i += 1) {
      const child = node.child(i);
      emitBlockRemovedAt(contentDOM, childPos);
      contentDOM.append(renderNode(child, childPos));
      childPos += child.nodeSize;
    }
    emitBlockRemovedAt(contentDOM, childPos);
    return dom;
  };

  const fragment = domDocument.createDocumentFragment();
  let topPos = 0;
  for (let i = 0; i < doc.childCount; i += 1) {
    const topRemoved = plan.topRemovedBlocks.get(topPos);
    if (topRemoved) {
      for (const item of topRemoved) {
        fragment.append(removedBlocksWidget(item.hunk, item.index === current, item.index, domDocument));
      }
    }
    emitBlockRemovedAt(fragment, topPos);
    const child = doc.child(i);
    fragment.append(renderNode(child, topPos));
    topPos += child.nodeSize;
  }
  const trailingTopRemoved = plan.topRemovedBlocks.get(topPos);
  if (trailingTopRemoved) {
    for (const item of trailingTopRemoved) {
      fragment.append(removedBlocksWidget(item.hunk, item.index === current, item.index, domDocument));
    }
  }
  emitBlockRemovedAt(fragment, topPos);
  return fragment;
}

/** Updates active hunk classes in place inside `PageDocumentStatic` without re-serializing the DOM. */
export function updateStaticRecentDiffCurrent(root: HTMLElement, prevIndex: number, nextIndex: number): void {
  if (prevIndex === nextIndex) return;
  const setCurrent = (index: number, isCurrent: boolean) => {
    for (const el of root.querySelectorAll<HTMLElement>(`[data-diff-index="${index}"]`)) {
      const kind = el.dataset.diffKind;
      const isBlock = el.classList.contains("is-block");
      if (isCurrent) el.dataset.diffCurrent = "true";
      else delete el.dataset.diffCurrent;
      if (kind === "removed") {
        el.className = isBlock
          ? isCurrent ? DIFF_REMOVED_BLOCK_CURRENT : DIFF_REMOVED_BLOCK_BASE
          : isCurrent ? DIFF_REMOVED_INLINE_CURRENT : DIFF_REMOVED_INLINE_BASE;
      } else if (kind === "added" && !isBlock) {
        el.className = isCurrent ? DIFF_ADDED_INLINE_CURRENT : DIFF_ADDED_INLINE_BASE;
      } else if (kind === "added" && isBlock) {
        el.classList.remove(...(isCurrent ? DIFF_ADDED_BLOCK_BASE_TOKENS : DIFF_ADDED_BLOCK_CURRENT_TOKENS));
        el.classList.add(...(isCurrent ? DIFF_ADDED_BLOCK_CURRENT_TOKENS : DIFF_ADDED_BLOCK_BASE_TOKENS));
      } else if (kind === "changed") {
        el.classList.remove(...(isCurrent ? DIFF_CHANGED_BLOCK_BASE_TOKENS : DIFF_CHANGED_BLOCK_CURRENT_TOKENS));
        el.classList.add(...(isCurrent ? DIFF_CHANGED_BLOCK_CURRENT_TOKENS : DIFF_CHANGED_BLOCK_BASE_TOKENS));
      }
    }
  };
  setCurrent(prevIndex, false);
  setCurrent(nextIndex, true);
}

function decorateRecentDiff(
  doc: DocNode,
  hunks: readonly PageDocHunk[],
  current: number,
): DecorationSet {
  if (hunks.length === 0) return DecorationSet.empty;
  const plan = buildStaticDiffPlan(doc, hunks);
  const decorations: Decoration[] = [];
  const pushRemovedWidget = (item: StaticRemovedEntry) => {
    const isCurrent = item.index === current;
    const key = `recent-diff-del:${item.index}:${item.at}:${String(item.block)}:${String(isCurrent)}:${item.text}`;
    decorations.push(
      Decoration.widget(item.at, () => removedInlineWidget(item.text, item.block, isCurrent, item.index), {
        side: -1,
        ignoreSelection: true,
        marks: [],
        key,
      }),
    );
  };

  for (const [pos, entries] of plan.topRemovedBlocks) {
    for (const { hunk, index } of entries) {
      const isCurrent = index === current;
      const key = `recent-diff-del-block:${index}:${String(isCurrent)}:${JSON.stringify(hunk.content.toJSON())}`;
      decorations.push(
        Decoration.widget(pos, () => removedBlocksWidget(hunk, isCurrent, index), {
          side: -1,
          ignoreSelection: true,
          key,
        }),
      );
    }
  }

  for (const [pos, entry] of plan.blockDiffs) {
    const node = doc.nodeAt(pos);
    if (!node || node.isText) continue;
    const isCurrent = entry.index === current;
    const cls = entry.kind === "added"
      ? isCurrent ? DIFF_ADDED_BLOCK_CURRENT : DIFF_ADDED_BLOCK_BASE
      : isCurrent ? DIFF_CHANGED_BLOCK_CURRENT : DIFF_CHANGED_BLOCK_BASE;
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: cls,
        "data-diff-index": String(entry.index),
        "data-diff-kind": entry.kind,
        ...(isCurrent ? { "data-diff-current": "true" } : {}),
      }),
    );
  }

  for (const entries of plan.inlineAddedByBlock.values()) {
    for (const entry of entries) {
      const isCurrent = entry.index === current;
      decorations.push(
        Decoration.inline(entry.from, entry.to, {
          class: isCurrent ? DIFF_ADDED_INLINE_CURRENT : DIFF_ADDED_INLINE_BASE,
          "data-diff-index": String(entry.index),
          "data-diff-kind": "added",
          ...(isCurrent ? { "data-diff-current": "true" } : {}),
        }),
      );
    }
  }

  for (const entries of plan.inlineRemovedByBlock.values()) {
    for (const item of entries) pushRemovedWidget(item);
  }
  for (const entries of plan.blockRemovedWidgets.values()) {
    for (const item of entries) pushRemovedWidget(item);
  }

  return DecorationSet.create(doc, decorations);
}

function remapDiffHunks(tr: Transaction, hunks: readonly PageDocHunk[]): PageDocHunk[] {
  return hunks.map((hunk) => {
    const mappedFrom = tr.mapping.map(hunk.from, 1);
    const mappedTo = Math.max(mappedFrom, tr.mapping.map(hunk.to, -1));
    return {
      ...hunk,
      from: mappedFrom,
      to: mappedTo,
      changes: hunk.changes.map((entry) =>
        entry.kind === "added"
          ? { ...entry, from: tr.mapping.map(entry.from, 1), to: tr.mapping.map(entry.to, -1) }
          : { ...entry, at: tr.mapping.map(entry.at) },
      ),
    };
  });
}

const RELAY_DELAY_MS = 120;

/**
 * Renders inline red/green recent-change diffs directly over the live editable ProseMirror document
 * without replacing it or hijacking the right sidebar. Stepping `↑` / `↓` smoothly scrolls each
 * changed passage into the center of the reading viewport.
 */
export function pageRecentDiff(
  report: () => ((state: RecentDiffReport) => void) | undefined,
  options?: {
    readonly parseDoc?: () => ((markdown: string) => DocNode) | undefined;
    readonly isVisible?: () => boolean;
  },
): Plugin<RecentDiffState> {
  return new Plugin<RecentDiffState>({
    key: recentDiffKey,
    state: {
      init: () => ({
        baseline: null,
        baseDoc: null,
        hunks: [],
        current: 0,
        ready: false,
        decorations: DecorationSet.empty,
      }),
      apply(tr, prev, _oldState, nextState) {
        const meta = tr.getMeta(recentDiffKey) as Meta | undefined;
        let { baseline, baseDoc, hunks, current, ready } = prev;

        if (meta && "baseline" in meta) {
          if (meta.baseline !== baseline) {
            baseline = meta.baseline;
            const parser = options?.parseDoc?.() ?? markdownToPageDoc;
            baseDoc = baseline !== null ? parser(baseline) : null;
            const computed = computeRecentDiffHunks(nextState.doc, baseDoc, baseline);
            hunks = computed.hunks;
            ready = computed.ready;
            current = hunks.length > 0 && typeof meta.initialCurrent === "number"
              ? Math.max(0, Math.min(meta.initialCurrent, hunks.length - 1))
              : 0;
          } else if (typeof meta.initialCurrent === "number" && hunks.length > 0) {
            current = Math.max(0, Math.min(meta.initialCurrent, hunks.length - 1));
          }
        } else if (meta && "hunks" in meta) {
          hunks = meta.hunks;
          ready = meta.ready;
          current = hunks.length ? Math.min(current, hunks.length - 1) : 0;
        } else if (meta && "setCurrent" in meta && hunks.length > 0) {
          current = Math.max(0, Math.min(meta.setCurrent, hunks.length - 1));
        } else if (tr.docChanged && baseline !== null) {
          if (!prev.ready) {
            // Initial Yjs document hydration: compute hunks immediately with 0ms delay instead of waiting for RELAY_DELAY_MS.
            const computed = computeRecentDiffHunks(nextState.doc, baseDoc, baseline);
            hunks = computed.hunks;
            ready = computed.ready;
            current = hunks.length ? Math.min(current, hunks.length - 1) : 0;
          } else {
            hunks = remapDiffHunks(tr, hunks);
          }
        }

        if (meta && "step" in meta && hunks.length > 0) {
          current = stepRecentDiffIndex(current, meta.step, hunks.length);
        }

        if (!meta && !tr.docChanged) return prev;
        return {
          baseline,
          baseDoc,
          hunks,
          current,
          ready,
          decorations: decorateRecentDiff(nextState.doc, hunks, current),
        };
      },
    },
    props: {
      decorations: (state) => recentDiffKey.getState(state)?.decorations,
    },
    view: (view) => {
      let relayTimer: number | undefined;
      let lastReported = "";
      let initialScrolledForBaseline: string | null = null;

      const scrollCurrentIntoView = (smooth: boolean) => {
        if (view.isDestroyed) return;
        if (!smooth) {
          scrollRecentDiffTargetIntoView(view.dom, false);
          return;
        }
        requestAnimationFrame(() => {
          if (view.isDestroyed) return;
          scrollRecentDiffTargetIntoView(view.dom, true);
        });
      };

      const scheduleRelay = () => {
        window.clearTimeout(relayTimer);
        relayTimer = window.setTimeout(() => {
          const cur = recentDiffKey.getState(view.state);
          if (!cur || cur.baseline === null || view.isDestroyed) return;
          const computed = computeRecentDiffHunks(view.state.doc, cur.baseDoc, cur.baseline);
          view.dispatch(
            view.state.tr.setMeta(recentDiffKey, {
              hunks: computed.hunks,
              ready: computed.ready,
            } satisfies Meta),
          );
        }, RELAY_DELAY_MS);
      };

      const notify = () => {
        const cur = recentDiffKey.getState(view.state);
        if (!cur) return;
        const sig = `${cur.hunks.length}:${cur.current}:${String(cur.ready)}`;
        if (sig === lastReported) return;
        lastReported = sig;
        report()?.({ count: cur.hunks.length, current: cur.current, ready: cur.ready });
      };

      return {
        update(currentView, prevState) {
          const now = recentDiffKey.getState(currentView.state);
          const before = recentDiffKey.getState(prevState);
          if (!now) return;

          if (now.baseline === null) {
            initialScrolledForBaseline = null;
            pendingScroll.delete(currentView);
          } else if (before && before.ready && currentView.state.doc !== prevState.doc) {
            scheduleRelay();
          }

          const visible = options?.isVisible ? options.isVisible() : true;
          const explicitScroll = pendingScroll.get(currentView);
          if (visible) {
            if (explicitScroll !== undefined && now.hunks.length > 0) {
              pendingScroll.delete(currentView);
              initialScrolledForBaseline = now.baseline;
              scrollCurrentIntoView(explicitScroll);
            } else if (
              now.baseline !== null &&
              now.ready &&
              now.hunks.length > 0 &&
              initialScrolledForBaseline !== now.baseline
            ) {
              initialScrolledForBaseline = now.baseline;
              scrollCurrentIntoView(false);
            }
          }

          notify();
        },
        destroy: () => window.clearTimeout(relayTimer),
      };
    },
  });
}

/** Turns inline recent-change diffs ON with `baseline` markdown, or OFF when `baseline` is `null`. */
export function showRecentDiff(
  view: EditorView,
  baseline: string | null,
  options?: { readonly initialCurrent?: number; readonly skipInitialScroll?: boolean },
): void {
  const cur = recentDiffKey.getState(view.state);
  if (cur?.baseline === baseline) {
    if (
      baseline !== null
      && typeof options?.initialCurrent === "number"
      && cur.current !== options.initialCurrent
    ) {
      view.dispatch(view.state.tr.setMeta(recentDiffKey, { setCurrent: options.initialCurrent } satisfies Meta));
    }
    return;
  }
  if (baseline !== null) {
    if (options?.skipInitialScroll) pendingScroll.delete(view);
    else pendingScroll.set(view, false);
  }
  view.dispatch(
    view.state.tr.setMeta(recentDiffKey, {
      baseline,
      ...(typeof options?.initialCurrent === "number" ? { initialCurrent: options.initialCurrent } : {}),
      ...(options?.skipInitialScroll ? { skipInitialScroll: true } : {}),
    } satisfies Meta),
  );
}

/** Synchronously positions the active inline diff hunk when the editor becomes visible. */
export function ensureRecentDiffScrolled(view: EditorView, skipInitialScroll = false): boolean {
  const cur = recentDiffKey.getState(view.state);
  if (!cur || cur.baseline === null || !cur.ready || cur.hunks.length === 0) return false;
  pendingScroll.delete(view);
  if (skipInitialScroll) return true;
  return scrollRecentDiffTargetIntoView(view.dom, false);
}

/** Steps to the previous (`-1`), current (`0`), or next (`1`) inline diff hunk and scrolls it into view. */
export function stepRecentDiff(view: EditorView, by: -1 | 0 | 1): void {
  pendingScroll.set(view, true);
  view.dispatch(view.state.tr.setMeta(recentDiffKey, { step: by } satisfies Meta));
}
