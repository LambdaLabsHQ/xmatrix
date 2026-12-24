import assert from "node:assert/strict";
import test from "node:test";

import { spaceBilling } from "@xmatrix/billing";
import {
  createAuthorityDatabase,
  DatabaseContractError,
  databaseFailureEvidence,
} from "../dist/index.js";
import { spaceState } from "../dist/agent-registration-rows.js";
import { recordDatabaseFailure } from "../dist/database-failure-evidence.js";
import { encryptSecretValue, encryptSpaceSecretValue } from "../dist/secret-value-control.js";
import {
  isReplayedSpaceControlResult,
  PostgresSpaceControlRepository,
  SpaceControlError,
} from "../dist/space-control.js";
import { PostgresSpaceSecretRepository, SpaceSecretError } from "../dist/space-secret-control.js";
import { checkedInMigrationRelations } from "../scripts/migration-relations.mjs";
import {
  BLOCKING_SPACE_TABLES,
  GLOBAL_DATA_TABLES,
  INDIRECT_MOVABLE_SPACE_TABLES,
  MOVABLE_SPACE_TABLES,
  blockingSpaceTables,
  canonicalRow,
  digestTableRows,
  nextSyncPhase,
  nextVerifyPhase,
  preflightMovement,
} from "../scripts/space-shard-move.mjs";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import { activePlacementRow, recordingDatabase as database } from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import {
  EMPTY_PLACED_SINGLE_READ_ROW as EMPTY_PLACED_ROW,
  assertLockFreeSingleReads,
  failFirstCall,
  placedReadWireDatabase as spaceReadDb,
  placedSingleReadRow,
} from "./wire-recovery.fixture.mjs";

const AT = "2026-09-11T00:00:00.000Z";
const NOW = "2026-12-21T10:26:30.000Z";
const spaceRepo = (db, billing) => new PostgresSpaceControlRepository(db, "shard-0", billing);
const spaceMutationRow = (version) => ({
  space_id: "space-1", owner_user_id: "owner-1", name: "One", metadata_json: {},
  version, search_rank_sequence: "pg:1",
  created_at: "2026-08-30T00:00:00.000Z", updated_at: "2026-08-30T00:00:00.000Z",
});
const hasQuery = (db, name) => db.calls.some((call) => call.name === name);
const findQuery = (db, name) => db.calls.find((call) => call.name === name);

test("Space creation commits placement, owner, billing, outbox, and idempotency; guards shard drain, billing, replay, and cache", async () => {
  const createInput = {
    requestId: "request-1", commandId: "command-1", spaceId: "space-1",
    ownerUserId: "user-1", name: "One", metadata: { purpose: "test" },
  };
  const db = makeRoutedDb({
    space_shard_admission_v1: [{ state: "active" }],
    space_search_rank_allocate_v1: [{ value: "pg:00000000000000000001" }],
  });
  const result = await spaceRepo(db).createSpace(createInput);
  assert.equal(result.id, "space-1");
  assert.equal(result.ownerUserId, "user-1");
  for (const name of [
    "space_placement_create_v1", "space_create_v2", "space_owner_create_v1",
    "user_space_directory_create_v1", "space_control_head_create_v1",
    "space_create_outbox_v1", "space_control_idempotency_write_v1",
  ]) assert.equal(hasQuery(db, name), true, name);
  assert.equal(db.calls.filter((call) => call.context).length, 1);

  const drainingDb = makeRoutedDb({ space_shard_admission_v1: [{ state: "draining" }] });
  await assert.rejects(spaceRepo(drainingDb).createSpace({
    requestId: "request-draining", commandId: "command-draining", spaceId: "space-new",
    ownerUserId: "user-1", name: "New",
  }), (error) => error instanceof SpaceControlError && error.code === "postgres_shard_admission_closed" &&
    error.status === 503 && error.retryable === true && error.details?.state === "draining");
  assert.equal(hasQuery(drainingDb, "space_placement_create_v1"), false);
  assert.equal(hasQuery(drainingDb, "space_search_rank_allocate_v1"), false);

  const refusedDb = makeRoutedDb({ space_shard_admission_v1: [{ state: "active" }] });
  const asked = [];
  await assertControlError(spaceRepo(refusedDb, {
    ...spaceBilling,
    async spaceCreation(_tx, input) {
      asked.push(input);
      return {
        code: "free_space_limit", status: 402,
        message: "Upgrade an existing Space to Pro or delete one to create another Free Space",
      };
    },
  }).createSpace({
    requestId: "request-refused", commandId: "command-refused", spaceId: "space-new",
    ownerUserId: "user-1", name: "New", personalSpaceIds: ["personal-1"],
  }), {
    ErrorClass: SpaceControlError, code: "free_space_limit", status: 402,
    message: "Upgrade an existing Space to Pro or delete one to create another Free Space",
  });
  assert.deepEqual(asked.map(({ ownerUserId, personalSpaceIds }) => ({ ownerUserId, personalSpaceIds })),
    [{ ownerUserId: "user-1", personalSpaceIds: ["personal-1"] }]);
  for (const name of ["space_search_rank_allocate_v1", "space_placement_create_v1", "space_create_v2"]) {
    assert.equal(hasQuery(refusedDb, name), false, name);
  }

  const conflictDb = makeRoutedDb({
    space_control_idempotency_read_v1: [{
      command_kind: "create-space", request_digest: "0".repeat(64), result_json: { id: "space-1" },
    }],
  });
  await assertControlError(spaceRepo(conflictDb).createSpace({
    requestId: "request-1", commandId: "command-1", spaceId: "space-1",
    ownerUserId: "user-1", name: "One",
  }), { ErrorClass: SpaceControlError, code: "idempotency_conflict" });
  assert.equal(hasQuery(conflictDb, "space_create_v2"), false);

  assert.throws(
    () => new PostgresSpaceControlRepository({ cacheMode: "cached" }, "shard-0"),
    (error) => error instanceof SpaceControlError && error.code === "cached_authority_forbidden",
  );
});

test("Channel listing preserves placement corruption, database failures and migration fences", async () => {
  const driverError = Object.assign(new Error("query failed"), { code: "QUERY_READ_TIMEOUT" });
  for (const scenario of ["blocked", "moving", "target", "malformed", "database"]) {
    const db = database(() => {
      if (scenario === "database") throw driverError;
      const row = activePlacementRow();
      if (scenario === "target") row.target_shard_id = "shard-1";
      else if (scenario === "malformed") row.placement_epoch = 0;
      else row.state = scenario;
      return [row];
    });
    await assert.rejects(spaceRepo(db).listChannels({
      requestId: "unavailable-space", spaceId: "space-1", principal: { kind: "user", id: "reader" },
    }), (error) => scenario === "database" ? error === driverError
      : scenario === "malformed" ? error instanceof DatabaseContractError
      : error instanceof SpaceControlError && error.code === "space_placement_unavailable" &&
        error.status === 503 && error.retryable === true);
    assert.equal(db.calls.some((call) => call.context?.placement), false);
  }
});

