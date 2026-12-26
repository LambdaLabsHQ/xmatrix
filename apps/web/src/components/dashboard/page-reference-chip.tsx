"use client";

/**
 * Inline `page:<id>`, `channel:<id>` and `request:<ref>` references in messages
 * (pages-and-conversations.md §4.3): a chip with the page title (and section)
 * or the channel name, a hover preview of what it says now, and a click that
 * opens it. The header's page bookmarks are the same chip, listed under the
 * channel; this is it mid-sentence.
 */
import { currentPageDocumentQuery } from "@/lib/pages/page-document-query";
import { createContext, Fragment, memo, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, FileText, Hash, Lock } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { pageReferenceSnapshot } from "./page-reference-snapshot";
import { usePageReferenceSummary } from "./use-page-reference-summary";
import { refetchUnlessHumanPush } from "./workspace-resource-push";
import {
  messageReferenceSpans,
  pageBlocks,
  type ChannelReferenceSpan,
  type MessageReferenceSpan,
  type NornRequestView,
  type PageReferenceSpan,
  type RequestReferenceSpan,
} from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { preloadPageChunks } from "@/components/pages/page-tree-panel";
import { ContentSkeleton } from "@/components/dashboard/content-skeleton";
import { useAppPortalContainer } from "./app-portal-container";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import { channelLabel } from "./reference-complete";
import { replaceMarkdownBracketTargets } from "@xmatrix/core-mbt";
import { InlineRowPreview } from "./inline-row-preview";
import { referencePreview } from "./reference-preview";
import { requestSummary } from "./request-summary";
import type { PageEditOpening } from "./page-edit-cards";

export type PageReferenceScope = {
  /** A section citation may still become an inline window. */
  loadingMemoryTrail?: boolean;
  spaceId: string;
  token: string;
  /** `opening` names the message to go back to, when an edit card opens it. */
  onOpenPage: (pageId: string, blockId?: string | null, opening?: PageEditOpening) => void;
};

/** The first meaningful line of a section: what the page says about it now. */
export function pageStatusLine(page: PageDocument, blockId: string): string {
  const blocks = pageBlocks(page.body);
  const block = blocks.find((item) => item.id === blockId)
    ?? blocks.find((item) => /^status$/iu.test(item.title))
    ?? blocks[0];
  if (!block) return "";
  const lines = page.body.slice(block.start, block.end).split("\n")
    .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  return (lines[0] ?? "").replace(/^(?:[-*+]\s+|>\s*)/u, "").slice(0, 160);
}

const PageReferenceContext = createContext<PageReferenceScope | null>(null);

/** The Space's pages, as the timeline around a message reaches them; null outside one. */
export function usePageReferenceScope(): PageReferenceScope | null {
  return useContext(PageReferenceContext);
}

export function PageReferenceScopeProvider({
  scope,
  children,
}: {
  scope: PageReferenceScope | null;
  children: ReactNode;
}) {
  return <PageReferenceContext.Provider value={scope}>{children}</PageReferenceContext.Provider>;
}

/** Replace each `page:<id>` and `channel:<id>` in plain text with a live chip. */
export const PageReferenceRichText = memo(function PageReferenceRichText({ text }: { text: string }) {
  const spans = useMemo(() => messageReferenceSpans(text), [text]);
  if (!spans.length) return <>{text}</>;
  const pieces: ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      pieces.push(<Fragment key={`t-${cursor}`}>{text.slice(cursor, span.start)}</Fragment>);
    }
    pieces.push(
      <span
        key={`r-${span.start}`}
        data-hast-len={span.end - span.start}
        data-comment-raw-text={text.slice(span.start, span.end)}
        className="inline"
      >
        <MessageReferenceChip span={span} />
      </span>,
    );
    cursor = span.end;
  }
  if (cursor < text.length) pieces.push(<Fragment key="tail">{text.slice(cursor)}</Fragment>);
  return <>{pieces}</>;
});

