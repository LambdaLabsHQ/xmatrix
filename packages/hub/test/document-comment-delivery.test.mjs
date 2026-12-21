import assert from "node:assert/strict";
import test from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import * as protocol from "@xmatrix/protocol";
import * as inline from "../src/channel-inline-comments.ts";
import * as frames from "../src/runtime-transport/channel-message-frame.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const comment = {
  id: "thread",
  version: 4,
  body: "@codex:1 old",
  quote: "@codex:2 secret",
  startBlockId: "b",
  authorUserId: "human-author",
};
const actor = { from: { kind: "user", label: "Reader" }, principal: { kind: "user", id: "u" } };
const agent = { from: { kind: "agent", label: "codex" }, principal: { kind: "agent", id: "a" }, run: { instanceId: "c:1" } };

async function discussion(options = {}) {
  const order = [];
  const persisted = [], live = [], launches = [], resting = [], acked = [], pushed = [];
  const instances = ["1", "2"].map(n => ({
    id: "c:" + n, agentName: "codex", channelInstanceId: n, registration: { ownerUserId: "u" },
    ...(n === "1" ? { status: "idle" } : { status: "offline", rest: "sleeping" }),
  }));
  const registration = {
    async dispatchRegistrationInput(work) { order.push("summon"); launches.push(work); },
    async wakeRestingInstances(_, work) {
      order.push("resting");
      resting.push(work);
      return { woken: [{ instanceId: work.targetInstanceId ?? "c:2" }] };
    },
  };
  const workDispatch = await loadCommonJsSourceModule(
    new URL("../src/document-work-dispatch.ts", import.meta.url),
    name => (name === "@xmatrix/core-mbt" ? coreMbt : {}),
  );
  const modules = {
    "@xmatrix/core-mbt": coreMbt,
    "@xmatrix/protocol": protocol,
    "@xmatrix/db": {
      async atomicAttentionTargets(_tx, input) {
        const targets = new Map();
        if (/@alice\b/iu.test(input.body)) targets.set("user:alice-1", "mention");
        return targets;
      },
    },
    "./document-work-dispatch": workDispatch,
    "./channel-inline-comments": inline,
    "./runtime-transport/channel-message-frame": frames,
    "./space-reads": { async getChannel() { return { channel: { instanceRecords: instances } }; } },
    "./registration-launch-dispatch": registration,
    "./unified-block-wake": await loadCommonJsSourceModule(new URL("../src/unified-block-wake.ts", import.meta.url), () => registration),
    "./channel-document-comments-store": { async updateCrossSourceDocumentComment(_, input) { return input.comment; } },
    "./channel-live-judgment": { async publishDocumentCommentsChanged() {} },
    "./postgres-message-authority": {
      async postgresMessageRoute() { return { spaceId: "sp-1", shardId: "shard-1", placementEpoch: 1 }; },
    },
    "./postgres-authority-fleet": {
      createPostgresAuthorityDatabase() {
        return { transaction: async (_meta, fn) => fn({}) };
      },
    },
    "./postgres-authority-http": { POSTGRES_AUTHORITY_TIMEOUTS: {} },
    "./deployment-origins": { shareLinkOrigins: () => [] },
    "./push/notify": {
      pushConfig: () => ({ vapid: { publicKey: "p", privateKey: "k", subject: "mailto:a@b.c" } }),
      pushDevices: () => ({}),
      pageTitles: () => ({}),
      async messagePushNotifications({ channelId, payload, userIds }) {
        return [{ userIds: [...userIds], notification: { channelId, messageId: payload.messageId, title: payload.from.label, body: payload.body } }];
      },
      async pushToPeople(input) {
        order.push("push");
        pushed.push(input);
        return { sent: input.userIds.length, gone: 0, failed: 0 };
      },
    },
    "./agent-inbox": {
      async persistDocumentCommentInboxWakes(_env, input) {
        order.push("persistInbox");
        const entries = input.targetInstanceIds.map(instanceId => ({
          instanceId,
          inboxId: `instruction:document-comment:${input.commentId}:${input.version}:${instanceId}`,
          wake: {
            type: "agent_inbox_wake",
            channelId: input.channelId,
            inboxId: `instruction:document-comment:${input.commentId}:${input.version}:${instanceId}`,
            wakeKind: "document-comment",
            ...(input.anchorBlockId ? { sourceBlockId: input.anchorBlockId } : {}),
            payload: {
              body: input.body,
              sentAt: "2026-12-21T00:00:00.000Z",
              metadata: {
                xmatrixDocumentCommentFrom: input.from,
                xmatrixDocumentCommentDelivery: {
                  interruptRequested: input.interruptRequested,
                  steerAllowed: input.steerAllowed,
                },
              },
            },
          },
        }));
        persisted.push(...entries);
        return { placement: { spaceId: "sp-1", shardId: "shard-1", placementEpoch: 1 }, entries };
      },
      async deliverAgentInboxWake(_env, input) {
        order.push("live");
        live.push(input);
        return { delivered: true, unsupported: false };
      },
      async acknowledgeAgentInboxWake(_env, input) {
        order.push("ackWake");
        acked.push(input);
        return true;
      },
    },
  };
  const messages = await loadCommonJsSourceModule(
    new URL("../src/channel-messages.ts", import.meta.url), name => modules[name] ?? {});
  modules["./channel-messages"] = messages;
  const { notifyDocumentCommentAgents, updateDocumentThread } = await loadCommonJsSourceModule(
    new URL("../src/document-comment-delivery.ts", import.meta.url), name => modules[name] ?? {});
  const env = options.withPush ? { PUSH_CONFIG: "{}" } : {};
  const request = { channelId: "c", authUser: { id: "u" }, actor, comment, window: { chunks: [{ chunkId: "b", sequence: 2 }] } };
  const notify = input => notifyDocumentCommentAgents(env, { ...request, ...input });
  const update = (update, changes) => updateDocumentThread(env, { ...request, update, ...changes });
  return { notify, update, order, persisted, live, resting, launches, acked, pushed, instances };
}

