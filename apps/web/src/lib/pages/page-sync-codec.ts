import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import type { Decoder } from "lib0/decoding";
import * as syncProtocol from "y-protocols/sync";
import type { Doc } from "yjs";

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