export function MessageReferenceChip({
  span,
  customLabel,
}: {
  span: MessageReferenceSpan;
  customLabel?: string;
}) {
  return span.kind === "channel" ? <ChannelReferenceChip span={span} customLabel={customLabel} />
    : span.kind === "request" ? <RequestReferenceChip span={span} /> : <PageReferenceChip span={span} customLabel={customLabel} />;
}

export const PAGE_REFERENCE_CHIP_CLASS =
  "app-page-reference-chip inline py-0 px-[0.3em] border-0 rounded-[5px] align-baseline bg-[color-mix(in_oklab,var(--primary)_10%,transparent)] text-primary font-semibold leading-[inherit] whitespace-normal no-underline! cursor-pointer box-decoration-clone transition-colors duration-120 motion-reduce:transition-none hover:bg-[color-mix(in_oklab,var(--primary)_18%,transparent)] data-[popup-open]:bg-[color-mix(in_oklab,var(--primary)_18%,transparent)] focus-visible:bg-[color-mix(in_oklab,var(--primary)_18%,transparent)] focus-visible:outline-none";
export const PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS =
  `${PAGE_REFERENCE_CHIP_CLASS} app-page-reference-chip-unavailable bg-[color-mix(in_oklab,var(--muted-foreground)_12%,transparent)] text-muted-foreground cursor-default hover:bg-[color-mix(in_oklab,var(--muted-foreground)_12%,transparent)]`;
export const PAGE_REFERENCE_CHIP_ICON_CLASS =
  "app-page-reference-chip-icon inline-block size-[0.95em] mr-[0.2em] align-[-0.12em] [&_svg]:block [&_svg]:size-full";
export const PAGE_REFERENCE_CHIP_LABEL_CLASS =
  "app-page-reference-chip-label min-w-0 [overflow-wrap:anywhere]";

/**
 * Splits a short leading token from an inline chip label so the icon stays
 * glued to the start of the label instead of stranding alone at a line end
 * while long labels still wrap naturally across lines.
 */
export function splitChipLead(label: string): [string, string] | null {
  const match = /^([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,2}|[^\s]{1,12})/u.exec(label);
  if (!match) return null;
  return [match[1]!, label.slice(match[1]!.length)];
}

