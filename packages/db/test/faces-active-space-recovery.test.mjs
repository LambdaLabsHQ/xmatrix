import assert from "node:assert/strict";
import test from "node:test";

import {
  DatabaseCommitUnknownError,
  inActiveSpace,
  PostgresChannelSharingRepository,
  PostgresGovernanceRepository,
  PostgresPageMigrationRepository,
  PostgresPageRepository,
  PostgresSpaceSecretRepository,
  readAgentFaces,
} from "../dist/index.js";
import {
  answerLockFreeRegisteredRun,
  createRecoveryHarness,
  lockTimeoutError,
  originLostError,
  placedRows,
} from "./recovery-harness.fixture.mjs";

const SECRET_MATERIAL = "a".repeat(64);

function createHarness(answer) {
  return createRecoveryHarness(answer, {
    applicationName: "xmatrix-faces-active-space-test",
    defaultSpaceId: "space-home",
  });
}

function assertNoExplicitTransaction(executed, label) {
  assert.equal(
    executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "BEGIN" || entry.text === "COMMIT"),
    false,
    `${label} must skip BEGIN/COMMIT`,
  );
}

test("readAgentFaces with empty instanceIds runs placed single_read and recovers from 08006 (XMATRIX-HUB-GG)", async () => {
  let memberAttempts = 0;
  const { database, executed, checkouts } = createHarness(({ text }) => {
    if (text.includes("FROM data.space_members")) {
      memberAttempts += 1;
      if (memberAttempts === 1) throw originLostError();
      return { rows: placedRows([{ role: "member" }]), rowCount: 1 };
    }
    return undefined;
  });

  const faces = await readAgentFaces(database, {
    requestId: "req-gg-empty",
    spaceId: "space-home",
    userId: "user-1",
    instanceIds: [],
  });

  assert.deepEqual(faces, []);
  assert.equal(memberAttempts, 2, "membership single_read replays once after 08006");
  assertNoExplicitTransaction(executed, "readAgentFaces (empty)");
  assert.ok(checkouts.some((checkout) => checkout.destroyed), "stalled checkout is destroyed before retry");
});

