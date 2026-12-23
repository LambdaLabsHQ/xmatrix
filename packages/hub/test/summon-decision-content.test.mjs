import assert from "node:assert/strict";
import test from "node:test";
import { firstMessageSummonId, MessageAuthorityError } from "@xmatrix/db";

import { evaluateRoutingChoices, RoutingEvidenceUnavailable } from "../src/agent-routing-evaluation.ts";
import { reconcileFirstMessageSummons } from "../src/first-message-summon-reconcile.ts";
import { channelAttentionUpdatedEvent, channelMemberReadEvent } from "../src/product-channel-read-fanout.ts";
import { containsRawSayMarker } from "../src/raw-say-marker.ts";
import { cleanupSummonDecisions } from "../src/summon-decision-cleanup.ts";
import { SummonDecisionClock } from "../src/summon-decision-clock.ts";
import {
  summonDecisionEvaluator,
  withDecisionClock,
  withSummonDecisionContent,
} from "../src/summon-decision-content.ts";

const REQUEST = {
  state: { message: "original  message", privateDirectory: "/private/project" },
  questions: { environment: { type: "choice", instructions: "Select one.", criteria: { candidate_0: "Only environment" } } },
};
const VALID = { answers: { environment: { choice: "candidate_0", probabilities: { candidate_0: 1 } } } };

function contentFixture(evaluate, { failStorage = false, failIntentOnce = false, failCommitOnce = false } = {}) {
  const blobs = [], refs = [], order = [], intents = [], commits = [];
  const content = {
    async createIntent(input) {
      order.push("intent"); intents.push(input);
      if (failStorage || (failIntentOnce && intents.length === 1)) throw new Error("storage unavailable");
      return input;
    },
    async commitRef(input) {
      order.push("commit"); commits.push(input);
      if (failCommitOnce && commits.length === 1) throw new Error("storage unavailable");
      refs.push(input); return input;
    },
  };
  const bucket = {
    head: async () => null,
    async put(key, body, options) {
      const bytes = await new Response(body).arrayBuffer();
      blobs.push({ key, payload: JSON.parse(new TextDecoder().decode(bytes)) });
      order.push("upload");
      return { size: bytes.byteLength, etag: "verified", checksums: { sha256: await crypto.subtle.digest("SHA-256", bytes) }, customMetadata: options.customMetadata };
    },
  };
  return {
    blobs, refs, order, intents, commits,
    evaluate: withSummonDecisionContent({
      evaluate: async (...args) => (order.push("model"), evaluate(...args)),
      content, bucket, actorUserId: "user", channelId: "channel", sourceMessageId: "source", invocationId: "summon-one",
    }),
  };
}

