import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthUser } from "@/lib/auth-context";
import type { ChannelMessage, LiveChannel, ObservabilityEvent } from "@xmatrix/protocol";
import type { RealtimeChannels } from "./instance-store";
import type { AppView } from "./workspace-shell-navigation";
import { useCallback, useEffect, useRef } from "react";
import { writeChannelReadCounts, writeChannelMentionClearedAt, latestChannelMentionTimestampMs, conversationViewOpen, latestSequence } from "./workspace-shell-modules";
import { TIMELINE_BOTTOM_STICK_MS } from "./workspace-shell-constants";
import { useChannelReadSync } from "./use-channel-read-sync";

export interface ShellReadStateContext {
  accessTokenRef: RefObject<string | undefined>;
  channelsRef: RefObject<LiveChannel[]>;
  realtimeChannels: RealtimeChannels;
  eventsRef: RefObject<ObservabilityEvent[]>;
  noteReadStateAnswered: (channelId: string) => void;
  pendingChannelScrollRef: RefObject<{ channelId: string; } | null>;
  presentedHistory: () => ChannelMessage[];
  selectedChannelIdRef: RefObject<string | null>;
  setChannelMentionClearedAt: Dispatch<SetStateAction<Record<string, number>>>;
  setChannelReadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setChannels: RealtimeChannels["set"];
  timelineActiveRef: RefObject<boolean>;
  timelineBottomStickUntilRef: RefObject<number>;
  timelinePinnedToBottomRef: RefObject<boolean>;
  timelineScrollTopRef: RefObject<number>;
  user: AuthUser | null;
  viewRef: RefObject<AppView>;
}

const READ_COUNTS_PERSIST_DEBOUNCE_MS = 400;

/**
 * The reader's place in the open conversation: what has been read, mentions
 * seen, and the scroll the next landing asks for.
 */
