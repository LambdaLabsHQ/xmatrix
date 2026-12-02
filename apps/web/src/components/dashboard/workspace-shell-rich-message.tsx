"use client";

/**
 * Shared rich-message presentation (markdown body).
 * Lives below composer/timeline so both views can import without forming an SCC.
 */
import { Fragment, memo, type ReactNode } from "react";
import renderMarkdown, { type Components } from "react-markdown";
import { nornRunBlock, type ConnectorInvocation } from "@xmatrix/protocol";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";

import { PLAIN_TEXT_MESSAGE_LENGTH } from "./workspace-shell-constants";
import {
  collapsedMessagePreview,
  createMessageMarkdownComponents,
} from "./workspace-shell-formatters";
import { ConnectorCommandChip, MentionRichText } from "./mention-read-chip";
import { RICH_MESSAGE_CLASS_NAME, RICH_MESSAGE_PARAGRAPH_CLASS_NAME } from "./row-frames";
import { cn } from "@/lib/utils";
import { citingComponents, remarkDiscussionCitations } from "./discussion-citation";
import { messageUrlTransform, picturingComponents, recordMessagePictures } from "./inline-pictures";
import {
  PageCollaborativeCursor,
  pageCollaborativeCursorHastNode,
} from "../pages/collaborative-cursor";
import type { StreamFrontierChunk } from "./smooth-stream-text";
import { splitStreamingMarkdownBlocks } from "./streaming-markdown-blocks";
import { mapRawRangeToRendered } from "./working-cursor-state";

export const messageMarkdownComponents: Components = createMessageMarkdownComponents();

/** A message's Markdown, with every passage it quotes read as one slip where it was put. */
const MESSAGE_REMARK_PLUGINS = [...markdownRemarkPlugins, remarkDiscussionCitations];

/** Inline blinking collaborative caret matching Pages' `.ProseMirror-yjs-cursor` (thin bar + top square flag). */
export function WorkingCursorCaret({ color, className }: { color: string; className?: string }) {
  return <PageCollaborativeCursor color={color} actorKind="agent" live className={className} />;
}

export interface RichMessageCollaborativeCursor {
  readonly color: string;
  readonly actorKind: "agent" | "user";
  /** Actor name carried on the caret's top flag (flashes ~1.5s on start and reveals on hover). */
  readonly label?: string;
  readonly flashLabel?: boolean;
  /** True while actively writing/editing; false while settling. */
  readonly live: boolean;
  /** True while characters are actively streaming so the caret stays rock-solid instead of blinking. */
  readonly typing?: boolean;
  /** True while selection-like ink wash is lit; false triggers smooth fade-out while caret lingers ~2s. */
  readonly inkActive: boolean;
  /** Character offset where newly written/edited words begin. */
  readonly inkStartOffset?: number;
  /** Character offset where an in-place edit ends (defaults to end of block). */
  readonly inkEndOffset?: number;
  /** Recent monotonic streaming chunks for cursor-attached wet-ink settle (`opacity: 0.32 → 1`). */
  readonly frontierChunks?: readonly StreamFrontierChunk[];
  /** Accessible status label (e.g. "Writing") when the block is live-streaming. */
  readonly statusAriaLabel?: string;
}

const CARET_BLOCK_CONTAINERS = new Set([
  "p", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div", "td", "th", "dd", "dt", "section", "ul", "ol",
]);
const INK_SKIP_TAGS = new Set(["pre", "svg", "style", "script"]);

interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

interface ResolvedFrontierSpan {
  readonly start: number;
  readonly end: number;
  readonly id: number;
}

