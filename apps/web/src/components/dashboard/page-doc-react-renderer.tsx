"use client";

/**
 * Single-engine React renderer for Channel Read mode directly over
 * `@xmatrix/protocol`'s `pageSchema` JSON AST (`markdownToPageJson` -> `pageJsonToHast`).
 *
 * Read mode and Edit mode (`LiveBlockEditor`) parse Markdown through the exact
 * same parser (`parseMarkdown`), share the exact same 18-node / 5-mark
 * `pageSchema` structure, share the exact same single CSS typography contract
 * (`DOCUMENT_PROSE_CONTAINER_CLASS`), and portal/reuse the exact same React
 * attachment & external-image components — with ZERO `react-markdown` runtime.
 */
import { activatesDocumentLink, isEditableProseLink, startLinkSelection } from "../document/document-link";
import {
  Fragment,
  useEffect,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import {
  GITHUB_FILE_REFERENCE_SCHEME,
  gitHubFileUrl,
  loneMessageReference,
  parseChannelDocumentHash,
  parseGitHubFileReference,
  parseMathMarkdownSource,
} from "@xmatrix/protocol";
import {
  ArrowUpRight,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  FileCode2,
  FileText,
  Globe,
  Link2,
  MessageSquare,
  Quote,
  Terminal,
  Workflow,
  WrapText,
} from "lucide-react";
import { isExtensionInlinePopover, openWebPageLink } from "@/lib/extension-embed";
import { isShortCell } from "../pages/page-table-cells";
import { directMediaLink, isSafeMessageImageSrc, isSafeRichTextHref } from "./attachment-media-type";
import { codeLanguageLabel, useHighlightedCode } from "./code-highlight";
import { INLINE_COMMENT_SLOT_TAG, type SelectionHastNode } from "./collaborative-selection";
import { extractParagraphGitHubFiles, FlowGitHubFileEmbedList } from "./flow-github-file-embed";
import { FlowParagraphInlineEmbeds } from "./flow-inline-embeds";
import {
  CONNECTOR_EMBED_LINK_CLASS,
  CONNECTOR_EMBED_SCHEME,
  parseConnectorEmbedHref,
} from "./flow-inline-embeds-model";
import { parseChannelFile } from "@xmatrix/protocol";
import { DocumentFile, MessagePicture } from "./inline-pictures";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "./live-block-node-views";
import { MediaLink } from "./media-player";
import { MentionRichText, NonOperationalMentions, useMarkdownSourceBaseOffset } from "./mention-read-chip";
import { commentPassageAttribute } from "./mention-source-offsets";
import { MessageMarkdownImage } from "./message-markdown-image";
import { useMessageProgramExecution, useMessageProgramFlow } from "./message-program-flow";
import { NornTracedCodeBlock } from "./norn-traced-code-block";
import { summarizeTraceHeader } from "@/lib/norn-trace-lines";
import {
  attachmentPlaceFromSrc,
  PAGE_DOC_COLLABORATIVE_CURSOR_TAG,
  PAGE_DOC_DIFF_ELIDED_TAG,
} from "./page-doc-hast";
import { MessageReferenceChip, RequestReferenceBlock } from "./page-reference-chip";
import { partitionStreamingTextLeaf } from "./stream-reveal-chunks";
import { copyTextToClipboard } from "./workspace-shell-formatters";
import { codeBlockFoldKey, useDocumentBlockFoldStore } from "../document/block-fold-store";
import {
  CODE_BLOCK_CARD_BASE_CLASS,
  CODE_BLOCK_CARD_PROGRAM_RADIUS,
  CODE_BLOCK_CARD_STANDALONE_RADIUS,
  CODE_BLOCK_CODE_BASE_CLASS,
  CODE_BLOCK_CODE_UNWRAPPED_CLASS,
  CODE_BLOCK_CODE_WRAPPED_CLASS,
  CODE_BLOCK_COLLAPSED_WRAP_CLASS,
  CODE_BLOCK_COPY_BUTTON_CLASS,
  CODE_BLOCK_EXPAND_BUTTON_CLASS,
  CODE_BLOCK_FADE_CLASS,
  CODE_BLOCK_HEADER_CLASS,
  CODE_BLOCK_LANGUAGE_CLASS,
  CODE_BLOCK_LINE_COUNT_CLASS,
  CODE_BLOCK_MODE_BUTTON_CLASS,
  CODE_BLOCK_PRE_BASE_CLASS,
  CODE_BLOCK_PRE_PADDING_NORMAL,
  CODE_BLOCK_PRE_PADDING_TRACE,
  CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS,
  CODE_BLOCK_WRAP_BUTTON_BASE_CLASS,
  CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS,
  countCodeLines,
  LONG_CODE_LINE_THRESHOLD,
  shouldCollapseLongCode,
} from "../document/code-block-frame";
import { TaskPlanCard, type TaskPlanItemDescriptor } from "../document/task-plan-card";
import { MermaidDiagram } from "../document/mermaid-diagram";
import { isMermaidLanguage } from "../document/mermaid-renderer";
import { MathFormula } from "../document/math-formula";
import { copyQuote, QUOTE_COPY_CLASS, QUOTE_COPY_ICON, QUOTE_CHECK_ICON } from "../document/quote-copy";
import { DocumentCalloutCard, extractHastBlockquoteCallout } from "../document/callout-card";
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_ARROW_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS,
  extractAttributedQuoteFromHastPair,
  type AttributedQuoteSourceKind,
} from "../document/attributed-quote-model";
import { STREAM_CHUNK_CLASS, taskCheckboxClass } from "../document/task-card-classes";
import type { TaskStepState } from "../document/task-list-model";

export { PAGE_DOC_COLLABORATIVE_CURSOR_TAG };

