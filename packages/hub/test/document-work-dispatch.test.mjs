import assert from "node:assert/strict";
import test from "node:test";
import {
  createDocumentWorkDispatcher,
  planDocumentWork,
  withTargetedDeliveryFallback,
} from "../src/document-work-dispatch.ts";

test("planDocumentWork enforces Flow comment / Flow edit parity and cross-source privacy", () => {
  const edit = planDocumentWork({
    surface: "channel_edit",
    actorKind: "user",
    hasBroadcast: false,
    hasExactTarget: false,
    hasNewSummon: false,
  });
  const comment = planDocumentWork({
    surface: "channel_comment",
    actorKind: "user",
    hasBroadcast: false,
    hasExactTarget: false,
    hasNewSummon: false,
  });
  assert.equal(comment.liveAudience, edit.liveAudience);
  assert.equal(comment.restingAudience, edit.restingAudience);
  assert.equal(comment.liveAudience, "all_eligible");
  assert.equal(comment.restingAudience, "all_eligible");
  assert.equal(comment.persistInbox, true);
  assert.equal(comment.notifyHumans, true);
  assert.equal(edit.persistInbox, false);

  const crossSource = planDocumentWork({
    surface: "channel_comment",
    actorKind: "user",
    hasBroadcast: false,
    hasExactTarget: true,
    hasNewSummon: false,
    crossSourceRestricted: true,
  });
  assert.equal(crossSource.stripExcerpt, true);
  assert.equal(crossSource.persistInbox, true);

  const agentComment = planDocumentWork({
    surface: "channel_comment",
    actorKind: "agent",
    hasBroadcast: false,
    hasExactTarget: false,
    hasNewSummon: false,
  });
  assert.equal(agentComment.liveAudience, "none");
  assert.equal(agentComment.restingAudience, "none");
  assert.equal(agentComment.persistInbox, false);
});

test("withTargetedDeliveryFallback guarantees live exclusivity and fails closed on unverified receipts", async () => {
  const calls = [];
  const makeRunner = (deliverLive, { allowFreshFallback = true, woken = (id) => [id] } = {}) =>
    withTargetedDeliveryFallback({
      allowFreshFallback,
      deliverLive: async (id) => {
        calls.push(`live:${id}`);
        return deliverLive(id);
      },
      wakeResting: async (id) => {
        calls.push(`wake:${id}`);
        return woken(id);
      },
      onFreshFallback: async (id) => {
        calls.push(`fresh:${id}`);
      },
    });

  const liveOutcome = await makeRunner((id) => ({
    status: "delivered_live",
    receiptVerified: true,
    instanceId: id,
  }))("ch:1");
  assert.deepEqual(liveOutcome, { status: "delivered_live", instanceId: "ch:1" });
  assert.deepEqual(calls, ["live:ch:1"]);

  calls.length = 0;
  const unverifiedOutcome = await makeRunner(() => ({
    status: "receipt_unverified",
    receiptVerified: false,
  }))("ch:2");
  assert.deepEqual(unverifiedOutcome, { status: "receipt_unverified" });
  assert.deepEqual(calls, ["live:ch:2"]);

  calls.length = 0;
  const freshOutcome = await makeRunner(
    () => ({ status: "socket_absent", receiptVerified: true }),
    { allowFreshFallback: true, woken: () => [] },
  )("ch:3");
  assert.deepEqual(freshOutcome, { status: "fresh_fallback" });
  assert.deepEqual(calls, ["live:ch:3", "wake:ch:3", "fresh:ch:3"]);

  calls.length = 0;
  const directFail = await makeRunner(
    () => ({ status: "socket_absent", receiptVerified: true }),
    { allowFreshFallback: false, woken: () => [] },
  )("ch:4");
  assert.deepEqual(directFail, { status: "delivery_failed" });
  assert.deepEqual(calls, ["live:ch:4", "wake:ch:4"]);
});

test("createDocumentWorkDispatcher persists inbox before fanout and passes liveDeliveredIds to resting wake", async () => {
  const order = [];
  const dispatch = createDocumentWorkDispatcher({
    persistInbox: async () => {
      order.push("inbox");
    },
    deliverLive: async () => {
      order.push("live");
      return ["ch:1"];
    },
    wakeResting: async (_event, _plan, liveIds) => {
      order.push(`resting:exclude=${liveIds.join(",")}`);
      return ["ch:2"];
    },
    notifyHumans: async () => {
      order.push("humans");
    },
  });

  const result = await dispatch({
    surface: "channel_comment",
    actorKind: "user",
    hasBroadcast: false,
    hasExactTarget: false,
    hasNewSummon: false,
  });
  assert.deepEqual(order, ["inbox", "live", "resting:exclude=ch:1", "humans"]);
  assert.equal(result.inboxPersisted, true);
  assert.equal(result.humansNotified, true);
  assert.deepEqual(result.liveDeliveredIds, ["ch:1"]);
  assert.deepEqual(result.restingWokenIds, ["ch:2"]);
});
