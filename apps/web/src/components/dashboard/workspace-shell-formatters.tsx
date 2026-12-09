"use client";
import {
  GITHUB_FILE_REFERENCE_SCHEME,
  gitHubFileUrl,
  parseGitHubFileReference,
  usageWithoutQuota,
  accountQuotaUsageFromCandidates,
  agentModelEntry,
  formatQuotaBalance,
  mergeUsageAttributes,
  quotaAccountBalance,
  routingQuotaScopeConstrains,
  type AgentModelInfo,
} from "@xmatrix/protocol";
export { accountQuotaUsageFromCandidates, mergeAccountLevelLlmUsage, mergeUsageAttributes } from "@xmatrix/protocol";
export { exchangeDesktopCliSession } from "@/lib/desktop/session-exchange";
import { commentBodyForPreview } from "./reduction-request";
import { directMediaLink } from "./attachment-media-type";
import { codeLanguageLabel, useHighlightedCode } from "./code-highlight";
import { extractParagraphGitHubFiles, FlowGitHubFileEmbedList } from "./flow-github-file-embed";
import { useMessageProgramFlow } from "./message-program-flow";
import { MediaLink } from "./media-player";
import { MessageMarkdownImage } from "./message-markdown-image";
import { formatInstant, formatZonedDateTime } from "./time-display";

import { messageRichMetadata } from "./workspace-shell-message-model";
import { isOnlinePresence } from "./workspace-shell-presence";

import {
  COLLAPSED_MESSAGE_PREVIEW_LENGTH,
  COLLAPSED_MESSAGE_PREVIEW_LINES,
  COLLAPSIBLE_MESSAGE_LENGTH,
  COLLAPSIBLE_MESSAGE_LINES,
} from "./workspace-shell-constants";

import type {
  LlmQuotaUsage,
  LlmUsage,
  UsageLimitSummary,
} from "./workspace-shell-domain-types";

export type {
  LlmQuotaUsage,
  LlmUsage,
  LocalManagedAgent,
  UsageLimitSummary,
} from "./workspace-shell-domain-types";

