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

/** Imperative navigation handle exposed by `PageEditor` for the top-right diff stepper. */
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
  | { readonly baseline: string | null }
  | { readonly hunks: readonly PageDocHunk[]; readonly ready: boolean }
  | { readonly step: -1 | 0 | 1 };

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

function createRemovedDiffElement(
  tag: "div" | "span",
  block: boolean,
  current: boolean,
  index: number,
): HTMLElement {
  const el = document.createElement(tag);
  el.className = block
    ? current ? DIFF_REMOVED_BLOCK_CURRENT : DIFF_REMOVED_BLOCK_BASE
    : current ? DIFF_REMOVED_INLINE_CURRENT : DIFF_REMOVED_INLINE_BASE;
  el.contentEditable = "false";
  el.dataset.diffIndex = String(index);
  el.dataset.diffKind = "removed";
  if (current) el.dataset.diffCurrent = "true";
  return el;
}

function removedBlocksWidget(hunk: PageDocHunk, current: boolean, index: number): HTMLElement {
  const el = createRemovedDiffElement("div", true, current, index);
  el.setAttribute("aria-label", "Removed content");
  el.append(domSerializer.serializeFragment(hunk.content));
  return el;
}

function removedInlineWidget(text: string, block: boolean, current: boolean, index: number): HTMLElement {
  const el = createRemovedDiffElement(block ? "div" : "span", block, current, index);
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

function decorateRecentDiff(
  doc: DocNode,
  hunks: readonly PageDocHunk[],
  current: number,
): DecorationSet {
  if (hunks.length === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];

  hunks.forEach((hunk, index) => {
    const isCurrent = index === current;
    const currentAttrs = isCurrent ? { "data-diff-current": "true" } : {};

    // Whole block(s) removed from the live document: show struck-through widget at `hunk.from`.
    if (hunk.from === hunk.to) {
      const key = `recent-diff-del-block:${index}:${String(isCurrent)}:${JSON.stringify(hunk.content.toJSON())}`;
      decorations.push(
        Decoration.widget(hunk.from, () => removedBlocksWidget(hunk, isCurrent, index), {
          side: -1,
          ignoreSelection: true,
          key,
        }),
      );
      return;
    }

    const wholeAddedBlocks = new Set<number>();
    const modifiedTextblocks = new Set<number>();

    for (const change of hunk.changes) {
      if (change.kind === "added") {
        if (change.block) {
          const node = doc.nodeAt(change.from);
          if (node && !node.isText) {
            wholeAddedBlocks.add(change.from);
            decorations.push(
              Decoration.node(change.from, change.from + node.nodeSize, {
                class: isCurrent ? DIFF_ADDED_BLOCK_CURRENT : DIFF_ADDED_BLOCK_BASE,
                "data-diff-index": String(index),
                "data-diff-kind": "added",
                ...currentAttrs,
              }),
            );
          }
        } else if (change.from < change.to) {
          decorations.push(
            Decoration.inline(change.from, change.to, {
              class: isCurrent ? DIFF_ADDED_INLINE_CURRENT : DIFF_ADDED_INLINE_BASE,
              "data-diff-index": String(index),
              "data-diff-kind": "added",
              ...currentAttrs,
            }),
          );
          const blockStart = resolveTextblockStart(doc, change.from);
          if (blockStart !== null) modifiedTextblocks.add(blockStart);
        }
      } else {
        const key = `recent-diff-del:${index}:${change.at}:${String(change.block)}:${String(isCurrent)}:${change.text}`;
        decorations.push(
          Decoration.widget(change.at, () => removedInlineWidget(change.text, change.block, isCurrent, index), {
            side: -1,
            ignoreSelection: true,
            marks: [],
            key,
          }),
        );
        if (!change.block) {
          const blockStart = resolveTextblockStart(doc, change.at);
          if (blockStart !== null) modifiedTextblocks.add(blockStart);
        }
      }
    }

    // Add a left margin bar on modified textblocks (excluding blocks already marked whole-added).
    for (const blockStart of modifiedTextblocks) {
      if (wholeAddedBlocks.has(blockStart)) continue;
      const node = doc.nodeAt(blockStart);
      if (node && !node.isText) {
        decorations.push(
          Decoration.node(blockStart, blockStart + node.nodeSize, {
            class: isCurrent ? DIFF_CHANGED_BLOCK_CURRENT : DIFF_CHANGED_BLOCK_BASE,
            "data-diff-index": String(index),
            "data-diff-kind": "changed",
            ...currentAttrs,
          }),
        );
      }
    }

    // Structural-only change (e.g. paragraph converted to bullet) with no word-level diff tokens.
    if (hunk.changes.length === 0) {
      let cursor = hunk.from;
      while (cursor < hunk.to) {
        const node = doc.nodeAt(cursor);
        if (!node) break;
        const end = cursor + node.nodeSize;
        if (end <= hunk.to) {
          decorations.push(
            Decoration.node(cursor, end, {
              class: isCurrent ? DIFF_CHANGED_BLOCK_CURRENT : DIFF_CHANGED_BLOCK_BASE,
              "data-diff-index": String(index),
              "data-diff-kind": "changed",
              ...currentAttrs,
            }),
          );
        }
        cursor = end;
      }
    }
  });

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
            baseDoc = baseline !== null ? markdownToPageDoc(baseline) : null;
            const computed = computeRecentDiffHunks(nextState.doc, baseDoc, baseline);
            hunks = computed.hunks;
            ready = computed.ready;
            current = 0;
          }
        } else if (meta && "hunks" in meta) {
          hunks = meta.hunks;
          ready = meta.ready;
          current = hunks.length ? Math.min(current, hunks.length - 1) : 0;
        } else if (tr.docChanged && baseline !== null) {
          hunks = remapDiffHunks(tr, hunks);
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
        requestAnimationFrame(() => {
          if (view.isDestroyed) return;
          const target =
            view.dom.querySelector<HTMLElement>('[data-diff-current="true"]:not(.page-diff-changed-block)') ??
            view.dom.querySelector<HTMLElement>('[data-diff-current="true"]');
          target?.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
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
          } else if (before && currentView.state.doc !== prevState.doc) {
            scheduleRelay();
          }

          const explicitScroll = pendingScroll.get(currentView);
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

          notify();
        },
        destroy: () => window.clearTimeout(relayTimer),
      };
    },
  });
}

/** Turns inline recent-change diffs ON with `baseline` markdown, or OFF when `baseline` is `null`. */
export function showRecentDiff(view: EditorView, baseline: string | null): void {
  const cur = recentDiffKey.getState(view.state);
  if (cur?.baseline === baseline) return;
  if (baseline !== null) pendingScroll.set(view, false);
  view.dispatch(view.state.tr.setMeta(recentDiffKey, { baseline } satisfies Meta));
}

/** Steps to the previous (`-1`), current (`0`), or next (`1`) inline diff hunk and scrolls it into view. */
export function stepRecentDiff(view: EditorView, by: -1 | 0 | 1): void {
  pendingScroll.set(view, true);
  view.dispatch(view.state.tr.setMeta(recentDiffKey, { step: by } satisfies Meta));
}
