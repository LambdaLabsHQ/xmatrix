"use client";

import { useMemo, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { readBundledPageEdits } from "./channel-open-bundle-cache";
import { ArrowUpRight, ChevronDown, FileText } from "lucide-react";
import { memoryTransclusionRenderMode } from "@xmatrix/core-mbt";
import { WEB_PROXY_ROUTES, HUB_ROUTES, pageEditGlimpses, type PageEditGlimpse, type PageEditSegment, type PageMessageEdit } from "@xmatrix/protocol";
import { useAuth } from "@/lib/auth-context";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageApi } from "@/lib/pages/page-client";
import { MemoryLiveBlockWindow, useMemoryTransclusionDepth } from "./memory-live-block-window";
import { extractEditedMemorySlices, MAX_VISIBLE_EDIT_SLICES } from "./memory-slice-model";
import { usePageReferenceScope } from "./page-reference-chip";
import { heldPageMessageEdits } from "./page-message-edits-hold";

/** Where a page opened from a message's edit card: the message to go back to. */
export interface PageEditOpening { from: { channelId: string; messageId: string } }

const NO_EDITS = new Map<string, readonly PageMessageEdit[]>();
/** How many changed lines a folded card previews, each on one line. */
const PREVIEW = 2;

/**
 * What the Agent messages on screen changed on pages, by message. Each is read once for the messages shown: a
 * message is sent after the edits it follows, so a new message is a new question and nothing needs to poll.
 */
export function useMessagePageEdits(channelId: string | null, token: string | null,
  messageIds: readonly string[]): ReadonlyMap<string, readonly PageMessageEdit[]> {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const bundled = readBundledPageEdits(queryClient, user?.id, channelId, messageIds);
  const query = useQuery<{ edits?: PageMessageEdit[] }>({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-message-edits",
      [channelId ?? "", ...messageIds]),
    enabled: Boolean(channelId && token && messageIds.length),
    retry: false,
    staleTime: 60_000,
    ...(bundled ? { initialData: bundled, initialDataUpdatedAt: Date.now() } : {}),
    placeholderData: (previous) => heldPageMessageEdits(previous, messageIds),
    queryFn: ({ signal }) => {
      const freshBundled = readBundledPageEdits(queryClient, user?.id, channelId, messageIds);
      if (freshBundled) return freshBundled;
      return xmatrixHubRead<{ edits?: PageMessageEdit[] }>({ method: "POST",
        hubPath: HUB_ROUTES.channel_page_edits(channelId!), webUrl: WEB_PROXY_ROUTES.channel_page_edits(channelId!),
        body: { messageIds }, token: token!, signal });
    },
  });
  return useMemo(() => {
    if (!query.data?.edits?.length) return NO_EDITS;
    const byMessage = new Map<string, PageMessageEdit[]>();
    for (const edit of query.data.edits) byMessage.set(edit.messageId, [...byMessage.get(edit.messageId) ?? [], edit]);
    return byMessage;
  }, [query.data]);
}

/** The revisions an edit holds as runs that each follow on from the last: one diff per run. */
function editRuns(edit: PageMessageEdit): Array<{ from: number; to: number }> {
  const runs: Array<{ from: number; to: number }> = [];
  for (const { revision, basedOnRevision } of edit.revisions) {
    const base = basedOnRevision ?? revision - 1;
    const last = runs.at(-1);
    if (last && last.to === base) last.to = revision;
    else runs.push({ from: base, to: revision });
  }
  return runs;
}

/** The words before a line's first change that a one-line preview keeps, so the change itself stays in view. */
const LEAD = 28;

/** A changed line cut to its change: a long unchanged start keeps only the words just before what changed. */
function clippedSegments(glimpse: PageEditGlimpse): PageEditSegment[] {
  const [first, ...rest] = glimpse.segments;
  if (!first || first.change || first.text.length <= LEAD || !rest.length) return glimpse.segments;
  const tail = first.text.slice(-LEAD);
  const word = tail.search(/\s/u);
  return [{ text: `…${word > 0 ? tail.slice(word) : tail}` }, ...rest];
}

const PAGE_EDIT_LINE_CLASS =
  "app-page-edit-line relative mb-1 pl-[11px] text-[13.5px] leading-[1.55] [overflow-wrap:anywhere] " +
  "before:content-[''] before:absolute before:left-0 before:top-[0.3em] before:bottom-[0.3em] before:w-[3px] before:rounded-[3px] " +
  "before:bg-[var(--m-ink-attention,var(--accent))] data-[kind=removed]:before:bg-[color-mix(in_oklab,var(--foreground)_22%,transparent)] " +
  "data-[clipped]:truncate";

