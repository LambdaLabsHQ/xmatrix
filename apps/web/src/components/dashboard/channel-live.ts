import type { LiveBlockDraftInput, WorkingPresenceInput } from "@xmatrix/protocol";
import type {
  HumanUpdateLiveBlockDraftMessage,
  HumanUpdateWorkingPresenceMessage,
} from "@xmatrix/protocol/connections/human";
import { createChannelBlockStreamStore } from "./channel-block-stream-store";
import { createChannelLiveWatch, type ChannelLiveWatchOptions } from "./channel-live-watch";
import { createInstanceLiveStore, type InstanceLiveStoreOptions } from "./instance-live-store";
import { createLiveBlockDraftStore } from "./live-block-draft-state";
import { createWorkingCursorStore } from "./working-cursor-state";

const SOCKET_OPEN = 1;

/**
 * Live output and unified working-cursor presence of the Channel on screen,
 * for one workspace shell: the watch that asks the Hub for it, the live-text
 * store, the unified `block_stream_v1` lattice store, and the working-cursor
 * presence store. All follow the same three facts (the socket's focus, the
 * page's visibility, the Channel's live Instances).
 */
export function createChannelLive(options: ChannelLiveWatchOptions & InstanceLiveStoreOptions = {}) {
  const store = createInstanceLiveStore(options);
  const blockStream = createChannelBlockStreamStore({ schedule: options.schedule, now: options.now });
  const presence = createWorkingCursorStore({ now: options.now });
  const drafts = createLiveBlockDraftStore({ now: options.now });
  const watch = createChannelLiveWatch(options);
  let activeSocket: Parameters<typeof watch.focused>[0] | null = null;
  let activeChannelId: string | null = null;

  return {
    store,
    blockStream,
    presence,
    drafts,
    /** `user_focus_channel` was just sent on this socket. */
    focused(socket: Parameters<typeof watch.focused>[0], channelId: string | null): void {
      activeSocket = socket;
      activeChannelId = channelId;
      store.focus(channelId);
      blockStream.focus(channelId);
      presence.focus(channelId);
      drafts.focus(channelId);
      watch.focused(socket, channelId);
    },
    /** The socket closed, or its reader signed out. */
    socketDown(): void {
      activeSocket = null;
      activeChannelId = null;
      store.clear();
      blockStream.suspend();
      presence.clear();
      drafts.clear();
      watch.socketDown();
    },
    visible: watch.visible,
    rewatch: watch.rewatch,
    instances(
      channelId: string | null,
      ids: ReadonlySet<string>,
      names?: ReadonlyMap<string, string>,
      rosterKnown = true,
    ): void {
      store.instances(channelId, ids, rosterKnown);
      presence.instances(channelId, ids, names, rosterKnown);
      watch.instances(channelId, ids);
    },
    /** Reports this person's working cursor on the focused Channel (Hub stamps `actor`). */
    reportHumanPresence(input: WorkingPresenceInput, channelId = activeChannelId): boolean {
      if (!activeSocket || activeSocket.readyState !== SOCKET_OPEN || !channelId) return false;
      const message: HumanUpdateWorkingPresenceMessage = {
        type: "user_working_presence",
        channelId,
        presence: input,
      };
      activeSocket.send(JSON.stringify(message));
      return true;
    },
    /** Broadcasts this person's transient real-time block draft (`user_live_block_draft`). */
    sendLiveBlockDraft(draft: LiveBlockDraftInput, channelId = activeChannelId): boolean {
      if (!activeSocket || activeSocket.readyState !== SOCKET_OPEN || !channelId) return false;
      const message: HumanUpdateLiveBlockDraftMessage = {
        type: "user_live_block_draft",
        channelId,
        draft,
      };
      activeSocket.send(JSON.stringify(message));
      return true;
    },
  };
}

export type ChannelLive = ReturnType<typeof createChannelLive>;