export interface PageHastRenderOptions {
  readonly onOpenInternalAppLink?: (href: string) => boolean;
  readonly allowExternalMedia?: boolean;
  readonly renderCollaborativeCursor?: (cursorGroup?: string) => ReactNode;
  readonly renderInlineCommentSlot?: (rawIds: string | undefined, tableRowColSpan?: number) => ReactNode;
  /** Compact diff presentation mode for Memory cards (skips recursive inline embeds & task-plan chrome). */
  readonly diffMode?: boolean;
  /** True when rendering a whole-removed block so `<del>` avoids a nested pill background. */
  readonly wholeRemoved?: boolean;
  /** Renders an interactive elided-context button (`…`) for compacted unchanged stretches in diff mode. */
  readonly renderDiffElided?: (chars: number) => ReactNode;
  /** UTF-16 offset floor above which emerging streaming text renders with progressive opacity fade. */
  readonly streamFadeFloorOffset?: number;
}

const DIFF_INS_CLASS =
  "rounded-[3px] bg-[oklch(0.62_0.14_148/0.18)] px-[0.22em] py-[0.02em] text-[oklch(0.28_0.11_148)] dark:bg-[oklch(0.62_0.14_148/0.24)] dark:text-[oklch(0.86_0.11_148)] no-underline [box-decoration-break:clone] [-webkit-box-decoration-break:clone] [del+&]:ml-[0.2em]";
const DIFF_DEL_CLASS =
  "rounded-[3px] bg-[oklch(0.58_0.17_24/0.13)] px-[0.22em] py-[0.02em] text-[oklch(0.42_0.15_24)] dark:bg-[oklch(0.58_0.17_24/0.20)] dark:text-[oklch(0.78_0.13_24)] line-through decoration-[oklch(0.44_0.155_24/0.72)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";
const DIFF_WHOLE_REMOVED_DEL_CLASS =
  "line-through decoration-[oklch(0.44_0.155_24/0.65)] dark:decoration-[oklch(0.74_0.12_24/0.65)]";

const INTERACTIVE_TEXT_TRIGGER = /[@＠]|(?:^|\s)\/(?=[A-Za-z])|\b(?:page|channel|request):|(?:^|\s):(?:stop|reborn|handoff|interrupt)\b/iu;
const CODE_LANGUAGE_ICONS = { terminal: Terminal, data: Braces, diagram: Workflow, source: FileCode2 };
const ATTRIBUTED_QUOTE_ICONS: Record<AttributedQuoteSourceKind, typeof Globe> = {
  web: Globe,
  page: FileText,
  channel: MessageSquare,
  link: Link2,
};

type CommentPassageTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "li" | "div" | "th" | "td";

function useCommentPassageProps(node?: SelectionHastNode) {
  return commentPassageAttribute(node?.position, useMarkdownSourceBaseOffset());
}

