import assert from "node:assert/strict";
import test from "node:test";
import {
  chunkCutoverBackfillBlocks,
  confirmChannelDocumentCutoverInTx,
  PostgresRuntimeRepository,
} from "../dist/index.js";
import {
  originLostError,
  placedSingleReadRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

function runtimeRouteRows(text) {
  if (text.includes("channel_space_directory")) {
    return [{
      channel_id: "channel-1",
      space_id: "space-1",
      shard_id: "shard-0",
      placement_epoch: 1,
      entity_version: 1,
    }];
  }
  if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) {
    return [{
      space_id: "space-1",
      shard_id: "shard-0",
      placement_epoch: 1,
      state: "active",
      target_shard_id: null,
      plan_class: "single",
    }];
  }
  return undefined;
}

test("XMATRIX-HUB-J5: getChannelAgentRebornTarget executes as lock-free single_read and replays 08006", async () => {
  const { database, pools } = wireRecoveryDatabase(
    "reborn_target",
    [undefined, undefined, originLostError()],
    {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("FROM data.instances i") ? "reborn_target" : "other"),
    rowsForQuery: (text) => {
      const routed = runtimeRouteRows(text);
      if (routed) return routed;
      if (!text.includes("FROM data.instances i")) return [];
      return placedSingleReadRow({
        __runtime_authorized: true,
        instance_id: "inst-1",
        instance_status: "online",
        channel_instance_id: 20,
        run_id: "run-20",
        owner_user_id: "user-1",
        workspace_machine_id: "machine-1",
        workspace_canonical_cwd: "/srv/repo",
        metadata_json: {},
        run_status: "running",
        agent_name: "codex",
        harness: "codex",
        launch_request_json: null,
        launch_prompt: null,
      });
    },
  });

  const repo = new PostgresRuntimeRepository(database, "shard-0");
  const result = await repo.getChannelAgentRebornTarget({
    requestId: "req-j5",
    channelId: "channel-1",
    agentName: "codex",
    channelInstanceId: 20,
    actorUserId: "user-1",
  });

  assert.equal(result.target.instanceId, "inst-1");
  assert.equal(result.target.channelInstanceId, 20);
  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never opens a transaction");
  assert.ok(allQueries.every((sql) => !/FOR UPDATE/u.test(sql)), "never takes FOR UPDATE");
  assert.ok(
    allQueries.every((sql) => !/FROM data\.channels[\s\S]*?LIMIT 1\s+FOR (UPDATE|SHARE)/u.test(sql)),
    "never locks data.channels",
  );
  assert.equal(
    allQueries.filter((sql) => sql.includes("FROM data.instances i")).length,
    2,
    "replayed once after 08006",
  );
});

test("getChannelAgentRebornTarget enforces unauthorized 404, missing 404, and ambiguous 409 in single_read", async () => {
  const runTarget = async (rows) => {
    const { database } = wireRecoveryDatabase("none", [], {
      shardId: "shard-0",
      rowsForQuery: (text) => runtimeRouteRows(text) ?? rows.flatMap((row) => placedSingleReadRow(row)),
    });
    return new PostgresRuntimeRepository(database, "shard-0").getChannelAgentRebornTarget({
      requestId: "req-auth",
      channelId: "channel-1",
      agentName: "codex",
      channelInstanceId: 1,
      actorUserId: "user-1",
    });
  };

  await assert.rejects(
    () => runTarget([{ __runtime_authorized: false, instance_id: null }]),
    (err) => err.code === "channel_not_found" && err.status === 404,
  );
  await assert.rejects(
    () => runTarget([{ __runtime_authorized: true, instance_id: null }]),
    (err) => err.code === "instance_not_found" && err.status === 404,
  );
  await assert.rejects(
    () => runTarget([
      { __runtime_authorized: true, instance_id: "inst-1" },
      { __runtime_authorized: true, instance_id: "inst-2" },
    ]),
    (err) => err.code === "ambiguous_agent_name" && err.status === 409,
  );
});

test("listChannelAgentKillTargets and birthplace reads run lock-free as single_read and replay 08006", async () => {
  const { database, pools } = wireRecoveryDatabase("kill_targets", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("machine_owner_user_id") ? "kill_targets" : "other"),
    rowsForQuery: (text) => {
      const routed = runtimeRouteRows(text);
      if (routed) return routed;
      if (text.includes("machine_owner_user_id")) {
        return placedSingleReadRow({ __runtime_authorized: true, instance_id: null });
      }
      if (text.includes("FROM data.instances i")) {
        return placedSingleReadRow({
          instance_id: "inst-1",
          channel_instance_id: 1,
          source_message_id: "msg-1",
          selection_index: 0,
          agent_name: "codex",
        });
      }
      return [];
    },
  });

  const repo = new PostgresRuntimeRepository(database, "shard-0");
  const killTargets = await repo.listChannelAgentKillTargets({
    requestId: "req-kill",
    channelId: "channel-1",
    actorUserId: "user-1",
  });
  assert.deepEqual(killTargets, { targets: [], cursor: null });

  const birthplace = await repo.findInstanceBirthplace({
    requestId: "req-birth",
    channelId: "channel-1",
    instanceId: "inst-1",
  });
  assert.equal(birthplace?.sourceMessageId, "msg-1");

  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.ok(allQueries.every((sql) => !/FOR UPDATE/u.test(sql)));
  assert.ok(allQueries.every((sql) => !/FROM data\.channels[\s\S]*?LIMIT 1\s+FOR (UPDATE|SHARE)/u.test(sql)));
});

test("XMATRIX-HUB-J6: chunkCutoverBackfillBlocks bounds both row count and UTF-8 JSONB payload size", () => {
  const manySmall = Array.from({ length: 250 }, (_, idx) => ({ blockId: `b-${idx}`, body: "x" }));
  const rowChunks = chunkCutoverBackfillBlocks(manySmall);
  assert.deepEqual(rowChunks.map((c) => c.length), [100, 100, 50]);

  const largeBodies = Array.from({ length: 5 }, (_, idx) => ({
    blockId: `big-${idx}`,
    body: "a".repeat(120 * 1024),
  }));
  const byteChunks = chunkCutoverBackfillBlocks(largeBodies);
  assert.equal(byteChunks.length, 3);
  assert.deepEqual(byteChunks.map((c) => c.length), [2, 2, 1]);

  const oversized = [{ blockId: "huge", body: "z".repeat(400 * 1024) }];
  assert.equal(chunkCutoverBackfillBlocks(oversized).length, 1);
});

test("XMATRIX-HUB-J6: confirmChannelDocumentCutoverInTx reconciles confirmed vs rolled-back COMMIT", async () => {
  const confirmWith = async (row) => {
    const { database } = wireRecoveryDatabase("none", [], {
      shardId: "shard-0",
      rowsForQuery: () => (row ? placedSingleReadRow(row) : []),
    });
    return database.transaction(
      {
        requestId: "req-confirm",
        operation: "document.storage.cutover.reconcile",
        statement: "single_read",
        placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
      },
      (tx) => confirmChannelDocumentCutoverInTx(tx, {
        spaceId: "space-1",
        channelId: "channel-1",
        expectedXmin: "999",
        expectedRevision: 7,
      }),
    );
  };

  assert.deepEqual(
    await confirmWith({ storage_mode: "document", content_revision: 7, cutover_revision: 7, current_xmin: "999" }),
    { state: "confirmed", contentRevision: 7 },
  );
  assert.deepEqual(
    await confirmWith({ storage_mode: "hybrid", content_revision: 7, cutover_revision: null, current_xmin: "111" }),
    { state: "rolled_back" },
  );
});
