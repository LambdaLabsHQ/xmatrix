import { parseChannelUpdateDelivery } from "../src/runtime-transport/channel-update-delivery.ts";
import { parseHumanChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  humanChannelDeliveryFrame,
} from "../src/runtime-transport/human-port.ts";

function deliveryInput(extra) {
  return {
    channelId: "channel-1",
    messageId: "message-1",
    sequence: 7,
    body: "here is the screenshot",
    from: { kind: "user", label: "Yiming", userId: "user-2", email: "yiming@example.com" },
    sentAt: "2026-08-04T12:00:00.000Z",
    recipientUserIds: ["user-1"],
    ...extra,
  };
}

test("a live delivery carries everything the same message shows after a reload", () => {
  const attachments = [{ id: "attachment-1", name: "screenshot.png", contentType: "image/png", size: 1024 }];
  const replyTo = { messageId: "message-0", author: "Legend", body: "which screen?" };
  const appMentions = [{ token: "@app", appId: "app-1", appName: "App", status: "available" }];
  const mentionReadStatuses = [{ targetId: "user:1", targetKind: "user", label: "Yiming", status: "unread" }];

  const frame = humanChannelDeliveryFrame(deliveryInput({
    attachments,
    replyTo,
    appMentions,
    mentionReadStatuses,
    replyToMessageId: "message-0",
    metadata: { xmatrixSystemNotice: true },
  }));
  // Attachments were passed by the commit path and silently dropped here, so an
  // image arrived as an empty message until the reader refetched history.
  assert.deepEqual(frame.message.attachments, attachments);
  assert.deepEqual(frame.message.replyTo, replyTo);
  assert.deepEqual(frame.message.appMentions, appMentions);
  assert.deepEqual(frame.message.mentionReadStatuses, mentionReadStatuses);
  assert.deepEqual(frame.message.metadata, { xmatrixSystemNotice: true });
  assert.equal(frame.message.replyToMessageId, "message-0");
});

test("optional delivery fields stay absent rather than arriving empty", () => {
  const frame = humanChannelDeliveryFrame(
    deliveryInput({ attachments: [], appMentions: [], mentionReadStatuses: [] }),
  );
  assert.equal("attachments" in frame.message, false);
  assert.equal("replyTo" in frame.message, false);
  assert.equal("appMentions" in frame.message, false);
  assert.equal("mentionReadStatuses" in frame.message, false);
  assert.equal("metadata" in frame.message, false);
});

test("an unaddressable delivery produces no frame at all", () => {
  assert.equal(humanChannelDeliveryFrame(deliveryInput({ recipientUserIds: [] })), undefined);
  assert.equal(humanChannelDeliveryFrame(deliveryInput({ sequence: 0 })), undefined);
});

test("notification metadata is constructed for only the addressed Human", () => {
  const attention = {
    channelId: "channel-1",
    unreadAttentionCount: 1,
    lastMessageId: "message-1",
    lastMessageSequence: 7,
    primaryTriggerKind: "mention",
    updatedAt: "2026-08-04T12:00:00.000Z",
  };
  const input = deliveryInput({
    recipientUserIds: ["user-1", "user-3"],
    recipientNotifications: [{
      userId: "user-1",
      notification: { reason: "mention", attention },
    }],
  });
  assert.deepEqual(humanChannelDeliveryFrame(input, "user-1").notification, {
    reason: "mention",
    attention,
  });
  assert.equal(humanChannelDeliveryFrame(input, "user-3").notification, undefined);
  assert.equal("recipientNotifications" in humanChannelDeliveryFrame(input, "user-1"), false);
});

test("a tombstone update contains no notification or fresh-message framing", () => {
  const at = "2026-10-02T00:00:00.000Z";
  const frame = humanChannelDeliveryFrame(deliveryInput({
    deliveryKind: "update", body: "", deletedAt: at,
    clientMessageId: "stale-echo", recipientNotifications: [{
      userId: "user-1", notification: { reason: "direct" },
    }],
  }), "user-1");
  assert.equal(frame.type, "channel_message_updated");
  assert.equal(frame.channelId, "channel-1");
  assert.equal(frame.message.deletedAt, at);
  assert.equal("notification" in frame, false);
  assert.equal("clientMessageId" in frame, false);
});

