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

import { PLAIN_TEXT_MESSAGE_LENGTH } from "./workspace-shell-constants";
import { collapsedMessagePreview } from "./workspace-shell-formatters";
import { ConnectorCommandChip, MarkdownSourceBaseOffsetProvider, MentionRichText } from "./mention-read-chip";
import { RICH_MESSAGE_CLASS_NAME, RICH_MESSAGE_PARAGRAPH_CLASS_NAME } from "./row-frames";
import { cn } from "@/lib/utils";
import { pageJsonToHast } from "./page-doc-hast";
import {
  PAGE_DOC_COLLABORATIVE_CURSOR_TAG,
  renderPageHastToReact,
  type PageHastRenderOptions,
} from "./page-doc-react-renderer";
import {
  PageCollaborativeCursor,
  type CollaborativeCursorNodeOptions,
} from "../pages/collaborative-cursor";
import { splitStreamingMarkdownBlocks } from "./streaming-markdown-blocks";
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
  /** Additional active or parked cursors resting on the same block. */
  readonly extraCursors?: readonly CollaborativeCursorNodeOptions[];
  /** Remote collaborator's active text selection start (highlights ONLY when < selectionEnd). */
  readonly selectionStart?: number;
  /** Remote collaborator's active text selection end (highlights ONLY when > selectionStart). */
  readonly selectionEnd?: number;
  /** Additional remote collaborators' active text selections on this same block. */
  readonly extraSelections?: readonly CollaborativeSelectionRange[];
}

const CARET_BLOCK_CONTAINERS = new Set([
  "p", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div", "td", "th", "dd", "dt", "section", "ul", "ol",
]);
const COLLABORATIVE_CURSOR_TAG = PAGE_DOC_COLLABORATIVE_CURSOR_TAG;
const CollaborativeCursorContext = createContext<RichMessageCollaborativeCursor | undefined>(undefined);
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

