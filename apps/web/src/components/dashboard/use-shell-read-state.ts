import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthUser } from "@/lib/auth-context";
import type { ChannelMessage, LiveChannel, ObservabilityEvent } from "@xmatrix/protocol";
import type { RealtimeChannels } from "./instance-store";
import type { AppView } from "./workspace-shell-navigation";
import { useCallback, useRef } from "react";
import { writeChannelReadCounts, writeChannelMentionClearedAt, latestChannelMentionTimestampMs, conversationViewOpen, latestSequence } from "./workspace-shell-modules";
import { TIMELINE_BOTTOM_STICK_MS } from "./workspace-shell-constants";
import { useChannelReadSync } from "./use-channel-read-sync";

export interface ShellReadStateContext {
  accessTokenRef: RefObject<string | undefined>;
  channelsRef: RefObject<LiveChannel[]>;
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

/**
 * The reader's place in the open conversation: what has been read, mentions
 * seen, and the scroll the next landing asks for.
 */
export function useShellReadState(ctx: ShellReadStateContext) {
  const {
    accessTokenRef, channelsRef, eventsRef, noteReadStateAnswered, pendingChannelScrollRef, presentedHistory,
    selectedChannelIdRef, setChannelMentionClearedAt, setChannelReadCounts, setChannels, timelineActiveRef,
    timelineBottomStickUntilRef, timelinePinnedToBottomRef, timelineScrollTopRef, user, viewRef,
  } = ctx;
  const updateChannelReadCounts = useCallback((
    updater: (current: Record<string, number>) => Record<string, number>
  ) => {
    if (!user?.id) return;
    setChannelReadCounts((current) => {
      const next = updater(current);
      if (next === current) return current;
      writeChannelReadCounts(user.id, next);
      return next;
    });
  }, [setChannelReadCounts, user?.id]);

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
