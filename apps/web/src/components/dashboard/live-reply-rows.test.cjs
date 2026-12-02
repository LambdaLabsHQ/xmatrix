const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { liveReplyMessages } = require("./live-reply-rows.ts");
const { buildTimeline } = require("./workspace-shell-recovered.tsx");

const registration = { ownerUserId: "user-1", machineId: "machine-1", harness: "claude" };
const instances = new Map([["instance-1", {
  id: "instance-1", channelId: "channel-1", channelInstanceId: "1", label: "claude:1", agentName: "claude",
  registration, status: "busy", connectedAt: "2026-12-01T10:00:00.000Z", lastSeenAt: "2026-12-01T10:00:00.000Z",
  gitBranch: "feat/live",
}]]);
const reply = (fields = {}) => ({
  replyMessageId: "reply-1", instanceId: "instance-1", channelId: "channel-1", since: Date.parse("2026-12-01T10:05:00.000Z"), ...fields,
});
const said = (messageId, sentAt, from) => ({ messageId, channelId: "channel-1", body: "earlier", sentAt, from });
const human = { kind: "user", label: "Dana", userId: "user-1", email: "dana@example.test", identityId: "user:user-1" };

test("a reply being written is the message it will be, from its Instance, with no words yet", () => {
  const [message] = liveReplyMessages([reply({ replyToMessageId: "asked-1" })], "channel-1", [], instances);
  assert.equal(message.messageId, "reply-1");
  assert.equal(message.body, "");
  assert.equal(message.replyToMessageId, "asked-1");
  assert.equal(message.sentAt, "2026-12-01T10:05:00.000Z");
  assert.deepEqual([message.from.kind, message.from.instanceId, message.from.label, message.from.instanceLabel, message.from.gitBranch],
    ["agent", "instance-1", "claude", "claude:1", "feat/live"]);
});

test("it is written as its Instance last wrote, so the committed message changes no header", () => {
  const stamped = { kind: "agent", identityId: "agent:claude", label: "claude", userId: "user-1", email: "",
    instanceId: "instance-1", instanceLabel: "claude:1", registration };
  const history = [said("m-1", "2026-12-01T10:01:00.000Z", stamped), said("m-2", "2026-12-01T10:02:00.000Z", human)];
  const [message] = liveReplyMessages([reply()], "channel-1", history, new Map());
  assert.equal(message.from, stamped);
});

test("the message the history already holds, another Channel's reply, and an unknown Instance's have no row", () => {
  const held = [said("reply-1", "2026-12-01T10:05:01.000Z", human)];
  assert.deepEqual(liveReplyMessages([reply()], "channel-1", held, instances), []);
  assert.deepEqual(liveReplyMessages([reply({ channelId: "channel-2" })], "channel-1", [], instances), []);
  assert.deepEqual(liveReplyMessages([reply({ instanceId: "instance-gone" })], "channel-1", [], instances), []);
  assert.deepEqual(liveReplyMessages([reply()], undefined, [], instances), []);
  assert.deepEqual(liveReplyMessages([reply()], "channel-1", [], undefined), []);
});

test("a reader whose clock runs behind still sees the reply under everything already said", () => {
  const history = [said("m-1", "2026-12-01T10:09:00.000Z", human)];
  const messages = liveReplyMessages([reply(), reply({ replyMessageId: "reply-2" })], "channel-1", history, instances);
  assert.deepEqual(messages.map((message) => message.sentAt), ["2026-12-01T10:09:00.001Z", "2026-12-01T10:09:00.002Z"]);
});

test("the provisional row and the committed message's row are the same row", () => {
  const channel = { id: "channel-1", spaceId: "space-1", name: "general", presence: { channelId: "channel-1", humans: new Map(), instances } };
  const history = [said("m-1", "2026-12-01T10:01:00.000Z", human)];
  const writing = liveReplyMessages([reply()], "channel-1", history, instances);
  const before = buildTimeline([...history, ...writing], channel, [channel]);
  const committed = { ...writing[0], body: "The answer.", sequence: 2, sentAt: "2026-12-01T10:05:03.000Z",
    from: { ...writing[0].from, identityId: "agent:claude" } };
  const after = buildTimeline([...history, committed], channel, [channel]);
  assert.deepEqual(before.map((item) => item.id), ["message:m-1", "message:reply-1"]);
  assert.deepEqual(after.map((item) => item.id), before.map((item) => item.id));
  assert.deepEqual([before[1].author, before[1].senderKind, before[1].senderInstanceId, before[1].face],
    [after[1].author, after[1].senderKind, after[1].senderInstanceId, after[1].face]);
  // Once the history holds the message, nothing provisional is added beside it.
  assert.deepEqual(liveReplyMessages([reply()], "channel-1", [...history, committed], instances), []);
});

const { liveWorkOf, liveWorkRowId, LIVE_WORK_ROWS_SHOWN } = require("./live-reply-rows.ts");