test("summon decision content commits input before model call, redacts errors, retries transient evidence, and isolates DB sessions", async () => {
  // 1. Happy path ordering & digest.
  const ok = contentFixture(async (inp) => (assert.deepEqual(inp, REQUEST), VALID));
  const answers = await evaluateRoutingChoices(REQUEST, ok.evaluate);
  assert.deepEqual(ok.order, ["intent", "upload", "commit", "model", "intent", "upload", "commit"]);
  assert.deepEqual([ok.blobs[0].payload.input, ok.blobs[1].payload.answers], [REQUEST, answers]);
  assert.match(ok.blobs[0].payload.inputDigest, /^[a-f0-9]{64}$/u);
  assert.ok(ok.blobs.every((b) => b.key.startsWith("restricted/")));

  // 2. Provider error, invalid answer, timeout, transient retry.
  for (const [fn, reason] of [
    [async () => { throw new Error("private provider response"); }, "provider_error"],
    [async () => ({ answers: { environment: { choice: "private provider response" } } }), "invalid_answer"],
  ]) {
    const f = contentFixture(fn);
    await assert.rejects(evaluateRoutingChoices(REQUEST, f.evaluate));
    assert.equal(f.blobs[1].payload.reason, reason);
    assert.doesNotMatch(JSON.stringify(f.blobs), /private provider response/u);
  }
  let calls = 0;
  const rec = contentFixture(async () => (++calls === 1 ? Promise.reject(Object.assign(new Error("private transient"), { code: "jev_evaluation_failed" })) : VALID));
  assert.deepEqual(await evaluateRoutingChoices(REQUEST, rec.evaluate), VALID.answers);
  assert.equal(calls, 2);

  const timeoutF = contentFixture(async () => new Promise(() => {}));
  await assert.rejects(evaluateRoutingChoices(REQUEST, timeoutF.evaluate, { budgetMs: 5 }));
  assert.deepEqual([timeoutF.blobs[1].payload.reason, timeoutF.blobs[1].payload.code], ["timeout", "jev_aborted"]);

  // 3. Input storage failure prevents model call; transient intent/commit failure retries idempotently.
  const noStore = contentFixture(async () => VALID, { failStorage: true });
  await assert.rejects(evaluateRoutingChoices(REQUEST, noStore.evaluate), (e) => e instanceof RoutingEvidenceUnavailable && e.phase === "started" && e.stage === "intent");
  assert.deepEqual(noStore.order, ["intent", "intent"]);

  const transient = contentFixture(async () => VALID, { failIntentOnce: true, failCommitOnce: true });
  await evaluateRoutingChoices(REQUEST, transient.evaluate);
  assert.deepEqual(transient.intents[0], transient.intents[1]);
  assert.equal(transient.order.filter((s) => s === "model").length, 1);

  // 4. Succeeded/failed outcome storage failures & clock resolve/arm/non-blocking rearm.
  for (const outcome of ["succeeded", "failed"]) {
    const ev = Object.assign(async () => (outcome === "failed" ? Promise.reject(new Error("private")) : VALID), {
      recordDecision: async (e) => { if (e.status !== "started") throw new Error("private storage"); },
    });
    await assert.rejects(evaluateRoutingChoices(REQUEST, ev), (e) => e instanceof RoutingEvidenceUnavailable && e.phase === outcome && !/private/u.test(String(e)));
  }
  for (const [failing, stage] of [["resolve", "clock_resolve"], ["arm", "clock_arm"]]) {
    const recClock = withDecisionClock(async () => {}, async () => {
      if (failing === "resolve") throw new Error("private");
      return { arm: async () => { if (failing === "arm") throw new Error("private"); } };
    });
    await assert.rejects(evaluateRoutingChoices(REQUEST, Object.assign(async () => VALID, { recordDecision: recClock })), (e) => e instanceof RoutingEvidenceUnavailable && e.stage === stage);
  }
  let arms = 0, releaseRearm;
  const rearmed = new Promise((r) => { releaseRearm = r; });
  const nonBlock = Object.assign(async () => (assert.equal(arms, 2), releaseRearm(), VALID), {
    recordDecision: withDecisionClock(async () => {}, async () => ({ arm: async () => { if (++arms === 2) await rearmed; } })),
  });
  assert.equal((await evaluateRoutingChoices(REQUEST, nonBlock)).environment.choice, "candidate_0");
  assert.equal(arms, 4);

  // 5. Short-lived DB sessions per recordDecision (not held during model call).
  let opens = 0, closes = 0, active = 0, lastIntent = {}, lastObject = {};
  const createSessionDb = () => {
    const db = {
      cacheMode: "disabled",
      openSession() { opens += 1; active += 1; return { ...db, close: async () => { active -= 1; closes += 1; } }; },
      async transaction(_c, work) {
        return work({
          async query(q) {
            if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel", space_id: "space", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
            if (q.name === "space_placement_resolve_v1") return [{ space_id: "space", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "shared" }];
            if (q.name?.startsWith("channel_capability_content_")) return [{ channel_id: "channel", space_id: "space", mode: "open", archived_at: null, space_role: "member" }];
            if (q.name === "content_intent_insert_v1") lastIntent = { scope_id: q.values[2], checksum: q.values[3], object_key: q.values[4], encoded_bytes: q.values[5], expires_at: new Date(Date.now() + 60_000) };
            if (q.name === "content_commit_batch_v1") return [{ commit_sequence: 1, updated_at: new Date("2026-08-30T00:00:00.000Z") }];
            if (q.name === "content_ref_intent_lock_v1") return [{ status: "pending", version: 1, ...lastIntent }];
            if (q.name === "content_object_insert_v1") lastObject = { object_kind: "xmatrix.blob.v1", storage_key: q.values[2], checksum: q.values[3], byte_length: q.values[4], direct_child_count: 0 };
            if (q.name === "content_object_lock_v1") return [lastObject];
            if (q.name === "content_ref_insert_v1") return [{ ref_id: q.values[2] }];
            if (q.name?.includes("placement_fence")) return [{ space_id: "space", shard_id: "shard-0", placement_epoch: 1 }];
            return [];
          },
        });
      },
    };
    return db;
  };
  const evalSess = summonDecisionEvaluator(
    { RELAY_PAYLOAD_BUCKET: { head: async () => null, put: async (_k, b, o) => { const bytes = await new Response(b).arrayBuffer(); return { size: bytes.byteLength, etag: "v", checksums: { sha256: await crypto.subtle.digest("SHA-256", bytes) }, customMetadata: o.customMetadata }; } }, RELAY_POSTGRES_SHARD_ID: "shard-0", RELAY_SUMMON_DECISION_CLOCK: { idFromName: (id) => id, get: () => ({ arm: async () => {} }) } },
    { evaluate: async () => (assert.deepEqual([active, opens, closes], [0, 1, 1]), VALID), actorUserId: "u", channelId: "channel", sourceMessageId: "s", invocationId: "i", spaceId: "space" },
    { createDatabase: createSessionDb },
  );
  assert.equal((await evaluateRoutingChoices(REQUEST, evalSess)).environment.choice, "candidate_0");
  assert.deepEqual([opens, closes, active], [2, 2, 0]);
});