test("Channel catalog change audiences bind revision, page past 10k rows, and enforce total fanout bound", async () => {
  const placement = [activePlacementRow("space-1", { placementEpoch: 3 })];
  const basicDb = makeRoutedDb({
    space_placement_resolve_v1: placement,
    channel_catalog_change_audience_v2: [
      { commit_sequence: "12", user_id: "user-1" },
      { commit_sequence: "12", user_id: "user-2" },
    ],
  });
  const basic = await spaceRepo(basicDb).channelCatalogChangeAudiences({
    requestId: "request-catalog-change", spaceIds: ["space-1", "space-1"],
  });
  assert.deepEqual(basic, [{ spaceId: "space-1", revision: 12, recipientUserIds: ["user-1", "user-2"] }]);
  const audienceQuery = findQuery(basicDb, "channel_catalog_change_audience_v2");
  assert.equal(audienceQuery.maxRows, 10_000);
  assert.deepEqual(audienceQuery.values, ["space-1", null]);

  const members = Array.from({ length: 10_001 }, (_, i) => ({
    commit_sequence: "12", user_id: `user-${String(i).padStart(6, "0")}`,
  }));
  const pagedDb = makeRoutedDb({
    space_placement_resolve_v1: placement,
    channel_catalog_change_audience_v2: (query) => {
      assert.equal(query.maxRows, 10_000);
      return members.filter((r) => query.values[1] === null || r.user_id > query.values[1]).slice(0, 10_000);
    },
  });
  const [paged] = await spaceRepo(pagedDb).channelCatalogChangeAudiences({
    requestId: "paged-catalog", spaceIds: ["space-1"],
  });
  assert.deepEqual(paged.recipientUserIds, members.map((r) => r.user_id));
  assert.equal(pagedDb.calls.filter((q) => q.name === "channel_catalog_change_audience_v2").length, 2);

  let pages = 0;
  const oversizeDb = makeRoutedDb({
    space_placement_resolve_v1: placement,
    channel_catalog_change_audience_v2: () => {
      const start = pages++ * 10_000;
      return Array.from({ length: pages === 11 ? 1 : 10_000 }, (_, i) => ({
        commit_sequence: "12", user_id: `user-${String(start + i).padStart(6, "0")}`,
      }));
    },
  });
  await assertControlError(spaceRepo(oversizeDb).channelCatalogChangeAudiences({
    requestId: "oversize-catalog", spaceIds: ["space-1"],
  }), { code: "catalog_change_audience_too_large" });
  assert.equal(pages, 11);
});

test("Space mutations resolve current version, schedule restorable deletion, update policy/membership, and digest invites", async () => {
  const updateDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    space_mutation_lock_v2: [spaceMutationRow(4)],
    space_mutation_actor_v1: [{ role: "admin" }],
    space_update_v2: [{ space_id: "space-1" }],
    space_mutation_head_v1: [{ commit_sequence: 8 }],
  });
  const updated = await spaceRepo(updateDb).mutateSpace({
    requestId: "request-space-update", commandId: "command-space-update",
    actorUserId: "admin-1", at: "2026-08-31T00:00:00.000Z",
    kind: "space_update", spaceId: "space-1", name: "Renamed",
  });
  assert.equal(updated.entityVersion, 5);
  assert.deepEqual(findQuery(updateDb, "space_update_v2").values.slice(-2), ["2026-08-31T00:00:00.000Z", 4]);

  const deleteDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    space_mutation_lock_v2: [spaceMutationRow(3)],
    space_mutation_actor_v1: [{ role: "owner" }],
    space_delete_advance_v1: [{ space_id: "space-1" }],
    space_mutation_head_v1: [{ commit_sequence: 4 }],
    space_deletion_member_snapshot_v1: [{
      user_id: "owner-1", role: "owner", version: 1, email: null, display_name: null,
      avatar_url: null, created_at: "2026-08-30T00:00:00.000Z",
    }],
    space_deletion_schedule_v1: [{
      space_id: "space-1", space_name: "One", owner_user_id: "owner-1",
      requested_at: "2026-08-31T00:00:00.000Z", purge_after: "2026-09-07T00:00:00.000Z",
      state: "scheduled", purged_rows: 0, purged_objects: 0, purge_started_at: null,
      completed_at: null, version: 1,
    }],
  });
  const deleted = await spaceRepo(deleteDb).mutateSpace({
    requestId: "request-space-delete", commandId: "command-space-delete",
    actorUserId: "owner-1", at: "2026-08-31T00:00:00.000Z",
    kind: "space_delete", spaceId: "space-1",
  });
  assert.equal(deleted.entityVersion, 4);
  assert.equal(deleted.projectionMutations[0].operation, "tombstone");
  assert.equal(deleted.deletion.purgeAfter, "2026-09-07T00:00:00.000Z");
  assert.deepEqual(deleted.recipientChanges, [
    { userId: "owner-1", visibilityScopeId: "space:space-1", change: "revoked" },
  ]);
  for (const name of [
    "space_deletion_members_v1", "space_deletion_membership_routes_v1",
    "space_deletion_schedule_v1", "space_mutation_outbox_v1", "space_control_idempotency_write_v1",
  ]) assert.equal(hasQuery(deleteDb, name), true, name);
  assert.equal(deleteDb.calls.some((call) => /DELETE FROM data\.spaces/u.test(call.text ?? "")), false);
  assert.equal(findQuery(deleteDb, "space_delete_advance_v1").values[3], 3);
  assert.ok(
    deleteDb.calls.findIndex((c) => c.name === "space_mutation_outbox_v1") >
    deleteDb.calls.findIndex((c) => c.name === "space_deletion_schedule_v1"),
  );

  const policyDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    space_member_policy_admin_v1: [{ user_id: "admin-1" }],
    space_member_policy_lock_v2: [{ agent_creation_policy: "members", automation_creation_policy: "members", version: 2 }],
    space_member_policy_upsert_v2: [{ space_id: "space-1" }],
    space_member_policy_space_advance_v1: [{ version: 7 }],
    space_member_policy_head_v1: [{ commit_sequence: 9 }],
  });
  const policyResult = await spaceRepo(policyDb).updateSpaceMemberCreationPolicy({
    requestId: "request-policy", commandId: "command-policy", actorUserId: "admin-1",
    at: "2026-08-31T00:00:00.000Z", spaceId: "space-1", automationCreation: "admins",
  });
  assert.equal(policyResult.entityVersion, 3);
  assert.equal(findQuery(policyDb, "space_member_policy_upsert_v2").values[6], 2);

  const memberDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    user_space_membership_route_placement_fence_v1: [activePlacementRow()],
    space_membership_admin_v1: [{ user_id: "admin-1" }],
    space_membership_space_advance_v1: [{ version: 4 }],
    membership_head_advance_v1: [{ commit_sequence: 9 }],
    user_space_membership_route_source_v1: [{
      commit_sequence: 9, head_updated_at: "2026-08-30T00:00:00.000Z",
      role: "viewer", membership_version: 1, membership_updated_at: "2026-08-30T00:00:00.000Z",
    }],
  });
  const memberResult = await spaceRepo(memberDb).mutateMembership({
    requestId: "request-1", commandId: "command-1", actorUserId: "admin-1",
    at: "2026-08-30T00:00:00.000Z", expectedVersion: 0,
    kind: "space_member_put", spaceId: "space-1", userId: "user-2", role: "viewer",
  });
  assert.equal(memberResult.entityId, "space-1:user-2");
  assert.equal(memberResult.entityVersion, 1);
  for (const name of [
    "space_membership_insert_v1", "user_space_membership_upsert_v1", "space_membership_space_advance_v1",
    "membership_head_advance_v1", "membership_outbox_v1", "space_control_idempotency_write_v1",
    "user_space_membership_route_publish_v1",
  ]) assert.equal(hasQuery(memberDb, name), true, name);

  const inviteDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow()],
    entity_space_route_placement_fence_v1: [activePlacementRow()],
    space_invite_space_v2: [{ name: "One", owner_user_id: "owner-1" }],
    space_invite_admin_v1: [{ user_id: "admin-1" }],
    space_invite_head_advance_v1: [{ commit_sequence: 10 }],
    space_invite_route_source_v1: [{ entity_version: 1, route_version: 10, updated_at: "2026-08-30T00:00:00.000Z" }],
  });
  const inviteResult = await spaceRepo(inviteDb).createSpaceInvite({
    requestId: "request-1", commandId: "command-1", spaceId: "space-1",
    actorUserId: "admin-1", role: "member", admin: false, maxUses: 1, requiresApproval: false,
  });
  assert.match(inviteResult.invite.token, /^[0-9a-f]{64}$/u);
  const outbox = findQuery(inviteDb, "space_invite_outbox_v1");
  assert.equal(outbox.values.some((v) => String(v).includes(inviteResult.invite.token)), false);
  assert.equal(hasQuery(inviteDb, "space_control_idempotency_write_v1"), true);
  const route = findQuery(inviteDb, "entity_space_route_publish_v1");
  assert.equal(route.values[0], "space-invite");
  assert.match(route.values[1], /^[0-9a-f]{64}$/u);
});

