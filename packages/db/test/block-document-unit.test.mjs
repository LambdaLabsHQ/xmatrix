import assert from "node:assert/strict";
import test from "node:test";
import { foldBlockEvaluationTraceTurns } from "@xmatrix/protocol";
import {
  DatabaseCommitUnknownError,
  listChannelDocumentCommentsInTx,
  readAuthorizedChannelDocumentCommentInTx,
  readChannelDocumentFromBlocksInTx,
  requireDocumentReadCapability,
  resolveChannelDocumentLegacyLinkInTx,
  shouldCoalesceBlockRevision,
  singleReadStatements,
} from "../dist/index.js";
import {
  mergeEvaluationTraceTurns,
  PostgresBlockEvaluationTraceRepository,
  settleEvaluationTraceTurns,
} from "../dist/block-evaluation-trace-control.js";
import { doesTransferWidenExposure } from "../dist/block-placement-control.js";
import { assertControlError } from "./unit-helpers.fixture.mjs";
import {
  originLostError,
  placedSingleReadRow,
  sampleDocumentBlockRow,
  sampleDocumentCommentListRows,
  sampleDocumentCommentRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

const placement = { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 };
const principal = { kind: "user", id: "user-1" };

// ── Block revision coalescing ─────────────────────────────────────────────────

test("shouldCoalesceBlockRevision enforces execution, 60s window, author, and kind boundaries", () => {
  const alice = { kind: "user", id: "user-alice" };
  const bob = { kind: "user", id: "user-bob" };
  const agent = { kind: "agent", id: "inst-1" };
  const latestOf = (o = {}) => ({
    revision: 2, kind: "edit", authors: [alice], sourceExecutionId: null, updatedAt: "2026-12-02T09:00:00.000Z", ...o,
  });
  const incomingOf = (o = {}) => ({
    kind: "edit", actor: alice, sourceExecutionId: null, occurredAt: "2026-12-02T09:00:05.000Z", ...o,
  });

  const cases = [
    ["same author + same sourceExecutionId across 5m", latestOf({ authors: [agent], sourceExecutionId: "exec-42" }), incomingOf({ actor: agent, sourceExecutionId: "exec-42", occurredAt: "2026-12-02T09:05:00.000Z" }), true],
    ["different sourceExecutionId within 1s", latestOf({ authors: [agent], sourceExecutionId: "exec-42" }), incomingOf({ actor: agent, sourceExecutionId: "exec-43", occurredAt: "2026-12-02T09:00:01.000Z" }), false],
    ["null sourceExecutionId vs active execution", latestOf({ authors: [agent], sourceExecutionId: "exec-42" }), incomingOf({ actor: agent, sourceExecutionId: null, occurredAt: "2026-12-02T09:00:01.000Z" }), false],
    ["exact +60s boundary", latestOf(), incomingOf({ occurredAt: "2026-12-02T09:01:00.000Z" }), true],
    ["+60.001s exceeds window", latestOf(), incomingOf({ occurredAt: "2026-12-02T09:01:00.001Z" }), false],
    ["before previous updatedAt", latestOf(), incomingOf({ occurredAt: "2026-12-02T08:59:59.999Z" }), false],
    ["different author", latestOf(), incomingOf({ actor: bob }), false],
    ...["create", "recall", "delete", "restore"].map((kind) => [`prev kind=${kind}`, latestOf({ kind }), incomingOf(), false]),
    ...["recall", "delete", "restore"].map((kind) => [`incoming kind=${kind}`, latestOf(), incomingOf({ kind }), false]),
  ];
  for (const [label, latest, incoming, expected] of cases) {
    assert.equal(shouldCoalesceBlockRevision(latest, incoming), expected, label);
  }
});

// ── Block placement exposure widening ─────────────────────────────────────────

test("doesTransferWidenExposure fails closed on restricted/open/guest/public surface transitions", () => {
  const mk = (containerId, containerKind, level, extra = {}) => ({
    containerId, containerKind, level, isRestricted: false, isPublished: false, hasGuests: false, granteeKeys: [], ...extra,
  });
  const closedChannel = mk("ch-closed", "channel", "restricted", { isRestricted: true, granteeKeys: ["user:u1"] });
  const openChannel = mk("ch-open", "channel", "open");
  const restrictedPage = mk("pg-restricted", "page", "restricted", { isRestricted: true, granteeKeys: ["user:u1"] });
  const guestPage = mk("pg-guest", "page", "guest_shared", { hasGuests: true, granteeKeys: ["guest:ext@example.com"] });
  const publicPage = mk("pg-public", "page", "public", { isPublished: true });

  const cases = [
    [closedChannel, openChannel, true],
    [closedChannel, publicPage, true],
    [closedChannel, restrictedPage, true],
    [openChannel, guestPage, true],
    [openChannel, publicPage, true],
    [guestPage, publicPage, true],
    [openChannel, closedChannel, false],
    [publicPage, openChannel, false],
    [closedChannel, { ...closedChannel, containerId: "ch-closed-2", granteeKeys: [] }, false],
    [closedChannel, { ...closedChannel, containerId: "ch-closed-2", granteeKeys: ["user:u1", "user:u2"] }, true],
  ];
  for (const [from, to, expected] of cases) {
    assert.equal(doesTransferWidenExposure(from, to).widens, expected, `${from.containerId} -> ${to.containerId}`);
  }
});

// ── Document read recovery (08006 single_read replay) ─────────────────────────

function assertSingleReadReplay(pool, matchText) {
  assert.deepEqual(pool.releases, [true, false], "dropped connection is destroyed and replaced on fresh checkout");
  assert.ok(pool.queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never emits BEGIN or COMMIT");
  if (matchText) assert.equal(pool.queries.filter((sql) => sql.includes(matchText)).length, 2, "replayed once after 08006");
}

test("XMATRIX-HUB-J4: readChannelDocumentFromBlocksInTx replays 08006 in placed single_read and handles modes", async () => {
  const { database, pools } = wireRecoveryDatabase("doc_blocks", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_documents doc") ? "doc_blocks" : "other"),
    rowsForQuery: (text) => {
      if (!text.includes("FROM data.channel_documents doc")) return [];
      const meta = {
        __doc_authorized: true, __doc_storage_mode: "document",
        __doc_content_revision: 4, __doc_cutover_revision: 2, __doc_history_head_sequence: 7,
      };
      return [
        ...placedSingleReadRow({ ...meta, ...sampleDocumentBlockRow({ block_id: "blk-2", position: "0000000000000000002", legacy_sequence: 2, body: "Second" }) }),
        ...placedSingleReadRow({ ...meta, ...sampleDocumentBlockRow({ block_id: "blk-1", position: "0000000000000000001", legacy_sequence: 1, body: "First" }) }),
      ];
    },
  });

  const result = await database.transaction(
    { requestId: "req-j4", operation: "document.blocks.read", statement: "single_read", placement },
    (tx) => readChannelDocumentFromBlocksInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, limit: 1 }),
  );
  assert.equal(result.storageMode, "document");
  assert.equal(result.contentRevision, 4);
  assert.equal(result.cutoverRevision, 2);
  assert.equal(result.historyHeadSequence, 7);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.blocks.map((b) => b.blockId), ["blk-2"]);
  assert.equal(pools.length, 1);
  assert.equal(pools[0].ended, true);
  assertSingleReadReplay(pools[0], "FROM data.channel_documents doc");

  const runWithRow = async (row) => {
    const { database: db } = wireRecoveryDatabase("none", [], { shardId: "shard-0", rowsForQuery: () => placedSingleReadRow(row) });
    return db.transaction(
      { requestId: "req-mode", operation: "document.blocks.read", statement: "single_read", placement },
      (tx) => readChannelDocumentFromBlocksInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, limit: 10 }),
    );
  };
  await assertControlError(() => runWithRow({ __doc_authorized: false, __doc_storage_mode: null, block_id: null }), {
    code: "channel_not_found", status: 404,
  });
  assert.deepEqual(await runWithRow({ __doc_authorized: true, __doc_storage_mode: "hybrid", block_id: null }), { storageMode: "hybrid" });
  assert.deepEqual(
    await runWithRow({
      __doc_authorized: true, __doc_storage_mode: "document",
      __doc_content_revision: 0, __doc_cutover_revision: 0, __doc_history_head_sequence: 0, block_id: null,
    }),
    { storageMode: "document", contentRevision: 0, cutoverRevision: 0, historyHeadSequence: 0, hasMore: false, blocks: [] },
  );
});