test("readAgentFaces with instanceIds uses one CTE placed single_read and recovers from 08006 (XMATRIX-HUB-GG)", async () => {
  let cteAttempts = 0;
  const { database, executed, checkouts } = createHarness(({ text }) => {
    if (text.includes("WITH member AS") && text.includes("FROM data.instances instance")) {
      cteAttempts += 1;
      if (cteAttempts === 1) throw originLostError();
      return {
        rows: placedRows([
          { instance_id: "chan-1:1", harness: "claude_code" },
          { instance_id: "chan-2:1", harness: "custom" },
        ]),
        rowCount: 2,
      };
    }
    return undefined;
  });

  const faces = await readAgentFaces(database, {
    requestId: "req-gg-cte",
    spaceId: "space-home",
    userId: "user-1",
    instanceIds: ["chan-1:1", "chan-2:1", "chan-3:1"],
  });

  assert.equal(cteAttempts, 2, "CTE single_read replays once after 08006");
  assert.equal(faces.length, 3);
  assert.equal(faces[0].id, "chan-1:1");
  assert.match(faces[0].imageUrl, /^\/agent-vendors\//u);
  assert.deepEqual(faces.slice(1), [
    { id: "chan-2:1", imageUrl: null },
    { id: "chan-3:1", imageUrl: null },
  ]);
  assertNoExplicitTransaction(executed, "readAgentFaces (CTE)");
  assert.ok(checkouts.some((checkout) => checkout.destroyed), "stalled checkout is destroyed before retry");
});

test("readAgentFaces refuses non-members with 404 space_not_found for both empty and non-empty instanceIds", async () => {
  const { database } = createHarness(({ text }) => {
    if (text.includes("FROM data.space_members")) {
      return { rows: placedRows([]), rowCount: 0 };
    }
    return undefined;
  });

  await assert.rejects(
    () => readAgentFaces(database, { requestId: "req-gg-404-empty", spaceId: "space-home", userId: "outsider", instanceIds: [] }),
    (error) => error.code === "space_not_found" && error.status === 404,
  );
  await assert.rejects(
    () => readAgentFaces(database, { requestId: "req-gg-404-list", spaceId: "space-home", userId: "outsider", instanceIds: ["chan-1:1"] }),
    (error) => error.code === "space_not_found" && error.status === 404,
  );
});

test("PostgresGovernanceRepository reads use single_read and update replays before COMMIT but never on COMMIT loss", async () => {
  let readAttempts = 0;
  let roleAttempts = 0;
  const readHarness = createHarness(({ text }) => {
    if (text.includes("FROM data.spaces WHERE space_id=$1")) {
      readAttempts += 1;
      if (readAttempts === 1) throw originLostError();
      return { rows: placedRows([{ owner_user_id: "user-1", metadata_json: { openParticipation: true } }]), rowCount: 1 };
    }
    if (text.includes("SELECT role FROM data.space_members")) {
      roleAttempts += 1;
      if (roleAttempts === 1) throw originLostError();
      return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    }
    return undefined;
  });

  const gov = new PostgresGovernanceRepository(readHarness.database);
  const state = await gov.read({ requestId: "req-gov-read", spaceId: "space-home" });
  const role = await gov.roleOf({ requestId: "req-gov-role", spaceId: "space-home", userId: "user-1" });
  assert.equal(state.openParticipation, true);
  assert.equal(role, "owner");
  assert.equal(readAttempts, 2);
  assert.equal(roleAttempts, 2);
  assertNoExplicitTransaction(readHarness.executed, "governance read/roleOf");

  let lockAttempts = 0;
  const retryHarness = createHarness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("FOR UPDATE")) {
      lockAttempts += 1;
      if (lockAttempts === 1) throw lockTimeoutError();
      return { rows: [{ owner_user_id: "user-1", metadata_json: {} }], rowCount: 1 };
    }
    if (text.includes("UPDATE data.spaces SET metadata_json=")) return { rows: [], rowCount: 1 };
    return undefined;
  });
  const updated = await new PostgresGovernanceRepository(retryHarness.database).update({
    requestId: "req-gov-update",
    spaceId: "space-home",
    userId: "user-1",
    openParticipation: true,
  });
  assert.equal(updated.openParticipation, true);
  assert.equal(lockAttempts, 2, "update replays once on fresh checkout after 55P03");

  let updateRuns = 0;
  const commitLossHarness = createHarness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("FOR UPDATE")) return { rows: [{ owner_user_id: "user-1", metadata_json: {} }], rowCount: 1 };
    if (text.includes("UPDATE data.spaces SET metadata_json=")) {
      updateRuns += 1;
      return { rows: [], rowCount: 1 };
    }
    if (text === "COMMIT") throw originLostError();
    return undefined;
  });
  await assert.rejects(
    () => new PostgresGovernanceRepository(commitLossHarness.database).update({
      requestId: "req-gov-commit-loss",
      spaceId: "space-home",
      userId: "user-1",
      openParticipation: false,
    }),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(updateRuns, 1, "COMMIT 08006 must never replay");
});