function InlineCommentSlot({ "data-comment-ids": rawIds }: { "data-comment-ids"?: string }) {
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

function CollaborativeCursorSlot() {
  const cursor = useContext(CollaborativeCursorContext);
  return cursor ? renderCollaborativeCursorCluster(cursor) : null;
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

function cursorTargetRange(cursor: RichMessageCollaborativeCursor) {
  return typeof cursor.editEndOffset === "number"
    ? { start: cursor.editStartOffset ?? 0, end: cursor.editEndOffset }
    : normalizeSelectionRange(cursor.selectionStart, cursor.selectionEnd);
}

/**
 * Inserts a custom `<xmatrix-cursor>` marker node at the exact mid-block edit point
 * (when `editEndOffset` is interior), at the active selection edge (when
 * `selectionStart < selectionEnd`), or immediately after the final visible rendered
 * character (trimming trailing whitespace-only nodes), and then wraps any non-empty
 * remote collaborator selection ranges (`start < end`) in a ~22% translucent tint of
 * their cursor color (zero highlighting during normal typing or appending).
 */
function rehypeCollaborativeCursor(
  cursor: RichMessageCollaborativeCursor | undefined,
  options?: {
    readonly rawSource?: string;
    readonly selections?: readonly CollaborativeSelectionRange[];
    readonly visualLineBreaks?: ReadonlyMap<string, number>;
  },
) {
  return (tree: HastNode) => {
    const activeSelections = options?.selections ?? [];
    if (cursor) {
      const caretMarker: HastNode = {
        type: "element",
        tagName: COLLABORATIVE_CURSOR_TAG,
        properties: {},
        children: [],
      };

      const targetRange = cursorTargetRange(cursor);

      let insertedMidBlock = false;
      if (targetRange) {
        const renderedText = collectVisibleHastText(tree);
        const totalRendered = renderedText.length;
        const mapped = options?.rawSource
          ? mapRawRangeToRendered(options.rawSource, renderedText, targetRange.start, targetRange.end)
          : {
            start: Math.max(0, Math.min(targetRange.start, totalRendered)),
            end: Math.max(0, Math.min(targetRange.end, totalRendered)),
          };
        if (mapped.end < totalRendered) {
          const endOffset = Math.max(mapped.start, mapped.end);
          let offset = 0;
          const visit = (node: HastNode) => {
            if (insertedMidBlock || !Array.isArray(node.children)) return;
            const nextChildren: HastNode[] = [];
            for (const child of node.children) {
              if (!insertedMidBlock && child.type === "text" && typeof child.value === "string") {
                const text = child.value;
                const nodeStart = offset;
                const nodeEnd = offset + text.length;
                offset = nodeEnd;
                if (endOffset >= nodeStart && endOffset <= nodeEnd) {
                  const split = endOffset - nodeStart;
                  if (split > 0) nextChildren.push(sliceHastTextNode(child, text, 0, split));
                  nextChildren.push(caretMarker);
                  insertedMidBlock = true;
                  if (split < text.length) nextChildren.push(sliceHastTextNode(child, text, split, text.length));
                  continue;
                }
                nextChildren.push(child);
                continue;
              }
              if (!insertedMidBlock) visit(child);
              nextChildren.push(child);
            }
            node.children = nextChildren;
          };
          visit(tree);
        }
      }

      if (!insertedMidBlock) {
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
        host.children.push(caretMarker);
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

function renderCollaborativeCursorCluster(cursor: RichMessageCollaborativeCursor): ReactNode {
  const textOffset = cursorTargetRange(cursor)?.end;
  return (
    <>
      <PageCollaborativeCursor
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
      {cursor.extraCursors?.map((extra, index) => (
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
      ))}
    </>
  );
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
  readonly picturedPlaces: readonly number[];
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
const PARSED_PAGE_JSON_CACHE_LIMIT = 256;
const parsedPageJsonCacheByHandler = new WeakMap<object, Map<string, ReturnType<typeof markdownToPageJson>>>();

function parsePageJsonCached(
  source: string,
  handler: InternalLinkHandler | undefined,
): ReturnType<typeof markdownToPageJson> {
  const bucketKey: object = handler ?? DEFAULT_LINK_HANDLER_KEY;
  let cache = parsedPageJsonCacheByHandler.get(bucketKey);
  if (!cache) {
    cache = new Map();
    parsedPageJsonCacheByHandler.set(bucketKey, cache);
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

  const blockPictures = new Set<number>();
  const blockNorn = { count: nornStartIndex };
  const doc = parsePageJsonCached(source, renderOptions.onOpenInternalAppLink);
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
  const picturedPlaces = new Set<number>();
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
  const activeRenderOptions: PageHastRenderOptions = collaborativeCursor || hasCommentAnchors || streamFadeActive
    ? {
        ...baseRenderOptions,
        ...(collaborativeCursor ? { renderCollaborativeCursor: () => <CollaborativeCursorSlot /> } : {}),
        ...(hasCommentAnchors ? { renderInlineCommentSlot: (rawIds) => <InlineCommentSlot data-comment-ids={rawIds} /> } : {}),
        ...(streamFadeActive ? { streamFadeFloorOffset } : {}),
      }
    : baseRenderOptions;
  // Use the exact same top-level block split during streaming AND after commit so
  // finalizing a streamed block never swaps React tree shape or remounts DOM nodes.
  const canSplitMarkdownBlocks = !collapsed && !renderPlainText && !command
    && activeSelections.length === 0
    && (!collaborativeCursor || typeof collaborativeCursor.editEndOffset !== "number");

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
    const renderActiveChunk = (chunk: string, rawSource?: string) => {
      const doc = parsePageJsonCached(chunk, onOpenInternalAppLink);
      const tree = pageJsonToHast(doc, picturedPlaces, nornRunBlocks);
      if (collaborativeCursor || activeSelections.length > 0) {
        rehypeCollaborativeCursor(collaborativeCursor, {
          ...(rawSource ? { rawSource } : {}),
          ...(activeSelections.length > 0 ? { selections: activeSelections } : {}),
          ...(visualLineBreaks && visualLineBreaks.size > 0 ? { visualLineBreaks } : {}),
        })(tree);
      }
      return renderPageHastToReact(tree, activeRenderOptions);
    };

    const split = canSplitMarkdownBlocks ? splitStreamingMarkdownBlocks(markdownBody) : null;
    if (split && split.stableBlocks.length > 0) {
      const stableNodes: ReactNode[] = [];
      for (let i = 0; i < split.stableBlocks.length; i += 1) {
        const cached = renderCachedStableBlock(
          split.stableBlocks[i]!,
          baseRenderOptions,
          nornRunBlocks.count,
        );
        for (const place of cached.picturedPlaces) picturedPlaces.add(place);
        nornRunBlocks.count += cached.nornRunBlockCount;
        const blockStart = split.stableBlockStarts[i] ?? 0;
        stableNodes.push(
          <MarkdownSourceBaseOffsetProvider key={`sb:${i}`} offset={blockStart}>
            {cached.node}
          </MarkdownSourceBaseOffsetProvider>,
        );
      }
      let tailNode: ReactNode = null;
      if (split.activeTail.trim()) {
        if (!collaborativeCursor && !streamFadeActive) {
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

  const liveAgentWorking = Boolean(
    collaborativeCursor?.live && collaborativeCursor.actorKind === "agent",
  );
  const streamFadeStyle: CSSProperties | undefined =
    streamFadeActive && typeof streamFadeDurationMs === "number"
      ? ({ "--stream-fade-ms": `${streamFadeDurationMs}ms` } as CSSProperties)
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
      <CollaborativeCursorContext.Provider value={collaborativeCursor}>
        <TaskPlanLiveProvider liveAgentWorking={liveAgentWorking}>
          {prose}
        </TaskPlanLiveProvider>
      </CollaborativeCursorContext.Provider>
    </div>
  );
  return { content, picturedPlaces, nornRunBlockCount: nornRunBlocks.count };
}
