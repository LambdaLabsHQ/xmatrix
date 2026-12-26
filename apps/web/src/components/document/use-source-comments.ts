"use client";

import {
  CHANNEL_DOCUMENT_SEPARATOR, WEB_PROXY_ROUTES, pageReferenceSpans,
  type ChannelDocumentCommentView, type CrossSourceCommentSpan,
} from "@xmatrix/protocol";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { isChannelRevokedOrMissingError } from "@/components/dashboard/use-channel-catalog-paging";
import { subscribeSpaceLiveEvents } from "../voice/space-live-events";
import { applySavedComment, projectDocumentComments } from "./document-comments";
import type { InlineCommentCollection } from "../dashboard/reduction-request";
import type { TimelineItem } from "../dashboard/workspace-shell-message-model";
import { documentProjection } from "./document-projection";

type Threads = InlineCommentCollection<TimelineItem>;

type HighlightSpan = CrossSourceCommentSpan | (
  Pick<CrossSourceCommentSpan, "startBlockId" | "startCharOffset" | "endBlockId" | "endCharOffset" | "quote">
  & { source?: never; placement?: never }
);

function sourceRanges(root: HTMLElement, messages: ReadonlyMap<string, TimelineItem>, span: HighlightSpan): Range[] {
  if ('passage' in span && span.passage?.kind === "detached") return [];
  const { placement, source } = span;
  if (!source || source.kind === "flow") {
    const start = span.startBlockId;
    const end = span.endBlockId ?? start;
    if (!start || !end) return [];
    const selected: { id: string; body: string; from: number; to: number }[] = [];
    for (const [id, row] of messages) {
      if (!selected.length && id !== start) continue;
      if (row.recalledAt) continue;
      const from = id === start ? span.startCharOffset : 0;
      const to = id === end ? span.endCharOffset : row.body.length;
      if (from < 0 || to < from || to > row.body.length) return [];
      selected.push({ id, body: row.body, from, to });
      if (id === end) break;
    }
    if (selected.at(-1)?.id !== end || selected.map(s => s.body.slice(s.from, s.to)).join(CHANNEL_DOCUMENT_SEPARATOR) !== span.quote) return [];
    return selected.flatMap(({ id, body, from, to }) => {
      const node = root.querySelector<HTMLElement>(`[data-message-body="${CSS.escape(id)}"]`);
      return node ? documentProjection(node).flowRanges(body, from, to) : [];
    });
  }
  if (!placement) return [];
  const body = messages.get(placement.blockId)?.body;
  if (!body) return [];
  const refs = pageReferenceSpans(body).filter(item => item.pageId === source.pageId);
  const ref = refs.find(item => item.start === placement.tokenStart);
  const host = root.querySelector<HTMLElement>(`[data-message-body="${CSS.escape(placement.blockId)}"]`);
  if (!host || !ref) return [];
  const index = refs.filter(item => item.blockId === ref.blockId).indexOf(ref);
  const candidates = [...host.querySelectorAll<HTMLElement>("[data-document-source]")].filter(node =>
    node.dataset.documentSource === source.pageId && node.dataset.documentSpace === source.spaceId
    && (node.dataset.documentSection || null) === ref.blockId);
  const node = candidates[index];
  if (!node || Number(node.dataset.documentRevision) !== span.expectedRevision) return [];
  const start = Number(node.dataset.documentStart);
  if (!Number.isSafeInteger(start)) return [];
  const projection = documentProjection(node);
  const from = span.startCharOffset - start;
  const to = span.endCharOffset - start;
  if (from < 0 || to > projection.text.length || projection.text.slice(from, to) !== span.quote) return [];
  return projection.ranges(from, to);
}

