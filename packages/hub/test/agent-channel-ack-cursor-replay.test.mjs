import assert from "node:assert/strict";
import { test } from "node:test";

import { AgentChannelHistory } from "../src/runtime-transport/agent-channel-history.ts";

const CHANNEL_ID = "channel-ack-cursor";
const TAIL = 20;

const CORPUS = Array.from({ length: TAIL }, (_, index) => ({
  messageId: `message-${index + 1}`,
  channelId: CHANNEL_ID,
  sequence: index + 1,
  from: { kind: "user", label: "Yiming", userId: "user-1", email: "yiming@example.com" },
  body: `message ${index + 1}`,
  sentAt: new Date(Date.UTC(2026, 7, 4, 12, index)).toISOString(),
}));

/** Session identity is stable across instances; the session object is not. */
function session(instanceId) {
  return {
    principal: {
      ownerUserId: "user-1",
      agentId: "agent-1",
      runId: "run-1",
      executionKey: "exec-1",
      channelId: CHANNEL_ID,
    },
    run: { instanceId, channelId: CHANNEL_ID },
  };
}

function port(ackedSequence, corpus = CORPUS) {
  const read = async ({ limit, afterSequence }) => {
    const messages = afterSequence !== undefined
      ? corpus.filter((entry) => entry.sequence > afterSequence).slice(0, limit)
      : corpus.slice(Math.max(0, corpus.length - limit));
    return { messages, headSequence: TAIL, ackedSequence };
  };
  return new AgentChannelHistory({ read, serializeAgent: () => ({ id: "agent-1" }) });
}

function intents(batch) {
  return batch
    .filter((frame) => frame.type === "channel_history_replay")
    .map((frame) => frame.deliveryIntent ?? "work");
}

function replayed(batch) {
  // The frame carries the message nested; sequence belongs to the message.
  return batch
    .filter((frame) => frame.type === "channel_history_replay")
    .map((frame) => frame.message.sequence);
}

