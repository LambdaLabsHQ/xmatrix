"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Disposer, Scope } from "@/lib/lifecycle/scope";
import { useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import { MESSAGE_JUMP_SETTLE_FRAMES } from "./workspace-shell-constants";
import { findBlockElement, findCursorElement } from "./use-working-cursor";
import { timelineRowMemberKeys, type TimelineRowIdentityLike } from "./timeline-view-model";
import {
  resolveTimelineAnchor,
  timelineRowIsInFullView,
  timelineRowIsOnScreen,
  timelineRowIsSettled,
} from "./workspace-shell-helpers";
import { appLinkMessageIdFromHash, clearBrowserHash } from "./workspace-shell-navigation";
import type { TimelineJumpHandle, TimelineJumpOutcome } from "./workspace-message-timeline";

/** One armed jump intent; seek progress and settle retries live on the value itself. */
export type MessageJumpIntent = {
  readonly channelId: string;
  readonly messageId: string;
  readonly requestId: number;
  readonly sequence?: number;
  /** Optional collaborative cursor actor key (`agent:<id>` / `user:<id>`) so landing centres the exact cursor. */
  readonly actorKey?: string;
  readonly seekState: "idle" | "in_flight" | "attempted";
  readonly settleFrames: number;
};

const MESSAGE_JUMP_HIGHLIGHT_MS = 6_000;
const NOOP: Disposer = () => {};

export function armJump(
  prevRequestId: number,
  channelId: string,
  messageId: string,
  sequence?: number,
  actorKey?: string,
): MessageJumpIntent {
  const normalizedActorKey = actorKey?.trim() || undefined;
  return {
    channelId,
    messageId,
    requestId: prevRequestId + 1,
    ...(typeof sequence === "number" && Number.isFinite(sequence) && sequence > 0 ? { sequence } : {}),
    ...(normalizedActorKey ? { actorKey: normalizedActorKey } : {}),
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

/**
 * Promotes a live `window.location.hash` (`#message:<id>`) into a jump target only
 * when it is still present synchronously and not already armed for `selectedChannelId`.
 * Because `clearBrowserHash()` clears `window.location.hash` synchronously, a
 * same-commit `useEffect` never re-arms a jump that `useLayoutEffect` just cleared.
 */
export function promoteLocationHashJump(
  selectedChannelId: string | null,
  liveLocationHash: string,
  pending: MessageJumpIntent | null,
): string | null {
  if (!selectedChannelId) return null;
  const hashMessageId = appLinkMessageIdFromHash(liveLocationHash);
  if (!hashMessageId) return null;
  if (pending && pending.channelId === selectedChannelId && pending.messageId === hashMessageId) {
    return null;
  }
  return hashMessageId;
}

export interface ResolvedTimelineJumpTarget {
  readonly rowEl: HTMLElement | null;
  readonly focusEl: HTMLElement | null;
  readonly hasCursorEl: boolean;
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

/** Resolves the mounted row element and, when `actorKey` is given, the exact cursor element inside it. */
export function resolveTimelineJumpTarget(
  container: HTMLElement | null,
  matchedRow: { readonly id: string; readonly messageId?: string },
  messageId: string,
  actorKey?: string,
): ResolvedTimelineJumpTarget {
  const rowEl =
    resolveTimelineAnchor(`#message:${messageId}`, container)
    ?? (matchedRow.messageId && matchedRow.messageId !== messageId
      ? resolveTimelineAnchor(`#message:${matchedRow.messageId}`, container)
      : null)
    ?? (container ? findBlockElement(container, matchedRow.id) : null);
  if (!actorKey || !container) return { rowEl, focusEl: rowEl, hasCursorEl: false };
  const { caretEl } = findCursorElement(container, matchedRow.messageId || matchedRow.id, actorKey);
  if (caretEl) {
    const rect = caretEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { rowEl, focusEl: caretEl, hasCursorEl: true };
    }
  }
  return { rowEl, focusEl: rowEl, hasCursorEl: false };
}

/** True when a jump target (exact cursor when mounted, else its host row) is visibly settled. */
export function isTimelineJumpTargetLanded(
  target: ResolvedTimelineJumpTarget,
  container: HTMLElement | null,
): boolean {
  if (!target.focusEl || !container) return false;
  return target.hasCursorEl
    ? timelineRowIsInFullView(target.focusEl, container) && timelineRowIsSettled(target.focusEl, container)
    : timelineRowIsOnScreen(target.focusEl, container) && timelineRowIsSettled(target.focusEl, container);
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
    if (hadJump || (typeof window !== "undefined" && Boolean(appLinkMessageIdFromHash(window.location.hash)))) {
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

  const queueMessageJump = useCallback((channelId: string, messageId: string, sequence?: number, actorKey?: string) => {
    cancelSettle();
    abortSeek();
    const next = armJump(requestIdRef.current, channelId, messageId, sequence, actorKey);
    requestIdRef.current = next.requestId;
    pendingMessageJumpRef.current = next;
    bumpMessageJumpRevision();
  }, [abortSeek, bumpMessageJumpRevision, cancelSettle]);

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
    options?: { readonly actorKey?: string; readonly requestId?: number },
  ): TimelineJumpOutcome => {
    const outcome = messageId ? timelineJumpRef.current?.scrollToMessage(messageId, options) : undefined;
    if (outcome && outcome !== "unavailable") return outcome;
    const container = timelineScrollRef.current;
    const element = resolveTimelineAnchor(hash, container);
    if (!element) return "unavailable";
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

  return {
    pendingMessageJumpRef,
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
    settleMessageJump,
  };
}
