"use client";

import { documentOutlineHeadings } from "../document/document-prose-dom";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Disposer, Scope } from "@/lib/lifecycle/scope";
import { useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import { MESSAGE_JUMP_SETTLE_FRAMES } from "./workspace-shell-constants";
import { findBlockElement, findCursorElement } from "./use-working-cursor";
import { timelineRowMemberKeys, type TimelineRowIdentityLike } from "./timeline-view-model";
import {
  resolveTimelineAnchor,
  scrollElementIntoContainerCenter,
  scrollElementIntoContainerTop,
  timelineElementIsAtTop,
  timelineRowIsInFullView,
  timelineRowIsOnScreen,
  timelineRowIsSettled,
} from "./workspace-shell-helpers";
import { appLinkDocumentAddressFromHash, clearBrowserHash } from "./workspace-shell-navigation";
import type { TimelineJumpHandle, TimelineJumpOptions, TimelineJumpOutcome } from "./workspace-message-timeline";

export type TimelineJumpTarget =
  | { readonly kind: "message" }
  | { readonly kind: "cursor"; readonly actorKey: string }
  | { readonly kind: "heading"; readonly headingIndexInMessage: number };

/** One armed jump intent; seek progress and settle retries live on the value itself. */
export type MessageJumpIntent = {
  readonly channelId: string;
  readonly messageId: string;
  readonly requestId: number;
  readonly sequence?: number;
  /** Document-level target kind: heading jumps align top without highlighting the host message row. */
  readonly target: TimelineJumpTarget;
  /** Preview jumps come from clicking a Flow list row's line-2 preview rather than an explicit link/mention. */
  readonly source: "explicit" | "preview";
  readonly seekState: "idle" | "in_flight" | "attempted";
  readonly settleFrames: number;
};

const MESSAGE_JUMP_HIGHLIGHT_MS = 3_500;
const NOOP: Disposer = () => {};

/** Document heading jumps navigate cleanly to the heading top without highlighting the host message row. */
export function shouldHighlightMessageJump(intent: MessageJumpIntent | null): boolean {
  return intent?.target.kind !== "heading";
}

/**
 * Preview jumps (clicking a Flow row in the sidebar), cursor-locating jumps,
 * and document heading jumps must never auto-expand default-collapsed fold
 * rows (`ConnectorCallsFoldRow`, `PrLifecycleFoldRow`, `ownedConnectorGroups`).
 * Collapsed fold rows already carry addressable `#message:<id>` anchors,
 * jump-highlight styling, and Exact-1 host-row cursors.
 * Only an explicit message-level jump (such as a `#doc:<id>` deep link or
 * search result) expands a fold to reveal a specific nested message.
 */
export function shouldAutoExpandFoldForJump(options?: {
  readonly source?: "explicit" | "preview";
  readonly target?: TimelineJumpTarget;
}): boolean {
  if (options?.source === "preview") return false;
  return (options?.target?.kind ?? "message") === "message";
}

function normalizeJumpTarget(actorKey?: string, target?: TimelineJumpTarget): TimelineJumpTarget {
  if (target?.kind === "heading") {
    const idx = Number.isInteger(target.headingIndexInMessage) && target.headingIndexInMessage >= 0
      ? target.headingIndexInMessage
      : 0;
    return { kind: "heading", headingIndexInMessage: idx };
  }
  const normalizedActorKey = (target?.kind === "cursor" ? target.actorKey : actorKey)?.trim() || undefined;
  if (normalizedActorKey) return { kind: "cursor", actorKey: normalizedActorKey };
  return { kind: "message" };
}

export function armJump(
  prevRequestId: number,
  channelId: string,
  messageId: string,
  sequence?: number,
  actorKey?: string,
  target?: TimelineJumpTarget,
  source: "explicit" | "preview" = "explicit",
): MessageJumpIntent {
  return {
    channelId,
    messageId,
    requestId: prevRequestId + 1,
    ...(typeof sequence === "number" && Number.isFinite(sequence) && sequence > 0 ? { sequence } : {}),
    target: normalizeJumpTarget(actorKey, target),
    source,
    seekState: "idle",
    settleFrames: 0,
  };
}

/** Leaving a channel drops any jump armed for a different channel so returning never hijacks scroll. */
export function reconcileJumpForChannel(
  intent: MessageJumpIntent | null,
  selectedChannelId: string | null,
): MessageJumpIntent | null {
  return intent && selectedChannelId && intent.channelId === selectedChannelId ? intent : null;
}

export function beginJumpSeek(intent: MessageJumpIntent | null, requestId: number): MessageJumpIntent | null {
  if (!intent || intent.requestId !== requestId || intent.seekState !== "idle") return null;
  return { ...intent, seekState: "in_flight" };
}

export function finishJumpSeek(intent: MessageJumpIntent | null, requestId: number): MessageJumpIntent | null {
  if (!intent || intent.requestId !== requestId) return intent;
  return { ...intent, seekState: "attempted" };
}

export function stepJumpSettle(
  intent: MessageJumpIntent | null,
  requestId: number,
  maxFrames: number,
): { readonly intent: MessageJumpIntent | null; readonly action: "noop" | "retry" | "give_up" } {
  if (!intent || intent.requestId !== requestId) return { intent, action: "noop" };
  if (intent.settleFrames >= maxFrames) return { intent: null, action: "give_up" };
  return { intent: { ...intent, settleFrames: intent.settleFrames + 1 }, action: "retry" };
}

export interface PromotedHashJump {
  readonly blockId: string;
  readonly target: TimelineJumpTarget;
}

export interface PromotedHashSectionJump {
  readonly slug: string;
  readonly occurrence: number;
}

/**
 * Promotes a live `window.location.hash` (`#doc:<id>`, `#doc:<id>:h<n>`, or
 * legacy `#message:<id>`) into a jump target only when it is still present
 * synchronously and not already armed for `selectedChannelId`.
 * Because `clearBrowserHash()` clears `window.location.hash` synchronously, a
 * same-commit `useEffect` never re-arms a jump that `useLayoutEffect` just cleared.
 */
export function promoteLocationHashJump(
  selectedChannelId: string | null,
  liveLocationHash: string,
  pending: MessageJumpIntent | null,
): PromotedHashJump | null {
  if (!selectedChannelId) return null;
  const parsed = appLinkDocumentAddressFromHash(liveLocationHash);
  if (!parsed || parsed.kind === "section") return null;
  const target: TimelineJumpTarget =
    parsed.kind === "heading"
      ? { kind: "heading", headingIndexInMessage: parsed.headingIndex }
      : { kind: "message" };
  if (
    pending
    && pending.channelId === selectedChannelId
    && pending.messageId === parsed.blockId
    && pending.target.kind === target.kind
    && (target.kind !== "heading"
      || (pending.target.kind === "heading" && pending.target.headingIndexInMessage === target.headingIndexInMessage))
  ) {
    return null;
  }
  return { blockId: parsed.blockId, target };
}

/**
 * Promotes a live `#section:<slug>[~N]` hash when no jump is already armed
 * for `selectedChannelId`.
 */
export function promoteLocationHashSectionJump(
  selectedChannelId: string | null,
  liveLocationHash: string,
  pending: MessageJumpIntent | null,
): PromotedHashSectionJump | null {
  if (!selectedChannelId) return null;
  if (pending && pending.channelId === selectedChannelId) return null;
  const parsed = appLinkDocumentAddressFromHash(liveLocationHash);
  if (!parsed || parsed.kind !== "section") return null;
  return { slug: parsed.slug, occurrence: parsed.occurrence };
}

export interface ResolvedTimelineJumpTarget {
  readonly rowEl: HTMLElement | null;
  readonly focusEl: HTMLElement | null;
  readonly hasCursorEl: boolean;
  readonly hasHeadingEl: boolean;
  readonly hasCommentEl?: boolean;
}

/** Finds a hosted inline comment card (or its highlighted passage span) inside a rendered host row. */
export function findCommentElementInMessageRow(
  rowEl: HTMLElement | null,
  commentThreadId?: string,
): HTMLElement | null {
  if (!rowEl || !commentThreadId || typeof rowEl.querySelector !== "function") return null;
  const escaped = commentThreadId.replace(/\\/gu, "\\\\").replace(/"/gu, '\\"');
  const card = rowEl.querySelector<HTMLElement>(`[data-comment-card-id="${escaped}"]`);
  if (card) {
    const rect = card.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return card;
  }
  const span = rowEl.querySelector<HTMLElement>(`[data-comment-id="${escaped}"]`);
  if (span) {
    const rect = span.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return span;
  }
  return null;
}

/** Finds the 0-based h1–h3 heading inside a rendered message row. */
export function findHeadingElementInMessageRow(
  rowEl: HTMLElement | null,
  headingIndexInMessage?: number,
): HTMLElement | null {
  if (!rowEl || typeof headingIndexInMessage !== "number" || headingIndexInMessage < 0) return null;
  return documentOutlineHeadings(rowEl)[headingIndexInMessage] ?? null;
}

/** Finds the rendered row index matching `messageId` (direct, folded/attached member, or alias). */
export function findTimelineJumpRowIndex(
  rows: readonly TimelineRowIdentityLike[],
  messageId: string,
  blockAliases?: ReadonlyMap<string, string>,
): number {
  const match = (targetId: string) =>
    rows.findIndex(
      (row) => row.messageId === targetId || row.id === targetId || timelineRowMemberKeys(row).includes(targetId),
    );
  const direct = match(messageId);
  if (direct >= 0) return direct;
  const aliased = blockAliases?.get(messageId);
  return aliased ? match(aliased) : -1;
}

/** Resolves the mounted row element and the exact document heading, comment card, or collaborative cursor inside it. */
export function resolveTimelineJumpTarget(
  container: HTMLElement | null,
  matchedRow: { readonly id: string; readonly messageId?: string },
  messageId: string,
  target: TimelineJumpTarget = { kind: "message" },
  commentThreadId?: string,
): ResolvedTimelineJumpTarget {
  const rowEl =
    resolveTimelineAnchor(`#message:${messageId}`, container)
    ?? (matchedRow.messageId && matchedRow.messageId !== messageId
      ? resolveTimelineAnchor(`#message:${matchedRow.messageId}`, container)
      : null)
    ?? (container ? findBlockElement(container, matchedRow.id) : null);
  if (target.kind === "heading") {
    const headingEl = findHeadingElementInMessageRow(rowEl, target.headingIndexInMessage);
    if (headingEl) {
      return { rowEl, focusEl: headingEl, hasCursorEl: false, hasHeadingEl: true };
    }
    return { rowEl, focusEl: rowEl, hasCursorEl: false, hasHeadingEl: false };
  }
  if (target.kind === "message" && commentThreadId) {
    const commentEl = findCommentElementInMessageRow(rowEl, commentThreadId);
    if (commentEl) {
      return { rowEl, focusEl: commentEl, hasCursorEl: false, hasHeadingEl: false, hasCommentEl: true };
    }
  }
  if (target.kind !== "cursor" || !container) {
    return { rowEl, focusEl: rowEl, hasCursorEl: false, hasHeadingEl: false };
  }
  const { caretEl } = findCursorElement(container, matchedRow.messageId || matchedRow.id, target.actorKey);
  if (caretEl) {
    const rect = caretEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { rowEl, focusEl: caretEl, hasCursorEl: true, hasHeadingEl: false };
    }
  }
  return { rowEl, focusEl: rowEl, hasCursorEl: false, hasHeadingEl: false };
}

/** Stable cache key distinguishing two jumps to the same message with different targets. */
export function timelineJumpKey(
  requestId: number | undefined,
  messageId: string,
  target: TimelineJumpTarget,
): string {
  const targetPart =
    target.kind === "heading"
      ? `heading:${target.headingIndexInMessage}`
      : target.kind === "cursor"
        ? `cursor:${target.actorKey}`
        : "message";
  return `${requestId ?? 0}:${messageId}:${targetPart}`;
}

/** Scrolls the timeline (Virtuoso or raw container) to place `target` in its required alignment. */
export function scrollTimelineJumpTarget(params: {
  readonly list: { scrollToIndex: (location: { index: number; align: "start" | "center" }) => void } | null;
  readonly index: number;
  readonly container: HTMLElement | null;
  readonly target: TimelineJumpTarget;
  readonly current: ResolvedTimelineJumpTarget;
  readonly resolveTarget: () => ResolvedTimelineJumpTarget;
}): void {
  const { list, index, container, target, current, resolveTarget } = params;
  if (!list) {
    if (!current.focusEl || !container) return;
    if (target.kind === "heading") {
      scrollElementIntoContainerTop(current.focusEl, container);
    } else {
      scrollElementIntoContainerCenter(current.focusEl, container);
    }
    return;
  }
  if (target.kind === "heading") {
    if (current.focusEl && container) {
      scrollElementIntoContainerTop(current.focusEl, container);
      return;
    }
    list.scrollToIndex({ index, align: "start" });
    const mounted = resolveTarget();
    if (mounted.focusEl && container) scrollElementIntoContainerTop(mounted.focusEl, container);
    return;
  }
  if ((current.hasCursorEl || current.hasCommentEl) && current.focusEl && container) {
    scrollElementIntoContainerCenter(current.focusEl, container);
    return;
  }
  list.scrollToIndex({ index, align: "center" });
  const mounted = resolveTarget();
  if ((mounted.hasCursorEl || mounted.hasCommentEl) && mounted.focusEl && container) {
    scrollElementIntoContainerCenter(mounted.focusEl, container);
  }
}

/** True when a jump target (exact heading/cursor when mounted, else its host row) is visibly settled. */
export function isTimelineJumpTargetLanded(
  resolved: ResolvedTimelineJumpTarget,
  container: HTMLElement | null,
  target: TimelineJumpTarget = { kind: "message" },
): boolean {
  if (!resolved.focusEl || !container) return false;
  if (target.kind === "heading") {
    return timelineElementIsAtTop(resolved.focusEl, container);
  }
  return resolved.hasCursorEl
    ? timelineRowIsInFullView(resolved.focusEl, container) && timelineRowIsSettled(resolved.focusEl, container)
    : timelineRowIsOnScreen(resolved.focusEl, container) && timelineRowIsSettled(resolved.focusEl, container);
}

export function useMessageJump({
  selectedChannelId,
  timelineScrollRef,
  setBrowserHash,
}: {
  selectedChannelId: string | null;
  timelineScrollRef: React.RefObject<HTMLDivElement | null>;
  setBrowserHash: (hash: string) => void;
}) {
  const pendingMessageJumpRef = useRef<MessageJumpIntent | null>(null);
  const requestIdRef = useRef(0);
  const [messageJumpRevision, setMessageJumpRevision] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const timelineJumpRef = useRef<TimelineJumpHandle | null>(null);

  const scopeRef = useRef<Scope<"visit"> | null>(null);
  const cancelSettleRef = useRef<Disposer>(NOOP);
  const cancelHighlightRef = useRef<Disposer>(NOOP);
  const seekScopeRef = useRef<Scope<"task"> | null>(null);

  const bumpMessageJumpRevision = useCallback(() => {
    setMessageJumpRevision((current) => current + 1);
  }, []);

  const abortSeek = useCallback(() => {
    seekScopeRef.current?.dispose();
    seekScopeRef.current = null;
  }, []);

  const cancelSettle = useCallback(() => {
    cancelSettleRef.current();
    cancelSettleRef.current = NOOP;
  }, []);

  const clearHighlight = useCallback(() => {
    cancelHighlightRef.current();
    cancelHighlightRef.current = NOOP;
    setHighlightedMessageId(null);
  }, []);

  useScopedLayoutEffect("visit", "message-jump", (scope) => {
    scopeRef.current = scope;
    scope.defer(() => {
      cancelSettleRef.current = NOOP;
      cancelHighlightRef.current = NOOP;
      seekScopeRef.current = null;
      if (scopeRef.current === scope) scopeRef.current = null;
    });
  }, []);

  const cancelMessageJump = useCallback(() => {
    const hadJump = pendingMessageJumpRef.current !== null;
    pendingMessageJumpRef.current = null;
    cancelSettle();
    abortSeek();
    if (hadJump || (typeof window !== "undefined" && Boolean(appLinkDocumentAddressFromHash(window.location.hash)))) {
      clearBrowserHash();
      setBrowserHash("");
    }
  }, [abortSeek, cancelSettle, setBrowserHash]);

  // Leaving a channel (including A → B on desktop where selectedChannelId never passes through null)
  // cancels any unlanded jump for the departed channel so returning to A later cannot hijack scroll.
  useLayoutEffect(() => {
    const current = pendingMessageJumpRef.current;
    const kept = reconcileJumpForChannel(current, selectedChannelId);
    if (kept === current) return;
    cancelMessageJump();
    clearHighlight();
  }, [cancelMessageJump, clearHighlight, selectedChannelId]);

  const armMessageJumpHighlight = useCallback((messageId: string) => {
    cancelHighlightRef.current();
    cancelHighlightRef.current = NOOP;
    setHighlightedMessageId(messageId);
    const scope = scopeRef.current;
    if (!scope?.alive) return;
    cancelHighlightRef.current = scope.timeout(() => {
      cancelHighlightRef.current = NOOP;
      setHighlightedMessageId(null);
    }, MESSAGE_JUMP_HIGHLIGHT_MS);
  }, []);

  const queueMessageJump = useCallback((
    channelId: string,
    messageId: string,
    sequence?: number,
    actorKey?: string,
    target?: TimelineJumpTarget,
    source: "explicit" | "preview" = "explicit",
  ) => {
    cancelSettle();
    abortSeek();
    const next = armJump(requestIdRef.current, channelId, messageId, sequence, actorKey, target, source);
    if (!shouldHighlightMessageJump(next)) {
      clearHighlight();
    }
    requestIdRef.current = next.requestId;
    pendingMessageJumpRef.current = next;
    bumpMessageJumpRevision();
  }, [abortSeek, bumpMessageJumpRevision, cancelSettle, clearHighlight]);

  const beginMessageJumpSeek = useCallback((requestId: number): AbortSignal | null => {
    const scope = scopeRef.current;
    if (!scope?.alive) return null;
    const next = beginJumpSeek(pendingMessageJumpRef.current, requestId);
    if (!next) return null;
    pendingMessageJumpRef.current = next;
    abortSeek();
    const seekScope = scope.child("task", `message-jump-seek:${requestId}`);
    seekScopeRef.current = seekScope;
    return seekScope.signal;
  }, [abortSeek]);

  const finishMessageJumpSeek = useCallback((requestId: number) => {
    pendingMessageJumpRef.current = finishJumpSeek(pendingMessageJumpRef.current, requestId);
    abortSeek();
  }, [abortSeek]);

  const landMessageJump = useCallback((
    hash: string,
    messageId?: string,
    options?: TimelineJumpOptions,
  ): TimelineJumpOutcome => {
    const outcome = messageId ? timelineJumpRef.current?.scrollToMessage(messageId, options) : undefined;
    if (outcome && outcome !== "unavailable") return outcome;
    const container = timelineScrollRef.current;
    const element = resolveTimelineAnchor(hash, container);
    if (!element) return "unavailable";
    if (options?.target?.kind === "heading") {
      const targetEl = findHeadingElementInMessageRow(element, options.target.headingIndexInMessage) ?? element;
      if (container) {
        scrollElementIntoContainerTop(targetEl, container);
        return timelineElementIsAtTop(targetEl, container) ? "landed" : "settling";
      }
      targetEl.scrollIntoView({ block: "start" });
      return "landed";
    }
    element.scrollIntoView({ block: "center" });
    return timelineRowIsOnScreen(element, container) ? "landed" : "settling";
  }, [timelineScrollRef]);

  const settleMessageJump = useCallback((requestId: number) => {
    const step = stepJumpSettle(pendingMessageJumpRef.current, requestId, MESSAGE_JUMP_SETTLE_FRAMES);
    pendingMessageJumpRef.current = step.intent;
    if (step.action === "noop") return;
    cancelSettle();
    if (step.action === "give_up") {
      clearBrowserHash();
      setBrowserHash("");
      return;
    }
    const scope = scopeRef.current;
    if (!scope?.alive) return;
    cancelSettleRef.current = scope.raf(() => {
      cancelSettleRef.current = NOOP;
      if (pendingMessageJumpRef.current?.requestId !== requestId) return;
      bumpMessageJumpRevision();
    });
  }, [bumpMessageJumpRevision, cancelSettle, setBrowserHash]);

  const activePendingJump = pendingMessageJumpRef.current;
  const openingJumpTarget = activePendingJump && selectedChannelId && activePendingJump.channelId === selectedChannelId
    ? { messageId: activePendingJump.messageId, source: activePendingJump.source,
        sequence: activePendingJump.sequence, seekAttempted: activePendingJump.seekState === "attempted" }
    : null;

  const isTimelineTailMessage = useCallback((messageId: string): boolean => {
    return Boolean(timelineJumpRef.current?.isTailRow?.(messageId));
  }, []);

  return {
    pendingMessageJumpRef,
    openingJumpTarget,
    messageJumpRevision,
    bumpMessageJumpRevision,
    highlightedMessageId,
    armMessageJumpHighlight,
    queueMessageJump,
    cancelMessageJump,
    beginMessageJumpSeek,
    finishMessageJumpSeek,
    timelineJumpRef,
    landMessageJump,
    isTimelineTailMessage,
    settleMessageJump,
  };
}