test("a successor instance is not served the backlog its predecessor acknowledged", async () => {
  // Reborn / live-update replacement: a brand new process, so it offers no
  // waterline and joins with the interactive history limit.
  const batch = await port(17).join(session("instance-2"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(batch), [18, 19, 20]);
});

test("a headless successor catches up after the durable ack cursor, not from zero", async () => {
  // historyLimit 0 is the headless/daemon-managed join shape.
  const batch = await port(19).join(session("instance-3"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
  });
  assert.deepEqual(replayed(batch), [20]);
});

test("an agent that acknowledged everything gets no replay on a fresh join", async () => {
  const batch = await port(TAIL).join(session("instance-4"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(batch), []);
});

test("a newcomer with no ack cursor still gets the joining context window", async () => {
  const batch = await port(0).join(session("instance-1"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 5,
  });
  assert.deepEqual(replayed(batch), [16, 17, 18, 19, 20]);
});

test("a stale client waterline cannot rewind a reconnect below the ack cursor", async () => {
  const active = port(TAIL);
  const runtime = session("instance-5");
  await active.join(runtime, { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 });
  // A wrapper that lost its in-memory waterline can ask from an old sequence;
  // the durable ack cursor still bounds what it is served.
  const batch = await active.replay(runtime, {
    type: "replay_channel_history",
    channelId: CHANNEL_ID,
    afterSequence: 3,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(batch), []);
});

/**
 * The join window and a catch-up backlog are different claims, and the runtime
 * acts on that difference: a newcomer's orientation window used to arrive in
 * the same frame shape as undelivered work, so joining a busy channel handed
 * the Instance the last N messages as work.
 */
test("a newcomer's join window is context, and a catch-up backlog is work", async () => {
  const birth = await port(0).join(session("instance-6"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 3,
  });
  assert.deepEqual(replayed(birth), [18, 19, 20]);
  assert.deepEqual(intents(birth), ["context", "context", "context"]);

  // Same three messages, but now the cursor says this principal never received
  // them. That is work, and it must stay work.
  const catchUp = await port(17).join(session("instance-7"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(catchUp), [18, 19, 20]);
  assert.deepEqual(intents(catchUp), ["work", "work", "work"]);
  // Hub, not the runtime, says whether catch-up cancels the running turn,
  // exactly as for live delivery; a join window says nothing.
  assert.deepEqual(catchUp.filter((frame) => frame.type === "channel_history_replay")
    .map((frame) => frame.interruptRequested), [true, true, true]);
  assert.ok(birth.filter((frame) => frame.type === "channel_history_replay")
    .every((frame) => !("interruptRequested" in frame)));
});

test("catch-up steers like live delivery: an exact address interrupts, unmentioned Agent posts join the turn, and workTarget=none stays context", async () => {
  const agent = (sequence, body, metadata) => ({ ...CORPUS[sequence - 1], body,
    ...(metadata ? { metadata } : {}),
    from: { kind: "agent", label: "codex", identityId: "agent-peer", agentName: "codex", userId: "user-2" } });
  const corpus = CORPUS.map((message) => message.sequence === 18 ? agent(18, "@builder:3 stop that")
    : message.sequence === 19 ? agent(19, "done on my side", { xmatrixWorkTargetInstanceId: "all_live" })
      : message.sequence === 20 ? agent(20, "@daniel check this", { xmatrixWorkTargetInstanceId: "none" }) : message);
  const runtime = { ...session("instance-steer"), principal: { ...session("instance-steer").principal, agentName: "builder" },
    run: { ...session("instance-steer").run, channelInstanceId: "3" } };
  const batch = await port(17, corpus).join(runtime, { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 50 });
  assert.deepEqual(batch.filter((frame) => frame.type === "channel_history_replay")
    .map((frame) => [frame.message.sequence, frame.deliveryIntent ?? "work", frame.interruptRequested, frame.steerAllowed]),
  [[18, "work", true, undefined], [19, "work", true, true], [20, "context", false, undefined]]);
});

test("a reconnect that offers its own waterline is work, never orientation", async () => {
  // The wrapper kept a waterline across the drop, so it rejoins with
  // afterSequence rather than as a newcomer.
  const batch = await port(17).join(session("instance-8"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    afterSequence: 18,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(batch), [19, 20]);
  assert.deepEqual(intents(batch), ["work", "work"]);
});

test("catch-up acknowledges Auto summons without handing observers new work", async () => {
  const corpus = CORPUS.map((message) => message.sequence === 18
    ? { ...message, body: "@auto repo:owner/repo audit", metadata: { xmatrixProvenance: "scheduled_automation" } }
    : message);
  const history = port(17, corpus);
  const runtime = session("sleeping-observer");
  const batch = await history.join(runtime, {
    type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0,
  });
  assert.deepEqual(replayed(batch), [18, 19, 20]);
  assert.deepEqual(intents(batch), ["context", "work", "work"]);
  assert.deepEqual(replayed(await history.replay(runtime, {
    type: "replay_channel_history", channelId: CHANNEL_ID, historyLimit: 50,
  })), []);
});

/**
 * Channel 9806a6a6 (2026-09-23): a headless Instance summoned at #1405 read the
 * channel into its first prompt, then joined with historyLimit 0. The Agent's
 * shared durable cursor sat where a predecessor stopped (#1385), so the join
 * served #1386-#1404 — an old `/kill all`, a stop command, two old summons —
 * as fresh work. The Instance's own read is a floor the Hub must honor.
 */
test("a headless first join floors catch-up at the history the client already read", async () => {
  const batch = await port(5).join(session("instance-headless"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
    afterSequence: 17,
  });
  assert.deepEqual(replayed(batch), [18, 19, 20]);
  assert.deepEqual(intents(batch), ["work", "work", "work"]);
});

test("a headless reconnect waterline raises the floor but never rewinds the ack cursor", async () => {
  const behind = await port(17).join(session("instance-behind-waterline"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
    afterSequence: 3,
  });
  assert.deepEqual(replayed(behind), [18, 19, 20]);

  // A waterline past the head cannot park the socket cursor beyond messages
  // that do not exist yet.
  const history = port(0);
  const runtime = session("instance-future-waterline");
  const ahead = await history.join(runtime, {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
    afterSequence: 999,
  });
  assert.deepEqual(replayed(ahead), []);
  const replay = await history.replay(runtime, {
    type: "replay_channel_history",
    channelId: CHANNEL_ID,
    historyLimit: 50,
  });
  assert.deepEqual(replayed(replay), []);
});

test("a headless join owed nothing is not served the channel's oldest messages as work", async () => {
  // A fresh principal (a registration Instance is its own subject) with no
  // ack and no read: "after 0" used to replay #1..#20 as work.
  const batch = await port(0).join(session("instance-fresh-headless"), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
  });
  assert.deepEqual(batch.map((frame) => frame.type), ["channel_joined"]);
});

test("catch-up skips a relayed reply this Instance wrote to its own cross-Channel link", async () => {
  // Production 2026-09-30: claude:6 answered its own link, restarted, and the
  // relay came back as catch-up work. It is written under the link owner, so
  // only its metadata names the Instance that wrote it.
  const relay = (sequence, replierInstanceId) => ({
    ...CORPUS[sequence - 1],
    messageId: `link-reply:r-${sequence}`,
    metadata: {
      xmatrixProvenance: "cross_channel_reply",
      crossChannelReply: { sourceChannelId: "away", sourceMessageId: `r-${sequence}`,
        linkMessageId: "l-1", replierKind: "agent", replierAgentId: "channel:6", replierInstanceId },
    },
  });
  const corpus = CORPUS.map((entry) => entry.sequence === 19 ? relay(19, "instance-6")
    : entry.sequence === 20 ? relay(20, "instance-7") : entry);
  const batch = await joinAfterCursor18(corpus);
  assert.deepEqual(replayed(batch), [20], "its own relay is dropped; another Instance's reply is work");
});

test("catch-up gives a relayed answer as work only to the Instance that asked", async () => {
  const answer = (sequence, requesterInstanceId) => ({
    ...CORPUS[sequence - 1],
    messageId: `link-reply:a-${sequence}`,
    metadata: {
      xmatrixProvenance: "cross_channel_reply",
      crossChannelReply: { sourceChannelId: "away", sourceMessageId: `a-${sequence}`,
        linkMessageId: "l-1", replierKind: "agent", replierAgentId: "away:3",
        replierInstanceId: "away:3", requesterInstanceId },
    },
  });
  const corpus = CORPUS.map((entry) => entry.sequence === 19 ? answer(19, "instance-6")
    : entry.sequence === 20 ? answer(20, "instance-7") : entry);
  const batch = await joinAfterCursor18(corpus);
  assert.deepEqual(replayed(batch), [19, 20]);
  assert.deepEqual(intents(batch), ["work", "context"], "its own request's answer is work; another's is context");
});

function joinAfterCursor18(corpus) {
  return port(18, corpus).join(session("instance-6"), { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0 });
}

/**
 * Channel 48c27260 (2026-10-06): claude:1 stopped at a usage limit with its
 * cursor parked before a peer's handoff and a human's `/kill all`. The reborn
 * Instance's catch-up served both as work, although the Hub had carried them
 * out when they were committed. Live delivery already gives control commands
 * as context; catch-up must classify them the same way.
 */
test("catch-up gives lifecycle control commands as context, like live delivery", async () => {
  const bodies = new Map([
    [16, "/kill all"],
    [17, "@grok:2:handoff:@opencode"],
    [18, "@claude:1:stop"],
    [19, "@claude:1:reborn"],
  ]);
  const corpus = CORPUS.map((message) => bodies.has(message.sequence)
    ? { ...message, body: bodies.get(message.sequence) }
    : message);
  const batch = await port(15, corpus).join(session("reborn-instance"), {
    type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0,
  });
  assert.deepEqual(replayed(batch), [16, 17, 18, 19, 20]);
  assert.deepEqual(intents(batch), ["context", "context", "context", "context", "work"]);
});

// Replay builds its own recipient from the resumed Run: a live-only fix loses
// receipts on reconnect, while treating them as broadcast wakes a sibling.
test("catch-up routes a Connector receipt to its retained caller after reconnect", async () => {
  const receipt = { ...CORPUS.at(-1), from: { kind: "app", label: "Gmail", appId: "gmail" },
    metadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "caller" } };
  for (const [instanceId, expected] of [["caller", "work"], ["peer", "context"]]) {
    const batch = await port(19, [receipt]).join(session(instanceId), {
      type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0,
    });
    assert.deepEqual(intents(batch), [expected]);
    assert.equal(batch.find(frame => frame.type === "channel_history_replay").interruptRequested, false);
  }
});

function antigravitySession(runExtra = {}) {
  return {
    principal: {
      ownerUserId: "user-1",
      agentId: "antigravity:1",
      agentName: "antigravity",
      runId: "run-1",
      executionKey: "exec-1",
      channelId: CHANNEL_ID,
    },
    run: { instanceId: "antigravity:1", channelId: CHANNEL_ID, channelInstanceId: "1", ...runExtra },
  };
}

function humanEditedBlock(messageId, sequence, body, editedAt, extra = {}) {
  const daniel = { kind: "user", label: "Daniel", userId: "user-1", email: "d@example.com" };
  return {
    messageId,
    channelId: CHANNEL_ID,
    sequence,
    entityVersion: 2,
    from: daniel,
    editedBy: daniel,
    body,
    sentAt: "2026-12-14T15:00:33.007Z",
    editedAt,
    ...extra,
  };
}

/**
 * Production incident (channel 34d1dfa0-36b6-0605-0b91-911b11b1a153, 2026-12-14):
 * Block #1 was created as an incomplete draft (`1. **OpenNext **`, stamped with
 * `xmatrixWorkTargetInstanceId: "none"` because zero Agents existed yet),
 * auto-summon #2 (`xmatrix-summon:#1`) launched `antigravity:1`, and 1 second
 * later — after launch-context read at #2 but BEFORE `antigravity:1` connected
 * and called `join_channel` — the author edited #1 to `OpenNext 是什么？`.
 */
test("join_channel catches up live-block #1 edited in the launch-to-join gap even when workTarget=none", async () => {
  const editedBlock1 = humanEditedBlock("m1-live-block", 1, "OpenNext 是什么？", "2026-12-14T15:00:36.112Z", {
    metadata: { xmatrixWorkTargetInstanceId: "none" },
  });
  const readEditedCalls = [];
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 3 }),
    readDocumentWindows: async () => new Map([[editedBlock1.messageId, [editedBlock1,
      { ...CORPUS[1], parentMessageId: editedBlock1.messageId, body: "Prior passage" }]]]),
    readEditedSince: async (query) => {
      readEditedCalls.push(query);
      return [{ message: editedBlock1, notifyAgentsMaxVersion: 2 }];
    },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });

  const batch = await history.join(antigravitySession(), {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
    afterSequence: 2,
    afterContentRevision: 2,
    editedAfter: "2026-12-14T15:00:35.200Z",
    snapshotFromSequence: 1,
  });

  assert.equal(readEditedCalls.length, 1);
  assert.equal(readEditedCalls[0].maxSequence, 2);
  assert.equal(readEditedCalls[0].editedAfter, "2026-12-14T15:00:25.200Z");

  const updated = batch.filter((frame) => frame.type === "channel_message_updated");
  const received = batch.filter((frame) => frame.type === "channel_message_received");
  assert.deepEqual(updated.map((f) => [f.message.messageId, f.message.body]), [["m1-live-block", "OpenNext 是什么？"]]);
  assert.match(received[0].prompt, /Prior passage/);
  assert.match(received[0].prompt, /under:m1-live-block/);
  assert.deepEqual(
    received.map((f) => [f.message.messageId, f.ackRequired, f.interruptRequested, f.steerAllowed]),
    [["m1-live-block", true, true, true]],
  );
});