function wrapInkSpan(text: string, color: string, inkActive: boolean, frontierId?: number): HastNode {
  const className = [
    "rounded-[2px]",
    "[box-decoration-break:clone]",
    "[-webkit-box-decoration-break:clone]",
    "transition-[background-color]",
    "duration-700",
    "ease-out",
  ];
  if (frontierId !== undefined) {
    className.push("animate-[app-ink-emerge_140ms_cubic-bezier(0.22,1,0.36,1)_both]", "motion-reduce:animate-none");
  }
  return {
    type: "element",
    tagName: "span",
    properties: {
      "data-working-cursor-ink": "true",
      "data-ink-active": inkActive ? "true" : "false",
      ...(frontierId !== undefined ? { "data-ink-frontier": String(frontierId) } : {}),
      className,
      style: inkActive
        ? `background-color:color-mix(in oklab,${color} 22%,transparent)`
        : "background-color:transparent",
    },
    children: [{ type: "text", value: text }],
  };
}

function collectRenderedText(node: HastNode, out: string[] = []): string {
  if (!Array.isArray(node.children)) return "";
  if (node.type === "element" && node.tagName && INK_SKIP_TAGS.has(node.tagName)) return "";
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      out.push(child.value);
    } else {
      collectRenderedText(child, out);
    }
  }
  return out.join("");
}

function emitInkPieces(
  out: HastNode[],
  text: string,
  segStart: number,
  color: string,
  inkActive: boolean,
  frontiers: readonly ResolvedFrontierSpan[],
) {
  if (!text) return;
  if (frontiers.length === 0) {
    out.push(wrapInkSpan(text, color, inkActive));
    return;
  }
  let pos = 0;
  const segEnd = segStart + text.length;
  for (const frontier of frontiers) {
    if (frontier.end <= segStart + pos) continue;
    if (frontier.start >= segEnd) break;
    const overlapStart = Math.max(segStart + pos, frontier.start) - segStart;
    const overlapEnd = Math.min(segEnd, frontier.end) - segStart;
    if (overlapStart > pos) {
      out.push(wrapInkSpan(text.slice(pos, overlapStart), color, inkActive));
    }
    if (overlapEnd > overlapStart) {
      out.push(wrapInkSpan(text.slice(overlapStart, overlapEnd), color, inkActive, frontier.id));
    }
    pos = overlapEnd;
  }
  if (pos < text.length) {
    out.push(wrapInkSpan(text.slice(pos), color, inkActive));
  }
}

/**
 * Applies the live collaborative ink selection wash over `[inkStartOffset, inkEndOffset)`
 * (fading out smoothly when `inkActive` flips false), applies cursor-attached wet-ink
 * emergence (`opacity: 0.32 → 1`) on freshly streamed frontier chunks, and inserts the
 * Pages square-flag caret at the exact edit point (or the end of the block).
 */