test("resolveChannelDocumentLegacyLinkInTx, readAuthorizedChannelDocumentCommentInTx, and listChannelDocumentCommentsInTx replay 08006", async () => {
  const link = wireRecoveryDatabase("legacy_link", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.channel_document_blocks") ? "legacy_link" : "other"),
    rowsForQuery: () => placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentBlockRow({ block_id: "blk-9", legacy_sequence: 9 }) }),
  });
  const found = await link.database.transaction(
    { requestId: "req-link", operation: "document.legacy_link.resolve", statement: "single_read", placement },
    (tx) => resolveChannelDocumentLegacyLinkInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, legacySequence: 9 }),
  );
  assert.equal(found?.blockId, "blk-9");
  assert.equal(found?.legacySequence, 9);
  assertSingleReadReplay(link.pools[0]);

  const denied = wireRecoveryDatabase("none", [], {
    shardId: "shard-0", rowsForQuery: () => placedSingleReadRow({ __doc_authorized: false, block_id: null }),
  });
  await assertControlError(
    () => denied.database.transaction(
      { requestId: "req-link-deny", operation: "document.legacy_link.resolve", statement: "single_read", placement },
      (tx) => resolveChannelDocumentLegacyLinkInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, blockId: "blk-9" }),
    ),
    { code: "channel_not_found", status: 404 },
  );

  const readCmt = wireRecoveryDatabase("comment_read", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_read" : "other"),
    rowsForQuery: () => placedSingleReadRow({ __doc_authorized: true, ...sampleDocumentCommentRow() }),
  });
  const comment = await readCmt.database.transaction(
    { requestId: "req-cmt-read", operation: "document.comment.read", statement: "single_read", placement },
    (tx) => readAuthorizedChannelDocumentCommentInTx(tx, { spaceId: "space-1", channelId: "channel-1", principal, commentId: "cmt-1" }),
  );
  assert.equal(comment?.commentId, "cmt-1");
  assertSingleReadReplay(readCmt.pools[0]);

  const listCmt = wireRecoveryDatabase("comment_list", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.document_comments") ? "comment_list" : "other"),
    rowsForQuery: sampleDocumentCommentListRows,
  });
  const session = listCmt.database.openSession();
  try {
    const tx = singleReadStatements(session, { requestId: "req-cmt-list", operation: "document.comment.list", placement });
    await requireDocumentReadCapability(tx, "space-1", "channel-1", principal);
    const listed = await listChannelDocumentCommentsInTx(tx, {
      spaceId: "space-1", channelId: "channel-1", includeResolved: false, nativeOnly: true,
    });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].commentId, "cmt-1");
  } finally {
    await session.close();
  }
  assert.equal(listCmt.pools.length, 1);
  assert.equal(listCmt.pools[0].ended, true);
  assertSingleReadReplay(listCmt.pools[0]);
});