test("join_channel skips edit catch-up DB read when contentRevision has not advanced", async () => {
  let editReads = 0;
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 2 }),
    readEditedSince: async () => { editReads += 1; return []; },
    serializeAgent: () => ({ id: "agent-1" }),
  });
  const batch = await history.join(session("instance-fast"), {
    type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0,
    afterSequence: 2, afterContentRevision: 2, editedAfter: "2026-12-14T15:00:35.200Z", snapshotFromSequence: 1,
  });
  assert.equal(editReads, 0);
  assert.deepEqual(batch.map((frame) => frame.type), ["channel_joined"]);
});

test("join_channel edit catch-up is immune to Worker clock skew via snapshot editedVersions and respects committed delivery scopes", async () => {
  const entries = [
    // Edited AFTER snapshot, even though editedAt is 5ms earlier than snapshotAt (Worker clock skew).
    { message: humanEditedBlock("m1", 1, "OpenNext 是什么？", "2026-12-14T15:00:35.195Z"), notifyAgentsMaxVersion: 2 },
    // Already at v2 in launch snapshot -> must NOT be re-delivered.
    { message: humanEditedBlock("m2", 2, "already in launch context", "2026-12-14T15:00:34.000Z"), notifyAgentsMaxVersion: 2 },
    // Silent keepup save only -> passive channel_message_updated without wake.
    { message: humanEditedBlock("m3", 3, "still typing...", "2026-12-14T15:00:36.000Z"), notifyAgentsMaxVersion: null },
    // Explicitly addresses peer @codex:2 -> passive update only for @antigravity:1.
    { message: humanEditedBlock("m4", 4, "@codex:2 check this", "2026-12-14T15:00:36.100Z"), notifyAgentsMaxVersion: 2 },
    // Explicitly addresses @antigravity:1 -> wakes without steerAllowed (interrupts).
    { message: humanEditedBlock("m5", 5, "@antigravity:1 prioritize this", "2026-12-14T15:00:36.200Z"), notifyAgentsMaxVersion: 2 },
    // Originally addressed @antigravity:1, edit newly added @codex:2 -> delta notifyMentionScope restricts wake to @codex:2 only.
    {
      message: humanEditedBlock("m6", 6, "@antigravity:1 fix it and @codex:2 review", "2026-12-14T15:00:36.300Z"),
      notifyAgentsMaxVersion: 2,
      notifyMentionScope: "@codex:2",
    },
    // Self-edit by @antigravity:1 -> skipped completely (no context or wake echo).
    {
      message: {
        ...humanEditedBlock("m7", 7, "my own edit", "2026-12-14T15:00:36.400Z"),
        editedBy: { kind: "agent", identityId: "agent:antigravity", instanceId: "antigravity:1", label: "antigravity:1" },
      },
      notifyAgentsMaxVersion: 2,
    },
    // Waking edit v3 followed by silent save v4 -> emits wakeEntityVersion=3 so dedup keys on v3, not v4.
    {
      message: humanEditedBlock("m8", 8, "v3 waking + v4 silent", "2026-12-14T15:00:36.500Z", { entityVersion: 4 }),
      notifyAgentsMaxVersion: 3,
      notifyMentionScope: "",
    },
    // v2 targeted @antigravity:1, then silent v3 rewrote body to @codex:2 -> routing MUST stay pinned to v2's scope (@antigravity:1).
    {
      message: humanEditedBlock("m9", 9, "@codex:2 silent rewrite", "2026-12-14T15:00:36.600Z", { entityVersion: 3 }),
      notifyAgentsMaxVersion: 2,
      notifyMentionScope: "@antigravity:1",
    },
  ];
  const capturedReadQueries = [];
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 9, ackedSequence: 0, contentRevision: 10 }),
    readEditedSince: async (query) => {
      capturedReadQueries.push(query);
      if (!query.afterEditedAt) {
        return {
          entries: entries.slice(0, 5),
          hasMore: true,
          nextCursor: { editedAt: "2026-12-14T15:00:36.200Z", sequence: 5 },
        };
      }
      return { entries: entries.slice(5), hasMore: false };
    },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const batch = await history.join(antigravitySession(), {
    type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0,
    afterSequence: 9, afterContentRevision: 5, editedAfter: "2026-12-14T15:00:35.200Z",
    snapshotFromSequence: 1, editedVersions: { m2: 2 },
  });
  assert.equal(capturedReadQueries.length, 2);
  assert.equal(capturedReadQueries[0].snapshotFromSequence, 1);
  assert.deepEqual(capturedReadQueries[0].editedVersions, { m2: 2 });
  assert.equal(capturedReadQueries[1].afterSequence, 5);
  assert.ok(typeof batch[0].serverTime === "string" && Number.isFinite(Date.parse(batch[0].serverTime)));
  assert.equal(batch[0].pendingEditCatchupCount, batch.length - 1);
  assert.deepEqual(
    batch.filter((f) => f.type === "channel_message_updated").map((f) => f.message.messageId),
    ["m1", "m3", "m4", "m5", "m6", "m8", "m9"],
  );
  assert.deepEqual(
    batch.filter((f) => f.type === "channel_message_received").map((f) => [f.message.messageId, f.steerAllowed, f.wakeEntityVersion]),
    [["m1", true, undefined], ["m5", undefined, undefined], ["m8", true, 3], ["m9", undefined, 2]],
  );
});