test("Channel creation publishes shard-local fact to global directory, gates Agent closed grants, and marks replays non-enumerably", async () => {
  const placement = activePlacementRow("space-1", { shardId: "shard-1", placementEpoch: 4, planClass: "paid" });
  const db = makeRoutedDb({
    space_placement_resolve_v1: [placement],
    channel_space_directory_placement_fence_v1: [placement],
    channel_create_checks_v2: [{ role: "owner", space_id: "space-1", metadata_json: {}, channel_exists: false }],
    channel_create_v6: (q) => [{ channel_id: "channel-1", search_rank_sequence: "pg:00000000000000000002", public_id: q.values[5] }],
    public_share_route_ensure_v1: (q) => [{ public_id: q.values[0] }],
    space_control_head_advance_v1: [{ commit_sequence: 2 }],
  });
  const created = await spaceRepo(db).createChannel({
    requestId: "request-channel-1", commandId: "command-channel-1", channelId: "channel-1",
    spaceId: "space-1", name: "General", mode: "open", principal: { kind: "user", id: "user-1" },
  });
  assert.equal(created.id, "channel-1");
  assert.equal(created.searchRankSeq, "pg:00000000000000000002");
  assert.deepEqual(
    db.calls.filter((c) => c.name?.startsWith("channel_create")).map((c) => c.name),
    ["channel_create_checks_v2", "channel_create_v6", "channel_create_outbox_v1"],
  );
  assert.equal(hasQuery(db, "channel_search_rank_allocate_v1"), false);
  assert.equal(hasQuery(db, "channel_create_name_conflict_v1"), false);
  assert.match(findQuery(db, "channel_create_v6").values[3], /channel-1$/u);
  assert.deepEqual(findQuery(db, "channel_space_directory_create_v1").values.slice(0, 2), ["channel-1", "space-1"]);
  const global = findQuery(db, "channel_space_directory_publish_v2");
  assert.deepEqual(JSON.parse(global.values[0]).map((v) => ({
    channelId: v.channel_id, shardId: v.shard_id, epoch: v.placement_epoch, version: v.entity_version,
  })), [{ channelId: "channel-1", shardId: "shard-1", epoch: 4, version: 1 }]);

  for (const granted of [true, false]) {
    const paid = [activePlacementRow("space-1", { planClass: "paid" })];
    const agentDb = makeRoutedDb({
      space_placement_resolve_v1: paid,
      channel_space_directory_placement_fence_v1: paid,
      channel_create_checks_v2: [{ role: "owner", space_id: "space-1", metadata_json: {}, channel_exists: false }],
      channel_create_v6: (q) => [{ channel_id: "channel-2", search_rank_sequence: "pg:00000000000000000003", public_id: q.values[5] }],
      public_share_route_ensure_v1: (q) => [{ public_id: q.values[0] }],
      channel_access_create_agent_v1: granted ? [{ subject_id: "instance-1" }] : [],
      space_control_head_advance_v1: [{ commit_sequence: 3 }],
    });
    const op = spaceRepo(agentDb).createChannel({
      requestId: "request-agent-closed", commandId: "command-agent-closed", channelId: "channel-2",
      spaceId: "space-1", name: "private work", mode: "closed",
      principal: { kind: "user", id: "owner-1" }, creatorAgentInstanceId: "instance-1",
    });
    if (!granted) {
      await assertControlError(op, { code: "forbidden" });
    } else {
      await op;
      const grants = agentDb.calls.filter((c) => c.name?.startsWith("channel_access_create"));
      assert.deepEqual(grants.map((c) => c.name), ["channel_access_create_v1", "channel_access_create_agent_v1"]);
      assert.deepEqual(grants[0].values.slice(2, 4), ["user", "owner-1"]);
      assert.deepEqual(grants[1].values.slice(0, 4), ["space-1", "channel-2", "instance-1", "owner-1"]);
      assert.match(grants[1].text, /r\.status IN \('starting','running'\)/u);
    }
  }

  const stored = {
    id: "ch-1", spaceId: "space-1", createdAt: "2026-12-16T09:19:44.000Z",
    channel: { id: "ch-1", publicId: "abcdefghijkl" },
  };
  let storedDigest = null;
  const replayDb = makeRoutedDb({
    space_placement_resolve_v1: [activePlacementRow("space-1")],
    channel_space_directory_placement_fence_v1: [activePlacementRow("space-1")],
    space_control_idempotency_read_v1: () => storedDigest
      ? [{ command_kind: "create-channel", request_digest: storedDigest, result_json: structuredClone(stored) }]
      : [],
    channel_create_checks_v2: [{ role: "owner", space_id: "space-1", channel_exists: false }],
    channel_create_v6: (q) => [{ channel_id: "ch-1", search_rank_sequence: "pg:1", public_id: q.values[5] }],
    public_share_route_ensure_v1: (q) => [{ public_id: q.values[0] }],
    space_control_head_advance_v1: [{ commit_sequence: 1 }],
    space_control_idempotency_write_v1: (q) => { storedDigest = q.values[3]; return []; },
  });
  const repo = spaceRepo(replayDb);
  const input = {
    requestId: "conversation:ch-1", commandId: "conversation:ch-1", channelId: "ch-1",
    spaceId: "space-1", name: "Flow", mode: "open", principal: { kind: "user", id: "user-1" },
  };
  const fresh = await repo.createChannel(input);
  assert.equal(isReplayedSpaceControlResult(fresh), false);
  assert.ok(storedDigest);
  const replayed = await repo.createChannel(input);
  assert.equal(isReplayedSpaceControlResult(replayed), true);
  assert.deepEqual(replayed, stored);
  assert.equal(JSON.stringify(replayed), JSON.stringify(stored));
});