test("SummonDecisionClock and cleanupSummonDecisions enforce scoping, recovery, leases, and timeouts", async () => {
  const clockFix = (maintain) => {
    let stored, alarm = null;
    const storage = { get: async () => stored, put: async (_k, v) => { stored = v; }, getAlarm: async () => alarm, setAlarm: async (a) => { alarm = a; }, deleteAlarm: async () => { alarm = null; } };
    return { clock: new SummonDecisionClock(storage, maintain, () => 1_000), alarm: () => alarm };
  };
  const c1 = clockFix(async () => 1_000_000);
  await c1.clock.arm("space");
  await assert.rejects(c1.clock.arm("other"));
  assert.equal(c1.alarm(), 61_000);
  await c1.clock.alarm();
  assert.equal(c1.alarm(), 1_000_000);

  const cFail = clockFix(async () => { throw new Error("down"); });
  await cFail.clock.arm("space");
  await assert.rejects(cFail.clock.alarm());
  assert.equal(cFail.alarm(), 301_000);

  let finish, started;
  const pending = new Promise((r) => { finish = r; }), entered = new Promise((r) => { started = r; });
  const cRace = clockFix(async () => (started(), await pending, null));
  await cRace.clock.arm("space");
  const run = cRace.clock.alarm();
  await entered;
  await cRace.clock.arm("space");
  finish();
  await run;
  assert.equal(cRace.alarm(), 61_000);

  // Cleanup leases, failure isolation, claim errors, and delete timeout.
  const deleted = [], completed = [];
  const res = await cleanupSummonDecisions({
    spaceId: "space",
    content: {
      retireDecisionUploads: async () => 0,
      expireDecisionRefs: async () => ({ expired: 4 }),
      dueDecisionObjects: async () => ["retained", "failure", "success"],
      claimDecisionObject: async ({ objectKey }) => objectKey === "retained" ? null : { objectKey, objectId: objectKey, version: 2 },
      completeDecisionObject: async (i) => (completed.push(i.objectId), true),
    },
    bucket: { delete: async (k) => { deleted.push(k); if (k === "failure") throw new Error("down"); } },
  });
  assert.deepEqual([deleted, completed, res], [["failure", "success"], ["success"], { retiredUploads: 0, expired: 4, deleted: 1, deferred: 2 }]);
  await assert.rejects(cleanupSummonDecisions({
    spaceId: "space",
    content: { retireDecisionUploads: async () => 0, expireDecisionRefs: async () => ({ expired: 0 }), dueDecisionObjects: async () => ["k"], claimDecisionObject: async () => { throw new Error("down"); }, completeDecisionObject: async () => assert.fail("no") },
    bucket: { delete: async () => assert.fail("no") },
  }));
  assert.deepEqual(await cleanupSummonDecisions({
    spaceId: "space", deleteTimeoutMs: 5,
    content: { retireDecisionUploads: async () => 0, expireDecisionRefs: async () => ({ expired: 0 }), dueDecisionObjects: async () => ["k"], claimDecisionObject: async () => ({ objectKey: "k", objectId: "o", version: 2 }), completeDecisionObject: async () => assert.fail("no") },
    bucket: { delete: async () => new Promise(() => {}) },
  }), { retiredUploads: 0, expired: 0, deleted: 0, deferred: 1 });
});

