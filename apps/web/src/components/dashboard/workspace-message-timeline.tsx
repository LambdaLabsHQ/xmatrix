"use client";

import {
  computeMergedBlockBody,
  findLastCoEditableRow
} from "@/components/document/document-flow-continuity";
import {
  DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS,
  DOCUMENT_TAIL_TRIGGER_TEXT_CLASS,
  DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS,
} from "@/components/document/document-layout-contract";
import type { FlowSelectionDeletePlan } from "@/components/document/flow-selection-delete-plan";
import { useFlowSelectionDelete, type RangeComment } from "@/components/document/use-flow-selection-delete";
import { SelectionToolbarPopover } from "@/components/ui/selection-toolbar-popover";
import { LiveChannelVoiceBlock } from "@/components/voice/voice-transcript-block";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { isExtensionInlinePopover } from "@/lib/extension-embed";
import { cn } from "@/lib/utils";
import { ImagePlus } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import { Virtuoso, type Components as VirtuosoComponents } from "react-virtuoso";
import { PageCollaborativeCursor } from "../pages/collaborative-cursor";
import { CursorMotionScopeProvider } from "../pages/cursor-motion";
import { channelTitle } from "./channel-links";
import { openBrowserFileInput, openNativeAttachmentPanel } from "./composer-attachment-picker";
import { isFoldOnlyTimelineRow } from "./conversation-activity-rows";
import { CursorInstancePopover } from "./cursor-instance-popover";
import {
  DocumentJumpToTail
} from "./document-block-controls";
import { FlowActiveMemoryCursorWindows, FlowTimelineMemoryHeader } from "./flow-linked-memory";
import {
  type LiveBlockCaretTarget
} from "./lazy-live-block-editor";
import {
  hasNonEmptyDocumentSelection
} from "./live-block-dom-helpers";
import {
  TAIL_INSERT_ANCHOR_KEY
} from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import {
  ChannelBlockInvocationProvider,
  MentionReadChannelScopeProvider
} from "./mention-read-chip";
import {
  EmptyConversation, MessageTimelineSkeleton,
  TimelineHeightProbe
} from "./message-row-chrome";
import {
  MobileCursorRail
} from "./mobile-cursor-rail";
import { PageReferenceScopeProvider } from "./page-reference-chip";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import { AnsweredQuestionnairesProvider } from "./questionnaire-card";
import {
  selectedAnchorQuoteRange
} from "./reduction-request";
import { ReductionRequestSelectionPopover } from "./reduction-request-selection";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME
} from "./row-frames";
import {
  adoptTimelineRowHost,
  TIMELINE_OPENING_ROW_ATTRIBUTE,
  TimelineOpeningTail,
  TimelineRowSlot
} from "./timeline-opening-tail";
import {
  EMPTY_HEIGHT_ESTIMATES,
  TAIL_TRIGGER_ATTACH_HIDDEN_DESKTOP_CLASS_NAME,
  TAIL_TRIGGER_BUTTON_CLASS_NAME,
  TAIL_TRIGGER_INNER_FLOW_CLASS_NAME,
  TAIL_TRIGGER_TEXT_HIDDEN_DESKTOP_CLASS_NAME,
  TIMELINE_SCROLLER_BASE_CLASS_NAME,
  TIMELINE_SCROLLER_SETTLING_CLASS_NAME,
  TIMELINE_TOP_SLOT_FLOW_CLASS_NAME
} from "./timeline-precompute-cache";
import {
  estimateTimelineRowHeight
} from "./timeline-view-model";
import { TimelineVirtuosoScroller } from "./timeline-virtuoso-scroller";
import { useDocumentRows } from "./use-document-rows";
import { useDocumentViewport } from "./use-document-viewport";
import { useFlowDocument } from "./use-flow-document";
import {
  WORKING_CURSOR_STRIP_CLASS_NAME,
  WorkingCursorEdgeCounter
} from "./working-cursor-row";
import {
  TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS,
  TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX
} from "./workspace-shell-constants";
import {
  isTimelineNearBottom, scrollTimelineToBottom,
  useStableCallback
} from "./workspace-shell-helpers";
import { type TimelineItem } from "./workspace-shell-message-model";

const MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX = { top: 320, bottom: 240 };
export { timelineBelongsToChannel } from "./timeline-view-model";
export type { TimelineJumpHandle, TimelineJumpOptions, TimelineJumpOutcome } from "./use-flow-document";
export type { TimelineItem } from "./workspace-shell-message-model";
interface TimelineVirtuosoContext {
  header: ReactNode;
  footer: ReactNode;
}
const TIMELINE_VIRTUOSO_COMPONENTS: VirtuosoComponents<TimelineItem, TimelineVirtuosoContext> = {
  Header: ({ context }) => context.header,
  Footer: ({ context }) => context.footer,
  Scroller: TimelineVirtuosoScroller,
};

const exactTimelineRowHeight = (row: HTMLElement): number => row.getBoundingClientRect().height;