// ── Block evaluation traces ───────────────────────────────────────────────────

function makeTurn(turnId, startedAt, endedAt, steps, inProgress) {
  return {
    turnId,
    startedAt,
    endedAt,
    durationMs: Math.max(0, Date.parse(endedAt) - Date.parse(startedAt)),
    steps,
    ...(inProgress ? { inProgress: true } : {}),
  };
}

function traceRowFromUpsertValues(values) {
  const [
    space_id, channel_id, evaluation_id, subject_block_id,
    actor_instance_id, actor_name, status, turnsJson,
    total_duration_ms, action_count, added_lines, removed_lines,
    created_at, updated_at,
  ] = values;
  return {
    space_id, channel_id, evaluation_id, subject_block_id,
    actor_instance_id, actor_name, status, turns_json: JSON.parse(turnsJson),
    total_duration_ms, action_count, added_lines, removed_lines,
    created_at, updated_at,
  };
}

test("mergeEvaluationTraceTurns and settleEvaluationTraceTurns fold multi-turn evaluations without regressing checkpoints", () => {
  const fullSteps = [
    { tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:05Z" },
    { tool: "Edit", detail: "a.ts", diff: "+a\n+b\n-c", at: "2026-12-06T10:00:15Z" },
  ];
  const t1Progress = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:00:20Z", fullSteps, true);
  const t1Regressed = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:00:10Z", fullSteps.slice(0, 1), true);
  const t1Settled = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:01:06Z", fullSteps, false);
  const t2Settled = makeTurn("turn-2", "2026-12-06T10:02:00Z", "2026-12-06T10:02:13Z", [{ tool: "Bash", detail: "pnpm test", at: "2026-12-06T10:02:04Z" }], false);

  let turns = mergeEvaluationTraceTurns([], t1Progress);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].inProgress, true);

  turns = mergeEvaluationTraceTurns(turns, t1Regressed);
  assert.equal(turns[0].steps.length, 2);

  turns = mergeEvaluationTraceTurns(turns, t1Settled);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].inProgress, undefined);

  turns = mergeEvaluationTraceTurns(turns, t1Progress);
  assert.equal(turns[0].inProgress, undefined);

  turns = mergeEvaluationTraceTurns(turns, t2Settled);
  assert.equal(turns.length, 2);
  assert.deepEqual(foldBlockEvaluationTraceTurns(turns), {
    turnCount: 2, durationMs: 79_000, actionCount: 3, addedLines: 2, removedLines: 1,
  });

  const mixed = [
    makeTurn("turn-1", "2026-12-09T21:18:00Z", "2026-12-09T21:18:10Z", [{ tool: "Read", at: "2026-12-09T21:18:05Z" }], true),
    makeTurn("turn-2", "2026-12-09T21:19:00Z", "2026-12-09T21:19:05Z", [{ tool: "Bash", at: "2026-12-09T21:19:02Z" }], false),
  ];
  const settled = settleEvaluationTraceTurns(mixed);
  assert.equal(settled.length, 2);
  assert.equal(settled[0].inProgress, undefined);
  assert.equal(settled[0].startedAt, "2026-12-09T21:18:00Z");
  assert.equal(settled[1], mixed[1]);
});

