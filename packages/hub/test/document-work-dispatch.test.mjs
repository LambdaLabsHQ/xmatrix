import assert from "node:assert/strict";
import test from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import {
  SYSTEM_ANNOTATION_AUTHOR,
  addressesInstance,
  channelInstanceAddress,
  classifyCrystallizeTarget,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isAddressableAgentInstance,
  isChannelResidentInstance,
  isNonDocumentRuntimeRecord,
  messagePublicationEvidence,
  parseAutoLaunchMentions,
  parseConnectorInvocation,
  parseMessageInteraction,
  plainRecord,
  selectCommentResolverAgent,
  summonMentions,
} from "@xmatrix/protocol";
const protocol = {
  SYSTEM_ANNOTATION_AUTHOR,
  addressesInstance,
  channelInstanceAddress,
  classifyCrystallizeTarget,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isAddressableAgentInstance,
  isChannelResidentInstance,
  isNonDocumentRuntimeRecord,
  messagePublicationEvidence,
  parseAutoLaunchMentions,
  parseConnectorInvocation,
  parseMessageInteraction,
  plainRecord,
  selectCommentResolverAgent,
  summonMentions,
};
import * as inline from "../src/channel-inline-comments.ts";
import * as frames from "../src/runtime-transport/channel-message-frame.ts";
import { isSubstantiveChannelEdit } from "../src/channel-about-policy.ts";
import { deliverTargetedAgentWorkMessage } from "../src/channel-messages.ts";
import {
  createDocumentWorkDispatcher,
  planDocumentWork,
  targetedLiveAttemptFromDelivery,
  withTargetedDeliveryFallback,
} from "../src/document-work-dispatch.ts";
import { postgresPrepareAndCommitDocumentPatchInTx } from "../src/postgres-message-authority.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { cellWithAgents } from "./support/live-agent-cell.mjs";

