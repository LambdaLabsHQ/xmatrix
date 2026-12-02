import { shareByKey } from "../../lib/same-value";
import {
  applyInstanceLive, commitLiveReply, expireLiveReplies, instanceLiveLabel, instanceLiveProgress, isInstanceLiveFrame,
  keepLiveInstances, liveBlockEditForMessage, liveReplies, liveReplyText, liveWork, nextLiveReplyExpiry, NO_INSTANCE_LIVE,
  type InstanceLiveProgress, type InstanceLiveState, type LiveBlockEditView, type LiveReplyRef, type LiveWorkRef,
} from "./instance-live-state";

type Cancel = () => void;

export type InstanceLiveStoreOptions = {
  /** Runs `flush` once, soon; returns how to call it off. */
  schedule?: (flush: () => void) => Cancel;
  setTimer?: (callback: () => void, ms: number) => Cancel;
  now?: () => number;
};

/* A hidden page draws no frame, and a frame asked for just before it was
   hidden never comes: the timer applies what arrived meanwhile, so nothing
   waits unapplied for the page to be shown again. */
const HIDDEN_FLUSH_MS = 250;

function scheduleOnAnimationFrame(flush: () => void): Cancel {
  const frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(flush) : undefined;
  const timer = setTimeout(flush, HIDDEN_FLUSH_MS);
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

function timeout(callback: () => void, ms: number): Cancel {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}

const NO_REPLIES: readonly LiveReplyRef[] = [];
const NO_WORK: readonly LiveWorkRef[] = [];

/**
 * Holds what the focused Channel's Instances are writing (instance-live-state.ts)
 * for the views that draw it. An Instance reports about twelve frames a
 * second: they are applied together once per animation frame, and each view
 * reads only the one value it draws, so a frame redraws one work row label
 * or one message row and never the timeline.
 */
export function createInstanceLiveStore(options: InstanceLiveStoreOptions = {}) {
  const schedule = options.schedule ?? scheduleOnAnimationFrame;
  const setTimer = options.setTimer ?? timeout;
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  const noInstances: ReadonlySet<string> = new Set();
  let state = NO_INSTANCE_LIVE;
  let replies = NO_REPLIES;
  let work = NO_WORK;
  // Read on every frame by each work row: one object per step, so a row redraws only when its own step moves.
  const progressHeld = new Map<string, InstanceLiveProgress>();
  const blockEditHeld = new Map<string, LiveBlockEditView>();
  let focusedChannelId: string | null = null;
  let live: { channelId: string | null; ids: ReadonlySet<string> } = { channelId: null, ids: noInstances };
  let pending: unknown[] = [];
  let cancelFlush: Cancel | null = null;
  let cancelExpiry: Cancel | null = null;

  const liveIds = () => (live.channelId !== null && live.channelId === focusedChannelId ? live.ids : noInstances);

  function commit(next: InstanceLiveState): void {
    if (next === state) return;
    state = next;
    replies = shareByKey(replies, liveReplies(state), (reply) => reply.replyMessageId);
    work = shareByKey(work, liveWork(state), (entry) => entry.instanceId);
    cancelExpiry?.();
    const expiry = nextLiveReplyExpiry(state);
    cancelExpiry = expiry === undefined ? null : setTimer(flush, Math.max(0, expiry - now()));
    for (const notify of listeners) notify();
  }

  function flush(): void {
    cancelFlush?.();
    cancelFlush = null;
    const frames = pending;
    pending = [];
    const at = now();
    const ids = liveIds();
    let next = expireLiveReplies(state, at);
    for (const frame of frames) {
      // Checked when applied, not when received: the focus or the Instance may have gone in between.
      if (!isInstanceLiveFrame(frame) || frame.channelId !== focusedChannelId || !ids.has(frame.instanceId)) continue;
      next = applyInstanceLive(next, frame, at);
    }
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
    /** The Channel this socket last focused. What another Channel's Instances wrote goes with its focus. */
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      focusedChannelId = channelId;
      reset();
    },
    /** The live Instances of a Channel, as its presence says now. */
    instances(channelId: string | null, ids: ReadonlySet<string>): void {
      live = { channelId, ids };
      commit(keepLiveInstances(state, liveIds()));
    },
    /** A Channel message arrived: if it is a reply being drawn live, it stands in its place from now on. */
    committed(messageId: string): void {
      commit(commitLiveReply(state, messageId));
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
    /** The replies that have a row. The same array until a reply begins or ends. */
    replies: (): readonly LiveReplyRef[] => replies,
    replyText: (replyMessageId: string): string | undefined => liveReplyText(state, replyMessageId),
    blockEdit(blockId: string): LiveBlockEditView | undefined {
      const next = liveBlockEditForMessage(state, blockId);
      const held = blockEditHeld.get(blockId);
      if (!next) { blockEditHeld.delete(blockId); return undefined; }
      if (held && held.instanceId === next.instanceId && held.mode === next.mode && held.text === next.text) return held;
      blockEditHeld.set(blockId, next);
      return next;
    },
    label: (instanceId: string): string | undefined => instanceLiveLabel(state.instances.get(instanceId)),
    /** The Instances at work and not writing a reply. The same array until one begins, ends or starts a reply. */
    work: (): readonly LiveWorkRef[] => work,
    /** What an Instance's work row says now; the same object while it says the same. */
    progress(instanceId: string): InstanceLiveProgress | undefined {
      const next = instanceLiveProgress(state.instances.get(instanceId));
      const held = progressHeld.get(instanceId);
      if (!next) { progressHeld.delete(instanceId); return undefined; }
      if (held && held.label === next.label && held.detail === next.detail && held.actions === next.actions && held.since === next.since && held.steps === next.steps && held.workMessageId === next.workMessageId && held.reply === next.reply) return held;
      progressHeld.set(instanceId, next);
      return next;
    },
  };
}

export type InstanceLiveStore = ReturnType<typeof createInstanceLiveStore>;
