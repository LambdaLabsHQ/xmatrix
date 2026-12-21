import assert from "node:assert/strict";
import test from "node:test";
import { PostgresSpaceControlRepository, SpaceControlError } from "../dist/index.js";
import { activePlacementRow } from "./recording-database.fixture.mjs";
import {
  originLostError,
  placedSingleReadRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

const NOW = "2026-12-21T10:26:30.000Z";
const EMPTY_PLACED_ROW = [{
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
  __xmatrix_read_row: null,
}];

function spaceReadDb(handler) {
  return wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      const handled = handler(text);
      if (handled !== undefined) return handled;
      if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) {
        return [activePlacementRow("space-1", { planClass: "single" })];
      }
      return [];
    },
  });
}

function assertLockFreeSingleReads(pools) {
  const queries = pools.flatMap((pool) => pool.queries);
  assert.ok(queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never opens a transaction");
  assert.ok(queries.every((sql) => !/FOR UPDATE/u.test(sql)), "never takes FOR UPDATE");
  assert.ok(queries.every((sql) => !/FOR SHARE OF/u.test(sql)), "never locks data.channels");
}

function failFirstCall(counter, onSuccess) {
  counter.n += 1;
  if (counter.n === 1) throw originLostError();
  return onSuccess();
}

test("XMATRIX-HUB-J7 / XMATRIX-HUB-HN: listChannels runs lock-free single_read statements and recovers 08006 on presence and open-member reads", async () => {
  const presenceCalls = { n: 0 };
  const openMembersCalls = { n: 0 };
  const { database, pools } = spaceReadDb((text) => {
    if (text.includes("SELECT role") && text.includes("FROM data.space_members")) {
      return placedSingleReadRow({ role: "owner" });
    }
    if (text.includes("FROM data.channels c JOIN data.spaces s")) {
      return placedSingleReadRow({
        channel_id: "channel-1",
        space_id: "space-1",
        name: "General",
        mode: "open",
        public_id: "pub-1",
        public_slug: null,
        published_at: null,
        metadata_json: {},
        version: 1,
        created_at: NOW,
        updated_at: NOW,
        creator_role: "owner",
        created_by_fallback: "user-1",
        explicit_access: false,
        content_revision: 3,
        history_head_sequence: 5,
        last_message_at: NOW,
        visible_human_ids: [],
      });
    }
    if (text.includes("FROM data.instances")) {
      return failFirstCall(presenceCalls, () => EMPTY_PLACED_ROW);
    }
    if (text.includes("SELECT user_id FROM data.space_members")) {
      return failFirstCall(openMembersCalls, () => placedSingleReadRow({ user_id: "user-1" }));
    }
    if (text.includes("FROM data.space_control_heads")) {
      return placedSingleReadRow({ commit_sequence: 42 });
    }
    return undefined;
  });

  const result = await new PostgresSpaceControlRepository(database, "shard-0").listChannels({
    requestId: "req-j7-hn-list",
    spaceId: "space-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.equal(result.catalogRevision, 42);
  assert.equal(result.channels.length, 1);
  assert.equal(result.channels[0].id, "channel-1");
  assert.deepEqual(result.openChannelHumanMemberIdsBySpace, { "space-1": ["user:user-1"] });
  assert.equal(presenceCalls.n, 2, "replayed channel_agent_presence_window_live_only_v1 once after 08006 (XMATRIX-HUB-HN)");
  assert.equal(openMembersCalls.n, 2, "replayed open_channel_space_members_v1 once after 08006 (XMATRIX-HUB-J7)");
  assertLockFreeSingleReads(pools);
});

test("getChannelCatalogRevision runs as lock-free single_read and replays 08006", async () => {
  const revCalls = { n: 0 };
  const { database, pools } = spaceReadDb((text) => (
    text.includes("FROM data.space_control_heads h")
      ? failFirstCall(revCalls, () => placedSingleReadRow({ commit_sequence: 19 }))
      : undefined
  ));

  const result = await new PostgresSpaceControlRepository(database, "shard-0").getChannelCatalogRevision({
    requestId: "req-j7-rev",
    spaceId: "space-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.deepEqual(result, { revision: 19 });
  assert.equal(revCalls.n, 2);
  assertLockFreeSingleReads(pools);
});

test("listSpaceJoinRequests runs atomic lock-free single_read, replays 08006, and enforces admin check", async () => {
  const calls = { n: 0 };
  const { database, pools } = spaceReadDb((text) => (
    text.includes("WITH admin_check AS")
      ? failFirstCall(calls, () => placedSingleReadRow({
        is_admin: true,
        join_request_id: "jr-1",
        user_id: "user-2",
        role: "member",
        email: "u2@example.com",
        display_name: "User Two",
        avatar_url: null,
        created_at: NOW,
      }))
      : undefined
  ));

  const result = await new PostgresSpaceControlRepository(database, "shard-0").listSpaceJoinRequests({
    requestId: "req-j7-join-reqs",
    spaceId: "space-1",
    actorUserId: "owner-1",
  });

  assert.equal(calls.n, 2);
  assert.equal(result.cursor, null);
  assert.equal(result.joinRequests.length, 1);
  assert.equal(result.joinRequests[0].id, "jr-1");
  assertLockFreeSingleReads(pools);

  const deniedDb = spaceReadDb((text) => (
    text.includes("WITH admin_check AS")
      ? placedSingleReadRow({
        is_admin: false,
        join_request_id: null,
        user_id: null,
        role: null,
        email: null,
        display_name: null,
        avatar_url: null,
        created_at: null,
      })
      : undefined
  )).database;
  await assert.rejects(
    new PostgresSpaceControlRepository(deniedDb, "shard-0").listSpaceJoinRequests({
      requestId: "req-j7-join-denied",
      spaceId: "space-1",
      actorUserId: "member-1",
    }),
    (error) => error instanceof SpaceControlError && error.code === "forbidden" && error.status === 403,
  );
});

test("metadataHistory runs atomic lock-free single_read without FOR SHARE and replays 08006", async () => {
  const calls = { n: 0 };
  const { database, pools } = spaceReadDb((text) => (
    text.includes("FROM data.channel_metadata_revisions")
      ? failFirstCall(calls, () => placedSingleReadRow({
        __channel_metadata_json: { metadataRevision: 2 },
        space_id: "space-1",
        origin_space_id: "space-1",
        channel_id: "channel-1",
        revision: 2,
        parent_revision: 1,
        name: "Renamed",
        summary: null,
        auto_name: false,
        summary_source_json: null,
        source_json: { actorUserId: "user-1" },
        created_at: NOW,
      }))
      : undefined
  ));

  const result = await new PostgresSpaceControlRepository(database, "shard-0").metadataHistory({
    requestId: "req-j7-meta",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.equal(calls.n, 2);
  assert.equal(result.currentRevision, 2);
  assert.equal(result.revisions.length, 1);
  assert.equal(result.revisions[0].name, "Renamed");
  assert.equal("__channel_metadata_json" in result.revisions[0], false);
  assertLockFreeSingleReads(pools);
});

test("getSpaceInvite (including legacy locate) and listSpaceDeletions run as lock-free single_read and replay 08006", async () => {
  const legacyLocateCalls = { n: 0 };
  const inviteCalls = { n: 0 };
  const deletionCalls = { n: 0 };
  const { database, pools } = spaceReadDb((text) => {
    if (text.includes("entity_kind")) return [];
    if (text.includes("SELECT space_id FROM data.space_invites")) {
      return failFirstCall(legacyLocateCalls, () => [{ space_id: "space-1" }]);
    }
    if (text.includes("FROM data.space_invites i")) {
      return failFirstCall(inviteCalls, () => placedSingleReadRow({
        space_id: "space-1",
        space_name: "Alpha",
        role: "member",
        created_by_user_id: "owner-1",
        created_at: NOW,
        max_uses: 5,
        use_count: 1,
        requires_approval: false,
        expires_at: null,
      }));
    }
    if (text.includes("FROM data.space_deletions")) {
      return failFirstCall(deletionCalls, () => [{
        space_id: "space-old",
        space_name: "Old",
        owner_user_id: "owner-1",
        requested_at: NOW,
        purge_after: NOW,
        state: "scheduled",
        members_json: [],
        purge_step: null,
        purge_cursor: null,
        purged_rows: 0,
        purged_objects: 0,
        purge_started_at: null,
        completed_at: null,
        version: 1,
      }]);
    }
    return undefined;
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const invite = await repo.getSpaceInvite({
    requestId: "req-j7-invite",
    tokenHash: "a".repeat(64),
  });
  assert.equal(invite.invite.spaceId, "space-1");
  assert.equal(legacyLocateCalls.n, 2);
  assert.equal(inviteCalls.n, 2);

  const deletions = await repo.listSpaceDeletions({
    requestId: "req-j7-deletions",
    ownerUserId: "owner-1",
  });
  assert.equal(deletions.length, 1);
  assert.equal(deletions[0].spaceId, "space-old");
  assert.equal(deletionCalls.n, 2);
  assertLockFreeSingleReads(pools);
});