test("Agent Space reads recheck registered Instance; Space listing fans global membership into routed shard", async () => {
  let present = true;
  const agentDb = makeRoutedDb({
    space_placement_resolve_v1: (q) => [activePlacementRow(q.values[0], { shardId: "shard-1", placementEpoch: 4 })],
    space_get_v5: (q) => {
      assert.doesNotMatch(q.text, /agent_profile/u);
      assert.match(q.text, /binding\.space_id = s\.space_id AND instance\.instance_id = \$2/u);
      assert.deepEqual(q.values.slice(1), ["agent-1", "agent"]);
      return present && q.values[0] === "space-1" ? [{
        space_id: "space-1", owner_user_id: "owner", name: "One", metadata_json: {},
        created_at: "2026-08-30T00:00:00.000Z", updated_at: "2026-08-30T00:00:00.000Z",
        members_json: [], agent_creation_policy: null, automation_creation_policy: null,
        pending_join_request_count: null,
      }] : [];
    },
  });
  const repo = spaceRepo(agentDb);
  const input = { requestId: "agent-space-read", spaceId: "space-1", principal: { kind: "agent", id: "agent-1" } };
  const space = await repo.getSpace(input);
  assert.equal(space.id, "space-1");
  assert.equal("pendingJoinRequestCount" in space, false);
  assert.equal(agentDb.calls.find((c) => c.context?.operation === "space.get")?.context.statement, "single_read");
  await assertControlError(repo.getSpace({ ...input, spaceId: "private:owner" }), { code: "space_not_found" });
  present = false;
  await assertControlError(repo.getSpace(input), { code: "space_not_found" });
  await assertControlError(repo.listSpaces({ requestId: input.requestId, principal: input.principal }), { code: "forbidden" });

  const listDb = makeRoutedDb({
    user_space_membership_routes_list_v1: [{
      user_id: "user-1", space_id: "space-1", role: "owner", shard_id: "shard-1",
      placement_epoch: 4, membership_version: 1, route_version: 8,
    }],
    space_list_shard_hydrated_v1: [{
      space_id: "space-1", owner_user_id: "user-1", name: "One", metadata_json: {},
      created_at: "2026-08-30T00:00:00.000Z", updated_at: "2026-08-30T00:00:00.000Z",
      members_json: [{
        space_id: "space-1", user_id: "user-1", role: "owner", version: 1,
        email: null, display_name: null, profile_name: null, profile_handle: null,
        profile_avatar_url: null, profile_bio: null, profile_time_zone: null, profile_version: null,
        created_at: "2026-08-30T00:00:00.000Z",
      }],
      agent_creation_policy: null, automation_creation_policy: null, pending_join_request_count: 2,
    }],
  });
  const listed = await spaceRepo(listDb).listSpaces({
    requestId: "space-list", principal: { kind: "user", id: "user-1" }, limit: 20,
  });
  assert.deepEqual(listed.spaces.map((s) => s.id), ["space-1"]);
  assert.equal(listed.spaces[0].pendingJoinRequestCount, 2);
  assert.equal("managementAgent" in listed.spaces[0], false);
  assert.equal(listDb.calls.some((c) => /space_management_configs/u.test(c.text ?? "")), false);
  const shardCtx = listDb.calls.find((c) => c.context?.operation === "space.list-shard");
  assert.equal(shardCtx.context.statement, "single_read");
  assert.deepEqual(shardCtx.context.placement, { spaceId: "space-1", shardId: "shard-1", placementEpoch: 4 });
  const hydrated = findQuery(listDb, "space_list_shard_hydrated_v1");
  assert.match(hydrated.text, /member\.role IN \('owner', 'admin'\)/u);
  assert.match(hydrated.text, /request\.status = 'pending'/u);
  assert.deepEqual(hydrated.values, ["user-1", ["space-1"], 1]);
});

const channelRoot = {
  channel_id: "c", space_id: "s", parent_channel_id: null, name: "channel",
  mode: "open", archived_at: null, metadata_json: {}, version: 1,
  search_rank_sequence: "1", created_at: AT, updated_at: AT,
};
const placementRow = activePlacementRow("s", { planClass: "standard" });
const transferTestSnapshot = {
  tree: [{ ...channelRoot }],
  spaces: [{ space_id: "s", name: "Source", version: 1 }, { space_id: "target", name: "Target", version: 1 }],
  members: [
    { space_id: "s", user_id: "u", role: "owner", version: 1 },
    { space_id: "target", user_id: "u", role: "owner", version: 1 },
  ],
  access: [], targetParent: [],
};
const transferTestRef = { sourceSpaceId: "s", proposalId: "transfer-test" };

function channelMutationDatabase(overrides = {}) {
  return makeRoutedDb({
    channel_space_directory_resolve_v2: [{ channel_id: "c", space_id: "s", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }],
    space_placement_resolve_v1: (q) => [{ ...placementRow, space_id: q.values[0] }],
    channel_mutation_root_lock_v2: [{ ...channelRoot }],
    transfer_lock_v1: [{
      space_id: "s", target_space_id: "target", proposal_id: "transfer-test", channel_id: "c",
      target_parent_id: null, status: "pending", outbound_user_id: "u", inbound_user_id: "u",
      expires_at: "2099-01-01T00:00:00Z", snapshot_json: transferTestSnapshot,
    }],
    transfer_spaces_v1: transferTestSnapshot.spaces,
    transfer_tree_snapshot_v3: transferTestSnapshot.tree,
    transfer_members_snapshot_v1: transferTestSnapshot.members,
    transfer_access_snapshot_v1: [],
    transfer_target_placement_fence_v1: [{ space_id: "target" }],
    channel_mutation_actor_role_v1: [{ role: "admin" }],
    channel_move_target_admin_v1: [{ user_id: "u" }],
    channel_mutation_tree_v1: [{ ...channelRoot }],
    channel_archive_tree_row_v2: [{ ...channelRoot, archived_at: AT, version: 2, updated_at: AT }],
    channel_move_row_v2: [{ channel_id: "c" }],
    channel_mutation_head_advance_v1: [{ commit_sequence: 2 }],
    channel_move_target_head_advance_v1: [{ commit_sequence: 2 }],
    channel_mutation_recipients_v1: [{ user_id: "u" }],
    channel_space_directory_source_v3: (q) => [{
      channel_id: "c", space_id: q.values?.[0]?.includes?.("target") ? "target" : "s", version: 2, updated_at: AT, public_id: null, published_at: null,
    }],
    channel_space_directory_placement_fence_v1: (q) => (q.values[0] ?? ["s"]).map((spaceId) => ({ ...placementRow, space_id: spaceId })),
    ...overrides,
  });
}

