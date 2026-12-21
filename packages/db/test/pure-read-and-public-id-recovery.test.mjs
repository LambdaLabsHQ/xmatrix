import assert from "node:assert/strict";
import test from "node:test";
import {
  AppControlError,
  MessageAuthorityError,
  PostgresAppCredentialRepository,
  PostgresMessageRepository,
  PostgresRegistrationRebornRepository,
  PostgresSpaceControlRepository,
  clearChannelAboutSchedule,
  deferChannelAboutSchedule,
  readChannelAboutSchedule,
  readCodexVoiceActionStatus,
  scheduleChannelAboutUpdate,
} from "../dist/index.js";
import { activePlacementRow } from "./recording-database.fixture.mjs";
import {
  EMPTY_PLACED_SINGLE_READ_ROW,
  assertLockFreeSingleReads,
  failFirstCall,
  placedCommitFenceRows,
  placedReadWireDatabase,
  placedSingleReadRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

const NOW = "2026-12-21T14:39:46.000Z";

test("message.live-audience runs as lock-free single_read and recovers 08006", async () => {
  const calls = { n: 0 };
  const { database, pools } = placedReadWireDatabase((text) => (
    text.includes("FROM data.runs r") && text.includes("instance_owner_user_ids")
      ? failFirstCall(calls, () => placedSingleReadRow({
        recipient_count: "2",
        recipient_user_ids: ["user-1", "user-2"],
        instance_owner_user_ids: ["owner-1"],
      }))
      : undefined
  ));

  const audience = await new PostgresMessageRepository(database).liveAudience({
    requestId: "req-live-audience",
    spaceId: "space-1",
    channelId: "channel-1",
  });

  assert.deepEqual(audience, {
    recipientUserIds: ["user-1", "user-2"],
    instanceOwnerUserIds: ["owner-1"],
  });
  assert.equal(calls.n, 2, "replayed single_read once after 08006");
  assertLockFreeSingleReads(pools);
});

test("message.live-agent-presence runs as lock-free single_read statements and recovers 08006", async () => {
  const recipientCalls = { n: 0 };
  const instanceCalls = { n: 0 };
  const { database, pools } = placedReadWireDatabase((text) => {
    if (text.includes("COUNT(*) OVER () AS recipient_count")) {
      return failFirstCall(recipientCalls, () => placedSingleReadRow({ user_id: "user-1", recipient_count: "1" }));
    }
    if (text.includes("FROM data.instances")) {
      return failFirstCall(instanceCalls, () => EMPTY_PLACED_SINGLE_READ_ROW);
    }
    return undefined;
  });

  const presence = await new PostgresMessageRepository(database).liveAgentPresence({
    requestId: "req-live-presence",
    spaceId: "space-1",
    channelId: "channel-1",
  });

  assert.deepEqual(presence, { recipientUserIds: ["user-1"], memberPresence: {}, instanceRecords: [] });
  assert.equal(recipientCalls.n, 2);
  assert.equal(instanceCalls.n, 2);
  assertLockFreeSingleReads(pools);
});

test("message.annotations runs as atomic lock-free single_read, replays 08006, and enforces 404 when unauthorized", async () => {
  const calls = { n: 0 };
  const { database, pools } = placedReadWireDatabase((text) => (
    text.includes("FROM data.message_annotations")
      ? failFirstCall(calls, () => placedSingleReadRow({
        channel_authorized: true,
        annotation_id: "ann-1",
        namespace: "custom.ns",
        message_id: "msg-1",
        payload_json: { ok: true },
        author_user_id: "user-1",
        author_label: "Alice",
        version: 1,
        created_at: NOW,
        updated_at: NOW,
      }))
      : undefined
  ));

  const listed = await new PostgresMessageRepository(database).listAnnotations({
    requestId: "req-annotations", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });
  assert.deepEqual([calls.n, listed.annotations.map((item) => item.id)], [2, ["ann-1"]]);
  assertLockFreeSingleReads(pools);

  const denied = placedReadWireDatabase((text) => (
    text.includes("FROM data.message_annotations")
      ? placedSingleReadRow({
        channel_authorized: false,
        annotation_id: null,
      })
      : undefined
  ));
  await assert.rejects(
    () => new PostgresMessageRepository(denied.database).listAnnotations({
      requestId: "req-annotations-denied",
      spaceId: "space-1",
      channelId: "channel-1",
      principal: { kind: "user", id: "user-2" },
    }),
    (err) => err instanceof MessageAuthorityError && err.code === "channel_not_found" && err.status === 404,
  );
});

test("channel.about.read-schedule uses single_read and schedule/clear/defer replay pre-COMMIT 08006", async () => {
  const readCalls = { n: 0 };
  const { database: readDb, pools: readPools } = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => (
      text.includes("FROM data.channel_content_counters")
        ? failFirstCall(readCalls, () => [{
          space_id: "space-1",
          channel_id: "channel-1",
          content_revision: 4,
          about_due_at: NOW,
          about_dirty_since: NOW,
          about_schedule_version: 2,
        }])
        : []
    ),
  });
  const row = await readChannelAboutSchedule(readDb, "channel-1");
  assert.equal(readCalls.n, 2);
  assert.equal(row?.scheduleVersion, 2);
  assertLockFreeSingleReads(readPools);

  const writeCalls = { n: 0 };
  const { database: writeDb } = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => {
      if (text.includes("INSERT INTO data.channel_content_counters")) {
        return failFirstCall(writeCalls, () => [{ about_due_at: NOW, about_schedule_version: 3 }]);
      }
      if (text.includes("UPDATE data.channel_content_counters")) {
        return failFirstCall(writeCalls, () => []);
      }
      return [];
    },
  });
  const scheduled = await scheduleChannelAboutUpdate(writeDb, {
    spaceId: "space-1",
    channelId: "channel-1",
    now: NOW,
    dueAt: NOW,
    maxWaitMs: 60_000,
  });
  assert.equal(scheduled.scheduleVersion, 3);
  assert.equal(writeCalls.n, 2);

  writeCalls.n = 0;
  await clearChannelAboutSchedule(writeDb, { spaceId: "space-1", channelId: "channel-1", scheduleVersion: 3 });
  assert.equal(writeCalls.n, 2);

  writeCalls.n = 0;
  await deferChannelAboutSchedule(writeDb, {
    spaceId: "space-1",
    channelId: "channel-1",
    scheduleVersion: 3,
    nextDueAt: NOW,
  });
  assert.equal(writeCalls.n, 2);
});

