import assert from "node:assert/strict";
import test from "node:test";

import {
  DatabaseCommitUnknownError,
  PostgresContentRepository,
  PostgresRegistrationRevocationRepository,
  databaseFailureEvidence,
} from "../dist/index.js";
import { ContentControlError } from "../dist/content-control.js";
import { createAuthorityDatabaseRouter } from "../dist/router.js";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import {
  activePlacementRow,
  dedicatedPlacementRow,
  publicationPlacement,
  recordingDatabase as database,
  routedEntityDirectory,
} from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { placedSingleReadRow, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const lost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
const lockTimeout = () => Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
const decisionRef = (ref_id, root_set_id) => ({
  ref_id, root_set_id, owner_kind: "summon_decision", owner_id: "message",
  checksum: "a".repeat(64), storage_key: "restricted/key", byte_length: 10, created_at: new Date(),
});
const decisionRead = (principal, options) => ({
  requestId: "read", channelId: "channel", sourceMessageId: "message", principal, ...options,
});
const futureIso = () => new Date(Date.now() + 60_000).toISOString();

test("content intents authorize, publish routes, route across shards, read via entity directory, and refuse cached DBs", async () => {
  const db = database((q) => publicationPlacement(q) ?? (
    q.name === "entity_space_route_batch_placement_fence_v1" ? [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1 }]
      : q.name === "content_authorize_user_v2" ? [{ role: "member" }]
        : q.name === "content_commit_batch_v1" ? [{ commit_sequence: 4, updated_at: new Date("2026-08-30T00:00:00.000Z") }]
          : []
  ));
  const res = await new PostgresContentRepository(db, "shard-0").createIntent({
    requestId: "request-1", commandId: "command-1", intentId: "intent-1",
    scopeId: "space:space-1", contentHash: "1".repeat(64), encodedBytes: 100,
    expiresAt: futureIso(), principal: { kind: "user", id: "user-1" },
  });
  assert.equal(res.objectKey, `objects/${"1".repeat(64)}`);
  for (const n of ["content_intent_insert_v1", "content_commit_batch_v1", "entity_space_route_publish_v1"]) {
    assert.equal(db.calls.some((c) => c.name === n), true, n);
  }
  assert.equal(db.calls.some((c) => c.name === "content_entity_route_source_v1"), false);
  const published = db.calls.find((c) => c.name === "entity_space_route_publish_v1").values;
  assert.equal(published.at(-1), "2026-08-30T00:00:00.000Z");

  assert.throws(() => new PostgresContentRepository({ cacheMode: "cached" }, "shard-0"),
    (e) => e instanceof ContentControlError && e.code === "cached_authority_forbidden");

  const writeDir = makeRoutedDb({
    space_placement_resolve_v1: [dedicatedPlacementRow()],
    entity_space_route_placement_fence_v1: [{ shard_id: "shard-1", placement_epoch: 7 }],
    entity_space_route_batch_placement_fence_v1: [{ space_id: "space-1", shard_id: "shard-1", placement_epoch: 7 }],
  });
  const shard0 = database(() => []);
  const shard1 = makeRoutedDb({
    content_authorize_user_v2: [{ role: "member" }],
    content_commit_batch_v1: [{ commit_sequence: 4, updated_at: "2026-08-30T00:00:00.000Z" }],
  });
  const routedWrite = await new PostgresContentRepository(
    createAuthorityDatabaseRouter({ directory: writeDir, shards: { "shard-0": shard0, "shard-1": shard1 } }), "shard-0",
  ).createIntent({
    requestId: "request-routed", commandId: "command-routed", intentId: "intent-routed",
    scopeId: "space:space-1", contentHash: "2".repeat(64), encodedBytes: 100,
    expiresAt: futureIso(), principal: { kind: "user", id: "user-1" },
  });
  assert.equal(routedWrite.objectKey, `objects/${"2".repeat(64)}`);
  assert.ok(writeDir.calls.some((c) => c.name === "space_placement_resolve_v1") && writeDir.calls.some((c) => c.name === "entity_space_route_publish_v1"));
  assert.ok(shard1.calls.some((c) => c.name === "content_intent_insert_v1") && !shard1.calls.some((c) => c.name === "content_entity_route_source_v1"));
  assert.equal(shard0.calls.some((c) => c.name === "content_intent_insert_v1"), false);

  const readDir = routedEntityDirectory({
    entity_kind: "content-intent", entity_id: "intent-routed", space_id: "space-1",
    shard_id: "shard-1", placement_epoch: 7, entity_version: 1, route_version: 4,
  });
  const rShard0 = database(() => []);
  const rShard1 = makeRoutedDb({
    content_intent_locate_routed_v1: [{ space_id: "space-1", scope_id: "space:space-1" }],
    content_authorize_user_v2: [{ role: "member" }],
    content_intent_read_v1: [{
      intent_id: "intent-routed", scope_id: "space:space-1", content_hash: "3".repeat(64),
      object_key: "objects/key", encoded_bytes: 100, checksum: "3".repeat(64), status: "pending",
      version: 1, created_at: "2026-08-30T00:00:00.000Z", expires_at: "2026-08-30T01:00:00.000Z",
    }],
  });
  const readRes = await new PostgresContentRepository(
    createAuthorityDatabaseRouter({ directory: readDir, shards: { "shard-0": rShard0, "shard-1": rShard1 } }), "shard-0",
  ).readIntent({ requestId: "request-read-routed", intentId: "intent-routed", principal: { kind: "user", id: "user-1" } });
  assert.equal(readRes.intentId, "intent-routed");
  assert.equal(rShard1.calls.some((c) => c.name === "content_intent_locate_routed_v1"), true);
  assert.equal(rShard0.calls.some((c) => c.name === "content_intent_locate_routed_v1"), false);
});