test("PostgresBlockEvaluationTraceRepository settles stale running traces on new upsert and on instance idle/disconnect", async () => {
  const rows = new Map([["eval-old", {
    space_id: "sp-1", channel_id: "ch-1", evaluation_id: "eval-old", subject_block_id: "block-1",
    actor_instance_id: "ch-1:3", actor_name: "antigravity:3", status: "running",
    turns_json: [makeTurn("t-old", "2026-12-09T21:18:00.000Z", "2026-12-09T21:18:30.000Z", [{ tool: "Read", at: "2026-12-09T21:18:10.000Z" }], true)],
    total_duration_ms: 30_000, action_count: 1, added_lines: 0, removed_lines: 0,
    created_at: "2026-12-09T21:18:00.000Z", updated_at: "2026-12-09T21:18:30.000Z",
  }]]);
  const runningFor = (actor, excludeId) => [...rows.values()].filter(
    (r) => r.actor_instance_id === actor && r.status === "running" && (excludeId === undefined || r.evaluation_id !== excludeId),
  );
  const db = {
    openSession: () => ({ transaction: (...args) => db.transaction(...args), close: async () => {} }),
    async transaction(_meta, fn) {
      return fn({
        async query(spec) {
          if (spec.name === "block_evaluation_trace_has_running_v1" || spec.name === "block_evaluation_trace_has_other_running_v1") {
            return [{ traces_authorized: true, has_running: runningFor(spec.values[4], spec.values[5]).length > 0 }];
          }
          if (spec.name.includes("capability") || spec.text.includes("authorized_channel")) return [{ authorized: true }];
          if (spec.name === "block_evaluation_trace_select_other_running_v1") return runningFor(spec.values[2], spec.values[3]);
          if (spec.name === "block_evaluation_trace_select_running_v1") return runningFor(spec.values[2]);
          if (spec.name === "block_evaluation_trace_settle_stale_v1") {
            const [, , id, turnsJson, total_duration_ms, action_count, added_lines, removed_lines] = spec.values;
            const next = { ...rows.get(id), status: "settled", turns_json: JSON.parse(turnsJson), total_duration_ms, action_count, added_lines, removed_lines };
            rows.set(id, next);
            return [next];
          }
          if (spec.name === "block_evaluation_trace_select_for_update_v1") return rows.has(spec.values[2]) ? [rows.get(spec.values[2])] : [];
          if (spec.name === "block_evaluation_trace_upsert_v1") {
            const next = traceRowFromUpsertValues(spec.values);
            rows.set(next.evaluation_id, next);
            return [next];
          }
          throw new Error(`unexpected query: ${spec.name}`);
        },
      });
    },
  };

  const repo = new PostgresBlockEvaluationTraceRepository(db);
  const upserted = await repo.upsert({
    requestId: "req-1", spaceId: "sp-1", channelId: "ch-1", evaluationId: "eval-new", subjectBlockId: "block-2",
    actorInstanceId: "ch-1:3", actorName: "antigravity:3", principal: { kind: "agent", id: "ch-1:3" },
    now: "2026-12-10T13:11:45.000Z",
    turn: { turnId: "t-new", startedAt: "2026-12-10T13:11:43.000Z", endedAt: "2026-12-10T13:11:45.000Z", steps: [{ tool: "Bash", at: "2026-12-10T13:11:44.000Z" }], inProgress: true },
  });
  assert.equal(upserted.trace.evaluationId, "eval-new");
  assert.equal(upserted.trace.status, "running");
  assert.equal(upserted.settledStale.length, 1);
  assert.equal(upserted.settledStale[0].evaluationId, "eval-old");
  assert.equal(upserted.settledStale[0].status, "settled");
  assert.equal(upserted.settledStale[0].turns[0].inProgress, undefined);
  assert.equal(upserted.settledStale[0].updatedAt, "2026-12-09T21:18:30.000Z");

  const settledOnIdle = await repo.settleRunningForInstance({
    requestId: "req-2", spaceId: "sp-1", channelId: "ch-1", actorInstanceId: "ch-1:3", principal: { kind: "agent", id: "ch-1:3" },
  });
  assert.equal(settledOnIdle.length, 1);
  assert.equal(settledOnIdle[0].evaluationId, "eval-new");
  assert.equal(settledOnIdle[0].status, "settled");
  assert.equal(settledOnIdle[0].turns[0].inProgress, undefined);
});

