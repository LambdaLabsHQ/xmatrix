import { createChannelLiveWatch, type ChannelLiveWatchOptions } from "./channel-live-watch";
import { createInstanceLiveStore, type InstanceLiveStoreOptions } from "./instance-live-store";

/**
 * Live output of the Channel on screen, for one workspace shell: the watch
 * that asks the Hub for it and the store that holds what comes. Both follow
 * the same three facts (the socket's focus, the page's visibility, the
 * Channel's live Instances), so they are told together.
 */
export function createChannelLive(options: ChannelLiveWatchOptions & InstanceLiveStoreOptions = {}) {
  const store = createInstanceLiveStore(options);
  const watch = createChannelLiveWatch(options);
  return {
    store,
    /** `user_focus_channel` was just sent on this socket. */
    focused(socket: Parameters<typeof watch.focused>[0], channelId: string | null): void {
      store.focus(channelId);
      watch.focused(socket, channelId);
    },
    /** The socket closed, or its reader signed out. */
    socketDown(): void {
      store.clear();
      watch.socketDown();
    },
    visible: watch.visible,
    rewatch: watch.rewatch,
    instances(channelId: string | null, ids: ReadonlySet<string>): void {
      store.instances(channelId, ids);
      watch.instances(channelId, ids);
    },
  };
}

export type ChannelLive = ReturnType<typeof createChannelLive>;