test("internal tombstone admission rejects work, private payload, and ambiguous state", () => {
  const input = { deliveryKind: "update", body: "", entityVersion: 3, deletedAt: "2026-10-02T00:00:00.000Z" };
  assert.deepEqual(parseChannelUpdateDelivery(input), { deliveryKind: "update", entityVersion: 3, deletedAt: input.deletedAt });
  for (const extra of [
    { deliveryKind: "new" }, { body: "old private body" }, { entityVersion: 0 },
    { deletedAt: "invalid" }, { deletedAt: undefined }, { recalledAt: input.deletedAt },
    { attachments: [] }, { metadata: {} }, { recipientNotifications: [] }, { clientMessageId: "echo" },
    { editedAt: input.deletedAt },
  ]) assert.equal(parseChannelUpdateDelivery({ ...input, ...extra }), null, JSON.stringify(extra));
  assert.deepEqual(parseChannelUpdateDelivery({ body: "ordinary append" }), {});
});

test("an edit reaches a reader as an update with its new text, metadata and version, never as work", () => {
  const editedAt = "2026-11-24T10:05:00.000Z";
  const metadata = { xmatrixSystemNotice: true, supportAccess: { grantId: "grant-1", spaceId: "space-1" } };
  const delivery = parseHumanChannelLiveDelivery(deliveryInput({
    deliveryKind: "update", entityVersion: 3, editedAt, metadata,
    body: "xMatrix support read this conversation 3 times (latest 10:05 UTC).",
  }));
  const frame = humanChannelDeliveryFrame(delivery, "user-1");
  assert.equal(frame.type, "channel_message_updated");
  assert.equal(frame.message.body, "xMatrix support read this conversation 3 times (latest 10:05 UTC).");
  assert.equal(frame.message.editedAt, editedAt);
  assert.equal(frame.message.entityVersion, 3);
  assert.deepEqual(frame.message.metadata, metadata);
  assert.equal("notification" in frame, false);
  const edit = { deliveryKind: "update", body: "new text", entityVersion: 2, editedAt };
  for (const extra of [
    { editedAt: undefined }, { editedAt: "invalid" }, { body: undefined }, { entityVersion: undefined },
    { attachments: [] }, { recipientNotifications: [] }, { clientMessageId: "echo" },
  ]) assert.equal(parseChannelUpdateDelivery({ ...edit, ...extra }), null, JSON.stringify(extra));
});

test("live update delivery and focus history frames preserve contentAuthority and historyHeadSequence", async () => {
  const editedAt = "2026-12-03T00:30:00.000Z";
  const delivery = parseHumanChannelLiveDelivery(deliveryInput({
    deliveryKind: "update",
    entityVersion: 4,
    editedAt,
    body: "updated live block",
    contentAuthority: { protocolVersion: 1, contentRevision: 19 },
  }));
  assert.deepEqual(delivery?.contentAuthority, { protocolVersion: 1, contentRevision: 19 });
  const frame = humanChannelDeliveryFrame(delivery, "user-1");
  assert.equal(frame.type, "channel_message_updated");
  assert.deepEqual(frame.contentAuthority, { protocolVersion: 1, contentRevision: 19 });

  const invalidDelivery = parseHumanChannelLiveDelivery(deliveryInput({
    deliveryKind: "update",
    entityVersion: 4,
    editedAt,
    body: "updated live block",
    contentAuthority: { protocolVersion: 2, contentRevision: 19 },
  }));
  assert.equal(invalidDelivery?.contentAuthority, undefined);

  const { PostgresHumanPort } = await import("../src/runtime-transport/postgres-human-port.ts");
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: async () => ({
      messages: [{
        messageId: "m-1",
        channelId: "channel-1",
        sequence: 5,
        body: "bottom block",
        sentAt: "2026-12-03T00:00:00.000Z",
        from: { kind: "user", label: "Daniel", userId: "user-1" },
      }],
      hasMore: true,
      historyHeadSequence: 12,
      contentAuthority: { protocolVersion: 1, contentRevision: 19 },
    }),
  });
  const historyFrame = await port.focusChannel(
    { user: { id: "user-1" } },
    { channelId: "channel-1", historyLimit: 10, order: "position", requestId: "focus-1" },
  );
  assert.equal(historyFrame.type, "channel_history");
  assert.equal(historyFrame.historyHeadSequence, 12);
  assert.deepEqual(historyFrame.contentAuthority, { protocolVersion: 1, contentRevision: 19 });
});