test("planDocumentWork, targeted delivery fallback, dispatcher ordering, and real Runtime receipt verification", async () => {
  // Flow comment vs edit parity, cross-source privacy, and quiet Agent replies.
  const edit = planDocumentWork({ surface: "channel_edit", actorKind: "user", hasBroadcast: false, hasExactTarget: false, hasNewSummon: false });
  const comment = planDocumentWork({ surface: "channel_comment", actorKind: "user", hasBroadcast: false, hasExactTarget: false, hasNewSummon: false });
  assert.deepEqual([comment.liveAudience, comment.restingAudience, comment.persistInbox, comment.notifyHumans, edit.persistInbox], ["all_eligible", "all_eligible", true, true, false]);
  assert.equal(comment.liveAudience, edit.liveAudience);
  assert.equal(planDocumentWork({ surface: "channel_comment", actorKind: "user", hasBroadcast: false, hasExactTarget: true, hasNewSummon: false, crossSourceRestricted: true }).stripExcerpt, true);
  const agComment = planDocumentWork({ surface: "channel_comment", actorKind: "agent", hasBroadcast: false, hasExactTarget: false, hasNewSummon: false });
  assert.deepEqual([agComment.liveAudience, agComment.restingAudience, agComment.persistInbox], ["none", "none", false]);

  // withTargetedDeliveryFallback exclusivity & receipt_unverified fail-closed.
  const calls = [];
  const runFallback = (liveRes, opts = {}) => withTargetedDeliveryFallback({
    allowFreshFallback: opts.allowFreshFallback ?? true,
    deliverLive: async (id) => { calls.push(`live:${id}`); return liveRes(id); },
    wakeResting: async (id) => { calls.push(`wake:${id}`); return opts.woken ? opts.woken(id) : [id]; },
    onFreshFallback: async (id) => { calls.push(`fresh:${id}`); },
  });
  assert.deepEqual(await runFallback((id) => ({ status: "delivered_live", receiptVerified: true, instanceId: id }))("ch:1"), { status: "delivered_live", instanceId: "ch:1" });
  assert.deepEqual(calls, ["live:ch:1"]);
  calls.length = 0;
  assert.deepEqual(await runFallback(() => ({ status: "receipt_unverified", receiptVerified: false }))("ch:2"), { status: "receipt_unverified" });
  assert.deepEqual(calls, ["live:ch:2"]);
  calls.length = 0;
  assert.deepEqual(await runFallback(() => ({ status: "socket_absent", receiptVerified: true }), { woken: () => [] })("ch:3"), { status: "fresh_fallback" });
  assert.deepEqual(calls, ["live:ch:3", "wake:ch:3", "fresh:ch:3"]);
  calls.length = 0;
  assert.deepEqual(await runFallback(() => ({ status: "socket_absent", receiptVerified: true }), { allowFreshFallback: false, woken: () => [] })("ch:4"), { status: "delivery_failed" });
  assert.deepEqual(calls, ["live:ch:4", "wake:ch:4"]);

  // Dispatcher persists inbox before fanout, passes liveDeliveredIds, and fails closed if persistInbox omitted.
  const order = [];
  const disp = createDocumentWorkDispatcher({
    persistInbox: async () => { order.push("inbox"); },
    deliverLive: async () => { order.push("live"); return ["ch:1"]; },
    wakeResting: async (_e, _p, liveIds) => { order.push(`resting:${liveIds.join(",")}`); return ["ch:2"]; },
    notifyHumans: async () => { order.push("humans"); },
  });
  const res = await disp({ surface: "channel_comment", actorKind: "user", hasBroadcast: false, hasExactTarget: false, hasNewSummon: false });
  assert.deepEqual([order, res.inboxPersisted, res.humansNotified, res.liveDeliveredIds, res.restingWokenIds], [["inbox", "live", "resting:ch:1", "humans"], true, true, ["ch:1"], ["ch:2"]]);
  await assert.rejects(() => createDocumentWorkDispatcher({ deliverLive: async () => [], wakeResting: async () => [] })({ surface: "channel_comment", actorKind: "user", hasBroadcast: false, hasExactTarget: false, hasNewSummon: false }), /without a persistInbox port/u);

  // targetedLiveAttemptFromDelivery + real deliverTargetedAgentWorkMessage receipts.
  assert.equal(targetedLiveAttemptFromDelivery("ch:1", { delivered: false, receiptVerified: false }).status, "receipt_unverified");
  assert.equal(targetedLiveAttemptFromDelivery("ch:1", { delivered: false, receiptVerified: true }).status, "socket_absent");
  assert.equal(targetedLiveAttemptFromDelivery("ch:1", { delivered: true, receiptVerified: true }).status, "delivered_live");

  const baseInput = { channelId: "ch-1", messageId: "m-target-1", sequence: 1, body: "check", from: { kind: "user", userId: "u-1", label: "Daniel" }, sentAt: "2026-12-21T20:00:00.000Z", instanceId: "ch-1:1", ownerUserId: "u-1" };
  const makeEnv = (fetcher) => ({ RELAY_RUNTIME: { idFromName: (n) => n, get: () => ({ fetch: fetcher }) } });
  const liveCell = cellWithAgents("u-1", [{ agentId: "ag-1", agentName: "antigravity", instanceId: "ch-1:1", channelInstanceId: "1" }]).cell;
  assert.deepEqual(await deliverTargetedAgentWorkMessage(makeEnv((r) => liveCell.fetch(r)), baseInput), { delivered: true, receiptVerified: true });
  const emptyCell = cellWithAgents("u-1", []).cell;
  assert.deepEqual(await deliverTargetedAgentWorkMessage(makeEnv((r) => emptyCell.fetch(r)), baseInput), { delivered: false, receiptVerified: true });
  await assert.rejects(() => deliverTargetedAgentWorkMessage(makeEnv(async () => new Response("err", { status: 500 })), baseInput), /RelayRuntime delivery failed/u);
  for (const bad of [() => new Response("not-json", { status: 200 }), () => Response.json({ ok: true, agent: { matched: 1, delivered: 0 } })]) {
    const r = await deliverTargetedAgentWorkMessage(makeEnv(async () => bad()), baseInput);
    assert.deepEqual(r, { delivered: false, receiptVerified: false });
    assert.equal((await withTargetedDeliveryFallback({ allowFreshFallback: true, deliverLive: async (id) => targetedLiveAttemptFromDelivery(id, r), wakeResting: async () => { throw new Error("must not wake"); }, onFreshFallback: async () => { throw new Error("must not fallback"); } })("ch-1:1")).status, "receipt_unverified");
  }
});

