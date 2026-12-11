import { filterStream, pipeStream } from "@xmatrix/protocol";
import type { HumanInstanceLiveMessage } from "@xmatrix/protocol/connections/human";
import {
  applyInstanceLive,
  clearLiveWork,
  instanceLiveLabel,
  instanceLiveProgress,
  isInstanceLiveFrame,
  keepLiveInstances,
  NO_INSTANCE_LIVE,
  type InstanceLiveProgress,
  type InstanceLiveState,
} from "./instance-live-state";
import { resolveIosThermalPolicy } from "./mobile-dock-policy";

type Cancel = () => void;

export type InstanceLiveStoreOptions = {
  /** Runs `flush` once, soon; returns how to call it off. */
  schedule?: (flush: () => void) => Cancel;
  now?: () => number;
};

/* A hidden page draws no frame, and a frame asked for just before it was
   hidden never comes: the timer applies what arrived meanwhile, so nothing
   waits unapplied for the page to be shown again. */
const HIDDEN_FLUSH_MS = 250;

export function scheduleAnimationFlush(flush: () => void): Cancel {
  const { streamCoalesceMs } = resolveIosThermalPolicy({
    wsPushLive: true,
    paneActive: true,
    requestedClockMs: 5_000,
  });
  // On iOS WKWebView, coalesce streaming token/work bursts to the Z3-proved
  // 100 ms (<=10 Hz) ceiling instead of waking ProMotion 60-120 Hz rAF loops
  // that re-parse Markdown and re-layout Virtuoso on every frame.
  if (streamCoalesceMs > 16) {
    const timer = setTimeout(flush, streamCoalesceMs);
    return () => clearTimeout(timer);
  }
  const frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(flush) : undefined;
  const timer = setTimeout(flush, HIDDEN_FLUSH_MS);
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/**
 * Pure functional frame pipeline for transient work-step and cursor progress
 * (`instance_live`). Frames are batched per animation frame through `pipeStream`
 * and memoized per Instance so only the affected cursor/popover redraws.
 */
export function createInstanceLiveStore(options: InstanceLiveStoreOptions = {}) {
  const schedule = options.schedule ?? scheduleAnimationFlush;
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  const noInstances: ReadonlySet<string> = new Set();
  let state = NO_INSTANCE_LIVE;
  const progressHeld = new Map<string, InstanceLiveProgress>();
  let focusedChannelId: string | null = null;
  let live: { channelId: string | null; ids: ReadonlySet<string>; rosterKnown: boolean } = {
    channelId: null,
    ids: noInstances,
    rosterKnown: false,
  };
  let pending: unknown[] = [];
  let cancelFlush: Cancel | null = null;

  const liveIds = () => (live.channelId !== null && live.channelId === focusedChannelId ? live.ids : noInstances);

  function commit(next: InstanceLiveState): void {
    if (next === state) return;
    state = next;
    for (const notify of listeners) notify();
  }

  function flush(): void {
    cancelFlush?.();
    cancelFlush = null;
    const frames = pending;
    pending = [];
    const at = now();
    const enforceLiveIds = live.channelId === focusedChannelId && (live.rosterKnown || live.ids.size > 0);
    const ids = liveIds();
    let next = state;
    const applyBatch = pipeStream(
      filterStream(isInstanceLiveFrame),
      filterStream((frame: HumanInstanceLiveMessage) =>
        frame.channelId === focusedChannelId && (!enforceLiveIds || ids.has(frame.instanceId))),
    )((frame) => {
      next = applyInstanceLive(next, frame, at);
    });
    for (const frame of frames) applyBatch(frame);
    commit(next);
  }

  function reset(): void {
    cancelFlush?.();
    cancelFlush = null;
    pending = [];
    commit(NO_INSTANCE_LIVE);
  }

  return {
    /** A frame off the socket, of any shape: applied with the others of its animation frame. */
    receive(frame: unknown): void {
      if (focusedChannelId === null) return;
      pending.push(frame);
      cancelFlush ??= schedule(flush);
    },
    /** Applies what has arrived without waiting for the next animation frame. */
    flush,
    /** The Channel this socket last focused. What another Channel's Instances reported goes with its focus. */
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      focusedChannelId = channelId;
      reset();
    },
    /** The live Instances of a Channel, as its presence says now. */
    instances(channelId: string | null, ids: ReadonlySet<string>, rosterKnown = true): void {
      live = { channelId, ids, rosterKnown };
      if (channelId !== focusedChannelId || rosterKnown || ids.size > 0) {
        commit(keepLiveInstances(state, liveIds()));
      }
    },
    /** A Channel message finalized: flush pending frames, then reset a matching legacy work stretch. */
    committedWork(messageId: string): void {
      if (pending.length > 0) flush();
      commit(clearLiveWork(state, messageId, now()));
    },
    /** The socket closed or its reader left: nothing held outlives it. */
    clear(): void {
      focusedChannelId = null;
      reset();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    label: (instanceId: string): string | undefined => instanceLiveLabel(state.instances.get(instanceId)),
    /** What an Instance's cursor/popover says now; the same object while it says the same. */
    progress(instanceId: string): InstanceLiveProgress | undefined {
      const next = instanceLiveProgress(state.instances.get(instanceId));
      const held = progressHeld.get(instanceId);
      if (!next) { progressHeld.delete(instanceId); return undefined; }
      if (
        held
        && held.state === next.state
        && held.label === next.label
        && held.detail === next.detail
        && held.actions === next.actions
        && held.phaseSince === next.phaseSince
        && held.authoritativePhaseSince === next.authoritativePhaseSince
        && held.since === next.since
        && held.steps === next.steps
        && held.workMessageId === next.workMessageId
        && held.anchorMessageId === next.anchorMessageId
      ) {
        return held;
      }
      progressHeld.set(instanceId, next);
      return next;
    },
  };
}

export type InstanceLiveStore = ReturnType<typeof createInstanceLiveStore>;