/** The chip and its hover preview, shared by page and channel references. */
export function ReferenceChip({ icon, label, title, badge, preview, ariaLabel, testId, data, onOpen, onWarm, action = null,
  className = PAGE_REFERENCE_CHIP_CLASS, popupClassName = "", requestPreview = false }: {
  icon: ReactNode;
  label: ReactNode;
  title: string;
  badge?: string | null;
  preview: ReactNode;
  ariaLabel: string;
  testId: "page-reference" | "channel-reference" | "conversation-page" | "request-reference";
  data: Record<`data-${string}`, string | undefined>;
  onOpen: () => void;
  /** Optional prewarm hook invoked on hover/focus/pointerdown ahead of click. */
  onWarm?: (immediate: boolean) => void;
  /** A control under the preview, such as unlinking a page from its conversation; it does not open the target. */
  action?: ReactNode;
  className?: string;
  /** Added to the preview's panel, for a reference whose preview is more than a status line. */
  popupClassName?: string;
  requestPreview?: boolean;
}) {
  const portal = useAppPortalContainer();
  const inlineLead = className === PAGE_REFERENCE_CHIP_CLASS && typeof label === "string"
    ? splitChipLead(label)
    : null;
  return (
    <Popover.Root>
      <Popover.Trigger
        ref={portal.triggerRef}
        openOnHover
        delay={220}
        closeDelay={160}
        nativeButton={false}
        render={<span />}
        className={className}
        data-testid={`${testId}-chip`}
        {...data}
        aria-label={ariaLabel}
        onPointerEnter={onWarm ? (event) => { if (event.pointerType !== "touch") onWarm(false); } : undefined}
        onFocus={onWarm ? () => onWarm(false) : undefined}
        onPointerDown={onWarm ? (event) => { if (event.pointerType !== "touch" && event.button === 0) onWarm(true); } : undefined}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onOpen();
        }}
      >
        {inlineLead ? (
          <>
            <span className="whitespace-nowrap">
              <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true">{icon}</span>
              <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>{inlineLead[0]}</span>
            </span>
            {inlineLead[1] ? <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>{inlineLead[1]}</span> : null}
          </>
        ) : (
          <>
            <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true">{icon}</span>
            <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>{label}</span>
          </>
        )}
      </Popover.Trigger>
      <Popover.Portal container={portal.container}>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="app-page-reference-positioner z-[80]"
        >
          <Popover.Popup
            render={<PaperPopover />}
            className={`app-page-reference-popup flex flex-col gap-1.5 border-0 px-3.5 py-3 text-[13px] leading-[1.55] [box-shadow:none] backdrop-blur-none cursor-pointer origin-[var(--transform-origin)] transition-[opacity,transform,background-color] duration-120 motion-reduce:transition-none hover:bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_43%,var(--app-panel-paper,oklch(0.976_0.005_85)))] data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.97] ${requestPreview ? "w-[min(460px,calc(100vw-24px))]" : "w-[min(320px,calc(100vw-24px))]"} ${popupClassName}`.trim()}
            data-testid={`${testId}-preview`}
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
          >
            <div className="app-page-reference-popup-title flex min-w-0 items-center gap-1.5 [&>svg]:size-3.5 [&>svg]:flex-none [&>svg]:text-[var(--app-panel-ink-muted,var(--muted-foreground))]">
              {icon}
              <Popover.Title className="m-0 min-w-0 truncate text-[13.5px] font-semibold leading-[1.35] text-[var(--app-panel-ink,var(--foreground))]">{title}</Popover.Title>
              {badge && <span className="app-page-reference-popup-rev ml-auto flex-none text-[11.5px] font-medium text-[var(--app-panel-ink-muted,var(--muted-foreground))] tabular-nums">{badge}</span>}
            </div>
            <Popover.Description className={`app-page-reference-popup-body m-0 [overflow-wrap:anywhere] ${requestPreview ? "block max-h-[min(52vh,420px)] overflow-y-auto overscroll-contain text-[13px] leading-[1.6] text-[var(--app-panel-ink,var(--foreground))] whitespace-pre-wrap" : "line-clamp-3 text-[12.5px] leading-[1.55] text-[var(--app-panel-ink-muted,var(--muted-foreground))] [&_strong]:font-semibold [&_strong]:text-[var(--app-panel-ink,var(--foreground))]"}`}>{preview}</Popover.Description>
            {action && (
              <div className="app-page-reference-popup-action mt-1.5 flex justify-end" onClick={(event) => event.stopPropagation()}>{action}</div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function UnavailableReference({ kind }: { kind: "page" | "channel" }) {
  return <span className={PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS}>
    <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true"><Lock /></span>
    <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>{kind === "page" ? "Page" : "Channel"}</span>
  </span>;
}

const ChannelReferenceChip = memo(function ChannelReferenceChip({
  span,
  customLabel,
}: {
  span: ChannelReferenceSpan;
  customLabel?: string;
}) {
  const catalog = useMessageReferenceCatalog();
  const channel = catalog?.channels.find((candidate) => candidate.id === span.channelId);
  const requestChannel = catalog?.requestChannel;
  useEffect(() => {
    if (!channel && requestChannel) requestChannel(span.channelId);
  }, [channel, requestChannel, span.channelId]);
  if (!catalog) return <UnavailableReference kind="channel" />;
  if (!channel) {
    if (catalog.channelResolutionState?.(span.channelId) === "resolving") {
      return (
        <span className={PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS}
          data-testid="channel-reference-chip" data-channel-id={span.channelId} data-resolving="true">
          <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true"><Hash /></span>
          <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>…</span>
        </span>
      );
    }
    // A channel this reader cannot see says so, and names nothing about it.
    return (
      <span className={PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS}
        data-testid="channel-reference-chip" data-channel-id={span.channelId}>
        <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true"><Lock /></span>
        <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>private channel</span>
      </span>
    );
  }
  const name = channelLabel(channel);
  const displayLabel = customLabel?.trim() || name;
  return (
    <ReferenceChip
      icon={<Hash aria-hidden="true" />}
      label={displayLabel}
      title={name}
      preview={channel.topic?.trim() || channel.summary?.trim() || "Open this channel"}
      ariaLabel={`Open channel ${name}`}
      testId="channel-reference"
      data={{ "data-channel-id": span.channelId }}
      onOpen={() => catalog.onOpenChannel(channel.id)}
    />
  );
});

const REQUEST_STATES = { open: "waiting for", answered: "answered by", refused: "declined by", broke: "could not be done by",
  no_reply: "not answered in time by", cancelled: "withdrawn from", revoked: "withdrawn from" } as const;

/**
 * A request a Norn program made, in place of its reference: what was asked,
 * of whom and how it stands. A reader who cannot read its conversation sees
 * only that it is a request.
 *
 * This is a reference inside a sentence. The chip says how the request starts;
 * a task is often a long paragraph, and the whole of it is read in the
 * preview, which scrolls. The delivery message's own request is not a chip:
 * it is RequestReferenceBlock.
 *
 * Its mark is a task sheet. A question mark in a circle read as "unknown" or
 * "something went wrong" beside a task that is simply under way.
 */
/** The request a reference names, for whoever can read its conversation; `unavailable` for anyone else. */
export function useNornRequest(requestRef: string) {
  const scope = useContext(PageReferenceContext);
  const { user } = useAuth();
  const paneActive = useAnimationActivity();
  const request = useQuery<NornRequestView>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "norn-request", [scope?.spaceId ?? "", requestRef]),
    enabled: Boolean(scope?.spaceId && scope.token && user?.id), retry: false,
    // An open request is read again so it says when it has been answered; an ended one does not change.
    staleTime: 15_000,
    refetchInterval: paneActive
      ? (query) => (query.state.data?.state === "open" ? refetchUnlessHumanPush(30_000) : false)
      : false,
    queryFn: ({ signal }) => pageApi.request(scope!.spaceId, requestRef, scope!.token, signal),
  });
  const found = request.data;
  return { found, unavailable: !scope || request.isError || (!found && !request.isLoading) };
}