function CommentPassage<T extends CommentPassageTag>({
  as,
  node,
  children,
  ...rest
}: {
  as: T;
  node?: SelectionHastNode;
  children?: ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, "children">) {
  const Tag = as as React.ElementType;
  return <Tag {...useCommentPassageProps(node)} {...rest}>{children}</Tag>;
}

function MarkdownCodeLanguage({ language }: { readonly language: string }) {
  const label = codeLanguageLabel(language);
  const Icon = CODE_LANGUAGE_ICONS[label.kind];
  return (
    <div className={CODE_BLOCK_LANGUAGE_CLASS}>
      <Icon aria-hidden className="size-3.5 shrink-0 opacity-80" />
      <span className="truncate">{language ? label.name : "Code"}</span>
    </div>
  );
}

function MarkdownCodeBlock({
  language,
  runBlockIndex,
  text,
  node,
}: {
  readonly language: string;
  readonly runBlockIndex: number | null;
  readonly text: string;
  readonly node: SelectionHastNode;
}) {
  const passageProps = useCommentPassageProps(node);
  const foldStore = useDocumentBlockFoldStore();
  const foldKey = codeBlockFoldKey(language, text);
  const [codeCopied, setCodeCopied] = useState(false);
  const [wrapped, setWrapped] = useState(() => Boolean(foldStore?.wrappedCodeBlocks.has(foldKey)));
  const [expanded, setExpanded] = useState(() => Boolean(foldStore?.expandedCodeBlocks.has(foldKey)));
  const [showMermaidSource, setShowMermaidSource] = useState(
    () => Boolean(foldStore?.sourceViewMermaidBlocks.has(foldKey)),
  );

  useEffect(() => {
    if (!codeCopied) return;
    const timeout = window.setTimeout(() => setCodeCopied(false), 1400);
    return () => window.clearTimeout(timeout);
  }, [codeCopied]);

  async function copyCodeBlock() {
    await copyTextToClipboard(text);
    setCodeCopied(true);
  }

  function toggleWrapped() {
    setWrapped((prev) => {
      const next = !prev;
      if (foldStore) {
        if (next) foldStore.wrappedCodeBlocks.add(foldKey);
        else foldStore.wrappedCodeBlocks.delete(foldKey);
      }
      return next;
    });
  }

  function toggleExpanded() {
    setExpanded((prev) => {
      const next = !prev;
      if (foldStore) {
        if (next) foldStore.expandedCodeBlocks.add(foldKey);
        else foldStore.expandedCodeBlocks.delete(foldKey);
      }
      return next;
    });
  }

  function toggleMermaidSource() {
    setShowMermaidSource((prev) => {
      const next = !prev;
      if (foldStore) {
        if (next) foldStore.sourceViewMermaidBlocks.add(foldKey);
        else foldStore.sourceViewMermaidBlocks.delete(foldKey);
      }
      return next;
    });
  }

  const highlighted = useHighlightedCode(text, language);
  const programExec = useMessageProgramExecution(language, runBlockIndex);
  const programFlow = useMessageProgramFlow(language, runBlockIndex);
  const hasTrace = Boolean(programExec?.program.trace?.length);
  const isMermaid = !hasTrace && isMermaidLanguage(language);
  const showDiagram = isMermaid && !showMermaidSource;
  const lineCount = countCodeLines(text);
  const isCollapsibleLong = !hasTrace && !showDiagram && lineCount > LONG_CODE_LINE_THRESHOLD;
  const isCollapsedLong = !showDiagram && shouldCollapseLongCode({
    lineCount,
    hasTrace,
    userExpanded: expanded,
    caretInside: false,
  });
  const traceStamp = hasTrace && programExec ? summarizeTraceHeader(programExec.program) : null;
  const stampClass = traceStamp?.tone === "failed"
    ? "border-destructive/25 bg-[color-mix(in_oklch,var(--destructive)_8%,var(--app-panel-paper,var(--background)))] text-destructive"
    : traceStamp?.tone === "waiting"
      ? "border-primary/25 bg-[color-mix(in_oklch,var(--primary)_9%,var(--app-panel-paper,var(--background)))] text-primary"
      : "border-foreground/[0.08] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_18%,var(--app-panel-paper,var(--background)))] text-muted-foreground";
  const codeBody = (
    <div className={isCollapsedLong ? CODE_BLOCK_COLLAPSED_WRAP_CLASS : undefined}>
      <pre
        className={`${CODE_BLOCK_PRE_BASE_CLASS} ${hasTrace ? CODE_BLOCK_PRE_PADDING_TRACE : CODE_BLOCK_PRE_PADDING_NORMAL}`}
        tabIndex={0}
      >
        {hasTrace && programExec ? (
          <NornTracedCodeBlock
            text={text}
            highlighted={highlighted}
            program={programExec.program}
            channelId={programExec.channelId}
            token={programExec.token}
            userId={programExec.userId}
            ownedNornCards={programExec.ownedNornCards}
            renderProgramText={programExec.render}
            onProgramMutated={programExec.onProgramMutated}
          />
        ) : highlighted === null ? (
          <code className={`${CODE_BLOCK_CODE_BASE_CLASS} ${wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS}`}>{text}</code>
        ) : (
          <code className={`${CODE_BLOCK_CODE_BASE_CLASS} ${wrapped ? CODE_BLOCK_CODE_WRAPPED_CLASS : CODE_BLOCK_CODE_UNWRAPPED_CLASS}`} dangerouslySetInnerHTML={{ __html: highlighted }} />
        )}
      </pre>
      {isCollapsedLong ? (
        <div aria-hidden="true" className={CODE_BLOCK_FADE_CLASS} />
      ) : null}
    </div>
  );
  return (
    <>
      <div
        {...passageProps}
        className={`${CODE_BLOCK_CARD_BASE_CLASS} ${programFlow ? CODE_BLOCK_CARD_PROGRAM_RADIUS : CODE_BLOCK_CARD_STANDALONE_RADIUS}`}
        data-language={language || undefined}
        data-mermaid={isMermaid ? "true" : undefined}
      >
        <div className={CODE_BLOCK_HEADER_CLASS}>
          <div className="flex min-w-0 items-center gap-2">
            <MarkdownCodeLanguage language={language} />
            {!hasTrace && !showDiagram && lineCount >= 12 ? (
              <span className={CODE_BLOCK_LINE_COUNT_CLASS}>
                {lineCount} lines
              </span>
            ) : null}
            {traceStamp && (
              <span
                data-testid="norn-trace-header-stamp"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-[1px] font-mono text-[10.5px] leading-4 select-none ${stampClass}`}
              >
                {traceStamp.tone === "waiting" ? (
                  <span className="size-1.5 rounded-full bg-primary animate-pulse motion-reduce:animate-none" aria-hidden="true" />
                ) : traceStamp.tone === "failed" ? (
                  <span aria-hidden="true">✗</span>
                ) : (
                  <span className="text-[oklch(0.45_0.1_145)] dark:text-[oklch(0.68_0.12_145)]" aria-hidden="true">✓</span>
                )}
                <span className="truncate">{traceStamp.label}</span>
              </span>
            )}
          </div>
          <div
            data-inline-edit-bypass="true"
            onClick={(event) => event.stopPropagation()}
            className="flex shrink-0 items-center gap-0.5"
          >
            {isMermaid ? (
              <button
                type="button"
                title={showMermaidSource ? "Show rendered diagram" : "View Mermaid source"}
                aria-label={showMermaidSource ? "Show rendered diagram" : "View Mermaid source"}
                aria-pressed={showMermaidSource}
                onClick={toggleMermaidSource}
                className={CODE_BLOCK_MODE_BUTTON_CLASS}
              >
                {showMermaidSource ? <Eye className="size-3.5" /> : <Code2 className="size-3.5" />}
                <span>{showMermaidSource ? "Diagram" : "Code"}</span>
              </button>
            ) : null}
            {!hasTrace && !showDiagram ? (
              <button
                type="button"
                title={wrapped ? "Disable line wrap" : "Wrap long lines"}
                aria-label={wrapped ? "Disable line wrap" : "Wrap long lines"}
                aria-pressed={wrapped}
                onClick={toggleWrapped}
                className={`${CODE_BLOCK_WRAP_BUTTON_BASE_CLASS} ${wrapped ? CODE_BLOCK_WRAP_BUTTON_ACTIVE_CLASS : CODE_BLOCK_WRAP_BUTTON_IDLE_CLASS}`}
              >
                <WrapText className="size-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              title={codeCopied ? "Copied" : "Copy code"}
              aria-label={codeCopied ? "Copied" : "Copy code"}
              onClick={() => void copyCodeBlock()}
              className={CODE_BLOCK_COPY_BUTTON_CLASS}
            >
              {codeCopied ? (
                <>
                  <Check className="size-3.5 text-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:text-[oklch(0.66_0.12_145)]" />
                  <span className="hidden sm:inline">Copied</span>
                </>
              ) : (
                <Copy className="size-3.5" />
              )}
            </button>
          </div>
        </div>
        {showDiagram ? (
          <MermaidDiagram source={text} fallbackCode={codeBody} />
        ) : (
          codeBody
        )}
        {isCollapsibleLong ? (
          <button
            type="button"
            data-inline-edit-bypass="true"
            onClick={(event) => {
              event.stopPropagation();
              toggleExpanded();
            }}
            className={CODE_BLOCK_EXPAND_BUTTON_CLASS}
          >
            <ChevronDown className={`size-3.5 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`} />
            <span>{expanded ? "Collapse code" : `Show all ${lineCount} lines`}</span>
          </button>
        ) : null}
      </div>
      {programFlow}
    </>
  );
}

function QuoteCopyButton() {
  return (
    <button
      type="button"
      data-inline-edit-bypass="true"
      className={QUOTE_COPY_CLASS}
      title="Copy quote"
      aria-label="Copy quote"
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation();
        void copyQuote(event.currentTarget);
      }}
    >
      <Copy className={QUOTE_COPY_ICON} />
      <Check className={QUOTE_CHECK_ICON} />
    </button>
  );
}

function extractHastTableTsv(node: SelectionHastNode): string {
  const rows: string[] = [];
  const walk = (n: SelectionHastNode) => {
    if (n.type !== "element") return;
    if (n.tagName === "tr") {
      const cells = (n.children ?? [])
        .filter((c) => c.type === "element" && (c.tagName === "th" || c.tagName === "td"))
        .map((c) => hastTextContent(c).replace(/\s+/gu, " ").trim());
      if (cells.length > 0) rows.push(cells.join("\t"));
      return;
    }
    for (const child of n.children ?? []) walk(child);
  };
  walk(node);
  return rows.join("\n");
}

function MarkdownTableBlock({
  node,
  children,
}: {
  readonly node: SelectionHastNode;
  readonly children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function copyTable() {
    const tsv = extractHastTableTsv(node);
    if (!tsv) return;
    await copyTextToClipboard(tsv);
    setCopied(true);
  }

  return (
    <div className="group/table relative mt-3 first:mt-0">
      <button
        type="button"
        data-inline-edit-bypass="true"
        title={copied ? "Copied table" : "Copy table"}
        aria-label={copied ? "Copied table" : "Copy table"}
        onClick={(event) => {
          event.stopPropagation();
          void copyTable();
        }}
        className="absolute top-1 right-1 z-10 inline-flex size-6 cursor-pointer items-center justify-center rounded-[5px]! bg-[color-mix(in_oklch,var(--app-panel-paper,var(--background))_88%,transparent)] text-muted-foreground opacity-0 transition hover:bg-foreground/[0.08] hover:text-foreground focus-visible:opacity-100 group-hover/table:opacity-100"
      >
        {copied ? (
          <Check className="size-3.5 text-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:text-[oklch(0.66_0.12_145)]" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
      <CommentPassage
        as="div"
        node={node}
        className={`${MESSAGE_TABLE_SCROLL_CLASS_NAME} mt-0!`}
        tabIndex={tableScrollWrapperTabIndex(false)}
      >
        <table className={MESSAGE_TABLE_CLASS_NAME}>
          {children}
        </table>
      </CommentPassage>
    </div>
  );
}

function hastTextContent(node: SelectionHastNode): string {
  if (node.type === "text") return node.value ?? "";
  if (!node.children?.length) return "";
  let out = "";
  for (const child of node.children) out += hastTextContent(child);
  return out;
}

function parseInlineStyle(raw: unknown): CSSProperties | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const style: Record<string, string> = {};
  for (const decl of raw.split(";")) {
    const colon = decl.indexOf(":");
    if (colon < 0) continue;
    const prop = decl.slice(0, colon).trim().replace(/-([a-z])/gu, (_m, c: string) => c.toUpperCase());
    const value = decl.slice(colon + 1).trim();
    if (prop && value) style[prop] = value;
  }
  return style as CSSProperties;
}

function toSpanDomProps(properties: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!properties) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined || value === null) continue;
    if (key === "className") {
      out.className = Array.isArray(value) ? value.join(" ") : String(value);
    } else if (key === "style") {
      out.style = parseInlineStyle(value);
    } else if (key === "title") {
      out.title = String(value);
    } else if (key.startsWith("data-")) {
      out[key] = String(value);
    } else if (key.startsWith("data") && key.length > 4) {
      const attr = `data${key.slice(4).replace(/[A-Z]/gu, (c) => `-${c.toLowerCase()}`)}`;
      out[attr] = String(value);
    }
  }
  return out;
}

function collectSelectionSpanDomProps(
  nodes: readonly SelectionHastNode[] | undefined,
): Record<string, unknown>[] {
  if (!nodes || nodes.length === 0) return [];
  const out: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  const visit = (list: readonly SelectionHastNode[] | undefined) => {
    if (!list) return;
    for (const child of list) {
      if (child.type !== "element") continue;
      if (child.tagName === "span") {
        const domProps = toSpanDomProps(child.properties);
        if ("data-collaborative-selection" in domProps) {
          const sig = `${domProps["data-comment-id"] ?? ""}:${domProps["data-selection-color"] ?? ""}:${domProps["data-selection-actor-id"] ?? ""}:${domProps["data-reading-selection"] ?? ""}:${domProps["data-coedit-trace"] ?? ""}`;
          if (!seen.has(sig)) {
            seen.add(sig);
            out.push(domProps);
          }
        }
      }
      visit(child.children);
    }
  };
  visit(nodes);
  return out;
}

function StreamingTextLeaf({
  text,
  localStart,
  localEnd,
  fadeFloorOffset,
  mentionsActive,
}: {
  readonly text: string;
  readonly localStart: number;
  readonly localEnd: number | undefined;
  readonly fadeFloorOffset: number;
  readonly mentionsActive: boolean;
}) {
  const baseOffset = useMarkdownSourceBaseOffset();
  const absStart = baseOffset + localStart;
  if (mentionsActive && INTERACTIVE_TEXT_TRIGGER.test(text)) {
    const sourcePosition = typeof localEnd === "number" ? { start: localStart, end: localEnd } : null;
    const mention = <MentionRichText text={text} sourcePosition={sourcePosition} />;
    return absStart + text.length > fadeFloorOffset
      ? <span className={STREAM_CHUNK_CLASS}>{mention}</span>
      : mention;
  }
  const { settledPrefix, fadingChunks } = partitionStreamingTextLeaf(text, absStart, fadeFloorOffset);
  if (fadingChunks.length === 0) return <>{settledPrefix}</>;
  return (
    <>
      {settledPrefix}
      {fadingChunks.map((chunk) => (
        <span key={chunk.start} className={STREAM_CHUNK_CLASS}>{chunk.text}</span>
      ))}
    </>
  );
}

function renderTextLeaf(
  node: SelectionHastNode,
  key: number,
  mentionsActive: boolean,
  options: PageHastRenderOptions,
): ReactNode {
  const text = node.value ?? "";
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof options.streamFadeFloorOffset === "number" && typeof start === "number" && text) {
    return (
      <StreamingTextLeaf
        key={key}
        text={text}
        localStart={start}
        localEnd={end}
        fadeFloorOffset={options.streamFadeFloorOffset}
        mentionsActive={mentionsActive}
      />
    );
  }
  if (!mentionsActive || !INTERACTIVE_TEXT_TRIGGER.test(text)) return text;
  const sourcePosition = typeof start === "number" && typeof end === "number" ? { start, end } : null;
  return <MentionRichText key={key} text={text} sourcePosition={sourcePosition} />;
}

function hastContainsFocusedAgentCursor(node: SelectionHastNode): boolean {
  if (node.type === "element" && node.tagName === PAGE_DOC_COLLABORATIVE_CURSOR_TAG) {
    const props = node.properties ?? {};
    return props["data-cursor-focused-agent"] === "true" || props.dataCursorFocusedAgent === "true";
  }
  if (!node.children?.length) return false;
  for (const child of node.children) {
    if (hastContainsFocusedAgentCursor(child)) return true;
  }
  return false;
}

function renderTaskListItem(
  node: SelectionHastNode,
  key: number,
  options: PageHastRenderOptions,
  checked: boolean,
  stepState: TaskStepState,
): ReactNode {
  const dataChecked = checked ? "true" : "false";
  const change = typeof node.properties?.dataChange === "string" ? node.properties.dataChange : undefined;
  return (
    <CommentPassage
      key={key}
      as="li"
      node={node}
      className="page-task"
      data-checked={dataChecked}
      data-step-state={stepState}
      data-change={change}
    >
      <input
        type="checkbox"
        checked={checked}
        readOnly
        tabIndex={-1}
        className={taskCheckboxClass(stepState)}
        data-task-checkbox={checked ? "checked" : "unchecked"}
        data-step-state={stepState}
      />
      <div>{renderHastChildren(node.children, options, true, true)}</div>
    </CommentPassage>
  );
}

function extractPlainHastText(node: SelectionHastNode): string {
  if (node.type === "text") return node.value ?? "";
  if (!("children" in node) || !node.children?.length) return "";
  return node.children.map(extractPlainHastText).join(" ");
}

function InlineCollapsibleQuote({
  preview,
  host,
  children,
}: {
  readonly preview: string;
  readonly host: string | null;
  readonly children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (expanded) {
    return (
      <div data-inline-collapsible-quote="expanded" className="my-1.5">
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="mb-1 inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-foreground/50 transition-colors hover:text-foreground"
        >
          <ChevronDown className="size-3.5" strokeWidth={2} aria-hidden="true" />
          <span>Hide quoted passage</span>
        </button>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-inline-collapsible-quote="collapsed"
      onClick={() => setExpanded(true)}
      title={preview}
      className="my-1.5 flex w-full cursor-pointer items-center gap-1.5 rounded-[10px] bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3 py-1.5 text-left text-[12.5px] leading-[1.4] text-foreground/70 transition-colors hover:text-foreground"
    >
      <ChevronRight className="size-3.5 shrink-0 text-foreground/45" strokeWidth={2} aria-hidden="true" />
      <Quote className="size-3 shrink-0 text-foreground/45" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{preview || "Quoted passage"}</span>
      {host ? <span className="shrink-0 text-[11.5px] text-foreground/45">{host}</span> : null}
    </button>
  );
}

function renderParagraphEmbeds(node: SelectionHastNode, options: PageHastRenderOptions): ReactNode {
  if (options.diffMode) return null;
  const paragraph = node.paragraphEnd === undefined ? node : node.paragraphEnd;
  if (!paragraph) return null;
  const files = extractParagraphGitHubFiles(paragraph);
  return (
    <>
      {files.length > 0 && <FlowGitHubFileEmbedList entries={files} />}
      <FlowParagraphInlineEmbeds node={paragraph} />
    </>
  );
}

function renderHastChildren(
  children: readonly SelectionHastNode[] | undefined,
  options: PageHastRenderOptions,
  mentionsActive: boolean,
  inListItem = false,
): ReactNode {
  if (!children || children.length === 0) return null;
  if (children.length === 1) {
    return renderHastNode(children[0]!, 0, options, mentionsActive, inListItem);
  }
  // Inside the on-page floating popover, the highlighted text is already visible on
  // the webpage right behind the card. Hide a single attributed quote when prose
  // accompanies it (full App & Side Panel still render every quote card in full),
  // and collapse multi-quote or quote-only blocks into a compact expandable 1-line pill.
  const inlinePopover = !options.diffMode && !inListItem && isExtensionInlinePopover();
  let inlineQuoteCount = 0;
  let inlineHasProse = false;
  if (inlinePopover) {
    for (let i = 0; i < children.length; i += 1) {
      const node = children[i]!;
      if (i + 1 < children.length && extractAttributedQuoteFromHastPair(node, children[i + 1], PAGE_DOC_COLLABORATIVE_CURSOR_TAG)) {
        inlineQuoteCount += 1;
        i += 1;
        continue;
      }
      if (extractPlainHastText(node).trim().length > 0) {
        inlineHasProse = true;
      }
    }
  }
  const rendered: ReactNode[] = [];
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    const attributed =
      !options.diffMode && index + 1 < children.length
        ? extractAttributedQuoteFromHastPair(child, children[index + 1], PAGE_DOC_COLLABORATIVE_CURSOR_TAG)
        : null;
    if (attributed) {
      const pNode = children[index + 1]!;
      const { source, linkNode, trailingCursorNodes } = attributed;
      if (inlinePopover && inlineQuoteCount === 1 && inlineHasProse) {
        if (trailingCursorNodes.length > 0) {
          rendered.push(
            <Fragment key={index}>
              {trailingCursorNodes.map((cursorNode, cursorIdx) =>
                renderHastNode(cursorNode, cursorIdx, options, false, inListItem),
              )}
            </Fragment>,
          );
        }
        index += 1;
        continue;
      }
      const SourceIcon = ATTRIBUTED_QUOTE_ICONS[source.kind];
      const onOpenInternalAppLink = options.onOpenInternalAppLink;
      const handleAttributionClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
        if (
          event.defaultPrevented
          || event.button !== 0
          || event.metaKey
          || event.ctrlKey
          || event.shiftKey
          || event.altKey
        ) {
          return;
        }
        if ((source.kind === "page" || source.kind === "channel") && onOpenInternalAppLink) {
          if (onOpenInternalAppLink(source.href)) {
            event.preventDefault();
          }
          return;
        }
        if (source.kind === "web") {
          openWebPageLink(event, source.href);
        }
      };
      const fullQuoteNode = (
        <Fragment key={index}>
          <blockquote
            data-attributed-quote="body"
            className={ATTRIBUTED_QUOTE_BODY_CLASS}
          >
            <QuoteCopyButton />
            <NonOperationalMentions>
              {renderHastChildren(child.children, options, true)}
            </NonOperationalMentions>
          </blockquote>
          <CommentPassage
            as="p"
            node={pNode}
            data-attributed-quote="source"
            data-attributed-quote-kind={source.kind}
            className={ATTRIBUTED_QUOTE_SOURCE_CLASS}
          >
            <a
              href={source.href}
              title={source.tooltip}
              target="_blank"
              rel="noreferrer"
              onClick={handleAttributionClick}
              className={ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS}
            >
              <SourceIcon aria-hidden="true" className={ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS} />
              <span className={ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS}>
                {renderHastChildren(linkNode.children, options, false)}
              </span>
              {source.kind === "web" ? (
                <span aria-hidden="true" className={ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS}>
                  {source.showHost && source.host ? (
                    <>
                      <span>·</span>
                      <span>{source.host}</span>
                    </>
                  ) : null}
                  <ArrowUpRight className={ATTRIBUTED_QUOTE_SOURCE_ARROW_CLASS} />
                </span>
              ) : null}
            </a>
            {trailingCursorNodes.length > 0
              ? trailingCursorNodes.map((cursorNode, cursorIdx) =>
                  renderHastNode(cursorNode, cursorIdx, options, false, inListItem),
                )
              : null}
          </CommentPassage>
          {renderParagraphEmbeds(pNode, options)}
        </Fragment>
      );
      if (inlinePopover) {
        const preview = extractPlainHastText(child).replace(/\s+/gu, " ").trim();
        rendered.push(
          <InlineCollapsibleQuote
            key={index}
            preview={preview}
            host={source.showHost && source.host ? source.host : null}
          >
            {fullQuoteNode}
          </InlineCollapsibleQuote>,
        );
      } else {
        rendered.push(fullQuoteNode);
      }
      index += 1;
      continue;
    }
    rendered.push(renderHastNode(child, index, options, mentionsActive, inListItem));
  }
  return rendered;
}

function renderHastNode(
  node: SelectionHastNode,
  key: number,
  options: PageHastRenderOptions,
  mentionsActive: boolean,
  inListItem = false,
): ReactNode {
  if (node.type === "text") {
    return renderTextLeaf(node, key, mentionsActive, options);
  }
  if (node.type === "root") {
    return <Fragment key={key}>{renderHastChildren(node.children, options, mentionsActive, inListItem)}</Fragment>;
  }
  if (node.type !== "element") return null;

  const props = node.properties ?? {};
  const allowExternalMedia = options.allowExternalMedia !== false;
  const change = typeof props.dataChange === "string" ? props.dataChange : undefined;

  switch (node.tagName) {
    case PAGE_DOC_COLLABORATIVE_CURSOR_TAG: {
      const rawGroup = typeof props["data-cursor-group"] === "string"
        ? props["data-cursor-group"]
        : typeof props.dataCursorGroup === "string"
          ? props.dataCursorGroup
          : undefined;
      return <Fragment key={key}>{options.renderCollaborativeCursor?.(rawGroup) ?? null}</Fragment>;
    }
    case INLINE_COMMENT_SLOT_TAG: {
      const rawIds = typeof props["data-comment-ids"] === "string"
        ? props["data-comment-ids"]
        : typeof props.dataCommentIds === "string"
          ? props.dataCommentIds
          : undefined;
      const rawColSpan = props["data-table-row-colspan"] ?? props.dataTableRowColspan;
      const parsedColSpan = typeof rawColSpan === "string" || typeof rawColSpan === "number"
        ? Number.parseInt(String(rawColSpan), 10)
        : Number.NaN;
      const tableRowColSpan = Number.isFinite(parsedColSpan) && parsedColSpan > 0 ? parsedColSpan : undefined;
      return (
        <Fragment key={key}>
          {options.renderInlineCommentSlot?.(rawIds, tableRowColSpan)}
          {node.paragraphEnd && renderParagraphEmbeds(node, options)}
        </Fragment>
      );
    }
    case PAGE_DOC_DIFF_ELIDED_TAG: {
      const chars = Number(props.dataElidedChars ?? props["data-elided-chars"] ?? 0);
      return <Fragment key={key}>{options.renderDiffElided?.(Number.isFinite(chars) ? chars : 0) ?? "…"}</Fragment>;
    }
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      return (
        <CommentPassage key={key} as={node.tagName} node={node} data-change={change}>
          {renderHastChildren(node.children, options, true)}
        </CommentPassage>
      );
    }
    case "hr":
      return <hr key={key} />;
    case "p": {
      if (props.dataPictureRow === "true") {
        return (
          <div key={key} className="message-picture-row flex flex-wrap gap-2 not-first:mt-2.5 [&+*]:mt-2.5">
            {renderHastChildren(node.children, options, false)}
          </div>
        );
      }
      // A delivery's "**Request** `request:<ref>`" line is the request itself: shown in full as paragraphs.
      const delivered = /^Request\s+(request:\S+)$/u.exec(hastTextContent(node).trim());
      const span = delivered && node.children?.length === 3 ? loneMessageReference(delivered[1]!) : undefined;
      if (!options.diffMode && span?.kind === "request") {
        return <RequestReferenceBlock key={key} requestRef={span.requestRef} />;
      }
      const splitGroup = typeof props.dataCommentSplitGroup === "string" ? props.dataCommentSplitGroup : undefined;
      const splitPart = typeof props.dataCommentSplitPart === "string" ? props.dataCommentSplitPart : undefined;
      const paragraph = (
        <CommentPassage
          key={key}
          as="p"
          node={node}
          data-change={change}
          {...(splitGroup ? { "data-comment-split-group": splitGroup } : {})}
          {...(splitPart ? { "data-comment-split-part": splitPart } : {})}
          className={splitPart === "cont" ? "mt-0! whitespace-pre-wrap" : undefined}
        >
          {renderHastChildren(node.children, options, true)}
        </CommentPassage>
      );
      if (options.diffMode) return paragraph;
      return (
        <Fragment key={key}>
          {paragraph}
          {renderParagraphEmbeds(node, options)}
        </Fragment>
      );
    }
    case "blockquote": {
      const callout = extractHastBlockquoteCallout(node);
      if (callout) {
        return (
          <DocumentCalloutCard key={key} kind={callout.kind} label={callout.label}>
            <NonOperationalMentions>{renderHastChildren(callout.bodyChildren, options, true)}</NonOperationalMentions>
          </DocumentCalloutCard>
        );
      }
      return (
        <blockquote key={key}>
          {!options.diffMode && <QuoteCopyButton />}
          <NonOperationalMentions>{renderHastChildren(node.children, options, true)}</NonOperationalMentions>
        </blockquote>
      );
    }
    case "ul": {
      const directItems = (node.children ?? []).filter(
        (child) => child.type === "element" && child.tagName === "li",
      );
      const isPureTaskList =
        !options.diffMode
        && directItems.length > 0
        && directItems.every(
          (child) =>
            child.properties?.dataChecked === "true" || child.properties?.dataChecked === "false",
        );
      if (isPureTaskList) {
        const items: TaskPlanItemDescriptor[] = directItems.map((child, index) => {
          const checked = child.properties?.dataChecked === "true";
          const previewText = hastTextContent(child).replace(/\s+/gu, " ").trim().slice(0, 140);
          return {
            checked,
            previewText,
            hasActiveCursor: hastContainsFocusedAgentCursor(child),
            render: (stepState) => renderTaskListItem(child, index, options, checked, stepState),
          };
        });
        return <TaskPlanCard key={key} nested={inListItem} items={items} />;
      }
      return <ul key={key}>{renderHastChildren(node.children, options, true, inListItem)}</ul>;
    }
    case "ol": {
      const start = typeof props.start === "number" ? props.start : undefined;
      return <ol key={key} start={start}>{renderHastChildren(node.children, options, true, inListItem)}</ol>;
    }
    case "li": {
      const dataChecked = typeof props.dataChecked === "string" ? props.dataChecked : undefined;
      if (dataChecked === "true" || dataChecked === "false") {
        const checked = dataChecked === "true";
        return renderTaskListItem(node, key, options, checked, checked ? "done" : "pending");
      }
      const children = renderHastChildren(node.children, options, true, true);
      return (
        <CommentPassage key={key} as="li" node={node} data-change={change}>
          <div>{children}</div>
        </CommentPassage>
      );
    }
    case "pre": {
      if (props.dataMarkdown === "") {
        const raw = hastTextContent(node);
        const math = parseMathMarkdownSource(raw, true);
        if (math) {
          return (
            <CommentPassage key={key} as="div" node={node} data-change={change}>
              <MathFormula tex={math.tex} displayMode raw={raw} />
            </CommentPassage>
          );
        }
        return <pre key={key} data-markdown="">{raw}</pre>;
      }
      const language = typeof props.dataLanguage === "string" ? props.dataLanguage : "";
      const rawRunIndex = typeof props.dataNornRunIndex === "string" ? props.dataNornRunIndex : "";
      const runBlockIndex = !options.diffMode && /^\d+$/u.test(rawRunIndex) ? Number(rawRunIndex) : null;
      const text = hastTextContent(node).replace(/\n$/u, "");
      return (
        <MarkdownCodeBlock
          key={key}
          language={language}
          runBlockIndex={runBlockIndex}
          text={text}
          node={node}
        />
      );
    }
    case "code": {
      const text = hastTextContent(node);
      const renderAtomicInline = (content: ReactNode): ReactNode => {
        const selectionWrappers = collectSelectionSpanDomProps(node.children);
        const atomic = (
          <span
            key={selectionWrappers.length === 0 ? key : undefined}
            data-hast-len={text.length}
            data-comment-raw-text={text}
            className="inline"
          >
            {content}
          </span>
        );
        if (selectionWrappers.length === 0) return atomic;
        let wrapped: ReactNode = atomic;
        for (let i = selectionWrappers.length - 1; i >= 0; i -= 1) {
          const domProps = selectionWrappers[i]!;
          wrapped = (
            <span key={i === 0 ? key : undefined} {...domProps}>
              {wrapped}
            </span>
          );
        }
        return wrapped;
      };
      if (props.dataMarkdown === "") {
        const math = parseMathMarkdownSource(text, false);
        if (math) {
          return renderAtomicInline(<MathFormula tex={math.tex} displayMode={false} raw={text} />);
        }
        return <code key={key} data-markdown="">{text}</code>;
      }
      const span = loneMessageReference(text);
      if (span) {
        return renderAtomicInline(<MessageReferenceChip span={span} />);
      }
      return <code key={key}>{renderHastChildren(node.children, options, false)}</code>;
    }
    case "table":
      return (
        <MarkdownTableBlock key={key} node={node}>
          {renderHastChildren(node.children, options, true)}
        </MarkdownTableBlock>
      );
    case "tbody":
      return <tbody key={key}>{renderHastChildren(node.children, options, true)}</tbody>;
    case "tr": {
      return <tr key={key} data-change={change}>{renderHastChildren(node.children, options, true)}</tr>;
    }
    case "th":
    case "td": {
      const align = typeof props.dataAlign === "string"
        ? (props.dataAlign as CSSProperties["textAlign"])
        : undefined;
      const shortCell = isShortCell(hastTextContent(node));
      return (
        <CommentPassage
          key={key}
          as={node.tagName}
          node={node}
          {...(node.tagName === "th" ? { scope: "col" } : {})}
          data-change={change}
          style={align ? { textAlign: align } : undefined}
          data-short-cell={shortCell ? "" : undefined}
        >
          {renderHastChildren(node.children, options, true)}
        </CommentPassage>
      );
    }
    case "a": {
      const href = typeof props.href === "string" ? props.href : "";
      const children = renderHastChildren(node.children, options, false);
      if (parseChannelFile(href)) return <DocumentFile key={key} src={href}>{children}</DocumentFile>;
      if (href.startsWith(GITHUB_FILE_REFERENCE_SCHEME)) {
        const reference = parseGitHubFileReference(href);
        if (reference) {
          return (
            <a
              key={key}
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
      if (props.dataStreamingLink === "pending") {
        // Match finalized `<a>` font weight (`font-medium`) and underline metrics so
        // closing `)` enables clickability with 0px width or line-wrap shift.
        return (
          <span
            key={key}
            data-streaming-link="pending"
            className="font-medium text-primary/75 underline decoration-dotted underline-offset-2"
          >
            {children}
          </span>
        );
      }
      if (href.startsWith(CONNECTOR_EMBED_SCHEME) && parseConnectorEmbedHref(href)) {
        return (
          <span
            key={key}
            data-connector-embed-ref={parseConnectorEmbedHref(href) ?? undefined}
            className={CONNECTOR_EMBED_LINK_CLASS}
          >
            {children}
          </span>
        );
      }
      const refSpan = loneMessageReference(href);
      if (refSpan && (refSpan.kind === "page" || refSpan.kind === "channel")) {
        const linkText = hastTextContent(node);
        const trimmedLabel = linkText.trim();
        const customLabel = trimmedLabel && trimmedLabel !== href.trim() ? trimmedLabel : undefined;
        return (
          <span
            key={key}
            data-hast-len={linkText.length}
            data-comment-raw-text={linkText}
            className="inline"
          >
            <MessageReferenceChip span={refSpan} customLabel={customLabel} />
          </span>
        );
      }
      const isDocumentHash = href.startsWith("#") && parseChannelDocumentHash(href) !== null;
      const safeHref = isDocumentHash || isSafeRichTextHref(href) ? href : undefined;
      if (!safeHref) return <Fragment key={key}>{children}</Fragment>;
      if (!isDocumentHash && allowExternalMedia && directMediaLink(safeHref)) {
        return <MediaLink key={key} href={safeHref}>{children}</MediaLink>;
      }
      const title = typeof props.title === "string" ? props.title : undefined;
      const onOpenInternalAppLink = options.onOpenInternalAppLink;
      const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (isEditableProseLink(event.currentTarget)) {
          if (!activatesDocumentLink(event.nativeEvent)) {
            // Cancel native navigation but bubble to the block's caret handler.
            event.preventDefault();
            return;
          }
          event.stopPropagation();
          if (!event.currentTarget.ownerDocument.getSelection()?.isCollapsed) {
            event.preventDefault();
            return;
          }
        } else if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        if (onOpenInternalAppLink?.(safeHref)) event.preventDefault();
      };
      return (
        <a
          key={key}
          href={safeHref}
          data-prose-link=""
          onPointerDown={(event) => {
            if (isEditableProseLink(event.currentTarget)) startLinkSelection(event.nativeEvent);
          }}
          className="[[data-coeditable-block]_&]:cursor-text [[data-coeditable-block]_&]:[-webkit-user-drag:none]"
          title={title}
          {...(isDocumentHash ? {} : { target: "_blank", rel: "noreferrer" })}
          onClick={handleClick}
        >
          {children}
        </a>
      );
    }
    case "img": {
      const src = typeof props.src === "string" ? props.src : "";
      const alt = typeof props.alt === "string" ? props.alt : "";
      if (options.diffMode) return <span key={key}>{alt || "Image"}</span>;
      const place = attachmentPlaceFromSrc(src);
      if (place !== null) {
        return <MessagePicture key={key} place={place} alt={alt} />;
      }
      if (!allowExternalMedia || !isSafeMessageImageSrc(src)) return null;
      return <MessageMarkdownImage key={key} src={src} alt={alt} />;
    }
    case "br":
      return <br key={key} />;
    case "strong":
      return <strong key={key}>{renderHastChildren(node.children, options, mentionsActive)}</strong>;
    case "em":
      return <em key={key}>{renderHastChildren(node.children, options, mentionsActive)}</em>;
    case "s":
      return (
        <s key={key}>
          <NonOperationalMentions>{renderHastChildren(node.children, options, mentionsActive)}</NonOperationalMentions>
        </s>
      );
    case "ins":
      return (
        <ins key={key} className={options.diffMode ? DIFF_INS_CLASS : undefined}>
          {renderHastChildren(node.children, options, mentionsActive)}
        </ins>
      );
    case "del":
      return (
        <del
          key={key}
          className={options.diffMode ? (options.wholeRemoved ? DIFF_WHOLE_REMOVED_DEL_CLASS : DIFF_DEL_CLASS) : undefined}
        >
          <NonOperationalMentions>{renderHastChildren(node.children, options, mentionsActive)}</NonOperationalMentions>
        </del>
      );
    case "span": {
      const domProps = toSpanDomProps(props);
      const isSelection = "data-collaborative-selection" in domProps;
      return (
        <span key={key} {...domProps}>
          {renderHastChildren(node.children, options, isSelection ? true : mentionsActive)}
        </span>
      );
    }
    default:
      return null;
  }
}

/** Renders a `SelectionHastNode` tree derived from `pageSchema` JSON into React nodes. */
export function renderPageHastToReact(
  root: SelectionHastNode,
  options: PageHastRenderOptions = {},
): ReactNode {
  return renderHastChildren(root.children, options, true);
}