import {
  Children,
  isValidElement,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";

import { type Components } from "react-markdown";

import {
  Braces,
  Check,
  Copy,
  FileCode2,
  Terminal,
} from "lucide-react";

import { NonOperationalMentions, renderMentionChildren, useMarkdownSourceBaseOffset } from "@/components/dashboard/mention-read-chip";
import { commentPassageAttribute } from "./mention-source-offsets";
import { MessageReferenceChip, RequestReferenceBlock } from "@/components/dashboard/page-reference-chip";
import { loneMessageReference, withoutDiscussionHeads } from "@xmatrix/protocol";

import {
  type AgentTraceTimelineBlock,
  type AgentTraceTimelineField,
} from "@/components/dashboard/agent-trace-stream";

export { channelAgentInstanceWorkspaceTag } from "./workspace-labels";

import {
  type DesktopUpdateStatus,
} from "@/lib/desktop/bridge";

import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "./live-block-node-views";
import { isShortCell } from "../pages/page-table-cells";
import { RICH_MESSAGE_PARAGRAPH_CLASS_NAME } from "./row-frames";
import { AGENT_PRESETS } from "@xmatrix/protocol";

import type {
  AgentPreset,
  ChannelMessage,
  ChannelMemberPresence,
  ObservabilityEvent,
  SerializedAgentInstance,
  ChannelSnapshot,
  SerializedSpace,
} from "@xmatrix/protocol";

export function collapsedMessagePreview(body: string): string {
  if (body.length <= COLLAPSED_MESSAGE_PREVIEW_LENGTH) {
    const lineBreaks = body.match(/\n/g);
    if (!lineBreaks || lineBreaks.length < COLLAPSED_MESSAGE_PREVIEW_LINES) return body;
  }

  const normalized = body.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const lineLimited = lines.length > COLLAPSED_MESSAGE_PREVIEW_LINES
    ? lines.slice(0, COLLAPSED_MESSAGE_PREVIEW_LINES).join("\n")
    : normalized;
  if (lineLimited.length <= COLLAPSED_MESSAGE_PREVIEW_LENGTH) return lineLimited;
  return lineLimited.slice(0, COLLAPSED_MESSAGE_PREVIEW_LENGTH);
}

function isTaskCheckboxElement(child: React.ReactNode): boolean {
  return isValidElement<{ type?: unknown }>(child) && child.props.type === "checkbox";
}

const markdownComponentsByHandler = new WeakMap<(href: string) => boolean, Components>();

type CommentPassageTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "li" | "div" | "th" | "td";

function useCommentPassageProps(node?: { position?: { start?: { offset?: number }; end?: { offset?: number } } }) {
  return commentPassageAttribute(node?.position, useMarkdownSourceBaseOffset());
}

function CommentPassage<T extends CommentPassageTag>({
  as,
  node,
  children,
  ...rest
}: {
  as: T;
  node?: { position?: { start?: { offset?: number }; end?: { offset?: number } } };
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, "children">) {
  const Tag = as as React.ElementType;
  return <Tag {...useCommentPassageProps(node)} {...rest}>{children}</Tag>;
}

export function createMessageMarkdownComponents(
  onOpenInternalAppLink?: (href: string) => boolean
): Components {
  if (onOpenInternalAppLink) {
    const cached = markdownComponentsByHandler.get(onOpenInternalAppLink);
    if (cached) return cached;
  }
  const components: Components = {
  // Typography matches `.page-document` (page-document.css) so Channels read like Pages.
  h1: ({ children, node }) => <CommentPassage as="h1" node={node} className="mt-[1.2em] text-[1.75em] font-extrabold leading-[1.3] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  h2: ({ children, node }) => <CommentPassage as="h2" node={node} className="mt-[1.1em] text-[1.35em] font-[750] leading-[1.35] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  h3: ({ children, node }) => <CommentPassage as="h3" node={node} className="mt-[1em] text-[1.12em] font-bold leading-[1.4] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  h4: ({ children, node }) => <CommentPassage as="h4" node={node} className="mt-[0.9em] text-[1em] font-bold leading-[1.5] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  h5: ({ children, node }) => <CommentPassage as="h5" node={node} className="mt-[0.9em] text-[0.95em] font-bold leading-[1.5] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  h6: ({ children, node }) => <CommentPassage as="h6" node={node} className="mt-[0.9em] text-[0.95em] font-bold leading-[1.5] first:mt-0">{renderMentionChildren(children, node)}</CommentPassage>,
  hr: () => <hr className="my-[1.5em] border-0 border-t border-border first:mt-0" />,
  // Mentions carry read state, so body text runs pass through the mention
  // renderer. Code spans keep their children untouched.
  p: ({ children, node }) => {
    // A delivery's "**Request** `request:<ref>`" line is the request itself: it is shown in full, as paragraphs.
    const delivered = /^Request\s+(request:\S+)$/u.exec(markdownTextContent(children).trim());
    const span = delivered && node?.children.length === 3 ? loneMessageReference(delivered[1]!) : undefined;
    if (span?.kind === "request") return <RequestReferenceBlock requestRef={span.requestRef} />;
    const splitGroup = typeof node?.properties?.dataCommentSplitGroup === "string"
      ? node.properties.dataCommentSplitGroup
      : undefined;
    const splitPart = typeof node?.properties?.dataCommentSplitPart === "string"
      ? node.properties.dataCommentSplitPart
      : undefined;
    const embeddedGitHubFiles = extractParagraphGitHubFiles(node as Parameters<typeof extractParagraphGitHubFiles>[0]);
    const paragraph = (
      <CommentPassage
        as="p"
        node={node}
        {...(splitGroup ? { "data-comment-split-group": splitGroup } : {})}
        {...(splitPart ? { "data-comment-split-part": splitPart } : {})}
        className={splitPart === "cont" ? "mt-0 whitespace-pre-wrap" : RICH_MESSAGE_PARAGRAPH_CLASS_NAME}
      >
        {renderMentionChildren(children, node)}
      </CommentPassage>
    );
    if (embeddedGitHubFiles.length === 0) return paragraph;
    return (
      <>
        {paragraph}
        <FlowGitHubFileEmbedList entries={embeddedGitHubFiles} />
      </>
    );
  },
  blockquote: ({ children }) => (
    <blockquote className="message-quote mt-2 min-w-0 max-w-full border-0! rounded-[10px]! bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! shadow-none! px-[0.9em] py-[0.6em] first:mt-0">
      <NonOperationalMentions>{children}</NonOperationalMentions>
    </blockquote>
  ),
  ul: ({ children }) => <ul className="mt-2 list-disc space-y-1 pl-[1.5em] first:mt-0">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="mt-2 list-decimal space-y-1 pl-[1.5em] first:mt-0">{children}</ol>,
  li: ({ children, node, className }) => {
    const rendered = renderMentionChildren(children, node);
    if (!className?.includes("task-list-item")) {
      return <CommentPassage as="li" node={node}>{rendered}</CommentPassage>;
    }
    const items = Children.toArray(rendered);
    if (items.length > 0 && isTaskCheckboxElement(items[0])) {
      const checked = isValidElement<{ checked?: unknown }>(items[0]) && Boolean(items[0].props.checked);
      return (
        <CommentPassage as="li" node={node} className="task-list-item list-none -ml-[1.5em] flex items-start gap-[0.5em]" data-checked={String(checked)}>
          {items[0]}
          <div className={checked ? "min-w-0 flex-1 text-muted-foreground" : "min-w-0 flex-1"}>{items.slice(1)}</div>
        </CommentPassage>
      );
    }
    const looseFirstChild = items[0];
    const looseCheckbox = isValidElement<{ children?: React.ReactNode }>(looseFirstChild)
      ? Children.toArray(looseFirstChild.props.children).find(isTaskCheckboxElement)
      : undefined;
    const looseChecked = isValidElement<{ checked?: unknown }>(looseCheckbox) && Boolean(looseCheckbox.props.checked);
    return (
      <CommentPassage
        as="li"
        node={node}
        className={
          looseChecked
            ? "task-list-item list-none -ml-[1.5em] pl-[1.55em] text-muted-foreground [&>p:first-child>[data-task-checkbox]]:-ml-[1.55em] [&>p:first-child>[data-task-checkbox]]:mr-[0.5em] [&>p:first-child>[data-task-checkbox]]:align-top"
            : "task-list-item list-none -ml-[1.5em] pl-[1.55em] [&>p:first-child>[data-task-checkbox]]:-ml-[1.55em] [&>p:first-child>[data-task-checkbox]]:mr-[0.5em] [&>p:first-child>[data-task-checkbox]]:align-top"
        }
        data-checked={String(looseChecked)}
      >
        {rendered}
      </CommentPassage>
    );
  },
  a: ({ href, children }) => {
    if (typeof href === "string" && href.startsWith(GITHUB_FILE_REFERENCE_SCHEME)) {
      const reference = parseGitHubFileReference(href);
      if (reference) {
        return (
          <a
            href={gitHubFileUrl(reference)}
            target="_blank"
            rel="noopener noreferrer"
            className="page-github-file-link"
          >
            {children}
          </a>
        );
      }
    }
    const safeHref = typeof href === "string" && isSafeRichTextHref(href) ? href : undefined;
    if (!safeHref) return <>{children}</>;
    if (directMediaLink(safeHref)) return <MediaLink href={safeHref}>{children}</MediaLink>;
    const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (
        !onOpenInternalAppLink ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      if (onOpenInternalAppLink(safeHref)) {
        event.preventDefault();
      }
    };
    return (
      <a href={safeHref} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2" onClick={handleClick}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    if (typeof src !== "string" || !isSafeMessageImageSrc(src)) return null;
    return <MessageMarkdownImage src={src} alt={typeof alt === "string" ? alt : ""} />;
  },
  // A fenced block's own code element is drawn by MarkdownPre; this is only the inline span.
  code: ({ children }) => {
    // Agents often wrap `page:<id>` or `channel:<id>` in backticks; promote a lone reference to the same live chip.
    const span = loneMessageReference(markdownTextContent(children));
    if (span) return <MessageReferenceChip span={span} />;
    return <code className="rounded-[4px] border-0! bg-muted px-[0.3em] py-0 font-mono text-[0.9em] [overflow-wrap:anywhere]">{children}</code>;
  },
  pre: MarkdownPre,
  table: ({ children, node }) => (
    <CommentPassage as="div" node={node} className={MESSAGE_TABLE_SCROLL_CLASS_NAME} tabIndex={tableScrollWrapperTabIndex(false)}>
      <table className={MESSAGE_TABLE_CLASS_NAME}>{children}</table>
    </CommentPassage>
  ),
  th: ({ children, node }) => <CommentPassage as="th" node={node} scope="col" data-short-cell={isShortCell(markdownTextContent(children)) ? "" : undefined} className="border-x-0 border-t-0 border-b border-border py-[7px] pr-[1.2em] pl-0 text-left text-[0.9em] font-semibold text-muted-foreground align-top">{renderMentionChildren(children, node)}</CommentPassage>,
  td: ({ children, node }) => <CommentPassage as="td" node={node} data-short-cell={isShortCell(markdownTextContent(children)) ? "" : undefined} className="border-x-0 border-t-0 border-b border-border/70 py-[7px] pr-[1.2em] pl-0 align-top">{renderMentionChildren(children, node)}</CommentPassage>,
  del: ({ children }) => <del className="text-muted-foreground"><NonOperationalMentions>{children}</NonOperationalMentions></del>,
  span: ({ children, node: _node, ...props }) => {
    const isSelection = "data-collaborative-selection" in props;
    return <span {...props}>{isSelection ? renderMentionChildren(children) : children}</span>;
  },
  section: ({ children, node: _node, ...props }) => <section {...props}><NonOperationalMentions>{children}</NonOperationalMentions></section>,
  input: ({ checked, type }) =>
    type === "checkbox" ? (
      <span
        data-task-checkbox={checked ? "checked" : "unchecked"}
        className={
          checked
            ? "mt-[0.32em] inline-flex size-[1.05em] shrink-0 items-center justify-center rounded-[0.3em]! border-[1.5px]! border-foreground! bg-foreground! text-background!"
            : "mt-[0.32em] inline-flex size-[1.05em] shrink-0 items-center justify-center rounded-[0.3em]! border-[1.5px]! border-[color-mix(in_oklch,var(--foreground)_38%,transparent)]! bg-transparent!"
        }
      >
        <input type="checkbox" checked={Boolean(checked)} readOnly tabIndex={-1} className="sr-only" />
        {checked ? <Check className="size-[0.75em] stroke-[2.6]" aria-hidden="true" /> : null}
      </span>
    ) : null,
  };
  if (onOpenInternalAppLink) markdownComponentsByHandler.set(onOpenInternalAppLink, components);
  return components;
}

export function markdownTextContent(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(markdownTextContent).join("");
  if (node && typeof node === "object" && "props" in node) {
    return markdownTextContent((node as { props?: { children?: React.ReactNode } }).props?.children);
  }
  return "";
}

export function markdownCodeLanguage(node: React.ReactNode): string {
  if (!node || typeof node !== "object" || !("props" in node)) return "";
  const className = (node as { props?: { className?: unknown } }).props?.className;
  return typeof className === "string" ? /language-([A-Za-z0-9_-]+)/.exec(className)?.[1] || "" : "";
}

function markdownNornRunIndex(node: React.ReactNode): number | null {
  if (!node || typeof node !== "object" || !("props" in node)) return null;
  const raw = (node as { props?: Record<string, unknown> }).props?.["data-norn-run-index"];
  if (typeof raw !== "string" || !/^\d+$/u.test(raw)) return null;
  return Number(raw);
}

/** Pure clipboard helper (no shell reverse deps). */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

const compactNumberFormatter = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Compact number display for quota meters. */
export function formatCompactNumber(value: number): string {
  return compactNumberFormatter.format(value);
}

export function busiestAgentInstance(
  instances: import("@xmatrix/protocol").SerializedAgentInstance[] | undefined
): import("@xmatrix/protocol").SerializedAgentInstance | undefined {
  if (!instances?.length) return undefined;
  return (
    instances.find((instance) => instance.status === "busy") ||
    instances.find((instance) => isOnlinePresence(instance.status)) ||
    instances[0]
  );
}

const CODE_LANGUAGE_ICONS = { terminal: Terminal, data: Braces, source: FileCode2 };

// The language is interface text over the code, an icon and a name in the UI face, never a line that reads as
// the code's own first line.
function MarkdownCodeLanguage({ language }: { language: string }) {
  const label = codeLanguageLabel(language);
  const Icon = CODE_LANGUAGE_ICONS[label.kind];
  return (
    <div className="message-code-language flex min-w-0 items-center gap-1.5 pt-2.5 pr-12 pb-0 pl-3.5 font-sans text-[12px] font-semibold leading-4 text-muted-foreground">
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{label.name}</span>
    </div>
  );
}

export function MarkdownPre({
  children,
  node,
}: {
  children?: React.ReactNode;
  node?: { position?: { start?: { offset?: number }; end?: { offset?: number } } };
}) {
  const passageProps = useCommentPassageProps(node);
  const [codeCopied, setCodeCopied] = useState(false);

  useEffect(() => {
    if (!codeCopied) return;
    const timeout = window.setTimeout(() => setCodeCopied(false), 1200);
    return () => window.clearTimeout(timeout);
  }, [codeCopied]);

  const text = markdownTextContent(children).replace(/\n$/, "");
  async function copyCodeBlock() {
    await copyTextToClipboard(text);
    setCodeCopied(true);
  }

  const language = markdownCodeLanguage(children);
  const runBlockIndex = markdownNornRunIndex(children);
  const highlighted = useHighlightedCode(text, language);
  // A program's flow stands over its text: what it does, before how it is written.
  const programFlow = useMessageProgramFlow(language, runBlockIndex);
  // The block draws its own code element from the text, so a fence without a language never falls through to the
  // inline span's chip and gets a rim on every line.
  return (<>
    {programFlow}
    <div {...passageProps} className="message-code-block group/code relative mt-2 w-full min-w-0 max-w-full overflow-hidden border-0! rounded-[10px]! bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! shadow-none! first:mt-0" data-language={language || undefined}>
      {language ? <MarkdownCodeLanguage language={language} /> : null}
      <button
        type="button"
        title={codeCopied ? "Copied" : "Copy code"}
        aria-label={codeCopied ? "Copied" : "Copy code"}
        onClick={() => void copyCodeBlock()}
        className="message-code-copy absolute top-1.5 right-1.5 z-10 inline-flex size-7 items-center justify-center rounded-[6px]! bg-[color-mix(in_oklch,var(--foreground)_4.5%,var(--app-panel-paper,var(--background)))] text-muted-foreground opacity-100 transition hover:bg-[color-mix(in_oklch,var(--foreground)_9%,var(--app-panel-paper,var(--background)))] hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover/code:opacity-100"
      >
        {codeCopied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
      </button>
      <pre className={`message-code-scroll w-full max-w-full overflow-x-auto border-0! rounded-none! bg-transparent! shadow-none! px-3.5 pb-[11px] ${language ? "pt-2" : "pt-2.5"} text-xs leading-5 [-webkit-overflow-scrolling:touch] overscroll-x-contain touch-pan-x touch-pan-y [scrollbar-width:thin] [scrollbar-color:color-mix(in_oklch,var(--foreground)_24%,transparent)_transparent]`} tabIndex={0}>
        {highlighted === null ? (
          <code className="block min-w-max whitespace-pre border-0! rounded-none! bg-transparent! p-0 pr-3.5! shadow-none! font-mono">{text}</code>
        ) : (
          <code className="block min-w-max whitespace-pre border-0! rounded-none! bg-transparent! p-0 pr-3.5! shadow-none! font-mono" dangerouslySetInnerHTML={{ __html: highlighted }} />
        )}
      </pre>
    </div>
  </>);
}

export function isSafeMessageImageSrc(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  if (src.startsWith("blob:") || src.startsWith("data:image/")) return true;
  return isSafeRichTextHref(src);
}

export function isSafeRichTextHref(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function spacePreferredLanguage(space: SerializedSpace | null): "zh" | "en" | undefined {
  const locale = space?.metadata?.locale;
  if (locale && typeof locale === "object" && !Array.isArray(locale)) {
    const defaultLocale = (locale as { defaultLocale?: unknown }).defaultLocale;
    if (typeof defaultLocale === "string") {
      if (defaultLocale.toLowerCase().startsWith("zh")) return "zh";
      if (defaultLocale.toLowerCase().startsWith("en")) return "en";
    }
  }
  // Read the earlier setting while existing Spaces migrate to `metadata.locale`.
  const value = space?.metadata?.preferredLanguage;
  return value === "zh" || value === "en" ? value : undefined;
}

export function latestChannelConnectorStateMessageId(history: ChannelMessage[]): string | undefined {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index];
    if (
      message.from.kind === "agent" &&
      message.from.email === "system@xmatrix.local" &&
      messageRichMetadata(message)?.xmatrixProvenance === "system_fact" &&
      /\b(?:subscribe|unsubscribe): completed(?:;|\.|$)/i.test(message.body)
    ) {
      return message.messageId;
    }
  }
  return undefined;
}

export function isLongMessageBody(body: string): boolean {
  if (body.length > COLLAPSIBLE_MESSAGE_LENGTH) return true;
  return body.replace(/\r\n?/g, "\n").split("\n").length > COLLAPSIBLE_MESSAGE_LINES;
}

export function traceFieldValue(fields: AgentTraceTimelineField[], label: string): string {
  return fields.find((field) => field.label === label)?.value || "";
}

export function traceBlockText(blocks: AgentTraceTimelineBlock[], label: string): string {
  return blocks.find((block) => block.label === label)?.text || "";
}

export function traceToolPreviewText(value: string): string {
  const parsed = parseTracePreviewJson(value);
  if (parsed !== null) return tracePreviewText(formatTracePreviewValue(parsed));
  return tracePreviewText(value);
}

export function tracePreviewText(value: string): string {
  const text = value.trim();
  if (!text) return "";
  const lines = text.split("\n").slice(0, 4);
  const preview = lines.join("\n").trim();
  return text.length > preview.length || text.split("\n").length > lines.length ? `${preview}\n...` : preview;
}

export function parseTracePreviewJson(value: string): unknown | null {
  const text = value.trim();
  if (!text || !["{", "["].includes(text[0] || "")) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function formatTracePreviewValue(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value.slice(0, 4).map((item) => formatTracePreviewArrayItem(item));
    return value.length > items.length ? [...items, `... ${value.length - items.length} more`].join("\n") : items.join("\n");
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, itemValue]) => itemValue !== undefined && itemValue !== null && itemValue !== "")
      .slice(0, 4)
      .map(([key, itemValue]) => `${key}: ${formatTracePreviewScalar(itemValue)}`);
    return entries.join("\n");
  }
  return formatTracePreviewScalar(value);
}

