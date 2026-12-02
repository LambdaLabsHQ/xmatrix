"use client";

/**
 * Shared rich-message presentation (markdown body).
 * Lives below composer/timeline so both views can import without forming an SCC.
 */
import { memo, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import renderMarkdown, { type Components } from "react-markdown";
import { nornRunBlock, type ConnectorInvocation, type FaceOf } from "@xmatrix/protocol";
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
  type CollaborativeCursorNodeOptions,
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
  /** Actor name carried on the caret's persistent flag. */
  readonly label?: string;
  /** Concise live activity status (e.g. "正在写", "正在改", "思考中"). */
  readonly statusText?: string;
  /** Collaborator avatar rendered inside the inline flag pill. */
  readonly face?: FaceOf;
  /** True while actively working/writing/editing (caret breathes + vivid solid pill); false when parked/idle. */
  readonly live: boolean;
  /** True when the cursor is parked/idle on the collaborator's latest block. */
  readonly parked?: boolean;
  /** Accessible status label (e.g. "Writing") when the block is live-streaming. */
  readonly statusAriaLabel?: string;
  /** Opens collaborator / Agent instance details when clicking the cursor flag. */
  readonly onFlagClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  /** Additional parked/collaborating cursors resting on the same block. */
  readonly extraCursors?: readonly CollaborativeCursorNodeOptions[];
}

const CARET_BLOCK_CONTAINERS = new Set([
  "p", "li", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div", "td", "th", "dd", "dt", "section", "ul", "ol",
]);
const COLLABORATIVE_CURSOR_TAG = "xmatrix-cursor";

interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/**
 * Appends a custom cursor marker node immediately after the final visible rendered
 * character so React renders the full interactive `<PageCollaborativeCursor>`
 * (with `<Face>` avatar, name, and live status) at the exact end of the line,
 * with zero text or row background highlighting.
 */
function rehypeCollaborativeCursor() {
  return (tree: HastNode) => {
    const caretMarker: HastNode = {
      type: "element",
      tagName: COLLABORATIVE_CURSOR_TAG,
      properties: {},
      children: [],
    };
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
  };
}

function renderCollaborativeCursorCluster(cursor: RichMessageCollaborativeCursor): ReactNode {
  return (
    <>
      <PageCollaborativeCursor
        color={cursor.color}
        actorKind={cursor.actorKind}
        label={cursor.label}
        statusText={cursor.statusText}
        face={cursor.face}
        live={cursor.live}
        parked={cursor.parked}
        statusAriaLabel={cursor.statusAriaLabel}
        onFlagClick={cursor.onFlagClick}
      />
      {cursor.extraCursors?.map((extra, index) => (
        <PageCollaborativeCursor
          key={`${extra.actorKind}:${extra.label ?? index}`}
          color={extra.color}
          actorKind={extra.actorKind}
          label={extra.label}
          statusText={extra.statusText}
          face={extra.face}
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

  const rehypePlugins = collaborativeCursor
    ? [[recordMessagePictures, picturedPlaces], rehypeCollaborativeCursor]
    : [[recordMessagePictures, picturedPlaces]];

  const baseComponents = citingComponents(picturingComponents(components));
  const resolvedComponents = collaborativeCursor
    ? ({
        ...baseComponents,
        [COLLABORATIVE_CURSOR_TAG]: () => renderCollaborativeCursorCluster(collaborativeCursor),
      } as Components)
    : baseComponents;

  const prose = !markdownBody.trim()
    ? (collaborativeCursor ? (
      <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
        {renderCollaborativeCursorCluster(collaborativeCursor)}
      </p>
    ) : null)
    : renderPlainText ? (
    <pre className="message-plain-text m-0! border-0! bg-transparent! shadow-none! text-inherit! whitespace-pre-wrap font-sans [overflow-wrap:anywhere]">
      <MentionRichText text={markdownBody} rawMarkdown />
      {collaborativeCursor && renderCollaborativeCursorCluster(collaborativeCursor)}
    </pre>
  ) : renderMarkdown({ children: markdownBody, remarkPlugins: [...MESSAGE_REMARK_PLUGINS, [remarkNornRunBlocks, nornRunBlocks]],
    rehypePlugins: rehypePlugins as NonNullable<Parameters<typeof renderMarkdown>[0]["rehypePlugins"]>, urlTransform: messageUrlTransform,
    components: resolvedComponents });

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