test("legacy CLI without edit watermark falls back to run.initialJoinSince once on initial join", async () => {
  let editReads = 0;
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 3 }),
    readEditedSince: async () => {
      editReads += 1;
      return [{ message: humanEditedBlock("m1-legacy", 1, "OpenNext 是什么？", "2026-12-14T15:00:36.112Z"), notifyAgentsMaxVersion: 2 }];
    },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const runtime = antigravitySession({ initialJoinSince: "2026-12-14T15:00:35.146Z" });
  const joinReq = { type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2 };
  const first = await history.join(runtime, joinReq);
  assert.equal(editReads, 1);
  assert.deepEqual(first.filter((f) => f.type === "channel_message_received").map((f) => f.message.messageId), ["m1-legacy"]);

  const second = await history.join(runtime, joinReq);
  assert.equal(editReads, 1);
  assert.deepEqual(second.filter((f) => f.type === "channel_message_received"), []);

  // Legacy CLI whose Run recorded exact launchContextWatermark skips v2 already in snapshot.
  const watermarked = antigravitySession({
    initialJoinSince: "2026-12-14T15:00:35.146Z",
    initialJoinWatermark: {
      snapshotAt: "2026-12-14T15:00:35.358Z",
      contentRevision: 2,
      snapshotFromSequence: 1,
      editedVersions: { "m1-legacy": 2 },
    },
  });
  const skipped = await history.join(watermarked, joinReq);
  assert.deepEqual(skipped.filter((f) => f.type === "channel_message_received"), []);
});