export function useShellReadState(ctx: ShellReadStateContext) {
  const {
    accessTokenRef, channelsRef, realtimeChannels, eventsRef, noteReadStateAnswered, pendingChannelScrollRef, presentedHistory,
    selectedChannelIdRef, setChannelMentionClearedAt, setChannelReadCounts, setChannels, timelineActiveRef,
    timelineBottomStickUntilRef, timelinePinnedToBottomRef, timelineScrollTopRef, user, viewRef,
  } = ctx;
  const pendingReadCountsPersistRef = useRef<{
    userId: string;
    counts: Record<string, number>;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);

  const flushPendingReadCountsPersist = useCallback(() => {
    const pending = pendingReadCountsPersistRef.current;
    if (!pending) return;
    if (pending.timer !== null) clearTimeout(pending.timer);
    pendingReadCountsPersistRef.current = null;
    writeChannelReadCounts(pending.userId, pending.counts);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) flushPendingReadCountsPersist();
    };
    window.addEventListener("pagehide", flushPendingReadCountsPersist);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushPendingReadCountsPersist);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flushPendingReadCountsPersist();
    };
  }, [flushPendingReadCountsPersist]);

  const scheduleReadCountsPersist = useCallback((userId: string, next: Record<string, number>) => {
    const pending = pendingReadCountsPersistRef.current;
    if (pending && pending.userId !== userId) {
      flushPendingReadCountsPersist();
    }
    const existing = pendingReadCountsPersistRef.current;
    if (existing) {
      existing.counts = next;
      return;
    }
    const entry: {
      userId: string;
      counts: Record<string, number>;
      timer: ReturnType<typeof setTimeout> | null;
    } = {
      userId,
      counts: next,
      timer: null,
    };
    entry.timer = setTimeout(() => {
      if (pendingReadCountsPersistRef.current !== entry) return;
      pendingReadCountsPersistRef.current = null;
      writeChannelReadCounts(entry.userId, entry.counts);
    }, READ_COUNTS_PERSIST_DEBOUNCE_MS);
    pendingReadCountsPersistRef.current = entry;
  }, [flushPendingReadCountsPersist]);

  const updateChannelReadCounts = useCallback((
    updater: (current: Record<string, number>) => Record<string, number>
  ) => {
    if (!user?.id) return;
    setChannelReadCounts((current) => {
      const next = updater(current);
      if (next === current) return current;
      scheduleReadCountsPersist(user.id, next);
      return next;
    });
  }, [scheduleReadCountsPersist, setChannelReadCounts, user?.id]);

  const updateChannelMentionClearedAt = useCallback((
    updater: (current: Record<string, number>) => Record<string, number>
  ) => {
    if (!user?.id) return;
    setChannelMentionClearedAt((current) => {
      const next = updater(current);
      if (next === current) return current;
      writeChannelMentionClearedAt(user.id, next);
      return next;
    });
  }, [setChannelMentionClearedAt, user?.id]);

  const markChannelMentionsSeen = useCallback((channelId: string) => {
    const latestMentionAt = latestChannelMentionTimestampMs(channelId, eventsRef.current);
    if (latestMentionAt <= 0) return;
    // Keep clear timestamps ahead of slightly skewed server event clocks.
    const seenAt = Math.max(Date.now(), latestMentionAt);
    updateChannelMentionClearedAt((current) => {
      if ((current[channelId] || 0) >= latestMentionAt) return current;
      return {
        ...current,
        [channelId]: seenAt,
      };
    });
  }, [eventsRef, updateChannelMentionClearedAt]);

  const queueChannelTimelineScroll = useCallback((channelId: string) => {
    pendingChannelScrollRef.current = {
      channelId,
    };
    timelinePinnedToBottomRef.current = true;
    timelineScrollTopRef.current = 0;
    timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
  }, [pendingChannelScrollRef, timelineBottomStickUntilRef, timelinePinnedToBottomRef, timelineScrollTopRef]);

  // Hub read authority stays separate from the first-paint device mirror.
  // The hook coalesces viewport signals before they become mutations.
  const {
    markChannelResponded,
    markChannelReadToSequence,
    observeChannelReadSequence,
    readOnThisDevice,
    resetChannelReadSync,
  } = useChannelReadSync({
    accessTokenRef,
    userId: user?.id,
    channelsRef,
    realtimeChannels,
    selectedChannelIdRef,
    timelineActiveRef,
    viewRef,
    setChannels,
    updateChannelReadCounts,
    onReadStateAnswered: noteReadStateAnswered,
  });

  const selectedChannelIsReadableNow = useCallback((channelId: string) => (
    selectedChannelIdRef.current === channelId &&
    conversationViewOpen(viewRef.current) &&
    timelineActiveRef.current &&
    !document.hidden &&
    document.hasFocus()
  ), [selectedChannelIdRef, timelineActiveRef, viewRef]);

  // Highest message sequence that has actually been rendered inside the
  // timeline viewport, per channel. Read state only ever advances to this
  // high-water mark: a focused-but-unscrolled channel no longer counts as
  // having read messages that stayed above or below the fold.
  const viewportExposureRef = useRef<Record<string, number>>({});

  const handleTimelineMessageExposed = useCallback((channelId: string, sequence: number) => {
    if (!Number.isFinite(sequence) || sequence <= 0) return;
    const seen = viewportExposureRef.current[channelId] || 0;
    if (sequence > seen) viewportExposureRef.current[channelId] = sequence;
    const highWater = viewportExposureRef.current[channelId];
    markChannelReadToSequence(channelId, highWater);
    if (
      selectedChannelIdRef.current === channelId &&
      highWater >= latestSequence(presentedHistory())
    ) {
      markChannelMentionsSeen(channelId);
    }
  }, [selectedChannelIdRef, markChannelMentionsSeen, markChannelReadToSequence, presentedHistory]);

  const markSelectedChannelReadNow = useCallback(() => {
    const channelId = selectedChannelIdRef.current;
    if (!channelId || !selectedChannelIsReadableNow(channelId)) return;
    const exposed = viewportExposureRef.current[channelId] || 0;
    if (exposed <= 0) return;
    markChannelReadToSequence(channelId, exposed);
    if (exposed >= latestSequence(presentedHistory())) {
      markChannelMentionsSeen(channelId);
    }
  }, [selectedChannelIdRef, markChannelMentionsSeen, markChannelReadToSequence, presentedHistory, selectedChannelIsReadableNow]);
  return {
    markSelectedChannelReadNow, queueChannelTimelineScroll, resetChannelReadSync, viewportExposureRef,
    observeChannelReadSequence, updateChannelReadCounts, readOnThisDevice, markChannelResponded,
    markChannelReadToSequence, handleTimelineMessageExposed,
  };
}