test("restricted channel payloads, decision listing, Agent decision roots, and bounds/keys fail closed", async () => {
  let allowed = true, scopeId = "channel-user:channel-1:user-1";
  const row = {
    ref_id: "ref-1", root_set_id: scopeId, owner_kind: "summon-decision", owner_id: "message-1",
    checksum: "4".repeat(64), storage_key: `objects/${"4".repeat(64)}`, byte_length: 100, created_at: new Date(),
  };
  const rDb = database((q) => {
    if (q.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
    if (q.name === "content_ref_locate_legacy_v1") return [{ space_id: "space-1", root_set_id: scopeId }];
    if (q.name.startsWith("channel_capability_content_")) return allowed ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", archived_at: null, space_role: "member" }] : [];
    if (q.name === "content_ref_read_v1") return [row];
    if (q.name === "content_idempotency_read_v1") throw new Error("replay reached after revocation");
    return [];
  });
  const rRepo = new PostgresContentRepository(rDb, "shard-0");
  const readIn = { requestId: "read-1", refId: "ref-1", principal: { kind: "user", id: "user-1" } };
  assert.equal((await rRepo.readRef(readIn)).objectKey, row.storage_key);
  row.owner_kind = "summon_decision";
  await assertControlError(rRepo.readRef(readIn), { code: "decision_reader_required" });
  row.owner_kind = "summon-decision";
  for (const principal of [{ kind: "user", id: "other-user" }, { kind: "agent", id: "user-1" }]) {
    const before = rDb.calls.filter((c) => c.name === "content_ref_read_v1").length;
    await assertControlError(rRepo.readRef({ ...readIn, principal }), { code: "forbidden" });
    assert.equal(rDb.calls.filter((c) => c.name === "content_ref_read_v1").length, before);
  }
  allowed = false;
  await assertControlError(rRepo.readRef(readIn), { status: 404 });
  await assertControlError(rRepo.createIntent({
    requestId: "create-1", commandId: "replay-1", intentId: "intent-1", scopeId,
    contentHash: "4".repeat(64), encodedBytes: 100, expiresAt: futureIso(), principal: readIn.principal,
  }), { status: 404 });
  for (const malformed of ["channel-user:channel-1:user-1:extra", "channel-user:channel-1:%75ser-1", "channel-user::user-1"]) {
    scopeId = malformed;
    await assertControlError(rRepo.readRef(readIn), { code: "invalid_command" });
  }

  // Human decision listing.
  let dAllowed = true, unchanged = true;
  const dDb = makeRoutedDb({
    channel_space_directory_resolve_v2: [{ channel_id: "channel", space_id: "space", shard_id: "shard", placement_epoch: 1, entity_version: 1 }],
    space_placement_resolve_v1: [activePlacementRow("space", { shardId: "shard" })],
    channel_capability_content_history_read_v3: () => dAllowed ? [{ channel_id: "channel", space_id: "space", mode: "open", metadata_json: {}, version: 1 }] : [],
    runtime_initial_message_source_v9: (q) => unchanged && q.values[3] === "author" ? [{ entity_version: 1, body_hash: "a".repeat(64), timeline_sequence: 1, effective_author_kind: "user" }] : [],
    content_summon_decision_refs_v1: (q) => {
      assert.deepEqual(q.values.slice(0, 3), ["space", "channel-user:channel:author", "message"]);
      assert.equal(q.values[6], 3);
      assert.equal(q.maxRows, 3);
      assert.match(q.text, /owner_kind='summon_decision'/);
      assert.match(q.text, /created_at > \$4/);
      return ["a", "b", "c"].map((id) => decisionRef(id, q.values[1]));
    },
  });
  const dRepo = new PostgresContentRepository(dDb, "shard");
  const dIn = decisionRead({ kind: "user", id: "author" }, { limit: 2 });
  const dRes = await dRepo.summonDecisionRefs(dIn);
  assert.deepEqual([dRes.refs.map((r) => r.refId), dRes.nextCursor], [["a", "b"], "b"]);
  await assertControlError(dRepo.summonDecisionRefs({ ...dIn, principal: { kind: "user", id: "other" } }), { status: 404 });
  await assertControlError(dRepo.summonDecisionRefs({ ...dIn, principal: { kind: "agent", id: "author" } }), { status: 403 });
  unchanged = false;
  await assertControlError(dRepo.summonDecisionRefs(dIn), { status: 404 });
  unchanged = true; dAllowed = false;
  await assertControlError(dRepo.summonDecisionRefs(dIn), { status: 404 });
  assert.equal(dDb.calls.filter((c) => c.name === "content_summon_decision_refs_v1").length, 1);

  // Agent decision listing derives Human root after Run + both Channel checks.
  let aAllowed = true, runStatus = "running";
  const aDb = database((q) => {
    if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel", space_id: "space", shard_id: "shard", placement_epoch: 1, entity_version: 1 }];
    if (q.name === "space_placement_resolve_v1") return [activePlacementRow("space", { shardId: "shard" })];
    if (q.name === "agent_channel_registered_run_access_v2") return [{ owner_user_id: "agent-owner", channel_id: "birth", instance_channel_id: "birth", status: runStatus, metadata_json: { executionKey: "execution" } }];
    if (q.name === "channel_capability_content_history_read_v3") return aAllowed ? [{ channel_id: q.values[0], space_id: "space", mode: "open", metadata_json: {}, version: 1 }] : [];
    const reg = registeredRunRows(q, { runId: "run", spaceId: "space", channelId: "birth", ownerUserId: "agent-owner" });
    if (reg) return reg;
    if (q.name === "content_decision_source_owner_v5") return [{ owner_user_id: "human-author" }];
    if (q.name === "runtime_initial_message_source_v9") { assert.equal(q.values[3], "human-author"); return [{ entity_version: 1, body_hash: "a".repeat(64), timeline_sequence: 1, effective_author_kind: "user" }]; }
    if (q.name === "content_summon_decision_refs_v1") { assert.equal(q.values[1], "channel-user:channel:human-author"); return [decisionRef("ref", q.values[1])]; }
    return [];
  });
  const aRepo = new PostgresContentRepository(aDb, "shard");
  const aIn = decisionRead({ kind: "agent", id: "agent" }, { runProof: { runId: "run", instanceId: "instance", executionKey: "execution" } });
  assert.equal((await aRepo.summonDecisionRefs(aIn)).refs[0].refId, "ref");
  assert.deepEqual(aDb.calls.filter((c) => c.name === "channel_capability_content_history_read_v3").map((c) => [c.values[0], c.values[2], c.values[3]]),
    [["birth", "agent", "agent"], ["birth", "user", "agent-owner"], ["channel", "agent", "agent"], ["channel", "user", "agent-owner"]]);
  await assertControlError(aRepo.summonDecisionRefs({ ...aIn, runProof: { ...aIn.runProof, executionKey: "wrong" } }), { status: 403 });
  runStatus = "completed";
  await assertControlError(aRepo.summonDecisionRefs(aIn), { status: 403 });
  runStatus = "running"; aAllowed = false;
  await assertControlError(aRepo.summonDecisionRefs(aIn), { status: 404 });
  assert.equal(aDb.calls.filter((c) => c.name === "content_summon_decision_refs_v1").length, 1);

  // Batch bounds & ordinary key rejection before DB access.
  const untouched = database(() => assert.fail("must not touch PostgreSQL"));
  const uRepo = new PostgresContentRepository(untouched, "shard");
  for (const limit of [0, -1, 101, 1.5, NaN]) {
    await assert.rejects(uRepo.expireDecisionRefs({ requestId: "expire", spaceId: "space", limit }));
    await assert.rejects(uRepo.dueDecisionObjects({ requestId: "due", spaceId: "space", limit }));
  }
  for (const objectKey of [`objects/${"a".repeat(64)}`, `restricted/space%3Aspace/objects/${"a".repeat(64)}`]) {
    await assert.rejects(uRepo.claimDecisionObject({ requestId: "collect", spaceId: "space", objectKey }));
  }
  assert.equal(untouched.calls.length, 0);
});

test("channel blob refs, restricted authorize/route-cache semantics, and batched expiry stay within round-trip budgets", async () => {
  const hash = "5".repeat(64);
  let intentScope = "space:space-1";
  const blobDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    entity_space_route_placement_fence_v1: [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1 }],
    entity_space_route_batch_placement_fence_v1: [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1 }],
    channel_space_directory_resolve_v2: (q) => q.values[0] === "missing-channel" ? [] : [{ channel_id: q.values[0], space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }],
    content_ref_intent_lock_v1: () => [{ status: "pending", version: 1, scope_id: intentScope, object_key: intentScope.startsWith("channel-user:") ? `restricted/${encodeURIComponent(intentScope)}/objects/${hash}` : `objects/${hash}`, checksum: hash, encoded_bytes: 100, expires_at: new Date(Date.now() + 60_000) }],
    content_object_lock_v1: () => [{ object_kind: "xmatrix.blob.v1", storage_key: intentScope.startsWith("channel-user:") ? `restricted/${encodeURIComponent(intentScope)}/objects/${hash}` : `objects/${hash}`, checksum: hash, byte_length: 100, direct_child_count: 0 }],
    content_commit_batch_v1: [{ commit_sequence: 5, updated_at: new Date("2026-08-30T00:00:00.000Z") }],
    content_ref_insert_v1: (q) => [{ ref_id: q.values[2] }],
  }, (q) => q.name?.startsWith("channel_capability_content_")
    ? [{ channel_id: q.values[0], space_id: "space-1", mode: "closed", archived_at: null, space_role: "member" }]
    : []);
  const blobRepo = new PostgresContentRepository(blobDb, "shard-0");
  const commit = (cmd) => blobRepo.commitRef({
    requestId: cmd, commandId: cmd, intentId: "intent-1", expectedIntentVersion: 1, refId: `ref-${cmd}`,
    ownerKind: "message_attachment", ownerId: "message-1", scopeId: "channel:closed-1",
    objectKey: `objects/${hash}`, checksum: hash, encodedBytes: 100, verifiedAt: new Date().toISOString(),
    principal: { kind: "user", id: "user-1" },
  });
  assert.equal((await commit("commit-1")).scopeId, "channel:closed-1");
  const inserted = blobDb.calls.find((c) => c.name === "content_ref_insert_v1");
  assert.equal(inserted.values[1], "channel:closed-1");
  assert.match(inserted.text, /ON CONFLICT DO NOTHING/u);
  assert.equal(blobDb.calls.filter((c) => c.name === "entity_space_route_publish_many_v1").length, 1);
  assert.equal(blobDb.calls.some((c) => c.name === "content_entity_route_source_v1"), false);
  for (const s of ["space:space-2", "channel:other-1"]) {
    intentScope = s;
    await assertControlError(commit(`commit-${s}`), { code: "blob_object_mismatch" });
  }
  assert.equal(blobDb.calls.filter((c) => c.name === "channel_space_directory_resolve_v2").length, 1);

  // Restricted createIntent + commitRef dedup authorize & cache only positive routes.
  blobDb.calls.length = 0;
  intentScope = "channel-user:channel-1:user-1";
  const rKey = `restricted/${encodeURIComponent(intentScope)}/objects/${hash}`;
  await blobRepo.createIntent({
    requestId: "r-int", commandId: "r-int", intentId: "intent-r1", scopeId: intentScope,
    contentHash: hash, encodedBytes: 100, expiresAt: futureIso(), principal: { kind: "user", id: "user-1" },
  });
  await blobRepo.commitRef({
    requestId: "r-com", commandId: "r-com", intentId: "intent-r1", expectedIntentVersion: 1,
    refId: "ref-r1", ownerKind: "summon_decision", ownerId: "msg-1", scopeId: intentScope,
    objectKey: rKey, checksum: hash, encodedBytes: 100, verifiedAt: new Date().toISOString(),
    principal: { kind: "user", id: "user-1" },
  });
  assert.equal(blobDb.calls.filter((c) => c.name === "channel_capability_content_new_work_v3").length, 1);
  assert.equal(blobDb.calls.filter((c) => c.name === "channel_capability_content_terminalize_v3").length, 1);
  assert.equal(blobDb.calls.filter((c) => c.name === "channel_space_directory_resolve_v2" && c.values[0] === "channel-1").length, 1);
  for (const n of [1, 2]) {
    await assertControlError(blobRepo.createIntent({
      requestId: `miss-${n}`, commandId: `miss-${n}`, intentId: `im-${n}`,
      scopeId: "channel-user:missing-channel:user-1", contentHash: hash, encodedBytes: 100,
      expiresAt: futureIso(), principal: { kind: "user", id: "user-1" },
    }), { ErrorClass: ContentControlError, status: 404 });
  }
  assert.equal(blobDb.calls.filter((c) => c.name === "channel_space_directory_resolve_v2" && c.values[0] === "missing-channel").length, 2);

  // Batched expiry round-trip budgets (<=12 round trips for 50-item batch).
  const scope = "channel-user:channel-1:owner-1", aHash = "a".repeat(64);
  const expiredRefs = Array.from({ length: 50 }, (_, i) => ({
    ref_id: `connector-result:msg-${i}`, root_set_id: scope, child_object_id: `scoped:${scope}:sha256:${aHash}`,
    storage_key: `restricted/${encodeURIComponent(scope)}/objects/${aHash}`, checksum: aHash,
    gc_not_before: new Date("2026-01-01T00:00:00.000Z"), byte_length: 128,
  }));
  const expDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    content_app_results_execution_clear_v2: [{ cutoff: new Date("2026-10-01T00:00:00.000Z"), executions: 50 }],
    message_app_retention_delete_batch_v1: Array.from({ length: 50 }, (_, i) => ({
      channel_id: "channel-1", message_id: `msg-${i}`, entity_version: 2, timeline_sequence: i + 1, channel_mode: "open",
    })),
    message_app_retention_annotation_delete_batch_v2: [{ annotations: 50 }],
    content_app_results_ref_lock_v2: expiredRefs,
    content_decision_expiry_lock_v1: expiredRefs,
    content_app_results_ref_expire_batch_v1: [{ released_objects: 50, released_bytes: 6400 }],
    content_decision_ref_expire_batch_v1: [{ released_objects: 50, released_bytes: 6400 }],
    storage_usage_meter_v1: [{ logical_bytes: 0 }],
    content_commit_batch_v1: [{ commit_sequence: 9, updated_at: new Date("2026-11-26T00:00:00.000Z") }],
    entity_space_route_batch_placement_fence_v1: [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: 1 }],
    content_app_results_next_v5: [{ cutoff: new Date("2026-10-28T00:00:00.000Z"), oldest: new Date("2026-11-20T00:00:00.000Z") }],
  });
  const expRepo = new PostgresContentRepository(expDb, "shard-0");
  const appRes = await expRepo.expireAppResults({ requestId: "exp-app", spaceId: "space-1", appId: "gmail", retentionDays: 29, limit: 50 });
  assert.deepEqual({ messages: appRes.messages, annotations: appRes.annotations, executions: appRes.executions, refs: appRes.refs },
    { messages: 50, annotations: 50, executions: 50, refs: 50 });
  const expQ = expDb.calls.slice(expDb.calls.findIndex((c) => c.context?.operation === "content.app-results.expire") + 1,
    expDb.calls.findIndex((c) => c.context?.operation === "content-ref.directory-publish")).filter((c) => c.name);
  assert.ok(expQ.length + 2 <= 12);
  assert.equal(expDb.calls.filter((c) => c.name === "entity_space_route_publish_many_v1").length, 1);
  assert.equal(expDb.calls.some((c) => c.name === "content_entity_route_source_v1"), false);

  expDb.calls.length = 0;
  assert.equal((await expRepo.expireDecisionRefs({ requestId: "exp-dec", spaceId: "space-1", limit: 50 })).expired, 50);
  const decQ = expDb.calls.slice(expDb.calls.findIndex((c) => c.context?.operation === "content.decisions.expire") + 1,
    expDb.calls.findIndex((c) => c.context?.operation === "content-ref.directory-publish")).filter((c) => c.name);
  assert.ok(decQ.length + 2 <= 12);
  assert.equal(expDb.calls.filter((c) => c.name === "entity_space_route_publish_many_v1").length, 1);

  expDb.calls.length = 0;
  assert.ok(Number.isFinite(await expRepo.nextAppResultsExpiry({ requestId: "next-due", spaceId: "space-1", appId: "gmail", retentionDays: 29 })));
  assert.deepEqual(expDb.calls.filter((c) => c.name && c.name !== "space_placement_resolve_v1").map((c) => c.name), ["content_app_results_next_v5"]);
});