export function formatTracePreviewArrayItem(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return formatTracePreviewScalar(value);
  const record = value as Record<string, unknown>;
  const label = formatTracePreviewScalar(record.tool_name || record.name || record.type || record.id || "item");
  const detail = Object.entries(record)
    .filter(([key, itemValue]) => !["tool_name", "name", "id"].includes(key) && itemValue !== undefined && itemValue !== null && itemValue !== "")
    .slice(0, 2)
    .map(([key, itemValue]) => `${key}: ${formatTracePreviewScalar(itemValue)}`)
    .join(" · ");
  return detail ? `${label} · ${detail}` : label;
}

export function formatTracePreviewScalar(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  if (value && typeof value === "object") return JSON.stringify(value);
  return "";
}

/**
 * One tag. `percent` turns it into a meter; `resetLabel` is the window it
 * resets at. Nothing here says where the value came from.
 */
export type Tag = {
  key: string;
  label: string;
  title: string;
  percent?: number;
  resetLabel?: string;
  /** The limit verdict's word on this window: when it resets, or the credits paying past it. */
  note?: string;
  /** Overrides the percentage's tone: a used-up window paid by credits reads as a warning. */
  noteTone?: "yellow" | "red";
};

/**
 * Read the wire usage payload into tags — one per attribute it actually
 * reports. An attribute the payload omits produces no tag; no tag ever stands
 * in for a missing one. When `model` is given, scoped windows are narrowed to
 * the pools that constrain that model (the same rule `usageLimitSummary` uses).
 */
