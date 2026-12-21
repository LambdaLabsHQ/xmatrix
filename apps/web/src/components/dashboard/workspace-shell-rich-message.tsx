"use client";

/**
 * Shared rich-message presentation (markdown body).
 * Lives below composer/timeline so both views can import without forming an SCC.
 */
import {
  createContext,
  memo,
  useContext,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { markdownToPageJson, type ConnectorInvocation, type FaceOf } from "@xmatrix/protocol";
import { TaskPlanLiveProvider } from "../document/task-plan-card";
import { resolveLiveTaskCursorSignal } from "../document/task-list-model";

import { PLAIN_TEXT_MESSAGE_LENGTH } from "./workspace-shell-constants";
import { isFastPlainSingleLineRowBody } from "./fast-resting-prose-row-eligibility";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { collapsedMessagePreview } from "./workspace-shell-formatters";
import { ConnectorCommandChip, MarkdownSourceBaseOffsetProvider, MentionRichText } from "./mention-read-chip";
import { RICH_MESSAGE_CLASS_NAME, RICH_MESSAGE_PARAGRAPH_CLASS_NAME } from "./row-frames";
import { cn } from "@/lib/utils";
import { PAGE_DOC_COLLABORATIVE_CURSOR_TAG, pageJsonToHast } from "./page-doc-hast";
import {
  renderPageHastToReact,
  type PageHastRenderOptions,
} from "./page-doc-react-renderer";
import {
  PageCollaborativeCursor,
  type CollaborativeCursorNodeOptions,
} from "../pages/collaborative-cursor";
import { splitStreamingMarkdownBlocks } from "./streaming-markdown-blocks";
import { stabilizeStreamingMarkdownLinks } from "./streaming-markdown-links";
import { mapRawRangeToRendered } from "./working-cursor-state";
import {
  applyCollaborativeSelectionsToHast,
  collectVisibleHastText,
  normalizeSelectionRange,
  sliceHastTextNode,
  type CollaborativeSelectionRange,
  type SelectionHastNode,
} from "./collaborative-selection";
import {
  INLINE_COMMENT_SLOT_CLASS_NAME,
  TABLE_COMMENT_CELL_CLASS_NAME,
  TABLE_COMMENT_ROW_CLASS_NAME,
  TABLE_COMMENT_STICKY_CLASS_NAME,
  type InlineCommentAnchorAlignment,
} from "./inline-comment-anchor-layout";

/** Inline blinking collaborative caret matching Pages' `.ProseMirror-yjs-cursor` (thin bar + top square flag). */
export function WorkingCursorCaret({ color, className }: { color: string; className?: string }) {
  return <PageCollaborativeCursor color={color} actorKind="agent" live className={className} />;
}

export interface RichMessageCollaborativeCursor {
  /** Stable per-actor key (`"${actorKind}:${actorId}"`) for cross-block FLIP glide tracking. */
  readonly actorKey?: string;
  /** Host block id for intra-block streaming vs cross-block glide distinction. */
  readonly blockId?: string;
  /** True while this host block is actively streaming tokens. */
  readonly streaming?: boolean;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  /** Actor name carried on the caret's persistent solid flag. */
  readonly label?: string;
  /** Concise live activity status (e.g. "正在写", "正在改", "Thinking"). */
  readonly statusText?: string;
  /** Collaborator avatar rendered inside the solid-color cursor flag. */
  readonly face?: FaceOf;
  /** Active Agent instance id so the solid cursor pill renders live stage/tool + elapsed time directly. */
  readonly liveInstanceId?: string;
  /** True while actively working/writing/editing (caret breathes + status shown); false when parked/idle. */
  readonly live: boolean;
  /** True when the cursor is parked/idle on the collaborator's latest block. */
  readonly parked?: boolean;
  /** True while characters are actively streaming so the caret stays rock-solid instead of blinking. */
  readonly typing?: boolean;
  /** Character offset where an in-place mid-block edit begins (for caret placement only; zero text highlighting). */
  readonly editStartOffset?: number;
  /** Character offset where an in-place mid-block edit ends (defaults to end of block). */
  readonly editEndOffset?: number;
  /** Accessible status label (e.g. "Writing") when the block is live-streaming. */
  readonly statusAriaLabel?: string;
  /** Opens collaborator / Agent instance details when clicking the cursor flag. */
  readonly onFlagClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** Additional active or parked cursors resting on the same block (each may carry its own edit offsets). */
  readonly extraCursors?: readonly (CollaborativeCursorNodeOptions & {
    readonly editStartOffset?: number;
    readonly editEndOffset?: number;
    readonly selectionStart?: number;
    readonly selectionEnd?: number;
  })[];
  /** Remote collaborator's active text selection start (highlights ONLY when < selectionEnd). */
  readonly selectionStart?: number;
  /** Remote collaborator's active text selection end (highlights ONLY when > selectionStart). */
  readonly selectionEnd?: number;
  /** Additional remote collaborators' active text selections on this same block. */
  readonly extraSelections?: readonly CollaborativeSelectionRange[];
}

const CARET_BLOCK_CONTAINERS = new Set([
  "p", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div",
  "td", "th", "dd", "dt", "section", "ul", "ol",
  "table", "tbody", "thead", "tfoot", "tr",
]);
const COLLABORATIVE_CURSOR_TAG = PAGE_DOC_COLLABORATIVE_CURSOR_TAG;
interface CollaborativeCursorContextValue {
  readonly cursor: RichMessageCollaborativeCursor;
  readonly groups?: ReadonlyMap<string, readonly number[]>;
}
const CollaborativeCursorContext = createContext<CollaborativeCursorContextValue | undefined>(undefined);
export type InlineCommentSlotRenderFn = (
  commentIds: readonly string[],
  anchorAlignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>,
) => ReactNode;

export interface InlineCommentSlotContextValue {
  readonly renderSlot: InlineCommentSlotRenderFn;
  readonly getPortalHost?: (commentId: string) => HTMLDivElement | null;
  readonly alignments?: ReadonlyMap<string, InlineCommentAnchorAlignment>;
}

const InlineCommentSlotContext = createContext<InlineCommentSlotContextValue | undefined>(undefined);

export function InlineCommentSlotProvider({
  value,
  children,
}: {
  readonly value: InlineCommentSlotRenderFn | InlineCommentSlotContextValue | undefined;
  readonly children: ReactNode;
}) {
  const normalized: InlineCommentSlotContextValue | undefined =
    typeof value === "function" ? { renderSlot: value } : value;
  return <InlineCommentSlotContext.Provider value={normalized}>{children}</InlineCommentSlotContext.Provider>;
}

function attachPortalHostsPreservingFocus(
  slotEl: HTMLDivElement,
  hosts: readonly HTMLDivElement[],
): void {
  const doc = slotEl.ownerDocument;
  const active = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  const restoreFocus = Boolean(active && hosts.some((host) => host.contains(active)));
  const selection =
    restoreFocus && (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement)
      ? {
          start: active.selectionStart,
          end: active.selectionEnd,
          direction: active.selectionDirection ?? undefined,
        }
      : null;

  let unchanged = slotEl.childElementCount === hosts.length;
  if (unchanged) {
    for (let i = 0; i < hosts.length; i += 1) {
      if (slotEl.children[i] !== hosts[i]) {
        unchanged = false;
        break;
      }
    }
  }
  if (unchanged) return;

  for (let i = 0; i < hosts.length; i += 1) {
    const host = hosts[i]!;
    const current = slotEl.children[i];
    if (current !== host) {
      slotEl.insertBefore(host, current ?? null);
    }
  }
  while (slotEl.childElementCount > hosts.length) {
    slotEl.lastElementChild?.remove();
  }

  if (restoreFocus && active && doc.activeElement !== active) {
    active.focus({ preventScroll: true });
    if (selection && (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement)) {
      active.setSelectionRange(selection.start, selection.end, selection.direction);
    }
  }
}

function InlineCommentSlot({
  "data-comment-ids": rawIds,
  tableRowColSpan,
}: {
  "data-comment-ids"?: string;
  readonly tableRowColSpan?: number;
}) {
  const ctx = useContext(InlineCommentSlotContext);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const ids = rawIds ? rawIds.split(",").map((id) => id.trim()).filter(Boolean) : [];
  const usePortalHosts = Boolean(ctx?.getPortalHost);

  useLayoutEffect(() => {
    if (!usePortalHosts || !ctx?.getPortalHost || !slotRef.current) return;
    const hosts: HTMLDivElement[] = [];
    for (const id of ids) {
      const host = ctx.getPortalHost(id);
      if (host) hosts.push(host);
    }
    attachPortalHostsPreservingFocus(slotRef.current, hosts);
  });

  if (!ctx || ids.length === 0) return null;
  if (tableRowColSpan && tableRowColSpan > 0) {
    const content = usePortalHosts ? null : ctx.renderSlot(ids, ctx.alignments);
    if (!usePortalHosts && !content) return null;
    return (
      <tr
        data-inline-comment-slot="true"
        data-table-comment-row="true"
        data-comment-slot-ids={ids.join(",")}
        className={TABLE_COMMENT_ROW_CLASS_NAME}
        onClick={(event) => event.stopPropagation()}
      >
        <td colSpan={tableRowColSpan} data-table-comment-cell="true" className={TABLE_COMMENT_CELL_CLASS_NAME}>
          <div
            ref={usePortalHosts ? slotRef : undefined}
            data-table-comment-sticky="true"
            className={`${TABLE_COMMENT_STICKY_CLASS_NAME} ${INLINE_COMMENT_SLOT_CLASS_NAME}`}
          >
            {content}
          </div>
        </td>
      </tr>
    );
  }
  if (usePortalHosts) {
    return (
      <div
        ref={slotRef}
        data-inline-comment-slot="true"
        data-comment-slot-ids={ids.join(",")}
        className={INLINE_COMMENT_SLOT_CLASS_NAME}
        onClick={(event) => event.stopPropagation()}
      />
    );
  }
  const content = ctx.renderSlot(ids, ctx.alignments);
  if (!content) return null;
  return (
    <div
      data-inline-comment-slot="true"
      data-comment-slot-ids={ids.join(",")}
      className={INLINE_COMMENT_SLOT_CLASS_NAME}
      onClick={(event) => event.stopPropagation()}
    >
      {content}
    </div>
  );
}

function CollaborativeCursorSlot({ groupKey }: { readonly groupKey?: string }) {
  const ctx = useContext(CollaborativeCursorContext);
  if (!ctx) return null;
  if (groupKey !== undefined && ctx.groups) {
    const indices = ctx.groups.get(groupKey);
    if (!indices || indices.length === 0) return null;
    return renderCollaborativeCursorGroup(ctx.cursor, indices);
  }
  return renderCollaborativeCursorCluster(ctx.cursor);
}

type HastNode = SelectionHastNode;

function collectActiveSelections(
  cursor: RichMessageCollaborativeCursor | undefined,
  extraSelections: readonly CollaborativeSelectionRange[] | undefined,
): CollaborativeSelectionRange[] {
  const ranges: CollaborativeSelectionRange[] = [];
  const seen = new Set<string>();
  const add = (range: CollaborativeSelectionRange) => {
    const valid = normalizeSelectionRange(range.start, range.end);
    if (!valid) return;
    const key = `${range.color}:${valid.start}:${valid.end}:${range.commentId ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    ranges.push({ ...range, start: valid.start, end: valid.end });
  };
  if (extraSelections) {
    for (const item of extraSelections) add(item);
  }
  if (cursor) {
    const primary = normalizeSelectionRange(cursor.selectionStart, cursor.selectionEnd);
    if (primary) {
      add({
        start: primary.start,
        end: primary.end,
        color: cursor.color,
        actorKind: cursor.actorKind,
        label: cursor.label,
      });
    }
    if (cursor.extraSelections) {
      for (const item of cursor.extraSelections) add(item);
    }
  }
  return ranges;
}

function cursorTargetRange(cursor: {
  readonly editStartOffset?: number;
  readonly editEndOffset?: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}) {
  return typeof cursor.editEndOffset === "number"
    ? { start: cursor.editStartOffset ?? 0, end: cursor.editEndOffset }
    : normalizeSelectionRange(cursor.selectionStart, cursor.selectionEnd);
}

interface ResolvedCursorGroup {
  readonly key: string;
  readonly indices: number[];
  readonly renderedOffset: number | null;
}

/**
 * Inserts custom `<xmatrix-cursor data-cursor-group="...">` marker nodes for the
 * primary cursor AND every extra cursor at their respective exact mid-block offsets
 * (or immediately after the final visible rendered character when trailing), grouping
 * cursors that land at the same offset into one slot, and then wraps any non-empty
 * remote collaborator selection ranges (`start < end`) in a ~22% translucent tint of
 * their cursor color (zero highlighting during normal typing or appending).
 */
function rehypeCollaborativeCursor(
  cursor: RichMessageCollaborativeCursor | undefined,
  options?: {
    readonly rawSource?: string;
    readonly selections?: readonly CollaborativeSelectionRange[];
    readonly visualLineBreaks?: ReadonlyMap<string, number>;
    readonly outGroups?: Map<string, readonly number[]>;
  },
) {
  return (tree: HastNode) => {
    const activeSelections = options?.selections ?? [];
    if (cursor) {
      const allEntries = [cursor, ...(cursor.extraCursors ?? [])];
      const hasAnyExplicitOffset = allEntries.some((entry) => Boolean(cursorTargetRange(entry)));
      const renderedText = hasAnyExplicitOffset ? collectVisibleHastText(tree) : "";
      const totalRendered = renderedText.length;

      const byTarget = new Map<number | "tail", number[]>();
      for (let idx = 0; idx < allEntries.length; idx += 1) {
        const entry = allEntries[idx]!;
        const targetRange = cursorTargetRange(entry);
        let bucket: number | "tail" = "tail";
        if (targetRange) {
          const mapped = options?.rawSource
            ? mapRawRangeToRendered(options.rawSource, renderedText, targetRange.start, targetRange.end)
            : {
              start: Math.max(0, Math.min(targetRange.start, totalRendered)),
              end: Math.max(0, Math.min(targetRange.end, totalRendered)),
            };
          if (mapped.end < totalRendered) {
            bucket = Math.max(mapped.start, mapped.end);
          }
        }
        const existing = byTarget.get(bucket);
        if (existing) existing.push(idx);
        else byTarget.set(bucket, [idx]);
      }

      const midGroups: ResolvedCursorGroup[] = [];
      let tailGroup: ResolvedCursorGroup | undefined;
      let groupCounter = 0;
      for (const [bucket, indices] of byTarget) {
        const key = String(groupCounter++);
        options?.outGroups?.set(key, indices);
        if (bucket === "tail") {
          tailGroup = { key, indices, renderedOffset: null };
        } else {
          midGroups.push({ key, indices, renderedOffset: bucket });
        }
      }
      midGroups.sort((a, b) => a.renderedOffset! - b.renderedOffset!);

      const makeCaretMarker = (groupKey: string, focusedAgent = false): HastNode => ({
        type: "element",
        tagName: COLLABORATIVE_CURSOR_TAG,
        properties: {
          "data-cursor-group": groupKey,
          ...(focusedAgent ? { "data-cursor-focused-agent": "true" } : {}),
        },
        children: [],
      });
      const isFocusedAgentGroup = (group: ResolvedCursorGroup): boolean =>
        group.indices.some((idx) => Boolean(allEntries[idx]?.live && allEntries[idx]?.actorKind === "agent"));

      const placedMidKeys = new Set<string>();
      if (midGroups.length > 0) {
        let nextMidIdx = 0;
        let offset = 0;
        const visit = (node: HastNode) => {
          if (nextMidIdx >= midGroups.length || !Array.isArray(node.children)) return;
          const nextChildren: HastNode[] = [];
          for (const child of node.children) {
            if (nextMidIdx < midGroups.length && child.type === "text" && typeof child.value === "string") {
              const text = child.value;
              const nodeStart = offset;
              const nodeEnd = offset + text.length;
              offset = nodeEnd;
              if (midGroups[nextMidIdx]!.renderedOffset! >= nodeStart && midGroups[nextMidIdx]!.renderedOffset! <= nodeEnd) {
                let slicePos = 0;
                while (
                  nextMidIdx < midGroups.length
                  && midGroups[nextMidIdx]!.renderedOffset! >= nodeStart
                  && midGroups[nextMidIdx]!.renderedOffset! <= nodeEnd
                ) {
                  const group = midGroups[nextMidIdx]!;
                  const split = group.renderedOffset! - nodeStart;
                  if (split > slicePos) {
                    nextChildren.push(sliceHastTextNode(child, text, slicePos, split));
                    slicePos = split;
                  }
                  nextChildren.push(makeCaretMarker(group.key, isFocusedAgentGroup(group)));
                  placedMidKeys.add(group.key);
                  nextMidIdx += 1;
                }
                if (slicePos < text.length) {
                  nextChildren.push(sliceHastTextNode(child, text, slicePos, text.length));
                }
                continue;
              }
              nextChildren.push(child);
              continue;
            }
            if (nextMidIdx < midGroups.length) visit(child);
            nextChildren.push(child);
          }
          node.children = nextChildren;
        };
        visit(tree);
      }

      // Any mid-block group that couldn't land on a text node falls back to the trailing container.
      const unplacedMidGroups = midGroups.filter((group) => !placedMidKeys.has(group.key));
      if (tailGroup || unplacedMidGroups.length > 0) {
        let host: HastNode = tree;
        while (Array.isArray(host.children) && host.children.length > 0) {
          let lastNonWhitespace: HastNode | undefined;
          for (let i = host.children.length - 1; i >= 0; i -= 1) {
            const child = host.children[i]!;
            if (child.type === "text" && (!child.value || !child.value.trim())) continue;
            lastNonWhitespace = child;
            break;
          }
          if (
            lastNonWhitespace &&
            lastNonWhitespace.type === "element" &&
            lastNonWhitespace.tagName &&
            CARET_BLOCK_CONTAINERS.has(lastNonWhitespace.tagName) &&
            Array.isArray(lastNonWhitespace.children)
          ) {
            host = lastNonWhitespace;
            continue;
          }
          break;
        }
        host.children ??= [];
        while (host.children.length > 0) {
          const tail = host.children[host.children.length - 1]!;
          if (tail.type === "text" && (!tail.value || !tail.value.trim())) {
            host.children.pop();
            continue;
          }
          break;
        }
        for (const group of unplacedMidGroups) {
          host.children.push(makeCaretMarker(group.key));
        }
        if (tailGroup) {
          host.children.push(makeCaretMarker(tailGroup.key));
        }
      }
    }

    if (activeSelections.length > 0) {
      applyCollaborativeSelectionsToHast(tree, activeSelections, {
        rawSource: options?.rawSource,
        mapRawRange: mapRawRangeToRendered,
        ...(options?.visualLineBreaks && options.visualLineBreaks.size > 0
          ? { visualLineBreaks: options.visualLineBreaks }
          : {}),
      });
    }
  };
}

function renderSingleCursorNode(
  cursor: RichMessageCollaborativeCursor,
  index: number,
): ReactNode {
  if (index === 0) {
    const textOffset = cursorTargetRange(cursor)?.end;
    return (
      <PageCollaborativeCursor
        key={cursor.actorKey ?? `${cursor.actorKind}:${cursor.liveInstanceId ?? cursor.label ?? "primary"}`}
        actorKey={cursor.actorKey}
        blockId={cursor.blockId}
        textOffset={textOffset}
        streaming={cursor.streaming}
        color={cursor.color}
        actorKind={cursor.actorKind}
        label={cursor.label}
        statusText={cursor.statusText}
        face={cursor.face}
        liveInstanceId={cursor.liveInstanceId}
        live={cursor.live}
        parked={cursor.parked}
        typing={cursor.typing}
        statusAriaLabel={cursor.statusAriaLabel}
        onFlagClick={cursor.onFlagClick}
      />
    );
  }
  const extra = cursor.extraCursors?.[index - 1];
  if (!extra) return null;
  const textOffset = cursorTargetRange(extra)?.end ?? cursorTargetRange(cursor)?.end;
  return (
    <PageCollaborativeCursor
      key={extra.actorKey ?? `${extra.actorKind}:${extra.liveInstanceId ?? extra.label ?? index}`}
      actorKey={extra.actorKey}
      blockId={extra.blockId ?? cursor.blockId}
      textOffset={textOffset}
      streaming={extra.streaming || cursor.streaming}
      color={extra.color}
      actorKind={extra.actorKind}
      label={extra.label}
      statusText={extra.statusText}
      face={extra.face}
      liveInstanceId={extra.liveInstanceId}
      live={extra.live}
      parked={extra.parked}
      statusAriaLabel={extra.statusAriaLabel}
      onFlagClick={extra.onFlagClick}
    />
  );
}

function renderCollaborativeCursorGroup(
  cursor: RichMessageCollaborativeCursor,
  indices: readonly number[],
): ReactNode {
  return <>{indices.map((idx) => renderSingleCursorNode(cursor, idx))}</>;
}

function renderCollaborativeCursorCluster(cursor: RichMessageCollaborativeCursor): ReactNode {
  const count = 1 + (cursor.extraCursors?.length ?? 0);
  const indices: number[] = [];
  for (let i = 0; i < count; i += 1) indices.push(i);
  return renderCollaborativeCursorGroup(cursor, indices);
}

type RichMessageInput = {
  body: string;
  collapsed?: boolean;
  /** True while actively streaming a live reply: enables O(1) per-block incremental Markdown caching. */
  streaming?: boolean;
  /** Velocity-coupled opacity fade duration (`ms`) for emerging streaming frontier segments. */
  streamFadeDurationMs?: number;
  /** UTF-16 offset floor above which emerging streaming segments animate in. */
  streamFadeFloorOffset?: number;
  /** Intercepts internal app links (e.g. `/channels/...`, `/pages/...`) without full reload. */
  onOpenInternalAppLink?: (href: string) => boolean;
  /** False for private connector results so external images & MediaLink previews never fire network requests. */
  allowExternalMedia?: boolean;
  connector?: ConnectorInvocation;
  /** Draws the connector command with what it returned, in place of its plain chip. */
  connectorChip?: (invocation: ConnectorInvocation, text: string) => ReactNode;
  /** Active or settling collaborative cursor (Pages unified solid-color caret). */
  collaborativeCursor?: RichMessageCollaborativeCursor;
  /** Remote collaborators' active text selections (`start < end`) to highlight in ~22% cursor color. */
  collaborativeSelections?: readonly CollaborativeSelectionRange[];
  /** Measured block-local visual line-end offsets so inline comments open directly below their highlighted line. */
  visualLineBreaks?: ReadonlyMap<string, number>;
};

export const RichMessageContent = memo(function RichMessageContent(input: RichMessageInput) {
  return prepareRichMessageContent(input).content;
});

interface CachedStableBlock {
  readonly node: ReactNode;
  readonly picturedPlaces: readonly (number | string)[];
  readonly nornRunBlockCount: number;
}

type InternalLinkHandler = (href: string) => boolean;
const DEFAULT_LINK_HANDLER_KEY = {};
const isCoarseMobileClient = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
const STABLE_BLOCK_CACHE_LIMIT = 1024;
const MOBILE_STABLE_BLOCK_CACHE_LIMIT = 256;
const stableBlockCacheByHandler = new WeakMap<object, Map<string, CachedStableBlock>>();
const STATIC_MESSAGE_CACHE_LIMIT = 1024;
const MOBILE_STATIC_MESSAGE_CACHE_LIMIT = 256;
const staticMessageCacheByHandler = new WeakMap<object, Map<string, CachedStableBlock>>();
interface PreparedRichMessageResult {
  readonly content: ReactNode;
  readonly picturedPlaces: Set<number | string>;
  readonly nornRunBlockCount: number;
}
const preparedRestingCacheByHandler = new WeakMap<object, Map<string, PreparedRichMessageResult>>();
const PARSED_PAGE_JSON_CACHE_LIMIT = 512;
const parsedPageJsonCacheByKey = new WeakMap<object, Map<string, ReturnType<typeof markdownToPageJson>>>();

function parsePageJsonCached(source: string): ReturnType<typeof markdownToPageJson> {
  let cache = parsedPageJsonCacheByKey.get(DEFAULT_LINK_HANDLER_KEY);
  if (!cache) {
    cache = new Map();
    parsedPageJsonCacheByKey.set(DEFAULT_LINK_HANDLER_KEY, cache);
  }
  const hit = cache.get(source);
  if (hit) {
    cache.delete(source);
    cache.set(source, hit);
    return hit;
  }
  const doc = markdownToPageJson(source, { includeSourceSpans: true });
  if (cache.size >= PARSED_PAGE_JSON_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(source, doc);
  return doc;
}

function getHandlerMarkdownCache(
  byHandler: WeakMap<object, Map<string, CachedStableBlock>>,
  handler: InternalLinkHandler | undefined,
): Map<string, CachedStableBlock> {
  const bucketKey: object = handler ?? DEFAULT_LINK_HANDLER_KEY;
  let cache = byHandler.get(bucketKey);
  if (!cache) {
    cache = new Map();
    byHandler.set(bucketKey, cache);
  }
  return cache;
}

function renderCachedMarkdownEntry(params: {
  readonly byHandler: WeakMap<object, Map<string, CachedStableBlock>>;
  readonly limit: number;
  readonly key: string;
  readonly source: string;
  readonly renderOptions: PageHastRenderOptions;
  readonly nornStartIndex: number;
  readonly refreshLru?: boolean;
}): CachedStableBlock {
  const { byHandler, limit, key, source, renderOptions, nornStartIndex, refreshLru } = params;
  const cache = getHandlerMarkdownCache(byHandler, renderOptions.onOpenInternalAppLink);
  const hit = cache.get(key);
  if (hit) {
    if (refreshLru) {
      cache.delete(key);
      cache.set(key, hit);
    }
    return hit;
  }

  const blockPictures = new Set<number | string>();
  const blockNorn = { count: nornStartIndex };
  const doc = parsePageJsonCached(source);
  const tree = pageJsonToHast(doc, blockPictures, blockNorn);
  const node = renderPageHastToReact(tree, renderOptions);

  const entry: CachedStableBlock = {
    node,
    picturedPlaces: Array.from(blockPictures),
    nornRunBlockCount: blockNorn.count - nornStartIndex,
  };
  if (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, entry);
  return entry;
}

function renderCachedStaticMessage(
  markdownBody: string,
  renderOptions: PageHastRenderOptions,
): CachedStableBlock {
  const mediaFlag = renderOptions.allowExternalMedia === false ? "0" : "1";
  return renderCachedMarkdownEntry({
    byHandler: staticMessageCacheByHandler,
    limit: isCoarseMobileClient() ? MOBILE_STATIC_MESSAGE_CACHE_LIMIT : STATIC_MESSAGE_CACHE_LIMIT,
    key: `${mediaFlag}\0${markdownBody}`,
    source: markdownBody,
    renderOptions,
    nornStartIndex: 0,
    refreshLru: true,
  });
}

function renderCachedStableBlock(
  blockBody: string,
  renderOptions: PageHastRenderOptions,
  nornStartIndex: number,
): CachedStableBlock {
  const mediaFlag = renderOptions.allowExternalMedia === false ? "0" : "1";
  return renderCachedMarkdownEntry({
    byHandler: stableBlockCacheByHandler,
    limit: isCoarseMobileClient() ? MOBILE_STABLE_BLOCK_CACHE_LIMIT : STABLE_BLOCK_CACHE_LIMIT,
    key: `${mediaFlag}\0${nornStartIndex}\0${blockBody}`,
    source: blockBody,
    renderOptions,
    nornStartIndex,
  });
}

/** Prepare the displayed body and the attachments it actually draws together
 * using `@xmatrix/protocol`'s single `pageSchema` AST (`markdownToPageJson`). */
export function prepareRichMessageContent({
  body,
  collapsed = false,
  streaming = false,
  streamFadeDurationMs,
  streamFadeFloorOffset,
  onOpenInternalAppLink,
  allowExternalMedia = true,
  connector,
  connectorChip,
  collaborativeCursor,
  collaborativeSelections,
  visualLineBreaks,
}: RichMessageInput) {
  const canUsePreparedRestingCache =
    Boolean(body)
    && !collapsed
    && !streaming
    && streamFadeDurationMs === undefined
    && streamFadeFloorOffset === undefined
    && !connector
    && !connectorChip
    && !collaborativeCursor
    && (!collaborativeSelections || collaborativeSelections.length === 0)
    && (!visualLineBreaks || visualLineBreaks.size === 0);
  if (canUsePreparedRestingCache) {
    const handlerBucket: object = onOpenInternalAppLink ?? DEFAULT_LINK_HANDLER_KEY;
    const restingCache = preparedRestingCacheByHandler.get(handlerBucket);
    const hit = restingCache?.get(`${allowExternalMedia === false ? "0" : "1"}\0${body}`);
    if (hit) return hit;
  }
  const picturedPlaces = new Set<number | string>();
  const nornRunBlocks = { count: 0 };
  if (!body) {
    if (!collaborativeCursor) {
      return { content: null, picturedPlaces, nornRunBlockCount: 0 };
    }
    return {
      content: (
        <div className={RICH_MESSAGE_CLASS_NAME}>
          <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
            {renderCollaborativeCursorCluster(collaborativeCursor)}
          </p>
        </div>
      ),
      picturedPlaces,
      nornRunBlockCount: 0,
    };
  }

  const renderedBody = collapsed ? collapsedMessagePreview(body) : body;
  const renderPlainText = renderedBody.length > PLAIN_TEXT_MESSAGE_LENGTH;
  // Execution parses the original statement. Claim that same source span before
  // Markdown can turn a mailbox, URL or punctuation into separate inline nodes.
  const invocation = connector && body.slice(connector.start, connector.end) === connector.text ? connector : undefined;
  const command = invocation ? renderedBody.slice(invocation.start, invocation.end) : "";
  // Keep UTF-16 offsets and newlines for mention source mapping in the remainder.
  const markdownBody = command && invocation
    ? renderedBody.slice(0, invocation.end).replace(/[^\r\n]/g, " ") + renderedBody.slice(invocation.end)
    : renderedBody;

  const baseRenderOptions: PageHastRenderOptions = {
    ...(onOpenInternalAppLink ? { onOpenInternalAppLink } : {}),
    allowExternalMedia,
  };
  const activeSelections = collectActiveSelections(collaborativeCursor, collaborativeSelections);
  const hasCommentAnchors = activeSelections.some((selection) => selection.kind === "anchor" && Boolean(selection.commentId));
  const streamFadeActive = streaming
    && typeof streamFadeFloorOffset === "number"
    && activeSelections.length === 0;
  const cursorGroups = new Map<string, readonly number[]>();
  const activeRenderOptions: PageHastRenderOptions = collaborativeCursor || hasCommentAnchors || streamFadeActive
    ? {
        ...baseRenderOptions,
        ...(collaborativeCursor
          ? { renderCollaborativeCursor: (groupKey?: string) => <CollaborativeCursorSlot groupKey={groupKey} /> }
          : {}),
        ...(hasCommentAnchors
          ? {
              renderInlineCommentSlot: (rawIds, tableRowColSpan) => (
                <InlineCommentSlot data-comment-ids={rawIds} tableRowColSpan={tableRowColSpan} />
              ),
            }
          : {}),
        ...(streamFadeActive ? { streamFadeFloorOffset } : {}),
      }
    : baseRenderOptions;
  // Use the exact same top-level block split during streaming AND after commit so
  // finalizing a streamed block never swaps React tree shape or remounts DOM nodes.
  const hasExplicitCursorOffset = Boolean(
    collaborativeCursor && (
      typeof collaborativeCursor.editEndOffset === "number"
      || collaborativeCursor.extraCursors?.some((extra) => typeof extra.editEndOffset === "number")
    ),
  );
  const canSplitMarkdownBlocks = !collapsed && !renderPlainText && !command
    && activeSelections.length === 0
    && !hasExplicitCursorOffset;

  let prose: ReactNode;
  if (!markdownBody.trim()) {
    prose = collaborativeCursor ? (
      <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
        {renderCollaborativeCursorCluster(collaborativeCursor)}
      </p>
    ) : null;
  } else if (renderPlainText) {
    prose = (
      <pre className="message-plain-text m-0! border-0! bg-transparent! shadow-none! text-inherit! whitespace-pre-wrap font-sans [overflow-wrap:anywhere]">
        <MentionRichText text={markdownBody} rawMarkdown />
        {collaborativeCursor && renderCollaborativeCursorCluster(collaborativeCursor)}
      </pre>
    );
  } else {
    const renderActiveChunk = (
      chunk: string,
      rawSource?: string,
      options?: {
        readonly renderOptions?: PageHastRenderOptions;
        readonly allowCursors?: boolean;
      },
    ) => {
      const stabilized = streaming ? stabilizeStreamingMarkdownLinks(chunk) : null;
      const effectiveChunk = stabilized?.stabilized ? stabilized.text : chunk;
      const allowPendingStreamingLink = Boolean(stabilized?.stabilized);
      const doc = allowPendingStreamingLink
        ? markdownToPageJson(effectiveChunk, { includeSourceSpans: true })
        : parsePageJsonCached(effectiveChunk);
      const tree = pageJsonToHast(doc, picturedPlaces, nornRunBlocks, {
        allowPendingStreamingLink,
      });
      const includeCursors = options?.allowCursors ?? true;
      if (includeCursors && (collaborativeCursor || activeSelections.length > 0)) {
        rehypeCollaborativeCursor(collaborativeCursor, {
          ...(rawSource ? { rawSource } : {}),
          ...(activeSelections.length > 0 ? { selections: activeSelections } : {}),
          ...(visualLineBreaks && visualLineBreaks.size > 0 ? { visualLineBreaks } : {}),
          ...(collaborativeCursor ? { outGroups: cursorGroups } : {}),
        })(tree);
      }
      return renderPageHastToReact(tree, options?.renderOptions ?? activeRenderOptions);
    };

    const split = canSplitMarkdownBlocks ? splitStreamingMarkdownBlocks(markdownBody) : null;
    if (split && split.stableBlocks.length > 0) {
      // If activeTail is blank/trailing newlines while a cursor is attached, fold the final
      // stable block into the active tail so the cursor stays inline on the last real line
      // instead of dropping onto a phantom empty paragraph underneath.
      const foldLastStableForCursor = Boolean(collaborativeCursor && !split.activeTail.trim());
      const stableCount = foldLastStableForCursor ? split.stableBlocks.length - 1 : split.stableBlocks.length;
      const stableNodes: ReactNode[] = [];
      for (let i = 0; i < stableCount; i += 1) {
        const blockSource = split.stableBlocks[i]!;
        const blockStart = split.stableBlockStarts[i] ?? 0;
        const stabilizedBlock = streaming ? stabilizeStreamingMarkdownLinks(blockSource) : null;
        if (stabilizedBlock?.stabilized) {
          // A mid-document paragraph being stream-edited with an incomplete link must not
          // pollute the settled block cache and must render its pending link title stably.
          stableNodes.push(
            <MarkdownSourceBaseOffsetProvider key={`sb:${i}`} offset={blockStart}>
              {renderActiveChunk(blockSource, undefined, {
                renderOptions: baseRenderOptions,
                allowCursors: false,
              })}
            </MarkdownSourceBaseOffsetProvider>,
          );
          continue;
        }
        const cached = renderCachedStableBlock(
          blockSource,
          baseRenderOptions,
          nornRunBlocks.count,
        );
        for (const place of cached.picturedPlaces) picturedPlaces.add(place);
        nornRunBlocks.count += cached.nornRunBlockCount;
        stableNodes.push(
          <MarkdownSourceBaseOffsetProvider key={`sb:${i}`} offset={blockStart}>
            {cached.node}
          </MarkdownSourceBaseOffsetProvider>,
        );
      }
      let tailNode: ReactNode = null;
      if (foldLastStableForCursor) {
        const lastStableIdx = split.stableBlocks.length - 1;
        tailNode = (
          <MarkdownSourceBaseOffsetProvider offset={split.stableBlockStarts[lastStableIdx] ?? 0}>
            {renderActiveChunk(split.stableBlocks[lastStableIdx]!)}
          </MarkdownSourceBaseOffsetProvider>
        );
      } else if (split.activeTail.trim()) {
        const tailStabilized = streaming ? stabilizeStreamingMarkdownLinks(split.activeTail) : null;
        if (!collaborativeCursor && !streamFadeActive && !tailStabilized?.stabilized) {
          const cachedTail = renderCachedStableBlock(
            split.activeTail,
            baseRenderOptions,
            nornRunBlocks.count,
          );
          for (const place of cachedTail.picturedPlaces) picturedPlaces.add(place);
          nornRunBlocks.count += cachedTail.nornRunBlockCount;
          tailNode = (
            <MarkdownSourceBaseOffsetProvider offset={split.stableOffset}>
              {cachedTail.node}
            </MarkdownSourceBaseOffsetProvider>
          );
        } else {
          tailNode = (
            <MarkdownSourceBaseOffsetProvider offset={split.stableOffset}>
              {renderActiveChunk(split.activeTail)}
            </MarkdownSourceBaseOffsetProvider>
          );
        }
      } else if (collaborativeCursor) {
        tailNode = (
          <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
            {renderCollaborativeCursorCluster(collaborativeCursor)}
          </p>
        );
      }
      prose = (
        <>
          {stableNodes}
          {tailNode}
        </>
      );
    } else if (!streaming && !collaborativeCursor && activeSelections.length === 0) {
      const cached = renderCachedStaticMessage(markdownBody, baseRenderOptions);
      for (const place of cached.picturedPlaces) picturedPlaces.add(place);
      nornRunBlocks.count += cached.nornRunBlockCount;
      prose = cached.node;
    } else {
      prose = renderActiveChunk(markdownBody, canSplitMarkdownBlocks ? undefined : markdownBody);
    }
  }

  const liveAgentWorking = resolveLiveTaskCursorSignal(
    collaborativeCursor ? [collaborativeCursor, ...(collaborativeCursor.extraCursors ?? [])] : [],
    markdownBody.length,
  ).liveWorking;
  const streamFadeStyle: CSSProperties | undefined =
    streamFadeActive && typeof streamFadeDurationMs === "number"
      ? ({ "--stream-fade-ms": `${streamFadeDurationMs}ms` } as CSSProperties)
      : undefined;

  const cursorContextValue = collaborativeCursor
    ? { cursor: collaborativeCursor, ...(cursorGroups.size > 0 ? { groups: cursorGroups } : {}) }
    : undefined;

  const content = (
    <div
      className={cn(
        RICH_MESSAGE_CLASS_NAME,
        collapsed && "rich-message-collapsed relative max-h-[54rem] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)] [mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)]"
      )}
      style={streamFadeStyle}
    >
      {command && invocation ? (
        <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
          {connectorChip?.(invocation, command) ?? <ConnectorCommandChip invocation={invocation} text={command} />}
        </p>
      ) : null}
      <CollaborativeCursorContext.Provider value={cursorContextValue}>
        <TaskPlanLiveProvider liveAgentWorking={liveAgentWorking}>
          {prose}
        </TaskPlanLiveProvider>
      </CollaborativeCursorContext.Provider>
    </div>
  );
  const result: PreparedRichMessageResult = { content, picturedPlaces, nornRunBlockCount: nornRunBlocks.count };
  if (canUsePreparedRestingCache) {
    const handlerBucket: object = onOpenInternalAppLink ?? DEFAULT_LINK_HANDLER_KEY;
    let restingCache = preparedRestingCacheByHandler.get(handlerBucket);
    if (!restingCache) {
      restingCache = new Map();
      preparedRestingCacheByHandler.set(handlerBucket, restingCache);
    }
    const limit = isCoarseMobileClient() ? MOBILE_STATIC_MESSAGE_CACHE_LIMIT : STATIC_MESSAGE_CACHE_LIMIT;
    if (restingCache.size >= limit) {
      const oldest = restingCache.keys().next().value;
      if (oldest !== undefined) restingCache.delete(oldest);
    }
    restingCache.set(`${allowExternalMedia === false ? "0" : "1"}\0${body}`, result);
  }
  return result;
}

export function prewarmRichMessageBodies(
  rows: readonly {
    readonly body: string;
    readonly senderKind?: "user" | "agent" | "system" | "app";
    readonly autoFold?: unknown;
    readonly githubSlip?: unknown;
    readonly isEvent?: boolean;
    readonly connectorCalls?: readonly unknown[];
  }[],
  onOpenInternalAppLink?: (href: string) => boolean,
): void {
  const start = Math.max(0, rows.length - 28);
  for (let i = start; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (!row.body || row.autoFold || row.githubSlip || row.isEvent || row.connectorCalls?.length) continue;
    const displayBody = normalizeMessageBodyForDisplay(row.body, row.senderKind);
    if (!displayBody || isFastPlainSingleLineRowBody(displayBody)) continue;
    prepareRichMessageContent({ body: displayBody, onOpenInternalAppLink });
  }
}