const mutation = (kind, extra = {}) => ({
  requestId: "request-1", commandId: `command-${kind}`, kind, channelId: "c",
  actorUserId: "u", expectedVersion: 1, at: AT, ...extra,
});

test("Cross-Space Channel moves reassign Space-scoped facts, report blockers, reject stale trees, and enforce isolation/retries", async (t) => {
  const moveDb = channelMutationDatabase({
    channel_space_directory_source_v3: [{ channel_id: "c", space_id: "target", version: 2, updated_at: AT, public_id: null, published_at: null }],
  });
  await spaceRepo(moveDb).mutateChannel(mutation("channel_configure", { spaceId: "target" }), transferTestRef);
  for (const name of [
    "channel_move_messages_v2", "channel_move_agent_inbox_v1", "channel_move_block_evaluation_traces_v1",
    "channel_move_message_reactions_v1", "channel_move_message_annotations_v1", "channel_move_message_mutations_v1",
    "channel_move_message_moves_v1", "channel_move_message_attachments_v1", "channel_move_message_attachment_refs_v1",
    "channel_move_delivery_cursors_v1", "channel_move_message_attention_v1", "channel_move_message_attention_revisions_v1",
    "channel_move_channel_content_counters_v1", "channel_move_channel_message_sequences_v1",
    "channel_move_agent_message_executions_v1", "channel_move_norn_programs_v1", "channel_move_norn_requests_v1",
    "channel_move_norn_notices_v1", "channel_move_norn_event_deliveries_v1",
    "channel_move_message_sequence_reservations_v1", "channel_move_reborn_intents_v1",
  ]) {
    const query = findQuery(moveDb, name);
    assert.ok(query, name);
    assert.deepEqual(query.values.slice(0, 2), ["s", "target"]);
  }
  for (const name of [
    "channel_move_expire_trace_access_v1", "channel_move_remove_app_relations_v1", "channel_move_fail_reborn_v1",
  ]) {
    const query = findQuery(moveDb, name);
    assert.ok(query, name);
    assert.deepEqual(query.values[0], ["c"], name);
  }
  assert.equal(hasQuery(moveDb, "channel_move_tree_v1"), false);
  assert.doesNotMatch(findQuery(moveDb, "channel_move_blockers_v3").text, /data\.message_attachment/u);

  const blockedDb = channelMutationDatabase({ channel_move_blockers_v3: [{ blocker_kind: "live instance" }] });
  await assertControlError(
    spaceRepo(blockedDb).mutateChannel(mutation("channel_configure", { spaceId: "target" }), transferTestRef),
    { ErrorClass: SpaceControlError, status: 409, message: "resolve live instance before moving" },
  );

  await assertControlError(
    spaceRepo(channelMutationDatabase()).mutateChannel(
      mutation("channel_configure", { spaceId: "target", moveTree: [{ channelId: "c", expectedVersion: 2 }] }),
      transferTestRef,
    ),
    { ErrorClass: SpaceControlError, code: "conflict", message: /tree changed while move was prepared/u },
  );

  await assertControlError(
    createAuthorityDatabase({
      connectionString: "postgres://unused/audit", shardId: "shard-0",
      clientFactory: () => ({ async connect() {}, async end() {}, async query() { return { rows: [], rowCount: 0 }; } }),
    }).transaction({ requestId: "r", operation: "channel.audit" }, (tx) => tx.query({
      name: "channel_mutation_tree_legacy_v1", text: "SELECT 1", maxRows: 10_001,
    })),
    { ErrorClass: DatabaseContractError, message: /query\.maxRows must be between 0 and 10000/u },
  );

  const sameSpaceDb = channelMutationDatabase({
    channel_configure_v7: [{ ...channelRoot, name: "Renamed", version: 2, updated_at: AT }],
  });
  await spaceRepo(sameSpaceDb).mutateChannel(mutation("channel_configure", { name: "Renamed" }), undefined, "s");
  const sameCtx = sameSpaceDb.calls.find((c) => c.context?.operation === "channel.channel_configure")?.context;
  assert.ok(sameCtx);
  assert.equal(sameCtx.isolation, undefined, "same-Space configure must run READ COMMITTED");
  const lockIdx = sameSpaceDb.calls.findIndex((c) => c.name === "channel_mutation_root_lock_v2");
  const replayIdx = sameSpaceDb.calls.findIndex((c) => c.name === "space_control_idempotency_read_v1");
  assert.ok(lockIdx >= 0 && replayIdx > lockIdx);

  const moveCtx = moveDb.calls.find((c) => c.context?.operation === "channel.channel_configure")?.context;
  assert.equal(moveCtx?.isolation, "serializable", "cross-Space moves must stay serializable");

  t.mock.method(globalThis, "setTimeout", (cb, _delay, ...args) => setImmediate(cb, ...args));
  let attempts = 0;
  const retryDb = channelMutationDatabase({
    channel_mutation_head_advance_v1: () => {
      attempts += 1;
      const err = Object.assign(new Error("could not serialize access due to concurrent update"), { code: "40001" });
      recordDatabaseFailure(err, {
        operation: "channel.channel_configure", shardId: "shard-0", statement: "transaction",
        phase: "sql", queryName: "channel_mutation_head_advance_v1", code: "40001", durationMs: 10 + attempts,
      });
      throw err;
    },
  });
  await assert.rejects(
    spaceRepo(retryDb).mutateChannel(mutation("channel_configure", { spaceId: "target" }), transferTestRef),
    (error) => {
      assert.equal(error.code, "40001");
      const evidence = databaseFailureEvidence(error);
      assert.equal(evidence.length, 4);
      assert.equal(evidence[3].durationMs, 16);
      return true;
    },
  );
  assert.equal(attempts, 6);
});