export function tagsFromUsage(usage: LlmUsage, model?: Pick<AgentModelInfo, "quotaScopes">): Tag[] {
  const quotaUsages = model
    ? providerQuotaUsages(usage).filter((quota) => !quota.scope || routingQuotaScopeConstrains(quota.scope, model))
    : providerQuotaUsages(usage);
  const tags: Tag[] = quotaUsages.map((quota) => ({
    key: quotaTagKey(quota),
    label: quotaLabel(quota),
    title: quotaTitle(quota),
    percent: quotaPercent(quota),
    resetLabel: quotaResetLabel(quota),
  }));
  const balance = providerAccountBalance(usage);
  if (balance) {
    const left = formatQuotaBalance(balance);
    tags.push({ key: BALANCE_TAG_KEY, label: left, title: `Provider balance: ${left} left` });
  }
  if (usage.quotaState === "exhausted") {
    tags.push({ key: "quota:exhausted", label: "Quota exhausted", title: "Provider quota exhausted", percent: 100 });
  }

  const contextPercent = usageContextPercent(usage);
  if (contextPercent !== undefined) {
    tags.push({ key: "ctx", label: "ctx", title: "Context usage", percent: contextPercent });
  }

  for (const [key, label] of [
    ["input", usage.inputTokens !== undefined ? `in ${formatCompactNumber(usage.inputTokens)}` : undefined],
    ["output", usage.outputTokens !== undefined ? `out ${formatCompactNumber(usage.outputTokens)}` : undefined],
    ["total", usage.totalTokens !== undefined ? `total ${formatCompactNumber(usage.totalTokens)}` : undefined],
    [
      "context-tokens",
      usage.contextUsedTokens !== undefined && usage.contextWindowTokens !== undefined
        ? `${formatCompactNumber(usage.contextUsedTokens)}/${formatCompactNumber(usage.contextWindowTokens)}`
        : undefined,
    ],
    ["cached", usage.cachedInputTokens !== undefined ? `cached ${formatCompactNumber(usage.cachedInputTokens)}` : undefined],
    [
      "cache-write",
      usage.cacheCreationInputTokens !== undefined
        ? `cache write ${formatCompactNumber(usage.cacheCreationInputTokens)}`
        : undefined,
    ],
    [
      "cache-read",
      usage.cacheReadInputTokens !== undefined
        ? `cache read ${formatCompactNumber(usage.cacheReadInputTokens)}`
        : undefined,
    ],
    ["reasoning", usage.reasoningTokens !== undefined ? `reasoning ${formatCompactNumber(usage.reasoningTokens)}` : undefined],
    ["tools", usage.toolCallCount !== undefined ? `tools ${formatCompactNumber(usage.toolCallCount)}` : undefined],
    ["cost", usage.costUsd !== undefined ? `$${usage.costUsd.toFixed(4)}` : undefined],
  ] as Array<[string, string | undefined]>) {
    if (label !== undefined) tags.push({ key, label, title: label });
  }

  return tags;
}