function Segments({ segments }: { segments: readonly PageEditSegment[] }) {
  return segments.map((segment, at) => segment.change === "added"
    ? <ins key={at} className="underline decoration-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_85%,transparent)] decoration-[1.5px] underline-offset-[0.24em] [text-decoration-skip-ink:none] [del+&]:ml-[0.25em]">{segment.text}</ins>
    : segment.change === "removed" ? <del key={at} className="text-[var(--m-ink-secondary,var(--muted-foreground))] line-through">{segment.text}</del> : <span key={at}>{segment.text}</span>);
}

/**
 * The pages an Agent's message changed, drawn with it as a tool call's result is: one folded card per page. Folded,
 * it names the page and the sections changed, counts the lines added and taken out, and previews two changes each
 * on one line, cut to where the words changed, leading with what the page says now. Unfolded, it lists every change
 * by section, new words underlined and words taken out struck through, as History marks what a version changed.
 * Open shows the page as it is now, at that change.
 */
export function PageEditCards({ edits, channelId, messageId }: {
  edits: readonly PageMessageEdit[]; channelId: string; messageId: string;
}) {
  const scope = usePageReferenceScope();
  if (!scope) return null;
  return (
    <div className="app-page-edits mt-1.5 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2">
      {edits.map((edit) => (
        <PageEditCard key={edit.pageId} edit={edit} channelId={channelId} spaceId={scope.spaceId} token={scope.token}
          onOpen={(blockId) => scope.onOpenPage(edit.pageId, blockId, { from: { channelId, messageId } })} />
      ))}
    </div>
  );
}