export const MessageTimeline = memo(function MessageTimeline(props: Parameters<typeof useFlowDocument>[0]) {
  const model = useFlowDocument(props);
  const viewport = useDocumentViewport(model);
  const rendered = useDocumentRows(model, viewport);
  const {
    catalogChannel, isJoined, loading, timeline, hasWorkDock, hasChannels, olderLoading, error,
    timelineScrollRef, messagesEndRef, onInterruptAgentInstance, onHandoffCursorInstance,
    onComposeMention, inPageMargin, compactLayout, mobileHeaderSlot, documentHeaderSlot,
    desktopDocumentFlow, draftChannelMode, provisional, onOpenTailDraft, onFocusTailComposer,
    timelineEditBridgeRef, channel, activeLiveEdit, setActiveLiveEdit, focusedLiveBlockId,
    setFocusedLiveBlockId, activeLiveInsert, setActiveLiveInsert, timelineListKey,
    openingVirtuosoReadyKey, effectiveAgentScopeIds, loadingPageEdits, timelineById,
    setActiveReductionComposer, messageById, inlineEditingActiveRef, isRowStreaming, openLiveEditBlock,
    focusSubmittedEdit, stableOnEdit, stableOnRecall, stableOnOpenAgentTrace, stableOnOpenHumanProfile,
    stableOnJumpToMessage, stableOnScrollPositionChange, timelineVirtuosoRef, timelineScrollRoot,
    timelineUserGestureRef, postPrependWaitForUpwardGestureRef, prependSettlingRef, lastOlderRequestAtRef,
    cancelAutoFillPin, hasTimelineContent, mobileCursorRailEnabled, openCursorPopover, closeCursorPopover,
    cursorInstancesById, resolveRemoteDraftPresentation, crdtSessionPool, rows, tailAgentCursors,
    memoryOwnerEligibleIds, pendingPlacement, linkedMemoryAssignment, activeLiveMemoryItems,
    remoteInsertDraftsMap, openRedexes, jumpToNextOpenRedex, readingAnchor, canCommentOnRow,
    effectiveTailSlot, hasSuppressedTailBlock, tailDraftHostRef, tailDraftHost, emptyTailSlotRef,
    openingTailSlotRef, virtuosoTailSlotRef, leadingSuppressedTail, editorAboveReplies, listRows,
    rowsAfterEditor, hasEditorAtEnd, initialOpeningAnchor, openingLocalOutbox,
  } = model;
  const {
    stableTimelineItemKey, opening, settling, tailHandedOver, tailMounted, newestRowId, focusIndex,
    openingStart, openingRows, openingIncludesHeader, openingViewportHeightPx, resolvedOpeningMeasure,
    capTailSpacerActive, canFillOlderDuringOpening, retryOpening, holdOpeningList, openingHoldActive,
    openingMeasureKey, openingHosts, releaseOpeningHost, handleOpeningMeasured, openingRef,
    tailHandedOverRef, handleOpeningListLanded, handleOpeningSettled, setTimelineScrollRoot,
    wasNearBottomRef, lastObservedTimelineScrollTopRef, jumpStartRef, olderPrefetchThresholdPx,
    requestOlderHistoryIfEligible, cancelPendingTailPinRef, handleTimelineScrollGesture,
    handleTimelineScrollStart, handleTimelineKeyDown, handleTimelinePointerDown,
    nextTimelineFirstItemIndex, handleTimelineAtTopStateChange, handleTimelineItemsRendered,
    observeEditorReplies,
  } = viewport;
  const {
    mentionReadScope, channelBlockInvocationSource, pageReferenceScope, timelineFooterClassName,
    documentHeader, timelineHeader, handleCursorFlagClick, cursorPartition, aboveOffscreenItems,
    belowOffscreenItems, inspectedMobileActorKey, mobileCursorRailItems, handleMobileRailJump,
    handleMobileRailInspect, transactions, saveMergedText, removeMergedSource, mergeSavedInsert,
    renderTimelineRow,
  } = rendered;


  const openingRowHeights = resolvedOpeningMeasure?.rowHeights;
  const measuredRowHeights = openingRowHeights ? Array.from(openingRowHeights.values()) : [];
  const openingFallbackRowHeight = measuredRowHeights.length > 0
    ? measuredRowHeights.reduce((sum, h) => sum + h, 0) / measuredRowHeights.length : 64;

  // A first message still owned by its editor stays pinned in `emptyTailSlotRef`
  // above `<Virtuoso>` even after `xmatrix-summon:<id>` or early Agent replies
  // arrive below it, preserving both document order and uninterrupted focus/IME.
  const tailInList = Boolean(tailDraftHost && rows.length > 0 && !leadingSuppressedTail && timelineScrollRoot);
  const tailHandoverRef = useRef<{ listKey: string; parked: boolean; held: boolean }>({ listKey: "", parked: true, held: false });
  const [, setTailHandoverTick] = useState(0);
  const parkedInEmpty = tailHandoverRef.current.listKey === timelineListKey ? tailHandoverRef.current.parked : true;
  const heldOpeningForHandover = tailHandoverRef.current.listKey === timelineListKey ? tailHandoverRef.current.held : false;
  const effectiveParkedInEmpty = tailInList ? false : parkedInEmpty;
  const keepListForTailHandover = Boolean(tailDraftHost && !tailInList && !effectiveParkedInEmpty && timelineScrollRoot);

  useLayoutEffect(() => {
    if (!tailDraftHost) {
      tailDraftHostRef.current?.remove();
      return;
    }
    if (!tailInList) {
      if (emptyTailSlotRef.current) adoptTimelineRowHost(emptyTailSlotRef.current, tailDraftHost);
      const wasKeepingList = tailHandoverRef.current.listKey === timelineListKey && !tailHandoverRef.current.parked;
      tailHandoverRef.current = { listKey: timelineListKey, parked: true, held: false };
      if (wasKeepingList) setTailHandoverTick((n) => n + 1);
      return;
    }
    tailHandoverRef.current = { listKey: timelineListKey, parked: false, held: tailMounted };
    if (!opening && virtuosoTailSlotRef.current) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHost);
    }
  }, [emptyTailSlotRef, tailDraftHostRef, virtuosoTailSlotRef, opening, tailDraftHost, tailInList, tailMounted, timelineListKey]);

  const hasDesktopTailDraftFlow = desktopDocumentFlow || Boolean(effectiveTailSlot);
  const stableOnAttachTailFiles = useStableCallback((files: readonly File[]) => {
    if (files.length > 0) onOpenTailDraft?.(files);
  });
  const tailAttachInputRef = useRef<HTMLInputElement | null>(null);
  const [tailAttachOwnerId] = useState(() => `tail-attach:${crypto.randomUUID()}`);
  const openTailMediaPicker = useStableCallback(() => {
    if (!onOpenTailDraft) return;
    if (getDesktopBridge()?.nativeAttachmentOpenPanel) {
      openNativeAttachmentPanel({
        multiple: true,
        origin: { ownerId: tailAttachOwnerId, draftRevision: 0, scope: channel?.id ?? null },
        deliver: (files) => {
          if (files && files.length > 0) stableOnAttachTailFiles(Array.from(files));
        },
      });
      return;
    }
    openBrowserFileInput(tailAttachInputRef.current);
  });
  const stableOnFocusTailComposer = useStableCallback(() => {
    if (hasEditorAtEnd) onFocusTailComposer?.();
  });
  const prevTailFollowRowCountRef = useRef<{ channelId: string | null; count: number; lastRowId?: string }>({
    channelId: channel?.id ?? null,
    count: rows.length,
    lastRowId: newestRowId,
  });
  useLayoutEffect(() => {
    const channelId = channel?.id ?? null;
    const prev = prevTailFollowRowCountRef.current;
    prevTailFollowRowCountRef.current = { channelId, count: rows.length, lastRowId: newestRowId };
    if (
      !timelineScrollRoot ||
      opening ||
      settling ||
      !tailInList ||
      editorAboveReplies ||
      prev.channelId !== channelId ||
      rows.length <= prev.count ||
      !newestRowId ||
      newestRowId === prev.lastRowId ||
      !effectiveTailSlot
    ) {
      return;
    }
    const tailFocused = Boolean(
      typeof document !== "undefined" &&
      document.activeElement instanceof Element &&
      document.activeElement.closest('[data-testid="document-tail-slot"]'),
    );
    if (inlineEditingActiveRef.current) {
      return;
    }
    if (!wasNearBottomRef.current && !tailFocused) {
      return;
    }
    let cancelled = false;
    let frame = 0;
    let frame2 = 0;
    let timer = 0;
    let timer2 = 0;
    const cancelPendingTailPin = () => {
      if (cancelled) return;
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(frame2);
      window.clearTimeout(timer);
      window.clearTimeout(timer2);
      if (cancelPendingTailPinRef.current === cancelPendingTailPin) {
        cancelPendingTailPinRef.current = null;
      }
    };
    cancelPendingTailPinRef.current?.();
    cancelPendingTailPinRef.current = cancelPendingTailPin;
    const pinTailInView = (force = false) => {
      if (cancelled || !wasNearBottomRef.current || inlineEditingActiveRef.current) return;
      const activeRow = typeof document !== "undefined" && document.activeElement instanceof Element
        ? document.activeElement.closest("[id^='message:']")
        : null;
      if (activeRow) return;
      const root = timelineScrollRef.current;
      if (!root) return;
      const maxScrollTop = Math.max(0, root.scrollHeight - root.clientHeight);
      if (!force && maxScrollTop - root.scrollTop <= 2) {
        wasNearBottomRef.current = true;
        return;
      }
      readingAnchor.setReadingMode(false);
      readingAnchor.release();
      // Only invoke Virtuoso's `scrollToIndex` when far above the tail: `align: "end"` on `"LAST"`
      // targets the row ABOVE the footer spacer, which otherwise pulls `scrollTop` upward and back
      // down on every arriving message and remounts rows at the top of the overscan window.
      if (rows.length > 0 && maxScrollTop - root.scrollTop > root.clientHeight) {
        timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
      }
      root.scrollTop = root.scrollHeight;
      wasNearBottomRef.current = true;
    };
    // Wait for Frame 1 ResizeObserver (which runs after Frame 1 rAF) so Virtuoso
    // replaces its defaultItemHeight estimate with the new row's measured height
    // before we pin scrollTop; scrolling in Frame 1 rAF overshoots and remounts top rows.
    frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      frame2 = window.requestAnimationFrame(() => pinTailInView());
    });
    timer = window.setTimeout(() => pinTailInView(), 80);
    timer2 = window.setTimeout(() => pinTailInView(), 220);
    return cancelPendingTailPin;
  }, [cancelPendingTailPinRef, inlineEditingActiveRef, timelineVirtuosoRef, wasNearBottomRef, channel?.id, editorAboveReplies, effectiveTailSlot, messagesEndRef, newestRowId, opening, readingAnchor, rows.length, settling, tailInList, timelineScrollRef, timelineScrollRoot]);

  const jumpToTailDraft = useStableCallback(() => {
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    wasNearBottomRef.current = true;
    const scrollRoot = timelineScrollRef.current;
    if (rows.length > 0) {
      timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
    }
    if (scrollRoot) {
      scrollRoot.scrollTop = scrollRoot.scrollHeight;
      scrollTimelineToBottom(scrollRoot, messagesEndRef.current);
      stableOnScrollPositionChange(true, scrollRoot.scrollTop);
    }
    stableOnFocusTailComposer();
    if (typeof window !== "undefined") {
      const settleTailBottom = (withIndex: boolean) => {
        const currentRoot = timelineScrollRef.current;
        if (!currentRoot) return;
        readingAnchor.setReadingMode(false);
        readingAnchor.release();
        if (withIndex && rows.length > 0) {
          timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
        }
        currentRoot.scrollTop = currentRoot.scrollHeight;
        scrollTimelineToBottom(currentRoot, messagesEndRef.current);
        if (hasEditorAtEnd) {
          currentRoot.querySelector<HTMLElement>('[data-testid="document-tail-slot"]')?.scrollIntoView({ block: "end" });
          currentRoot.scrollTop = currentRoot.scrollHeight;
        }
        wasNearBottomRef.current = true;
        stableOnScrollPositionChange(true, currentRoot.scrollTop);
        stableOnFocusTailComposer();
      };
      window.requestAnimationFrame(() => {
        settleTailBottom(true);
        window.requestAnimationFrame(() => {
          settleTailBottom(false);
          window.setTimeout(() => settleTailBottom(false), 80);
          window.setTimeout(() => settleTailBottom(false), 200);
        });
      });
    }
  });

  useEffect(() => {
    if (!hasDesktopTailDraftFlow || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "End" || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='textbox'], [role='dialog']")) return;
      event.preventDefault();
      jumpToTailDraft();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasDesktopTailDraftFlow, jumpToTailDraft]);

  const [tailDraftBelowViewport, setTailDraftBelowViewport] = useState(false);
  useEffect(() => {
    const anchor = editorAboveReplies ? messagesEndRef.current : tailDraftHost ?? messagesEndRef.current;
    if (!hasDesktopTailDraftFlow || !anchor || !timelineScrollRoot || opening || settling) {
      setTailDraftBelowViewport(false);
      return;
    }
    const update = () => {
      scheduler.markRan();
      const distanceFromBottom = timelineScrollRoot.scrollHeight - timelineScrollRoot.scrollTop - timelineScrollRoot.clientHeight;
      if (distanceFromBottom <= 120 || isTimelineNearBottom(timelineScrollRoot)) {
        setTailDraftBelowViewport(false);
        return;
      }
      const rootRect = timelineScrollRoot.getBoundingClientRect();
      const tailRect = anchor.getBoundingClientRect();
      setTailDraftBelowViewport((editorAboveReplies ? tailRect.bottom : tailRect.top) >= rootRect.bottom - 8);
    };
    const scheduler = createPostPaintScheduler(update, 64);
    scheduler.enqueue();
    timelineScrollRoot.addEventListener("scroll", scheduler.schedule, { passive: true });
    // ResizeObserver already fires strictly post-layout before paint (0ms cached read).
    const resize = new ResizeObserver(update);
    resize.observe(timelineScrollRoot);
    resize.observe(anchor);
    return () => {
      scheduler.cancel();
      timelineScrollRoot.removeEventListener("scroll", scheduler.schedule);
      resize.disconnect();
    };
  }, [editorAboveReplies, hasDesktopTailDraftFlow, messagesEndRef, opening, rows.length, settling, tailDraftHost, timelineScrollRoot]);

  const openingFooterMinHeight = opening && !tailHandedOver && tailDraftHost && resolvedOpeningMeasure
    ? resolvedOpeningMeasure.footerHeight
    : undefined;
  const attachOpeningTailSlot = useCallback((slot: HTMLDivElement | null) => {
    openingTailSlotRef.current = slot;
    if (slot && tailDraftHost && openingRef.current && !tailHandedOverRef.current) {
      adoptTimelineRowHost(slot, tailDraftHost);
    }
  }, [openingRef, openingTailSlotRef, tailHandedOverRef, tailDraftHost]);
  const attachVirtuosoTailSlot = useCallback((slot: HTMLDivElement | null) => {
    virtuosoTailSlotRef.current = slot;
    if (slot && tailDraftHost && tailInList && !openingRef.current) {
      adoptTimelineRowHost(slot, tailDraftHost);
    }
  }, [openingRef, virtuosoTailSlotRef, tailDraftHost, tailInList]);

  const applyFlowSelectionDeletePlan = useStableCallback((plan: FlowSelectionDeletePlan) => {
    const destination = plan.movedSuffixFrom ? plan.ops[0] : undefined;
    const target = destination && timelineById.get(destination.blockId);
    if (destination && (!target || destination.kind !== "edit")) return;
    if (destination && channel?.id) crdtSessionPool.evict(channel.id, destination.blockId);
    const saved = destination?.kind === "edit" && target
      ? saveMergedText(target, destination.nextBody, destination.baseBody) : undefined;
    for (const op of plan.ops) {
      if (op === destination) continue;
      const item = timelineById.get(op.blockId);
      if (!item) continue;
      if (channel?.id) crdtSessionPool.evict(channel.id, op.blockId);
      if (op.blockId === plan.movedSuffixFrom) {
        removeMergedSource(item, saved);
      } else if (op.kind === "edit") {
        void saveMergedText(item, op.nextBody, op.baseBody);
      } else {
        stableOnRecall(item);
      }
    }
    if (plan.focusBlockId) {
      focusSubmittedEdit(plan.focusBlockId, plan.focusCaretOffset, plan.focusBodyOverride);
    } else {
      setActiveLiveEdit(null);
      setFocusedLiveBlockId(null);
    }
  });

  const [rangeComment, setRangeComment] = useState<RangeComment | null>(null);

  useFlowSelectionDelete({
    containerRef: timelineScrollRef,
    openingTailMounted: tailMounted,
    enabled: Boolean(isJoined && !provisional && !inPageMargin && channel?.id),
    onReplace: transactions.replace,
    onSelection: setRangeComment,
    rows,
    isRowStreaming,
    onApplyPlan: applyFlowSelectionDeletePlan,
  });

  useEffect(() => {
    if (!timelineEditBridgeRef) return;
    timelineEditBridgeRef.current = {
      openBlockEdit: (blockId, caret, initialBodyOverride, initialBaselineBody, initialFiles) => (
        openLiveEditBlock(blockId, caret, initialBodyOverride, initialBaselineBody, initialFiles)
      ),
      closeInlineDrafts: () => {
        setActiveLiveEdit(null);
        setActiveLiveInsert(null);
        setActiveReductionComposer(null);
      },
      focusLastCoEditable: (caret: LiveBlockCaretTarget) => {
        const last = findLastCoEditableRow(rows, isRowStreaming);
        if (!last?.messageId) return false;
        openLiveEditBlock(last.messageId, caret);
        return true;
      },
      mergeTailWithLastCoEditable: (tailBody: string, boundBlockId?: string) => {
        if (boundBlockId) return mergeSavedInsert(boundBlockId, tailBody);
        const last = findLastCoEditableRow(rows, isRowStreaming);
        if (!last?.messageId) return false;
        if (!tailBody.trim()) {
          openLiveEditBlock(last.messageId, { kind: "end" });
          return true;
        }
        const { merged, joinOffset } = computeMergedBlockBody(last.body, tailBody);
        if (channel?.id) crdtSessionPool.evict(channel.id, last.messageId);
        void stableOnEdit(last, merged, { baseBody: last.body });
        focusSubmittedEdit(last.messageId, joinOffset, merged);
        return true;
      },
    };
    return () => {
      timelineEditBridgeRef.current = null;
    };
  }, [setActiveLiveEdit, setActiveLiveInsert, setActiveReductionComposer, channel?.id, crdtSessionPool, focusSubmittedEdit, isRowStreaming, mergeSavedInsert, openLiveEditBlock, rows, stableOnEdit, timelineEditBridgeRef]);

  const showDesktopTailTrigger = Boolean(desktopDocumentFlow && !hasEditorAtEnd && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  // The inline card already sizes itself to its editor. A desktop refocus
  // target below that editor would push the quote off the top on scroll-to-end.
  const showDesktopTailRefocusSpacer = Boolean(
    desktopDocumentFlow && hasEditorAtEnd && !activeLiveInsert && onOpenTailDraft && channel && isJoined && !isExtensionInlinePopover(),
  );
  const showUnjoinedTailNotice = Boolean(desktopDocumentFlow && channel && !isJoined && !provisional);
  const quietTailCueVisibleOnAll = compactLayout || inPageMargin;
  const openOrFocusTailDraft = useStableCallback(() => {
    if (!desktopDocumentFlow || !onOpenTailDraft || !channel || !isJoined) return;
    if (hasNonEmptyDocumentSelection()) return;
    if (hasEditorAtEnd && onFocusTailComposer?.()) return;
    onOpenTailDraft();
  });
  const handleTimelineCanvasClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!desktopDocumentFlow || !isJoined) return;
    if (!draftChannelMode && (!onOpenTailDraft || !channel)) return;
    if (
      event.button !== 0
      || hasNonEmptyDocumentSelection()
      || prependSettlingRef.current
      || olderLoading
      || performance.now() - lastOlderRequestAtRef.current < 400
    ) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (
      target.closest(
        ".app-message-row, [data-testid='timeline-underfilled-top-spacer'], [data-testid='timeline-cap-tail-spacer'], [data-live-block-editor-wrap], [data-testid='document-tail-trigger'], [data-testid='message-selection-menu'], [data-testid='block-context-menu'], a, button, input, textarea, select, [role='button'], [role='link'], [role='menu'], [role='listbox'], [role='dialog']",
      )
    ) {
      return;
    }
    if (draftChannelMode) {
      onFocusTailComposer?.();
      return;
    }
    openOrFocusTailDraft();
  };
  const tailAttentionElement = useMemo(() => (
    tailAgentCursors.length > 0 || (activeLiveMemoryItems.length > 0 && channel) ? (
      <div
        data-testid="channel-tail-attention-slot"
        className={cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
          activeLiveMemoryItems.length > 0 && "py-1.5",
        )}
      >
        {channel && activeLiveMemoryItems.length > 0 && (
          <FlowActiveMemoryCursorWindows items={activeLiveMemoryItems} channelId={channel.id} canWriteFlow={isJoined} className="mt-0" />
        )}
        {tailAgentCursors.length > 0 && (
          <div data-cursor-bounds="prose" data-working-cursor-strip="true" className={WORKING_CURSOR_STRIP_CLASS_NAME}>
            {tailAgentCursors.map((placed) => (
              <PageCollaborativeCursor
                key={`agent:${placed.instanceId}`}
                actorKey={`agent:${placed.instanceId}`}
                blockId="__tail__"
                color={placed.descriptor.color}
                actorKind="agent"
                label={placed.descriptor.label}
                statusText={placed.descriptor.verbText}
                face={placed.descriptor.face}
                liveInstanceId={placed.descriptor.liveInstanceId}
                live={!placed.resting}
                parked={placed.resting}
                onFlagClick={(event) =>
                  handleCursorFlagClick(
                    {
                      actorKind: "agent",
                      actorId: placed.instanceId,
                      label: placed.descriptor.label,
                      statusText: placed.descriptor.verbText,
                      face: placed.descriptor.face,
                      color: placed.descriptor.color,
                    },
                    event,
                  )}
              />
            ))}
          </div>
        )}
      </div>
    ) : null
  ), [tailAgentCursors, activeLiveMemoryItems, channel, isJoined, compactLayout, inPageMargin, handleCursorFlagClick]);

  const tailTriggerElement = useMemo(() => (
    showDesktopTailTrigger ? (
      <div
        data-testid="document-tail-trigger"
        role="button"
        tabIndex={0}
        aria-label="Write in document"
        onClick={() => {
          openOrFocusTailDraft();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openOrFocusTailDraft();
          }
        }}
        className={TAIL_TRIGGER_BUTTON_CLASS_NAME}
      >
        <div
          className={
            !compactLayout && !inPageMargin
              ? TAIL_TRIGGER_INNER_FLOW_CLASS_NAME
              : cn(
                  compactLayout
                    ? cn("px-5", DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS)
                    : cn("px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]", DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS),
                  "flex items-center justify-between gap-2",
                )
          }
        >
          <span
            className={!quietTailCueVisibleOnAll ? TAIL_TRIGGER_TEXT_HIDDEN_DESKTOP_CLASS_NAME : DOCUMENT_TAIL_TRIGGER_TEXT_CLASS}
          >
            Write, or @agent…
          </span>
          {onOpenTailDraft && (
            <>
              <input
                ref={tailAttachInputRef}
                type="file"
                multiple
                className="hidden"
                data-testid="document-tail-file-input"
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  const picked = event.currentTarget.files ? Array.from(event.currentTarget.files) : [];
                  event.currentTarget.value = "";
                  if (picked.length > 0) stableOnAttachTailFiles(picked);
                }}
              />
              <button
                type="button"
                aria-label="Attach photo or video"
                title="Attach photo, video, or file"
                data-testid="document-tail-attach"
                data-live-block-attach-trigger="true"
                onClick={(event) => {
                  event.stopPropagation();
                  openTailMediaPicker();
                }}
                className={!quietTailCueVisibleOnAll ? TAIL_TRIGGER_ATTACH_HIDDEN_DESKTOP_CLASS_NAME : DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS}
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    ) : showDesktopTailRefocusSpacer ? (
      <div
        aria-hidden="true"
        className={cn(DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME, "cursor-text")}
      />
    ) : null
  ), [compactLayout, inPageMargin, onOpenTailDraft, openOrFocusTailDraft, openTailMediaPicker, quietTailCueVisibleOnAll, showDesktopTailRefocusSpacer, showDesktopTailTrigger, stableOnAttachTailFiles]);
  const editorReplies = useMemo(() => rowsAfterEditor.length
    ? (
      <div ref={observeEditorReplies}>
        {rowsAfterEditor.map((row, index) => renderTimelineRow(nextTimelineFirstItemIndex + listRows.length + index, row))}
      </div>
    ) : null, [listRows.length, nextTimelineFirstItemIndex, observeEditorReplies, renderTimelineRow, rowsAfterEditor]);
  const sharedTimelineFooterTrailing = useMemo(() => (
    <>
      {editorReplies}
      {remoteInsertDraftsMap.get(TAIL_INSERT_ANCHOR_KEY)?.map((draft) => {
        const presented = resolveRemoteDraftPresentation(draft);
        return (
          <div key={`${draft.actor.id}:${draft.draftId}`} className={cn(!compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
            <RemoteLiveInsertBlock
              draft={draft}
              color={presented.color}
              label={presented.label}
              face={presented.face}
              compactLayout={compactLayout}
            />
          </div>
        );
      })}
      {tailAttentionElement}
      <LiveChannelVoiceBlock channelId={channel?.id ?? null} compactLayout={compactLayout} inPageMargin={inPageMargin} />
      {showUnjoinedTailNotice && (
        <div
          className={cn(
            !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
            compactLayout ? "px-4 py-3" : "px-[var(--mobile-content-inset,1.75rem)] py-3 md:px-[var(--app-doc-inset,1.25rem)]",
            "text-sm text-muted-foreground/70",
          )}
        >
          Join this channel to write.
        </div>
      )}
    </>
  ), [editorReplies, remoteInsertDraftsMap, resolveRemoteDraftPresentation, compactLayout, inPageMargin, tailAttentionElement, channel?.id, showUnjoinedTailNotice]);
  const virtuosoContext = useMemo(() => ({
    header: opening
      ? openingIncludesHeader
        ? <div style={{ height: resolvedOpeningMeasure?.headerHeight ?? 0 }} />
        : <div className="invisible">{timelineHeader}</div>
      : timelineHeader,
    footer: (
      <div
        ref={messagesEndRef}
        className={timelineFooterClassName}
        style={openingFooterMinHeight !== undefined ? { minHeight: openingFooterMinHeight } : undefined}
      >
        <div ref={attachVirtuosoTailSlot} />
        {sharedTimelineFooterTrailing}
        {tailTriggerElement}
        <TimelineHeightProbe />
      </div>
    ),
  }), [
    opening, openingIncludesHeader, resolvedOpeningMeasure, timelineHeader, messagesEndRef,
    timelineFooterClassName, openingFooterMinHeight, attachVirtuosoTailSlot,
    sharedTimelineFooterTrailing, tailTriggerElement,
  ]);

  const shouldMountVirtuoso = Boolean(
    (hasTimelineContent || keepListForTailHandover)
    && !holdOpeningList
    && (!opening || keepListForTailHandover || (!openingHoldActive && openingVirtuosoReadyKey === timelineListKey))
    && timelineScrollRoot,
  );
  const computeTimelineItemKey = useCallback((_index: number, message: TimelineItem) => stableTimelineItemKey(message), [stableTimelineItemKey]);
  const timelineHeightEstimates = useMemo(
    () => (shouldMountVirtuoso
      ? listRows.map((row) => resolvedOpeningMeasure?.rowHeights.get(stableTimelineItemKey(row)) ?? estimateTimelineRowHeight(row))
      : EMPTY_HEIGHT_ESTIMATES),
    [resolvedOpeningMeasure?.rowHeights, listRows, shouldMountVirtuoso, stableTimelineItemKey],
  );
  const rowEntryById = useMemo(
    () => {
      if (openingHosts.size === 0) return null;
      if (opening && !shouldMountVirtuoso) {
        return new Map(openingRows.map((item, idx) => [stableTimelineItemKey(item), { item, index: openingStart + idx }] as const));
      }
      return new Map(rows.map((item, idx) => [stableTimelineItemKey(item), { item, index: idx }] as const));
    },
    [opening, openingHosts.size, openingRows, openingStart, rows, shouldMountVirtuoso, stableTimelineItemKey],
  );
  const renderVirtuosoItem = useCallback((index: number, message: TimelineItem) => {
    const rowKey = stableTimelineItemKey(message);
    const host = openingHosts.get(rowKey);
    if (opening && (host || !settling)) return <div style={{ height: openingRowHeights?.get(rowKey) ?? openingFallbackRowHeight }} />;
    return host
      ? <TimelineRowSlot host={host} onRelease={() => releaseOpeningHost(rowKey)} />
      : renderTimelineRow(index, message);
  }, [opening, openingFallbackRowHeight, openingHosts, openingRowHeights, releaseOpeningHost, renderTimelineRow, settling, stableTimelineItemKey]);

  const bottomDockReserveStyle: CSSProperties | undefined = !inPageMargin
    ? {
        paddingBottom: hasWorkDock
          ? "var(--app-channel-bottom-dock-clearance, calc(7.5rem + var(--app-safe-area-bottom, 0px)))"
          : "var(--mobile-bottom-safe, var(--app-safe-area-bottom, 0px))",
      }
    : undefined;

  return (
    <PageReferenceScopeProvider scope={pageReferenceScope}>
      <AnsweredQuestionnairesProvider timeline={timeline}>
        <MentionReadChannelScopeProvider scope={mentionReadScope}>
          <ChannelBlockInvocationProvider source={channelBlockInvocationSource}>
            <CursorMotionScopeProvider scopeKey={channel?.id ?? null} scrollContainer={timelineScrollRoot}>
            <div
              data-timeline-frame
              data-mobile-cursor-rail={mobileCursorRailEnabled ? "true" : undefined}
              data-desktop-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
              style={bottomDockReserveStyle}
              className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col"
            >
              {!inPageMargin && (
                // Match the timeline's usable width before centering either edge rail.
                // Classic scrollbars reserve a gutter here, overlay scrollbars reserve none.
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 overflow-hidden [scrollbar-gutter:stable]">
                  <div
                    data-timeline-top-slot
                    data-open-redex-count={openRedexes.length || undefined}
                    className={
                      !compactLayout
                        ? TIMELINE_TOP_SLOT_FLOW_CLASS_NAME
                        : "flex items-center justify-between gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1.5 empty:hidden md:px-[var(--app-doc-inset,1.25rem)] [&>button]:pointer-events-auto"
                    }
                  >
                    {!mobileCursorRailEnabled && (
                      <WorkingCursorEdgeCounter
                        direction="above"
                        blockIds={cursorPartition.aboveBlockIds}
                        items={aboveOffscreenItems}
                        onJump={stableOnJumpToMessage}
                      />
                    )}
                    {openRedexes.length > 0 && (
                      <button
                        type="button"
                        data-testid="open-redex-jump-pill"
                        onClick={jumpToNextOpenRedex}
                        className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_12%,transparent)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--m-ink-attention,var(--accent))] transition-colors hover:bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_20%,transparent)]"
                        title={openRedexes.map((entry) => entry.label).join(" · ")}
                      >
                        <span>{openRedexes.length} 项待处理</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div
                ref={setTimelineScrollRoot}
                data-document-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
                data-editor-above-replies={editorAboveReplies ? "" : undefined}
                data-opening-focus={opening && focusIndex !== null ? focusIndex : undefined}
                data-opening-edit={opening && !initialOpeningAnchor.useTailOpening && initialOpeningAnchor.edit ? "" : undefined}
                onClick={handleTimelineCanvasClick}
                onPointerDown={handleTimelinePointerDown}
                onKeyDown={handleTimelineKeyDown}
                onTouchStart={handleTimelineScrollGesture}
                onTouchMove={handleTimelineScrollStart}
                onWheel={() => { handleTimelineScrollGesture(); handleTimelineScrollStart(); }}
                onScroll={(event) => {
                  const scrollTop = event.currentTarget.scrollTop;
                  const nearBottom = isTimelineNearBottom(event.currentTarget);
                  const movedUp = !jumpStartRef.current && scrollTop < lastObservedTimelineScrollTopRef.current - 1;
                  lastObservedTimelineScrollTopRef.current = scrollTop;
                  wasNearBottomRef.current = nearBottom;
                  if (!opening && !settling && !nearBottom && movedUp) {
                    timelineUserGestureRef.current = true;
                    cancelAutoFillPin();
                    cancelPendingTailPinRef.current?.();
                  } else if (!nearBottom) {
                    cancelPendingTailPinRef.current?.();
                  }
                  readingAnchor.setReadingMode(!opening && !settling && rows.length > 0);
                  stableOnScrollPositionChange(nearBottom, scrollTop);
                  const postPrependTopThresholdPx = Math.round((event.currentTarget.clientHeight || 800) * 0.5);
                  const blockedByPostPrepend = postPrependWaitForUpwardGestureRef.current && (prependSettlingRef.current || scrollTop > 200);
                  if (!prependSettlingRef.current && movedUp && scrollTop <= 200) postPrependWaitForUpwardGestureRef.current = false;
                  if (!blockedByPostPrepend && ((movedUp && scrollTop <= olderPrefetchThresholdPx) || scrollTop <= postPrependTopThresholdPx)) {
                    requestOlderHistoryIfEligible();
                  }
                }}
                style={compactLayout ? ({ "--app-message-avatar-size": "2rem" } as CSSProperties) : undefined}
                className={
                  !draftChannelMode && !hasWorkDock && !compactLayout
                    ? (settling ? TIMELINE_SCROLLER_SETTLING_CLASS_NAME : TIMELINE_SCROLLER_BASE_CLASS_NAME)
                    : cn(
                        TIMELINE_SCROLLER_BASE_CLASS_NAME,
                        draftChannelMode && "cursor-text",
                        hasWorkDock && "app-message-timeline-work-dock-offset",
                        compactLayout && "pt-2 [&_.rich-message]:text-[14px] [&_.rich-message]:leading-[1.68] [&_.app-message-meta_.app-shared-chip]:!bg-transparent [&_.app-message-meta_.app-shared-chip]:!px-1 [&_.app-message-meta_.app-shared-chip]:!text-[11px] [&_.app-message-meta_.app-shared-chip]:!shadow-none",
                        settling && "[&_[data-testid=virtuoso-item-list]]:invisible",
                      )
                }
              >
                {!draftChannelMode && !hasSuppressedTailBlock && loading && !hasTimelineContent && (
                  <MessageTimelineSkeleton
                    messageCount={catalogChannel?.messageCount}
                    compactLayout={compactLayout}
                    reserveDesktopTail={showDesktopTailTrigger}
                  />
                )}
                {!draftChannelMode && !loading && !hasChannels && (
                  <EmptyConversation title="No flows yet" body="Start one with New flow, then mention an agent in it." />
                )}
                {!draftChannelMode && !loading && hasChannels && !channel && (
                  <EmptyConversation title="No conversation open" body="Pick one from the list, or start a new one." />
                )}
                {!draftChannelMode && !hasSuppressedTailBlock && !loading && hasChannels && channel && !hasTimelineContent && (
                  <div>
                    {mobileHeaderSlot && <div className="-mt-2 md:hidden">{mobileHeaderSlot}</div>}
                    {(documentHeaderSlot || linkedMemoryAssignment.headerEntries.length > 0) && (
                      <div className={cn(!compactLayout && !inPageMargin && TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
                        <FlowTimelineMemoryHeader
                          documentHeaderSlot={documentHeaderSlot}
                          channelId={channel.id}
                          headerEntries={linkedMemoryAssignment.headerEntries}
                          canWriteFlow={isJoined}
                        />
                      </div>
                    )}
                    <EmptyConversation title={`#${channelTitle(channel)}`} body={error || "No messages yet."} nothingSaid={!error} />
                    {tailAttentionElement}
      <LiveChannelVoiceBlock channelId={channel?.id ?? null} compactLayout={compactLayout} inPageMargin={inPageMargin} />
                    {tailTriggerElement}
                    {showUnjoinedTailNotice && (
                      <div
                        className={cn(
                          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
                          compactLayout ? "px-4 py-3" : "px-[var(--mobile-content-inset,1.75rem)] py-3 md:px-[var(--app-doc-inset,1.25rem)]",
                          "text-sm text-muted-foreground/70",
                        )}
                      >
                        Join this channel to write.
                      </div>
                    )}
                  </div>
                )}
                {/* The header precedes the first block even when its editor
                    is pinned outside the list to preserve focus and IME. */}
                {leadingSuppressedTail && documentHeader}
                {tailDraftHost && (
                  <section
                    ref={emptyTailSlotRef}
                    data-tail-empty-slot=""
                    data-pending-inline-host={loading || tailInList ? "" : undefined}
                    className={cn(
                      (draftChannelMode || hasSuppressedTailBlock)
                        && !leadingSuppressedTail
                        && !tailInList
                        && !compactLayout
                        && !inPageMargin
                        && TIMELINE_TOP_PADDING_CLASS_NAME,
                    )}
                  />
                )}
                {/* Mount row & tail portals BEFORE TimelineOpeningTail so every persistent
                    LiveBlockEditor creates its ProseMirror EditorView in useLayoutEffect
                    before TimelineOpeningTail adopts hosts and measures first-frame heights. */}
                {openingHosts.size > 0 && rowEntryById && Array.from(openingHosts.entries()).map(([rowId, host]) => {
                  const entry = rowEntryById.get(rowId);
                  return entry ? createPortal(renderTimelineRow(nextTimelineFirstItemIndex + entry.index, entry.item), host, rowId) : null;
                })}
                {tailDraftHost && effectiveTailSlot ? createPortal(effectiveTailSlot, tailDraftHost, "document-tail-slot") : null}
                {(tailMounted || (keepListForTailHandover && heldOpeningForHandover)) && timelineScrollRoot && (
                  <TimelineOpeningTail
                    key={`opening:${timelineListKey}`} scrollRoot={timelineScrollRoot} includesHeader={openingIncludesHeader}
                    focusIndex={focusIndex}
                    edit={initialOpeningAnchor.useTailOpening ? undefined : initialOpeningAnchor.edit}
                    hidden={openingHoldActive}
                    holdSettle={openingHoldActive}
                    deferCapGesture={capTailSpacerActive}
                    guaranteedViewportFilled={
                      openingViewportHeightPx > 0
                      && !pendingPlacement
                      && !loadingPageEdits
                      && (
                        (openingStart === 0 && !canFillOlderDuringOpening)
                        || openingRows.reduce(
                          (sum, row) => sum + (row.autoFold || row.githubSlip || row.isEvent || isFoldOnlyTimelineRow(row) ? 28 : 31),
                          0,
                        ) >= openingViewportHeightPx
                      )
                    }
                    measureKey={openingMeasureKey}
                    header={pendingPlacement?.header ? <><span hidden data-flow-layout-pending />{timelineHeader}</> : timelineHeader}
                    footer={
                      tailDraftHost || showDesktopTailTrigger || showDesktopTailRefocusSpacer || tailAttentionElement || showUnjoinedTailNotice || Boolean(remoteInsertDraftsMap.get(TAIL_INSERT_ANCHOR_KEY)?.length) ? (
                        <>
                          {tailDraftHost ? <div ref={attachOpeningTailSlot} /> : null}
                          {sharedTimelineFooterTrailing}
                          {(showDesktopTailTrigger || showDesktopTailRefocusSpacer) ? (
                            <div aria-hidden="true" className={DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME} />
                          ) : null}
                        </>
                      ) : undefined
                    }
                    footerClassName={timelineFooterClassName}
                    onMeasured={handleOpeningMeasured} onListLanded={handleOpeningListLanded} onSettled={handleOpeningSettled}
                  >
                    {openingRows.map((message, index) => {
                      const rowKey = stableTimelineItemKey(message);
                      const host = openingHosts.get(rowKey);
                      const pendingEdits = loadingPageEdits && message.messageId
                        && memoryOwnerEligibleIds.has(message.messageId) && effectiveAgentScopeIds.includes(message.messageId);
                      return host && (
                        <div
                          key={rowKey}
                          ref={(slot) => {
                            if (slot) adoptTimelineRowHost(slot, host);
                          }}
                          data-flow-layout-pending={pendingEdits || pendingPlacement?.rows.has(message.messageId || message.id) || undefined}
                          data-opening-index={focusIndex === openingStart + index ? focusIndex : undefined}
                          {...{ [TIMELINE_OPENING_ROW_ATTRIBUTE]: rowKey }}
                        />
                      );
                    })}
                  </TimelineOpeningTail>
                )}
                {shouldMountVirtuoso && timelineScrollRoot && (
                  <Virtuoso
                    key={timelineListKey} ref={timelineVirtuosoRef} customScrollParent={timelineScrollRoot}
                    skipAnimationFrameInResizeObserver data={listRows} firstItemIndex={nextTimelineFirstItemIndex}
                    initialTopMostItemIndex={openingLocalOutbox ? 0 : { index: initialOpeningAnchor.index, align: initialOpeningAnchor.align }}
                    initialItemCount={openingLocalOutbox ? listRows.length : 0}
                    heightEstimates={timelineHeightEstimates}
                    increaseViewportBy={
                      (compactLayout || timelineScrollRoot.clientWidth < 768)
                      && !focusedLiveBlockId
                      && !activeLiveEdit
                      && !activeLiveInsert
                        ? MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX
                        : TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX
                    }
                    minOverscanItemCount={TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS} atTopThreshold={olderPrefetchThresholdPx}
                    atTopStateChange={handleTimelineAtTopStateChange} computeItemKey={computeTimelineItemKey}
                    itemSize={exactTimelineRowHeight} itemsRendered={handleTimelineItemsRendered}
                    components={TIMELINE_VIRTUOSO_COMPONENTS} context={virtuosoContext} itemContent={renderVirtuosoItem}
                  />
                )}
              </div>
              {!draftChannelMode && !hasSuppressedTailBlock && (holdOpeningList || (hasTimelineContent && !timelineScrollRoot)) && (
                <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden bg-background">
                  {retryOpening ? (
                    <div role="alert" className="pointer-events-auto flex h-full items-center justify-center gap-3 p-4 text-sm">
                      <span>Couldn’t load the latest conversation.</span>
                      <button type="button" className="font-medium underline" onClick={retryOpening}>Retry</button>
                    </div>
                  ) : (
                    <MessageTimelineSkeleton
                      messageCount={catalogChannel?.messageCount}
                      compactLayout={compactLayout}
                      reserveDesktopTail={showDesktopTailTrigger}
                    />
                  )}
                </div>
              )}
              {!inPageMargin && (
                (!mobileCursorRailEnabled && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0))
                || tailDraftBelowViewport
              ) && (
                <nav
                  aria-label="Below view"
                  data-timeline-bottom-slot
                  style={bottomDockReserveStyle ? { bottom: bottomDockReserveStyle.paddingBottom } : undefined}
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden [scrollbar-gutter:stable]"
                >
                  <div
                    className={cn(
                      "flex items-center justify-end gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1 md:px-[var(--app-doc-inset,1.25rem)] [&>*]:pointer-events-auto",
                      !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
                    )}
                  >
                    {!mobileCursorRailEnabled && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0) && (
                      <WorkingCursorEdgeCounter
                        direction="below"
                        blockIds={cursorPartition.belowBlockIds}
                        items={belowOffscreenItems}
                        onJump={stableOnJumpToMessage}
                      />
                    )}
                    {tailDraftBelowViewport && <DocumentJumpToTail preserveEditor={hasEditorAtEnd} onClick={jumpToTailDraft} />}
                  </div>
                </nav>
              )}
              {mobileCursorRailEnabled && (
                <MobileCursorRail
                  items={mobileCursorRailItems}
                  inspectedActorKey={inspectedMobileActorKey}
                  bottomInsetPx={
                    typeof bottomDockReserveStyle?.paddingBottom === "number"
                      ? bottomDockReserveStyle.paddingBottom
                      : typeof bottomDockReserveStyle?.paddingBottom === "string"
                        ? (Number.parseFloat(bottomDockReserveStyle.paddingBottom) || 0)
                        : 0
                  }
                  onJump={handleMobileRailJump}
                  onInspect={handleMobileRailInspect}
                />
              )}
              {transactions.error && createPortal(
                <div role="alert" className="xmatrix-app fixed bottom-6 left-1/2 z-[var(--z-toast)] -translate-x-1/2 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-md">
                  {transactions.error}
                  <button type="button" className="ml-3 underline" onClick={transactions.dismiss}>Dismiss</button>
                </div>, document.body,
              )}
              {canCommentOnRow && rangeComment && createPortal(
                <div data-document-range-toolbar="" data-testid="reduction-selection-popover"
                  className="xmatrix-app fixed z-[var(--z-popover)] -translate-x-1/2"
                  style={{ left: "clamp(64px, " + rangeComment.x + "px, 100vw - 64px)", top: Math.max(8, rangeComment.y - 52) }}>
                  <SelectionToolbarPopover primaryAction={{
                    label: "Comment", ariaLabel: "评论", dataAction: "start-reduction-request",
                    onMouseDown: event => event.preventDefault(),
                    onClick: () => {
                      const { anchor, focus, quote } = rangeComment.range;
                      const first = rows.find(row => row.messageId && (row.messageId === anchor.blockId || row.messageId === focus.blockId));
                      if (!first?.messageId || !quote) return;
                      const start = (first.messageId === anchor.blockId ? anchor : focus).charOffset ?? 0;
                      rangeComment.clear();
                      setActiveLiveEdit(null);
                      setActiveLiveInsert(null);
                      setActiveReductionComposer({
                        targetMessageId: first.messageId, quote, range: { start, end: first.body.length },
                        documentRange: rangeComment.range,
                      });
                    },
                  }} />
                </div>, document.body,
              )}
              <ReductionRequestSelectionPopover
                containerRef={timelineScrollRef}
                enabled={canCommentOnRow}
                onStartAnnotation={(anchor) => {
                  const message = messageById.get(anchor.targetMessageId);
                  if (!message) return;
                  const range = selectedAnchorQuoteRange(
                    message.body, anchor.quote, anchor.passageStart, anchor.passageEnd, anchor.textBeforeSelection,
                  );
                  if (!range) return;
                  setActiveLiveEdit(null);
                  setActiveLiveInsert(null);
                  setActiveReductionComposer({ targetMessageId: anchor.targetMessageId, quote: anchor.quote, range });
                }}
              />
              {openCursorPopover && (
                <CursorInstancePopover
                  channelId={channel?.id}
                  point={openCursorPopover.point}
                  mobileAnchor={openCursorPopover.mobileAnchor}
                  details={openCursorPopover.details}
                  onClose={closeCursorPopover}
                  onOpenProfile={
                    openCursorPopover.details.actorKind === "user"
                      ? () => {
                          const userId = openCursorPopover.details.instanceId.replace(/^user:/, "");
                          if (userId) stableOnOpenHumanProfile(userId);
                        }
                      : undefined
                  }
                  onOpenTrace={
                    openCursorPopover.details.actorKind === "user"
                      ? undefined
                      : () => {
                          const inst = cursorInstancesById.get(openCursorPopover.details.instanceId);
                          stableOnOpenAgentTrace({
                            id: openCursorPopover.details.instanceId,
                            instanceId: openCursorPopover.details.instanceId,
                            instanceIds: [openCursorPopover.details.instanceId],
                            exactInstanceIds: [openCursorPopover.details.instanceId],
                            instanceScoped: true,
                            channelId: channel?.id,
                            name: openCursorPopover.details.name,
                            status: inst?.status,
                            goal: inst?.goal,
                            face: openCursorPopover.details.face,
                          });
                        }
                  }
                  onMention={
                    openCursorPopover.details.actorKind !== "user" && onComposeMention
                      ? () => onComposeMention(`@${openCursorPopover.details.name}`)
                      : undefined
                  }
                  onInterrupt={
                    openCursorPopover.details.actorKind !== "user" && onInterruptAgentInstance
                      ? () => onInterruptAgentInstance(
                          openCursorPopover.details.name,
                          openCursorPopover.details.instanceId,
                        )
                      : undefined
                  }
                  onHandoff={
                    openCursorPopover.details.actorKind !== "user" && onHandoffCursorInstance
                      ? (successorAgent) => onHandoffCursorInstance(
                          openCursorPopover.details.instanceId,
                          openCursorPopover.details.name,
                          channel?.id,
                          successorAgent,
                        )
                      : undefined
                  }
                />
              )}
            </div>
            </CursorMotionScopeProvider>
          </ChannelBlockInvocationProvider>
        </MentionReadChannelScopeProvider>
      </AnsweredQuestionnairesProvider>
    </PageReferenceScopeProvider>
  );
});
