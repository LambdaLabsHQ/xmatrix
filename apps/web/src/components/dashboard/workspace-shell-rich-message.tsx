"use client";

/**
 * Shared rich-message presentation (markdown body).
 * Lives below composer/timeline so both views can import without forming an SCC.
 */
import { memo, type ReactNode } from "react";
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
  /** True while actively writing/editing (caret blinks via `page-agent-caret`); false while settling. */
  readonly live: boolean;
  /** True while selection-like ink wash is lit; false triggers smooth fade-out while caret lingers ~2s. */
  readonly inkActive: boolean;
  /** Character offset in rendered prose where newly written/edited words begin. */
  readonly inkStartOffset?: number;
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

function wrapInkSpan(text: string, color: string, inkActive: boolean): HastNode {
  return {
    type: "element",
    tagName: "span",
    properties: {
      "data-working-cursor-ink": "true",
      "data-ink-active": inkActive ? "true" : "false",
      className: [
        "rounded-[2px]",
        "[box-decoration-break:clone]",
        "[-webkit-box-decoration-break:clone]",
        "transition-[background-color]",
        "duration-700",
        "ease-out",
      ],
      style: inkActive
        ? `background-color:color-mix(in oklab,${color} 24%,transparent)`
        : "background-color:transparent",
    },
    children: [{ type: "text", value: text }],
  };
}

/**
 * Applies the live collaborative ink selection wash over newly written/edited text
 * (fading out smoothly when `inkActive` flips false) and appends the Pages square-flag
 * caret immediately after the final rendered character.
 */
function rehypeCollaborativeCursor(cursor: RichMessageCollaborativeCursor) {
  return (tree: HastNode) => {
    const startOffset = Math.max(0, cursor.inkStartOffset ?? 0);
    let offset = 0;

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
          if (nodeEnd <= startOffset || !text.trim()) {
            nextChildren.push(child);
            continue;
          }
          if (nodeStart < startOffset) {
            const split = startOffset - nodeStart;
            nextChildren.push({ type: "text", value: text.slice(0, split) });
            nextChildren.push(wrapInkSpan(text.slice(split), cursor.color, cursor.inkActive));
          } else {
            nextChildren.push(wrapInkSpan(text, cursor.color, cursor.inkActive));
          }
          continue;
        }
        visit(child);
        nextChildren.push(child);
      }
      node.children = nextChildren;
    };

    visit(tree);

    const caretNode: HastNode = pageCollaborativeCursorHastNode({
      color: cursor.color,
      actorKind: cursor.actorKind,
      label: cursor.label,
      flashLabel: cursor.flashLabel,
      live: cursor.live,
      statusAriaLabel: cursor.statusAriaLabel,
    });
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

/** Prepare the displayed body and the attachments it actually draws together.
 * react-markdown's synchronous API runs its plugins now and returns React nodes;
 * only those image nodes consume attachments from the message's fallback grid. */
export function prepareRichMessageContent({
  body,
  collapsed = false,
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

  const rehypePlugins = collaborativeCursor
    ? [[recordMessagePictures, picturedPlaces], [rehypeCollaborativeCursor, collaborativeCursor]]
    : [[recordMessagePictures, picturedPlaces]];

  const prose = !markdownBody.trim()
    ? (collaborativeCursor ? (
      <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
        <PageCollaborativeCursor
          color={collaborativeCursor.color}
          actorKind={collaborativeCursor.actorKind}
          label={collaborativeCursor.label}
          flashLabel={collaborativeCursor.flashLabel}
          live={collaborativeCursor.live}
          statusAriaLabel={collaborativeCursor.statusAriaLabel}
        />
      </p>
    ) : null)
    : renderPlainText ? (
    <pre className="message-plain-text m-0! border-0! bg-transparent! shadow-none! text-inherit! whitespace-pre-wrap font-sans [overflow-wrap:anywhere]">
      <MentionRichText text={markdownBody} rawMarkdown />
      {collaborativeCursor && (
        <PageCollaborativeCursor
          color={collaborativeCursor.color}
          actorKind={collaborativeCursor.actorKind}
          label={collaborativeCursor.label}
          flashLabel={collaborativeCursor.flashLabel}
          live={collaborativeCursor.live}
          statusAriaLabel={collaborativeCursor.statusAriaLabel}
        />
      )}
    </pre>
  ) : renderMarkdown({ children: markdownBody, remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
    rehypePlugins: rehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>, urlTransform: messageUrlTransform,
    components: citingComponents(picturingComponents(components)) });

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