function UnavailableRequest() {
  return (
    <span className={PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS} data-testid="request-reference-chip">
      <span className={PAGE_REFERENCE_CHIP_ICON_CLASS} aria-hidden="true"><Lock /></span>
      <span className={PAGE_REFERENCE_CHIP_LABEL_CLASS}>a request</span>
    </span>
  );
}

/**
 * The request a delivery message is about, in place of its "Request" line:
 * the whole of what was asked, as the paragraphs it was written in and in the
 * message's own body text, under a line saying whom it waits for or how it
 * ended. A task is something to read, so none of it is cut and none of it is
 * drawn as a chip.
 */
export const RequestReferenceBlock = memo(function RequestReferenceBlock({ requestRef }: { requestRef: string }) {
  const { found, unavailable } = useNornRequest(requestRef);
  if (unavailable) return <p className="app-request-block-unavailable m-0 mt-3"><strong>Request</strong> <UnavailableRequest /></p>;
  const paragraphs = found?.text.split(/\n\s*\n/u).map((paragraph) => paragraph.trim()).filter(Boolean) ?? [];
  return (
    <div
      className="app-request-block mt-3 flex max-w-[72ch] flex-col gap-[0.6em] border-l-2 border-border pl-3 [&>p]:m-0! [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:rounded-[4px] [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:bg-muted [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:px-[0.3em] [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:py-[0.05em] [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:font-mono [&_:is(.app-request-block-paragraph,.app-request-block-reply)_code]:text-[0.92em]"
      data-testid="request-reference-block"
      data-request-state={found?.state}
    >
      <p className="app-request-block-head flex items-center gap-1.5 text-[12px] leading-[18px] text-muted-foreground [&>strong]:font-semibold [&>strong]:text-foreground [&>svg]:size-[13px] [&>svg]:flex-none">
        <ClipboardList aria-hidden="true" />
        <strong>Request</strong>
        {found && <span>{REQUEST_STATES[found.state]} {found.holder}</span>}
      </p>
      {found ? paragraphs.map((paragraph, index) => <p key={index} className="app-request-block-paragraph leading-[1.65] whitespace-pre-wrap [overflow-wrap:anywhere]"><InlineRowPreview text={paragraph} /></p>)
        : <ContentSkeleton label="Loading request" lines={2} />}
      {found?.reply && <p className="app-request-block-reply border-t border-border pt-[0.6em] leading-[1.65] whitespace-pre-wrap [overflow-wrap:anywhere]"><strong>{found.holder}</strong> <InlineRowPreview text={found.reply} /></p>}
    </div>
  );
});

