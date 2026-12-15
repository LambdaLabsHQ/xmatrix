/**
 * A pushed frame already says which Flow changed. The sidecar reads it stales
 * (the Page edits its messages made, the Memory cursor trail) are whole-window
 * reads, so an Agent evolving a block in place used to cancel and restart both
 * reads on every frame. Per Flow and read, the first push in a quiet window
 * reads at once and every later push inside it folds into one trailing read:
 * an isolated update is as immediate as before, and the last update of a burst
 * is always read.
 */
export type ChannelSidecarKind = "page-message-edits" | "conversation-memory-cursor-trail";

export const CHANNEL_SIDECAR_REFRESH_WINDOW_MS = 1_000;

type Timers = {
  readonly setTimeout: (run: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
};

const globalTimers: Timers = {
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
};

export function createChannelSidecarRefresh(
  refresh: (kind: ChannelSidecarKind, channelId: string) => void,
  isWarming: (channelId: string) => boolean,
  windowMs: number = CHANNEL_SIDECAR_REFRESH_WINDOW_MS,
  timers: Timers = globalTimers,
) {
  // One open window per (read, Flow); `pending` records a push it absorbed.
  const windows = new Map<string, { kind: ChannelSidecarKind; channelId: string; pending: boolean; handle: unknown }>();
  const open = (key: string, kind: ChannelSidecarKind, channelId: string) => {
    const window = { kind, channelId, pending: false, handle: undefined as unknown };
    window.handle = timers.setTimeout(() => {
      if (!window.pending) {
        windows.delete(key);
        return;
      }
      refresh(kind, channelId);
      open(key, kind, channelId);
    }, windowMs);
    windows.set(key, window);
  };
  return {
    request(kind: ChannelSidecarKind, channelId: string) {
      if (!channelId) return;
      const key = `${kind}\u0000${channelId}`;
      const held = windows.get(key);
      // A recently departed Flow already batches reads in its watcher.
      // Invalidate before that watcher reads the new revision. A trailing
      // invalidation could discard the verified answer just before return.
      if (isWarming(channelId)) {
        if (held) {
          timers.clearTimeout(held.handle);
          windows.delete(key);
        }
        refresh(kind, channelId);
        return;
      }
      if (held) {
        held.pending = true;
        return;
      }
      refresh(kind, channelId);
      open(key, kind, channelId);
    },
    dispose() {
      for (const window of windows.values()) timers.clearTimeout(window.handle);
      windows.clear();
    },
  };
}