test("an edit after ten full pages marks truncated, withholds serverTime, and preserves continuation cursor", async () => {
  const count = 501;
  const editedAt = "2026-12-14T15:00:36.000Z";
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: count, ackedSequence: 0, contentRevision: count }),
    readEditedSince: async ({ afterSequence = 0, limit }) => {
      const end = Math.min(count, afterSequence + limit);
      const entries = Array.from({ length: end - afterSequence }, (_, i) => {
        const n = afterSequence + i + 1;
        return {
          message: humanEditedBlock("block-" + n, n, n === count ? "Question?" : "draft", editedAt),
          notifyAgentsMaxVersion: n === count ? 2 : null,
          notifyMentionScope: "",
        };
      });
      return { entries, hasMore: end < count, nextCursor: { editedAt, sequence: end } };
    },
    serializeAgent: () => ({ id: "antigravity:1" }),
  });
  const req = {
    type: "join_channel",
    channelId: CHANNEL_ID,
    historyLimit: 0,
    afterSequence: count,
    editedAfter: "2026-12-14T15:00:35.000Z",
    snapshotFromSequence: 1,
    afterContentRevision: 0,
  };
  const session = antigravitySession();
  const batch = await history.join(session, req);
  assert.equal(batch.observability?.truncated, true);
  assert.equal(batch[0].serverTime, undefined);
  assert.deepEqual(batch[0].editCatchupCursor, { editedAt, sequence: 500 });

  // Following the continuation cursor delivers page 11's sole waking block once and confirms completion.
  const page11 = await history.join(session, { ...req, editCatchupCursor: batch[0].editCatchupCursor });
  assert.equal(page11.observability?.truncated, false);
  assert.ok(typeof page11[0].serverTime === "string");
  assert.equal(page11[0].editCatchupCursor, undefined);
  assert.deepEqual(
    page11.filter((f) => f.type === "channel_message_received").map((f) => f.message.messageId),
    ["block-501"],
  );
});