function rehypeCollaborativeCursor(
  cursor: RichMessageCollaborativeCursor,
  options?: { readonly omitCaret?: boolean; readonly rawTailLength?: number; readonly rawSource?: string },
) {
  return (tree: HastNode) => {
    const renderedText = collectRenderedText(tree);
    const totalRendered = renderedText.length;
    const rawStart = cursor.inkStartOffset ?? 0;
    const rawEnd = typeof cursor.inkEndOffset === "number" ? cursor.inkEndOffset : (options?.rawSource?.length ?? totalRendered);
    const mapped = options?.rawSource
      ? mapRawRangeToRendered(options.rawSource, renderedText, rawStart, rawEnd)
      : {
        start: Math.max(0, Math.min(rawStart, totalRendered)),
        end: Math.max(0, Math.min(rawEnd, totalRendered)),
      };
    const startOffset = mapped.start;
    const hasInteriorEnd = typeof cursor.inkEndOffset === "number" && mapped.end < totalRendered;
    const endOffset = hasInteriorEnd ? Math.max(startOffset, mapped.end) : totalRendered;

    // Anchor frontier chunks relative to the writing tip (end of the active block) so
    // preceding Markdown syntax (`### `, `**`, `- `) never skews the wet-ink frontier.
    const resolvedFrontiers: ResolvedFrontierSpan[] = [];
    if (!options?.omitCaret && cursor.frontierChunks && cursor.frontierChunks.length > 0 && typeof options?.rawTailLength === "number") {
      const rawEnd = options.rawTailLength;
      for (const chunk of cursor.frontierChunks) {
        if (chunk.end <= chunk.start) continue;
        const distStart = rawEnd - chunk.start;
        const distEnd = rawEnd - chunk.end;
        if (distStart <= 0) continue;
        const fStart = Math.max(startOffset, totalRendered - distStart);
        const fEnd = Math.min(endOffset, Math.max(fStart, totalRendered - Math.max(0, distEnd)));
        if (fEnd > fStart) {
          resolvedFrontiers.push({ start: fStart, end: fEnd, id: chunk.start });
        }
      }
    }

    const caretNode: HastNode | null = options?.omitCaret
      ? null
      : pageCollaborativeCursorHastNode({
        color: cursor.color,
        actorKind: cursor.actorKind,
        label: cursor.label,
        flashLabel: cursor.flashLabel,
        live: cursor.live,
        typing: cursor.typing,
        statusAriaLabel: cursor.statusAriaLabel,
      });

    let offset = 0;
    let caretInserted = false;

    const visit = (node: HastNode) => {
      if (!Array.isArray(node.children)) return;
      if (node.type === "element" && node.tagName && INK_SKIP_TAGS.has(node.tagName)) return;
      const nextChildren: HastNode[] = [];
      for (const child of node.children) {
        if (child.type === "text" && typeof child.value === "string") {
          const text = child.value;
          const nodeStart = offset;
          const nodeEnd = offset + text.length;
          offset = nodeEnd;

          const caretInsideHere = Boolean(
            caretNode && hasInteriorEnd && !caretInserted && endOffset >= nodeStart && endOffset <= nodeEnd,
          );
          const overlapsInk = nodeEnd > startOffset && nodeStart < endOffset && Boolean(text.trim());

          if (!overlapsInk && !caretInsideHere) {
            nextChildren.push(child);
            continue;
          }

          if (overlapsInk) {
            const inkFrom = Math.max(nodeStart, startOffset) - nodeStart;
            const inkTo = Math.min(nodeEnd, endOffset) - nodeStart;
            if (inkFrom > 0) {
              nextChildren.push({ type: "text", value: text.slice(0, inkFrom) });
            }
            emitInkPieces(nextChildren, text.slice(inkFrom, inkTo), nodeStart + inkFrom, cursor.color, cursor.inkActive, resolvedFrontiers);
            if (caretInsideHere && endOffset === nodeStart + inkTo) {
              nextChildren.push(caretNode!);
              caretInserted = true;
            }
            if (inkTo < text.length) {
              nextChildren.push({ type: "text", value: text.slice(inkTo) });
            }
          } else if (caretInsideHere) {
            const split = endOffset - nodeStart;
            if (split > 0) nextChildren.push({ type: "text", value: text.slice(0, split) });
            nextChildren.push(caretNode!);
            caretInserted = true;
            if (split < text.length) nextChildren.push({ type: "text", value: text.slice(split) });
          }
          continue;
        }
        visit(child);
        nextChildren.push(child);
      }
      node.children = nextChildren;
    };

    visit(tree);

    if (!caretNode || caretInserted) return;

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
    host.children.push(caretNode);
  };
}

type RichMessageInput = {
  body: string;
  collapsed?: boolean;
  /** True while actively streaming a live reply: enables O(1) per-block incremental Markdown caching. */
  streaming?: boolean;
  components?: Components;
  connector?: ConnectorInvocation;
  /** Draws the connector command with what it returned, in place of its plain chip. */
  connectorChip?: (invocation: ConnectorInvocation, text: string) => ReactNode;
  /** Active or settling collaborative cursor (selection ink wash + Pages square-flag caret). */
  collaborativeCursor?: RichMessageCollaborativeCursor;
};

export const RichMessageContent = memo(function RichMessageContent(input: RichMessageInput) {
  return prepareRichMessageContent(input).content;
});