test("Space read methods run lock-free single_read statements and replay 08006 (XMATRIX-HUB-J7 / HN)", async () => {
  const counts = { presence: { n: 0 }, openMembers: { n: 0 }, rev: { n: 0 }, join: { n: 0 }, meta: { n: 0 }, legacy: { n: 0 }, invite: { n: 0 }, del: { n: 0 } };
  const { database: wireDb, pools } = spaceReadDb((text) => {
    if (text.includes("FROM data.channel_metadata_revisions")) {
      return failFirstCall(counts.meta, () => placedSingleReadRow({
        __channel_metadata_json: { metadataRevision: 2 }, space_id: "space-1", origin_space_id: "space-1",
        channel_id: "channel-1", revision: 2, parent_revision: 1, name: "Renamed", summary: null,
        auto_name: false, summary_source_json: null, source_json: { actorUserId: "user-1" }, created_at: NOW,
      }));
    }
    if (text.includes("WITH admin_check AS")) {
      return failFirstCall(counts.join, () => placedSingleReadRow({
        is_admin: true, join_request_id: "jr-1", user_id: "user-2", role: "member",
        email: "u2@example.com", display_name: "User Two", avatar_url: null, created_at: NOW,
      }));
    }
    if (text.includes("SELECT role") && text.includes("FROM data.space_members")) return placedSingleReadRow({ role: "owner" });
    if (text.includes("FROM data.channels c JOIN data.spaces s")) {
      return placedSingleReadRow({
        channel_id: "channel-1", space_id: "space-1", name: "General", mode: "open",
        public_id: "pub-1", public_slug: null, published_at: null, metadata_json: {}, version: 1,
        created_at: NOW, updated_at: NOW, creator_role: "owner", created_by_fallback: "user-1",
        explicit_access: false, content_revision: 3, history_head_sequence: 5, last_message_at: NOW,
        visible_human_ids: [],
      });
    }
    if (text.includes("FROM data.instances")) return failFirstCall(counts.presence, () => EMPTY_PLACED_ROW);
    if (text.includes("SELECT user_id FROM data.space_members")) return failFirstCall(counts.openMembers, () => placedSingleReadRow({ user_id: "user-1" }));
    if (text.includes("FROM data.space_control_heads h")) return failFirstCall(counts.rev, () => placedSingleReadRow({ commit_sequence: 19 }));
    if (text.includes("FROM data.space_control_heads")) return placedSingleReadRow({ commit_sequence: 42 });
    if (text.includes("entity_kind")) return [];
    if (text.includes("SELECT space_id FROM data.space_invites")) return failFirstCall(counts.legacy, () => [{ space_id: "space-1" }]);
    if (text.includes("FROM data.space_invites i")) {
      return failFirstCall(counts.invite, () => placedSingleReadRow({
        space_id: "space-1", space_name: "Alpha", role: "member", created_by_user_id: "owner-1",
        created_at: NOW, max_uses: 5, use_count: 1, requires_approval: false, expires_at: null,
      }));
    }
    if (text.includes("FROM data.space_deletions")) {
      return failFirstCall(counts.del, () => [{
        space_id: "space-old", space_name: "Old", owner_user_id: "owner-1", requested_at: NOW,
        purge_after: NOW, state: "scheduled", members_json: [], purge_step: null, purge_cursor: null,
        purged_rows: 0, purged_objects: 0, purge_started_at: null, completed_at: null, version: 1,
      }]);
    }
    return undefined;
  });

  const repo = spaceRepo(wireDb);
  const listed = await repo.listChannels({ requestId: "req-list", spaceId: "space-1", principal: { kind: "user", id: "user-1" } });
  assert.equal(listed.catalogRevision, 42);
  assert.equal(listed.channels[0].id, "channel-1");
  assert.equal(listed.channels[0].createdBy, "user-1");
  assert.deepEqual(listed.openChannelHumanMemberIdsBySpace, { "space-1": ["user:user-1"] });

  assert.deepEqual(await repo.getChannelCatalogRevision({
    requestId: "req-rev", spaceId: "space-1", principal: { kind: "user", id: "user-1" },
  }), { revision: 19 });

  const joinReqs = await repo.listSpaceJoinRequests({ requestId: "req-join", spaceId: "space-1", actorUserId: "owner-1" });
  assert.equal(joinReqs.cursor, null);
  assert.equal(joinReqs.joinRequests[0].id, "jr-1");

  const meta = await repo.metadataHistory({
    requestId: "req-meta", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" },
  });
  assert.equal(meta.currentRevision, 2);
  assert.equal(meta.revisions[0].name, "Renamed");
  assert.equal("__channel_metadata_json" in meta.revisions[0], false);

  const invite = await repo.getSpaceInvite({ requestId: "req-invite", tokenHash: "a".repeat(64) });
  assert.equal(invite.invite.spaceId, "space-1");

  const deletions = await repo.listSpaceDeletions({ requestId: "req-del", ownerUserId: "owner-1" });
  assert.equal(deletions[0].spaceId, "space-old");

  for (const [label, counter] of Object.entries(counts)) {
    assert.equal(counter.n, 2, `${label} should replay once after 08006`);
  }
  assertLockFreeSingleReads(pools);

  const deniedDb = spaceReadDb((text) => text.includes("WITH admin_check AS") ? placedSingleReadRow({
    is_admin: false, join_request_id: null, user_id: null, role: null,
    email: null, display_name: null, avatar_url: null, created_at: null,
  }) : undefined).database;
  await assertControlError(spaceRepo(deniedDb).listSpaceJoinRequests({
    requestId: "req-join-denied", spaceId: "space-1", actorUserId: "member-1",
  }), { ErrorClass: SpaceControlError, code: "forbidden", status: 403 });
});

const SECRET_MATERIAL = "test-space-secret-material";
const SECRET_AT = "2026-10-02T08:00:00.000Z";
const SECRET_RUN = {
  runId: "run-1", ownerUserId: "owner-1", spaceId: "space-1",
  channelId: "channel-1", instanceId: "instance-1", executionKey: "execution-1",
};

async function secretRow(ref, access, value, overrides = {}) {
  return {
    space_id: "space-1", secret_ref: ref, env_name: ref.toUpperCase().replace(/-/gu, "_"),
    description: null, access, value_version: 1, value_digest: "digest",
    created_by_user_id: "owner-1", updated_by_user_id: "owner-1", version: 1,
    created_at: SECRET_AT, updated_at: SECRET_AT,
    encrypted_value_json: await encryptSpaceSecretValue(SECRET_MATERIAL, "space-1", ref, 1, value),
    ...overrides,
  };
}

