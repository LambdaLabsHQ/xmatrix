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

export const messageMarkdownComponents: Components = createMessageMarkdownComponents();

/** A message's Markdown, with every passage it quotes read as one slip where it was put. */
const MESSAGE_REMARK_PLUGINS = [...markdownRemarkPlugins, remarkDiscussionCitations];

type RichMessageInput = {
  body: string;
  collapsed?: boolean;
  components?: Components;
  connector?: ConnectorInvocation;
  /** Draws the connector command with what it returned, in place of its plain chip. */
  connectorChip?: (invocation: ConnectorInvocation, text: string) => ReactNode;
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
}: RichMessageInput) {
  const picturedPlaces = new Set<number>();
  const nornRunBlocks = { count: 0 };
  if (!body) {
    return { content: null, picturedPlaces, nornRunBlockCount: 0 };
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

  const prose = !markdownBody.trim() ? null : renderPlainText ? (
    <pre className="message-plain-text m-0! border-0! bg-transparent! shadow-none! text-inherit! whitespace-pre-wrap font-sans [overflow-wrap:anywhere]">
      <MentionRichText text={markdownBody} rawMarkdown />
    </pre>
  ) : renderMarkdown({ children: markdownBody, remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
    rehypePlugins: [[recordMessagePictures, picturedPlaces]], urlTransform: messageUrlTransform,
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