const RequestReferenceChip = memo(function RequestReferenceChip({ span }: { span: RequestReferenceSpan }) {
  const catalog = useMessageReferenceCatalog();
  const { found, unavailable } = useNornRequest(span.requestRef);
  if (unavailable) return <UnavailableRequest />;
  const asked = found ? requestSummary(referencePreview(found.text, catalog)) : "";
  const stands = found ? `${REQUEST_STATES[found.state]} ${found.holder}` : "";
  return (
    <ReferenceChip
      icon={<ClipboardList aria-hidden="true" />}
      label={found ? asked : "…"}
      title="Request"
      badge={found ? stands : null}
      preview={found ? <InlineRowPreview text={[found.text, found.reply ? `${found.holder}: ${found.reply}` : `It is ${stands}.`].join("\n\n")} />
        : <ContentSkeleton label="Loading request" lines={2} />}
      ariaLabel={`Open the request: ${asked}`}
      testId="request-reference"
      popupClassName="app-request-reference-popup"
      requestPreview
      data={{ "data-request-state": found?.state }}
      onOpen={() => { if (found) catalog?.onOpenChannel(found.channelId); }}
    />
  );
});

const MAX_PAGE_CHIP_TITLE_CHARS = 64;

/**
 * Turns raw Markdown titles (such as pages whose first line is an embedded image
 * `![image.png](xmatrix:page-media/<hash>.png)`) into a concise, single-concept
 * chip label so inline `page:` chips never spill raw URLs across multiple lines.
 */
export function sanitizePageChipTitle(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "Page";
  const withoutImages = replaceMarkdownBracketTargets(trimmed.replace(/^#{1,6}\s+/u, ""), {
    isImage: true,
    allowEmptyLabel: true,
    replace: (alt) => alt.trim() || "Image",
  });
  const cleaned = replaceMarkdownBracketTargets(withoutImages, {
    isImage: false,
    allowEmptyLabel: false,
    replace: (label) => label,
  })
    .replace(/\s+/gu, " ")
    .trim();
  if (!cleaned) return "Page";
  return cleaned.length > MAX_PAGE_CHIP_TITLE_CHARS
    ? `${cleaned.slice(0, MAX_PAGE_CHIP_TITLE_CHARS - 1).trimEnd()}…`
    : cleaned;
}