function instanceNamed(n) {
  return [`instance-${n}`, {
    id: `instance-${n}`, channelId: "channel-1", channelInstanceId: String(n), label: `agent${n}:1`, agentName: `agent${n}`,
    registration, status: "busy", connectedAt: "2026-12-01T10:00:00.000Z", lastSeenAt: "2026-12-01T10:00:00.000Z",
  }];
}

test("work rows stand under the replies being written, each the Instance's own, without words", () => {
  const work = [{ instanceId: "instance-1", channelId: "channel-1", since: Date.parse("2026-12-01T10:04:00.000Z") }];
  const rows = liveReplyMessages([reply()], "channel-1", [], instances, work);
  assert.deepEqual(rows.map((row) => row.messageId), ["reply-1", "live-work:instance-1"]);
  assert.ok(Date.parse(rows[1].sentAt) > Date.parse(rows[0].sentAt));
  assert.equal(rows[1].body, "");
  assert.deepEqual(liveWorkOf(rows[1].metadata), { instanceId: "instance-1" });
  assert.equal(liveWorkOf(rows[0].metadata), undefined);
});

test("a stretch that names its message is drawn as that message, and has no row once the history holds it", () => {
  const entry = { instanceId: "instance-1", channelId: "channel-1", since: 1, workMessageId: "work-1" };
  assert.equal(liveWorkRowId(entry), "work-1");
  assert.deepEqual(liveReplyMessages([], "channel-1", [], instances, [entry]).map((row) => row.messageId), ["work-1"]);
  assert.deepEqual(liveReplyMessages([], "channel-1", [said("work-1", "2026-12-01T10:05:00.000Z", human)], instances, [entry]), []);
});

test("beyond the rows shown, the others at work are named on the first", () => {
  const many = new Map([1, 2, 3, 4, 5].map(instanceNamed));
  const work = [1, 2, 3, 4, 5].map((n) => ({ instanceId: `instance-${n}`, channelId: "channel-1", since: n }));
  const rows = liveReplyMessages([], "channel-1", [], many, work);
  assert.equal(rows.length, LIVE_WORK_ROWS_SHOWN);
  assert.deepEqual(rows.map((row) => liveWorkOf(row.metadata).instanceId), ["instance-3", "instance-4", "instance-5"]);
  assert.deepEqual(liveWorkOf(rows[0].metadata).others, ["agent1:agent1:1", "agent2:agent2:1"]);
});

test("explicitly placed streaming replies sit at their commit slot while attention/quote-only replies stay at the tail", () => {
  const many = new Map([1, 2, 3, 4].map(instanceNamed));
  const channel = { id: "channel-1", spaceId: "space-1", name: "doc", presence: { channelId: "channel-1", humans: new Map(), instances: many } };
  const history = [
    { ...said("m-1", "2026-12-01T10:01:00.000Z", human), sequence: 1 },
    { ...said("m-2", "2026-12-01T10:02:00.000Z", human), sequence: 2 },
    { ...said("m-3", "2026-12-01T10:03:00.000Z", human), sequence: 3 },
  ];
  const liveReplies = [
    { replyMessageId: "reply-under-1", instanceId: "instance-1", channelId: "channel-1", since: Date.parse("2026-12-01T10:05:00.000Z"), replyUnderMessageId: "m-1" },
    // Attention cursor (`anchorMessageId`) and quote (`replyToMessageId`) without explicit placement stay at tail.
    { replyMessageId: "reply-tail-quote", instanceId: "instance-4", channelId: "channel-1", since: Date.parse("2026-12-01T10:05:04.000Z"), replyToMessageId: "m-1", anchorMessageId: "m-1" },
  ];
  const liveWork = [
    { instanceId: "instance-2", channelId: "channel-1", since: Date.parse("2026-12-01T10:05:01.000Z"), anchorMessageId: "m-1" },
    { instanceId: "instance-3", channelId: "channel-1", since: Date.parse("2026-12-01T10:05:02.000Z"), anchorMessageId: "m-2" },
  ];
  const synthesized = liveReplyMessages(liveReplies, "channel-1", history, many, liveWork);
  const timeline = buildTimeline([...history, ...synthesized], channel, [channel]);
  assert.deepEqual(
    timeline.map((item) => item.messageId),
    ["m-1", "reply-under-1", "live-work:instance-2", "m-2", "live-work:instance-3", "m-3", "reply-tail-quote"],
  );
  // Explicitly anchored reply carries fractional position & parentMessageId matching DB commit; tail quote has no fake position.
  assert.equal(synthesized.find((m) => m.messageId === "reply-under-1").parentMessageId, "m-1");
  assert.ok(synthesized.find((m) => m.messageId === "reply-under-1").position);
  assert.equal(synthesized.find((m) => m.messageId === "reply-tail-quote").position, undefined);
  assert.equal(synthesized.find((m) => m.messageId === "live-work:instance-2").afterMessageId, "m-1");
  assert.equal(synthesized.find((m) => m.messageId === "live-work:instance-3").afterMessageId, "m-2");
});