test("document comment delivery persists durable inbox before fanout, enforces privacy, and notifies humans", async () => {
  const comment = { id: "thread", version: 4, body: "@codex:1 old", quote: "@codex:2 secret", startBlockId: "b", authorUserId: "human-author" };
  const actor = { from: { kind: "user", label: "Reader" }, principal: { kind: "user", id: "u" } };
  const agent = { from: { kind: "agent", label: "codex" }, principal: { kind: "agent", id: "a" }, run: { instanceId: "c:1" } };

  const discussion = async (withPush = false) => {
    const order = []; const persisted = []; const live = []; const launches = []; const resting = []; const acked = []; const pushed = [];
    const instances = ["1", "2"].map((n) => ({ id: `c:${n}`, agentName: "codex", channelInstanceId: n, registration: { ownerUserId: "u" }, ...(n === "1" ? { status: "idle" } : { status: "offline", rest: "sleeping" }) }));
    const registration = {
      async dispatchRegistrationInput(w) { order.push("summon"); launches.push(w); },
      async wakeRestingInstances(_, w) { order.push("resting"); resting.push(w); return { woken: [{ instanceId: w.targetInstanceId ?? "c:2" }] }; },
    };
    const workDispatch = await loadCommonJsSourceModule(new URL("../src/document-work-dispatch.ts", import.meta.url), (n) => (n === "@xmatrix/core-mbt" ? coreMbt : {}));
    const modules = {
      "@xmatrix/core-mbt": coreMbt, "@xmatrix/protocol": protocol,
      "@xmatrix/db": { async atomicAttentionTargets(_tx, i) { const t = new Map(); if (/@alice\b/iu.test(i.body)) t.set("user:alice-1", "mention"); return t; } },
      "./document-work-dispatch": workDispatch, "./channel-inline-comments": inline, "./runtime-transport/channel-message-frame": frames,
      "./space-reads": { async getChannel() { return { channel: { instanceRecords: instances } }; } },
      "./registration-launch-dispatch": registration,
      "./unified-block-wake": await loadCommonJsSourceModule(new URL("../src/unified-block-wake.ts", import.meta.url), () => registration),
      "./channel-document-comments-store": { async updateCrossSourceDocumentComment(_, i) { return i.comment; } },
      "./channel-live-judgment": { async publishDocumentCommentsChanged() {} },
      "./postgres-message-authority": { async postgresMessageRoute() { return { spaceId: "sp-1", shardId: "shard-1", placementEpoch: 1 }; } },
      "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({ transaction: async (_m, fn) => fn({}) }) },
      "./postgres-authority-http": { POSTGRES_AUTHORITY_TIMEOUTS: {} },
      "./deployment-origins": { shareLinkOrigins: () => [] },
      "./push/notify": {
        pushConfig: () => ({ vapid: { publicKey: "p", privateKey: "k", subject: "mailto:a@b.c" } }), pushDevices: () => ({}), pageTitles: () => ({}),
        async messagePushNotifications({ channelId, payload, userIds }) { return [{ userIds: [...userIds], notification: { channelId, messageId: payload.messageId, title: payload.from.label, body: payload.body } }]; },
        async pushToPeople(i) { order.push("push"); pushed.push(i); return { sent: i.userIds.length, gone: 0, failed: 0 }; },
      },
      "./agent-inbox": {
        async persistDocumentCommentInboxWakes(_e, i) {
          order.push("persistInbox");
          const entries = i.targetInstanceIds.map((instanceId) => ({
            instanceId, inboxId: `instruction:document-comment:${i.commentId}:${i.version}:${instanceId}`,
            wake: { type: "agent_inbox_wake", channelId: i.channelId, inboxId: `instruction:document-comment:${i.commentId}:${i.version}:${instanceId}`, wakeKind: "document-comment", ...(i.anchorBlockId ? { sourceBlockId: i.anchorBlockId } : {}), payload: { body: i.body, sentAt: "2026-12-21T00:00:00.000Z", metadata: { xmatrixDocumentCommentFrom: i.from, xmatrixDocumentCommentDelivery: { interruptRequested: i.interruptRequested, steerAllowed: i.steerAllowed } } } },
          }));
          persisted.push(...entries);
          return { placement: { spaceId: "sp-1", shardId: "shard-1", placementEpoch: 1 }, entries };
        },
        async deliverAgentInboxWake(_e, i) { order.push("live"); live.push(i); return { delivered: true, unsupported: false }; },
        async acknowledgeAgentInboxWake(_e, i) { order.push("ackWake"); acked.push(i); return true; },
      },
    };
    modules["./channel-messages"] = await loadCommonJsSourceModule(new URL("../src/channel-messages.ts", import.meta.url), (n) => modules[n] ?? {});
    const { notifyDocumentCommentAgents, updateDocumentThread } = await loadCommonJsSourceModule(new URL("../src/document-comment-delivery.ts", import.meta.url), (n) => modules[n] ?? {});
    const env = withPush ? { PUSH_CONFIG: "{}" } : {};
    const req = { channelId: "c", authUser: { id: "u" }, actor, comment, window: { chunks: [{ chunkId: "b", sequence: 2 }] } };
    return { notify: (i) => notifyDocumentCommentAgents(env, { ...req, ...i }), update: (u, ch) => updateDocumentThread(env, { ...req, update: u, ...ch }), order, persisted, live, resting, launches, acked, pushed, instances };
  };

  // Order, ack, reply dedup, and quiet agent/resolve/reused updates.
  const d1 = await discussion();
  assert.deepEqual(await d1.notify({ body: "为什么？" }), {});
  assert.deepEqual(d1.order.slice(0, 4), ["persistInbox", "live", "resting", "ackWake"]);
  assert.deepEqual([d1.persisted.length, d1.live.length, d1.resting.length, d1.acked.length, d1.acked[0].instanceId], [2, 1, 1, 1, "c:2"]);
  assert.deepEqual(d1.resting[0].excludeInstanceIds, ["c:1"]);
  await d1.update({ action: "reply", body: "See `@auto` and `@codex:2`." }, { comment: { ...comment, version: 5 } });
  assert.deepEqual([d1.live.length, d1.resting.length, d1.launches.length], [2, 2, 0]);
  await d1.update({ action: "reply", body: "answer" }, { actor: agent });
  await d1.update({ action: "resolve" });
  await d1.update({ action: "reply", body: "retry" }, { comment: { ...comment, reused: true } });
  assert.deepEqual([d1.live.length, d1.resting.length], [2, 2]);

  // Operational addresses, cross-source privacy, @all, @auto, stopped peer failure.
  const d2 = await discussion();
  assert.deepEqual(await d2.notify({ body: "＠codex:2 check" }), {});
  assert.equal(d2.resting[0].targetInstanceId, "c:2");
  const restricted = { ...comment, crossSource: true };
  await d2.notify({ crystallize: {}, comment: restricted });
  assert.doesNotMatch(d2.live[0].wake.payload.body, /secret|old/u);
  await d2.notify({ body: "@codex:1 private reply", comment: restricted });
  assert.doesNotMatch(d2.live[1].wake.payload.body, /secret|old|private reply/u);
  assert.deepEqual(await d2.notify({ body: "@codex:99" }), { deliveryFailed: true });
  await d2.notify({ body: "@all" });
  assert.equal(d2.live[2].wake.payload.metadata.xmatrixDocumentCommentDelivery.interruptRequested, true);
  assert.deepEqual(await d2.notify({ body: "@auto repo:org/project check" }), {});
  assert.equal(d2.launches.length, 1);
  assert.deepEqual(await d2.notify({ body: "@antigravity" }), {});
  assert.equal(d2.launches.length, 2);
  assert.deepEqual(d2.launches[1].tags, { harness: "antigravity" });
  d2.instances[1].rest = "stopped";
  assert.deepEqual(await d2.notify({ body: "@codex:2" }), { deliveryFailed: true });
  assert.deepEqual(await d2.notify({ body: "@codex:2 @antigravity" }), { deliveryFailed: true });

  // Human push mentions, quiet agent reply push, and cross-source body stripping.
  const d3 = await discussion(true);
  await d3.notify({ body: "@alice please check this" });
  assert.deepEqual(d3.pushed[0].userIds, ["alice-1"]);
  const liveBefore = d3.live.length;
  await d3.update({ action: "reply", body: "Done, fixed the test." }, { actor: agent });
  assert.equal(d3.live.length, liveBefore);
  assert.deepEqual(d3.pushed[1].userIds, ["human-author"]);
  await d3.notify({ body: "@alice top-secret-page-excerpt", comment: { ...comment, crossSource: true } });
  assert.equal(d3.pushed[2].notification.body, "New comment in discussion");
});

