import assert from "node:assert/strict";
import test from "node:test";
import { ControlError } from "@xmatrix/db";
import {
  MAX_SUMMON_DISPATCH_ATTEMPTS,
  reconcileMessageSummonDispatches,
  reconcileMessageSummonsAfterAppend,
  reconcileMessageSummonsAfterEdit,
} from "../src/message-summon-reconcile.ts";

function makeSummon(overrides = {}) {
  return {
    summonId: "summon:1",
    spaceId: "space-1",
    channelId: "ch-1",
    messageId: "msg-1",
    selectionIndex: 0,
    summonText: "@machine:Laptop",
    normalizedSummon: "@machine:laptop",
    actorUserId: "user-1",
    sourceRevision: 1,
    sourceBodyHash: "a".repeat(64),
    state: "pending",
    attempt: 1,
    nextAttemptAt: "2026-12-24T23:00:00.000Z",
    createdAt: "2026-12-24T23:00:00.000Z",
    updatedAt: "2026-12-24T23:00:00.000Z",
    ...overrides,
  };
}

function makePorts(overrides = {}) {
  const settled = [];
  const rescheduled = [];
  const publishedRejections = [];
  const notices = [];
  const wakes = [];
  const dispatchCalls = [];
  const ports = {
    async claimDue() { return []; },
    async readOne() { return null; },
    async settle(_db, input) { settled.push(input); },
    async reschedule(_db, input) { rescheduled.push(input); },
    async countForMessage() { return { total: 1, active: 1, pending: 0 }; },
    async readLatestMessage() { return { body: "@machine:Laptop 去操作拿到吧", entityVersion: 1 }; },
    async dispatchSummon(input) {
      dispatchCalls.push(input);
      return { selectionCount: 1, prepared: [{ launchId: "launch-1" }], reused: [], rejected: [] };
    },
    async publishRejections(input, rejected) { publishedRejections.push({ input, rejected }); },
    async publishNotice(input) { notices.push(input); },
    async wakeCoordinator(_env, channelId, work) { wakes.push({ channelId, work }); },
    ...overrides,
  };
  return { ports, settled, rescheduled, publishedRejections, notices, wakes, dispatchCalls };
}

test("reconcileMessageSummonDispatches settles prepared, reused, and non-stale rejected summons", async () => {
  // 1. Prepared
  const p1 = makePorts({
    async claimDue() { return [makeSummon()]; },
  });
  const r1 = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1" }, p1.ports);
  assert.deepEqual(r1, { claimedCount: 1, settledCount: 1, rejected: [], pendingRemain: false });
  assert.deepEqual(p1.settled, [{ summonId: "summon:1", state: "settled", outcome: "prepared" }]);
  assert.equal(p1.dispatchCalls[0].selectionIndex, 0);
  assert.equal(p1.dispatchCalls[0].sourceRevision, 1);
  assert.equal(p1.wakes.length, 0);

  // 2. Reused
  const p2 = makePorts({
    async claimDue() { return [makeSummon({ summonId: "summon:reuse" })]; },
    async dispatchSummon() {
      return { selectionCount: 1, prepared: [], reused: [{ selectionIndex: 0, instanceId: "ch-1:1", mode: "live" }], rejected: [] };
    },
  });
  const r2 = await reconcileMessageSummonDispatches({}, {}, "ch-1", {}, p2.ports);
  assert.equal(r2.settledCount, 1);
  assert.deepEqual(p2.settled, [{ summonId: "summon:reuse", state: "settled", outcome: "reused" }]);

  // 3. Rejected on coordinator pass publishes rejection notice and settles rejected.
  const p3 = makePorts({
    async claimDue() { return [makeSummon({ summonId: "summon:rej" })]; },
    async dispatchSummon() {
      return {
        selectionCount: 1,
        prepared: [],
        reused: [],
        rejected: [{ code: "registration_daemon_offline", sourceMention: "@machine:Laptop", selectionIndex: 0 }],
      };
    },
  });
  const r3 = await reconcileMessageSummonDispatches({}, {}, "ch-1", {}, p3.ports);
  assert.equal(r3.settledCount, 1);
  assert.equal(p3.publishedRejections.length, 1);
  assert.deepEqual(p3.settled, [{
    summonId: "summon:rej",
    state: "settled",
    outcome: "rejected",
    lastErrorCode: "registration_daemon_offline",
  }]);
});