/** Marks each top-level `norn run` fenced block with its 0-based index, matching the Hub's `nornProgramsIn`. */
function remarkNornRunBlocks(counter: { count: number }) {
  return (tree: { children?: Array<{ type?: string; lang?: string | null; meta?: string | null; data?: { hProperties?: Record<string, unknown> } }> }) => {
    for (const node of tree.children ?? []) {
      if (node.type !== "code") continue;
      const info = [node.lang, node.meta].filter(Boolean).join(" ");
      if (!nornRunBlock(info)) continue;
      node.data ??= {};
      node.data.hProperties = { ...node.data.hProperties, "data-norn-run-index": String(counter.count++) };
    }
  };
}

interface CachedStableBlock {
  readonly node: ReactNode;
  readonly picturedPlaces: readonly number[];
  readonly nornRunBlockCount: number;
}

const STABLE_BLOCK_CACHE_LIMIT = 256;
const stableBlockCacheByComponents = new WeakMap<Components, Map<string, CachedStableBlock>>();

function getStableBlockCache(components: Components): Map<string, CachedStableBlock> {
  let cache = stableBlockCacheByComponents.get(components);
  if (!cache) {
    cache = new Map();
    stableBlockCacheByComponents.set(components, cache);
  }
  return cache;
}

function renderCachedStableBlock(
  blockBody: string,
  baseComponents: Components,
  resolvedComponents: Components,
  nornStartIndex: number,
  cursor: RichMessageCollaborativeCursor | undefined,
): CachedStableBlock {
  const cache = getStableBlockCache(baseComponents);
  const inkKey = cursor ? `${cursor.color}\0${cursor.inkActive ? "1" : "0"}` : "";
  const key = `${nornStartIndex}\0${inkKey}\0${blockBody}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const blockPictures = new Set<number>();
  const blockNorn = { count: nornStartIndex };
  const rehypePlugins = cursor
    ? [
      [recordMessagePictures, blockPictures],
      [rehypeCollaborativeCursor, { ...cursor, inkStartOffset: 0, inkEndOffset: undefined, frontierChunks: undefined }, { omitCaret: true }],
    ]
    : [[recordMessagePictures, blockPictures]];

  const node = renderMarkdown({
    children: blockBody,
    remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, blockNorn]],
    rehypePlugins: rehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>,
    urlTransform: messageUrlTransform,
    components: resolvedComponents,
  });

  const entry: CachedStableBlock = {
    node,
    picturedPlaces: Array.from(blockPictures),
    nornRunBlockCount: blockNorn.count - nornStartIndex,
  };
  if (cache.size >= STABLE_BLOCK_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, entry);
  return entry;
}

/** Prepare the displayed body and the attachments it actually draws together.
 * react-markdown's synchronous API runs its plugins now and returns React nodes;
 * only those image nodes consume attachments from the message's fallback grid. */
export function prepareRichMessageContent({
  body,
  collapsed = false,
  streaming = false,
  components = messageMarkdownComponents,
  connector,
  connectorChip,
  collaborativeCursor,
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
            <PageCollaborativeCursor
              color={collaborativeCursor.color}
              actorKind={collaborativeCursor.actorKind}
              label={collaborativeCursor.label}
              flashLabel={collaborativeCursor.flashLabel}
              live={collaborativeCursor.live}
              typing={collaborativeCursor.typing}
              statusAriaLabel={collaborativeCursor.statusAriaLabel}
            />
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

  const resolvedComponents = citingComponents(picturingComponents(components));
  const useIncrementalBlocks = streaming && !collapsed && !renderPlainText && !command
    && (!collaborativeCursor || (collaborativeCursor.inkStartOffset ?? 0) === 0);

  let prose: ReactNode;
  if (!markdownBody.trim()) {
    prose = collaborativeCursor ? (
      <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
        <PageCollaborativeCursor
          color={collaborativeCursor.color}
          actorKind={collaborativeCursor.actorKind}
          label={collaborativeCursor.label}
          flashLabel={collaborativeCursor.flashLabel}
          live={collaborativeCursor.live}
          typing={collaborativeCursor.typing}
          statusAriaLabel={collaborativeCursor.statusAriaLabel}
        />
      </p>
    ) : null;
  } else if (renderPlainText) {
    prose = (
      <pre className="message-plain-text m-0! border-0! bg-transparent! shadow-none! text-inherit! whitespace-pre-wrap font-sans [overflow-wrap:anywhere]">
        <MentionRichText text={markdownBody} rawMarkdown />
        {collaborativeCursor && (
          <PageCollaborativeCursor
            color={collaborativeCursor.color}
            actorKind={collaborativeCursor.actorKind}
            label={collaborativeCursor.label}
            flashLabel={collaborativeCursor.flashLabel}
            live={collaborativeCursor.live}
            typing={collaborativeCursor.typing}
            statusAriaLabel={collaborativeCursor.statusAriaLabel}
          />
        )}
      </pre>
    );
  } else if (useIncrementalBlocks) {
    const split = splitStreamingMarkdownBlocks(markdownBody);
    if (split.stableBlocks.length > 0) {
      const stableNodes: ReactNode[] = [];
      for (let i = 0; i < split.stableBlocks.length; i += 1) {
        const cached = renderCachedStableBlock(
          split.stableBlocks[i]!,
          components,
          resolvedComponents,
          nornRunBlocks.count,
          collaborativeCursor,
        );
        for (const place of cached.picturedPlaces) picturedPlaces.add(place);
        nornRunBlocks.count += cached.nornRunBlockCount;
        stableNodes.push(<Fragment key={`sb:${i}`}>{cached.node}</Fragment>);
      }
      const tailRehypePlugins = collaborativeCursor
        ? [
          [recordMessagePictures, picturedPlaces],
          [rehypeCollaborativeCursor, collaborativeCursor, { rawTailLength: markdownBody.length }],
        ]
        : [[recordMessagePictures, picturedPlaces]];
      const tailNode = split.activeTail.trim()
        ? renderMarkdown({
          children: split.activeTail,
          remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
          rehypePlugins: tailRehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>,
          urlTransform: messageUrlTransform,
          components: resolvedComponents,
        })
        : null;
      prose = (
        <>
          {stableNodes}
          {tailNode}
        </>
      );
    } else {
      const rehypePlugins = collaborativeCursor
        ? [
          [recordMessagePictures, picturedPlaces],
          [rehypeCollaborativeCursor, collaborativeCursor, { rawTailLength: markdownBody.length }],
        ]
        : [[recordMessagePictures, picturedPlaces]];
      prose = renderMarkdown({
        children: markdownBody,
        remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
        rehypePlugins: rehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>,
        urlTransform: messageUrlTransform,
        components: resolvedComponents,
      });
    }
  } else {
    const rehypePlugins = collaborativeCursor
      ? [[recordMessagePictures, picturedPlaces], [rehypeCollaborativeCursor, collaborativeCursor, { rawTailLength: markdownBody.length, rawSource: markdownBody }]]
      : [[recordMessagePictures, picturedPlaces]];
    prose = renderMarkdown({
      children: markdownBody,
      remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
      rehypePlugins: rehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>,
      urlTransform: messageUrlTransform,
      components: resolvedComponents,
    });
  }

  const content = (
    <div
      className={cn(
        RICH_MESSAGE_CLASS_NAME,
        collapsed && "rich-message-collapsed relative max-h-[54rem] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)] [mask-image:linear-gradient(to_bottom,black_calc(100%-8rem),transparent_calc(100%-3rem),transparent_100%)]"
      )}
    >
      {command && invocation ? (
        <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
          {connectorChip?.(invocation, command) ?? <ConnectorCommandChip invocation={invocation} text={command} />}
        </p>
      ) : null}
      {prose}
    </div>
  );
  return { content, picturedPlaces, nornRunBlockCount: nornRunBlocks.count };
}
