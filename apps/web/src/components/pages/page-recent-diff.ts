import {
  prdClampDiffIndex,
  prdComputeScrollTargetTop,
  prdDiffClassFor,
  prdOverlapsActiveRange,
  prdPlanShowRecentDiff,
  prdPlanTextblockSegments,
  prdPlanViewUpdate,
} from "#mbt/cache_history_models";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { DOMSerializer, type Node as DocNode } from "prosemirror-model";
import { markdownToPageDoc, pageSchema, type PageDocHunk } from "@xmatrix/protocol/page-document";
import { computeRecentDiffHunks, stepRecentDiffIndex } from "./page-recent-changes-model";

export interface RecentDiffReport {
  readonly count: number;
  readonly current: number;
  readonly ready: boolean;
}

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

const pendingScroll = new WeakMap<EditorView, boolean>();
const domSerializer = DOMSerializer.fromSchema(pageSchema);

function diffClassTokens(kind: "added" | "changed", isCurrent: boolean): readonly string[] {
  return prdDiffClassFor(kind, true, isCurrent).split(" ");
}

function createRemovedDiffElement(
  domDocument: Document,
  tag: "div" | "span",
  block: boolean,
  current: boolean,
  index: number,
): HTMLElement {
  const el = domDocument.createElement(tag);
  el.className = prdDiffClassFor("removed", block, current);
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

export function scrollRecentDiffTargetIntoView(root: HTMLElement, smooth: boolean): boolean {
  const target =
    root.querySelector<HTMLElement>('[data-diff-current="true"]:not(.page-diff-changed-block)') ??
    root.querySelector<HTMLElement>('[data-diff-current="true"]');
  if (!target) return false;
  const scrollContainer = root.closest<HTMLElement>(".app-page-article, .app-mobile-page-article");
  if (scrollContainer && !smooth) {
    const containerBox = scrollContainer.getBoundingClientRect();
    const targetBox = target.getBoundingClientRect();
    const plan = prdComputeScrollTargetTop(
      containerBox.top,
      containerBox.height,
      targetBox.top,
      targetBox.height,
      targetBox.width,
      scrollContainer.scrollTop,
      scrollContainer.scrollHeight,
      scrollContainer.clientHeight,
    );
    if (plan.useDirectScrollTop) {
      if (plan.shouldAssign) scrollContainer.scrollTop = plan.nextScrollTop;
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
  readonly activeRangeStarts: number[];
  readonly activeRangeEnds: number[];
}

function buildStaticDiffPlan(doc: DocNode, hunks: readonly PageDocHunk[]): StaticDiffPlan {
  const topRemovedBlocks = new Map<number, Array<{ readonly hunk: PageDocHunk; readonly index: number }>>();
  const blockDiffs = new Map<number, StaticBlockDiffEntry>();
  const blockRemovedWidgets = new Map<number, StaticRemovedEntry[]>();
  const inlineAddedByBlock = new Map<number, StaticInlineAddedEntry[]>();
  const inlineRemovedByBlock = new Map<number, StaticRemovedEntry[]>();
  const activeRangeStarts: number[] = [];
  const activeRangeEnds: number[] = [];

  hunks.forEach((hunk, index) => {
    if (hunk.from === hunk.to) {
      const list = topRemovedBlocks.get(hunk.from) ?? [];
      list.push({ hunk, index });
      topRemovedBlocks.set(hunk.from, list);
      return;
    }

    activeRangeStarts.push(hunk.from);
    activeRangeEnds.push(hunk.to);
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
      if (node && !node.isText) blockDiffs.set(blockStart, { kind: "changed", index });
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
    activeRangeStarts,
    activeRangeEnds,
  };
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
  el.classList.add(...diffClassTokens(entry.kind, isCurrent));
  el.dataset.diffIndex = String(entry.index);
  el.dataset.diffKind = entry.kind;
  if (isCurrent) el.dataset.diffCurrent = "true";
}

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
    const isActive = prdOverlapsActiveRange(plan.activeRangeStarts, plan.activeRangeEnds, pos, nodeEnd);

    if (!isActive && !blockDiff) {
      return baseSerializer.serializeNode(node, { document: domDocument });
    }

    const toDOM = baseSerializer.nodes[node.type.name];
    if (!toDOM) return baseSerializer.serializeNode(node, { document: domDocument });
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
      const removedByPos = new Map<number, StaticRemovedEntry[]>();
      const removedAts: number[] = [];
      if (removed) {
        for (const item of removed) {
          const clamped = Math.max(contentStart, Math.min(contentEnd, item.at));
          removedAts.push(clamped);
          const list = removedByPos.get(clamped) ?? [];
          list.push(item);
          removedByPos.set(clamped, list);
        }
      }
      const segments = prdPlanTextblockSegments(
        contentStart,
        contentEnd,
        (added ?? []).map((a) => a.from),
        (added ?? []).map((a) => a.to),
        (added ?? []).map((a) => a.index),
        removedAts,
      );
      const emitRemovedHere = (at: number) => {
        const list = removedByPos.get(at);
        if (!list) return;
        for (const item of list) {
          contentDOM.append(removedInlineWidget(item.text, item.block, item.index === current, item.index, domDocument));
        }
      };
      if (segments.length === 0) {
        emitRemovedHere(contentStart);
        return dom;
      }
      for (const seg of segments) {
        emitRemovedHere(seg.start);
        if (seg.isAdded) {
          const isCurrent = seg.diffIndex === current;
          const span = domDocument.createElement("span");
          span.className = prdDiffClassFor("added", false, isCurrent);
          span.dataset.diffIndex = String(seg.diffIndex);
          span.dataset.diffKind = "added";
          if (isCurrent) span.dataset.diffCurrent = "true";
          appendInlineSlice(span, node, contentStart, seg.start, seg.end, baseSerializer, domDocument);
          contentDOM.append(span);
        } else {
          appendInlineSlice(contentDOM, node, contentStart, seg.start, seg.end, baseSerializer, domDocument);
        }
      }
      emitRemovedHere(segments[segments.length - 1]!.end);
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

export function updateStaticRecentDiffCurrent(root: HTMLElement, prevIndex: number, nextIndex: number): void {
  if (prevIndex === nextIndex) return;
  const setCurrent = (index: number, isCurrent: boolean) => {
    for (const el of root.querySelectorAll<HTMLElement>(`[data-diff-index="${index}"]`)) {
      const kind = el.dataset.diffKind;
      const isBlock = el.classList.contains("is-block");
      if (isCurrent) el.dataset.diffCurrent = "true";
      else delete el.dataset.diffCurrent;
      if (kind === "removed") {
        el.className = prdDiffClassFor("removed", isBlock, isCurrent);
      } else if (kind === "added" && !isBlock) {
        el.className = prdDiffClassFor("added", false, isCurrent);
      } else if (kind === "added" || kind === "changed") {
        el.classList.remove(...diffClassTokens(kind, !isCurrent));
        el.classList.add(...diffClassTokens(kind, isCurrent));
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
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: prdDiffClassFor(entry.kind, true, isCurrent),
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
          class: prdDiffClassFor("added", false, isCurrent),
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
            current = typeof meta.initialCurrent === "number" ? prdClampDiffIndex(meta.initialCurrent, hunks.length) : 0;
          } else if (typeof meta.initialCurrent === "number" && hunks.length > 0) {
            current = prdClampDiffIndex(meta.initialCurrent, hunks.length);
          }
        } else if (meta && "hunks" in meta) {
          hunks = meta.hunks;
          ready = meta.ready;
          current = prdClampDiffIndex(current, hunks.length);
        } else if (meta && "setCurrent" in meta && hunks.length > 0) {
          current = prdClampDiffIndex(meta.setCurrent, hunks.length);
        } else if (tr.docChanged && baseline !== null) {
          if (!prev.ready) {
            const computed = computeRecentDiffHunks(nextState.doc, baseDoc, baseline);
            hunks = computed.hunks;
            ready = computed.ready;
            current = prdClampDiffIndex(current, hunks.length);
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

      return {
        update(currentView, prevState) {
          const now = recentDiffKey.getState(currentView.state);
          const before = recentDiffKey.getState(prevState);
          if (!now) return;

          const explicitScroll = pendingScroll.get(currentView);
          const plan = prdPlanViewUpdate(
            now.baseline !== null,
            now.ready,
            now.hunks.length,
            Boolean(before?.ready),
            currentView.state.doc !== prevState.doc,
            options?.isVisible ? options.isVisible() : true,
            explicitScroll !== undefined,
            Boolean(explicitScroll),
            initialScrolledForBaseline === now.baseline,
            now.current,
            lastReported,
          );

          if (plan.clearScrollState) {
            initialScrolledForBaseline = null;
            pendingScroll.delete(currentView);
          } else if (plan.scheduleRelay) {
            scheduleRelay();
          }

          if (plan.scrollAction === "explicit_smooth" || plan.scrollAction === "explicit_instant") {
            pendingScroll.delete(currentView);
            initialScrolledForBaseline = now.baseline;
            scrollCurrentIntoView(plan.scrollAction === "explicit_smooth");
          } else if (plan.scrollAction === "initial_instant") {
            initialScrolledForBaseline = now.baseline;
            scrollCurrentIntoView(false);
          }

          if (plan.shouldNotify) {
            lastReported = plan.reportSig;
            report()?.({ count: now.hunks.length, current: now.current, ready: now.ready });
          }
        },
        destroy: () => window.clearTimeout(relayTimer),
      };
    },
  });
}

export function showRecentDiff(
  view: EditorView,
  baseline: string | null,
  options?: { readonly initialCurrent?: number; readonly skipInitialScroll?: boolean },
): void {
  const cur = recentDiffKey.getState(view.state);
  const plan = prdPlanShowRecentDiff(
    cur?.baseline === baseline,
    baseline !== null,
    typeof options?.initialCurrent === "number",
    options?.initialCurrent ?? 0,
    cur?.current ?? 0,
    Boolean(options?.skipInitialScroll),
  );
  if (plan.action === "noop") return;
  if (plan.action === "set_current") {
    view.dispatch(view.state.tr.setMeta(recentDiffKey, { setCurrent: options!.initialCurrent! } satisfies Meta));
    return;
  }
  if (plan.pendingScrollAction === "delete") pendingScroll.delete(view);
  else if (plan.pendingScrollAction === "set_instant") pendingScroll.set(view, false);
  view.dispatch(
    view.state.tr.setMeta(recentDiffKey, {
      baseline,
      ...(typeof options?.initialCurrent === "number" ? { initialCurrent: options.initialCurrent } : {}),
      ...(options?.skipInitialScroll ? { skipInitialScroll: true } : {}),
    } satisfies Meta),
  );
}

export function ensureRecentDiffScrolled(view: EditorView, skipInitialScroll = false): boolean {
  const cur = recentDiffKey.getState(view.state);
  if (!cur || cur.baseline === null || !cur.ready || cur.hunks.length === 0) return false;
  pendingScroll.delete(view);
  if (skipInitialScroll) return true;
  return scrollRecentDiffTargetIntoView(view.dom, false);
}

export function stepRecentDiff(view: EditorView, by: -1 | 0 | 1): void {
  pendingScroll.set(view, true);
  view.dispatch(view.state.tr.setMeta(recentDiffKey, { step: by } satisfies Meta));
}