test("app.credentials resolve/resolveForAdmin/readGenerated run lock-free single_read, replay 08006, and enforce admin 404", async () => {
  const resolveCalls = { n: 0 };
  const { database: resolveDb, pools: resolvePools } = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => (
      text.includes("FROM data.app_connector_credentials k")
        ? failFirstCall(resolveCalls, () => [])
        : []
    ),
  });
  const repo = new PostgresAppCredentialRepository(resolveDb, "test-material-secret");
  assert.equal(await repo.resolve({ requestId: "req-cred", spaceId: "space-1", providerId: "github" }), null);
  assert.equal(resolveCalls.n, 2);
  assertLockFreeSingleReads(resolvePools);

  const adminCalls = { n: 0 };
  const { database: adminDb, pools: adminPools } = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => (
      text.includes("WITH admin_access AS")
        ? failFirstCall(adminCalls, () => [{ is_admin: true, connection_id: null }])
        : []
    ),
  });
  const adminRepo = new PostgresAppCredentialRepository(adminDb, "test-material-secret");
  assert.equal(await adminRepo.resolveForAdmin({
    requestId: "req-cred-admin",
    spaceId: "space-1",
    providerId: "github",
    actorUserId: "owner-1",
  }), null);
  assert.equal(adminCalls.n, 2);
  assertLockFreeSingleReads(adminPools);

  const deniedDb = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => (text.includes("WITH admin_access AS") ? [{ is_admin: false, connection_id: null }] : []),
  });
  const deniedRepo = new PostgresAppCredentialRepository(deniedDb.database, "test-material-secret");
  await assert.rejects(
    () => deniedRepo.resolveForAdmin({
      requestId: "req-cred-denied",
      spaceId: "space-1",
      providerId: "github",
      actorUserId: "member-1",
    }),
    (err) => err instanceof AppControlError && err.code === "space_not_found" && err.status === 404,
  );
  await assert.rejects(
    () => deniedRepo.readGenerated({
      requestId: "req-cred-gen-denied",
      spaceId: "space-1",
      providerId: "github",
      actorUserId: "member-1",
      generated: ["webhookSecret"],
    }),
    (err) => err instanceof AppControlError && err.code === "space_not_found" && err.status === 404,
  );
  assertLockFreeSingleReads(deniedDb.pools);
});