test("presence for unshown conversations leaves as one digest per window, newest per Instance", async () => {
  const { HumanPresenceDigests } = await import("../src/runtime-transport/human-presence-digest.ts");
  const sent = [];
  const digests = new HumanPresenceDigests((socket, message) => sent.push({ socket, message }), 5);
  const socket = {};
  const card = (id, instances, activity) => ({ id, instances: instances.map((instance) => ({ id: instance })), activity });
  digests.add(socket, card("agent:a", ["i1"], "first"));
  digests.add(socket, card("agent:b", ["i2"], "other"));
  digests.add(socket, card("agent:a", ["i1"], "latest"));
  assert.deepEqual(sent, []);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].message.type, "presence_digest");
  assert.deepEqual(sent[0].message.agents.map((agent) => agent.activity), ["other", "latest"]);
  digests.add(socket, card("agent:a", ["i1"], "next window"));
  digests.flush(socket);
  assert.deepEqual(sent[1].message.agents.map((agent) => agent.activity), ["next window"]);
  digests.flush(socket);
  assert.equal(sent.length, 2, "an empty window sends nothing");
});

test("background work batches by Instance revision, rather than arrival order, without changing durable records", async () => {
  const { HumanPresenceDigests } = await import("../src/runtime-transport/human-presence-digest.ts");
  const frames = [];
  const digests = new HumanPresenceDigests((_socket, frame) => frames.push(frame));
  const socket = {};
  const activity = (version, sequence, intent) => ({ instanceId: "channel:1", channelId: "channel",
    revision: { version, sequence }, intent });
  const newer = activity(4, 1, "Resumed work");
  digests.addActivity(socket, activity(3, 2, "Previous work"));
  digests.addActivity(socket, newer);
  digests.addActivity(socket, activity(3, 999, "Late old socket"));
  digests.flush(socket);
  assert.deepEqual(frames, [{ type: "instance_activity", activities: [newer] }]);
  digests.flush(socket);
  assert.equal(frames.length, 1, "a flushed window is not replayed");
});

test("HumanPresenceDigests supports per-socket mobile digest cadence and discard on channel focus", async () => {
  const { HumanPresenceDigests } = await import(
    "../src/runtime-transport/human-presence-digest.ts"
  );
  const frames = [];
  const digests = new HumanPresenceDigests((_socket, frame) => frames.push(frame), 10);
  const mobileSocket = {};
  digests.add(mobileSocket, { id: "agent:a", instances: [{ id: "ch:1" }], activity: "working" }, 40);
  await new Promise((resolve) => setTimeout(resolve, 18));
  assert.equal(frames.length, 0, "mobile socket respects longer per-socket digest window");
  digests.discard(mobileSocket);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(frames.length, 0, "discard cancels queued unfocused digest when mobile focuses a channel");
});

