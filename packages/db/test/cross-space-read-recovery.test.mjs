import assert from "node:assert/strict";
import test from "node:test";

import {
  DatabaseCommitUnknownError,
  PostgresCrossSpaceReadRepository,
  PostgresSupportHandoffRepository,
} from "../dist/index.js";
import {
  answerLockFreeRegisteredRun,
  createRecoveryHarness,
  lockTimeoutError,
  originLostError,
  placedRows,
} from "./recovery-harness.fixture.mjs";

function makeGrantRow(overrides = {}) {
  const future = new Date(Date.now() + 60 * 60_000).toISOString();
  const now = new Date().toISOString();
  return {
    grant_id: "csr_1",
    space_id: "space-target",
    channel_id: "channel-target",
    scope: "channel",
    owner_user_id: "user-1",
    agent_id: "channel-home:1",
    agent_name: "agent",
    run_id: "channel-home:1#1",
    instance_id: "channel-home:1",
    source_space_id: "space-home",
    source_channel_id: "channel-home",
    notice_message_id: null,
    status: "pending",
    reason: "debug",
    version: 1,
    read_count: 0,
    requested_at: now,
    decided_at: null,
    expires_at: future,
    last_read_at: null,
    ...overrides,
  };
}

function createHarness(answer) {
  return createRecoveryHarness(answer, {
    applicationName: "xmatrix-cross-space-read-test",
    defaultSpaceId: "space-home",
  });
}

test("pendingForChannel runs as placed single_read and recovers from 08006 on a fresh checkout (XMATRIX-HUB-GD)", async () => {
  let noticeListAttempts = 0;
  let grantReadAttempts = 0;
  const grantRow = makeGrantRow();
  const { database, executed, checkouts } = createHarness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_notices")) {
      noticeListAttempts += 1;
      if (noticeListAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          channel_authorized: true,
          notice_rows: [{ grant_id: grantRow.grant_id, grant_space_id: grantRow.space_id }],
        }]),
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2")) {
      grantReadAttempts += 1;
      if (grantReadAttempts === 1) throw originLostError();
      return { rows: placedRows([grantRow]), rowCount: 1 };
    }
    return undefined;
  });

  const repository = new PostgresCrossSpaceReadRepository(database);
  const grants = await repository.pendingForChannel({
    requestId: "req-gd",
    channelId: "channel-home",
    viewerUserId: "user-1",
  });

  assert.equal(grants.length, 1);
  assert.equal(grants[0].id, "csr_1");
  assert.equal(noticeListAttempts, 2, "notice list single_read replays once after 08006");
  assert.equal(grantReadAttempts, 2, "grant read single_read replays once after 08006");
  assert.equal(executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "COMMIT"), false,
    "pendingForChannel and read must skip BEGIN/COMMIT");
  assert.ok(checkouts.some((checkout) => checkout.destroyed), "stalled checkouts are destroyed before retry");
});

test("pendingForChannel refuses unauthorized viewers without leaking notices", async () => {
  const { database } = createHarness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_notices")) {
      return { rows: placedRows([{ channel_authorized: false, notice_rows: [] }]), rowCount: 1 };
    }
    return undefined;
  });

  const repository = new PostgresCrossSpaceReadRepository(database);
  await assert.rejects(() => repository.pendingForChannel({
    requestId: "req-unauth",
    channelId: "channel-home",
    viewerUserId: "stranger",
  }), (error) => error.code === "channel_not_found" && error.status === 404);
});

test("proveRun runs lock-free single_read queries and recovers from 08006", async () => {
  let runReadAttempts = 0;
  const grantRow = makeGrantRow();
  const { database, executed } = createHarness(({ text }) => {
    if (text.includes("FROM control.entity_space_routes")) {
      return {
        rows: [{
          entity_kind: "run",
          entity_id: "channel-home:1#1",
          space_id: "space-home",
          shard_id: "shard-0",
          placement_epoch: 1,
          entity_version: 1,
          route_version: 1,
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.runs r JOIN data.instances i")) {
      runReadAttempts += 1;
      if (runReadAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          owner_user_id: "user-1",
          channel_id: "channel-home",
          status: "running",
          metadata_json: { executionKey: "exec-1", agentName: "agent" },
          instance_id: "channel-home:1",
          agent_name: "agent",
        }]),
        rowCount: 1,
      };
    }
    const access = answerLockFreeRegisteredRun(text, {
      runId: "channel-home:1#1",
      spaceId: "space-home",
      channelId: "channel-home",
      ownerUserId: "user-1",
    });
    if (access) return access;
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2")) {
      return { rows: placedRows([grantRow]), rowCount: 1 };
    }
    return undefined;
  });

  const repository = new PostgresCrossSpaceReadRepository(database);
  const result = await repository.read({
    requestId: "req-agent-read",
    spaceId: "space-target",
    grantId: "csr_1",
    principal: {
      kind: "agent",
      proof: {
        agentId: "channel-home:1",
        runId: "channel-home:1#1",
        instanceId: "channel-home:1",
        executionKey: "exec-1",
        channelId: "channel-home",
        spaceId: "space-home",
      },
    },
  });

  assert.equal(result.id, "csr_1");
  assert.equal(runReadAttempts, 2);
  assert.equal(executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "COMMIT"), false,
    "proveRun and read must skip BEGIN/COMMIT");
});