export const PageReferenceChip = memo(function PageReferenceChip({
  span,
  customLabel,
}: {
  span: PageReferenceSpan;
  customLabel?: string;
}) {
  const scope = useContext(PageReferenceContext);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const paneActive = useAnimationActivity();
  const documentSessionPool = useDocumentSessionPool();
  const [previewRequested, setPreviewRequested] = useState(false);
  const identity = { userId: user?.id ?? "anonymous" };
  const spaceId = scope?.spaceId ?? "";
  const bundled = usePageReferenceSummary(user?.id, spaceId, span.pageId);
  const documentQuery = currentPageDocumentQuery(identity, spaceId, span.pageId, scope?.token ?? "");
  const cached = queryClient.getQueryData<PageDocument>(documentQuery.queryKey);
  const hasCachedDocument = Boolean(pageReferenceSnapshot(cached, bundled).document);
  // Layout only requires title + section heading + revision. When a lightweight summary
  // was hydrated by the spatial region bundle, defer fetching full page prose until the
  // reader hovers/focuses the chip preview or opens the page.
  const enabled = Boolean(
    scope?.spaceId
    && scope.token
    && user?.id
    && (!bundled || previewRequested || hasCachedDocument),
  );
  const page = useQuery({
    ...documentQuery,
    enabled,
    staleTime: hasCachedDocument ? 15_000 : 0,
    refetchInterval: paneActive && enabled ? () => refetchUnlessHumanPush(30_000) : false,
    retry: false,
  });
  const { document: currentPage, summary } = pageReferenceSnapshot(page.data, bundled);
  const title = sanitizePageChipTitle(currentPage?.title ?? summary?.title);
  const section = useMemo(() => {
    if (!span.blockId) return null;
    const summaryTitle = summary?.sections?.[span.blockId];
    if (!previewRequested && summaryTitle) {
      return { title: summaryTitle, body: "" };
    }
    if (currentPage) {
      const block = pageBlocks(currentPage.body).find((candidate) => candidate.id === span.blockId);
      return {
        title: block?.title.trim() || summaryTitle || "Section",
        body: previewRequested && block
          ? currentPage.body.slice(block.start, block.end).split("\n").slice(1).join(" ").replace(/\s+/gu, " ").trim()
          : "",
      };
    }
    return {
      title: summaryTitle || "Section",
      body: "",
    };
  }, [currentPage, previewRequested, span.blockId, summary?.sections]);
  const preview = !previewRequested ? "" : section ? section.body : currentPage ? pageStatusLine(currentPage, "") : "";
  const revisionLabel = span.revision != null
    ? `r${span.revision}`
    : currentPage
      ? `r${currentPage.headRevision}`
      : summary
        ? `r${summary.headRevision}`
        : null;
  const heading = section ? `${title} › ${section.title}` : title;
  const trimmedCustomLabel = customLabel?.trim() || "";
  const label = trimmedCustomLabel || (revisionLabel ? `${heading} · ${revisionLabel}` : heading);
  const labelLoading = !trimmedCustomLabel && !currentPage && !summary && page.isLoading;

  if (!scope) return <UnavailableReference kind="page" />;

  return (
    <ReferenceChip
      icon={<FileText aria-hidden="true" />}
      label={labelLoading ? "…" : label}
      title={heading}
      badge={revisionLabel}
      preview={page.isError
        ? "This page could not be loaded."
        : preview ? <InlineRowPreview text={preview} /> : (page.isLoading || (!currentPage && Boolean(summary))
          ? <ContentSkeleton label="Loading page" lines={3} />
          : "Open this page")}
      ariaLabel={`Open page ${heading}`}
      testId="page-reference"
      data={{
        "data-page-id": span.pageId,
        "data-block-id": span.blockId ?? undefined,
        "data-flow-layout-pending": labelLoading || (span.blockId && scope.loadingMemoryTrail) ? "true" : undefined,
      }}
      onWarm={(immediate) => {
        if (!previewRequested) setPreviewRequested(true);
        preloadPageChunks();
        documentSessionPool?.prewarmDocument(span.pageId, immediate ? { immediate: true } : undefined);
        documentSessionPool?.pool.warmParsedDoc(currentPage?.body);
      }}
      onOpen={() => {
        if (!previewRequested) setPreviewRequested(true);
        preloadPageChunks();
        documentSessionPool?.prewarmDocument(span.pageId, { immediate: true });
        documentSessionPool?.pool.warmParsedDoc(currentPage?.body);
        scope.onOpenPage(span.pageId, span.blockId);
      }}
    />
  );
});