test("live-typing edit shifting selection_index during Jev retries at exact new aligned index", async () => {
  let attempt = 0;
  const p = makePorts({
    async claimDue() { return [makeSummon({ selectionIndex: 0, sourceRevision: 1 })]; },
    async readLatestMessage() {
      return attempt === 0
        ? { body: "@machine:Laptop", entityVersion: 1 }
        : { body: "@codex 先看下，然后 @machine:Laptop 去操作拿到吧", entityVersion: 2 };
    },
    async readOne() {
      return makeSummon({ selectionIndex: 1, sourceRevision: 2, state: "pending" });
    },
    async dispatchSummon(input) {
      attempt += 1;
      if (attempt === 1) {
        throw new ControlError("invocation_selection_stale", 409, "Invocation source has changed");
      }
      assert.equal(input.selectionIndex, 1);
      assert.equal(input.sourceRevision, 2);
      assert.equal(input.body, "@codex 先看下，然后 @machine:Laptop 去操作拿到吧");
      return { selectionCount: 2, prepared: [{ launchId: "launch-v2" }], reused: [], rejected: [] };
    },
  });

  const res = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1" }, p.ports);
  assert.equal(attempt, 2);
  assert.deepEqual(res, { claimedCount: 1, settledCount: 1, rejected: [], pendingRemain: false });
  assert.deepEqual(p.settled, [{ summonId: "summon:1", state: "settled", outcome: "prepared" }]);
  assert.equal(p.rescheduled.length, 0);
});

test("summon removed or message tombstoned mid-flight stops silently without launching", async () => {
  // 1. Summon removed by edit -> readOne returns aborted -> zero launch, zero error, zero reschedule.
  const pRemoved = makePorts({
    async claimDue() { return [makeSummon()]; },
    async dispatchSummon() {
      throw new ControlError("registration_source_changed", 409, "Source changed");
    },
    async readOne() {
      return makeSummon({ state: "aborted", outcome: "removed", sourceRevision: 2 });
    },
  });
  const rRemoved = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1" }, pRemoved.ports);
  assert.deepEqual(rRemoved, { claimedCount: 1, settledCount: 0, rejected: [], pendingRemain: false });
  assert.equal(pRemoved.settled.length, 0);
  assert.equal(pRemoved.rescheduled.length, 0);
  assert.equal(pRemoved.notices.length, 0);

  // 2. Message tombstoned -> readLatestMessage returns null -> settled as aborted(message_tombstoned).
  const pDeleted = makePorts({
    async claimDue() { return [makeSummon()]; },
    async readLatestMessage() { return null; },
    async readOne() { return makeSummon({ state: "pending" }); },
  });
  const rDeleted = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1" }, pDeleted.ports);
  assert.equal(rDeleted.settledCount, 1);
  assert.deepEqual(pDeleted.settled, [{
    summonId: "summon:1",
    state: "aborted",
    outcome: "message_tombstoned",
    lastErrorCode: "message_unavailable",
  }]);
  assert.equal(pDeleted.dispatchCalls.length, 0);
});