test("inSpace write transactions replay once on pre-COMMIT 08006/55P03 and never replay COMMIT uncertainty", async () => {
  const decidedRow = makeGrantRow({ status: "denied", decided_at: new Date().toISOString(), version: 2 });

  for (const makeFailure of [originLostError, lockTimeoutError]) {
    let lockAttempts = 0;
    const { database } = createHarness(({ text }) => {
      if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 LIMIT 1\n        FOR UPDATE")) {
        lockAttempts += 1;
        if (lockAttempts === 1) throw makeFailure();
        return { rows: [makeGrantRow()], rowCount: 1 };
      }
      if (text.includes("SET status=$3,decided_at=$4,version=version+1")) {
        return { rows: [decidedRow], rowCount: 1 };
      }
      return undefined;
    });

    const result = await new PostgresCrossSpaceReadRepository(database).decide({
      requestId: "req-decide-retry",
      spaceId: "space-target",
      grantId: "csr_1",
      ownerUserId: "user-1",
      action: "deny",
    });
    assert.equal(result.status, "denied");
    assert.equal(lockAttempts, 2);
  }

  let commitAttempts = 0;
  const { database: unknownCommitDb } = createHarness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 LIMIT 1\n        FOR UPDATE")) {
      return { rows: [makeGrantRow()], rowCount: 1 };
    }
    if (text.includes("SET status=$3,decided_at=$4,version=version+1")) {
      return { rows: [decidedRow], rowCount: 1 };
    }
    if (text === "COMMIT") {
      commitAttempts += 1;
      throw originLostError();
    }
    return undefined;
  });

  await assert.rejects(() => new PostgresCrossSpaceReadRepository(unknownCommitDb).decide({
    requestId: "req-commit-unknown",
    spaceId: "space-target",
    grantId: "csr_1",
    ownerUserId: "user-1",
    action: "deny",
  }), (error) => error instanceof DatabaseCommitUnknownError);
  assert.equal(commitAttempts, 1, "COMMIT uncertainty must never be blindly replayed");
});

test("PostgresSupportHandoffRepository reads run as single_read and recover from 08006", async () => {
  let loadAttempts = 0;
  let adminAttempts = 0;
  const future = new Date(Date.now() + 60 * 60_000).toISOString();
  const now = new Date().toISOString();
  const { database, executed } = createHarness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 AND grantee='space'")) {
      loadAttempts += 1;
      if (loadAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          grant_id: "csr_s1",
          space_id: "space-target",
          channel_id: "channel-target",
          owner_user_id: "customer-1",
          source_space_id: "space-support",
          source_channel_id: "support-handoff:csr_s1",
          status: "approved",
          reason: "help",
          parts: ["messages"],
          read_count: 0,
          requested_at: now,
          expires_at: future,
          last_read_at: null,
        }]),
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.space_members\n      WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin')")) {
      adminAttempts += 1;
      if (adminAttempts === 1) throw originLostError();
      return { rows: placedRows([{ "?column?": 1 }]), rowCount: 1 };
    }
    return undefined;
  });

  const result = await new PostgresSupportHandoffRepository(database).readHandoff({
    requestId: "req-handoff-read",
    spaceId: "space-target",
    grantId: "csr_s1",
    viewer: { kind: "user", id: "admin-1" },
  });
  assert.equal(result.viewerRole, "admin");
  assert.equal(loadAttempts, 2);
  assert.equal(adminAttempts, 2);
  assert.equal(executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "COMMIT"), false,
    "readHandoff must skip BEGIN/COMMIT");
});
