"use client";

import {
  WEB_PROXY_ROUTES, pageReferenceSpans,
  type ChannelDocumentCommentView, type CrossSourceCommentSpan,
} from "@xmatrix/protocol";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { subscribeSpaceLiveEvents } from "../voice/space-live-events";
import { projectDocumentComments } from "./document-comments";
import type { InlineCommentCollection } from "../dashboard/reduction-request";
import type { TimelineItem } from "../dashboard/workspace-shell-message-model";
import { documentProjection } from "./document-projection";

type Threads = InlineCommentCollection<TimelineItem>;

function sourceRanges(root: HTMLElement, messages: ReadonlyMap<string, TimelineItem>, span: CrossSourceCommentSpan): Range[] {
  const { placement, source } = span;
  if (source.kind === "flow") {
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
    if (selected.at(-1)?.id !== end || selected.map(s => s.body.slice(s.from, s.to)).join("\n\n") !== span.quote) return [];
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
  ref: RefObject<HTMLElement | null>, messages: ReadonlyMap<string, TimelineItem>, threads: Threads,
) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !globalThis.CSS?.highlights || typeof Highlight === "undefined") return;
    const spans = [...threads.threadById.values()].flatMap(thread => thread.sourceSpans ?? []);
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
  }, [ref, messages, threads]);
}

export function useSourceComments(
  channelId: string | undefined, token: string | null, messages: ReadonlyMap<string, TimelineItem>,
  base: Threads, ref: RefObject<HTMLElement | null>, contentRevision?: number | null,
) {
  const [generation, setGeneration] = useState(0);
  const refreshSourceComments = useCallback(() => setGeneration(n => n + 1), []);
  const scope = useMemo(() => channelId && token ? { channelId, token } : null, [channelId, token]);
  useEffect(() => {
    if (!scope) return;
    const unsubscribe = subscribeSpaceLiveEvents(event => {
      if (event.kind === "channel_document_comments_updated" && event.channelId === scope.channelId) {
        refreshSourceComments();
      }
    });
    window.addEventListener("focus", refreshSourceComments);
    window.addEventListener("online", refreshSourceComments);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refreshSourceComments);
      window.removeEventListener("online", refreshSourceComments);
    };
  }, [scope, refreshSourceComments]);
  const [result, setResult] = useState<{ scope: typeof scope; comments: ChannelDocumentCommentView[] }>();
  useEffect(() => {
    if (!scope) { setResult(undefined); return; }
    const controller = new AbortController();
    const { signal } = controller;
    void xmatrixApiRequest<{ comments: ChannelDocumentCommentView[] }>({
      url: WEB_PROXY_ROUTES.channel_document_comments(scope.channelId), token: scope.token, signal,
    }).then(response => {
      if (!signal.aborted) setResult({ scope, comments: Array.isArray(response.comments) ? response.comments : [] });
    }).catch(() => { if (!signal.aborted) setResult(undefined); });
    return () => controller.abort();
  }, [scope, generation, contentRevision]);
  const inlineComments = useMemo(() => scope && result?.scope === scope
    ? projectDocumentComments(base, messages, result.comments) : base, [scope, result, base, messages]);
  useSourceHighlights(ref, messages, inlineComments);
  return { inlineComments, refreshSourceComments };
}