test("XMATRIX-HUB-G0: PostgresBlockEvaluationTraceRepository replays upsert and settle once on a fresh session after 55P03", async () => {
  for (const kind of ["upsert", "settle"]) {
    let sessionsOpened = 0;
    let sessionsClosed = 0;
    let attempts = 0;
    const db = {
      async transaction(meta, fn) {
        assert.equal(meta.statement, "single_read");
        return fn({ async query(spec) {
          assert.equal(spec.name, "block_evaluation_trace_has_running_v1");
          return [{ traces_authorized: true, has_running: true }];
        } });
      },
      openSession() {
        sessionsOpened++;
        return {
          async transaction(_meta, fn) {
            if (++attempts === 1) throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
            return fn({
              async query(spec) {
                if (spec.name.includes("capability") || spec.text.includes("authorized_channel")) return [{ authorized: true }];
                if (spec.name === "block_evaluation_trace_upsert_v1") return [traceRowFromUpsertValues(spec.values)];
                return [];
              },
            });
          },
          async close() { sessionsClosed++; },
        };
      },
    };
    const repo = new PostgresBlockEvaluationTraceRepository(db);
    if (kind === "upsert") {
      const res = await repo.upsert({
        requestId: "req-g0-upsert", spaceId: "sp-1", channelId: "ch-1", evaluationId: "eval-g0",
        actorInstanceId: "ch-1:3", actorName: "antigravity:3", principal: { kind: "agent", id: "ch-1:3" },
        now: "2026-12-11T13:39:16.000Z",
        turn: { turnId: "t-1", startedAt: "2026-12-11T13:39:14.000Z", endedAt: "2026-12-11T13:39:16.000Z", steps: [{ tool: "Read", at: "2026-12-11T13:39:15.000Z" }] },
      });
      assert.equal(res.trace.evaluationId, "eval-g0");
    } else {
      assert.deepEqual(await repo.settleRunningForInstance({
        requestId: "req-g0-settle", spaceId: "sp-1", channelId: "ch-1", actorInstanceId: "ch-1:3", principal: { kind: "agent", id: "ch-1:3" },
      }), []);
    }
    assert.equal(attempts, 2, `${kind} retries once after 55P03`);
    assert.equal(sessionsOpened, 2);
    assert.equal(sessionsClosed, 2);
  }
});

