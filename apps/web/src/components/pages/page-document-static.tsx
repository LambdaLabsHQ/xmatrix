"use client";

import {
  EDITABLE_LINK_CLASS, activatesDocumentLink, isAppleContextMenuCtrlClick, isDirectOpenDocumentLink,
  isExternalDocumentLinkProtocol, resolveDocumentLinkHref, startLinkSelection,
} from "../document/document-link";
import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from "react";
import { markdownToPageDoc } from "@xmatrix/protocol/page-document";
import { useDocumentSessionPool } from "@/components/document/document-session-context";
import { renderPageDocument } from "./page-document-render";
import { positionPageFocusElement, resolvePageFocusElement, type PageFocusTarget } from "./page-focus-target";
import type { PageMediaUrl } from "./page-media";
import { computeRecentDiffHunks, stepRecentDiffIndex } from "./page-recent-changes-model";
import {
  scrollRecentDiffTargetIntoView,
  updateStaticRecentDiffCurrent,
  type RecentDiffControl,
  type RecentDiffReport,
} from "./page-recent-diff";
import type { PageReferenceTargets } from "./page-reference-chips";

/**
 * A page's document drawn as the live editor draws it, before the editor has
 * synced (pages-live-document.md §4), so nothing reflows when the editor takes
 * its place.
 */

/**
 * Read only: a task's box does not tick here. `onAnchorOffsets` hears where the page and its sections stand,
 * as the editor reports them, so what the margin holds stands beside its section before the editor is drawn.
 */
