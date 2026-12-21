import assert from "node:assert/strict";
import test from "node:test";
import * as protocol from "@xmatrix/protocol";
import * as inline from "../src/channel-inline-comments.ts";
import * as frames from "../src/runtime-transport/channel-message-frame.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const comment = { id: "thread", version: 4, body: "@codex:1 old", quote: "@codex:2 secret", startBlockId: "b" };
const actor = { from: { kind: "user", label: "Reader" }, principal: { kind: "user", id: "u" } };
const agent = { from: { kind: "agent", label: "codex" }, principal: { kind: "agent", id: "a" }, run: { instanceId: "c:1" } };

async function discussion() {
  const live = [], launches = [], resting = [];
  const instances = ["1", "2"].map(n => ({
    id: "c:" + n, agentName: "codex", channelInstanceId: n, registration: { ownerUserId: "u" },
    ...(n === "1" ? { status: "idle" } : { status: "offline", rest: "sleeping" }),
  }));
  const registration = {
    async dispatchRegistrationInput(work) { launches.push(work); },
    async wakeRestingInstances(_, work) { resting.push(work); return { woken: [{ instanceId: "c:2" }] }; },
  };
  const modules = {
    "@xmatrix/protocol": protocol,
    "./channel-inline-comments": inline,
    "./runtime-transport/channel-message-frame": frames,
    "./space-reads": { async getChannel() { return { channel: { instanceRecords: instances } }; } },
    "./registration-launch-dispatch": registration,
    "./unified-block-wake": await loadCommonJsSourceModule(new URL("../src/unified-block-wake.ts", import.meta.url), () => registration),
    "./channel-document-comments-store": { async updateCrossSourceDocumentComment(_, input) { return input.comment; } },
    "./channel-live-judgment": { async publishDocumentCommentsChanged() {} },
  };
  const messages = await loadCommonJsSourceModule(
    new URL("../src/channel-messages.ts", import.meta.url), name => modules[name] ?? {});
  modules["./channel-messages"] = { ...messages, async deliverChannelMessage(_, work, audience) {
    live.push({ ...work, audience });
    return { wokenInstanceIds: ["c:1"] };
  } };
  const { notifyDocumentCommentAgents, updateDocumentThread } = await loadCommonJsSourceModule(
    new URL("../src/document-comment-delivery.ts", import.meta.url), name => modules[name] ?? {});
  const request = { channelId: "c", authUser: { id: "u" }, actor, comment, window: { chunks: [{ chunkId: "b", sequence: 2 }] } };
  const notify = input => notifyDocumentCommentAgents({}, { ...request, ...input });
  const update = (update, changes) => updateDocumentThread({}, { ...request, update, ...changes });
  return { notify, update, live, resting, launches, instances };
}

test("human comments and replies wake live and resting peers independently on the same committed version", async () => {
  const { notify, update, live, resting, launches } = await discussion();
  assert.deepEqual(await notify({ body: "为什么？" }), {});
  assert.equal(live.length, 1);
  assert.equal(live[0].wakeAllLiveAgents, true);
  assert.deepEqual(live[0].audience.recipientUserIds, []);
  assert.equal(resting.length, 1);
  assert.equal(resting[0].targetInstanceId, undefined);
  assert.deepEqual(resting[0].excludeInstanceIds, ["c:1"]);
  assert.equal(resting[0].sourceMessageId, live[0].messageId);
  assert.match(resting[0].prompt, /为什么？/);
  assert.match(resting[0].prompt, /comment reply:thread/);
  await update({ action: "reply", body: "See `@auto` and `@codex:2`." }, { comment: { ...comment, version: 5 } });
  assert.equal(live[1].wakeAllLiveAgents, true);
  assert.notEqual(live[0].messageId, live[1].messageId);
  assert.equal(resting.length, 2);
  assert.equal(launches.length, 0);
  await update({ action: "reply", body: "answer" }, { actor: agent });
  await update({ action: "resolve" });
  await update({ action: "reply", body: "retry" }, { comment: { ...comment, reused: true } });
  assert.equal(live.length, 2);
  assert.equal(resting.length, 2);
});

test("only fresh operational addresses target a peer and embedded discussion text stays private", async () => {
  const { notify, live, launches, resting, instances } = await discussion();
  assert.deepEqual(await notify({ body: "＠codex:2 check" }), {});
  assert.equal(live.length, 0);
  assert.equal(resting[0].targetInstanceId, "c:2");
  assert.match(resting[0].prompt, /thread.*block b/);
  assert.match(resting[0].prompt, /secret/);
  const restricted = { ...comment, crossSource: true };
  assert.deepEqual(await notify({ crystallize: {}, comment: restricted }), {});
  assert.deepEqual(live[0].wakeSubscriberInstanceIds, ["c:1"]);
  assert.equal(live[0].wakeOnlyTargetedSubscribers, true);
  assert.doesNotMatch(live[0].body, /secret|old/);
  assert.match(live[0].body, /thread/);
  await notify({ body: "@codex:1 private reply", comment: restricted });
  assert.deepEqual(live[1].wakeSubscriberInstanceIds, ["c:1"]);
  assert.doesNotMatch(live[1].body, /secret|old|private reply/);
  assert.equal(resting.length, 1);
  assert.deepEqual(await notify({ body: "@codex:99" }), { deliveryFailed: true });
  assert.equal(live.length, 2);
  await notify({ body: "@all" });
  assert.equal(live[2].wakeAllLiveAgents, true);
  await notify({ body: "@auto repo:org/project check" });
  assert.equal(launches.length, 1);
  assert.equal(launches[0].actorUserId, "u");
  instances[1].rest = "stopped";
  assert.deepEqual(await notify({ body: "@codex:2" }), { deliveryFailed: true });
});