/** The tag of a prepaid account's balance: an amount, so it has no meter. */
export const BALANCE_TAG_KEY = "quota:balance";

/** Money left on a prepaid account, shown only from a provider API read. */
function providerAccountBalance(usage?: LlmUsage) {
  return usage?.quotaSource === "provider_api" ? quotaAccountBalance(usage.quotaAccount) : undefined;
}

/** React identity follows the quota window, not its rolling reset clock. */
export function quotaTagKey(quota: LlmQuotaUsage): string {
  return `quota:${quotaLabel(quota).toLowerCase()}`;
}

/** 0-100, on the same terms as {@link quotaPercent}: every producer of this
 * field computes it as `used / window * 100`. */
export function usageContextPercent(usage: LlmUsage): number | undefined {
  if (
    usage.contextUsedTokens !== undefined &&
    usage.contextWindowTokens !== undefined &&
    usage.contextWindowTokens > 0
  ) {
    return (usage.contextUsedTokens / usage.contextWindowTokens) * 100;
  }
  if (usage.contextUsagePercent !== undefined) return usage.contextUsagePercent;
  if (
    usage.contextUsedTokens !== undefined &&
    usage.contextWindowTokens !== undefined &&
    usage.contextWindowTokens > 0
  ) {
    return (usage.contextUsedTokens / usage.contextWindowTokens) * 100;
  }
  return undefined;
}

export function normalizeQuotaUsageList(value: LlmQuotaUsage[] | undefined): LlmQuotaUsage[] {
  if (!value) return [];
  const quotaUsages = value
    .map((quota) => ({
      ...quota,
      percent: quotaPercent(quota),
      ...(quota.resetAt && !parseQuotaResetAt(quota.resetAt) ? { resetAt: undefined } : {}),
    }))
    .filter((quota) => !quotaResetHasPassed(quota))
    // A percentage on its own does not identify a window. Keeping those meant an
    // unnamed quota reached the renderers, which then had to invent a name for
    // it — so an unrelated model's limit could surface as this agent's.
    .filter((quota) => quota.label || quota.window);
  const exactCodexQuotas = quotaUsages.filter((quota) => quota.window?.toLowerCase() === "codex");
  const codexQuotas = quotaUsages.filter((quota) => isCodexQuotaUsage(quota));
  const selected = (exactCodexQuotas.length > 0
    ? exactCodexQuotas
    : codexQuotas.length > 0
      ? codexQuotas
      : quotaUsages).filter((quota) => {
      const label = quotaWindowLabel(quota).toLowerCase();
      // Codex/Claude: 5h + weekly. Grok Build billing: monthly credits (1mo).
      // Grok consumer-style short windows are often 2h.
      return label === "5h" || label === "1w" || label === "2h" || label === "1mo";
    });
  // Keep every deduplicated window: slicing here would hide scoped pools from
  // both rendered chips and `usageLimitSummary` limit verdicts.
  return dedupeQuotaUsagesByLabel(selected.sort(compareQuotaUsageForDisplay));
}