test("machine-control.codex-voice-status runs as lock-free single_read and recovers 08006", async () => {
  const calls = { n: 0 };
  const { database, pools } = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => (
      text.includes("FROM data.machine_daemon_commands")
        ? failFirstCall(calls, () => [])
        : []
    ),
  });
  const status = await readCodexVoiceActionStatus(database, {
    requestId: "req-voice",
    ownerUserId: "user-1",
    controlId: "cmd-1",
  });
  assert.deepEqual(status, { controlId: "cmd-1", status: "missing" });
  assert.equal(calls.n, 2);
  assertLockFreeSingleReads(pools);
});

test("registration.wake.candidates runs as lock-free single_read and recovers 08006", async () => {
  const calls = { n: 0 };
  const { database, pools } = placedReadWireDatabase((text) => (
    text.includes("FROM data.instances i") && text.includes("rest_state IN ('sleeping','interrupted')")
      ? failFirstCall(calls, () => EMPTY_PLACED_SINGLE_READ_ROW)
      : undefined
  ));
  const repo = new PostgresRegistrationRebornRepository(database, database, {
    spaceId: "space-1",
    shardId: "shard-0",
    placementEpoch: 1,
  });
  const result = await repo.wakeResting({
    commandId: "wake-1",
    channelId: "channel-1",
    sourceMessageId: "msg-1",
  });
  assert.deepEqual(result, { woken: [], refused: [] });
  assert.equal(calls.n, 2);
  assertLockFreeSingleReads(pools);
});

test("channel.public_id.persist runs in READ COMMITTED (no SERIALIZABLE) and replays pre-COMMIT 08006", async () => {
  const persistCalls = { n: 0 };
  const mintedId = "chpub1234567";
  const { database: getDb, pools: getPools } = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) {
        return [activePlacementRow("space-1", { planClass: "single" })];
      }
      if (text.includes("FROM data.channels c JOIN data.spaces s")) {
        return placedSingleReadRow({
          channel_id: "channel-1",
          space_id: "space-1",
          name: "General",
          mode: "open",
          public_id: null,
          public_slug: null,
          published_at: null,
          metadata_json: {},
          version: 1,
          created_at: NOW,
          updated_at: NOW,
          created_by_fallback: "user-1",
          can_read: true,
          can_write: true,
          content_revision: 1,
        });
      }
      if (text.includes("FROM data.instances")) return EMPTY_PLACED_SINGLE_READ_ROW;
      if (text.includes("SELECT user_id FROM data.space_members")) {
        return placedSingleReadRow({ user_id: "user-1" });
      }
      if (text.includes("control.public_share_routes")) {
        return [{ public_id: mintedId }];
      }
      if (text.includes("UPDATE data.channels SET public_id = COALESCE(public_id, $3)")) {
        return failFirstCall(persistCalls, () => [{ public_id: mintedId }]);
      }
      return placedCommitFenceRows(text, { confirm: true, shardId: "shard-0", placementEpoch: 1 }) ?? [];
    },
  });

  const channelResult = await new PostgresSpaceControlRepository(getDb, "shard-0").getChannel({
    requestId: "req-public-id-persist",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });
  assert.equal(channelResult.channel.publicId, mintedId);
  assert.equal(persistCalls.n, 2, "replayed channel.public_id.persist once after pre-COMMIT 08006");
  const allQueries = getPools.flatMap((pool) => pool.queries);
  assert.ok(allQueries.every((sql) => !sql.includes("ISOLATION LEVEL SERIALIZABLE")), "never uses SERIALIZABLE for public_id.persist");
});