test("first-message summon reconciliation, fresh-ink read fanout, and raw say/doc/status marker detection", async () => {
  const shard = (due) => ({ transaction: async () => due });
  const calls = [];
  await reconcileFirstMessageSummons({}, shard([
    { messageId: "decided", authorUserId: "author", harness: "claude" },
    { messageId: "undecided", authorUserId: "author" },
    { messageId: "gone", authorUserId: "author" },
  ]), "channel", {
    exists: async () => false,
    summon: async (i) => void calls.push(["summon", i.messageId, i.harness]),
    start: async (i) => void calls.push(["start", i.messageId, i.body]),
    readBody: async (_e, i) => i.messageId === "gone" ? undefined : { body: "review status", authorKind: "user" },
  });
  assert.deepEqual(calls, [["summon", "decided", "claude"], ["start", "undecided", "review status"]]);

  const summoned = [];
  await reconcileFirstMessageSummons({}, shard([{ messageId: "refused", authorUserId: "a", harness: "codex" }, { messageId: "next", authorUserId: "a", harness: "claude" }]), "channel", {
    exists: async () => false,
    summon: async (i) => { if (i.messageId === "refused") throw new Error("down"); summoned.push(i.messageId); },
    start: async () => assert.fail("no"), readBody: async () => assert.fail("no"),
  });
  assert.deepEqual(summoned, ["next"]);

  const declCalls = [];
  await reconcileFirstMessageSummons({}, shard([{ messageId: "m-1", authorUserId: "author", harness: "codex" }]), "channel", {
    exists: async (_e, i) => (assert.equal(i.messageId, firstMessageSummonId("m-1")), true),
    readSummon: async () => ({ body: "@codex model:fast", entityVersion: 1 }),
    summon: async (i) => void declCalls.push(i.declaration),
  });
  assert.deepEqual(declCalls, ["@codex model:fast"]);

  for (const code of ["edited", "message_not_found", "message_recalled", "message_deleted", "channel_read_forbidden", "unavailable"]) {
    const blocked = [];
    await reconcileFirstMessageSummons({}, shard([{ messageId: "m-1", authorUserId: "a", harness: "codex" }]), "channel", {
      exists: async () => true,
      readSummon: async () => code === "edited" ? { entityVersion: 2, body: "@other" } : Promise.reject(new MessageAuthorityError(code, 409, "blocked")),
      summon: async (i) => void blocked.push(i),
    });
    assert.deepEqual(blocked, []);
  }

  // Fresh-ink read fanout & raw marker detection.
  const freshInkReadState = { seenAt: "2026-12-10T18:10:00.000Z", readAt: "2026-12-10T18:11:00.000Z", seenBlocks: { "m-4": "2026-12-10T18:12:00.000Z" } };
  assert.deepEqual(channelAttentionUpdatedEvent({ actorUserId: "u1", channelId: "ch-1", readSequence: 12, freshInkReadState }).metadata?.freshInkReadState, freshInkReadState);
  assert.equal(channelMemberReadEvent({ actorUserId: "u1", subjectId: "user:u1", channelId: "ch-1", readSequence: 12 }).metadata?.freshInkReadState, undefined);

  for (const leaked of [
    "⟦say⟧hello⟦/say⟧",
    "⟦say reply:m-1 final⟧done⟦/say⟧",
    "⟦doc edit:#1 final⟧updated⟦/doc⟧",
    "⟦doc agent stop:@claude:1⟧⟦/doc⟧",
    "⟦status⟧running⟦/status⟧",
    "Summary.\n\n⟦doc ask @Daniel header:\"这笔 $8 是哪张卡付的\"⟧请回复付款卡后 4 位。",
    "⟦doc confirm @Daniel header:\"提交退款申请吗\"⟧继续？",
    "⟦doc choose @Daniel header:\"接下来怎么走\"⟧\n你选一个：",
    "⟦doc after:#61 final⟧orphaned opener",
  ]) {
    assert.equal(containsRawSayMarker(leaked), true, leaked);
  }
  for (const safe of [
    "Write `⟦say⟧ hello ⟦/say⟧`.",
    "Use ``⟦say reply:m-1⟧ ok ⟦/say⟧``.",
    "Explain `⟦doc ask @Daniel header:\"x\"⟧` in code.",
    "```text\n⟦doc append⟧hi⟦/doc⟧\n```",
    "```md\n⟦doc ask @Daniel header:\"x\"⟧question\n```",
    "~~~md\n⟦status⟧wait⟦/status⟧\n~~~",
    "Never emit bare ⟦doc⟧ or ⟦doc <target> …⟧.",
    "Plain text",
  ]) {
    assert.equal(containsRawSayMarker(safe), false, safe);
  }
});
