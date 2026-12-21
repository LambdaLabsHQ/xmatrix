import assert from "node:assert/strict";
import test from "node:test";
import { deliverTargetedAgentWorkMessage } from "../src/channel-messages.ts";
import {
  createDocumentWorkDispatcher,
  planDocumentWork,
  targetedLiveAttemptFromDelivery,
  withTargetedDeliveryFallback,
} from "../src/document-work-dispatch.ts";
import { cellWithAgents } from "./support/live-agent-cell.mjs";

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

test("createDocumentWorkDispatcher fails closed when persistInbox is required but omitted", async () => {
  const calls = [];
  const dispatch = createDocumentWorkDispatcher({
    deliverLive: async () => {
      calls.push("live");
      return [];
    },
    wakeResting: async () => {
      calls.push("resting");
      return [];
    },
  });
  await assert.rejects(
    () =>
      dispatch({
        surface: "channel_comment",
        actorKind: "user",
        hasBroadcast: false,
        hasExactTarget: false,
        hasNewSummon: false,
      }),
    /without a persistInbox port/,
  );
  assert.deepEqual(calls, []);
});

test("targetedLiveAttemptFromDelivery preserves unverified receipt failure without masking as socket_absent", () => {
  assert.deepEqual(
    targetedLiveAttemptFromDelivery("ch:1", { delivered: false, receiptVerified: false }),
    { status: "receipt_unverified", receiptVerified: false },
  );
  assert.deepEqual(
    targetedLiveAttemptFromDelivery("ch:1", { delivered: false, receiptVerified: true }),
    { status: "socket_absent", receiptVerified: true },
  );
  assert.deepEqual(
    targetedLiveAttemptFromDelivery("ch:1", { delivered: true, receiptVerified: true }),
    { status: "delivered_live", receiptVerified: true, instanceId: "ch:1" },
  );
});

test("deliverTargetedAgentWorkMessage verifies real Runtime receipts across live, absent, and unparsed responses", async () => {
  const baseInput = {
    channelId: "ch-1",
    messageId: "m-target-1",
    sequence: 1,
    body: "check",
    from: { kind: "user", userId: "u-1", label: "Daniel" },
    sentAt: "2026-12-21T20:00:00.000Z",
    instanceId: "ch-1:1",
    ownerUserId: "u-1",
  };
  const makeEnv = (fetcher) => ({
    RELAY_RUNTIME: {
      idFromName: (name) => name,
      get: () => ({ fetch: fetcher }),
    },
  });

  // 1. Live connected socket in real AgentInstanceRuntimeTransport -> delivered=true, receiptVerified=true
  const { cell: liveCell } = cellWithAgents("u-1", [
    { agentId: "ag-1", agentName: "antigravity", instanceId: "ch-1:1", channelInstanceId: "1" },
  ]);
  const liveReceipt = await deliverTargetedAgentWorkMessage(
    makeEnv((req) => liveCell.fetch(req)),
    baseInput,
  );
  assert.deepEqual(liveReceipt, { delivered: true, receiptVerified: true });

  // 2. Real Runtime with zero matching sockets -> matched:0, delivered:0 -> receiptVerified=true
  const { cell: emptyCell } = cellWithAgents("u-1", []);
  const absentReceipt = await deliverTargetedAgentWorkMessage(
    makeEnv((req) => emptyCell.fetch(req)),
    baseInput,
  );
  assert.deepEqual(absentReceipt, { delivered: false, receiptVerified: true });

  // 3. 5xx Runtime response rejects before any fallback can run
  await assert.rejects(
    () => deliverTargetedAgentWorkMessage(
      makeEnv(async () => new Response("internal error", { status: 500 })),
      baseInput,
    ),
    /RelayRuntime delivery failed/,
  );

  // 4. 200 unparseable JSON or non-zero matched without wokenInstanceIds -> receiptVerified=false
  for (const badResponse of [
    () => new Response("not-json", { status: 200 }),
    () => Response.json({ ok: true, agent: { matched: 1, delivered: 0 } }),
  ]) {
    const unverifiedReceipt = await deliverTargetedAgentWorkMessage(
      makeEnv(async () => badResponse()),
      baseInput,
    );
    assert.deepEqual(unverifiedReceipt, { delivered: false, receiptVerified: false });
    const sideEffects = [];
    const outcome = await withTargetedDeliveryFallback({
      allowFreshFallback: true,
      deliverLive: async (id) => targetedLiveAttemptFromDelivery(id, unverifiedReceipt),
      wakeResting: async () => {
        sideEffects.push("wake");
        return [];
      },
      onFreshFallback: async () => {
        sideEffects.push("fresh");
      },
    })("ch-1:1");
    assert.deepEqual(outcome, { status: "receipt_unverified" });
    assert.deepEqual(sideEffects, []);
  }
});