test("XMATRIX-HUB-HK: settleRunningForInstance skips write tx when idle and recovers zero-write COMMIT loss", async () => {
  const noOp = wireRecoveryDatabase("preflight", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("AS has_running") ? "preflight" : "other"),
    rowsForQuery: () => placedSingleReadRow({ traces_authorized: true, has_running: false }),
  });
  const noOpResult = await new PostgresBlockEvaluationTraceRepository(noOp.database).settleRunningForInstance({
    requestId: "req-hk-noop", spaceId: "space-1", channelId: "channel-1",
    actorInstanceId: "channel-1:3", principal: { kind: "agent", id: "channel-1:3" }, placement,
  });
  assert.deepEqual(noOpResult, []);
  const noOpQueries = noOp.pools.flatMap((p) => p.queries);
  assert.ok(noOpQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(noOpQueries.filter((sql) => sql.includes("AS has_running")).length, 2);

  let writeCommits = 0;
  const raceDb = {
    async transaction(meta, fn) {
      assert.equal(meta.statement, "single_read");
      return fn({ async query() { return [{ traces_authorized: true, has_running: true }]; } });
    },
    openSession: () => ({
      async transaction(_meta, fn) {
        await fn({
          async query(spec) {
            if (spec.name.includes("capability")) return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }];
            if (spec.name === "block_evaluation_trace_select_running_v1") return [];
            throw new Error(`unexpected query: ${spec.name}`);
          },
        });
        writeCommits++;
        throw new DatabaseCommitUnknownError("08006");
      },
      async close() {},
    }),
  };
  assert.deepEqual(
    await new PostgresBlockEvaluationTraceRepository(raceDb).settleRunningForInstance({
      requestId: "req-hk-race", spaceId: "space-1", channelId: "channel-1",
      actorInstanceId: "channel-1:3", principal: { kind: "agent", id: "channel-1:3" },
    }),
    [],
  );
  assert.equal(writeCommits, 1);
});