test("document patch delivery pushes every edit to existing Agents, launches new summons once, and preserves wakeMentionScope", async () => {
  const deliveries = []; const restingWakes = []; const launchCalls = []; const firstMessageNameSyncs = [];
  const workDispatch = await loadCommonJsSourceModule(new URL("../src/document-work-dispatch.ts", import.meta.url), (n) => (n === "@xmatrix/core-mbt" ? coreMbt : {}));
  const { deliverDocumentPatchBatchSideEffects } = await loadCommonJsSourceModule(
    new URL("../src/channel-messages.ts", import.meta.url),
    (name) => ({
      "@xmatrix/core-mbt": coreMbt, "@xmatrix/protocol": protocol, "./document-work-dispatch": workDispatch,
      "./runtime-transport/channel-message-frame": frames, "./channel-about-policy": { isSubstantiveChannelEdit },
      "./channel-about": { syncAutomaticNameByFirstMessageEdit: async (_e, i) => { firstMessageNameSyncs.push(i); } },
      "./registration-launch-dispatch": { dispatchRegistrationLaunchesAfterMessage: async (i) => { launchCalls.push(i); return { selectionCount: 1, rejected: [] }; } },
      "./message-summon-reconcile": { reconcileMessageSummonsAfterEdit: async () => null },
      "./unified-block-wake": { blockWorkFields: () => ({}), wakeRestingAgentsForBlockChange: async (_e, i) => { restingWakes.push(i); return ["inst-resting"]; } },
      "./runtime-transport/runtime-principal-delivery": {
        RUNTIME_CHANNEL_MESSAGE_URL: "https://runtime/channel-message", RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL: "https://runtime/observable",
        runtimeJsonRequest: (url, body) => ({ url, body }),
        deliverToAudience: async ({ request, onResponse }) => {
          deliveries.push(request({ owner: "u-daniel", human: true, instances: true }).body);
          if (onResponse) await onResponse({ owner: "u-daniel", instances: true }, Response.json({ agent: { wokenInstanceIds: ["inst-live-1"] } }));
        },
      },
      "./channel-block-session-sync": { closeLiveChannelBlockSession: async () => undefined, notifyLiveChannelDocumentSessionExternalSync: async () => undefined, submitLiveChannelBlockExternalEdit: async () => ({ handled: false }), syncLiveChannelBlockEdit: async () => undefined, syncLiveChannelBlockMeta: async () => undefined },
      "./block-placements-flag": { mayBlockPlacementsBeEnabled: () => false },
      "./block-placement-fanout": { fanoutBlockUpdatedToNonHomeContainers: async () => undefined },
      "./channel-about-schedule": { scheduleChannelAbout: async () => undefined },
      "./runtime": { runtimeRepository: () => ({ listBirthplaceInstances: async () => [] }) },
      "./runtime-repository": { runtimeRepository: () => ({ listBirthplaceInstances: async () => [] }) },
    }[name] ?? {}),
  );

  const deliverEdit = (contentRevision, entityVersion, previousBody, body, editedAt) => deliverDocumentPatchBatchSideEffects(
    {}, "ch-1", {
      contentRevision, liveRouting: { recipientUserIds: ["u-daniel"], recipientNotifications: [], instanceOwnerUserIds: ["u-daniel"], openQuestionsByInstance: {} },
      editedMessages: [{ previousBody, message: { messageId: "m-4", channelId: "ch-1", sequence: 4, entityVersion, body, editedAt, from: { kind: "user", userId: "u-daniel", label: "Daniel" } } }],
      tombstoneMessages: [],
    }, { kind: "user", id: "u-daniel" }, {},
  );

  const v2Body = "我们早就定过，所有修改都要推送\n\n@codex 你来一起审查";
  const v2 = await deliverEdit(10, 2, "我们早就", v2Body, "2026-12-21T09:40:33Z");
  assert.equal(deliveries[0].wakeAllLiveAgents, true);
  assert.deepEqual(launchCalls[0].allowedSummonTexts, ["@codex"]);
  assert.deepEqual(v2.wokenInstanceIds.sort(), ["inst-live-1", "inst-resting"]);

  await deliverEdit(11, 3, v2Body, "我们早就定过，所有修改都要推送，不允许特殊处理\n\n@codex 你来一起审查", "2026-12-21T09:40:40Z");
  assert.deepEqual([deliveries.length, restingWakes.length, launchCalls.length, firstMessageNameSyncs.length], [2, 2, 1, 0]);

  await deliverDocumentPatchBatchSideEffects(
    {}, "ch-1", {
      contentRevision: 12, fanoutSpaceId: "sp-1",
      liveRouting: { recipientUserIds: ["u-daniel"], recipientNotifications: [], instanceOwnerUserIds: ["u-daniel"], openQuestionsByInstance: {} },
      editedMessages: [{ previousBody: "我们", message: { messageId: "m-1", channelId: "ch-1", sequence: 1, entityVersion: 2, body: "我们把首条编辑同步到标题", editedAt: "2026-12-21T09:40:45Z", from: { kind: "user", userId: "u-daniel", label: "Daniel" } } }],
      tombstoneMessages: [],
    }, { kind: "user", id: "u-daniel" }, {},
  );
  assert.deepEqual(firstMessageNameSyncs, [{
    channelId: "ch-1", spaceId: "sp-1", messageId: "m-1", entityVersion: 2,
    previousBody: "我们", body: "我们把首条编辑同步到标题", actorUserId: "u-daniel",
  }]);

  // postgresPrepareAndCommitDocumentPatchInTx marks newly added summon launch=true while keeping wakeMentionScope="".
  const initialRecord = await prepareRelayV2MessageRecord({
    messageId: "m-4", channelId: "ch-1", timelineSequence: 4, senderKind: "user", senderId: "u-daniel",
    messageKind: "xmatrix.message.text", payloadSchemaVersion: 1, entityVersion: 1, sentAt: "2026-12-21T09:40:01.000Z",
    body: "我们早就", senderSnapshot: { kind: "user", userId: "u-daniel", label: "Daniel" },
  });
  const recordedBatch = [];
  await postgresPrepareAndCommitDocumentPatchInTx({}, {}, {
    requestId: "req-1", commandId: "cmd-1", requestDigest: "a".repeat(64), spaceId: "sp-1", channelId: "ch-1",
    actor: { kind: "user", id: "u-daniel" },
    messages: {
      mutationCandidateInTx: async () => ({ messageId: "m-4", channelId: "ch-1", sequence: 4, senderKind: "user", senderId: "u-daniel", messageKind: "xmatrix.message.text", entityVersion: 1, sentAt: "2026-12-21T09:40:01.000Z", payloadBundleBase64: base64UrlEncodeBytes(initialRecord.payloadBundleBytes), from: { kind: "user", userId: "u-daniel", label: "Daniel" } }),
      applyDocumentPatchBatchInTx: async (_tx, input) => { recordedBatch.push(input); return { channelId: "ch-1", spaceId: "sp-1", committedAt: "2026-12-21T09:40:33.000Z", contentRevision: 10, operations: [{ kind: "edit", messageId: "m-4", channelId: "ch-1", sequence: 4, entityVersion: 2, editedAt: "2026-12-21T09:40:33.000Z" }] }; },
    },
  }, { channelId: "ch-1", principal: { kind: "user", id: "u-daniel" }, operations: [{ kind: "edit", chunkId: "m-4", previousBody: "我们早就", nextBody: v2Body }] });
  assert.deepEqual([recordedBatch[0].operations[0].launch, recordedBatch[0].operations[0].wakeMentionScope], [true, ""]);
});
