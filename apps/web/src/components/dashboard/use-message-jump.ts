"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Disposer, Scope } from "@/lib/lifecycle/scope";
import { useScopedLayoutEffect } from "@/lib/lifecycle/use-scope";
import { MESSAGE_JUMP_SETTLE_FRAMES } from "./workspace-shell-constants";
import { resolveTimelineAnchor, timelineRowIsOnScreen } from "./workspace-shell-helpers";
import { clearBrowserHash } from "./workspace-shell-navigation";
import type { TimelineJumpHandle, TimelineJumpOutcome } from "./workspace-message-timeline";

/** One armed jump intent; seek progress and settle retries live on the value itself. */
export type MessageJumpIntent = {
  readonly channelId: string;
  readonly messageId: string;
  readonly requestId: number;
  readonly sequence?: number;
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
): MessageJumpIntent {
  return {
    channelId,
    messageId,
    requestId: prevRequestId + 1,
    ...(typeof sequence === "number" && Number.isFinite(sequence) && sequence > 0 ? { sequence } : {}),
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

  // Leaving a channel (including A → B on desktop where selectedChannelId never passes through null)
  // cancels any unlanded jump for the departed channel so returning to A later cannot hijack scroll.
  useLayoutEffect(() => {
    const current = pendingMessageJumpRef.current;
    const kept = reconcileJumpForChannel(current, selectedChannelId);
    if (kept === current) return;
    pendingMessageJumpRef.current = null;
    cancelSettle();
    abortSeek();
    clearHighlight();
    clearBrowserHash();
    setBrowserHash("");
  }, [abortSeek, cancelSettle, clearHighlight, selectedChannelId, setBrowserHash]);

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

  const queueMessageJump = useCallback((channelId: string, messageId: string, sequence?: number) => {
    cancelSettle();
    abortSeek();
    const next = armJump(requestIdRef.current, channelId, messageId, sequence);
    requestIdRef.current = next.requestId;
    pendingMessageJumpRef.current = next;
    bumpMessageJumpRevision();
    setBrowserHash(`#message:${messageId}`);
  }, [abortSeek, bumpMessageJumpRevision, cancelSettle, setBrowserHash]);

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

  const landMessageJump = useCallback((hash: string, messageId?: string): TimelineJumpOutcome => {
    const outcome = messageId ? timelineJumpRef.current?.scrollToMessage(messageId) : undefined;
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
    beginMessageJumpSeek,
    finishMessageJumpSeek,
    timelineJumpRef,
    landMessageJump,
    settleMessageJump,
  };
}
