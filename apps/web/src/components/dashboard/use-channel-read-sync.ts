import { useQueryClient } from "@tanstack/react-query";
import { sameChannelFreshInkReadState, type ChannelSnapshot } from "@xmatrix/protocol";
import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { sameValue } from "../../lib/same-value";
import { applyChannelReadStateToCatalog } from "./channel-catalog-read-state";
import { withChannelReadState } from "./channel-read-state";
import { channelReadSync, type ChannelReadSync } from "./channel-read-sync";
import type { RealtimeChannels } from "./instance-store";
import {
  syncChannelReadCursor,
  updateChannelReadState,
  type ChannelReadStateUpdate,
} from "./workspace-admin-views";
import type { AppView } from "./workspace-shell-navigation";

type ReadCountsUpdater = (
  updater: (current: Record<string, number>) => Record<string, number>,
) => void;

type UseChannelReadSyncOptions = {
  accessTokenRef: MutableRefObject<string | undefined>;
  userId: string | undefined;
  channelsRef: MutableRefObject<ChannelSnapshot[]>;
  realtimeChannels?: RealtimeChannels;
  selectedChannelIdRef: MutableRefObject<string | null>;
  timelineActiveRef: MutableRefObject<boolean>;
  viewRef: MutableRefObject<AppView>;
  setChannels: Dispatch<SetStateAction<ChannelSnapshot[]>>;
  updateChannelReadCounts: ReadCountsUpdater;
  /** Told as the Hub's answer for a Channel is applied: a read asked before it is older than it. */
  onReadStateAnswered?: (channelId: string) => void;
};