function PageEditCard({ edit, channelId, spaceId, token, onOpen }: {
  edit: PageMessageEdit; channelId: string; spaceId: string; token: string; onOpen: (blockId: string | null) => void;
}) {
  const { user } = useAuth();
  const depth = useMemoryTransclusionDepth();
  const [open, setOpen] = useState(false);
  // Embed focused live Memory slice(s) inline by default for the exact sections changed
  // so readers immediately see and edit only the affected range right inside the Flow.
  const [liveWindowOpen, setLiveWindowOpen] = useState(true);
  const [showAllSlices, setShowAllSlices] = useState(false);
  const runs = useMemo(() => editRuns(edit), [edit]);
  const revisions = useMemo(() => [...new Set(runs.flatMap(({ from, to }) => [from, to]))], [runs]);
  const read = useQueries({
    queries: revisions.map((revision) => ({
      // Shared with the conversation's page cards: cache the complete document, and derive its body below.
      queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "page-document-revision",
        [spaceId, edit.pageId, revision]),
      enabled: revision > 0, staleTime: Infinity, retry: false,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        pageApi.read(spaceId, edit.pageId, token, revision, signal).then((result) => result.page),
    })),
    combine: (results) => ({ bodies: results.map((result) => result.data?.body), failed: results.some((result) => result.isError) }),
  });
  const { failed } = read;
  const glimpses = useMemo<PageEditGlimpse[] | null>(() => {
    // Before the first revision a page was empty.
    const body = (revision: number) => revision > 0 ? read.bodies[revisions.indexOf(revision)] : "";
    if (runs.some(({ from, to }) => body(from) === undefined || body(to) === undefined)) return null;
    return runs.flatMap(({ from, to }) => pageEditGlimpses(body(from)!, body(to)!));
  }, [read.bodies, revisions, runs]);
  const editedSlices = useMemo(
    () => (glimpses?.length ? extractEditedMemorySlices(glimpses) : []),
    [glimpses],
  );
  // A page the reader cannot open, or an edit that changed only how the text is written, says nothing. Until
  // its revisions are read the card is not drawn either, so it never shows and then takes itself back.
  if (failed || !glimpses?.length) return null;
  const sections = [...new Set(glimpses.map((glimpse) => glimpse.section))];
  const named = sections.filter(Boolean);
  // A rewritten line counts as one line taken out and one added, as a code diff counts it.
  const added = glimpses.filter((glimpse) => glimpse.kind !== "removed").length;
  const removed = glimpses.filter((glimpse) => glimpse.kind !== "added").length;
  // The preview leads with what the page says now; lines only taken out come after, in page order.
  const preview = [...glimpses.filter((glimpse) => glimpse.kind !== "removed"),
    ...glimpses.filter((glimpse) => glimpse.kind === "removed")].slice(0, PREVIEW);
  const body = `page-edit-${edit.messageId}-${edit.pageId}`;
  const btnFocus = "cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 focus-visible:rounded-[6px]";
  const canShowLiveWindow = memoryTransclusionRenderMode({
    depth,
    isSameContainer: channelId === edit.pageId,
    canReadHome: true,
  }) === "live_window";
  const primaryBlockId = editedSlices[0]?.blockId || null;
  const visibleSlices = showAllSlices ? editedSlices : editedSlices.slice(0, MAX_VISIBLE_EDIT_SLICES);
  const hiddenSliceCount = Math.max(0, editedSlices.length - visibleSlices.length);
  return (
    <div className="app-page-edit rounded-[10px] bg-[color-mix(in_oklab,var(--foreground)_4.5%,transparent)] px-3 pt-2 pb-1.5" data-testid="page-edit-card" data-open={open || undefined}>
      <button type="button" className={`app-page-edit-head flex w-full min-w-0 items-center gap-[7px] p-0 text-left text-[14px] leading-[1.4] ${btnFocus}`} aria-expanded={open} aria-controls={body}
        onClick={() => setOpen((was) => !was)}>
        <FileText aria-hidden="true" className="app-page-edit-icon size-[15px] flex-none opacity-70" />
        <span data-testid="page-edit-memory-badge" className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Memory ·</span>
        <span className="app-page-edit-title max-w-[60%] flex-none truncate font-[650]">{edit.title}</span>
        {named.length > 0 && <span className="app-page-edit-sections min-w-0 truncate text-[12.5px] text-muted-foreground">› {named.join(" · ")}</span>}
        <span className="app-page-edit-stat ml-auto inline-flex flex-none gap-1.5 text-[12.5px] font-semibold tabular-nums" aria-label={`${added} lines added, ${removed} taken out`}>
          {added > 0 && <span data-kind="added" className="text-[var(--m-ink-attention,var(--accent))]">+{added}</span>}
          {removed > 0 && <span data-kind="removed" className="text-muted-foreground">−{removed}</span>}
        </span>
        <ChevronDown aria-hidden="true" className={`app-page-edit-chevron size-3.5 flex-none opacity-55 transition-transform duration-160${open ? " rotate-180" : ""}`} />
      </button>
      <div id={body} className="app-page-edit-body mt-1.5">
        {open ? sections.map((section) => (
          <section key={section} className="app-page-edit-section">
            {named.length > 1 && section && <p className="app-page-edit-where mt-1.5 mb-0.5 text-[12px] leading-[1.4] text-muted-foreground">{section}</p>}
            {glimpses.filter((glimpse) => glimpse.section === section).map((glimpse, index) => (
              <p key={index} className={PAGE_EDIT_LINE_CLASS} data-kind={glimpse.kind}><Segments segments={glimpse.segments} /></p>
            ))}
          </section>
        )) : preview.map((glimpse, index) => (
          <p key={index} className={PAGE_EDIT_LINE_CLASS} data-kind={glimpse.kind} data-clipped="">
            <Segments segments={clippedSegments(glimpse)} />
          </p>
        ))}
        <p className="app-page-edit-foot mt-0.5 flex items-center justify-between text-[12.5px]">
          {!open && glimpses.length > PREVIEW
            ? <button type="button" className={`app-page-edit-more p-0 text-muted-foreground hover:text-foreground ${btnFocus}`} onClick={() => setOpen(true)}>{glimpses.length - PREVIEW} more</button>
            : <span />}
          <span className="inline-flex items-center gap-3">
            {canShowLiveWindow && editedSlices.length > 0 && (
              <button
                type="button"
                data-testid="page-edit-live-window-toggle"
                aria-expanded={liveWindowOpen}
                className={`p-0 text-muted-foreground hover:text-foreground ${btnFocus}`}
                onClick={() => setLiveWindowOpen((was) => !was)}
              >
                {liveWindowOpen ? "Hide live" : "Edit live"}
              </button>
            )}
            <button type="button" className={`app-page-edit-open inline-flex items-center gap-[3px] p-0 font-semibold text-foreground hover:underline hover:underline-offset-[0.2em] ${btnFocus}`} onClick={() => onOpen(primaryBlockId)}>
              Open page <ArrowUpRight aria-hidden="true" className="size-[13px]" />
            </button>
          </span>
        </p>
        {liveWindowOpen && canShowLiveWindow && visibleSlices.length > 0 && (
          <div data-testid="page-edit-memory-slices" className="mt-1.5 flex flex-col gap-1.5">
            {visibleSlices.map((target) => (
              <MemoryLiveBlockWindow
                key={target.blockId || "__preamble__"}
                spaceId={spaceId}
                hostContainerId={channelId}
                pageId={edit.pageId}
                pageTitle={edit.title}
                blockId={target.blockId}
                sectionTitle={target.sectionTitle}
                focusTexts={target.focusTexts}
                allowPreamble={target.blockId === ""}
                skipEmptyBody={!target.hasNonRemoval}
                hideWhenUnavailable
                embeddedInEditCard
                collapsible
                token={token}
                onOpenPage={(_targetPageId, targetBlockId) => onOpen(targetBlockId ?? null)}
              />
            ))}
            {hiddenSliceCount > 0 && (
              <button
                type="button"
                data-testid="page-edit-more-slices"
                onClick={() => setShowAllSlices(true)}
                className={`self-start px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:text-foreground ${btnFocus}`}
              >
                +{hiddenSliceCount} more edited {hiddenSliceCount === 1 ? "section" : "sections"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
