import assert from "node:assert/strict";
import test from "node:test";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  abortPendingMessageSummonDispatchesInTx,
  alignMessageSummonDispatches,
  extractOrderedSummonSpans,
  insertMessageSummonDispatchesInTx,
  reanchorInvocationSelections,
  syncMessageSummonDispatchesOnEditInTx,
} from "../dist/index.js";
import { prepareEditInvocationTargetsJson } from "../dist/message-invocation-selections.js";

test("extractOrderedSummonSpans orders text and picker summons deterministically and skips non-operational code", () => {
  const body = "```text\n@codex inside code\n```\n@machine:Laptop 请看下，顺便 @codex model:gpt-5 也看一下";
  const spans = extractOrderedSummonSpans(body);
  assert.deepEqual(
    spans.map((s) => ({ selectionIndex: s.selectionIndex, summonText: s.summonText, normalizedSummon: s.normalizedSummon })),
    [
      { selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" },
      { selectionIndex: 1, summonText: "@codex model:gpt-5", normalizedSummon: "@codex model:gpt-5" },
    ],
  );

  // Explicit picker-bound custom display name merges in exact start order without losing text summons.
  const customBody = "先请 @AliceBot 和 @machine:Laptop 一起看";
  const start = customBody.indexOf("@AliceBot");
  const merged = extractOrderedSummonSpans(customBody, {
    schemaVersion: 1,
    sourceRevision: 1,
    sourceBodyHash: "a".repeat(64),
    selections: [{
      start,
      end: start + "@AliceBot".length,
      text: "@AliceBot",
      target: {
        kind: "registration",
        key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-1", harness: "codex" },
      },
    }],
  });
  assert.deepEqual(
    merged.map((s) => ({ selectionIndex: s.selectionIndex, summonText: s.summonText })),
    [
      { selectionIndex: 0, summonText: "@AliceBot" },
      { selectionIndex: 1, summonText: "@machine:Laptop" },
    ],
  );
});

test("alignMessageSummonDispatches preserves summon_id across live-typing edits, prepends, duplicates, and removals", () => {
  // 1. Live-typing edit adds prose around surviving pending summon: keep summon_id at index 0.
  const liveEdit = alignMessageSummonDispatches(
    [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop", state: "pending" }],
    extractOrderedSummonSpans("@machine:Laptop 去操作拿到吧"),
    { allowNewLaunches: true },
  );
  assert.deepEqual(liveEdit, {
    keep: [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" }],
    abort: [],
    insert: [],
  });

  // 2. Prepending a new summon shifts settled s-1 from index 0 -> 1 and inserts new summon at index 0.
  const prepended = alignMessageSummonDispatches(
    [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop", state: "settled" }],
    extractOrderedSummonSpans("@codex 先帮看，然后 @machine:Laptop 去操作"),
    { allowNewLaunches: true },
  );
  assert.deepEqual(prepended, {
    keep: [{ summonId: "s-1", selectionIndex: 1, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" }],
    abort: [],
    insert: [{ selectionIndex: 0, summonText: "@codex", normalizedSummon: "@codex" }],
  });

  // 3. Duplicate summon text: tie-break keeps settled row bound and inserts one new pending row at index 1.
  const duplicated = alignMessageSummonDispatches(
    [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop", state: "settled" }],
    extractOrderedSummonSpans("@machine:Laptop 第一步\n@machine:Laptop 第二步"),
    { allowNewLaunches: true },
  );
  assert.deepEqual(duplicated, {
    keep: [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" }],
    abort: [],
    insert: [{ selectionIndex: 1, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" }],
  });

  // 4. Removing a pending summon aborts it; removing a settled summon leaves it untouched (not aborted).
  const removed = alignMessageSummonDispatches(
    [
      { summonId: "s-settled", selectionIndex: 0, summonText: "@codex", normalizedSummon: "@codex", state: "settled" },
      { summonId: "s-pending", selectionIndex: 1, summonText: "@claude", normalizedSummon: "@claude", state: "pending" },
    ],
    extractOrderedSummonSpans("都不召唤了，改成纯笔记"),
    { allowNewLaunches: true },
  );
  assert.deepEqual(removed, {
    keep: [],
    abort: ["s-pending"],
    insert: [],
  });

  // 5. Replacing a pending summon with another aborts old and inserts new at index 0.
  const replaced = alignMessageSummonDispatches(
    [{ summonId: "s-old", selectionIndex: 0, summonText: "@codex", normalizedSummon: "@codex", state: "pending" }],
    extractOrderedSummonSpans("@claude 接手"),
    { allowNewLaunches: true },
  );
  assert.deepEqual(replaced, {
    keep: [],
    abort: ["s-old"],
    insert: [{ selectionIndex: 0, summonText: "@claude", normalizedSummon: "@claude" }],
  });

  // 6. When allowNewLaunches is false (e.g. non-human edit), surviving rows stay aligned and no new rows are inserted.
  const nonLaunchEdit = alignMessageSummonDispatches(
    [{ summonId: "s-1", selectionIndex: 0, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop", state: "pending" }],
    extractOrderedSummonSpans("@codex 旁注 @machine:Laptop"),
    { allowNewLaunches: false },
  );
  assert.deepEqual(nonLaunchEdit, {
    keep: [{ summonId: "s-1", selectionIndex: 1, summonText: "@machine:Laptop", normalizedSummon: "@machine:laptop" }],
    abort: [],
    insert: [],
  });
});

test("reanchorInvocationSelections and prepareEditInvocationTargetsJson preserve picker targets across live edits", async () => {
  const key = { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-1", harness: "codex" };
  const v1Body = "@codex 帮我看下";
  const v1Hash = await digestCanonicalCloneCborV1(v1Body);
  const v1Envelope = {
    schemaVersion: 1,
    sourceRevision: 1,
    sourceBodyHash: v1Hash,
    selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }],
  };

  // Prepending prose shifts UTF-16 offsets (including surrogate-pair emoji) and updates revision/hash.
  const v2Body = "😀 先看背景：@codex 帮我看下";
  const v2Hash = await digestCanonicalCloneCborV1(v2Body);
  const reanchored = reanchorInvocationSelections(v1Envelope, v2Body, {
    spaceId: "space-1",
    bodyHash: v2Hash,
    revision: 2,
  });
  assert.ok(reanchored);
  assert.equal(reanchored.sourceRevision, 2);
  assert.equal(reanchored.sourceBodyHash, v2Hash);
  assert.deepEqual(reanchored.selections, [{
    start: v2Body.indexOf("@codex"),
    end: v2Body.indexOf("@codex") + "@codex".length,
    text: "@codex",
    target: { kind: "registration", key },
  }]);

  // Moving the mention inside a code fence drops it instead of re-anchoring to non-operational text.
  const codeBody = "```\n@codex\n```";
  const codeHash = await digestCanonicalCloneCborV1(codeBody);
  assert.equal(reanchorInvocationSelections(v1Envelope, codeBody, {
    spaceId: "space-1",
    bodyHash: codeHash,
    revision: 2,
  }), undefined);

  // prepareEditInvocationTargetsJson re-anchors existing picker selections without dropping registration binding
  // and without hitting channel capability query again when launch was already authorized.
  let capQueries = 0;
  const tx = {
    async query() {
      capQueries += 1;
      return [];
    },
  };
  const updatedJson = await prepareEditInvocationTargetsJson(tx, {
    spaceId: "space-1",
    channelId: "ch-1",
    principal: { kind: "user", id: "user-1" },
    entityVersion: 2,
    bodyHash: v2Hash,
    nextBodyText: v2Body,
    launch: true,
    existingTargetsJson: {
      entityVersion: 1,
      bodyHash: v1Hash,
      targets: [],
      selections: v1Envelope,
      launch: true,
    },
  });
  assert.equal(capQueries, 0);
  assert.ok(updatedJson);
  const parsed = JSON.parse(updatedJson);
  assert.equal(parsed.launch, true);
  assert.equal(parsed.entityVersion, 2);
  assert.equal(parsed.bodyHash, v2Hash);
  assert.deepEqual(parsed.selections, reanchored);

  // If the user deletes the picker mention completely, stale v1 selections are cleared (not retained).
  const clearedBody = "不召唤了";
  const clearedHash = await digestCanonicalCloneCborV1(clearedBody);
  const clearedJson = await prepareEditInvocationTargetsJson(tx, {
    spaceId: "space-1",
    channelId: "ch-1",
    principal: { kind: "user", id: "user-1" },
    entityVersion: 3,
    bodyHash: clearedHash,
    nextBodyText: clearedBody,
    launch: true,
    existingTargetsJson: {
      entityVersion: 2,
      bodyHash: v2Hash,
      targets: [],
      selections: reanchored,
      launch: true,
    },
  });
  assert.ok(clearedJson);
  const cleared = JSON.parse(clearedJson);
  assert.equal(cleared.selections, undefined);
  assert.equal(cleared.launch, undefined);
});

test("in-tx insert, edit alignment (including pre-migration safety and birthplace suppression), and tombstone abort", async () => {
  const queries = [];
  const makeTx = (responses) => ({
    async query(q) {
      queries.push({ name: q.name, values: q.values });
      return responses[q.name] ?? [];
    },
  });

  // 1. Append insert writes 1 row for 1 summon.
  const count = await insertMessageSummonDispatchesInTx(makeTx({}), {
    spaceId: "space-1",
    channelId: "ch-1",
    messageId: "msg-1",
    actorUserId: "user-1",
    body: "@machine:Laptop",
    bodyHash: "a".repeat(64),
    now: "2026-12-24T23:00:00.000Z",
  });
  assert.equal(count, 1);
  assert.equal(queries.at(-1).name, "message_summon_dispatches_insert_batch_v1");

  // 2. Pre-migration message (0 stored rows, prior summon in previousBody) does NOT re-insert existing summon on live edit.
  queries.length = 0;
  const legacyResult = await syncMessageSummonDispatchesOnEditInTx(makeTx({
    message_summon_dispatches_lock_for_edit_v1: [],
  }), {
    spaceId: "space-1",
    channelId: "ch-1",
    messageId: "legacy-msg",
    actorUserId: "user-1",
    entityVersion: 2,
    bodyHash: "b".repeat(64),
    previousBody: "@machine:Laptop",
    nextBody: "@machine:Laptop 继续补充说明",
    allowNewLaunches: true,
    now: "2026-12-24T23:01:00.000Z",
  });
  assert.deepEqual(legacyResult, { pendingCount: 0 });
  assert.deepEqual(queries.map((q) => q.name), ["message_summon_dispatches_lock_for_edit_v1"]);

  // 3. Birthplace live instance config edit (@claude model:opus -> @claude model:sonnet) suppresses new launch insert.
  queries.length = 0;
  const birthplaceResult = await syncMessageSummonDispatchesOnEditInTx(makeTx({
    message_summon_dispatches_lock_for_edit_v1: [
      { summon_id: "summon:1", selection_index: 0, summon_text: "@claude model:opus", normalized_summon: "@claude model:opus", state: "settled" },
    ],
    message_summon_birthplace_live_v1: [
      { instance_id: "ch-1:1", channel_instance_id: 1, selection_index: 0, agent_name: "claude" },
    ],
  }), {
    spaceId: "space-1",
    channelId: "ch-1",
    messageId: "msg-bp",
    actorUserId: "user-1",
    entityVersion: 2,
    bodyHash: "c".repeat(64),
    previousBody: "@claude model:opus 查一下",
    nextBody: "@claude model:sonnet 查一下",
    allowNewLaunches: true,
    now: "2026-12-24T23:02:00.000Z",
  });
  assert.deepEqual(birthplaceResult, { pendingCount: 0 });
  assert.deepEqual(queries.map((q) => q.name), [
    "message_summon_dispatches_lock_for_edit_v1",
    "message_summon_birthplace_live_v1",
  ]);

  // 4. Tombstone aborts all pending summons for the message.
  queries.length = 0;
  await abortPendingMessageSummonDispatchesInTx(makeTx({}), {
    channelId: "ch-1",
    messageId: "msg-1",
    outcome: "message_tombstoned",
    now: "2026-12-24T23:03:00.000Z",
  });
  assert.deepEqual(queries.map((q) => q.name), ["message_summon_dispatches_abort_message_v1"]);
});