test("continuous edits beyond fast retries reschedule and hand off to Channel Launch Coordinator", async () => {
  let dispatches = 0;
  const p = makePorts({
    async claimDue() { return [makeSummon({ sourceRevision: 1 })]; },
    async readLatestMessage() { return { body: `@machine:Laptop v${dispatches + 1}`, entityVersion: dispatches + 1 }; },
    async readOne() { return makeSummon({ sourceRevision: dispatches + 1, state: "pending" }); },
    async dispatchSummon() {
      dispatches += 1;
      return {
        selectionCount: 1,
        prepared: [],
        reused: [],
        rejected: [{ code: "registration_source_changed", sourceMention: "@machine:Laptop", selectionIndex: 0 }],
      };
    },
  });

  const res = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1", maxFastStaleRetries: 2 }, p.ports);
  assert.equal(dispatches, 3); // initial + 2 fast retries
  assert.equal(res.pendingRemain, true);
  assert.deepEqual(p.rescheduled, [{ summonId: "summon:1", delayMs: 500, lastErrorCode: "registration_source_changed" }]);
  assert.deepEqual(p.wakes, [{ channelId: "ch-1", work: ["messageSummon"] }]);
});

test("transient failures back off to coordinator and settle with unconfirmed notice at MAX_SUMMON_DISPATCH_ATTEMPTS", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});

  // Attempt 1 -> reschedules at 1000ms and wakes coordinator.
  const p1 = makePorts({
    async claimDue() { return [makeSummon({ attempt: 1 })]; },
    async dispatchSummon() { throw new Error("upstream 503"); },
  });
  const r1 = await reconcileMessageSummonDispatches({}, {}, "ch-1", { messageId: "msg-1" }, p1.ports);
  assert.equal(r1.pendingRemain, true);
  assert.deepEqual(p1.rescheduled, [{ summonId: "summon:1", delayMs: 1000, lastErrorCode: "Error" }]);
  assert.deepEqual(p1.wakes, [{ channelId: "ch-1", work: ["messageSummon"] }]);
  assert.equal(p1.notices.length, 0);

  // Attempt MAX_SUMMON_DISPATCH_ATTEMPTS -> publishes unconfirmed notice and settles rejected.
  const pMax = makePorts({
    async claimDue() { return [makeSummon({ attempt: MAX_SUMMON_DISPATCH_ATTEMPTS })]; },
    async dispatchSummon() { throw new Error("persistent 503"); },
  });
  const rMax = await reconcileMessageSummonDispatches({}, {}, "ch-1", {}, pMax.ports);
  assert.equal(rMax.settledCount, 1);
  assert.equal(rMax.pendingRemain, false);
  assert.equal(pMax.notices.length, 1);
  assert.deepEqual(pMax.settled, [{
    summonId: "summon:1",
    state: "settled",
    outcome: "rejected",
    lastErrorCode: "Error",
  }]);
});

test("append/edit fast-path entrypoints fall back cleanly when no durable rows exist and handle already-settled rows", async () => {
  const fakeEnv = {};
  const fakeDb = {};
  // 1. Pre-migration / mocked DB (total === 0) returns null so caller falls back.
  const pEmpty = makePorts({
    async countForMessage() { return { total: 0, active: 0, pending: 0 }; },
  });
  assert.equal(await reconcileMessageSummonsAfterAppend(fakeEnv, { channelId: "ch-1", messageId: "m-legacy", senderKind: "user", database: fakeDb }, pEmpty.ports), null);
  assert.equal(await reconcileMessageSummonsAfterEdit(fakeEnv, { channelId: "ch-1", messageId: "m-legacy", database: fakeDb }, pEmpty.ports), null);

  // 2. Concurrent worker already settled all summons: append preserves active selectionCount; edit returns [] with zero claims.
  let claimed = 0;
  const pDone = makePorts({
    async countForMessage() { return { total: 2, active: 2, pending: 0 }; },
    async claimDue() { claimed += 1; return []; },
  });
  assert.deepEqual(
    await reconcileMessageSummonsAfterAppend(fakeEnv, { channelId: "ch-1", messageId: "m-done", senderKind: "user", database: fakeDb }, pDone.ports),
    { selectionCount: 2, rejected: [] },
  );
  assert.deepEqual(
    await reconcileMessageSummonsAfterEdit(fakeEnv, { channelId: "ch-1", messageId: "m-done", database: fakeDb }, pDone.ports),
    [],
  );
  assert.equal(claimed, 0);
});
