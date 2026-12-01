import assert from "node:assert/strict";
import test from "node:test";

import { HandoffPipeBroker } from "../src/handoff-p2p-pipe.ts";

class FakeSocket {
  constructor() {
    this.sent = [];
    this.closed = null;
  }
  send(data) {
    this.sent.push(data);
  }
  close(code, reason) {
    this.closed = { code, reason };
  }
}

test("HandoffPipeBroker pairs sender and receiver with single-use tokens, bridges binary frames, and rejects text/reused tokens", async () => {
  const originalWebSocketPair = globalThis.WebSocketPair;
  const originalResponse = globalThis.Response;
  const accepted = [];
  globalThis.WebSocketPair = class {
    constructor() {
      this[0] = new FakeSocket();
      this[1] = new FakeSocket();
    }
  };
  // Node's Response forbids status 101; stub minimally for the unit test.
  globalThis.Response = class extends originalResponse {
    constructor(body, init) {
      if (init?.status === 101) {
        super(null, { status: 200 });
        this.webSocket = init.webSocket;
        this.upgradeStatus = 101;
        return;
      }
      super(body, init);
    }
    static json(data, init) {
      return originalResponse.json(data, init);
    }
  };

  try {
    const broker = new HandoffPipeBroker();
    const transferId = "xfer-test-123456";
    const reg = broker.register({
      transferId,
      sourceOwnerUserId: "owner-1",
      sourceMachineId: "machine:a",
      sourceHostId: "host-a",
      channelId: "ch-1",
    });
    assert.equal(reg.status, 200);

    // Unauthorized request is refused.
    assert.equal(broker.mintTokens({ transferId, sourceMachineId: "machine:a", authorized: false }).status, 403);

    const mintedRes = broker.mintTokens({ transferId, sourceMachineId: "machine:a", authorized: true });
    assert.equal(mintedRes.status, 200);
    const { senderToken, receiverToken } = await mintedRes.json();
    assert.ok(senderToken && receiverToken && senderToken !== receiverToken);

    const connectReq = (role, token) => new Request(
      `https://relay-runtime/internal/handoff-pipe/connect?transferId=${transferId}&role=${role}&token=${token}`,
      { headers: { upgrade: "websocket" } },
    );

    // Wrong token rejected.
    assert.equal(broker.connect(connectReq("receiver", "wrong-token"), () => {}).status, 403);

    // Receiver connects first and sends a buffered encrypted frame before sender arrives.
    const rRes = broker.connect(connectReq("receiver", receiverToken), (ws) => accepted.push(ws));
    assert.equal(rRes.upgradeStatus, 101);
    const receiverServer = accepted[0];

    // Single-use token cannot be replayed.
    assert.equal(broker.connect(connectReq("receiver", receiverToken), () => {}).status, 403);

    const helloBytes = new Uint8Array([1, 2, 3, 4]).buffer;
    assert.equal(broker.handleMessage(receiverServer, helloBytes), true);

    // Sender connects and immediately receives the buffered binary frame.
    const sRes = broker.connect(connectReq("sender", senderToken), (ws) => accepted.push(ws));
    assert.equal(sRes.upgradeStatus, 101);
    const senderServer = accepted[1];
    assert.equal(senderServer.sent.length, 1);
    assert.deepEqual(new Uint8Array(senderServer.sent[0]), new Uint8Array([1, 2, 3, 4]));

    // Sender sends encrypted chunk back to receiver.
    const chunkBytes = new Uint8Array([9, 8, 7]).buffer;
    assert.equal(broker.handleMessage(senderServer, chunkBytes), true);
    assert.equal(receiverServer.sent.length, 1);
    assert.deepEqual(new Uint8Array(receiverServer.sent[0]), new Uint8Array([9, 8, 7]));

    // Closing one side tears down the peer and forgets the session.
    assert.equal(broker.handleClose(receiverServer), true);
    assert.equal(senderServer.closed?.code, 1000);
    assert.equal(broker.owns(senderServer), false);
    assert.equal(broker.owns(receiverServer), false);
    assert.equal(broker.peekTicket(transferId), undefined);
  } finally {
    globalThis.WebSocketPair = originalWebSocketPair;
    globalThis.Response = originalResponse;
  }
});
