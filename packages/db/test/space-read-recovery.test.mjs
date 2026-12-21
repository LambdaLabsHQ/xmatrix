import assert from "node:assert/strict";
import test from "node:test";
import { PostgresSpaceControlRepository, SpaceControlError } from "../dist/index.js";
import {
  originLostError,
  placedSingleReadRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

const NOW = "2026-12-21T10:26:30.000Z";

function placementRow(text) {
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

test("XMATRIX-HUB-J7: listChannels runs lock-free single_read statements and recovers 08006 on open_channel_space_members_v1", async () => {
  let openMembersCalls = 0;
  const { database, pools } = wireRecoveryDatabase("open_members", [], {
    shardId: "shard-0",
    phaseForQuery: (text) => (
      text.includes("SELECT user_id FROM data.space_members") ? "open_members" : "other"
    ),
    rowsForQuery: (text) => {
      const placed = placementRow(text);
      if (placed) return placed;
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
        return [{
          __xmatrix_fence_shard_id: "shard-0",
          __xmatrix_fence_placement_epoch: 1,
          __xmatrix_fence_state: "active",
          __xmatrix_fence_target_shard_id: null,
          __xmatrix_read_row: null,
        }];
      }
      if (text.includes("SELECT user_id FROM data.space_members")) {
        openMembersCalls += 1;
        if (openMembersCalls === 1) throw originLostError();
        return placedSingleReadRow({ user_id: "user-1" });
      }
      if (text.includes("FROM data.space_control_heads")) {
        return placedSingleReadRow({ commit_sequence: 42 });
      }
      return [];
    },
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const result = await repo.listChannels({
    requestId: "req-j7-list",
    spaceId: "space-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.equal(result.catalogRevision, 42);
  assert.equal(result.channels.length, 1);
  assert.equal(result.channels[0].id, "channel-1");
  assert.deepEqual(result.openChannelHumanMemberIdsBySpace, { "space-1": ["user:user-1"] });
  assert.equal(openMembersCalls, 2, "replayed open_channel_space_members_v1 once after 08006");

  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never opens a transaction");
  assert.ok(allQueries.every((sql) => !/FOR UPDATE/u.test(sql)), "never takes FOR UPDATE");
  assert.ok(allQueries.every((sql) => !/FOR SHARE OF/u.test(sql)), "never locks data.channels");
});

test("getChannelCatalogRevision runs as lock-free single_read and replays 08006", async () => {
  let revCalls = 0;
  const { database, pools } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      const placed = placementRow(text);
      if (placed) return placed;
      if (text.includes("FROM data.space_control_heads h")) {
        revCalls += 1;
        if (revCalls === 1) throw originLostError();
        return placedSingleReadRow({ commit_sequence: 19 });
      }
      return [];
    },
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const result = await repo.getChannelCatalogRevision({
    requestId: "req-j7-rev",
    spaceId: "space-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.deepEqual(result, { revision: 19 });
  assert.equal(revCalls, 2);
  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
});

test("listSpaceJoinRequests runs atomic lock-free single_read, replays 08006, and enforces admin check", async () => {
  let calls = 0;
  const { database, pools } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      const placed = placementRow(text);
      if (placed) return placed;
      if (text.includes("WITH admin_check AS")) {
        calls += 1;
        if (calls === 1) throw originLostError();
        return placedSingleReadRow({
          is_admin: true,
          join_request_id: "jr-1",
          user_id: "user-2",
          role: "member",
          email: "u2@example.com",
          display_name: "User Two",
          avatar_url: null,
          created_at: NOW,
        });
      }
      return [];
    },
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const result = await repo.listSpaceJoinRequests({
    requestId: "req-j7-join-reqs",
    spaceId: "space-1",
    actorUserId: "owner-1",
  });

  assert.equal(calls, 2);
  assert.equal(result.cursor, null);
  assert.equal(result.joinRequests.length, 1);
  assert.equal(result.joinRequests[0].id, "jr-1");
  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));

  // Non-admin receives 403 forbidden.
  const deniedDb = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      const placed = placementRow(text);
      if (placed) return placed;
      if (text.includes("WITH admin_check AS")) {
        return placedSingleReadRow({
          is_admin: false,
          join_request_id: null,
          user_id: null,
          role: null,
          email: null,
          display_name: null,
          avatar_url: null,
          created_at: null,
        });
      }
      return [];
    },
  }).database;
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
  let calls = 0;
  const { database, pools } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      const placed = placementRow(text);
      if (placed) return placed;
      if (text.includes("FROM data.channel_metadata_revisions")) {
        calls += 1;
        if (calls === 1) throw originLostError();
        return placedSingleReadRow({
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
        });
      }
      return [];
    },
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const result = await repo.metadataHistory({
    requestId: "req-j7-meta",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.equal(calls, 2);
  assert.equal(result.currentRevision, 2);
  assert.equal(result.revisions.length, 1);
  assert.equal(result.revisions[0].name, "Renamed");
  assert.equal("__channel_metadata_json" in result.revisions[0], false);
  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.ok(allQueries.every((sql) => !/FOR UPDATE/u.test(sql)));
  assert.ok(allQueries.every((sql) => !/FOR SHARE OF/u.test(sql)), "never locks data.channels");
});

test("getSpaceInvite (including legacy locate) and listSpaceDeletions run as lock-free single_read and replay 08006", async () => {
  let legacyLocateCalls = 0;
  let inviteCalls = 0;
  let deletionCalls = 0;
  const { database, pools } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (text.includes("entity_kind")) {
        return [];
      }
      const placed = placementRow(text);
      if (placed) return placed;
      if (text.includes("SELECT space_id FROM data.space_invites")) {
        legacyLocateCalls += 1;
        if (legacyLocateCalls === 1) throw originLostError();
        return [{ space_id: "space-1" }];
      }
      if (text.includes("FROM data.space_invites i")) {
        inviteCalls += 1;
        if (inviteCalls === 1) throw originLostError();
        return placedSingleReadRow({
          space_id: "space-1",
          space_name: "Alpha",
          role: "member",
          created_by_user_id: "owner-1",
          created_at: NOW,
          max_uses: 5,
          use_count: 1,
          requires_approval: false,
          expires_at: null,
        });
      }
      if (text.includes("FROM data.space_deletions")) {
        deletionCalls += 1;
        if (deletionCalls === 1) throw originLostError();
        return [{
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
        }];
      }
      return [];
    },
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const invite = await repo.getSpaceInvite({
    requestId: "req-j7-invite",
    tokenHash: "a".repeat(64),
  });
  assert.equal(invite.invite.spaceId, "space-1");
  assert.equal(legacyLocateCalls, 2);
  assert.equal(inviteCalls, 2);

  const deletions = await repo.listSpaceDeletions({
    requestId: "req-j7-deletions",
    ownerUserId: "owner-1",
  });
  assert.equal(deletions.length, 1);
  assert.equal(deletions[0].spaceId, "space-old");
  assert.equal(deletionCalls, 2);

  const allQueries = pools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)));
});