export function useChannelReadSync({
  accessTokenRef,
  userId,
  channelsRef,
  realtimeChannels,
  selectedChannelIdRef,
  timelineActiveRef,
  viewRef,
  setChannels,
  updateChannelReadCounts,
  onReadStateAnswered,
}: UseChannelReadSyncOptions) {
  const lastSyncedReadSequenceRef = useRef<Record<string, number>>({});
  const coordinatorRef = useRef<ChannelReadSync | null>(null);
  const queryClient = useQueryClient();
  // The coordinator is built once, so the acknowledgement handler reads the
  // current viewer through a ref rather than closing over the first one.
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const lookupChannel = useCallback((channelId: string): ChannelSnapshot | undefined => (
    realtimeChannels ? realtimeChannels.get(channelId) : channelsRef.current.find((c) => c.id === channelId)
  ), [channelsRef, realtimeChannels]);

  const applyReadState = useCallback((channelId: string, readState: ChannelReadStateUpdate) => {
    const readSequence = Math.max(
      lastSyncedReadSequenceRef.current[channelId] || 0,
      readState.readSequence || 0,
    );
    lastSyncedReadSequenceRef.current[channelId] = readSequence;
    onReadStateAnswered?.(channelId);
    const nextReadState: ChannelReadStateUpdate = {
      ...readState,
      readSequence,
    };
    const before = lookupChannel(channelId);
    const attentionChanged = before ? !sameValue(before.attention, nextReadState.attention) : true;
    const freshInkChanged = Boolean(
      nextReadState.freshInkReadState
      && (!before || !sameChannelFreshInkReadState(before.freshInkReadState, nextReadState.freshInkReadState)),
    );
    // When the viewer is actively following the open Flow and the Hub echoes back
    // only a forward `readSequence` with no attention or fresh-ink change, the
    // sidebar already reflects `channelReadCounts` immediately; patch in O(1) on
    // the live store and skip the 1,000-row catalog/shell cascade (the next 500ms
    // catalog window promotes `readSequence` in batch).
    const routineOpenTailRead = Boolean(
      before
      && selectedChannelIdRef.current === channelId
      && !attentionChanged
      && !freshInkChanged
      && (before.attention?.unreadAttentionCount ?? 0) === 0
      && (before.readSequence ?? 0) >= Math.max(0, (before.messageCount ?? 0) - 1),
    );
    if (realtimeChannels) {
      realtimeChannels.patchOne(
        channelId,
        (channel) => withChannelReadState(channel, nextReadState),
        undefined,
        routineOpenTailRead ? "live" : "catalog",
      );
    } else {
      setChannels((current) => updateChannelReadState(current, channelId, nextReadState));
    }
    if (routineOpenTailRead) return;
    // The sidebar badge is rendered from the paged catalog, which no
    // realtime read update reaches. Without this the channel stays lit
    // after it has been read, until the catalog happens to refetch.
    const currentUserId = userIdRef.current;
    if (currentUserId) {
      applyChannelReadStateToCatalog({
        client: queryClient,
        prefix: xmatrixQueryKeys.all({ userId: currentUserId }),
        readStates: new Map([[channelId, nextReadState]]),
      });
    }
  }, [lookupChannel, onReadStateAnswered, queryClient, realtimeChannels, selectedChannelIdRef, setChannels]);
  const applyReadStateRef = useRef(applyReadState);
  applyReadStateRef.current = applyReadState;

  if (!coordinatorRef.current) {
    coordinatorRef.current = channelReadSync<ChannelReadStateUpdate>({
      send: (channelId, sequence) => {
        const accessToken = accessTokenRef.current;
        return accessToken
          ? syncChannelReadCursor(accessToken, channelId, sequence)
          : Promise.resolve(undefined);
      },
      onSuccess: (channelId, readState) => applyReadStateRef.current(channelId, readState),
      // The account can change a commit before the reset that starts its session over.
      reader: () => userIdRef.current,
    });
  }

  /** The reader is done with what waits on them in a conversation: read to its head, mentions answered. */
  const markChannelResponded = useCallback(async (channelId: string) => {
    const accessToken = accessTokenRef.current;
    const channel = lookupChannel(channelId);
    const sequence = Math.max(channel?.historyHeadSequence ?? 0, channel?.messageCount ?? 0,
      channel?.attention?.lastMessageSequence ?? 0);
    if (!accessToken || sequence <= 0) return;
    // Written only while the session and reader that asked are still here.
    await coordinatorRef.current!.respond(channelId, sequence,
      () => syncChannelReadCursor(accessToken, channelId, sequence, true),
      (readState) => {
        // The Hub omits a cleared attention summary, and that absence is the answer.
        if (readState) {
          applyReadState(channelId, {
            attention: readState.attention,
            readSequence: readState.readSequence,
            ...(readState.freshInkReadState ? { freshInkReadState: readState.freshInkReadState } : {}),
          });
        }
        updateChannelReadCounts((current) => (current[channelId] || 0) >= sequence
          ? current : { ...current, [channelId]: sequence });
      });
  }, [accessTokenRef, applyReadState, lookupChannel, updateChannelReadCounts]);

  useEffect(() => () => coordinatorRef.current?.reset(), []);

  const markChannelReadToSequence = useCallback((
    channelId: string,
    sequence: number | undefined,
  ) => {
    if (sequence === undefined || !Number.isFinite(sequence) || sequence <= 0) return;
    if (
      selectedChannelIdRef.current !== channelId ||
      viewRef.current !== "messages" ||
      !timelineActiveRef.current ||
      document.hidden ||
      !document.hasFocus()
    ) return;

    coordinatorRef.current!.noteRead(channelId, sequence);
    const accessToken = accessTokenRef.current;
    const channelAttentionUnread = lookupChannel(channelId)
      ?.attention?.unreadAttentionCount || 0;
    if (accessToken) {
      coordinatorRef.current!.observe(channelId, lastSyncedReadSequenceRef.current[channelId]);
      coordinatorRef.current!.enqueue(channelId, sequence, {
        attentionUnread: channelAttentionUnread > 0,
      });
    }

    updateChannelReadCounts((current) => {
      if ((current[channelId] || 0) >= sequence) return current;
      return { ...current, [channelId]: sequence };
    });
  }, [
    accessTokenRef,
    lookupChannel,
    selectedChannelIdRef,
    timelineActiveRef,
    updateChannelReadCounts,
    viewRef,
  ]);

  const observeChannelReadSequence = useCallback((channelId: string, sequence: number) => {
    lastSyncedReadSequenceRef.current[channelId] = sequence;
    coordinatorRef.current?.observe(channelId, sequence);
  }, []);

  const resetChannelReadSync = useCallback(() => {
    coordinatorRef.current?.reset();
    lastSyncedReadSequenceRef.current = {};
  }, []);

  const readOnThisDevice = useCallback((channelId: string) => coordinatorRef.current!.readHere(channelId), []);

  return {
    markChannelResponded,
    markChannelReadToSequence,
    observeChannelReadSequence,
    readOnThisDevice,
    resetChannelReadSync,
  };
}