/** A provider may report the same semantic window through label and window forms. */
export function dedupeQuotaUsagesByLabel(value: LlmQuotaUsage[]): LlmQuotaUsage[] {
  const seen = new Set<string>();
  return value.filter((quota) => {
    const key = quotaLabel(quota).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const QUOTA_DISPLAY_ORDER = ["5h", "1w", "2h", "1mo"] as const;

/** Provider array order is transport detail; the visible order is
 * deterministic. A window's account form comes before its scoped ones. */
export function compareQuotaUsageForDisplay(left: LlmQuotaUsage, right: LlmQuotaUsage): number {
  const leftRank = QUOTA_DISPLAY_ORDER.indexOf(quotaWindowLabel(left).toLowerCase() as typeof QUOTA_DISPLAY_ORDER[number]);
  const rightRank = QUOTA_DISPLAY_ORDER.indexOf(quotaWindowLabel(right).toLowerCase() as typeof QUOTA_DISPLAY_ORDER[number]);
  if (leftRank !== rightRank) return leftRank - rightRank;
  if (Boolean(left.scope) !== Boolean(right.scope)) return left.scope ? 1 : -1;
  const leftLabel = quotaLabel(left).toLowerCase();
  const rightLabel = quotaLabel(right).toLowerCase();
  if (leftLabel !== rightLabel) return leftLabel.localeCompare(rightLabel);
  // Duplicate provider records for one window must resolve independently of
  // array order. Prefer the window that remains current longer; if both reset
  // together, conservatively show the higher reported usage.
  const resetOrder = (right.resetAt || "").localeCompare(left.resetAt || "");
  if (resetOrder !== 0) return resetOrder;
  return (right.percent ?? -1) - (left.percent ?? -1);
}

export function quotaResetHasPassed(quota: LlmQuotaUsage, now = Date.now()): boolean {
  if (!quota.resetAt) return false;
  const resetAt = parseQuotaResetAt(quota.resetAt);
  return resetAt !== null && resetAt.getTime() <= now;
}

/**
 * The one limit verdict for a live agent instance. Every surface that marks an
 * instance as limited reads it from here, so a compact badge and the detail row
 * beside it can never disagree about whether the agent is out of quota.
 *
 * Quota windows are account-level, so this merges the instance's own report with
 * the account quota any live instance of the agent reported. Being at the limit
 * is the fact; which window ran out is detail that belongs in the hover title,
 * not in whether the mark appears.
 *
 * A scoped window (Claude's per-model week, Cursor's Auto and API pools) limits
 * the instance when it constrains the model the instance runs, by the same rule
 * the Hub refuses a launch on (`routingQuotaScopeConstrains`).
 */
export function agentInstanceUsageLimit(
  presence: ChannelMemberPresence,
  instance: SerializedAgentInstance
): UsageLimitSummary | undefined {
  return usageLimitSummary(
    mergeUsageAttributes(usageWithoutQuota(instance.usage), accountQuotaUsage(agentMemberUsage(presence))),
    agentModelEntry(instance.models, instance.model)
  );
}

/** `model` is the catalog entry of the model the verdict is about; without one
 * only the account's windows count, as in the Hub. */
export function usageLimitSummary(usage?: LlmUsage, model?: Pick<AgentModelInfo, "quotaScopes">): UsageLimitSummary | undefined {
  if (usage?.quotaState === "exhausted") return { label: "limit", severity: "limit", title: "Provider quota exhausted" };
  // The provider's verdict on the account outranks its windows: it may refuse
  // an account whose windows look fine, or keep serving one past a used-up
  // window on credits. Whether to spend them is the account's own setting.
  const allowed = usage?.quotaAccount?.allowed;
  if (allowed === false) return { label: "limit", severity: "limit", title: "Usage limit reached: provider refuses requests" };
  const quota = providerQuotaUsages(usage)
    // A scoped window limits only the models of its scope.
    .filter((candidate) => !candidate.scope || routingQuotaScopeConstrains(candidate.scope, model))
    .map((candidate) => ({ quota: candidate, percent: quotaPercent(candidate) }))
    // A limit warning is time-sensitive: keep this guard at the verdict boundary
    // even though providerQuotaUsages normalizes its display list as well.
    .filter(({ quota }) => !quotaResetHasPassed(quota))
    .filter(({ quota, percent }) =>
      (quota.remaining !== undefined && quota.remaining <= 0) ||
      (quota.used !== undefined && quota.limit !== undefined && quota.limit > 0 && quota.used >= quota.limit) ||
      (percent !== undefined && percent >= 90)
    )
    .sort((left, right) => {
      const leftSeverity = quotaAtLimit(left.quota, left.percent) ? 0 : 1;
      const rightSeverity = quotaAtLimit(right.quota, right.percent) ? 0 : 1;
      if (leftSeverity !== rightSeverity) return leftSeverity - rightSeverity;
      return (right.percent || 0) - (left.percent || 0);
    })[0];
  if (!quota) return undefined;

  const atLimit = quotaAtLimit(quota.quota, quota.percent);
  // The window's own usage tag carries the verdict, so it names that window
  // and says what the tag adds: what pays for requests now, or when they come back.
  const window = quotaLabel(quota.quota);
  const percent = quota.percent;
  // Being served is the provider's answer on one request's model: it lifts the
  // account's windows, never a model's own (`routingQuotaObservation`).
  if (atLimit && allowed === true && !quota.quota.scope) {
    return {
      label: "credits",
      severity: "warning",
      title: `On credits: ${quotaTitle(quota.quota)}${creditsTitle(usage)}`,
      window,
      percent,
      note: creditsNote(usage),
      credits: true,
    };
  }
  if (atLimit) {
    const resetLabel = quotaResetLabel(quota.quota);
    return {
      label: "limit",
      severity: "limit",
      title: `Usage limit reached: ${quotaTitle(quota.quota)}`,
      window,
      percent,
      ...(resetLabel ? { note: resetLabel } : {}),
    };
  }
  return {
    label: `${formatPercent(quota.percent || 0)}+`,
    severity: "warning",
    title: `Usage near limit: ${quotaTitle(quota.quota)}`,
    window,
    percent,
  };
}

function creditsNote(usage?: LlmUsage): string {
  const balance = usage?.quotaAccount?.credits?.balance;
  return balance !== undefined && !usage?.quotaAccount?.credits?.unlimited
    ? `${formatCompactNumber(balance)} credits`
    : "credits";
}

function creditsTitle(usage?: LlmUsage): string {
  const credits = usage?.quotaAccount?.credits;
  if (credits?.unlimited) return " - unlimited credits";
  return credits?.balance !== undefined ? ` - ${formatCompactNumber(credits.balance)} credits left` : "";
}

export function quotaAtLimit(quota: LlmQuotaUsage, percent?: number): boolean {
  if (quota.remaining !== undefined && quota.remaining <= 0) return true;
  if (quota.used !== undefined && quota.limit !== undefined && quota.limit > 0 && quota.used >= quota.limit) return true;
  return percent !== undefined && percent >= 100;
}

export function isCodexQuotaUsage(quota: LlmQuotaUsage): boolean {
  return `${quota.label || ""} ${quota.window || ""}`.toLowerCase().includes("codex");
}

export function hasQuotaMeterUsage(usage?: LlmUsage): boolean {
  return providerQuotaUsages(usage).length > 0;
}

/**
 * Quota windows are an account-level fact, so any live instance of the agent may
 * report them — unlike tokens and context, which belong to one instance.
 */
export function accountQuotaUsage(usage?: LlmUsage): LlmUsage | undefined {
  if (usage?.quotaState === "exhausted") return { quotaState: "exhausted", quotaObservedAt: usage.quotaObservedAt };
  const quotaUsages = providerQuotaUsages(usage);
  if (quotaUsages.length === 0 && !providerAccountBalance(usage)) return undefined;
  const quotaObservedAt = usage?.quotaObservedAt;
  return {
    quotaSource: "provider_api",
    quotaUsages,
    ...(quotaObservedAt ? { quotaObservedAt } : {}),
    ...(usage?.quotaAccount ? { quotaAccount: usage.quotaAccount } : {}),
  };
}

/** Provider API provenance is required before an account meter can render.
 * A model's own windows (`scopedQuotaUsages`) follow the account's. */
export function providerQuotaUsages(usage?: LlmUsage): LlmQuotaUsage[] {
  return usage?.quotaSource === "provider_api"
    ? normalizeQuotaUsageList([...usage.quotaUsages ?? [], ...usage.scopedQuotaUsages ?? []])
    : [];
}

/** Prefer any usage that still has displayable 5h/1w/2h/1mo meters. */
function preferredQuotaUsage(...candidates: Array<LlmUsage | undefined>): LlmUsage | undefined {
  for (const usage of candidates) {
    if (hasQuotaMeterUsage(usage)) return usage;
  }
  return candidates.find((usage) => Boolean(usage));
}

export function agentMemberUsage(presence: ChannelMemberPresence): LlmUsage | undefined {
  const instances = presence.instances || [];
  const busy = busiestAgentInstance(instances);
  const quota = accountQuotaUsageFromCandidates(...instances.map(instance => instance.usage), presence.usage);
  return mergeUsageAttributes(
    usageWithoutQuota(busy?.usage),
    quota,
    ...instances.map(instance => usageWithoutQuota(instance.usage)),
    usageWithoutQuota(presence.usage),
    quota ? undefined : preferredQuotaUsage(busy?.usage, ...instances.map(instance => instance.usage), presence.usage)
  );
}

/** A window's name, its scope first when it is one model's own: "Fable · 1w". */
export function quotaLabel(quota: LlmQuotaUsage): string {
  const window = quotaWindowLabel(quota);
  return quota.scope ? `${quota.scope} · ${window}` : window;
}

/** The window alone (`5h`, `1w`), whatever it constrains. */
function quotaWindowLabel(quota: LlmQuotaUsage): string {
  // Unnamed windows have no label to normalise; they are filtered out upstream
  // rather than given a generic one here.
  const raw = quota.label || quota.window || "";
  const normalized = raw.trim().toLowerCase().replace(/[_\s-]+/g, "");
  if (
    normalized === "week" ||
    normalized === "weekly" ||
    normalized === "1week" ||
    normalized === "7d" ||
    normalized === "1w" ||
    normalized === "sevenday"
  ) {
    return "1w";
  }
  if (
    normalized === "5h" ||
    normalized === "5hour" ||
    normalized === "5hours" ||
    normalized === "fivehour" ||
    normalized === "fivehours"
  ) {
    return "5h";
  }
  if (
    normalized === "2h" ||
    normalized === "2hour" ||
    normalized === "2hours" ||
    normalized === "twohour" ||
    normalized === "twohours"
  ) {
    return "2h";
  }
  if (
    normalized === "1mo" ||
    normalized === "mo" ||
    normalized === "month" ||
    normalized === "monthly" ||
    normalized === "1month"
  ) {
    return "1mo";
  }
  if (normalized === "day" || normalized === "daily" || normalized === "1day") return "1d";
  if (normalized === "hour" || normalized === "hourly" || normalized === "1hour") return "1h";
  return raw.replace(/\s+/g, "");
}

/**
 * `percent` arrives as 0-100; the runtime settled the scale where it still knew
 * the provider. Reading it any other way here is what let this disagree with the
 * runtime's own status chips, which pass the same number through unscaled: a
 * reported 1% became 100% on this path alone, and the agent was marked at its
 * limit while the meter beside it read 1%.
 *
 * `used`/`limit` come first because a ratio needs no convention at all.
 */
export function quotaPercent(quota: LlmQuotaUsage): number | undefined {
  if (quota.used !== undefined && quota.limit !== undefined && quota.limit > 0) return (quota.used / quota.limit) * 100;
  if (quota.percent !== undefined) return quota.percent;
  if (quota.remaining !== undefined && quota.limit !== undefined && quota.limit > 0) {
    return ((quota.limit - quota.remaining) / quota.limit) * 100;
  }
  return undefined;
}

export function quotaTitle(quota: LlmQuotaUsage): string {
  // No `"Quota"` stand-in: naming an unnamed window is how a foreign limit got
  // presented as this agent's. Unnamed quotas are dropped before they get here.
  const parts = [quota.scope, quota.label || quota.window].filter((part): part is string => Boolean(part));
  const percent = quotaPercent(quota);
  if (percent !== undefined) parts.push(formatPercent(percent));
  if (quota.used !== undefined && quota.limit !== undefined) {
    parts.push(`${formatCompactNumber(quota.used)} / ${formatCompactNumber(quota.limit)}`);
  } else if (quota.remaining !== undefined && quota.limit !== undefined) {
    parts.push(`${formatCompactNumber(quota.remaining)} remaining of ${formatCompactNumber(quota.limit)}`);
  }
  if (quota.resetAt) parts.push(`resets at ${formatQuotaResetAt(quota.resetAt, "long") || quota.resetAt}`);
  return parts.join(" - ");
}

export function quotaResetLabel(quota: LlmQuotaUsage): string | undefined {
  return quota.resetAt ? formatQuotaResetAt(quota.resetAt, "short") : undefined;
}

export function formatQuotaResetAt(value: string, length: "short" | "long"): string | undefined {
  const date = parseQuotaResetAt(value);
  if (!date) return undefined;

  /* The parsed `date` is passed on rather than the raw value: a quota reset
     may arrive as an epoch number, which only parseQuotaResetAt understands.
     The long form is read on its own — "quota resets at ..." — so it names its
     zone. The short form sits in a chip beside other local times and stays
     bare. */
  if (length === "long") {
    return formatZonedDateTime(date, undefined, undefined, { month: "short" });
  }

  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return formatInstant(date, undefined, {
    ...(sameDay ? {} : { month: "numeric", day: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function parseQuotaResetAt(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) {
    if (numeric <= 0) return null;
    const milliseconds = numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
    const date = new Date(milliseconds);
    return Number.isNaN(date.getTime()) || date.getTime() <= 0 ? null : date;
  }

  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) || date.getTime() <= 0 ? null : date;
}

export function formatPercent(value: number): string {
  const clamped = Math.max(0, Math.min(999, value));
  return `${clamped < 10 ? clamped.toFixed(1) : Math.round(clamped).toString()}%`;
}

export function optimisticDesktopUpdateInstallStatus(status: DesktopUpdateStatus | null): DesktopUpdateStatus | null {
  if (!status) return status;
  if (status.state === "available") {
    return {
      ...status,
      state: "downloading",
      message: "Downloading update.",
      updatedAt: new Date().toISOString(),
    };
  }
  if (status.state === "downloaded") {
    return {
      ...status,
      state: "installing",
      percent: 100,
      message: "Restarting xMatrix to install the downloaded update.",
      updatedAt: new Date().toISOString(),
    };
  }
  return status;
}

/* mirror of the hub's channelReplyPreview, for live local updates; a
   message quoting passages previews as what was written around them */
export function channelLastMessagePreviewFromEntry(
  entry: ChannelMessage
): ChannelSnapshot["lastMessage"] {
  const content = commentBodyForPreview(entry.body || "");
  const body = entry.recalledAt
    ? "Message recalled"
    : (withoutDiscussionHeads(content) || content).trim().replace(/\s+/g, " ");
  const bodyPreview = body
    ? body.length > 240
      ? `${body.slice(0, 237)}...`
      : body
    : entry.attachments && entry.attachments.length > 0
      ? "Attachment"
      : "";
  return {
    messageId: entry.messageId,
    from: entry.from,
    bodyPreview,
    sentAt: entry.sentAt,
    recalledAt: entry.recalledAt,
  };
}

export function parseConfigList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function agentPresetOrCustom(id: string | undefined | null): AgentPreset {
  return AGENT_PRESETS.find((preset) => preset.id === id) ||
    AGENT_PRESETS.find((preset) => preset.id === "custom") ||
    AGENT_PRESETS[0];
}

export function defaultAgentName(preset: AgentPreset): string {
  const runtimeLabel = sanitizeAgentNamePart(preset.id === "custom" ? preset.runtime || "agent" : preset.id);
  return runtimeLabel.slice(0, 64);
}

export function sanitizeAgentNamePart(value: string): string {
  const sanitized = value
    .trim()
    .replace(/[^a-zA-Z0-9._:-]+/g, "-")
    .replace(/^[^a-zA-Z0-9]+/, "")
    .replace(/-+/g, "-");
  return sanitized || "local";
}

export function metadataString(metadata: Record<string, unknown> | undefined, key: string): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

export function metadataBoolean(metadata: Record<string, unknown> | undefined, key: string): boolean | undefined {
  const value = metadata?.[key];
  return typeof value === "boolean" ? value : undefined;
}

export function attentionSummaryFromEvent(event: ObservabilityEvent): ChannelSnapshot["attention"] | undefined {
  const value = event.metadata?.attention;
  return isChannelAttentionSummary(value) ? value : undefined;
}

export function validChannelReadSequence(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

export function isChannelAttentionSummary(value: unknown): value is NonNullable<ChannelSnapshot["attention"]> {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.channelId === "string" &&
    typeof record.unreadAttentionCount === "number" &&
    Number.isFinite(record.unreadAttentionCount) &&
    typeof record.updatedAt === "string"
  );
}

export function releaseVersionStatus(
  version: string | undefined,
  latestVersion: string | undefined,
): "current" | "outdated" | "unknown" {
  if (!version || !latestVersion) return "unknown";
  const release = compareReleaseVersions(version, latestVersion);
  if (release !== 0) return release < 0 ? "outdated" : "current";
  // Betas of one release are ordered by their number: 2.2.1-beta.19 < 2.2.1-beta.20.
  return (betaNumber(version) ?? Infinity) < (betaNumber(latestVersion) ?? Infinity) ? "outdated" : "current";
}

function betaNumber(version: string): number | undefined {
  const match = /-[0-9A-Za-z-]*?\.?(\d+)$/u.exec(version.trim().split("+", 1)[0] ?? "");
  return match ? Number.parseInt(match[1]!, 10) : undefined;
}

export function formatVersion(version: string): string {
  return version.trim().startsWith("v") ? version.trim() : `v${version.trim()}`;
}

export function compareReleaseVersions(left: string, right: string): number {
  const leftParts = parseReleaseVersion(left);
  const rightParts = parseReleaseVersion(right);
  if (!leftParts || !rightParts) return 0;
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const delta = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function parseReleaseVersion(version: string): number[] | undefined {
  const authority = version.trim().replace(/^v/i, "").split(/[+-]/, 1)[0];
  const parts = authority.split(".").map((part) => Number.parseInt(part, 10));
  if (!parts.length || parts.some((part) => Number.isNaN(part))) return undefined;
  return parts;
}