test("human comments and replies persist durable inbox before live/resting fanout and ack woken resting peers", async () => {
  const { notify, update, order, persisted, live, resting, launches, acked } = await discussion();
  assert.deepEqual(await notify({ body: "为什么？" }), {});
  assert.equal(order[0], "persistInbox");
  assert.equal(order[1], "live");
  assert.equal(order[2], "resting");
  assert.equal(order[3], "ackWake");
  assert.equal(persisted.length, 2);
  assert.equal(live.length, 1);
  assert.equal(live[0].instanceId, "c:1");
  assert.equal(live[0].wake.payload.metadata.xmatrixDocumentCommentDelivery.steerAllowed, true);
  assert.equal(live[0].wake.payload.metadata.xmatrixDocumentCommentDelivery.interruptRequested, false);
  assert.equal(resting.length, 1);
  assert.equal(resting[0].targetInstanceId, undefined);
  assert.deepEqual(resting[0].excludeInstanceIds, ["c:1"]);
  assert.equal(resting[0].sourceMessageId, live[0].wake.inboxId);
  assert.match(resting[0].prompt, /为什么？/);
  assert.match(resting[0].prompt, /comment reply:thread/);
  assert.equal(acked.length, 1);
  assert.equal(acked[0].instanceId, "c:2");
  await update({ action: "reply", body: "See `@auto` and `@codex:2`." }, { comment: { ...comment, version: 5 } });
  assert.equal(live.length, 2);
  assert.notEqual(live[0].wake.inboxId, live[1].wake.inboxId);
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
  assert.equal(live[0].instanceId, "c:1");
  assert.equal(live[0].wake.payload.metadata.xmatrixDocumentCommentDelivery.interruptRequested, true);
  assert.doesNotMatch(live[0].wake.payload.body, /secret|old/);
  assert.match(live[0].wake.payload.body, /thread/);
  await notify({ body: "@codex:1 private reply", comment: restricted });
  assert.equal(live[1].instanceId, "c:1");
  assert.doesNotMatch(live[1].wake.payload.body, /secret|old|private reply/);
  assert.equal(resting.length, 1);
  assert.deepEqual(await notify({ body: "@codex:99" }), { deliveryFailed: true });
  assert.equal(live.length, 2);
  await notify({ body: "@all" });
  assert.equal(live[2].wake.payload.metadata.xmatrixDocumentCommentDelivery.interruptRequested, true);
  await notify({ body: "@auto repo:org/project check" });
  assert.equal(launches.length, 1);
  assert.equal(launches[0].actorUserId, "u");
  instances[1].rest = "stopped";
  assert.deepEqual(await notify({ body: "@codex:2" }), { deliveryFailed: true });
});

test("human push notifies mentioned humans and thread author on replies while stripping cross-source excerpts", async () => {
  const { notify, update, pushed, live } = await discussion({ withPush: true });
  assert.deepEqual(await notify({ body: "@alice please check this" }), {});
  assert.equal(pushed.length, 1);
  assert.deepEqual(pushed[0].userIds, ["alice-1"]);
  assert.match(pushed[0].notification.body, /@alice please check this/);

  // An Agent replying quietly to a human's comment wakes zero peer Agents yet still notifies the human author.
  const liveBefore = live.length;
  await update({ action: "reply", body: "Done, fixed the test." }, { actor: agent });
  assert.equal(live.length, liveBefore);
  assert.equal(pushed.length, 2);
  assert.deepEqual(pushed[1].userIds, ["human-author"]);
  assert.match(pushed[1].notification.body, /Done, fixed the test\./);

  // Cross-source restricted comments strip the raw body from human push previews too.
  await notify({ body: "@alice top-secret-page-excerpt", comment: { ...comment, crossSource: true } });
  assert.equal(pushed.length, 3);
  assert.doesNotMatch(pushed[2].notification.body, /top-secret-page-excerpt/);
  assert.equal(pushed[2].notification.body, "New comment in discussion");
});
