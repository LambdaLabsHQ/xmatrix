"use client";

import { markStartup } from "@/lib/startup-timing";
import {
  decideChannelFrame,
  pinOpeningRequiredVersion,
  type ChannelFrameVersion
} from "@xmatrix/core-mbt";
import {
  isSpaceLiveSourceMetadata,
  resolveBlockFold
} from "@xmatrix/protocol";
import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import { flushSync } from "react-dom";
import { type ListItem } from "react-virtuoso";
import { setBounded } from "../../lib/bounded-collection";
import { blockFoldGroupId } from "./collapsible-block-fold";
import { isFoldOnlyTimelineRow } from "./conversation-activity-rows";
import {
  clearPointerDownEditIntent
} from "./live-block-dom-helpers";
import { useOpeningHostPool } from "./opening-host-pool";
import {
  adoptTimelineRowHost,
  estimateOpeningTailRowCount,
  type TimelineOpeningMeasure
} from "./timeline-opening-tail";
import {
  buildOpeningRowHints
} from "./timeline-precompute-cache";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import { beginTimelineSendRise, isJustSentRow } from "./timeline-send-rise";
import {
  collectVisibleRowScopes,
  computeExposedHighWater,
  hasNonTailRowStructureChange,
  heldScope,
  messageAnchorId, resolveNextFirstItemIndex,
  timelineRowMemberKeys
} from "./timeline-view-model";
import { TIMELINE_ARRIVAL_FRESH_MS, type OpeningRowMeasure, type TimelineJumpOptions, type TimelineJumpOutcome, type useFlowDocument } from "./use-flow-document";
import {
  findTimelineJumpRowIndex,
  isTimelineJumpTargetLanded,
  resolveTimelineJumpTarget,
  scrollTimelineJumpTarget,
  shouldAutoExpandFoldForJump,
  timelineJumpKey,
  type TimelineJumpTarget,
} from "./use-message-jump";
import { useOpeningFrameRecovery } from "./use-opening-frame-recovery";
import { TIMELINE_ROW_ID_ATTRIBUTE } from "./workspace-message-row";
import {
  TIMELINE_OPENING_ROW_MIN_PX,
  TIMELINE_OPENING_TAIL_ROWS
} from "./workspace-shell-constants";
import {
  isTimelineNearBottom, scrollTimelineToBottom,
  timelineRowIsInFullView,
  useStableCallback
} from "./workspace-shell-helpers";
import { type TimelineItem } from "./workspace-shell-message-model";

const OPENING_SCREEN_ROWS_LIMIT = 200;
const OPENING_SCREEN_ROWS_SPARE = 2;
const MAX_OPENING_VIEWPORT_FILL_ROUNDS = 6;