test("multi-recipient directed edits preserve the first recipient's undelivered work during catch-up", async () => {
  const editedAt = "2026-12-14T15:00:37.000Z";
  const aBody = "@antigravity:1 please review the database change.";
  const bBody = "@codex:2 please review the UI only.";
  const bothBody = `${aBody} ${bBody}`;
  const personalDraft = `${bBody} Still typing`;
  const plainDraft = "typing a new request";
  const codexSession = {
    ...antigravitySession(),
    principal: { ...antigravitySession().principal, agentId: "codex-agent", agentName: "codex" },
    run: { ...antigravitySession().run, instanceId: "codex:2", channelInstanceId: "2" },
  };
  const baseReq = {
    type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: 2,
    editedAfter: "2026-12-14T15:00:35.000Z", snapshotFromSequence: 1, afterContentRevision: 1,
  };
  const runBatch = async (session, currentBody, entityVersion, notifyingEdits, extraReq = {}, editor) => {
    const history = new AgentChannelHistory({
      read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 5 }),
      readEditedSince: async () => ({
        entries: [{
          message: { ...humanEditedBlock("m-multi", 1, currentBody, editedAt), ...(editor ? { editedBy: editor } : {}), entityVersion },
          notifyAgentsMaxVersion: notifyingEdits.at(-1)?.version ?? null,
          notifyMentionScope: notifyingEdits.at(-1)?.mentionScope ?? null,
          notifyingEdits,
        }],
        hasMore: false,
      }),
      serializeAgent: (s) => ({ id: s.run.instanceId }),
    });
    return history.join(session, { ...baseReq, ...extraReq });
  };
  const runCase = async (session, currentBody, entityVersion, notifyingEdits, extraReq = {}) => {
    const batch = await runBatch(session, currentBody, entityVersion, notifyingEdits, extraReq);
    return batch
      .filter((f) => f.type === "channel_message_received")
      .map((f) => ({
        version: f.wakeEntityVersion ?? f.message.entityVersion,
        prompt: f.prompt,
        message: f.message,
      }));
  };

  // Two plain edits to one block while offline. The second adds only punctuation.
  const successive = [
    { version: 2, mentionScope: "", occurredAt: "2026-12-14T15:00:36.000Z", body: "continue" },
    { version: 3, mentionScope: "", occurredAt: editedAt, body: "continue." },
  ];
  const replay = await runCase(antigravitySession(), "continue.", 3, successive);
  assert.deepEqual(replay.map(({ version, message }) => [version, message.body]), [[2, "continue"], [3, "continue."]]);
  const seen = await runCase(antigravitySession(), "continue.", 3, successive, { editedVersions: { "m-multi": 2 } });
  assert.deepEqual(seen.map(({ version }) => version), [3]);

  // A later exact address must not erase the plain edit already owed to another peer.
  const plainThenDirected = [successive[0], { ...successive[1], body: bBody, mentionScope: "@codex:2" }];
  const prior = await runCase(antigravitySession(), bBody, 3, plainThenDirected);
  assert.deepEqual(prior.map((w) => [w.version, w.message.body]), [[2, "continue"]]);

  // Version-specific editor attribution: own agent v2 is skipped for self but delivered with agent label to peers;
  // conversely, human v2 before own agent v3 is still delivered to self.
  const ownThenHuman = [
    { ...successive[0], editedBy: { kind: "agent", instanceId: "antigravity:1", label: "antigravity:1" } },
    { ...successive[1], editedBy: { kind: "user", userId: "user-1", label: "Daniel" } },
  ];
  const own = await runCase(antigravitySession(), "continue.", 3, ownThenHuman);
  assert.deepEqual(own.map((w) => [w.version, w.message.editedBy.label]), [[3, "Daniel"]]);
  const peer = await runCase(codexSession, "continue.", 3, ownThenHuman);
  assert.deepEqual(peer.map((w) => [w.version, w.message.editedBy.label]), [[2, "antigravity:1"], [3, "Daniel"]]);

  const humanThenOwn = [
    { ...successive[0], editedBy: { kind: "user", userId: "user-1", label: "Daniel" } },
    { ...successive[1], editedBy: { kind: "agent", instanceId: "antigravity:1", label: "antigravity:1" } },
  ];
  const latestSelfHistory = new AgentChannelHistory({
    read: async () => ({ messages: [], headSequence: 2, ackedSequence: 0, contentRevision: 5 }),
    readEditedSince: async () => ({
      entries: [{
        message: {
          ...humanEditedBlock("m-multi", 1, "continue.", editedAt),
          entityVersion: 3,
          editedBy: { kind: "agent", instanceId: "antigravity:1", label: "antigravity:1" },
        },
        notifyAgentsMaxVersion: 3,
        notifyMentionScope: "",
        notifyingEdits: humanThenOwn,
      }],
      hasMore: false,
    }),
    serializeAgent: (s) => ({ id: s.run.instanceId }),
  });
  const priorHuman = (await latestSelfHistory.join(antigravitySession(), baseReq))
    .filter((f) => f.type === "channel_message_received");
  assert.deepEqual(priorHuman.map((f) => [f.wakeEntityVersion ?? f.message.entityVersion, f.message.editedBy.label]), [[2, "Daniel"]]);

  // Legacy mutation rows without wakeEditedBy (missing label) and older name-only snapshots
  // must always produce a non-empty editedBy.label required by Rust CLI MessageSender.
  const legacyEditors = [
    { ...successive[0], editedBy: { kind: "user", userId: "user-1" } },
    { ...successive[1], editedBy: { kind: "user", userId: "user-2", name: "Alice" } },
  ];
  const legacyBatch = await runBatch(antigravitySession(), "continue.", 3, legacyEditors, {}, {
    kind: "user", id: "user-2", name: "Alice",
  });
  const legacyUpdated = legacyBatch.filter((f) => f.type === "channel_message_updated");
  const legacyReceived = legacyBatch.filter((f) => f.type === "channel_message_received");
  assert.deepEqual(legacyUpdated.map(f => f.message.editedBy.label), ["Daniel", "Alice"]);
  assert.deepEqual(legacyReceived.map((f) => [f.wakeEntityVersion ?? f.message.entityVersion, f.message.editedBy.label]), [[2, "Daniel"], [3, "Alice"]]);

  const appendEdits = [
    { version: 2, mentionScope: "@antigravity:1", occurredAt: "2026-12-14T15:00:36.000Z", body: aBody, bodyHash: "hash-v2" },
    { version: 3, mentionScope: "@codex:2", occurredAt: editedAt, body: bothBody, bodyHash: "hash-v3-both" },
  ];
  const replaceEdits = [
    { version: 2, mentionScope: "@antigravity:1", occurredAt: "2026-12-14T15:00:36.000Z", body: aBody, bodyHash: "hash-v2" },
    { version: 3, mentionScope: "@codex:2", occurredAt: editedAt, body: bBody, bodyHash: "hash-v3-b" },
  ];
  const singleAEdit = [
    { version: 2, mentionScope: "@antigravity:1", occurredAt: "2026-12-14T15:00:36.000Z", body: aBody, bodyHash: "hash-v2" },
  ];

  // Control: append B preserves A (v2) and wakes B (v3); already-seen v2 does not re-wake A.
  const appendA = await runCase(antigravitySession(), bothBody, 3, appendEdits);
  assert.deepEqual(appendA.map((w) => w.version), [2]);
  assert.match(appendA[0].prompt, /review the database change/);
  assert.equal(appendA[0].message.entityVersion, 2);
  assert.equal(appendA[0].message.bodyHash, "hash-v2");
  assert.equal(appendA[0].message.editedAt, "2026-12-14T15:00:36.000Z");
  assert.deepEqual(await runCase(antigravitySession(), bothBody, 3, appendEdits, { editedVersions: { "m-multi": 2 } }), []);
  assert.deepEqual((await runCase(codexSession, bothBody, 3, appendEdits)).map((w) => w.version), [3]);

  // Control: replace A with B pushes passive edit updates (v2 + v3) to A without waking A to run cancelled work, and wakes B.
  const replaceBatchA = await runBatch(antigravitySession(), bBody, 3, replaceEdits);
  assert.deepEqual(
    replaceBatchA.filter((f) => f.type === "channel_message_updated").map((f) => [f.message.entityVersion, f.message.body]),
    [[2, aBody], [3, bBody]],
  );
  assert.deepEqual(replaceBatchA.filter((f) => f.type === "channel_message_received"), []);
  assert.deepEqual((await runCase(codexSession, bBody, 3, replaceEdits)).map((w) => w.version), [3]);

  // Silent drafts after append vs replace preserve each group's exact notifying assignment & task body.
  for (const silentDraft of [personalDraft, plainDraft]) {
    const kept = await runCase(antigravitySession(), silentDraft, 4, appendEdits);
    assert.deepEqual(kept.map((w) => w.version), [2]);
    assert.match(kept[0].prompt, /review the database change/);
    assert.deepEqual(await runCase(antigravitySession(), silentDraft, 4, replaceEdits), []);
  }

  // Silent draft addressed only to B after notifying A still delivers A's own task prompt.
  const silentAfterA = await runCase(antigravitySession(), bBody, 3, singleAEdit);
  assert.deepEqual(silentAfterA.map((w) => w.version), [2]);
  assert.match(silentAfterA[0].prompt, /review the database change/);
});