test("PostgresSpaceSecretRepository lock-free reads use single_read and inChannelSpace writes replay before COMMIT", async () => {
  const now = new Date().toISOString();
  let listAttempts = 0;
  let runListAttempts = 0;
  let policyAttempts = 0;
  let admissionAttempts = 0;
  const readHarness = createHarness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) {
      return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    }
    if (text.includes("FROM data.space_secrets s") && text.includes("ORDER BY s.secret_ref LIMIT $3")) {
      listAttempts += 1;
      if (listAttempts === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 0 };
    }
    if (text.includes("FROM data.runs r JOIN data.instances i")) {
      return {
        rows: placedRows([{
          owner_user_id: "user-1",
          channel_id: "channel-home",
          run_status: "running",
          execution_key: "exec-1",
          instance_channel_id: "channel-home",
          instance_status: "online",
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
    if (text.includes("LEFT JOIN data.run_secret_approvals a")) {
      runListAttempts += 1;
      if (runListAttempts === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 0 };
    }
    if (text.includes("FROM data.space_admission_policies sap")) {
      policyAttempts += 1;
      if (policyAttempts === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 0 };
    }
    if (text.includes("FROM data.space_admission_policies p JOIN data.space_members m")) {
      admissionAttempts += 1;
      if (admissionAttempts === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 0 };
    }
    return undefined;
  });

  const secrets = new PostgresSpaceSecretRepository(readHarness.database, SECRET_MATERIAL);
  const run = {
    runId: "channel-home:1#1",
    ownerUserId: "user-1",
    spaceId: "space-home",
    channelId: "channel-home",
    instanceId: "channel-home:1",
    executionKey: "exec-1",
  };
  assert.deepEqual(await secrets.list({ spaceId: "space-home", userId: "user-1" }), { secrets: [], canManage: true });
  assert.deepEqual(await secrets.runList(run), { spaceId: "space-home", secrets: [] });
  assert.deepEqual(await secrets.admissionPolicy({ spaceId: "space-home", userId: "user-1" }), { canAdopt: true });
  assert.deepEqual(await secrets.runAdmission(run), {});
  assert.equal(listAttempts, 2);
  assert.equal(runListAttempts, 2);
  assert.equal(policyAttempts, 2);
  assert.equal(admissionAttempts, 2);
  assertNoExplicitTransaction(readHarness.executed, "space-secret reads");

  let approveAttempts = 0;
  const writeHarness = createHarness(({ text }) => {
    if (text.includes("FROM control.channel_space_routes") && text.includes("JOIN control.space_placement")) {
      return {
        rows: [{
          channel_id: "channel-home",
          space_id: "space-home",
          shard_id: "shard-0",
          placement_epoch: 1,
          entity_version: 1,
          placement_space_id: "space-home",
          placement_shard_id: "shard-0",
          placement_placement_epoch: 1,
          placement_state: "active",
          placement_target_shard_id: null,
          placement_plan_class: "test",
        }],
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.runs") && text.includes("WHERE run_id=$1 AND channel_id=$2")) return { rows: [{ 1: 1 }], rowCount: 1 };
    if (text.includes("SELECT role FROM data.space_members")) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("SELECT 1 FROM data.space_secrets")) {
      approveAttempts += 1;
      if (approveAttempts === 1) throw originLostError();
      return { rows: [{ 1: 1 }], rowCount: 1 };
    }
    if (text.includes("INSERT INTO data.run_secret_approvals")) return { rows: [], rowCount: 1 };
    if (text.includes("SELECT m.role,") && text.includes("AS readable")) {
      return {
        rows: [{
          role: "owner",
          space_id: "space-home",
          secret_ref: "api-token",
          env_name: "API_TOKEN",
          description: null,
          access: "ask",
          created_by_user_id: "user-1",
          created_at: now,
          updated_at: now,
          readable: true,
        }],
        rowCount: 1,
      };
    }
    return undefined;
  });

  const status = await new PostgresSpaceSecretRepository(writeHarness.database, SECRET_MATERIAL).approve({
    userId: "user-1",
    runId: "channel-home:1#1",
    channelId: "channel-home",
    secretRef: "api-token",
  });
  assert.equal(status.readable, true);
  assert.equal(approveAttempts, 2, "inChannelSpace write replays once before COMMIT after 08006");
});

test("PostgresChannelSharingRepository reads use single_read and writes replay before COMMIT", async () => {
  const now = new Date().toISOString();
  let sharingAttempts = 0;
  const readHarness = createHarness(({ text }) => {
    if (text.includes("FROM data.channels c") && text.includes("JOIN data.space_members member")) {
      sharingAttempts += 1;
      if (sharingAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          channel_id: "channel-home",
          space_id: "space-home",
          name: "General",
          mode: "open",
          published_at: null,
          public_id: "pub123456789",
          public_slug: null,
          public_history_enabled: false,
          agent_suggest_only: false,
          updated_at: now,
          role: "member",
        }]),
        rowCount: 1,
      };
    }
    return undefined;
  });

  const sharing = await new PostgresChannelSharingRepository(readHarness.database).sharing({
    requestId: "req-share-read",
    spaceId: "space-home",
    channelId: "channel-home",
    actorUserId: "user-1",
  });
  assert.equal(sharing.publicId, "pub123456789");
  assert.equal(sharingAttempts, 2);
  assertNoExplicitTransaction(readHarness.executed, "channel-sharing.read");
});

