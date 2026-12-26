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
import { renderPageHastToReact, type PageHastRenderOptions } from "./page-doc-react-renderer";
import { PageCollaborativeCursor, type CollaborativeCursorNodeOptions } from "../pages/collaborative-cursor";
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
  readonly actorKey?: string;
  readonly blockId?: string;
  readonly streaming?: boolean;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label?: string;
  readonly statusText?: string;
  readonly face?: FaceOf;
  readonly liveInstanceId?: string;
  readonly live: boolean;
  readonly parked?: boolean;
  readonly typing?: boolean;
  readonly editStartOffset?: number;
  readonly editEndOffset?: number;
  readonly statusAriaLabel?: string;
  readonly onFlagClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  readonly extraCursors?: readonly (CollaborativeCursorNodeOptions & {
    readonly editStartOffset?: number;
    readonly editEndOffset?: number;
    readonly selectionStart?: number;
    readonly selectionEnd?: number;
  })[];
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
  readonly extraSelections?: readonly CollaborativeSelectionRange[];
}

const CARET_BLOCK_CONTAINERS = new Set([
  "p", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div",
  "td", "th", "dd", "dt", "section", "ul", "ol", "table", "tbody", "thead", "tfoot", "tr",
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
  return (
    <InlineCommentSlotContext.Provider value={typeof value === "function" ? { renderSlot: value } : value}>
      {children}
    </InlineCommentSlotContext.Provider>
  );
}

function attachPortalHostsPreservingFocus(slotEl: HTMLDivElement, hosts: readonly HTMLDivElement[]): void {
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

  if (slotEl.childElementCount === hosts.length && hosts.every((host, i) => slotEl.children[i] === host)) {
    return;
  }
  for (let i = 0; i < hosts.length; i += 1) {
    const current = slotEl.children[i];
    if (current !== hosts[i]) slotEl.insertBefore(hosts[i]!, current ?? null);
  }
  while (slotEl.childElementCount > hosts.length) slotEl.lastElementChild?.remove();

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
    const hosts = ids.map((id) => ctx.getPortalHost!(id)).filter((host): host is HTMLDivElement => Boolean(host));
    attachPortalHostsPreservingFocus(slotRef.current, hosts);
  });

  if (!ctx || ids.length === 0) return null;
  const content = usePortalHosts ? null : ctx.renderSlot(ids, ctx.alignments);
  if (!usePortalHosts && !content) return null;
  const joinedIds = ids.join(",");
  if (tableRowColSpan && tableRowColSpan > 0) {
    return (
      <tr
        data-inline-comment-slot="true"
        data-table-comment-row="true"
        data-comment-slot-ids={joinedIds}
        className={TABLE_COMMENT_ROW_CLASS_NAME}
        onClick={(event) => event.stopPropagation()}
      >
        <td colSpan={tableRowColSpan} data-table-comment-cell="true" className={TABLE_COMMENT_CELL_CLASS_NAME}>
          <div
            key={usePortalHosts ? "portal" : "inline"}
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
  return (
    <div
      key={usePortalHosts ? "portal" : "inline"}
      ref={usePortalHosts ? slotRef : undefined}
      data-inline-comment-slot="true"
      data-comment-slot-ids={joinedIds}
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
    return indices?.length ? renderCollaborativeCursorGroup(ctx.cursor, indices) : null;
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
  for (const item of extraSelections ?? []) add(item);
  if (cursor) {
    const primary = normalizeSelectionRange(cursor.selectionStart, cursor.selectionEnd);
    if (primary) {
      add({ ...primary, color: cursor.color, actorKind: cursor.actorKind, label: cursor.label });
    }
    for (const item of cursor.extraSelections ?? []) add(item);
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

function isBlankTextNode(node: HastNode): boolean {
  return node.type === "text" && (!node.value || !node.value.trim());
}

function findTrailingCaretHost(tree: HastNode): HastNode {
  let host: HastNode = tree;
  while (Array.isArray(host.children) && host.children.length > 0) {
    let last: HastNode | undefined;
    for (let i = host.children.length - 1; i >= 0; i -= 1) {
      if (!isBlankTextNode(host.children[i]!)) {
        last = host.children[i]!;
        break;
      }
    }
    if (last?.type === "element" && last.tagName && CARET_BLOCK_CONTAINERS.has(last.tagName) && Array.isArray(last.children)) {
      host = last;
      continue;
    }
    break;
  }
  host.children ??= [];
  while (host.children.length > 0 && isBlankTextNode(host.children[host.children.length - 1]!)) {
    host.children.pop();
  }
  return host;
}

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
      const renderedText = allEntries.some((e) => Boolean(cursorTargetRange(e))) ? collectVisibleHastText(tree) : "";
      const totalRendered = renderedText.length;

      const byTarget = new Map<number | "tail", number[]>();
      allEntries.forEach((entry, idx) => {
        const targetRange = cursorTargetRange(entry);
        let bucket: number | "tail" = "tail";
        if (targetRange) {
          const mapped = options?.rawSource
            ? mapRawRangeToRendered(options.rawSource, renderedText, targetRange.start, targetRange.end)
            : {
                start: Math.max(0, Math.min(targetRange.start, totalRendered)),
                end: Math.max(0, Math.min(targetRange.end, totalRendered)),
              };
          if (mapped.end < totalRendered) bucket = Math.max(mapped.start, mapped.end);
        }
        const existing = byTarget.get(bucket);
        if (existing) existing.push(idx);
        else byTarget.set(bucket, [idx]);
      });

      const midGroups: ResolvedCursorGroup[] = [];
      let tailGroup: ResolvedCursorGroup | undefined;
      let groupCounter = 0;
      for (const [bucket, indices] of byTarget) {
        const key = String(groupCounter++);
        options?.outGroups?.set(key, indices);
        if (bucket === "tail") tailGroup = { key, indices, renderedOffset: null };
        else midGroups.push({ key, indices, renderedOffset: bucket });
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
                if (slicePos < text.length) nextChildren.push(sliceHastTextNode(child, text, slicePos, text.length));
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

      const trailingGroups = [
        ...midGroups.filter((group) => !placedMidKeys.has(group.key)),
        ...(tailGroup ? [tailGroup] : []),
      ];
      if (trailingGroups.length > 0) {
        const host = findTrailingCaretHost(tree);
        for (const group of trailingGroups) host.children!.push(makeCaretMarker(group.key));
      }
    }

    if (activeSelections.length > 0) {
      applyCollaborativeSelectionsToHast(tree, activeSelections, {
        rawSource: options?.rawSource,
        mapRawRange: mapRawRangeToRendered,
        ...(options?.visualLineBreaks?.size ? { visualLineBreaks: options.visualLineBreaks } : {}),
      });
    }
  };
}

function renderSingleCursorNode(cursor: RichMessageCollaborativeCursor, index: number): ReactNode {
  const entry = index === 0 ? cursor : cursor.extraCursors?.[index - 1];
  if (!entry) return null;
  const textOffset = cursorTargetRange(entry)?.end ?? (index > 0 ? cursorTargetRange(cursor)?.end : undefined);
  return (
    <PageCollaborativeCursor
      key={entry.actorKey ?? `${entry.actorKind}:${entry.liveInstanceId ?? entry.label ?? (index === 0 ? "primary" : index)}`}
      actorKey={entry.actorKey}
      blockId={entry.blockId ?? cursor.blockId}
      textOffset={textOffset}
      streaming={index === 0 ? cursor.streaming : Boolean(entry.streaming || cursor.streaming)}
      color={entry.color}
      actorKind={entry.actorKind}
      label={entry.label}
      statusText={entry.statusText}
      face={entry.face}
      liveInstanceId={entry.liveInstanceId}
      live={entry.live}
      parked={entry.parked}
      typing={index === 0 ? cursor.typing : undefined}
      statusAriaLabel={entry.statusAriaLabel}
      onFlagClick={entry.onFlagClick}
    />
  );
}

function renderCollaborativeCursorGroup(cursor: RichMessageCollaborativeCursor, indices: readonly number[]): ReactNode {
  return <>{indices.map((idx) => renderSingleCursorNode(cursor, idx))}</>;
}

function renderCollaborativeCursorCluster(cursor: RichMessageCollaborativeCursor): ReactNode {
  const count = 1 + (cursor.extraCursors?.length ?? 0);
  return renderCollaborativeCursorGroup(cursor, Array.from({ length: count }, (_, i) => i));
}

type RichMessageInput = {
  body: string;
  collapsed?: boolean;
  streaming?: boolean;
  streamFadeDurationMs?: number;
  streamFadeFloorOffset?: number;
  onOpenInternalAppLink?: (href: string) => boolean;
  allowExternalMedia?: boolean;
  connector?: ConnectorInvocation;
  connectorChip?: (invocation: ConnectorInvocation, text: string) => ReactNode;
  collaborativeCursor?: RichMessageCollaborativeCursor;
  collaborativeSelections?: readonly CollaborativeSelectionRange[];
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

interface PreparedRichMessageResult {
  readonly content: ReactNode;
  readonly picturedPlaces: Set<number | string>;
  readonly nornRunBlockCount: number;
}

const DEFAULT_LINK_HANDLER_KEY = {};
const isCoarseMobileClient = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
const cacheLimit = (desktop: number, mobile: number) => (isCoarseMobileClient() ? mobile : desktop);

const stableBlockCacheByHandler = new WeakMap<object, Map<string, CachedStableBlock>>();
const staticMessageCacheByHandler = new WeakMap<object, Map<string, CachedStableBlock>>();
const preparedRestingCacheByHandler = new WeakMap<object, Map<string, PreparedRichMessageResult>>();
const parsedPageJsonCacheByKey = new WeakMap<object, Map<string, ReturnType<typeof markdownToPageJson>>>();

function getHandlerBucket<V>(byHandler: WeakMap<object, Map<string, V>>, handler?: object): Map<string, V> {
  const bucketKey = handler ?? DEFAULT_LINK_HANDLER_KEY;
  let cache = byHandler.get(bucketKey);
  if (!cache) {
    cache = new Map();
    byHandler.set(bucketKey, cache);
  }
  return cache;
}

function lruSet<V>(cache: Map<string, V>, key: string, value: V, limit: number): void {
  if (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

function parsePageJsonCached(source: string): ReturnType<typeof markdownToPageJson> {
  const cache = getHandlerBucket(parsedPageJsonCacheByKey);
  const hit = cache.get(source);
  if (hit) {
    cache.delete(source);
    cache.set(source, hit);
    return hit;
  }
  const doc = markdownToPageJson(source, { includeSourceSpans: true });
  lruSet(cache, source, doc, 512);
  return doc;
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
  const cache = getHandlerBucket(byHandler, renderOptions.onOpenInternalAppLink);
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
  const tree = pageJsonToHast(parsePageJsonCached(source), blockPictures, blockNorn);
  const entry: CachedStableBlock = {
    node: renderPageHastToReact(tree, renderOptions),
    picturedPlaces: Array.from(blockPictures),
    nornRunBlockCount: blockNorn.count - nornStartIndex,
  };
  lruSet(cache, key, entry, limit);
  return entry;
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
  const mediaFlag = allowExternalMedia === false ? "0" : "1";
  const restingCacheKey = `${mediaFlag}\0${body}`;
  const canUsePreparedRestingCache =
    Boolean(body) && !collapsed && !streaming && streamFadeDurationMs === undefined
    && streamFadeFloorOffset === undefined && !connector && !connectorChip && !collaborativeCursor
    && !collaborativeSelections?.length && !visualLineBreaks?.size;
  if (canUsePreparedRestingCache) {
    const hit = preparedRestingCacheByHandler.get(onOpenInternalAppLink ?? DEFAULT_LINK_HANDLER_KEY)?.get(restingCacheKey);
    if (hit) return hit;
  }

  const picturedPlaces = new Set<number | string>();
  const nornRunBlocks = { count: 0 };
  if (!body) {
    return {
      content: collaborativeCursor ? (
        <div className={RICH_MESSAGE_CLASS_NAME}>
          <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>{renderCollaborativeCursorCluster(collaborativeCursor)}</p>
        </div>
      ) : null,
      picturedPlaces,
      nornRunBlockCount: 0,
    };
  }

  const renderedBody = collapsed ? collapsedMessagePreview(body) : body;
  const renderPlainText = renderedBody.length > PLAIN_TEXT_MESSAGE_LENGTH;
  const invocation = connector && body.slice(connector.start, connector.end) === connector.text ? connector : undefined;
  const command = invocation ? renderedBody.slice(invocation.start, invocation.end) : "";
  const markdownBody = command && invocation
    ? renderedBody.slice(0, invocation.end).replace(/[^\r\n]/g, " ") + renderedBody.slice(invocation.end)
    : renderedBody;

  const baseRenderOptions: PageHastRenderOptions = {
    ...(onOpenInternalAppLink ? { onOpenInternalAppLink } : {}),
    allowExternalMedia,
  };
  const activeSelections = collectActiveSelections(collaborativeCursor, collaborativeSelections);
  const hasCommentAnchors = activeSelections.some((s) => s.kind === "anchor" && Boolean(s.commentId));
  const streamFadeActive = streaming && typeof streamFadeFloorOffset === "number" && activeSelections.length === 0;
  const cursorGroups = new Map<string, readonly number[]>();
  const activeRenderOptions: PageHastRenderOptions = collaborativeCursor || hasCommentAnchors || streamFadeActive
    ? {
        ...baseRenderOptions,
        ...(collaborativeCursor ? { renderCollaborativeCursor: (groupKey?: string) => <CollaborativeCursorSlot groupKey={groupKey} /> } : {}),
        ...(hasCommentAnchors ? {
          renderInlineCommentSlot: (rawIds, tableRowColSpan) => (
            <InlineCommentSlot data-comment-ids={rawIds} tableRowColSpan={tableRowColSpan} />
          ),
        } : {}),
        ...(streamFadeActive ? { streamFadeFloorOffset } : {}),
      }
    : baseRenderOptions;

  const hasExplicitCursorOffset = Boolean(
    collaborativeCursor && (
      typeof collaborativeCursor.editEndOffset === "number"
      || collaborativeCursor.extraCursors?.some((extra) => typeof extra.editEndOffset === "number")
    ),
  );
  const canSplitMarkdownBlocks = !collapsed && !renderPlainText && !command && activeSelections.length === 0 && !hasExplicitCursorOffset;

  const absorbCachedBlock = (cached: CachedStableBlock): ReactNode => {
    for (const place of cached.picturedPlaces) picturedPlaces.add(place);
    nornRunBlocks.count += cached.nornRunBlockCount;
    return cached.node;
  };
  const renderCachedStable = (blockBody: string) => absorbCachedBlock(renderCachedMarkdownEntry({
    byHandler: stableBlockCacheByHandler,
    limit: cacheLimit(1024, 256),
    key: `${mediaFlag}\0${nornRunBlocks.count}\0${blockBody}`,
    source: blockBody,
    renderOptions: baseRenderOptions,
    nornStartIndex: nornRunBlocks.count,
  }));

  let prose: ReactNode;
  if (!markdownBody.trim()) {
    prose = collaborativeCursor
      ? <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>{renderCollaborativeCursorCluster(collaborativeCursor)}</p>
      : null;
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
      options?: { readonly renderOptions?: PageHastRenderOptions; readonly allowCursors?: boolean },
    ) => {
      const stabilized = streaming ? stabilizeStreamingMarkdownLinks(chunk) : null;
      const allowPendingStreamingLink = Boolean(stabilized?.stabilized);
      const doc = allowPendingStreamingLink
        ? markdownToPageJson(stabilized!.text, { includeSourceSpans: true })
        : parsePageJsonCached(chunk);
      const tree = pageJsonToHast(doc, picturedPlaces, nornRunBlocks, { allowPendingStreamingLink });
      if ((options?.allowCursors ?? true) && (collaborativeCursor || activeSelections.length > 0)) {
        rehypeCollaborativeCursor(collaborativeCursor, {
          ...(rawSource ? { rawSource } : {}),
          ...(activeSelections.length > 0 ? { selections: activeSelections } : {}),
          ...(visualLineBreaks?.size ? { visualLineBreaks } : {}),
          ...(collaborativeCursor ? { outGroups: cursorGroups } : {}),
        })(tree);
      }
      return renderPageHastToReact(tree, options?.renderOptions ?? activeRenderOptions);
    };

    const split = canSplitMarkdownBlocks ? splitStreamingMarkdownBlocks(markdownBody) : null;
    if (split && split.stableBlocks.length > 0) {
      const foldLastStableForCursor = Boolean(collaborativeCursor && !split.activeTail.trim());
      const stableCount = foldLastStableForCursor ? split.stableBlocks.length - 1 : split.stableBlocks.length;
      const stableNodes = split.stableBlocks.slice(0, stableCount).map((blockSource, i) => {
        const isPendingLink = Boolean(streaming && stabilizeStreamingMarkdownLinks(blockSource).stabilized);
        return (
          <MarkdownSourceBaseOffsetProvider key={`sb:${i}`} offset={split.stableBlockStarts[i] ?? 0}>
            {isPendingLink
              ? renderActiveChunk(blockSource, undefined, {
                renderOptions: baseRenderOptions,
                allowCursors: false,
              })
              : renderCachedStable(blockSource)}
          </MarkdownSourceBaseOffsetProvider>
        );
      });
      let tailNode: ReactNode = null;
      if (foldLastStableForCursor) {
        const lastIdx = split.stableBlocks.length - 1;
        tailNode = (
          <MarkdownSourceBaseOffsetProvider offset={split.stableBlockStarts[lastIdx] ?? 0}>
            {renderActiveChunk(split.stableBlocks[lastIdx]!)}
          </MarkdownSourceBaseOffsetProvider>
        );
      } else if (split.activeTail.trim()) {
        const useCachedTail = !collaborativeCursor && !streamFadeActive && !(streaming && stabilizeStreamingMarkdownLinks(split.activeTail).stabilized);
        tailNode = (
          <MarkdownSourceBaseOffsetProvider offset={split.stableOffset}>
            {useCachedTail ? renderCachedStable(split.activeTail) : renderActiveChunk(split.activeTail)}
          </MarkdownSourceBaseOffsetProvider>
        );
      } else if (collaborativeCursor) {
        tailNode = <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>{renderCollaborativeCursorCluster(collaborativeCursor)}</p>;
      }
      prose = <>{stableNodes}{tailNode}</>;
    } else if (!streaming && !collaborativeCursor && activeSelections.length === 0) {
      prose = absorbCachedBlock(renderCachedMarkdownEntry({
        byHandler: staticMessageCacheByHandler,
        limit: cacheLimit(1024, 256),
        key: `${mediaFlag}\0${markdownBody}`,
        source: markdownBody,
        renderOptions: baseRenderOptions,
        nornStartIndex: 0,
        refreshLru: true,
      }));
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
        collapsed && "rich-message-collapsed relative max-h-[54rem] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)] [mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)]",
      )}
      style={streamFadeStyle}
    >
      {command && invocation ? (
        <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
          {connectorChip?.(invocation, command) ?? <ConnectorCommandChip invocation={invocation} text={command} />}
        </p>
      ) : null}
      <CollaborativeCursorContext.Provider value={cursorContextValue}>
        <TaskPlanLiveProvider liveAgentWorking={liveAgentWorking}>{prose}</TaskPlanLiveProvider>
      </CollaborativeCursorContext.Provider>
    </div>
  );
  const result: PreparedRichMessageResult = { content, picturedPlaces, nornRunBlockCount: nornRunBlocks.count };
  if (canUsePreparedRestingCache) {
    lruSet(getHandlerBucket(preparedRestingCacheByHandler, onOpenInternalAppLink), restingCacheKey, result, cacheLimit(1024, 256));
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