/** Own virtualized opening, scrolling, history paging and visible ranges. */
export function useDocumentViewport(
  model: ReturnType<typeof useFlowDocument>,
) {
  const {
    loading, timeline, hasOlderMessages, olderLoading, olderLoadFailed, timelineScrollRef,
    timelineJumpRef, messagesEndRef, openingFrameVersion, openingJumpTarget, inPageMargin,
    pendingMemoryPages, provisional, channel, timelineListKey, listProgress, setListProgress, listStep,
    openingVirtuosoReadyKey, setOpeningVirtuosoReadyKey, setVisibleInvocationScope, setVisibleAgentScope,
    precomputedBase, loadingPageEdits, pageEditsDependency, pageEditsFailed, refetchPageEdits,
    timelineById, inlineEditingActiveRef, stableOnMessageExposed, stableOnScrollPositionChange,
    stableOnScrollGesture, stableOnNearTop, stableOnLoadOlder, stableOnConsumePrefetchedOlder,
    stableOnJumpCanLand, timelineVirtuosoRef, timelineScrollRoot, setTimelineScrollRootElement,
    timelineUserGestureRef, postPrependWaitForUpwardGestureRef, olderSkeletonHostRef,
    prependSettlingRef, lastOlderRequestAtRef, prependSettleFramesRef, stableFoldKeyRef,
    openingFillHold, setOpeningFillHold, cancelAutoFillPin, cancelPrependSettle, hasTimelineContent, expandedAutoFoldIds, expandAutoFoldGroup,
    rows, filteredBlockAliases, commentTargetsByBlockId, loadingMemoryTrail, pendingPlacement,
    readingAnchor, tailDraftHostRef, virtuosoTailSlotRef, leadingSuppressedTail, editorAboveReplies,
    listRows, rowsAfterEditor, openingFillHoldActive, waitingForPreview, openingDecisionRef,
    initialOpeningAnchor, openingMeasure, setOpeningMeasure, openingMeasureRef, skipTailOpening,
    stableRowKeyById,
  } = model;
  const [timelineFirstItemIndex, setTimelineFirstItemIndex] = useState(1_000_000);
  const previousTimelineRef = useRef<{
    channelId?: string;
    itemIds: string[];
    itemMemberKeys?: string[][];
  }>({ itemIds: [] });
  const previousOlderSkeletonRef = useRef<{ channelId?: string; visible: boolean }>({ visible: false });
  const [iosOlderSkeletonChannelId, setIosOlderSkeletonChannelId] = useState<string | null>(null);
  const autoFillStateRef = useRef<{ channelId?: string; count: number }>({ count: 0 });
  const [openingMinRowCount, setOpeningMinRowCount] = useState<{ listKey: string; count: number }>({ listKey: "", count: 0 });
  const [capTailSpacer, setCapTailSpacer] = useState<{ listKey: string; heightPx: number; ready: boolean; active: boolean }>({
    listKey: "",
    heightPx: 0,
    ready: false,
    active: false,
  });
  const openingFillRef = useRef<{
    listKey: string;
    rounds: number;
    requestedTimelineLen: number;
    requestedFirstId: string | undefined;
    consumedPrefetch: boolean;
    exhausted: boolean;
  }>({ listKey: "", rounds: 0, requestedTimelineLen: -1, requestedFirstId: undefined, consumedPrefetch: false, exhausted: false });

  // Opening measurements belong to this viewport and end with its lifetime.
  const openingScreenRows = useRef(new Map<string, number>());
  const stableTimelineItemKey = useCallback(
    (message: TimelineItem): string => stableRowKeyById.get(message.id) ?? message.id,
    [stableRowKeyById],
  );
  const opening = hasTimelineContent && rows.length > 0 && !skipTailOpening && listStep !== "open";
  const settling = opening && listStep === "settling";
  const [tailHandedOver, setTailHandedOver] = useState(false);
  const tailMounted = opening || tailHandedOver;

  const arrivalsRef = useRef<{ lastRowId?: string; at: Map<string, number> }>({ at: new Map() });
  const lastShownRowId = previousTimelineRef.current.channelId === channel?.id
    ? previousTimelineRef.current.itemIds[previousTimelineRef.current.itemIds.length - 1]
    : undefined;
  const newestRowId = rows[rows.length - 1]?.id;
  if (!opening && lastShownRowId && newestRowId && newestRowId !== lastShownRowId && arrivalsRef.current.lastRowId !== newestRowId) {
    const shownUpTo = rows.findIndex((row) => row.id === lastShownRowId);
    if (shownUpTo >= 0) {
      arrivalsRef.current.lastRowId = newestRowId;
      const now = Date.now();
      for (const [rowId, arrivedAt] of arrivalsRef.current.at) {
        if (now - arrivedAt > TIMELINE_ARRIVAL_FRESH_MS) arrivalsRef.current.at.delete(rowId);
      }
      for (const row of rows.slice(shownUpTo + 1)) {
        if (!row.writing) arrivalsRef.current.at.set(row.id, now);
      }
      const scrollRoot = timelineScrollRef.current;
      if (scrollRoot && (isTimelineNearBottom(scrollRoot) || isJustSentRow(rows[rows.length - 1]!))) {
        beginTimelineSendRise(scrollRoot);
      }
    }
  }
  const arrivedAt = arrivalsRef.current.at;

  // A pending question or a working cursor can open in the middle of the
  // document. Paint a screen around that same row while Virtuoso is hidden.
  // The cached row count describes the tail only.
  const openingInitialCountRef = useRef<{ listKey: string; count: number } | null>(null);
  const focusIndex = initialOpeningAnchor.useTailOpening ? null : initialOpeningAnchor.index;
  let openingStart = 0;
  let openingRows = rows;
  if (tailMounted) {
    const cachedCount = focusIndex === null ? openingScreenRows.current.get(timelineListKey) : undefined;
    const viewportHeight = timelineScrollRoot?.clientHeight ?? 0;
    const viewportWidth = timelineScrollRoot?.clientWidth ?? 0;
    const OPENING_ROW_LOWER_BOUND_PX = 31;
    const defaultCount = viewportHeight > 0
      ? Math.ceil(viewportHeight / OPENING_ROW_LOWER_BOUND_PX) + 2
      : TIMELINE_OPENING_TAIL_ROWS;
    let baseCount: number;
    if (focusIndex === null && openingInitialCountRef.current?.listKey === timelineListKey) {
      baseCount = openingInitialCountRef.current.count;
    } else if (cachedCount !== undefined) {
      baseCount = cachedCount;
      if (focusIndex === null && rows.length > 0 && viewportHeight > 0) {
        openingInitialCountRef.current = { listKey: timelineListKey, count: baseCount };
      }
    } else if (focusIndex === null && viewportHeight > 0 && rows.length > 0) {
      const hints = rows === precomputedBase.restingRows ? precomputedBase.restingOpeningRowHints : buildOpeningRowHints(rows);
      baseCount = estimateOpeningTailRowCount(
        hints,
        viewportHeight,
        viewportWidth,
        defaultCount,
        OPENING_ROW_LOWER_BOUND_PX,
        1,
      );
      openingInitialCountRef.current = { listKey: timelineListKey, count: baseCount };
    } else {
      baseCount = defaultCount;
    }
    const expandedCount = openingMinRowCount.listKey === timelineListKey ? openingMinRowCount.count : 0;
    const count = Math.max(expandedCount, baseCount);
    const start = focusIndex === null ? rows.length - count : focusIndex - Math.floor(count / 2);
    openingStart = Math.max(0, Math.min(start, rows.length - count));
    openingRows = rows.slice(openingStart, openingStart + count);
  }
  const openingIncludesHeader = openingStart === 0;
  const openingViewportHeightPx = timelineScrollRoot?.clientHeight ?? 0;
  const resolvedOpeningMeasure = openingMeasure?.listKey === timelineListKey
    ? openingMeasure
    : (openingMeasureRef.current?.listKey === timelineListKey ? openingMeasureRef.current : null);
  const openingMeasureMatchesList = resolvedOpeningMeasure !== null;
  let openingMeasuredContentPx: number | null = null;
  if (opening && resolvedOpeningMeasure && openingRows.length > 0) {
    let rowsSum = 0;
    let allMeasured = true;
    for (const row of openingRows) {
      const rowHeight = resolvedOpeningMeasure.rowHeights.get(stableTimelineItemKey(row));
      if (rowHeight === undefined) {
        allMeasured = false;
        break;
      }
      rowsSum += rowHeight;
    }
    if (allMeasured) {
      openingMeasuredContentPx = resolvedOpeningMeasure.headerHeight + rowsSum + resolvedOpeningMeasure.footerHeight;
    }
  }
  const openingFillExhausted =
    openingFillRef.current.listKey === timelineListKey && openingFillRef.current.exhausted;
  const capTailSpacerReady = capTailSpacer.listKey === timelineListKey && capTailSpacer.ready;
  const capTailSpacerActive = capTailSpacer.listKey === timelineListKey && capTailSpacer.active;
  const storedCapTailSpacerPx = capTailSpacer.listKey === timelineListKey ? capTailSpacer.heightPx : 0;
  const capExhaustedNeedsBottomAlign =
    openingFillExhausted && hasOlderMessages && !inPageMargin && openingViewportHeightPx > 0;
  const awaitingCapTailSpacer =
    opening && capExhaustedNeedsBottomAlign && !capTailSpacerReady;
  const allRowsFoldOnly = rows === precomputedBase.restingRows
    ? precomputedBase.restingAllRowsFoldOnly
    : (rows.length > 0 && rows.every(isFoldOnlyTimelineRow));
  const capTailSpacerRafRef = useRef(0);
  const reconcileCapTailSpacer = useCallback(() => {
    const root = timelineScrollRef.current;
    if (!root) return;
    const list = root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
    const headerEl = list?.previousElementSibling as HTMLElement | null;
    // Query the live Virtuoso header spacer directly rather than a shared React ref:
    // `timelineHeader` mounts inside both `TimelineOpeningTail` and `Virtuoso`, so
    // unmounting the preview would otherwise null out a shared ref.
    const spacerEl =
      headerEl?.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']")
      ?? root.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']");
    if (!spacerEl) return;
    const firstRow = list?.firstElementChild as HTMLElement | null;
    if (!firstRow || firstRow.getBoundingClientRect().height <= 0) {
      return;
    }
    const currentSpacer = spacerEl.getBoundingClientRect().height;
    let contentWithoutSpacer: number;
    if (
      list
      && Number.parseFloat(list.style.paddingTop || "0") < 1
      && Number.parseFloat(list.style.paddingBottom || "0") < 1
    ) {
      const footerEl = list.nextElementSibling as HTMLElement | null;
      const headerWithoutSpacer = Math.max(0, (headerEl?.getBoundingClientRect().height ?? 0) - currentSpacer);
      const footerHeight = footerEl?.getBoundingClientRect().height ?? 0;
      contentWithoutSpacer = headerWithoutSpacer + list.getBoundingClientRect().height + footerHeight;
    } else {
      contentWithoutSpacer = Math.max(0, root.scrollHeight - currentSpacer);
    }
    const targetSpacer = Math.max(0, Math.round(root.clientHeight - contentWithoutSpacer));
    const rawDelta = targetSpacer - currentSpacer;
    if (Math.abs(rawDelta) < 0.5) return;
    // Step below Virtuoso's viewport preload buffer (320px mobile / 640px desktop)
    // and pair each step with `applyHeaderShift` so shrinking a tall cap spacer
    // never outruns Virtuoso's header ResizeObserver or unmounts the anchored row.
    const MAX_CAP_SPACER_STEP_PX = 180;
    const stepDelta = Math.sign(rawDelta) * Math.min(Math.abs(rawDelta), MAX_CAP_SPACER_STEP_PX);
    const nextSpacer = Math.max(0, Math.round(currentSpacer + stepDelta));
    if (Math.abs(nextSpacer - currentSpacer) < 0.5) return;
    const shiftKey = Symbol("cap-tail-spacer");
    readingAnchor.snapshotHeaderShift(shiftKey);
    spacerEl.style.height = `${nextSpacer}px`;
    const applied = readingAnchor.applyHeaderShift(shiftKey);
    if (applied !== 0) {
      lastObservedTimelineScrollTopRef.current = root.scrollTop;
    }
    setCapTailSpacer((prev) => (
      prev.listKey === timelineListKey && prev.heightPx === nextSpacer
        ? prev
        : {
            listKey: timelineListKey,
            heightPx: nextSpacer,
            ready: true,
            active: prev.listKey === timelineListKey ? prev.active : false,
          }
    ));
    if (Math.abs(targetSpacer - nextSpacer) >= 1) {
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = requestAnimationFrame(() => {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
      });
    }
  }, [setCapTailSpacer, readingAnchor, timelineListKey, timelineScrollRef]);
  const openingVisitKey = openingFrameVersion
    ? `${timelineListKey}:v${openingFrameVersion.visitId}`
    : timelineListKey;
  const openingRevealedListKeyRef = useRef<string | null>(null);
  const openingAlreadyRevealed = settling || openingRevealedListKeyRef.current === openingVisitKey;
  const canFillOlderDuringOpening =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && hasOlderMessages
    && !olderLoadFailed
    && !openingFillExhausted
    && openingViewportHeightPx > 0;
  const openingNeedsLocalExpansion =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && openingViewportHeightPx > 0
    && openingStart > 0
    && openingMeasuredContentPx !== null
    && openingMeasuredContentPx < openingViewportHeightPx;
  const openingNeedsOlderFetch =
    canFillOlderDuringOpening
    && openingStart === 0
    && (
      allRowsFoldOnly
      || (openingMeasuredContentPx !== null && openingMeasuredContentPx < openingViewportHeightPx)
    );
  // Do not reveal a partial window before measuring it. Pagination starts
  // only after a measurement establishes that the viewport needs more rows.
  const awaitingViewportMeasure = canFillOlderDuringOpening && openingMeasuredContentPx === null;
  const holdingForViewportFill =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && (
      openingNeedsOlderFetch
      || (openingFillHoldActive && canFillOlderDuringOpening && openingMeasuredContentPx === null)
    );
  const holdingOpeningLayout =
    opening && !openingAlreadyRevealed && !inPageMargin && Boolean(resolvedOpeningMeasure?.layoutPending);
  // A link response can discover new ownership without changing any row
  // IDs. Never use the measurement from before that placement was known.
  const memoryPlacementKey = pendingPlacement
    ? JSON.stringify([pendingPlacement.header, ...pendingPlacement.rows])
    : "";
  const pinnedOpeningKey = `${openingVisitKey}:${provisional ? "p" : "a"}`;
  const pinnedOpeningReqRef = useRef<{ key: string; req: ChannelFrameVersion }>({
    key: "", req: { headSequence: null, contentRevision: null },
  });
  const pinnedOpeningRequired = pinOpeningRequiredVersion({
    sameVisit: pinnedOpeningReqRef.current.key === pinnedOpeningKey,
    alreadyRevealed: openingAlreadyRevealed,
    pinned: pinnedOpeningReqRef.current.req,
    live: openingFrameVersion?.required ?? { headSequence: null, contentRevision: null },
  });
  pinnedOpeningReqRef.current = { key: pinnedOpeningKey, req: pinnedOpeningRequired };
  const openingFrameDecision = decideChannelFrame({
    required: pinnedOpeningRequired,
    history: openingFrameVersion
      ? openingFrameVersion.history
      : (hasTimelineContent ? { headSequence: null, contentRevision: null } : null),
    dependencies: [pageEditsDependency],
    sameOpening: (resolvedOpeningMeasure === null || resolvedOpeningMeasure.visitKey === openingVisitKey)
      && (!pendingPlacement || resolvedOpeningMeasure?.memoryPlacementKey === memoryPlacementKey),
    viewportReady: !awaitingViewportMeasure && !holdingForViewportFill && !openingNeedsLocalExpansion && !awaitingCapTailSpacer,
    layoutPending: holdingOpeningLayout || loadingPageEdits || loadingMemoryTrail || pendingMemoryPages === null,
    alreadyRevealed: openingAlreadyRevealed,
  });
  const retryOpening = useOpeningFrameRecovery({
    visit: openingVisitKey,
    active: opening && !openingAlreadyRevealed && !inPageMargin,
    decision: openingFrameDecision,
    dependency: pageEditsDependency,
    failed: pageEditsFailed,
    refetchEdits: refetchPageEdits,
    refreshHistory: openingFrameVersion?.refreshHistory,
  });
  const seekingPreview = opening && !openingAlreadyRevealed && waitingForPreview;
  const holdOpeningList =
    seekingPreview || holdingForViewportFill
    || openingNeedsLocalExpansion
    || holdingOpeningLayout
    || awaitingCapTailSpacer
    || (
      opening
      && !openingAlreadyRevealed
      && !inPageMargin
      && (openingFrameDecision === "refresh" || openingFrameDecision === "wait")
    );
  const openingHoldActive =
    opening
    && !inPageMargin
    && (seekingPreview || (openingFrameDecision !== "publish" && openingFrameDecision !== "keep"));
  // Messages can be in memory while the reading surface is still hidden
  // for measurement. Count the first presented post-paint frame once per visit.
  const visibleTimeline = !inPageMargin && !openingHoldActive && !holdOpeningList && hasTimelineContent;
  const visibleTimelineRef = useRef(visibleTimeline);
  visibleTimelineRef.current = visibleTimeline;
  const onOpeningVisibleRef = useRef(openingFrameVersion?.onVisible);
  onOpeningVisibleRef.current = openingFrameVersion?.onVisible;
  const reportedVisibleVisitRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!visibleTimeline || reportedVisibleVisitRef.current === openingVisitKey) return;
    let cancelled = false;
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      painted.port1.close();
      painted.port2.close();
      if (cancelled || !visibleTimelineRef.current || reportedVisibleVisitRef.current === openingVisitKey) return;
      reportedVisibleVisitRef.current = openingVisitKey;
      markStartup("visible");
      onOpeningVisibleRef.current?.();
    };
    const frame = requestAnimationFrame(() => {
      if (!cancelled) painted.port2.postMessage(null);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      painted.port1.close();
      painted.port2.close();
    };
  }, [openingVisitKey, visibleTimeline]);
  const openingMeasureKey = `${timelineListKey}:${openingStart}:${openingRows.length}:${openingRows[0]?.id ?? ""}:${openingRows[openingRows.length - 1]?.id ?? ""}:${openingIncludesHeader ? 1 : 0}`;
  const openingHostPool = useOpeningHostPool();
  const openingHostsRef = useRef<{ key: string; hosts: Map<string, HTMLDivElement> }>({ key: "", hosts: new Map() });
  const [, setOpeningHostsRevision] = useState(0);
  if (openingHostsRef.current.key !== timelineListKey) {
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
    openingHostsRef.current = { key: timelineListKey, hosts: new Map() };
  }
  const openingHosts = openingHostsRef.current.hosts;
  if (opening && typeof document !== "undefined") {
    for (const row of openingRows) {
      const rowKey = stableTimelineItemKey(row);
      if (!openingHosts.has(rowKey)) openingHosts.set(rowKey, openingHostPool.acquire());
    }
  }
  const openingHostsFlushTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (openingHostsFlushTimerRef.current !== null) {
      window.clearTimeout(openingHostsFlushTimerRef.current);
      openingHostsFlushTimerRef.current = null;
    }
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
  }, [openingHostPool]);
  const releaseOpeningHost = useCallback((rowId: string) => {
    if (openingRef.current || tailHandedOverRef.current) return;
    const host = openingHostsRef.current.hosts.get(rowId);
    if (!host) return;
    openingHostsRef.current.hosts.delete(rowId);
    openingHostPool.release(host);
    if (openingHostsFlushTimerRef.current !== null) return;
    openingHostsFlushTimerRef.current = window.setTimeout(() => {
      openingHostsFlushTimerRef.current = null;
      startTransition(() => {
        setOpeningHostsRevision((rev) => rev + 1);
      });
    }, 80);
  }, [openingHostPool]);

  const openingSyncGatesRef = useRef({
    openingHoldActive: false,
    openingFrameDecision: "publish" as ReturnType<typeof decideChannelFrame>,
    openingStart: 0,
    canFillOlderDuringOpening: false,
    capExhaustedNeedsBottomAlign: false,
    capTailSpacerReady: false,
    hasPendingPlacement: false,
  });
  openingSyncGatesRef.current = {
    openingHoldActive,
    openingFrameDecision,
    openingStart,
    canFillOlderDuringOpening,
    capExhaustedNeedsBottomAlign,
    capTailSpacerReady,
    hasPendingPlacement: Boolean(pendingPlacement),
  };

  const handleOpeningMeasured = useCallback((measure: TimelineOpeningMeasure) => {
    const viewportHeight = timelineScrollRef.current?.clientHeight ?? 0;
    let totalMeasured = measure.headerHeight + measure.footerHeight;
    for (const height of measure.rowHeights.values()) totalMeasured += height;
    if (focusIndex === null && (viewportHeight <= 0 || totalMeasured >= viewportHeight)) {
      setBounded(
        openingScreenRows.current,
        timelineListKey,
        measure.screenRows + OPENING_SCREEN_ROWS_SPARE,
        OPENING_SCREEN_ROWS_LIMIT,
      );
    }
    const prev = openingMeasureRef.current;
    const nextMeasure: OpeningRowMeasure = (
      prev?.listKey === timelineListKey
      && prev.visitKey === openingVisitKey
      && prev.memoryPlacementKey === memoryPlacementKey
      && prev.layoutPending === measure.layoutPending
      && Math.abs(prev.headerHeight - measure.headerHeight) <= 0.5
      && Math.abs(prev.footerHeight - measure.footerHeight) <= 0.5
      && (() => {
        for (const [rowId, height] of measure.rowHeights) {
          const prevHeight = prev.rowHeights.get(rowId);
          if (prevHeight === undefined || Math.abs(prevHeight - height) > 0.5) return false;
        }
        return true;
      })()
    )
      ? prev
      : {
          listKey: timelineListKey,
          visitKey: openingVisitKey,
          memoryPlacementKey,
          layoutPending: measure.layoutPending,
          headerHeight: measure.headerHeight,
          footerHeight: measure.footerHeight,
          rowHeights: prev?.visitKey === openingVisitKey ? new Map([...prev.rowHeights, ...measure.rowHeights]) : measure.rowHeights,
        };
    openingMeasureRef.current = nextMeasure;
    const gates = openingSyncGatesRef.current;
    const needsSyncState =
      measure.layoutPending
      || gates.openingHoldActive
      || gates.hasPendingPlacement
      || (gates.capExhaustedNeedsBottomAlign && !gates.capTailSpacerReady)
      || (viewportHeight > 0 && totalMeasured < viewportHeight && (gates.openingStart > 0 || gates.canFillOlderDuringOpening));
    if (!needsSyncState) {
      if (openingRef.current && gates.openingFrameDecision === "publish" && viewportHeight > 0) {
        openingRevealedListKeyRef.current = openingVisitKey;
      }
      setOpeningMeasure((current) => (current === null ? null : nextMeasure));
      return;
    }
    setOpeningMeasure((current) => (current === nextMeasure ? current : nextMeasure));
  }, [openingMeasureRef, setOpeningMeasure, focusIndex, memoryPlacementKey, openingVisitKey, timelineListKey, timelineScrollRef]);

  const openingRef = useRef(opening);
  openingRef.current = opening;
  const tailHandedOverRef = useRef(tailHandedOver);
  tailHandedOverRef.current = tailHandedOver;

  const jumpAwaitsOpeningRef = useRef(false);
  const rowsLengthRef = useRef(rows.length);
  rowsLengthRef.current = rows.length;
  const leadingSuppressedTailRef = useRef(leadingSuppressedTail);
  leadingSuppressedTailRef.current = leadingSuppressedTail;
  const handleOpeningListLanded = useCallback(() => {
    flushSync(() => setListProgress({ listKey: timelineListKey, step: "settling" }));
  }, [setListProgress, timelineListKey]);
  const handleOpeningSettled = useCallback(() => {
    if (
      rowsLengthRef.current > 0
      && !leadingSuppressedTailRef.current
      && tailDraftHostRef.current
      && virtuosoTailSlotRef.current
    ) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHostRef.current);
    }
    flushSync(() => { setListProgress({ listKey: timelineListKey, step: "open" }); setTailHandedOver(true); });
    flushSync(() => {
      openingMeasureRef.current = null;
      setTailHandedOver(false);
      setOpeningMeasure(null);
    });
    // A short centered document can already show the end without ever
    // firing a scroll event. Resume normal follow behavior in that case.
    const root = timelineScrollRef.current;
    if (focusIndex !== null && root && !jumpAwaitsOpeningRef.current) {
      stableOnScrollPositionChange(isTimelineNearBottom(root), root.scrollTop);
    }
    if (!jumpAwaitsOpeningRef.current) return;
    jumpAwaitsOpeningRef.current = false;
    stableOnJumpCanLand();
  }, [openingMeasureRef, setListProgress, setOpeningMeasure, tailDraftHostRef, virtuosoTailSlotRef, focusIndex, stableOnJumpCanLand, stableOnScrollPositionChange, timelineListKey, timelineScrollRef]);

  useLayoutEffect(() => {
    if (rows.length === 0 || !skipTailOpening || listStep === "open") return;
    setListProgress({ listKey: timelineListKey, step: "open" });
    if (jumpAwaitsOpeningRef.current) {
      jumpAwaitsOpeningRef.current = false;
      stableOnJumpCanLand();
    }
  }, [setListProgress, listStep, rows.length, skipTailOpening, stableOnJumpCanLand, timelineListKey]);

  useLayoutEffect(() => {
    if (hasTimelineContent) return;
    openingDecisionRef.current = null;
    openingRevealedListKeyRef.current = null;
    openingInitialCountRef.current = null;
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
    if (listProgress !== null) setListProgress(null);
  }, [openingDecisionRef, setListProgress, hasTimelineContent, listProgress, openingHostPool]);

  // Mount `<Virtuoso>` strictly AFTER `TimelineOpeningTail` paints Frame 0
  // (`rAF -> setTimeout(0)`, matching `post-paint-scheduler.ts`) so initial
  // paint and post-paint visibility telemetry never compete with Virtuoso's
  // reactive stream initialization or ResizeObserver handover pass.
  useEffect(() => {
    if (!opening || openingHoldActive || openingVirtuosoReadyKey === timelineListKey) return;
    let timer: number | null = null;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        timer = null;
        if (!visibleTimelineRef.current) return;
        startTransition(() => {
          setOpeningVirtuosoReadyKey(timelineListKey);
        });
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [setOpeningVirtuosoReadyKey, opening, openingHoldActive, openingVirtuosoReadyKey, timelineListKey]);

  useLayoutEffect(() => {
    // The first paragraph has already been shown by the bound editor.
    // Its release still needs the opening surface while Virtuoso lands,
    // but covering it with the history skeleton would blank the picture.
    if (leadingSuppressedTail && rows.length === 0 && !provisional && !hasOlderMessages) {
      openingRevealedListKeyRef.current = openingVisitKey;
      return;
    }
    // Only mark an initial history opening as revealed after `TimelineOpeningTail` has
    // reported measurements for this list with `layoutPending === false` and
    // no opening hold active, so late edit trails, reference titles, and
    // Memory bodies still hold behind the skeleton before first paint while
    // already-revealed content is never re-covered during handover.
    if (
      opening
      && openingFrameDecision === "publish"
      && !openingHoldActive
      && openingViewportHeightPx > 0
      && openingMeasureMatchesList
      && resolvedOpeningMeasure?.visitKey === openingVisitKey
      && openingMeasuredContentPx !== null
      && !resolvedOpeningMeasure.layoutPending
    ) {
      openingRevealedListKeyRef.current = openingVisitKey;
    }
  }, [
    leadingSuppressedTail, rows.length, provisional, hasOlderMessages,
    opening,
    openingFrameDecision,
    openingHoldActive,
    resolvedOpeningMeasure?.layoutPending,
    resolvedOpeningMeasure?.visitKey,
    openingMeasureMatchesList,
    openingMeasuredContentPx,
    openingViewportHeightPx,
    openingVisitKey,
  ]);

  useLayoutEffect(() => {
    if (!holdingForViewportFill && !openingNeedsLocalExpansion) return;
    previousTimelineRef.current = { channelId: undefined, itemIds: [], itemMemberKeys: [] };
    readingAnchor.release();
  }, [previousTimelineRef, holdingForViewportFill, openingNeedsLocalExpansion, readingAnchor]);

  const setTimelineScrollRoot = useCallback((node: HTMLDivElement | null) => {
    timelineScrollRef.current = node;
    setTimelineScrollRootElement(node);
  }, [setTimelineScrollRootElement, timelineScrollRef]);

  const wasNearBottomRef = useRef(true);
  const lastObservedTimelineScrollTopRef = useRef(0);
  const jumpScrollTargetRef = useRef<string | null>(null);
  const jumpStartRef = useRef<{ key: string; wasInView: boolean } | null>(null);
  useLayoutEffect(() => {
    wasNearBottomRef.current = true;
    timelineUserGestureRef.current = false;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelPrependSettle();
    cancelAutoFillPin();
    autoFillStateRef.current = { channelId: channel?.id, count: 0 };
    stableFoldKeyRef.current = { channelId: channel?.id, byMemberId: new Map() };
    setOpeningMeasure((prev) => (prev === null || prev.listKey === timelineListKey ? prev : null));
    if (openingRevealedListKeyRef.current !== openingVisitKey) {
      openingRevealedListKeyRef.current = null;
    }
    openingInitialCountRef.current = null;
    openingFillRef.current = {
      listKey: timelineListKey,
      rounds: 0,
      requestedTimelineLen: -1,
      requestedFirstId: undefined,
      consumedPrefetch: false,
      exhausted: false,
    };
    setOpeningMinRowCount((prev) => (prev.count === 0 ? prev : { listKey: timelineListKey, count: 0 }));
    setOpeningFillHold((prev) => (!prev.holding ? prev : { listKey: timelineListKey, holding: false }));
    setCapTailSpacer((prev) => (
      prev.heightPx === 0 && !prev.ready && !prev.active
        ? prev
        : { listKey: timelineListKey, heightPx: 0, ready: false, active: false }
    ));
    clearPointerDownEditIntent();
    jumpAwaitsOpeningRef.current = false;
    jumpScrollTargetRef.current = null;
    jumpStartRef.current = null;
    arrivalsRef.current = { at: new Map() };
    previousOlderSkeletonRef.current = { channelId: channel?.id, visible: false };
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    return () => {
      cancelPrependSettle();
      cancelAutoFillPin();
    };
  }, [autoFillStateRef, openingFillRef, postPrependWaitForUpwardGestureRef, previousOlderSkeletonRef, setCapTailSpacer, setOpeningFillHold, setOpeningMeasure, setOpeningMinRowCount, stableFoldKeyRef, timelineUserGestureRef, cancelAutoFillPin, cancelPrependSettle, channel?.id, openingVisitKey, readingAnchor, timelineListKey]);

  useLayoutEffect(() => {
    // The first handover commit moves the editor out of the preview. Its
    // rows shift by one editor height before the second synchronous commit
    // removes them. Anchor only the final list, still before the next paint.
    readingAnchor.setReadingMode(!tailMounted && rows.length > 0);
  }, [readingAnchor, rows.length, tailMounted]);

  const resolveTimelineAnchorRowId = useStableCallback((rowId: string): string => {
    if (!rowId.startsWith("message:")) return rowId;
    if (rows.some((row) => messageAnchorId(row) === rowId)) return rowId;
    const rawId = rowId.slice("message:".length);
    const hostRow = rows.find((row) => timelineRowMemberKeys(row).includes(rawId));
    return (hostRow && messageAnchorId(hostRow)) || rowId;
  });

  // Atomic full-viewport opening gate: never paint a half-blank Flow while
  // older history or already-loaded rows above the tail can fill the screen.
  // Expand locally in RAM first; if all loaded rows still fall short while
  // `hasOlderMessages` is true, hold behind the skeleton and pull older pages
  // immediately until the viewport is full (or the beginning of the Flow is reached).
  useLayoutEffect(() => {
    if (!opening || inPageMargin || openingViewportHeightPx <= 0) {
      if (openingFillHold.listKey === timelineListKey && openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: false });
      }
      return;
    }
    if (openingNeedsLocalExpansion && openingMeasuredContentPx !== null) {
      const deficitPx = Math.max(0, openingViewportHeightPx - openingMeasuredContentPx);
      const extraRows = Math.max(4, Math.ceil(deficitPx / TIMELINE_OPENING_ROW_MIN_PX) + 2);
      const nextCount = Math.min(rows.length, openingRows.length + extraRows);
      setOpeningMinRowCount((prev) => (
        prev.listKey === timelineListKey && prev.count >= nextCount
          ? prev
          : { listKey: timelineListKey, count: nextCount }
      ));
      return;
    }
    if (openingNeedsOlderFetch) {
      if (openingFillHold.listKey !== timelineListKey || !openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: true });
      }
      return;
    }
    if (openingMeasuredContentPx !== null || !canFillOlderDuringOpening) {
      if (openingFillHold.listKey === timelineListKey && openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: false });
      }
    }
  }, [
    setOpeningFillHold, setOpeningMinRowCount,
    canFillOlderDuringOpening,
    inPageMargin,
    opening,
    openingFillHold.holding,
    openingFillHold.listKey,
    openingMeasuredContentPx,
    openingNeedsLocalExpansion,
    openingNeedsOlderFetch,
    openingRows.length,
    openingViewportHeightPx,
    rows.length,
    timelineListKey,
  ]);

  useLayoutEffect(() => {
    if (opening && capExhaustedNeedsBottomAlign && !capTailSpacerReady && openingMeasuredContentPx !== null) {
      const nextHeight = Math.max(0, Math.round(openingViewportHeightPx - openingMeasuredContentPx));
      setCapTailSpacer({ listKey: timelineListKey, heightPx: nextHeight, ready: true, active: nextHeight > 0 });
    }
  }, [
    setCapTailSpacer,
    capExhaustedNeedsBottomAlign,
    capTailSpacerReady,
    opening,
    openingMeasuredContentPx,
    openingViewportHeightPx,
    timelineListKey,
  ]);

  useEffect(() => {
    if (opening || !capTailSpacerActive || !timelineScrollRoot) return;
    let cancelled = false;
    let lastHeight = -1;
    let lastTop = -1;
    let quietCount = 0;
    const waitQuietAndReconcile = () => {
      if (cancelled) return;
      const h = timelineScrollRoot.scrollHeight;
      const t = timelineScrollRoot.scrollTop;
      const spacerEl = timelineScrollRoot.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']");
      const spacerRect = spacerEl?.getBoundingClientRect();
      const rootRect = timelineScrollRoot.getBoundingClientRect();
      const scrollingUpTowardOffscreenSpacer =
        !prependSettlingRef.current
        && lastTop >= 0
        && t < lastTop - 0.5
        && Boolean(spacerRect && spacerRect.height >= 1 && spacerRect.bottom <= rootRect.top);
      if (scrollingUpTowardOffscreenSpacer) {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
        return;
      }
      if (!prependSettlingRef.current && h === lastHeight && Math.abs(t - lastTop) < 0.5) {
        quietCount += 1;
      } else {
        lastHeight = h;
        lastTop = t;
        quietCount = 0;
      }
      if (quietCount >= 2) {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
        return;
      }
      capTailSpacerRafRef.current = requestAnimationFrame(waitQuietAndReconcile);
    };
    const scheduleReconcile = () => {
      quietCount = 0;
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = requestAnimationFrame(waitQuietAndReconcile);
    };
    const scheduleReconcileIfIdle = () => {
      if (capTailSpacerRafRef.current !== 0) return;
      scheduleReconcile();
    };
    scheduleReconcile();
    const observer = new ResizeObserver(scheduleReconcileIfIdle);
    observer.observe(timelineScrollRoot);
    const list = timelineScrollRoot.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
    if (list) observer.observe(list);
    timelineScrollRoot.addEventListener("scroll", scheduleReconcileIfIdle, { passive: true });
    return () => {
      cancelled = true;
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = 0;
      observer.disconnect();
      timelineScrollRoot.removeEventListener("scroll", scheduleReconcileIfIdle);
    };
  }, [prependSettlingRef, capTailSpacerActive, opening, reconcileCapTailSpacer, rows.length, timelineScrollRoot]);

  useEffect(() => {
    if (
      !holdingForViewportFill
      || !hasOlderMessages
      || olderLoading
      || olderLoadFailed
      || !timelineScrollRoot
      || !channel?.id
    ) return;
    if (openingFillRef.current.listKey !== timelineListKey) {
      openingFillRef.current = {
        listKey: timelineListKey,
        rounds: 0,
        requestedTimelineLen: -1,
        requestedFirstId: undefined,
        consumedPrefetch: false,
        exhausted: false,
      };
    }
    const current = openingFillRef.current;
    if (current.exhausted) return;
    const firstId = timeline[0]?.id;
    if (
      current.rounds > 0
      && current.requestedTimelineLen === timeline.length
      && current.requestedFirstId === firstId
    ) {
      current.exhausted = true;
      setOpeningFillHold({ listKey: timelineListKey, holding: false });
      return;
    }
    if (current.rounds >= MAX_OPENING_VIEWPORT_FILL_ROUNDS) {
      if (!current.consumedPrefetch) {
        current.consumedPrefetch = true;
        if (stableOnConsumePrefetchedOlder()) return;
      }
      current.exhausted = true;
      setOpeningFillHold({ listKey: timelineListKey, holding: false });
      return;
    }
    current.rounds += 1;
    current.requestedTimelineLen = timeline.length;
    current.requestedFirstId = firstId;
    stableOnLoadOlder();
  }, [
    openingFillRef, setOpeningFillHold,
    channel?.id,
    hasOlderMessages,
    holdingForViewportFill,
    olderLoadFailed,
    olderLoading,
    stableOnConsumePrefetchedOlder,
    stableOnLoadOlder,
    timeline,
    timelineListKey,
    timelineScrollRoot,
  ]);

  // When the bottom dock appears or changes height (e.g. a Pending approval bar
  // opens or closes), the scrollport clientHeight shrinks/grows. If the reader was
  // anchored near the tail, realign immediately so a shrinking scrollport never
  // leaves a blank viewport below the last message.
  useEffect(() => {
    if (!timelineScrollRoot || opening || settling || editorAboveReplies || rows.length === 0) return;
    let lastClientHeight = timelineScrollRoot.clientHeight;
    const resize = new ResizeObserver(() => {
      const nextClientHeight = timelineScrollRoot.clientHeight;
      if (Math.abs(nextClientHeight - lastClientHeight) < 1) return;
      lastClientHeight = nextClientHeight;
      if (!wasNearBottomRef.current) return;
      if (inlineEditingActiveRef.current) return;
      const activeRow = typeof document !== "undefined" && document.activeElement instanceof Element
        ? document.activeElement.closest("[id^='message:']")
        : null;
      if (activeRow) return;
      if (timelineUserGestureRef.current && !isTimelineNearBottom(timelineScrollRoot)) return;
      timelineVirtuosoRef.current?.scrollToIndex({ index: rows.length - 1, align: "end" });
      scrollTimelineToBottom(timelineScrollRoot, messagesEndRef.current);
      stableOnScrollPositionChange(true, timelineScrollRoot.scrollTop);
    });
    resize.observe(timelineScrollRoot);
    return () => resize.disconnect();
  }, [inlineEditingActiveRef, timelineUserGestureRef, timelineVirtuosoRef, editorAboveReplies, messagesEndRef, opening, rows.length, settling, stableOnScrollPositionChange, timelineScrollRoot]);

  const scrollToMessage = useStableCallback((
    messageId: string,
    options?: TimelineJumpOptions,
  ): TimelineJumpOutcome => {
    const container = timelineScrollRef.current;
    const target: TimelineJumpTarget = options?.target ?? { kind: "message" };
    const isHeadingJump = target.kind === "heading";
    const index = findTimelineJumpRowIndex(rows, messageId, filteredBlockAliases);
    if (index < 0) return "unavailable";
    const matchedRow = rows[index]!;
    const commentThreadId = commentTargetsByBlockId.get(messageId)?.threadId;
    const resolveTarget = () => resolveTimelineJumpTarget(container, matchedRow, messageId, target, commentThreadId);
    let expandingGroup = false;
    if (shouldAutoExpandFoldForJump(options)) {
      if (matchedRow.autoFold?.collapsed && !expandedAutoFoldIds.has(matchedRow.autoFold.id)) {
        expandAutoFoldGroup(matchedRow.autoFold.id);
        expandingGroup = true;
      }
      if (matchedRow.connectorCalls?.length && !expandedAutoFoldIds.has(matchedRow.id)) {
        expandAutoFoldGroup(matchedRow.id);
        expandingGroup = true;
      }
      if (
        matchedRow.messageId
        && (resolveBlockFold({ body: matchedRow.body, metadata: matchedRow.metadata })
          || isSpaceLiveSourceMetadata(matchedRow.metadata))
      ) {
        const foldId = blockFoldGroupId(matchedRow.messageId);
        if (!expandedAutoFoldIds.has(foldId)) {
          expandAutoFoldGroup(foldId);
          expandingGroup = true;
        }
      }
      if (matchedRow.ownedConnectorGroups?.length) {
        for (const group of matchedRow.ownedConnectorGroups) {
          const calls = group.connectorCalls ?? [group];
          if (
            !expandedAutoFoldIds.has(group.id)
            && calls.some((call) =>
              call.messageId === messageId
              || call.connectorResults?.some((receipt) => receipt.messageId === messageId))
          ) {
            expandAutoFoldGroup(group.id);
            expandingGroup = true;
          }
        }
      }
    }
    const jumpKey = timelineJumpKey(options?.requestId, messageId, target);
    if (jumpStartRef.current?.key !== jumpKey) {
      // A link takes over from earlier scroll gestures. The jump itself
      // requests history until its target is loaded.
      timelineUserGestureRef.current = false;
      jumpScrollTargetRef.current = null;
      const initial = resolveTarget();
      jumpStartRef.current = {
        key: jumpKey,
        wasInView:
          !expandingGroup
          && !isHeadingJump
          && (target.kind !== "cursor" || initial.hasCursorEl)
          && (!commentThreadId || Boolean(initial.hasCommentEl))
          && timelineRowIsInFullView(initial.focusEl, container),
      };
    }
    cancelAutoFillPin();
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    if (opening) {
      const current = resolveTarget();
      if (!expandingGroup && !isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container)) {
        jumpStartRef.current = null;
        return "landed";
      }
      jumpAwaitsOpeningRef.current = true;
      return "opening";
    }
    if (expandingGroup) {
      return "settling";
    }
    const holdLanded = (rowEl: HTMLElement | null) => {
      // The scroll event for this landing can arrive after the jump is
      // consumed. It must not start a prepend while the virtualizer is
      // still centering the target by its pre-prepend index.
      if (container) lastObservedTimelineScrollTopRef.current = container.scrollTop;
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (rowEl?.id) readingAnchor.hold(rowEl.id);
    };
    // Replies below the editor are already mounted outside the virtual list.
    const list = index < listRows.length ? timelineVirtuosoRef.current : null;
    const current = resolveTarget();
    if (!list && (!current.focusEl || !container)) return "unavailable";
    if (list && (jumpScrollTargetRef.current === jumpKey
      ? isTimelineJumpTargetLanded(current, container, target)
      : !isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container))) {
      holdLanded(current.rowEl);
      return "landed";
    }
    scrollTimelineJumpTarget({ list, index, container, target, current, resolveTarget });
    if (list) {
      jumpScrollTargetRef.current = jumpKey;
      // Virtuoso can replay the row seek when the newly mounted block is
      // measured. Confirm the heading's position on the next settle pass,
      // before scrolling again, so a synchronous write cannot end the jump.
      if (isHeadingJump) return "settling";
    }
    const placed = list ? resolveTarget() : current;
    if (isTimelineJumpTargetLanded(placed, container, target)) {
      holdLanded(placed.rowEl);
      return "landed";
    }
    return "settling";
  });

  const isTailRow = useStableCallback((messageId: string): boolean => {
    if (rows.length === 0) return false;
    const index = findTimelineJumpRowIndex(rows, messageId, filteredBlockAliases);
    if (index !== rows.length - 1) return false;
    if (commentTargetsByBlockId.has(messageId)) return false;
    return true;
  });

  useLayoutEffect(() => {
    timelineJumpRef.current = { scrollToMessage, isTailRow };
    return () => { timelineJumpRef.current = null; };
  }, [isTailRow, scrollToMessage, timelineJumpRef]);

  // Cached history can finish loading before this scroll root mounts. In that
  // case the shell deferred the jump and no further history change will wake it.
  useLayoutEffect(() => {
    if (timelineScrollRoot && openingJumpTarget?.messageId) stableOnJumpCanLand();
  }, [timelineScrollRoot, openingJumpTarget?.messageId, stableOnJumpCanLand]);

  const olderPrefetchThresholdPx = Math.max(
    2_400,
    Math.round((timelineScrollRoot?.clientHeight ?? 800) * 3),
  );

  const armPrependSettle = useCallback(() => {
    cancelPrependSettle();
    prependSettlingRef.current = true;
    prependSettleFramesRef.current.f1 = requestAnimationFrame(() => {
      prependSettleFramesRef.current.f2 = requestAnimationFrame(() => {
        prependSettlingRef.current = false;
      });
    });
  }, [prependSettleFramesRef, prependSettlingRef, cancelPrependSettle]);

  // A wheel/tap can arrive on the first painted preview, before Virtuoso
  // owns its rows. Remember that intent for this visit only. Prepending now
  // would skip the live reading anchor (`!opening`) and shift the preview.
  const pendingCapGestureRef = useRef<string | null>(null);
  const requestOlderHistoryIfEligible = useStableCallback(() => {
    if (
      loading ||
      olderLoading ||
      olderLoadFailed ||
      prependSettlingRef.current ||
      !hasOlderMessages ||
      timeline.length === 0 ||
      !timelineUserGestureRef.current
    ) return;
    if (opening && capTailSpacerActive) {
      pendingCapGestureRef.current = openingVisitKey;
      return;
    }
    pendingCapGestureRef.current = null;
    // Arm settle synchronously before firing `onNearTop` so a synchronous RAM
    // staged-page prepend cannot chain into a second load on the immediate scroll event.
    lastOlderRequestAtRef.current = performance.now();
    postPrependWaitForUpwardGestureRef.current = true;
    armPrependSettle();
    stableOnNearTop();
  });

  useLayoutEffect(() => {
    if (pendingCapGestureRef.current !== openingVisitKey || !capTailSpacerActive) {
      pendingCapGestureRef.current = null;
      return;
    }
    if (opening) return;
    const frame = requestAnimationFrame(() => {
      if (pendingCapGestureRef.current !== openingVisitKey) return;
      pendingCapGestureRef.current = null;
      requestOlderHistoryIfEligible();
    });
    return () => cancelAnimationFrame(frame);
  }, [capTailSpacerActive, opening, openingVisitKey, requestOlderHistoryIfEligible]);

  const cancelPendingTailPinRef = useRef<(() => void) | null>(null);
  const handleTimelineScrollGesture = useStableCallback(() => {
    jumpStartRef.current = null;
    jumpScrollTargetRef.current = null;
    timelineUserGestureRef.current = true;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelAutoFillPin();
    cancelPendingTailPinRef.current?.();
    stableOnScrollGesture();
    if (timelineScrollRoot && timelineScrollRoot.scrollTop <= olderPrefetchThresholdPx) {
      requestOlderHistoryIfEligible();
    }
  });
  const handleTimelineScrollStart = useStableCallback(() => {
    clearPointerDownEditIntent(timelineScrollRef.current?.ownerDocument);
    if (settling && !capTailSpacerActive) handleOpeningSettled();
  });
  const handleTimelineKeyDown = useStableCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowUp" || event.key === "PageUp" || event.key === "Home") {
      handleTimelineScrollGesture();
      handleTimelineScrollStart();
    }
  });
  const handleTimelinePointerDown = useStableCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget;
    if (event.target === target && event.clientX >= target.getBoundingClientRect().left + target.clientWidth) {
      handleTimelineScrollGesture();
      handleTimelineScrollStart();
    }
  });

  const { prependedCount, nextFirstItemIndex: nextTimelineFirstItemIndex } = resolveNextFirstItemIndex(
    previousTimelineRef.current, channel?.id, rows, timelineFirstItemIndex,
  );
  const nonTailStructureChanged = hasNonTailRowStructureChange(
    previousTimelineRef.current, channel?.id, rows,
  );
  useEffect(() => {
    if (!SCROLLING_MOVES_NO_ROWS || !hasOlderMessages || !olderLoading || opening || !channel?.id || !timelineScrollRoot) {
      setIosOlderSkeletonChannelId(null);
      return;
    }
    const controller = new AbortController();
    const channelId = channel.id;
    void timelineScrollRest(timelineScrollRoot, controller.signal).then(() => {
      if (!controller.signal.aborted) setIosOlderSkeletonChannelId(channelId);
    });
    return () => {
      controller.abort();
    };
  }, [setIosOlderSkeletonChannelId, channel?.id, hasOlderMessages, olderLoading, opening, timelineScrollRoot]);
  const wasShowingOlderSkeleton =
    previousOlderSkeletonRef.current.channelId === channel?.id &&
    previousOlderSkeletonRef.current.visible;
  // Only mount the older-history skeleton when the scrollport strictly overflows
  // (`scrollHeight > clientHeight`): when content fits within the viewport, CSS
  // clamps `scrollHeight === clientHeight` (`maxScrollTop === 0`), so inserting
  // a top skeleton cannot be absorbed by `scrollTop` and shifts visible rows down.
  const canCompensateOlderSkeleton = Boolean(
    wasShowingOlderSkeleton ||
    (timelineScrollRoot && timelineScrollRoot.scrollHeight > timelineScrollRoot.clientHeight),
  );
  const showOlderSkeleton = Boolean(
    hasOlderMessages &&
    olderLoading &&
    !opening &&
    canCompensateOlderSkeleton &&
    (!SCROLLING_MOVES_NO_ROWS || iosOlderSkeletonChannelId === channel?.id),
  );
  const olderSkeletonChanged =
    previousOlderSkeletonRef.current.channelId === channel?.id &&
    previousOlderSkeletonRef.current.visible !== showOlderSkeleton;
  const willPrependAnchor =
    !opening && !holdingForViewportFill && !openingNeedsLocalExpansion && (prependedCount > 0 || nonTailStructureChanged);
  const unmountingOlderSkeletonHeightPx =
    olderSkeletonChanged && !showOlderSkeleton
      ? (olderSkeletonHostRef.current?.getBoundingClientRect().height ?? 0)
      : 0;
  if (willPrependAnchor) {
    readingAnchor.snapshot(rows);
  } else if (olderSkeletonChanged && !opening) {
    readingAnchor.snapshotHeaderShift(showOlderSkeleton);
  }
  const handleOlderSkeletonLayoutCommit = useStableCallback((visible: boolean) => {
    const applied = readingAnchor.applyHeaderShift(visible);
    if (applied !== 0 && timelineScrollRoot) {
      lastObservedTimelineScrollTopRef.current = timelineScrollRoot.scrollTop;
    }
  });
  useLayoutEffect(() => {
    previousTimelineRef.current = {
      channelId: channel?.id,
      itemIds: rows.map((m) => m.id),
      itemMemberKeys: rows.map(timelineRowMemberKeys),
    };
    previousOlderSkeletonRef.current = {
      channelId: channel?.id,
      visible: showOlderSkeleton,
    };
    if (prependedCount > 0) {
      // Hold near-top pagination until Virtuoso's 2-frame prepend `scrollBy` +
      // `recalcInProgress` settle completes so pre-shift `scrollTop` cannot chain
      // a runaway second page load. Stored in a ref so the synchronous
      // `setTimelineFirstItemIndex` re-render below never cancels the settle guard.
      postPrependWaitForUpwardGestureRef.current = true;
      armPrependSettle();
    }
    if (willPrependAnchor) {
      readingAnchor.apply(rows, {
        expectedHeaderShrinkPx: unmountingOlderSkeletonHeightPx,
        resolveRowId: resolveTimelineAnchorRowId,
        onMissingAnchor: (rowId, offset) => {
          const list = timelineVirtuosoRef.current;
          if (!list || !rowId.startsWith("message:")) return;
          const rawId = rowId.slice("message:".length);
          const index = rows.findIndex(
            (row) => messageAnchorId(row) === rowId || timelineRowMemberKeys(row).includes(rawId),
          );
          if (index < 0 || index >= listRows.length) return;
          const scrollRoot = timelineScrollRef.current;
          if (index === rows.length - 1 && scrollRoot && offset >= scrollRoot.clientHeight * 0.5) {
            list.scrollToIndex({ index, align: "end" });
            return;
          }
          list.scrollToIndex({ index, align: "start", offset: -Math.round(offset) });
        },
      });
    }
    if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
  }, [
    postPrependWaitForUpwardGestureRef, previousOlderSkeletonRef, previousTimelineRef, setTimelineFirstItemIndex, timelineVirtuosoRef,
    armPrependSettle,
    channel?.id,
    nextTimelineFirstItemIndex,
    listRows.length,
    nonTailStructureChanged,
    opening,
    prependedCount,
    readingAnchor,
    resolveTimelineAnchorRowId,
    rows,
    showOlderSkeleton,
    timelineFirstItemIndex,
    timelineScrollRef,
    unmountingOlderSkeletonHeightPx,
    willPrependAnchor,
  ]);

  const hasTimelineRows = timeline.length > 0;
  // When an initial tail still folds/filters shorter than the viewport while
  // older history exists (e.g. live collapse after open), automatically fill
  // upward unless opening viewport fill already hit its bounded round cap.
  useEffect(() => {
    if (
      !hasOlderMessages ||
      loading ||
      olderLoading ||
      olderLoadFailed ||
      opening ||
      settling ||
      openingFillExhausted ||
      !hasTimelineRows ||
      !timelineScrollRoot ||
      timelineUserGestureRef.current ||
      !wasNearBottomRef.current
    ) return;
    if (autoFillStateRef.current.channelId !== channel?.id) {
      autoFillStateRef.current = { channelId: channel?.id, count: 0 };
    }
    if (autoFillStateRef.current.count >= 2) return;
    let cancelled = false;
    let f1 = 0;
    let f2 = 0;
    f1 = requestAnimationFrame(() => {
      if (cancelled) return;
      f2 = requestAnimationFrame(() => {
        if (
          cancelled ||
          prependSettlingRef.current ||
          timelineUserGestureRef.current ||
          !wasNearBottomRef.current ||
          autoFillStateRef.current.count >= 2
        ) return;
        const effectiveContentHeight = timelineScrollRoot.scrollHeight;
        // A full screen already has a reading position. Leave the prefetched
        // page staged until a gesture instead of remeasuring a visible tail.
        if (effectiveContentHeight <= timelineScrollRoot.clientHeight + 1) {
          autoFillStateRef.current.count += 1;
          stableOnNearTop();
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(f1);
      cancelAnimationFrame(f2);
    };
  }, [
    autoFillStateRef, prependSettlingRef, timelineUserGestureRef,
    channel?.id,
    hasOlderMessages,
    hasTimelineRows,
    loading,
    olderLoadFailed,
    olderLoading,
    opening,
    openingFillExhausted,
    rows.length,
    settling,
    stableOnNearTop,
    timeline.length,
    timelineScrollRoot,
  ]);

  // Chained near-top pagination after a page finishes or eligibility arrives:
  // wait 3 frames so Virtuoso's 2-frame prepend `scrollBy` + `recalcInProgress`
  // settle updates `scrollTop` before checking whether the reader is still near top.
  useEffect(() => {
    if (
      !hasOlderMessages ||
      loading ||
      olderLoading ||
      olderLoadFailed ||
      opening ||
      !hasTimelineRows ||
      !timelineScrollRoot ||
      !timelineUserGestureRef.current
    ) return;
    let cancelled = false;
    let f1 = 0;
    let f2 = 0;
    let f3 = 0;
    f1 = requestAnimationFrame(() => {
      if (cancelled) return;
      f2 = requestAnimationFrame(() => {
        if (cancelled) return;
        f3 = requestAnimationFrame(() => {
          if (cancelled || prependSettlingRef.current) return;
          if (postPrependWaitForUpwardGestureRef.current && timelineScrollRoot.scrollTop > 200) return;
          const postPrependTopThresholdPx = Math.round((timelineScrollRoot.clientHeight || 800) * 0.5);
          if (timelineScrollRoot.scrollTop <= postPrependTopThresholdPx) {
            requestOlderHistoryIfEligible();
          }
        });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(f1);
      cancelAnimationFrame(f2);
      cancelAnimationFrame(f3);
    };
  }, [postPrependWaitForUpwardGestureRef, prependSettlingRef, timelineUserGestureRef, hasOlderMessages, hasTimelineRows, loading, olderLoadFailed, olderLoading, olderPrefetchThresholdPx, opening, requestOlderHistoryIfEligible, timeline.length, timelineScrollRoot]);

  const handleTimelineAtTopStateChange = useStableCallback((atTop: boolean) => {
    if (atTop && !postPrependWaitForUpwardGestureRef.current) requestOlderHistoryIfEligible();
  });

  const pendingVisibleScopeRef = useRef<{ channelId: string; invocationIds: string[]; agentIds: string[] } | null>(null);
  const visibleScopeSeededChannelRef = useRef<string | undefined>(undefined);
  const visibleScopeTimerRef = useRef<number | null>(null);
  const flushVisibleScopes = useCallback(() => {
    if (visibleScopeTimerRef.current !== null) {
      window.clearTimeout(visibleScopeTimerRef.current);
      visibleScopeTimerRef.current = null;
    }
    const pending = pendingVisibleScopeRef.current;
    if (!pending) return;
    pendingVisibleScopeRef.current = null;
    startTransition(() => {
      setVisibleInvocationScope((prev) => heldScope(prev, pending.channelId, pending.invocationIds));
      setVisibleAgentScope((prev) => heldScope(prev, pending.channelId, pending.agentIds));
    });
  }, [setVisibleAgentScope, setVisibleInvocationScope,]);
  useEffect(() => () => {
    if (visibleScopeTimerRef.current !== null) {
      window.clearTimeout(visibleScopeTimerRef.current);
      visibleScopeTimerRef.current = null;
    }
    pendingVisibleScopeRef.current = null;
  }, [channel?.id]);

  const reportRenderedRows = useStableCallback((items: readonly { data?: TimelineItem }[]) => {
    if (channel?.id) {
      const { invocationIds, agentIds } = collectVisibleRowScopes(items, timelineById);
      pendingVisibleScopeRef.current = { channelId: channel.id, invocationIds, agentIds };
      if (visibleScopeSeededChannelRef.current !== channel.id) {
        visibleScopeSeededChannelRef.current = channel.id;
        flushVisibleScopes();
      } else {
        if (visibleScopeTimerRef.current !== null) window.clearTimeout(visibleScopeTimerRef.current);
        visibleScopeTimerRef.current = window.setTimeout(flushVisibleScopes, 150);
      }
    }
    for (const [cid, seq] of computeExposedHighWater(items, channel?.id)) stableOnMessageExposed(cid, seq);
  });

  // Virtuoso reports only list items. The footer mounts independently, so
  // subscribe on its own commit and feed both surfaces to the same exposure
  // and invocation/page-edit scope calculation.
  const renderedList = useRef<readonly ListItem<TimelineItem>[]>([]);
  const visibleReplies = useRef<readonly { data: TimelineItem }[]>([]);
  const handleTimelineItemsRendered = useStableCallback((items: ListItem<TimelineItem>[]) => {
    renderedList.current = items;
    reportRenderedRows(visibleReplies.current.length ? [...items, ...visibleReplies.current] : items);
  });
  const observeEditorReplies = useCallback((host: HTMLDivElement | null) => {
    if (!host || !timelineScrollRoot) return;
    const byId = new Map(rowsAfterEditor.map((row) => [row.id, row]));
    const visible = new Set<TimelineItem>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const row = byId.get(entry.target.getAttribute(TIMELINE_ROW_ID_ATTRIBUTE) ?? "");
        if (!row) continue;
        if (entry.isIntersecting) visible.add(row);
        else visible.delete(row);
      }
      visibleReplies.current = Array.from(visible, (data) => ({ data }));
      reportRenderedRows([...renderedList.current, ...visibleReplies.current]);
    }, { root: timelineScrollRoot });
    for (const row of host.querySelectorAll(`[${TIMELINE_ROW_ID_ATTRIBUTE}]`)) observer.observe(row);
    return () => {
      observer.disconnect();
      visibleReplies.current = [];
    };
  }, [reportRenderedRows, rowsAfterEditor, timelineScrollRoot]);

  return {
    stableTimelineItemKey, opening, settling, tailHandedOver, tailMounted, newestRowId, arrivedAt,
    focusIndex, openingStart, openingRows, openingIncludesHeader, openingViewportHeightPx,
    resolvedOpeningMeasure, capTailSpacerActive, storedCapTailSpacerPx, canFillOlderDuringOpening,
    retryOpening, holdOpeningList, openingHoldActive, openingMeasureKey, openingHosts, releaseOpeningHost,
    handleOpeningMeasured, openingRef, tailHandedOverRef, handleOpeningListLanded, handleOpeningSettled,
    setTimelineScrollRoot, wasNearBottomRef, lastObservedTimelineScrollTopRef, jumpStartRef,
    olderPrefetchThresholdPx, requestOlderHistoryIfEligible, cancelPendingTailPinRef,
    handleTimelineScrollGesture, handleTimelineScrollStart, handleTimelineKeyDown,
    handleTimelinePointerDown, nextTimelineFirstItemIndex, showOlderSkeleton,
    handleOlderSkeletonLayoutCommit, handleTimelineAtTopStateChange, handleTimelineItemsRendered,
    observeEditorReplies,
  };
}