test("PostgresPageMigrationRepository.get and PostgresPageRepository lock-free reads use single_read", async () => {
  let migrationAttempts = 0;
  let existsAttempts = 0;
  let readStateAttempts = 0;
  const harness = createHarness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) {
      return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    }
    if (text.includes("FROM data.page_migrations")) {
      migrationAttempts += 1;
      if (migrationAttempts === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 0 };
    }
    if (text.includes("SELECT 1 FROM data.pages WHERE space_id=$1 AND page_id=$2")) {
      existsAttempts += 1;
      if (existsAttempts === 1) throw originLostError();
      return { rows: placedRows([{ 1: 1 }]), rowCount: 1 };
    }
    if (text.includes("FROM data.pages p")) {
      return {
        rows: placedRows([{
          page_id: "page-1",
          parent_page_id: null,
          access_mode: "open",
          head_revision: 3,
          agent_suggest_only: false,
          storage_mode: "markdown",
          title: "Home",
          has_mirrored_body: true,
          position: "a0",
          updated_at: new Date().toISOString(),
          version: 1,
          published_at: null,
          public_id: "pubpage12345",
          public_slug: null,
          public_history_enabled: false,
          summary: null,
          summary_revision: null,
          summary_at: null,
          actor_access: null,
          is_governance: false,
        }]),
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.page_reads WHERE space_id=$1 AND page_id=$2 AND user_id=$3")) {
      readStateAttempts += 1;
      if (readStateAttempts === 1) throw originLostError();
      return { rows: placedRows([{ revision: "3" }]), rowCount: 1 };
    }
    return undefined;
  });

  const migration = await new PostgresPageMigrationRepository(harness.database).get({
    requestId: "req-mig-get",
    spaceId: "space-home",
    principal: { kind: "user", id: "user-1" },
  });
  assert.equal(migration.state, "none");

  const pages = new PostgresPageRepository(harness.database);
  assert.equal(await pages.exists({ requestId: "req-page-exists", spaceId: "space-home", pageId: "page-1" }), true);
  assert.deepEqual(
    await pages.readState({
      requestId: "req-page-read-state",
      spaceId: "space-home",
      pageId: "page-1",
      principal: { kind: "user", id: "user-1" },
    }),
    { revision: 3 },
  );
  assert.equal(migrationAttempts, 2);
  assert.equal(existsAttempts, 2);
  assert.equal(readStateAttempts, 2);
  assertNoExplicitTransaction(harness.executed, "page/migration reads");
});

test("inActiveSpace replays once before COMMIT on 08006/55P03 and never replays COMMIT uncertainty", async () => {
  let writeAttempts = 0;
  const replayHarness = createHarness(({ text }) => {
    if (text === "UPDATE data.spaces SET version = version + 1 WHERE space_id = $1") {
      writeAttempts += 1;
      if (writeAttempts === 1) throw originLostError();
      return { rows: [], rowCount: 1 };
    }
    return undefined;
  });

  const ok = await inActiveSpace(
    replayHarness.database,
    { requestId: "req-in-active-replay", operation: "test.write", spaceId: "space-home" },
    Error,
    async (tx) => {
      await tx.query({
        name: "test_write_v1",
        text: "UPDATE data.spaces SET version = version + 1 WHERE space_id = $1",
        values: ["space-home"],
        maxRows: 0,
      });
      return "done";
    },
  );
  assert.equal(ok, "done");
  assert.equal(writeAttempts, 2);

  let commitUnknownAttempts = 0;
  const commitHarness = createHarness(({ text }) => {
    if (text === "UPDATE data.spaces SET version = version + 1 WHERE space_id = $1") {
      commitUnknownAttempts += 1;
      return { rows: [], rowCount: 1 };
    }
    if (text === "COMMIT") throw originLostError();
    return undefined;
  });
  await assert.rejects(
    () => inActiveSpace(
      commitHarness.database,
      { requestId: "req-in-active-commit", operation: "test.commit-loss", spaceId: "space-home" },
      Error,
      async (tx) => {
        await tx.query({
          name: "test_write_v1",
          text: "UPDATE data.spaces SET version = version + 1 WHERE space_id = $1",
          values: ["space-home"],
          maxRows: 0,
        });
      },
    ),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(commitUnknownAttempts, 1, "COMMIT 08006 must not replay");
});