function secretDb({ secrets = [], approvals = [], roles = { "owner-1": "member", "admin-1": "admin" }, live = {}, overrides = {} } = {}) {
  const contexts = [];
  const db = database((query) => {
    if (Object.hasOwn(overrides, query.name)) return overrides[query.name];
    const registered = registeredRunRows(query);
    if (registered) return registered;
    switch (query.name) {
      case "channel_capability_secret_new_work_v3":
      case "channel_capability_secret_run_read_v3":
        return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", role: "owner", archived_at: null, metadata_json: {}, explicit_access: false }];
      case "space_secret_live_run_read_v2":
      case "space_secret_live_run_write_v2":
        return [{ owner_user_id: "owner-1", channel_id: "channel-1", run_status: "running", execution_key: "execution-1", instance_channel_id: "channel-1", instance_status: "online", ...live }];
      case "space_secret_member_role_v1":
        return roles[query.values[1]] ? [{ role: roles[query.values[1]] }] : [];
      case "space_secret_run_views_v2":
      case "space_secret_run_values_v2":
        return secrets
          .filter((r) => !query.values[2] || query.values[2].includes(r.secret_ref))
          .filter((r) => !query.values[3] || r.secret_ref > query.values[3])
          .toSorted((a, b) => a.secret_ref.localeCompare(b.secret_ref))
          .slice(0, query.values[4])
          .map((r) => ({ ...r, readable: r.access === "auto" || approvals.includes(r.secret_ref) }));
      case "space_secret_write_read_v1":
      case "space_secret_approve_read_v1":
        return secrets.filter((r) => r.secret_ref === query.values[1]);
      case "space_secret_list_v2":
        return secrets
          .filter((r) => !query.values[1] || r.secret_ref > query.values[1])
          .toSorted((a, b) => a.secret_ref.localeCompare(b.secret_ref)).slice(0, query.values[2]);
      case "space_secret_write_count_v1": return [{ count: secrets.length }];
      case "space_secret_insert_v1":
        return [{ space_id: query.values[0], secret_ref: query.values[1], env_name: query.values[2], description: query.values[3], access: query.values[4], created_by_user_id: query.values[8], created_at: SECRET_AT, updated_at: SECRET_AT }];
      case "space_placement_resolve_v1": return [activePlacementRow(query.values[0], { planClass: "default" })];
      case "channel_space_directory_resolve_placed_v1":
        return [{
          channel_id: query.values[0], space_id: "space-1", placement_space_id: "space-1",
          placement_shard_id: "shard-0", placement_placement_epoch: 1, placement_state: "active",
          placement_target_shard_id: null, placement_plan_class: "default",
          shard_id: "shard-0", placement_epoch: 1, entity_version: 1,
        }];
      case "space_secret_run_channel_v2": return [{}];
      case "space_secret_card_status_v2":
        return secrets.filter((r) => query.values[5].includes(r.secret_ref))
          .map((r) => ({ ...r, role: roles[query.values[3]], channel_readable: true, readable: true }));
      default: return [];
    }
  }, { checkContext: (ctx) => contexts.push(ctx) });
  return Object.assign(db, { contexts });
}

const secretRepo = (db) => new PostgresSpaceSecretRepository(db, SECRET_MATERIAL);

test("Space secrets enforce Run read/list, approval, liveness, shard placement, legacy owner binding, and cache refusal", async () => {
  const autoRow = await secretRow("github", "auto", "gh-value");
  const askRow = await secretRow("db-url", "ask", "postgres://secret");

  const db = secretDb({ secrets: [autoRow] });
  const readAuto = await secretRepo(db).runRead(SECRET_RUN, ["github"]);
  assert.deepEqual(readAuto.secrets, [{ secretRef: "github", envName: "GITHUB", value: "gh-value" }]);
  const audit = findQuery(db, "space_secret_run_read_audit_v2");
  assert.ok(audit);
  assert.equal(audit.text.includes("host_id"), false);
  assert.match(audit.text, /space_id/);
  assert.equal(audit.values.includes("gh-value"), false);
  assert.deepEqual(db.contexts.filter((c) => c.placement).map((c) => c.placement),
    [{ spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 }]);

  await assertControlError(secretRepo(secretDb({ secrets: [askRow] })).runRead(SECRET_RUN, ["db-url"]),
    { ErrorClass: SpaceSecretError, code: "secret_approval_required", status: 403 });
  assert.equal((await secretRepo(secretDb({ secrets: [askRow], approvals: ["db-url"] })).runRead(SECRET_RUN, ["db-url"])).secrets[0].value, "postgres://secret");
  await assertControlError(secretRepo(secretDb({ secrets: [askRow] })).runRead(SECRET_RUN, ["absent"]),
    { code: "secret_not_found", status: 404 });

  const mixed = [await secretRow("open-key", "auto", "open"), await secretRow("closed-key", "ask", "closed")];
  assert.deepEqual((await secretRepo(secretDb({ secrets: mixed })).runRead(SECRET_RUN)).secrets.map((s) => s.secretRef), ["open-key"]);
  const runListed = await secretRepo(secretDb({ secrets: mixed })).runList(SECRET_RUN);
  assert.deepEqual(runListed.secrets.map(({ secretRef, readable }) => [secretRef, readable]), [["closed-key", false], ["open-key", true]]);
  assert.equal(JSON.stringify(runListed).includes('"value"'), false);

  for (const scenario of [
    { live: { run_status: "stopped" } }, { live: { instance_status: "offline" } },
    { live: { execution_key: "stale" } }, { live: { owner_user_id: "someone-else" } },
    { overrides: { run_registration_access_binding_check_v1: [] } },
    { roles: { "owner-1": "participant" } }, { roles: {} },
  ]) {
    const failDb = secretDb({ secrets: [autoRow], ...scenario });
    await assert.rejects(secretRepo(failDb).runRead(SECRET_RUN, ["github"]));
    assert.equal(failDb.calls.some((c) => /^space_secret_run_(views|values)_v2$/u.test(c.name)), false);
  }

  const elsewhere = secretDb({ secrets: [autoRow] });
  await assertControlError(secretRepo(elsewhere).runRead({ ...SECRET_RUN, spaceId: "space-2" }, ["github"]),
    { code: "request_context_mismatch" });
  assert.equal(elsewhere.calls.some((c) => /^space_secret_run_(views|values)_v2$/u.test(c.name)), false);

  const legacy = await secretRow("legacy", "auto", "unused", {
    encrypted_value_json: await encryptSecretValue(SECRET_MATERIAL, "owner-1", "legacy", 3, "legacy-value"), value_version: 3,
  });
  assert.equal((await secretRepo(secretDb({ secrets: [legacy] })).runRead(SECRET_RUN, ["legacy"])).secrets[0].value, "legacy-value");
  await assertControlError(
    secretRepo(secretDb({ secrets: [{ ...legacy, created_by_user_id: "another-owner" }] })).runRead(SECRET_RUN, ["legacy"]),
    { code: "secret_authority_corrupt" },
  );

  assert.throws(() => new PostgresSpaceSecretRepository({ cacheMode: "cached" }, SECRET_MATERIAL),
    (error) => error instanceof SpaceSecretError && error.code === "cached_authority_forbidden");
});