test("a launch showing 129 or 260 edited blocks must not wake again on block one", async () => {
  const { renderLaunchContext } = await import("../src/agent-launch-context.ts");
  for (const total of [129, 260]) {
    const messages = Array.from({ length: total }, (_, index) =>
      humanEditedBlock("m" + (index + 1), index + 1, index ? "note" : "Already shown?",
        index ? "2026-12-14T15:00:34.000Z" : "2026-12-14T15:00:35.000Z"));
    const readAt = "2026-12-14T15:00:36.000Z";
    const snapshot = renderLaunchContext({ channelId: CHANNEL_ID, messages, complete: true, readAt });
    assert.ok(snapshot.text.includes("Already shown?"));
    const history = new AgentChannelHistory({
      read: async () => ({ messages: [], headSequence: total, ackedSequence: 0, contentRevision: total + 1 }),
      readEditedSince: async () => ({
        entries: [
          { message: messages[0], notifyAgentsMaxVersion: 2, notifyMentionScope: "" },
          { message: { ...messages[total - 1], entityVersion: 3, editedAt: "2026-12-14T15:00:37.000Z" },
            notifyAgentsMaxVersion: null },
        ],
        hasMore: false,
      }),
      serializeAgent: () => ({ id: "antigravity:1" }),
    });
    const batch = await history.join(antigravitySession(), {
      type: "join_channel", channelId: CHANNEL_ID, historyLimit: 0, afterSequence: snapshot.throughSequence,
      editedAfter: readAt, afterContentRevision: total, snapshotFromSequence: snapshot.snapshotFromSequence,
      editedVersions: snapshot.editedVersions,
    });
    assert.deepEqual(batch.filter((f) => f.type === "channel_message_received").map((f) => f.message.messageId), []);
  }
});
