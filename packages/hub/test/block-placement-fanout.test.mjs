import assert from "node:assert/strict";
import test from "node:test";
import * as decoding from "lib0/decoding";
import { PAGE_MESSAGE_NOTICE } from "../src/page-session.ts";
import { deliverPageSessionBlockViewFrame } from "../src/page-session-do.ts";
import { createRelayRuntimeProductAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";

function decodeNoticeBytes(raw) {
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const decoder = decoding.createDecoder(bytes);
  assert.equal(decoding.readVarUint(decoder), PAGE_MESSAGE_NOTICE);
  return JSON.parse(decoding.readVarString(decoder));
}

function hydratedHumanSocket(userId, focusedChannelId = "ch-non-home") {
  const nowIso = new Date().toISOString();
  const session = {
    user: { id: userId, email: `${userId}@example.test`, name: userId },
    connectedAt: nowIso,
    lastSeenAt: nowIso,
    focusedChannelId,
    deviceClient: "web",
    clientVersion: "2.0.0",
    clientProtocolVersion: 2,
  };
  return new AttachedSocket({
    version: 1,
    domain: "human",
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
    session,
  });
}

function hydratedAgentSocket(channelId, instanceId, ownerUserId) {
  return new AttachedSocket(
    agentInstanceAttachment({
      principal: { ownerUserId, runId: `${instanceId}#1` },
      run: { instanceId, channelId },
    }),
  );
}

test("deliverHumanBlockViewFrame pushes read-only block_updated ONLY to authorized Humans and NEVER wakes Agents", () => {
  const authorizedHuman = hydratedHumanSocket("u-authorized");
  const unauthorizedHuman = hydratedHumanSocket("u-unauthorized");
  const liveAgent = hydratedAgentSocket("ch-non-home", "ch-non-home:1", "u-authorized");
  const sockets = [authorizedHuman, unauthorizedHuman, liveAgent];

  const adapter = createRelayRuntimeProductAdapter(
    {
      acceptWebSocket: (socket) => sockets.push(socket),
      getWebSockets: () => sockets,
    },
    {
      human: () => ({ authenticate: async () => { throw new Error("unused"); } }),
      agentInstance: () => ({ authenticate: async () => { throw new Error("unused"); } }),
      machineDaemon: () => ({ authenticate: async () => { throw new Error("unused"); } }),
    },
  );

  // Fan out 10 read-only `block_updated` frames for a block placed in `ch-non-home`.
  for (let i = 1; i <= 10; i++) {
    const delivered = adapter.deliverHumanBlockViewFrame(["u-authorized"], {
      type: "block_updated",
      containerId: "ch-non-home",
      containerKind: "channel",
      blockId: "blk-shared-1",
      homeContainerId: "ch-home",
      homeContainerKind: "channel",
      entityVersion: i + 1,
      body: `Edit #${i}`,
      readOnlyView: true,
      updatedAt: "2026-12-02T12:30:00.000Z",
    });
    assert.equal(delivered, 1);
  }

  assert.equal(authorizedHuman.sent.length, 10);
  assert.equal(authorizedHuman.sent[9].type, "block_updated");
  assert.equal(authorizedHuman.sent[9].readOnlyView, true);
  assert.equal(authorizedHuman.sent[9].body, "Edit #10");

  assert.equal(unauthorizedHuman.sent.length, 0, "unauthorized Human must receive 0 frames");
  assert.equal(liveAgent.sent.length, 0, "non-home Agent Instance must receive 0 frames and 0 work wakeups");
});

test("deliverPageSessionBlockViewFrame updates authorized Human viewers only and skips unauthorized viewers & coWriter Agents", () => {
  const makeSocket = (attachment) => {
    const sent = [];
    return {
      sent,
      deserializeAttachment: () => attachment,
      send: (data) => sent.push(data),
    };
  };
  const viewerAllowed = makeSocket({
    connectionId: "c1",
    spaceId: "sp-1",
    pageId: "pg-non-home",
    principal: { kind: "user", id: "u-allowed", label: "Allowed" },
    canEdit: true,
    coWriter: false,
  });
  const viewerDenied = makeSocket({
    connectionId: "c2",
    spaceId: "sp-1",
    pageId: "pg-non-home",
    principal: { kind: "user", id: "u-denied", label: "Denied" },
    canEdit: false,
    coWriter: false,
  });
  const coWriterAgent = makeSocket({
    connectionId: "c3",
    spaceId: "sp-1",
    pageId: "pg-non-home",
    principal: { kind: "agent", id: "agent-cowriter", label: "CoWriter", conversationId: "ch-co" },
    canEdit: true,
    coWriter: true,
  });

  const frame = {
    type: "block_updated",
    containerId: "pg-non-home",
    containerKind: "page",
    blockId: "blk-1",
    homeContainerId: "ch-home",
    homeContainerKind: "channel",
    entityVersion: 3,
    body: "Live updated body",
    readOnlyView: true,
    updatedAt: "2026-12-02T12:31:00.000Z",
  };
  const result = deliverPageSessionBlockViewFrame(
    [viewerAllowed, viewerDenied, coWriterAgent],
    { frame, allowedUserIds: ["u-allowed"] },
  );
  assert.deepEqual(result, { ok: true, delivered: 1 });

  assert.equal(viewerAllowed.sent.length, 1);
  assert.deepEqual(decodeNoticeBytes(viewerAllowed.sent[0]), { type: "block_updated", frame });
  assert.equal(viewerDenied.sent.length, 0, "viewer without home read access must not receive frame");
  assert.equal(coWriterAgent.sent.length, 0, "coWriter Agent socket must not receive frame");

  // Malformed frame fails closed cleanly.
  assert.deepEqual(
    deliverPageSessionBlockViewFrame([viewerAllowed], { frame: { ...frame, readOnlyView: false }, allowedUserIds: ["u-allowed"] }),
    { ok: false },
  );
});