test("HumanRuntimeTransport drops unfocused presence, activity, non-attention events, and edit bodies for focused mobile sockets while preserving desktop and focused delivery", async () => {
  const { HumanRuntimeTransport } = await import("../src/runtime-transport/human-port.ts");
  const mobileSent = [];
  const desktopSent = [];
  const makeSocket = (sink) => ({
    readyState: 1,
    send: (raw) => sink.push(JSON.parse(String(raw))),
    close: () => {},
  });
  const mobileWs = makeSocket(mobileSent);
  const desktopWs = makeSocket(desktopSent);
  const port = new HumanRuntimeTransport({
    authenticate: async (msg) => ({
      user: { id: "user-1", name: "Daniel", email: "daniel@example.com" },
      connected: {
        type: "human_connected",
        requestId: msg.requestId,
        user: { id: "user-1", name: "Daniel", email: "daniel@example.com" },
        spaces: [],
      },
    }),
    focusChannel: async () => undefined,
    disconnected: async () => {},
  });

  port.accept(mobileWs);
  port.accept(desktopWs);
  const capabilities = ["presence_digest", "presence_coverage", "instance_records_v1"];
  await port.handleFrame(mobileWs, JSON.stringify({
    type: "human_connect",
    token: "t",
    requestId: "r-mob",
    device: { client: "ios", platform: "ios", version: "5.0.2", protocolVersion: 2, capabilities },
  }));
  await port.handleFrame(desktopWs, JSON.stringify({
    type: "human_connect",
    token: "t",
    requestId: "r-desk",
    device: { client: "desktop", platform: "macos", version: "5.0.2", protocolVersion: 2, capabilities },
  }));
  await port.handleFrame(mobileWs, JSON.stringify({ type: "user_focus_channel", requestId: "f-1", channelId: "ch-focused" }));
  await port.handleFrame(desktopWs, JSON.stringify({ type: "user_focus_channel", requestId: "f-2", channelId: "ch-focused" }));
  mobileSent.length = 0;
  desktopSent.length = 0;

  // 1. Unfocused channel presence & activity: dropped on focused iOS, queued/delivered on desktop.
  port.deliverAgentPresence("user-1", "ch-other", {
    type: "enhanced_presence",
    agent: { id: "a-1", instances: [{ id: "ch-other:1" }] },
  }, undefined);
  port.deliverToUser("user-1", {
    type: "instance_activity",
    activities: [{ instanceId: "ch-other:1", channelId: "ch-other", revision: { version: 1, sequence: 1 }, intent: "Running" }],
  });
  assert.equal(mobileSent.length, 0, "focused mobile receives 0 unfocused presence/activity frames");

  // 2. Unfocused non-attention observable event: dropped on focused iOS, sent to desktop.
  port.deliverToUser("user-1", {
    type: "observable_event",
    event: { id: "e-1", type: "channel_member_read_updated", channelId: "ch-other", timestamp: "2026-12-10T00:00:00Z" },
  });
  assert.equal(mobileSent.length, 0);
  assert.equal(desktopSent.filter((f) => f.type === "observable_event").length, 1);

  // 3. Direct mention event in another channel: STILL delivered to mobile.
  port.deliverToUser("user-1", {
    type: "observable_event",
    event: { id: "e-2", type: "channel_mention", channelId: "ch-other", timestamp: "2026-12-10T00:00:01Z" },
  });
  assert.equal(mobileSent.filter((f) => f.type === "observable_event" && f.event.type === "channel_mention").length, 1);

  // 4. Unfocused edit-only channel_message_updated: dropped on mobile, delivered on desktop.
  port.deliverChannelMessage(deliveryInput({
    channelId: "ch-other",
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-10T00:00:02.000Z",
    body: "huge updated markdown body",
  }));
  assert.equal(mobileSent.filter((f) => f.type === "channel_message_updated").length, 0, "unfocused edit body skipped on mobile");
  assert.equal(desktopSent.filter((f) => f.type === "channel_message_updated").length, 1, "desktop still receives unfocused edit");

  // 5. Focused channel edit update: delivered to mobile.
  port.deliverChannelMessage(deliveryInput({
    channelId: "ch-focused",
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-10T00:00:03.000Z",
    body: "focused channel update",
  }));
  assert.equal(mobileSent.filter((f) => f.type === "channel_message_updated" && f.channelId === "ch-focused").length, 1);

  // 6. Instance facts: a focused phone takes only its own Channel's records; desktop takes all.
  mobileSent.length = 0;
  desktopSent.length = 0;
  const fact = (channelId) => ({ id: `${channelId}:1`, channelId, channelInstanceId: "1", status: "busy" });
  port.deliverToUser("user-1", { type: "instance_records", records: [fact("ch-other")] });
  assert.equal(mobileSent.length, 0, "another Channel's Instance record costs a focused phone 0 frames");
  port.deliverToUser("user-1", { type: "instance_records", records: [fact("ch-other"), fact("ch-focused")] });
  assert.deepEqual(mobileSent.map((f) => f.records.map((r) => r.channelId)), [["ch-focused"]]);
  assert.deepEqual(desktopSent.map((f) => f.records.length), [1, 2], "desktop keeps every record");

  await port.handleClose(mobileWs);
  await port.handleClose(desktopWs);
});

