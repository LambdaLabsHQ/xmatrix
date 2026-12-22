import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

/** Creates a Y.Doc + Awareness pair with Awareness's 3s check timer cleared for DO hibernation. */
export function createHibernatableYjsDoc(): { doc: Y.Doc; awareness: awarenessProtocol.Awareness } {
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  clearInterval(awareness._checkInterval);
  awareness.setLocalState(null);
  return { doc, awareness };
}

export function encodeYjsFrame(msgType: number, write: (enc: encoding.Encoder) => void): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, msgType);
  write(enc);
  return encoding.toUint8Array(enc);
}

export function encodeYjsJsonFrame(msgType: number, json: string): Uint8Array {
  return encodeYjsFrame(msgType, (enc) => encoding.writeVarString(enc, json));
}

export function encodeYjsSyncUpdate(syncType: number, update: Uint8Array): Uint8Array {
  return encodeYjsFrame(syncType, (enc) => syncProtocol.writeUpdate(enc, update));
}

export function encodeYjsAwarenessBytes(awarenessType: number, bytes: Uint8Array): Uint8Array {
  return encodeYjsFrame(awarenessType, (enc) => encoding.writeVarUint8Array(enc, bytes));
}

export function sendInitialYjsSyncAndAwareness(
  send: (connectionId: string, data: Uint8Array) => void,
  connectionId: string,
  syncType: number,
  awarenessType: number,
  doc: Y.Doc,
  awareness: awarenessProtocol.Awareness,
): void {
  send(connectionId, encodeYjsFrame(syncType, (enc) => syncProtocol.writeSyncStep1(enc, doc)));
  const clientIds = [...awareness.getStates().keys()];
  if (clientIds.length > 0) {
    send(connectionId, encodeYjsAwarenessBytes(awarenessType, awarenessProtocol.encodeAwarenessUpdate(awareness, clientIds)));
  }
}

export function applySyncMessageAndReply(
  decoder: decoding.Decoder,
  syncType: number,
  doc: Y.Doc,
  connectionId: string,
  send: (connectionId: string, data: Uint8Array) => void,
): void {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, syncType);
  syncProtocol.readSyncMessage(decoder, enc, doc, connectionId);
  if (encoding.length(enc) > 1) send(connectionId, encoding.toUint8Array(enc));
}