test("content & registration-revocation wire recovery replays single_read/pre-commit faults and never replays COMMIT", async () => {
  const hash = "a".repeat(64), scope = "channel-user:channel-1:user-1";
  const contentFixture = (stage, failures) => {
    const { database: wireDb, pools } = wireRecoveryDatabase(stage, failures, {
      shardId: "shard-0",
      phaseForQuery: (text) => text.includes("r.owner_id = ANY($4::text[])") ? "content_read"
        : text.includes("UPDATE data.app_connector_executions") ? "expire_exec"
          : text.includes("WITH cutoff_row AS MATERIALIZED") ? "next_expiry" : "other",
      rowsForQuery: (text) => {
        if (text.startsWith("BEGIN") || text.includes("FROM control.space_placement WHERE space_id = $1")) return [activePlacementRow()];
        if (text.includes("FROM control.channel_space_routes")) return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
        if (text.includes("FROM data.channels")) return placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", archived_at: null, space_role: "member" });
        if (text.includes("r.owner_id = ANY($4::text[])")) return placedSingleReadRow({ ref_id: "connector-result:msg-1", root_set_id: scope, owner_kind: "connector_result", owner_id: "msg-1", storage_key: `restricted/${encodeURIComponent(scope)}/objects/${hash}`, checksum: hash, byte_length: 128, created_at: new Date("2026-12-20T00:00:00.000Z") });
        if (text.includes("UPDATE data.app_connector_executions")) return [{ cutoff: new Date("2026-11-20T00:00:00.000Z"), executions: 2 }];
        if (text.includes("WITH cutoff_row AS MATERIALIZED")) return placedSingleReadRow({ cutoff: new Date("2026-11-20T00:00:00.000Z"), oldest: new Date("2026-11-25T00:00:00.000Z") });
        if (text.includes("annotations")) return [{ annotations: 0 }];
        return [];
      },
    });
    return { pools, repo: new PostgresContentRepository(wireDb, "shard-0") };
  };

  const readFx = contentFixture("content_read", [undefined, lost()]);
  assert.equal((await readFx.repo.connectorResultRefs({ requestId: "req-1", channelId: "channel-1", messageIds: ["msg-1"], principal: { kind: "user", id: "user-1" } }))["msg-1"].refId, "connector-result:msg-1");
  const readPool = readFx.pools.at(-1);
  assert.ok(readPool.ended && readPool.queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s)));
  assert.deepEqual(readPool.releases, [true, false]);
  assert.equal(readPool.queries.filter((s) => s.includes("r.owner_id = ANY($4::text[])")).length, 2);

  const nextFx = contentFixture("next_expiry", [lost()]);
  assert.ok(Number.isFinite(await nextFx.repo.nextAppResultsExpiry({ requestId: "req-2", spaceId: "space-1", appId: "gmail", retentionDays: 29 })));
  assert.deepEqual(nextFx.pools[0].releases, [true, false]);
  assert.ok(nextFx.pools.every((p) => p.ended && p.queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s))));

  const expIn = { requestId: "req-expire", spaceId: "space-1", appId: "gmail", retentionDays: 29, limit: 10 };
  for (const fault of [lost(), lockTimeout()]) {
    const fx = contentFixture("expire_exec", [undefined, fault]);
    assert.equal((await fx.repo.expireAppResults(expIn)).executions, 2);
    const txPools = fx.pools.filter((p) => p.queries.some((s) => s.startsWith("BEGIN")));
    assert.deepEqual(txPools.map((p) => p.queries.includes("COMMIT")), [false, true]);
    assert.ok(txPools.every((p) => p.ended));
  }
  const second = lost();
  await assert.rejects(contentFixture("expire_exec", [undefined, lost(), second]).repo.expireAppResults(expIn), (e) => e === second);
  assert.equal(databaseFailureEvidence(second).length, 2);
  const unc = contentFixture("commit", [undefined, lost()]);
  await assert.rejects(unc.repo.expireAppResults(expIn), DatabaseCommitUnknownError);
  assert.equal(unc.pools.filter((p) => p.queries.some((s) => s.startsWith("BEGIN"))).length, 1);

  const revFixture = (stage, failures) => {
    const { database: wireDb, pools } = wireRecoveryDatabase(stage, failures, {
      shardId: "shard-0",
      phaseForQuery: (text) => text.includes("SELECT DISTINCT b.owner_user_id") ? "active_keys"
        : text.includes("UPDATE data.registration_access_changes") ? "complete_changes"
          : text.includes("UPDATE data.registration_stop_intents s SET lease_owner") ? "claim"
            : text.includes("UPDATE data.registration_stop_intents SET") ? "settle"
              : text.includes("FROM data.run_agent_registrations b JOIN data.runs r") ? "prepare_candidates" : "other",
      rowsForQuery: (text) => {
        if (text.includes("SELECT DISTINCT b.owner_user_id")) return [{ owner_user_id: "owner-1", machine_id: "machine-1", harness: "codex" }];
        if (text.includes("UPDATE data.registration_access_changes")) return [{ revision: 1 }];
        if (text.includes("UPDATE data.registration_stop_intents s SET lease_owner")) {
          return [{ run_id: "run-1", instance_id: "inst-1", channel_id: "channel-1", space_id: "space-1", owner_user_id: "owner-1", machine_id: "machine-1", harness: "codex", hostname: "host-1", execution_key: "exec-1", allocation_id: "alloc-1", control_id: "ctrl-1", generation: 1, lease_owner: "worker-1" }];
        }
        return [];
      },
    });
    return { pools, repo: new PostgresRegistrationRevocationRepository(wireDb) };
  };

  const activeFx = revFixture("active_keys", [lost()]);
  assert.deepEqual(await activeFx.repo.activeRegistrations("channel-1"), [{ ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" }]);
  assert.ok(activeFx.pools.length === 1 && activeFx.pools[0].ended && activeFx.pools[0].queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s)));
  assert.deepEqual(activeFx.pools[0].releases, [true, false]);

  const sampleIntent = {
    runId: "run-1", instanceId: "inst-1", channelId: "channel-1",
    key: { spaceId: "space-1", ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" },
    hostId: "host-1", executionKey: "exec-1", allocationId: "alloc-1", controlId: "ctrl-1", generation: 1, leaseOwner: "worker-1",
  };
  for (const [stage, run, check] of [
    ["complete_changes", (r) => r.completeChanges("channel-1"), (v) => assert.equal(v, 1)],
    ["prepare_candidates", (r) => r.prepare("channel-1"), (v) => assert.equal(v, 0)],
    ["claim", (r) => r.claim("channel-1"), (v) => assert.equal(v.length, 1)],
    ["settle", (r) => r.settle({ intent: sampleIntent, completed: true }), () => {}],
  ]) {
    for (const fault of [lost(), lockTimeout()]) {
      const fx = revFixture(stage, [fault]);
      check(await run(fx.repo));
      assert.deepEqual(fx.pools.map((p) => p.queries.includes("COMMIT")), [false, true], stage);
      assert.ok(fx.pools.every((p) => p.ended));
    }
    const u = revFixture("commit", [lost()]);
    await assert.rejects(run(u.repo), DatabaseCommitUnknownError);
    assert.equal(u.pools.length, 1);
  }
});