test("PostgresHumanPort.focusChannel returns unchanged 304 / delta frames when knownContentRevision matches and full window when contentRevision moves", async () => {
  const { PostgresHumanPort } = await import("../src/runtime-transport/postgres-human-port.ts");
  const reads = [];
  let serverRevision = 7;
  let serverDeltaMessages = [];
  const fullMessages = [
    {
      channelId: "ch-1",
      messageId: "m-1",
      sequence: 1,
      body: "edited block",
      sentAt: "2026-12-10T00:00:00.000Z",
      from: { kind: "agent", id: "ch-1:1", label: "antigravity" },
    },
  ];
  const backend = new PostgresHumanPort({
    authenticate: async () => ({ id: "user-1", name: "Daniel", email: "daniel@example.com" }),
    readHistory: async (input) => {
      reads.push(input);
      if (input.afterSequence !== undefined) {
        return {
          messages: serverDeltaMessages,
          hasMore: false,
          contentAuthority: { protocolVersion: 1, contentRevision: serverRevision },
          historyHeadSequence: 10,
        };
      }
      return {
        messages: fullMessages,
        hasMore: false,
        contentAuthority: { protocolVersion: 1, contentRevision: serverRevision },
        historyHeadSequence: 10,
      };
    },
  });
  const session = { user: { id: "user-1", name: "Daniel", email: "daniel@example.com" } };

  // 1. Exact cache hit: 0 messages re-sent, unchanged=true, single delta query only.
  const hit = await backend.focusChannel(session, {
    channelId: "ch-1",
    historyLimit: 50,
    order: "position",
    knownContentRevision: 7,
    knownHeadSequence: 10,
    requestId: "r-1",
  });
  assert.equal(hit.unchanged, true);
  assert.deepEqual(hit.messages, []);
  assert.equal(hit.historyHeadSequence, 10);
  assert.equal(reads.length, 1);
  assert.equal(reads[0].afterSequence, 10);

  // 2. Unchanged contentRevision with 1 new tail message: sends only the 1 delta message.
  reads.length = 0;
  serverDeltaMessages = [{
    channelId: "ch-1",
    messageId: "m-11",
    sequence: 11,
    body: "tail delta",
    sentAt: "2026-12-10T00:01:00.000Z",
    from: { kind: "user", id: "user-1", label: "Daniel" },
  }];
  const delta = await backend.focusChannel(session, {
    channelId: "ch-1",
    historyLimit: 50,
    order: "position",
    knownContentRevision: 7,
    knownHeadSequence: 10,
    requestId: "r-2",
  });
  assert.equal(delta.unchanged, true);
  assert.equal(delta.messages.length, 1);
  assert.equal(delta.messages[0].messageId, "m-11");
  assert.equal(reads.length, 1);

  // 3. Moved contentRevision (e.g. unfocused edit skipped on mobile): falls back to authoritative full window.
  reads.length = 0;
  serverRevision = 8;
  serverDeltaMessages = [];
  const resync = await backend.focusChannel(session, {
    channelId: "ch-1",
    historyLimit: 50,
    order: "position",
    knownContentRevision: 7,
    knownHeadSequence: 10,
    requestId: "r-3",
  });
  assert.equal(resync.unchanged, undefined);
  assert.equal(resync.messages.length, 1);
  assert.equal(resync.messages[0].body, "edited block");
  assert.equal(reads.length, 2);
  assert.equal(reads[1].order, "position");
});