function useSourceHighlights(
  root: HTMLElement | null, messages: ReadonlyMap<string, TimelineItem>, threads: Threads,
) {
  useLayoutEffect(() => {
    if (!root || !globalThis.CSS?.highlights || typeof Highlight === "undefined") return;
    // An ordinary multi-block selection has two Flow endpoints, without
    // sourceSpans. Paint every selected fragment but mount just one card.
    const spans: HighlightSpan[] = [];
    for (const thread of threads.threadById.values()) {
      const { blockId, startCharOffset, endBlockId, endCharOffset, quote, sourceSpans } = thread;
      if (sourceSpans) spans.push(...sourceSpans);
      else if (endBlockId && blockId !== endBlockId && startCharOffset !== undefined && endCharOffset !== undefined) {
        spans.push({ startBlockId: blockId, startCharOffset, endBlockId, endCharOffset, quote });
      }
    }
    if (!spans.length) return;
    const key = "flow-discussion";
    const highlight = CSS.highlights.get(key) ?? new Highlight();
    let painted: Range[] = [];
    let frame = 0;
    const clear = () => {
      for (const range of painted) highlight.delete(range);
      if (!highlight.size) CSS.highlights.delete(key);
    };
    const paint = () => {
      frame = 0;
      clear();
      painted = spans.flatMap(span => sourceRanges(root, messages, span));
      for (const range of painted) highlight.add(range);
      if (painted.length) CSS.highlights.set(key, highlight);
    };
    const observer = new MutationObserver(() => { frame ||= requestAnimationFrame(paint); });
    observer.observe(root, { childList: true, characterData: true, subtree: true, attributes: true,
      attributeFilter: ["data-document-revision", "data-document-source", "data-document-start"] });
    paint();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clear(); };
  }, [root, messages, threads]);
}

export function useSourceComments(
  channelId: string | undefined, token: string | null, messages: ReadonlyMap<string, TimelineItem>,
  base: Threads, root: HTMLElement | null, contentRevision?: number | null,
) {
  const readerLocale = useReaderLocale();
  const scope = useMemo(() => channelId && token ? { channelId, token } : null, [channelId, token]);
  const [snapshot, setSnapshot] = useState<{
    scope: typeof scope; generation: number; comments: readonly ChannelDocumentCommentView[];
  }>({ scope, generation: 0, comments: [] });
  if (snapshot.scope !== scope) setSnapshot({ scope, generation: 0, comments: [] });
  const { generation, comments } = snapshot;

  // Commit the Hub's returned thread in the same render that drops the sending
  // preview. Earlier list reads and receipts from a previous scope cannot replace it.
  const refreshSourceComments = useCallback((saved?: ChannelDocumentCommentView) => {
    setSnapshot(current => current.scope !== scope ? current : {
      scope, generation: current.generation + 1,
      comments: saved ? applySavedComment(current.comments, saved) : current.comments,
    });
  }, [scope]);

  useEffect(() => {
    if (!scope) return;
    const refresh = () => refreshSourceComments();
    const unsubscribe = subscribeSpaceLiveEvents(event => {
      if ((event.kind === "channel_document_comments_updated" && event.channelId === scope.channelId)
        || (event.kind === "resource_changed" && event.resource === "page_comments")) {
        refresh();
      }
    });
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [scope, refreshSourceComments]);

  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    const { signal } = controller;
    const replace = (list: ChannelDocumentCommentView[]) => {
      if (!signal.aborted) setSnapshot(current => current.scope === scope && current.generation === generation
        ? { ...current, comments: list } : current);
    };
    void xmatrixApiRequest<{ comments: ChannelDocumentCommentView[] }>({
      url: WEB_PROXY_ROUTES.channel_document_comments(scope.channelId), token: scope.token, signal,
    }).then(response => replace(Array.isArray(response.comments) ? response.comments : [])).catch((error) => {
      // Preserve previously rendered comments on transient network/5xx errors (`D3-F17`);
      // only clear on authoritative 401/403/404 denial/removal.
      if (isChannelRevokedOrMissingError(error)) replace([]);
    });
    return () => controller.abort();
  }, [scope, generation, contentRevision]);
  const inlineComments = useMemo(() => scope && snapshot.scope === scope
    ? projectDocumentComments(base, messages, comments, readerLocale) : base, [scope, snapshot.scope, base, messages, comments, readerLocale]);
  useSourceHighlights(root, messages, inlineComments);
  return { inlineComments, refreshSourceComments };
}
