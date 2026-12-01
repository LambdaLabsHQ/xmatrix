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