export function PageDocumentStatic({
  body,
  testId,
  references,
  mediaUrl,
  onAnchorOffsets,
  canEdit = false,
  onClickProse,
  onOpenInternalLink,
  focusTarget = null,
  onFocusApplied,
  recentDiffBaseline = null,
  onRecentDiff,
  onRecentDiffScrolled,
  recentDiffControl,
}: {
  body: string;
  testId?: string;
  references?: PageReferenceTargets;
  mediaUrl?: PageMediaUrl;
  onAnchorOffsets?: (offsets: Map<string, number>) => void;
  canEdit?: boolean;
  /** Captures a click during cold preview before the live editor swaps in, so edit intent is never dropped. */
  onClickProse?: (coords: { readonly left: number; readonly top: number }) => void;
  /** Intercepts clicks on internal xMatrix links (`/p/…`, `/f/…`, `/app/…`) before browser navigation. */
  onOpenInternalLink?: (href: string) => boolean;
  /** Section/line focus target positioned synchronously before first paint. */
  focusTarget?: PageFocusTarget | null;
  onFocusApplied?: (seq: number) => void;
  /** Baseline markdown body to overlay inline diffs on Frame 1 before Yjs finishes syncing. */
  recentDiffBaseline?: string | null;
  onRecentDiff?: (report: RecentDiffReport) => void;
  onRecentDiffScrolled?: (info: { readonly baseline: string; readonly current: number }) => void;
  recentDiffControl?: MutableRefObject<RecentDiffControl | null>;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const documentSessionPool = useDocumentSessionPool();
  const headingsRef = useRef<Map<string, Element>>(new Map());
  const appliedFocusSeqRef = useRef<number>(0);
  const anchorsChange = useRef(onAnchorOffsets);
  anchorsChange.current = onAnchorOffsets;
  const focusAppliedRef = useRef(onFocusApplied);
  focusAppliedRef.current = onFocusApplied;
  const recentDiffReportRef = useRef(onRecentDiff);
  recentDiffReportRef.current = onRecentDiff;
  const recentDiffScrolledRef = useRef(onRecentDiffScrolled);
  recentDiffScrolledRef.current = onRecentDiffScrolled;
  const diffStateRef = useRef<{
    baseline: string | null;
    count: number;
    current: number;
    scrolledBaseline: string | null;
  }>({ baseline: null, count: 0, current: 0, scrolledBaseline: null });

  useLayoutEffect(() => {
    const target = host.current;
    if (!target) return;
    const parseDoc = (source: string) =>
      documentSessionPool?.pool.getOrParseDoc(source, markdownToPageDoc) ?? markdownToPageDoc(source);
    const parsedDoc = parseDoc(body);

    let recentDiff: { readonly hunks: ReturnType<typeof computeRecentDiffHunks>["hunks"]; readonly current: number } | undefined;
    if (recentDiffBaseline !== null) {
      const baseDoc = parseDoc(recentDiffBaseline);
      const computed = computeRecentDiffHunks(parsedDoc, baseDoc, recentDiffBaseline);
      const sameBaseline = diffStateRef.current.baseline === recentDiffBaseline;
      const nextCurrent = computed.hunks.length > 0
        ? sameBaseline
          ? Math.min(diffStateRef.current.current, computed.hunks.length - 1)
          : 0
        : 0;
      diffStateRef.current = {
        baseline: recentDiffBaseline,
        count: computed.hunks.length,
        current: nextCurrent,
        scrolledBaseline: sameBaseline ? diffStateRef.current.scrolledBaseline : null,
      };
      if (computed.hunks.length > 0) {
        recentDiff = { hunks: computed.hunks, current: nextCurrent };
      }
      recentDiffReportRef.current?.({
        count: computed.hunks.length,
        current: nextCurrent,
        ready: computed.ready,
      });
    } else if (diffStateRef.current.baseline !== null) {
      diffStateRef.current = { baseline: null, count: 0, current: 0, scrolledBaseline: null };
      recentDiffReportRef.current?.({ count: 0, current: 0, ready: false });
    }

    const headings = renderPageDocument(body, target, references, mediaUrl, {
      deferCodeHighlight: true,
      parsedDoc,
      ...(recentDiff ? { recentDiff } : {}),
    });
    headingsRef.current = headings;

    if (
      recentDiffBaseline !== null
      && recentDiff
      && recentDiff.hunks.length > 0
      && diffStateRef.current.scrolledBaseline !== recentDiffBaseline
    ) {
      if (scrollRecentDiffTargetIntoView(target, false)) {
        diffStateRef.current.scrolledBaseline = recentDiffBaseline;
        recentDiffScrolledRef.current?.({ baseline: recentDiffBaseline, current: recentDiff.current });
      }
    }

    let last = "";
    const measure = () => {
      if (!anchorsChange.current) return;
      const origin = target.getBoundingClientRect().top;
      const offsets = new Map<string, number>([["page", 0], ["end", target.offsetHeight]]);
      for (const [id, heading] of headings) offsets.set(`block:${id}`, heading.getBoundingClientRect().top - origin);
      const key = JSON.stringify([...offsets.values()].map(Math.round));
      if (key === last) return;
      last = key;
      anchorsChange.current(offsets);
    };
    measure();
    // Images and the column's width move the sections after the first draw.
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
  }, [body, documentSessionPool, references, mediaUrl, recentDiffBaseline]);

  useEffect(() => {
    if (!recentDiffControl) return;
    const handle: RecentDiffControl = {
      step: (by) => {
        const target = host.current;
        const cur = diffStateRef.current;
        if (!target || cur.baseline === null || cur.count <= 0) return;
        const next = stepRecentDiffIndex(cur.current, by, cur.count);
        updateStaticRecentDiffCurrent(target, cur.current, next);
        cur.current = next;
        scrollRecentDiffTargetIntoView(target, true);
        recentDiffReportRef.current?.({ count: cur.count, current: next, ready: true });
        recentDiffScrolledRef.current?.({ baseline: cur.baseline, current: next });
      },
    };
    recentDiffControl.current = handle;
    return () => {
      if (recentDiffControl.current === handle) recentDiffControl.current = null;
    };
  }, [recentDiffControl]);

  useLayoutEffect(() => {
    const target = host.current;
    if (!target || !focusTarget) return;
    const isFreshSeq = appliedFocusSeqRef.current !== focusTarget.seq;
    const resolved = resolvePageFocusElement(target, headingsRef.current, focusTarget);
    if (!resolved) return;
    const scrollContainer = target.closest<HTMLElement>(".app-page-article, .app-mobile-page-article");
    if (isFreshSeq) {
      appliedFocusSeqRef.current = focusTarget.seq;
      positionPageFocusElement(resolved.element, scrollContainer, {
        kind: resolved.kind,
        align: focusTarget.align,
        behavior: focusTarget.behavior ?? "instant",
        highlight: true,
      });
      focusAppliedRef.current?.(focusTarget.seq);
    }
  }, [body, focusTarget]);
  return (
    <div
      ref={host}
      className={`ProseMirror page-document${canEdit ? ` ${EDITABLE_LINK_CLASS} [@media(hover:hover)]:cursor-text` : ""}`}
      data-editable="false"
      data-coeditable-preview={canEdit ? "true" : undefined}
      translate="no"
      data-testid={testId}
      onPointerDown={canEdit && onClickProse ? (event) => startLinkSelection(event.nativeEvent) : undefined}
      onClick={(event) => {
        const target = event.target as HTMLElement | null;
        if (target?.tagName === "INPUT") {
          event.preventDefault();
          return;
        }
        const anchor = target?.closest<HTMLAnchorElement>("a[href]");
        if (anchor && event.button === 0) {
          const directOpen = isDirectOpenDocumentLink(anchor);
          if (canEdit && onClickProse && !anchor.hasAttribute("download") && !directOpen) {
            if (!event.currentTarget.ownerDocument.getSelection()?.isCollapsed) {
              event.preventDefault();
              return;
            }
            if (!activatesDocumentLink(event.nativeEvent)) {
              event.preventDefault();
              if (!isAppleContextMenuCtrlClick(event)) onClickProse({ left: event.clientX, top: event.clientY });
              return;
            }
          }
          const targetHref = resolveDocumentLinkHref(anchor);
          if (onOpenInternalLink?.(targetHref)) {
            event.preventDefault();
          } else if (directOpen || !isExternalDocumentLinkProtocol(anchor.protocol)) {
            event.preventDefault();
          }
          return;
        }
        if (!canEdit || !onClickProse || event.button !== 0) return;
        if (target?.closest("button, input, textarea, select, summary, [role='button']")) return;
        const selection = event.currentTarget.ownerDocument.getSelection();
        if (selection && !selection.isCollapsed && selection.toString().length > 0) return;
        onClickProse({ left: event.clientX, top: event.clientY });
      }}
    />
  );
}