test("Space secrets enforce Agent runCreate, admin put/remove/approve, and member alias listing", async () => {
  const createDb = secretDb();
  const { secret: agentSecret } = await secretRepo(createDb).runCreate(SECRET_RUN, { secretRef: "agent-key", value: "agent-known-value" });
  assert.equal(agentSecret.access, "ask");
  assert.equal(createDb.calls.some((c) => c.values?.includes("agent-known-value")), false);
  assert.deepEqual(findQuery(createDb, "space_secret_approve_run_v2").values.slice(0, 3), ["run-1", "agent-key", "space-1"]);

  const existingDb = secretDb({ secrets: [await secretRow("agent-key", "auto", "kept")] });
  await assertControlError(secretRepo(existingDb).runCreate(SECRET_RUN, { secretRef: "agent-key", value: "other" }),
    { code: "secret_already_exists" });
  assert.equal(existingDb.calls.some((c) => /space_secret_(insert|update)_v1/u.test(c.name)), false);

  const rows = [await secretRow("github", "ask", "gh-value")];
  for (const action of [
    (r) => r.put({ spaceId: "space-1", userId: "owner-1", secretRef: "new", value: "v" }),
    (r) => r.remove({ spaceId: "space-1", userId: "owner-1", secretRef: "github" }),
    (r) => r.approve({ userId: "owner-1", runId: "run-1", channelId: "channel-1", secretRef: "github" }),
  ]) await assertControlError(action(secretRepo(secretDb({ secrets: rows }))), { code: "forbidden" });

  const listed = await secretRepo(secretDb({ secrets: rows })).list({ spaceId: "space-1", userId: "owner-1" });
  assert.equal(listed.canManage, false);
  assert.deepEqual(Object.keys(listed.secrets[0]).sort(), ["access", "createdAt", "createdByUserId", "envName", "secretRef", "updatedAt"]);
  await assertControlError(secretRepo(secretDb({ secrets: rows, roles: {} })).list({ spaceId: "space-1", userId: "stranger" }),
    { code: "forbidden" });

  const approveDb = secretDb({ secrets: rows });
  await secretRepo(approveDb).approve({ userId: "admin-1", runId: "run-1", channelId: "channel-1", secretRef: "github", envName: "OTHER_NAME" });
  assert.equal(hasQuery(approveDb, "space_secret_approve_run_v2"), true);
  assert.equal(approveDb.calls.some((c) => /space_secret_(insert|update)_v1/u.test(c.name)), false);
  assert.equal(approveDb.contexts.find((c) => c.placement).placement.spaceId, "space-1");
  await assertControlError(secretRepo(secretDb()).approve({ userId: "admin-1", runId: "run-1", channelId: "channel-1", secretRef: "absent" }),
    { code: "secret_value_required" });

  await assertControlError(secretRepo(secretDb()).put({ spaceId: "space-1", userId: "admin-1", secretRef: "new" }),
    { code: "secret_value_required" });
  const { secret: added } = await secretRepo(secretDb()).put({ spaceId: "space-1", userId: "admin-1", secretRef: "new-key", value: "v" });
  assert.equal(added.access, "ask");
  assert.equal(added.envName, "NEW_KEY");
  await assertControlError(secretRepo(secretDb()).put({ spaceId: "space-1", userId: "admin-1", secretRef: "x", value: "v", access: "always" }),
    { code: "invalid_request" });
});

test("Space shard movement classifies every data table, guards preflight, stabilizes digests, and orders phases", async () => {
  const queried = [];
  const present = new Set(["runs", "workspaces", "app_teams_link_attempts", "app_teams_room_bindings"]);
  const blocking = await blockingSpaceTables({
    async query(text, values) {
      assert.deepEqual(values, ["space-1"]);
      const table = /FROM data\."([a-z0-9_]+)"/u.exec(text)?.[1];
      queried.push(table);
      return { rows: [{ present: present.has(table) }] };
    },
  }, "space-1");
  assert.deepEqual(blocking, ["app_teams_link_attempts", "app_teams_room_bindings", "runs", "workspaces"]);
  assert.equal(queried.includes("app_teams_room_lifecycle"), false);
  assert.deepEqual(queried, BLOCKING_SPACE_TABLES);

  const directoryCalls = [];
  const directory = {
    async query(text) {
      directoryCalls.push(text);
      if (text.includes("FROM control.space_placement")) {
        return { rowCount: 1, rows: [{ space_id: "space-1", shard_id: "shard-0", placement_epoch: "4", state: "active", target_shard_id: null }] };
      }
      if (text.includes("FROM control.space_shard_movements")) {
        return { rowCount: 1, rows: [{ movement_id: "move-active", phase: "copying" }] };
      }
      throw new Error(`unexpected directory query: ${text}`);
    },
  };
  const untouched = { async query() { throw new Error("physical shard was touched"); } };
  await assert.rejects(
    preflightMovement(directory, untouched, untouched, { space: "space-1", target: "shard-1" }, { limits: { rows: 100, bytes: 1_000 } }),
    /already has active movement move-active/u,
  );
  assert.equal(directoryCalls.some((text) => /\b(?:INSERT|UPDATE|DELETE)\b/iu.test(text)), false);

  const schemaTables = new Set([...(await checkedInMigrationRelations()).tables]
    .filter((t) => t.startsWith("data.")).map((t) => t.slice("data.".length)));
  const classifications = [
    ...MOVABLE_SPACE_TABLES, ...INDIRECT_MOVABLE_SPACE_TABLES, ...BLOCKING_SPACE_TABLES, ...GLOBAL_DATA_TABLES,
  ];
  assert.equal(new Set(classifications).size, classifications.length);
  assert.deepEqual([...new Set(classifications)].sort(), [...schemaTables].sort());

  const first = { payload_json: { z: 2, a: [1, { y: true, x: null }] }, encoded: Buffer.from("hello"), at: new Date("2026-08-30T00:00:00.000Z"), count: 42n };
  const second = { count: 42n, at: new Date("2026-08-30T00:00:00.000Z"), encoded: new Uint8Array(Buffer.from("hello")), payload_json: { a: [1, { x: null, y: true }], z: 2 } };
  assert.equal(canonicalRow(first), canonicalRow(second));
  assert.deepEqual(digestTableRows([{ name: "facts", rows: [first] }]), digestTableRows([{ name: "facts", rows: [second] }]));

  assert.equal(nextSyncPhase("copying"), "catching_up");
  assert.equal(nextSyncPhase("catching_up"), "caught_up");
  assert.equal(nextSyncPhase("caught_up"), "caught_up");
  assert.equal(nextSyncPhase("frozen"), "final_copied");
  assert.equal(nextVerifyPhase("caught_up"), "verified");
  assert.equal(nextVerifyPhase("final_copied"), "final_verified");
  assert.throws(() => nextSyncPhase("verified"), /cannot be synchronized/u);
  assert.throws(() => nextVerifyPhase("frozen"), /cannot be verified/u);
});

test("spaceState maps enabled, legacy paused, and disabled values and rejects unknown states", () => {
  assert.equal(spaceState("enabled"), "enabled");
  assert.equal(spaceState("paused"), "disabled");
  assert.equal(spaceState("disabled"), "disabled");
  assert.throws(() => spaceState("other"), (error) => error.code === "invalid_space_state");
});
