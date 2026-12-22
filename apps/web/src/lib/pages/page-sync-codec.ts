import { blockSessionCrdtReconnectAction } from "@xmatrix/core-mbt";
import { DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import type { Decoder } from "lib0/decoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import type { Doc } from "yjs";

/** Shared WebSocket auto-response ping cadence for hibernatable Yjs session DOs. */
export const YJS_SESSION_HEARTBEAT_PING = "ping";
export const YJS_SESSION_HEARTBEAT_INTERVAL_MS = 25_000;
export const YJS_SESSION_HEARTBEAT_TIMEOUT_MS = 10_000;

/** Resolves a Hub-relative WebSocket path (`socketPath`) against the configured Hub origin. */
export function resolveHubWebSocketUrl(socketPath: string): string {
  const url = new URL(socketPath, normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

/**
 * Single client-side CRDT reconnect lineage check delegating to Z3-verified
 * `blockSessionCrdtReconnectAction`, shared by `PageLiveSession` and `ChannelBlockYjsSession`.
 */
export function checkCrdtReconnectEpoch(input: {
  readonly hasSyncedOnce: boolean;
  readonly currentEpoch: string | null;
  readonly serverEpoch: string | undefined;
}): { readonly action: "continue" | "reset_epoch"; readonly nextEpoch: string | null } {
  const normalizedServerEpoch =
    typeof input.serverEpoch === "string" && input.serverEpoch.length > 0 ? input.serverEpoch : null;
  const hasServerEpoch = normalizedServerEpoch !== null;
  const epochMatches = Boolean(
    hasServerEpoch && input.currentEpoch !== null && normalizedServerEpoch === input.currentEpoch,
  );
  const action = blockSessionCrdtReconnectAction(input.hasSyncedOnce, hasServerEpoch, epochMatches);
  if (action === "reset_epoch") {
    return { action: "reset_epoch", nextEpoch: normalizedServerEpoch };
  }
  return { action: "continue", nextEpoch: normalizedServerEpoch ?? input.currentEpoch };
}

/** Sends SyncStep1 and (when unparked) initial local awareness over a newly opened/verified Yjs socket. */
export function sendYjsInitialSync(
  socket: { send(data: Uint8Array | string): void },
  doc: Doc,
  awareness: awarenessProtocol.Awareness,
  parked: boolean,
): void {
  socket.send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, doc)));
  if (!parked) {
    socket.send(
      encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID])),
    );
  }
}

/** Removes all remote awareness client entries on disconnect while keeping the local client intact. */
export function clearRemoteAwareness(
  awareness: awarenessProtocol.Awareness,
  doc: Doc,
  origin: unknown,
): void {
  const remoteIds = Array.from(awareness.getStates().keys()).filter((id) => id !== doc.clientID);
  if (remoteIds.length > 0) {
    awarenessProtocol.removeAwarenessStates(awareness, remoteIds, origin);
  }
}

/**
 * Publishes local user awareness safely even when local state was previously cleared
 * to `null` (e.g. `startParked` / `park()`), where `setLocalStateField` is a no-op.
 */
export function publishLocalAwarenessUser(
  awareness: awarenessProtocol.Awareness,
  user: { readonly id?: string; readonly name: string; readonly color: string },
): void {
  const nextUser = { ...user, kind: "user" as const };
  const current = awareness.getLocalState();
  if (current === null) {
    awareness.setLocalState({ user: nextUser });
  } else {
    awareness.setLocalState({ ...current, user: nextUser });
  }
}

/** Drains and merges a queue of local Yjs updates into a single wire update (or null if empty). */
export function drainMergedYjsUpdates(updates: Uint8Array[]): Uint8Array | null {
  if (updates.length === 0) return null;
  const batch = updates.splice(0);
  return batch.length === 1 ? batch[0]! : Y.mergeUpdates(batch);
}

/** Outer page-session framing; the caller supplies the standard Yjs sync payload. */
export function encodePageSync(write: (encoder: encoding.Encoder) => void): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  write(encoder);
  return encoding.toUint8Array(encoder);
}

export function encodePageAwareness(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 1);
  encoding.writeVarUint8Array(encoder, update);
  return encoding.toUint8Array(encoder);
}

/** An empty Yjs response is just the outer tag and must never be sent. */
export function readPageSyncReply(decoder: Decoder, doc: Doc, origin: unknown): { kind: number; reply?: Uint8Array } {
  let kind = 0;
  const reply = encodePageSync(encoder => { kind = syncProtocol.readSyncMessage(decoder, encoder, doc, origin); });
  return { kind, ...(reply.length > 1 ? { reply } : {}) };
}

const MAX_DEFERRED_INBOUND_AWARENESS = 64;

/**
 * Shared single-owner buffer for inbound remote Yjs sync/awareness frames deferred
 * while the local user is actively composing, typing, or dictating on mobile.
 */
export interface InboundSyncDeferBuffer {
  setGate(gate: (() => boolean) | null): void;
  isDeferred(): boolean;
  deferSyncFrameIfNeeded(decoder: Decoder, rawFrame: Uint8Array, synced: boolean): boolean;
  deferAwarenessIfNeeded(update: Uint8Array, synced: boolean): boolean;
  drain(handlers: {
    readonly canApply: () => boolean;
    readonly applySyncFrame: (frame: Uint8Array) => void;
    readonly applyAwareness: (update: Uint8Array) => void;
  }): void;
  clear(): void;
}

export function createInboundSyncDeferBuffer(): InboundSyncDeferBuffer {
  let gate: (() => boolean) | null = null;
  let syncFrames: Uint8Array[] = [];
  let awarenessUpdates: Uint8Array[] = [];

  const isDeferred = (): boolean => Boolean(gate?.());

  return {
    setGate(nextGate) {
      gate = nextGate;
    },
    isDeferred,
    deferSyncFrameIfNeeded(decoder, rawFrame, synced) {
      if (!synced || !isDeferred()) return false;
      const syncKind = decoding.peekVarUint(decoder);
      if (syncKind !== syncProtocol.messageYjsUpdate && syncKind !== syncProtocol.messageYjsSyncStep2) {
        return false;
      }
      syncFrames.push(rawFrame.slice());
      return true;
    },
    deferAwarenessIfNeeded(update, synced) {
      if (!synced || !isDeferred()) return false;
      awarenessUpdates.push(update);
      if (awarenessUpdates.length > MAX_DEFERRED_INBOUND_AWARENESS) {
        awarenessUpdates.shift();
      }
      return true;
    },
    drain({ canApply, applySyncFrame, applyAwareness }) {
      if (!canApply() || isDeferred()) return;
      while (syncFrames.length > 0) {
        if (!canApply() || isDeferred()) return;
        applySyncFrame(syncFrames.shift()!);
      }
      while (awarenessUpdates.length > 0) {
        if (!canApply() || isDeferred()) return;
        applyAwareness(awarenessUpdates.shift()!);
      }
    },
    clear() {
      syncFrames = [];
      awarenessUpdates = [];
    },
  };
}
