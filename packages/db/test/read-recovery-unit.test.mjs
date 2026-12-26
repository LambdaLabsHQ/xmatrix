import assert from "node:assert/strict";
import test from "node:test";

import {
  AppControlError,
  clearChannelAboutSchedule,
  DatabaseCommitUnknownError,
  databaseFailureEvidence,
  deferChannelAboutSchedule,
  getMachineName,
  inActiveSpace,
  MessageAuthorityError,
  PostgresAppCredentialRepository,
  PostgresChannelSharingRepository,
  PostgresCrossSpaceReadRepository,
  PostgresGovernanceRepository,
  PostgresMessageRepository,
  PostgresNornProgramRepository,
  PostgresPageMigrationRepository,
  PostgresPageRepository,
  PostgresRegistrationRebornRepository,
  PostgresRuntimeRepository,
  PostgresSpaceControlRepository,
  PostgresSpaceSecretRepository,
  PostgresSupportHandoffRepository,
  PostgresWorkspaceRepository,
  readAgentFaces,
  readChannelAboutSchedule,
  readCodexVoiceActionStatus,
  readDeletedConversations,
  readMessageNornPrograms,
  readNornRequest,
  readPageNornPrograms,
  readWaitingNornPrograms,
  scheduleChannelAboutUpdate,
} from "../dist/index.js";
import { listRetirableCompletedPageNorns } from "../dist/norn-programs.js";
import { PostgresMachineLifecycleRepository } from "../dist/runtime-lifecycle-control.js";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";
import {
  answerLockFreeRegisteredRun,
  assertNoExplicitTransaction,
  createRecoveryHarness,
  lockTimeoutError,
  originLostError,
  placedRows,
} from "./recovery-harness.fixture.mjs";
import {
  assertLockFreeSingleReads,
  EMPTY_PLACED_SINGLE_READ_ROW,
  failFirstCall,
  placedCommitFenceRows,
  placedReadWireDatabase,
  placedSingleReadRow,
  wireRecoveryDatabase,
} from "./wire-recovery.fixture.mjs";

const NOW = "2026-12-21T14:39:46.000Z";
const SECRET_MATERIAL = "a".repeat(64);
const harness = (answer, name = "xmatrix-recovery-test") =>
  createRecoveryHarness(answer, { applicationName: name, defaultSpaceId: "space-home" });

function makeGrantRow(overrides = {}) {
  const future = new Date(Date.now() + 60 * 60_000).toISOString();
  const now = new Date().toISOString();
  return {
    grant_id: "csr_1", space_id: "space-target", channel_id: "channel-target", scope: "channel",
    owner_user_id: "user-1", agent_id: "channel-home:1", agent_name: "agent", run_id: "channel-home:1#1",
    instance_id: "channel-home:1", source_space_id: "space-home", source_channel_id: "channel-home",
    notice_message_id: null, status: "pending", reason: "debug", version: 1, read_count: 0,
    requested_at: now, decided_at: null, expires_at: future, last_read_at: null, ...overrides,
  };
}

test("cross-space read and support handoff single_read recovery, authorization, and write replay", async () => {
  // pendingForChannel single_read + 08006 replay + unauthorized 404.
  let noticeAttempts = 0;
  let grantAttempts = 0;
  const grantRow = makeGrantRow();
  const pendingH = harness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_notices")) {
      if (++noticeAttempts === 1) throw originLostError();
      return { rows: placedRows([{ channel_authorized: true, notice_rows: [{ grant_id: grantRow.grant_id, grant_space_id: grantRow.space_id }] }]), rowCount: 1 };
    }
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2")) {
      if (++grantAttempts === 1) throw originLostError();
      return { rows: placedRows([grantRow]), rowCount: 1 };
    }
    return undefined;
  });
  const grants = await new PostgresCrossSpaceReadRepository(pendingH.database).pendingForChannel({
    requestId: "req-gd", channelId: "channel-home", viewerUserId: "user-1",
  });
  assert.deepEqual([grants.length, grants[0].id, noticeAttempts, grantAttempts], [1, "csr_1", 2, 2]);
  assertNoExplicitTransaction(pendingH.executed, "pendingForChannel");
  assert.ok(pendingH.checkouts.some((c) => c.destroyed));

  const unauthH = harness(({ text }) => text.includes("FROM data.cross_space_read_notices")
    ? { rows: placedRows([{ channel_authorized: false, notice_rows: [] }]), rowCount: 1 } : undefined);
  await assert.rejects(() => new PostgresCrossSpaceReadRepository(unauthH.database).pendingForChannel({
    requestId: "req-unauth", channelId: "channel-home", viewerUserId: "stranger",
  }), (err) => err.code === "channel_not_found" && err.status === 404);

  // proveRun lock-free single_read + 08006 replay.
  let runAttempts = 0;
  const proveH = harness(({ text }) => {
    if (text.includes("FROM control.entity_space_routes")) {
      return { rows: [{ entity_kind: "run", entity_id: "channel-home:1#1", space_id: "space-home", shard_id: "shard-0", placement_epoch: 1, entity_version: 1, route_version: 1 }], rowCount: 1 };
    }
    if (text.includes("FROM data.runs r JOIN data.instances i")) {
      if (++runAttempts === 1) throw originLostError();
      return { rows: placedRows([{ owner_user_id: "user-1", channel_id: "channel-home", status: "running", metadata_json: { executionKey: "exec-1", agentName: "agent" }, instance_id: "channel-home:1", agent_name: "agent" }]), rowCount: 1 };
    }
    const access = answerLockFreeRegisteredRun(text, { runId: "channel-home:1#1", spaceId: "space-home", channelId: "channel-home", ownerUserId: "user-1" });
    if (access) return access;
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2")) return { rows: placedRows([grantRow]), rowCount: 1 };
    return undefined;
  });
  const proved = await new PostgresCrossSpaceReadRepository(proveH.database).read({
    requestId: "req-agent-read", spaceId: "space-target", grantId: "csr_1",
    principal: { kind: "agent", proof: { agentId: "channel-home:1", runId: "channel-home:1#1", instanceId: "channel-home:1", executionKey: "exec-1", channelId: "channel-home", spaceId: "space-home" } },
  });
  assert.deepEqual([proved.id, runAttempts], ["csr_1", 2]);
  assertNoExplicitTransaction(proveH.executed, "proveRun");

  // inSpace decide write replays once on pre-COMMIT 08006/55P03 and never replays COMMIT loss.
  const decidedRow = makeGrantRow({ status: "denied", decided_at: new Date().toISOString(), version: 2 });
  for (const makeFailure of [originLostError, lockTimeoutError]) {
    let lockAttempts = 0;
    const h = harness(({ text }) => {
      if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 LIMIT 1\n        FOR UPDATE")) {
        if (++lockAttempts === 1) throw makeFailure();
        return { rows: [makeGrantRow()], rowCount: 1 };
      }
      if (text.includes("SET status=$3,decided_at=$4,version=version+1")) return { rows: [decidedRow], rowCount: 1 };
      return undefined;
    });
    const res = await new PostgresCrossSpaceReadRepository(h.database).decide({
      requestId: "req-decide-retry", spaceId: "space-target", grantId: "csr_1", ownerUserId: "user-1", action: "deny",
    });
    assert.deepEqual([res.status, lockAttempts], ["denied", 2]);
  }
  let commitAttempts = 0;
  const commitH = harness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 LIMIT 1\n        FOR UPDATE")) return { rows: [makeGrantRow()], rowCount: 1 };
    if (text.includes("SET status=$3,decided_at=$4,version=version+1")) return { rows: [decidedRow], rowCount: 1 };
    if (text === "COMMIT") { commitAttempts += 1; throw originLostError(); }
    return undefined;
  });
  await assert.rejects(() => new PostgresCrossSpaceReadRepository(commitH.database).decide({
    requestId: "req-commit-unknown", spaceId: "space-target", grantId: "csr_1", ownerUserId: "user-1", action: "deny",
  }), DatabaseCommitUnknownError);
  assert.equal(commitAttempts, 1);

  // SupportHandoffRepository.readHandoff single_read + 08006 replay.
  let loadAttempts = 0;
  let adminAttempts = 0;
  const future = new Date(Date.now() + 60 * 60_000).toISOString();
  const handoffH = harness(({ text }) => {
    if (text.includes("FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 AND grantee='space'")) {
      if (++loadAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          grant_id: "csr_s1", space_id: "space-target", channel_id: "channel-target", owner_user_id: "customer-1",
          source_space_id: "space-support", source_channel_id: "support-handoff:csr_s1", status: "approved",
          reason: "help", parts: ["messages"], read_count: 0, requested_at: NOW, expires_at: future, last_read_at: null,
        }]),
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.space_members\n      WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin')")) {
      if (++adminAttempts === 1) throw originLostError();
      return { rows: placedRows([{ "?column?": 1 }]), rowCount: 1 };
    }
    return undefined;
  });
  const handoff = await new PostgresSupportHandoffRepository(handoffH.database).readHandoff({
    requestId: "req-handoff-read", spaceId: "space-target", grantId: "csr_s1", viewer: { kind: "user", id: "admin-1" },
  });
  assert.deepEqual([handoff.viewerRole, loadAttempts, adminAttempts], ["admin", 2, 2]);
  assertNoExplicitTransaction(handoffH.executed, "readHandoff");
});

test("faces, governance, space-secrets, channel-sharing, page/migration reads, and inActiveSpace recovery", async () => {
  // readAgentFaces empty, CTE, and non-member 404.
  let memberAttempts = 0;
  const emptyFacesH = harness(({ text }) => {
    if (text.includes("FROM data.space_members")) {
      if (++memberAttempts === 1) throw originLostError();
      return { rows: placedRows([{ role: "member" }]), rowCount: 1 };
    }
    return undefined;
  });
  assert.deepEqual(await readAgentFaces(emptyFacesH.database, { requestId: "req-gg-empty", spaceId: "space-home", userId: "user-1", instanceIds: [] }), []);
  assert.equal(memberAttempts, 2);
  assertNoExplicitTransaction(emptyFacesH.executed, "readAgentFaces (empty)");
  assert.ok(emptyFacesH.checkouts.some((c) => c.destroyed));

  let cteAttempts = 0;
  const cteFacesH = harness(({ text }) => {
    if (text.includes("WITH member AS") && text.includes("FROM data.instances instance")) {
      if (++cteAttempts === 1) throw originLostError();
      return { rows: placedRows([{ instance_id: "chan-1:1", harness: "claude_code" }, { instance_id: "chan-2:1", harness: "custom" }]), rowCount: 2 };
    }
    return undefined;
  });
  const faces = await readAgentFaces(cteFacesH.database, { requestId: "req-gg-cte", spaceId: "space-home", userId: "user-1", instanceIds: ["chan-1:1", "chan-2:1", "chan-3:1"] });
  assert.equal(cteAttempts, 2);
  assert.match(faces[0].imageUrl, /^\/agent-vendors\//u);
  assert.deepEqual(faces.slice(1), [{ id: "chan-2:1", imageUrl: null }, { id: "chan-3:1", imageUrl: null }]);
  assertNoExplicitTransaction(cteFacesH.executed, "readAgentFaces (CTE)");

  const outsiderH = harness(({ text }) => text.includes("FROM data.space_members") ? { rows: placedRows([]), rowCount: 0 } : undefined);
  for (const instanceIds of [[], ["chan-1:1"]]) {
    await assert.rejects(() => readAgentFaces(outsiderH.database, { requestId: "req-404", spaceId: "space-home", userId: "outsider", instanceIds }),
      (err) => err.code === "space_not_found" && err.status === 404);
  }

  // Governance read/roleOf single_read + update replay on 55P03 + COMMIT loss safety.
  let govRead = 0;
  let govRole = 0;
  const govReadH = harness(({ text }) => {
    if (text.includes("FROM data.spaces WHERE space_id=$1")) {
      if (++govRead === 1) throw originLostError();
      return { rows: placedRows([{ owner_user_id: "user-1", metadata_json: { openParticipation: true } }]), rowCount: 1 };
    }
    if (text.includes("SELECT role FROM data.space_members")) {
      if (++govRole === 1) throw originLostError();
      return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    }
    return undefined;
  });
  const gov = new PostgresGovernanceRepository(govReadH.database);
  assert.equal((await gov.read({ requestId: "req-gov-read", spaceId: "space-home" })).openParticipation, true);
  assert.equal(await gov.roleOf({ requestId: "req-gov-role", spaceId: "space-home", userId: "user-1" }), "owner");
  assert.deepEqual([govRead, govRole], [2, 2]);
  assertNoExplicitTransaction(govReadH.executed, "governance reads");

  let govLock = 0;
  const govRetryH = harness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("FOR UPDATE")) { if (++govLock === 1) throw lockTimeoutError(); return { rows: [{ owner_user_id: "user-1", metadata_json: {} }], rowCount: 1 }; }
    if (text.includes("UPDATE data.spaces SET metadata_json=")) return { rows: [], rowCount: 1 };
    return undefined;
  });
  assert.equal((await new PostgresGovernanceRepository(govRetryH.database).update({ requestId: "req-gov-upd", spaceId: "space-home", userId: "user-1", openParticipation: true })).openParticipation, true);
  assert.equal(govLock, 2);

  let govRuns = 0;
  const govCommitH = harness(({ text }) => {
    if (text === "COMMIT") throw originLostError();
    if (text.includes("SELECT role FROM data.space_members")) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("FOR UPDATE")) return { rows: [{ owner_user_id: "user-1", metadata_json: {} }], rowCount: 1 };
    if (text.includes("UPDATE data.spaces SET metadata_json=")) { govRuns += 1; return { rows: [], rowCount: 1 }; }
    return undefined;
  });
  await assert.rejects(() => new PostgresGovernanceRepository(govCommitH.database).update({ requestId: "req-gov-cl", spaceId: "space-home", userId: "user-1", openParticipation: false }),
    DatabaseCommitUnknownError);
  assert.equal(govRuns, 1);

  // SpaceSecretRepository reads + approve write replay.
  const run = { runId: "channel-home:1#1", ownerUserId: "user-1", spaceId: "space-home", channelId: "channel-home", instanceId: "channel-home:1", executionKey: "exec-1" };
  const secretCounts = { list: 0, runList: 0, policy: 0, admission: 0 };
  const secretReadH = harness(({ text }) => {
    if (text.includes("LEFT JOIN data.run_secret_approvals a")) { if (++secretCounts.runList === 1) throw originLostError(); return { rows: placedRows([]), rowCount: 0 }; }
    const access = answerLockFreeRegisteredRun(text, run);
    if (access) return access;
    if (text.includes("SELECT role FROM data.space_members")) return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    if (text.includes("FROM data.space_secrets s") && text.includes("ORDER BY s.secret_ref LIMIT $3")) { if (++secretCounts.list === 1) throw originLostError(); return { rows: placedRows([]), rowCount: 0 }; }
    if (text.includes("FROM data.runs r JOIN data.instances i")) return { rows: placedRows([{ owner_user_id: run.ownerUserId, channel_id: run.channelId, run_status: "running", execution_key: run.executionKey, instance_channel_id: run.channelId, instance_status: "online" }]), rowCount: 1 };
    if (text.includes("FROM data.space_admission_policies sap")) { if (++secretCounts.policy === 1) throw originLostError(); return { rows: placedRows([]), rowCount: 0 }; }
    if (text.includes("FROM data.space_admission_policies p JOIN data.space_members m")) { if (++secretCounts.admission === 1) throw originLostError(); return { rows: placedRows([]), rowCount: 0 }; }
    return undefined;
  });
  const secrets = new PostgresSpaceSecretRepository(secretReadH.database, SECRET_MATERIAL);
  assert.deepEqual(await secrets.list({ spaceId: "space-home", userId: "user-1" }), { secrets: [], canManage: true });
  assert.deepEqual(await secrets.runList(run), { spaceId: "space-home", secrets: [] });
  assert.deepEqual(await secrets.admissionPolicy({ spaceId: "space-home", userId: "user-1" }), { canAdopt: true });
  assert.deepEqual(await secrets.runAdmission(run), {});
  assert.deepEqual(secretCounts, { list: 2, runList: 2, policy: 2, admission: 2 });
  assertNoExplicitTransaction(secretReadH.executed, "space-secret reads");

  let approveAttempts = 0;
  const secretWriteH = harness(({ text }) => {
    if (text.includes("FROM control.channel_space_routes") && text.includes("JOIN control.space_placement")) {
      return { rows: [{ channel_id: "channel-home", space_id: "space-home", shard_id: "shard-0", placement_epoch: 1, entity_version: 1, placement_space_id: "space-home", placement_shard_id: "shard-0", placement_placement_epoch: 1, placement_state: "active", placement_target_shard_id: null, placement_plan_class: "test" }], rowCount: 1 };
    }
    if (text.includes("FROM data.runs") && text.includes("WHERE run_id=$1 AND channel_id=$2")) return { rows: [{ 1: 1 }], rowCount: 1 };
    if (/SELECT role\s+FROM data\.space_members/u.test(text)) return { rows: [{ role: "owner" }], rowCount: 1 };
    if (text.includes("SELECT 1 FROM data.space_secrets")) { if (++approveAttempts === 1) throw originLostError(); return { rows: [{ 1: 1 }], rowCount: 1 }; }
    if (text.includes("INSERT INTO data.run_secret_approvals")) return { rows: [], rowCount: 1 };
    if (text.includes("SELECT m.role,") && text.includes("AS readable")) {
      return { rows: [{ role: "owner", channel_readable: true, space_id: "space-home", secret_ref: "api-token", env_name: "API_TOKEN", description: null, access: "ask", created_by_user_id: "user-1", created_at: NOW, updated_at: NOW, readable: true }], rowCount: 1 };
    }
    return undefined;
  });
  assert.equal((await new PostgresSpaceSecretRepository(secretWriteH.database, SECRET_MATERIAL).approve({ userId: "user-1", runId: "channel-home:1#1", channelId: "channel-home", secretRef: "api-token" })).readable, true);
  assert.equal(approveAttempts, 2);

  // ChannelSharingRepository + PageMigrationRepository.get + PageRepository.exists/readState.
  let sharingAttempts = 0;
  const shareH = harness(({ text }) => {
    if (text.includes("FROM data.channels c") && text.includes("JOIN data.space_members member")) {
      if (++sharingAttempts === 1) throw originLostError();
      return { rows: placedRows([{ channel_id: "channel-home", space_id: "space-home", name: "General", mode: "open", published_at: null, public_id: "pub123456789", public_slug: null, public_history_enabled: false, agent_suggest_only: false, updated_at: NOW, role: "member" }]), rowCount: 1 };
    }
    return undefined;
  });
  assert.equal((await new PostgresChannelSharingRepository(shareH.database).sharing({ requestId: "req-share", spaceId: "space-home", channelId: "channel-home", actorUserId: "user-1" })).publicId, "pub123456789");
  assert.equal(sharingAttempts, 2);
  assertNoExplicitTransaction(shareH.executed, "channel-sharing.read");

  const pageCounts = { mig: 0, exists: 0, state: 0 };
  const pageH = harness(({ text }) => {
    if (text.includes("SELECT role FROM data.space_members")) return { rows: placedRows([{ role: "owner" }]), rowCount: 1 };
    if (text.includes("FROM data.page_migrations")) { if (++pageCounts.mig === 1) throw originLostError(); return { rows: placedRows([]), rowCount: 0 }; }
    if (text.includes("SELECT 1 FROM data.pages WHERE space_id=$1 AND page_id=$2")) { if (++pageCounts.exists === 1) throw originLostError(); return { rows: placedRows([{ 1: 1 }]), rowCount: 1 }; }
    if (text.includes("FROM data.pages p")) {
      return { rows: placedRows([{ page_id: "page-1", parent_page_id: null, access_mode: "open", head_revision: 3, agent_suggest_only: false, storage_mode: "markdown", title: "Home", has_mirrored_body: true, position: "a0", updated_at: NOW, version: 1, published_at: null, public_id: "pubpage12345", public_slug: null, public_history_enabled: false, summary: null, summary_revision: null, summary_at: null, actor_access: null, is_governance: false }]), rowCount: 1 };
    }
    if (text.includes("FROM data.page_reads WHERE space_id=$1 AND page_id=$2 AND user_id=$3")) { if (++pageCounts.state === 1) throw originLostError(); return { rows: placedRows([{ revision: "3" }]), rowCount: 1 }; }
    return undefined;
  });
  assert.equal((await new PostgresPageMigrationRepository(pageH.database).get({ requestId: "req-mig", spaceId: "space-home", principal: { kind: "user", id: "user-1" } })).state, "none");
  const pages = new PostgresPageRepository(pageH.database);
  assert.equal(await pages.exists({ requestId: "req-ex", spaceId: "space-home", pageId: "page-1" }), true);
  assert.deepEqual(await pages.readState({ requestId: "req-rs", spaceId: "space-home", pageId: "page-1", principal: { kind: "user", id: "user-1" } }), { revision: 3 });
  assert.deepEqual(pageCounts, { mig: 2, exists: 2, state: 2 });
  assertNoExplicitTransaction(pageH.executed, "page/migration reads");

  // inActiveSpace pre-COMMIT replay + COMMIT uncertainty safety.
  const runBump = (db, requestId, operation) => inActiveSpace(db, { requestId, operation, spaceId: "space-home" }, Error, async (tx) => {
    await tx.query({ name: "test_write_v1", text: "UPDATE data.spaces SET version = version + 1 WHERE space_id = $1", values: ["space-home"], maxRows: 0 });
    return "done";
  });
  let writeAttempts = 0;
  const replayH = harness(({ text }) => {
    if (text.startsWith("UPDATE data.spaces SET version")) { if (++writeAttempts === 1) throw originLostError(); return { rows: [], rowCount: 1 }; }
    return undefined;
  });
  assert.equal(await runBump(replayH.database, "req-replay", "test.write"), "done");
  assert.equal(writeAttempts, 2);
  let commitRuns = 0;
  const unknownH = harness(({ text }) => {
    if (text === "COMMIT") throw originLostError();
    if (text.startsWith("UPDATE data.spaces SET version")) { commitRuns += 1; return { rows: [], rowCount: 1 }; }
    return undefined;
  });
  await assert.rejects(() => runBump(unknownH.database, "req-cl", "test.commit-loss"), DatabaseCommitUnknownError);
  assert.equal(commitRuns, 1);
});

test("lock-free name, tree, norn, workspace, and terminal-instance reads do not open BEGIN", async () => {
  const resumable = { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1", resumeSessionKey: "resume:owner:channel-1:instance-1" };
  const respond = (q) => ({
    machine_name_get_v1: [{ name: "Workstation" }],
    space_placement_resolve_v1: [activePlacementRow()],
    page_actor_member_v1: [{ role: "owner" }],
    page_tree_access_v7: [{ page_id: "page-1", parent_page_id: null, access_mode: "open", head_revision: 3, agent_suggest_only: false, has_mirrored_body: true, title: "Ops", position: "a", updated_at: "2026-11-15T00:00:00.000Z", version: 1, published_at: null, public_id: null, public_slug: null, public_history_enabled: false, summary: null, summary_revision: null, summary_at: null, actor_access: null, is_governance: false }],
    page_tree_reads_v1: [{ page_id: "page-1", revision: "2" }],
    norn_message_programs_view_v2: [{ program_id: "program-1", channel_id: "channel-1", page_name: "stability", source: "source", state: "running", stop_reason: null, ledger_json: {} }],
    norn_request_view_v3: [{ channel_id: "channel-1", holder: "grok", delivery_message_id: "norn:rabcdefgh23:0", delegated_by_reader: false, request_json: {} }],
    norn_deleted_conversations_v1: [{ channel_id: "gone" }],
    norn_page_programs_v3: [{ page_name: "stability", program_id: "program-1", channel_id: "channel-1", source: "source", state: "running", runs: 1, ledger_json: {} }],
    norn_waiting_programs_v1: [],
    channel_space_directory_resolve_v2: [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 4 }],
    machine_lifecycle_channel_v3: [{ channel_id: "channel-1", space_id: "space-1" }],
    machine_lifecycle_run_lock_v2: [{ run_id: "run-1", owner_user_id: "user-1", channel_id: "channel-1", version: 3, status: "running", metadata_json: resumable, instance_id: "instance-1", instance_status: "online", instance_version: 2, channel_instance_id: 4, agent_name: "Codex" }],
    machine_lifecycle_instance_rest_v2: [{ instance_id: "instance-1" }],
    machine_lifecycle_head_advance_v1: [{ commit_sequence: 15 }],
    machine_lifecycle_terminal_instances_v1: [{ instance_id: "instance-1" }],
    workspace_list_v3: [{ owner_user_id: "user-1", machine_id: "machine-1", canonical_cwd: "/srv/repo", created_at: "2026-11-15T00:00:00.000Z", updated_at: "2026-11-15T00:00:00.000Z", metadata_json: {} }],
    workspace_get_exact_v1: [{ owner_user_id: "user-1", machine_id: "machine-1", canonical_cwd: "/srv/repo", created_at: "2026-11-15T00:00:00.000Z", updated_at: "2026-11-15T00:00:00.000Z", metadata_json: {} }],
  }[q.name] ?? []);

  const db = recordingDatabase(respond);
  assert.deepEqual(await getMachineName(db, { requestId: "name", ownerUserId: "user-1", machineId: "machine-1" }), { machineId: "machine-1", name: "Workstation" });
  const unnamed = recordingDatabase(() => []);
  assert.deepEqual(await getMachineName(unnamed, { requestId: "missing", ownerUserId: "user-1", machineId: "machine-1" }), { machineId: "machine-1", name: null });

  const tree = await new PostgresPageRepository(db).tree({ requestId: "tree", spaceId: "space-1", principal: { kind: "user", id: "user-1" } });
  assert.deepEqual([tree.pages[0].pageId, tree.pages[0].readRevision], ["page-1", 2]);
  assert.equal((await readMessageNornPrograms(db, { requestId: "p", spaceId: "space-1", programId: "program-1", userId: "user-1" }))[0].channelId, "channel-1");
  const nornReq = await readNornRequest(db, { requestId: "r", spaceId: "space-1", requestRef: "ref-1", userId: "user-1" });
  assert.deepEqual([nornReq.holder, nornReq.deliveryMessageId], ["grok", "norn:rabcdefgh23:0"]);
  assert.equal((await readDeletedConversations(db, { requestId: "d", spaceId: "space-1", channelIds: ["gone"] })).has("gone"), true);
  assert.equal((await readPageNornPrograms(db, { requestId: "pp", spaceId: "space-1", pageId: "page-1" }))[0].programId, "program-1");
  assert.deepEqual(await readWaitingNornPrograms(db, { requestId: "w" }), []);

  const ws = new PostgresWorkspaceRepository(db);
  assert.equal((await ws.list({ requestId: "ws-list", ownerUserId: "user-1", limit: 20 })).workspaces[0].canonicalCwd, "/srv/repo");
  assert.equal((await ws.getExact({ requestId: "ws-exact", ownerUserId: "user-1", machineId: "machine-1", canonicalCwd: "/srv/repo" })).workspace.canonicalCwd, "/srv/repo");

  const report = await new PostgresMachineLifecycleRepository(db).apply({
    commandId: "life-1", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", channelId: "channel-1",
    eventType: "machine_run_exited", principal: { kind: "machine", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1" },
    payload: { runId: "run-1", executionKey: "execution-1" },
  });
  assert.deepEqual(report.terminalInstanceIds, ["instance-1"]);

  const contextsOf = (src) => src.calls.filter((c) => c.context).map((c) => c.context);
  const requireSingle = (src, op) => {
    const matches = contextsOf(src).filter((c) => c.operation === op);
    assert.ok(matches.length >= 1 && matches.every((c) => c.statement === "single_read"), op);
  };
  requireSingle(db, "machine.get-name");
  requireSingle(unnamed, "machine.get-name");
  for (const op of ["page.tree", "norn.message-programs", "norn.request", "norn.deleted-conversations", "norn.page-programs", "norn.waiting-programs", "machine-lifecycle.terminal-instances", "workspace.list", "workspace.get_exact"]) {
    requireSingle(db, op);
  }
  const writes = contextsOf(db).filter((c) => c.operation === "runtime.machine-lifecycle.machine_run_exited");
  assert.ok(writes.length >= 1 && writes.every((c) => c.statement !== "single_read"));
  assert.ok(db.sessionCloses >= 5);
});

test("linked Channel presence and audience reads share the caller's checkout and recover a lost statement", async () => {
  const instances = { n: 0 };
  const { database, pools } = placedReadWireDatabase((text) => {
    if (text.includes("instance_owner_user_ids")) return placedSingleReadRow({
      recipient_count: "1", recipient_user_ids: ["user-1"], instance_owner_user_ids: ["owner-1"],
    });
    if (text.includes("COUNT(*) OVER () AS recipient_count")) return placedSingleReadRow({ user_id: "user-1", recipient_count: "1" });
    if (text.includes("FROM data.instances")) return failFirstCall(instances, () => EMPTY_PLACED_SINGLE_READ_ROW);
  });
  const session = database.openSession();
  const messages = new PostgresMessageRepository(session, true);
  const input = { requestId: "linked", spaceId: "space-1", channelId: "channel-1" };
  try {
    const [presence, audience] = await Promise.all([messages.liveAgentPresence(input), messages.liveAudience(input)]);
    assert.deepEqual(presence, { recipientUserIds: ["user-1"], memberPresence: {}, instanceRecords: [] });
    assert.deepEqual(audience, { recipientUserIds: ["user-1"], instanceOwnerUserIds: ["owner-1"] });
    assert.equal(instances.n, 2);
    assert.equal(pools.length, 1);
    assert.deepEqual(pools[0].releases, [true], "only the lost connection was discarded");
    assert.equal(pools[0].ended, false);
  } finally {
    await session.close();
  }
  assert.deepEqual(pools[0].releases, [true, false]);
  assertLockFreeSingleReads(pools);
});

test("a Page edit keeps eligible sibling Channels when one exceeds the live Instance bound", async () => {
  const ids = ["large", "small"];
  const db = recordingDatabase(({ name, values }) => {
    if (name === "channel_space_directory_resolve_many_v1") return ids.map((channel_id) =>
      ({ ...activePlacementRow(), channel_id, entity_version: 1 }));
    if (name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (name === "channel_agent_presence_window_v1") return [{
      live_rows: values[1].includes("large") ? Array(513).fill({}) : [], resting_rows: [],
    }];
    if (name === "message_live_audience_v1") return [{
      recipient_count: 1, recipient_user_ids: ["reader"], instance_owner_user_ids: ["owner"],
    }];
    throw new Error("unexpected read");
  });
  const targets = await new PostgresMessageRepository(db, true).pageEditTargets("page-edit", ids);
  assert.deepEqual([...targets], [["small", { instanceRecords: [], recipientUserIds: ["reader"], instanceOwnerUserIds: ["owner"] }]]);
});

test("pure single_read recovery across message, channel-about, app-credentials, codex-voice, wake, and public_id.persist", async () => {
  // liveAudience + liveAgentPresence + listAnnotations (authorized & 404).
  const audCalls = { n: 0 };
  const aud = placedReadWireDatabase((text) => text.includes("FROM data.runs r") && text.includes("instance_owner_user_ids")
    ? failFirstCall(audCalls, () => placedSingleReadRow({ recipient_count: "2", recipient_user_ids: ["user-1", "user-2"], instance_owner_user_ids: ["owner-1"] })) : undefined);
  assert.deepEqual(await new PostgresMessageRepository(aud.database).liveAudience({ requestId: "req-la", spaceId: "space-1", channelId: "channel-1" }),
    { recipientUserIds: ["user-1", "user-2"], instanceOwnerUserIds: ["owner-1"] });
  assert.equal(audCalls.n, 2);
  assertLockFreeSingleReads(aud.pools);

  const recCalls = { n: 0 };
  const instCalls = { n: 0 };
  const pres = placedReadWireDatabase((text) => {
    if (text.includes("COUNT(*) OVER () AS recipient_count")) return failFirstCall(recCalls, () => placedSingleReadRow({ user_id: "user-1", recipient_count: "1" }));
    if (text.includes("FROM data.instances")) return failFirstCall(instCalls, () => EMPTY_PLACED_SINGLE_READ_ROW);
    return undefined;
  });
  assert.deepEqual(await new PostgresMessageRepository(pres.database).liveAgentPresence({ requestId: "req-lp", spaceId: "space-1", channelId: "channel-1" }),
    { recipientUserIds: ["user-1"], memberPresence: {}, instanceRecords: [] });
  assert.deepEqual([recCalls.n, instCalls.n], [2, 2]);
  assertLockFreeSingleReads(pres.pools);

  const annCalls = { n: 0 };
  const ann = placedReadWireDatabase((text) => text.includes("FROM data.message_annotations")
    ? failFirstCall(annCalls, () => placedSingleReadRow({ channel_authorized: true, annotation_id: "ann-1", namespace: "custom.ns", message_id: "msg-1", payload_json: { ok: true }, author_user_id: "user-1", author_label: "Alice", version: 1, created_at: NOW, updated_at: NOW })) : undefined);
  assert.deepEqual([(await new PostgresMessageRepository(ann.database).listAnnotations({ requestId: "req-ann", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" } })).annotations.map((i) => i.id), annCalls.n], [["ann-1"], 2]);
  assertLockFreeSingleReads(ann.pools);
  const annDenied = placedReadWireDatabase((text) => text.includes("FROM data.message_annotations") ? placedSingleReadRow({ channel_authorized: false, annotation_id: null }) : undefined);
  await assert.rejects(() => new PostgresMessageRepository(annDenied.database).listAnnotations({ requestId: "req-ann-d", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-2" } }),
    (err) => err instanceof MessageAuthorityError && err.code === "channel_not_found" && err.status === 404);

  // Channel about schedule read + schedule/clear/defer replay.
  const aboutReadCalls = { n: 0 };
  const aboutRead = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => text.includes("FROM data.channel_content_counters")
      ? failFirstCall(aboutReadCalls, () => [{ space_id: "space-1", channel_id: "channel-1", content_revision: 4, about_due_at: NOW, about_dirty_since: NOW, about_schedule_version: 2 }]) : [],
  });
  assert.equal((await readChannelAboutSchedule(aboutRead.database, "channel-1"))?.scheduleVersion, 2);
  assert.equal(aboutReadCalls.n, 2);
  assertLockFreeSingleReads(aboutRead.pools);

  const aboutWriteCalls = { n: 0 };
  const aboutWrite = wireRecoveryDatabase("none", [], {
    rowsForQuery: (text) => {
      if (text.includes("INSERT INTO data.channel_content_counters")) return failFirstCall(aboutWriteCalls, () => [{ about_due_at: NOW, about_schedule_version: 3 }]);
      if (text.includes("UPDATE data.channel_content_counters")) return failFirstCall(aboutWriteCalls, () => []);
      return [];
    },
  });
  assert.equal((await scheduleChannelAboutUpdate(aboutWrite.database, { spaceId: "space-1", channelId: "channel-1", now: NOW, dueAt: NOW, maxWaitMs: 60_000 })).scheduleVersion, 3);
  assert.equal(aboutWriteCalls.n, 2);
  aboutWriteCalls.n = 0;
  await clearChannelAboutSchedule(aboutWrite.database, { spaceId: "space-1", channelId: "channel-1", scheduleVersion: 3 });
  assert.equal(aboutWriteCalls.n, 2);
  aboutWriteCalls.n = 0;
  await deferChannelAboutSchedule(aboutWrite.database, { spaceId: "space-1", channelId: "channel-1", scheduleVersion: 3, nextDueAt: NOW });
  assert.equal(aboutWriteCalls.n, 2);

  // App credentials resolve / resolveForAdmin / readGenerated + 404 enforcement.
  const credCalls = { n: 0 };
  const credResolve = wireRecoveryDatabase("none", [], { rowsForQuery: (text) => text.includes("FROM data.app_connector_credentials k") ? failFirstCall(credCalls, () => []) : [] });
  assert.equal(await new PostgresAppCredentialRepository(credResolve.database, "test-material-secret").resolve({ requestId: "req-c", spaceId: "space-1", providerId: "github" }), null);
  assert.equal(credCalls.n, 2);
  assertLockFreeSingleReads(credResolve.pools);

  const adminCalls = { n: 0 };
  const credAdmin = wireRecoveryDatabase("none", [], { rowsForQuery: (text) => text.includes("WITH admin_access AS") ? failFirstCall(adminCalls, () => [{ is_admin: true, connection_id: null }]) : [] });
  assert.equal(await new PostgresAppCredentialRepository(credAdmin.database, "test-material-secret").resolveForAdmin({ requestId: "req-ca", spaceId: "space-1", providerId: "github", actorUserId: "owner-1" }), null);
  assert.equal(adminCalls.n, 2);
  assertLockFreeSingleReads(credAdmin.pools);

  const credDenied = wireRecoveryDatabase("none", [], { rowsForQuery: (text) => text.includes("WITH admin_access AS") ? [{ is_admin: false, connection_id: null }] : [] });
  const deniedRepo = new PostgresAppCredentialRepository(credDenied.database, "test-material-secret");
  await assert.rejects(() => deniedRepo.resolveForAdmin({ requestId: "req-cd", spaceId: "space-1", providerId: "github", actorUserId: "member-1" }),
    (err) => err instanceof AppControlError && err.code === "space_not_found" && err.status === 404);
  await assert.rejects(() => deniedRepo.readGenerated({ requestId: "req-cgd", spaceId: "space-1", providerId: "github", actorUserId: "member-1", generated: ["webhookSecret"] }),
    (err) => err instanceof AppControlError && err.code === "space_not_found" && err.status === 404);
  assertLockFreeSingleReads(credDenied.pools);

  // Codex voice status + wakeResting single_read recovery.
  const voiceCalls = { n: 0 };
  const voice = wireRecoveryDatabase("none", [], { rowsForQuery: (text) => text.includes("FROM data.machine_daemon_commands") ? failFirstCall(voiceCalls, () => []) : [] });
  assert.deepEqual(await readCodexVoiceActionStatus(voice.database, { requestId: "req-v", ownerUserId: "user-1", controlId: "cmd-1" }), { controlId: "cmd-1", status: "missing" });
  assert.equal(voiceCalls.n, 2);
  assertLockFreeSingleReads(voice.pools);

  const wakeCalls = { n: 0 };
  const wake = placedReadWireDatabase((text) => text.includes("FROM data.instances i") && text.includes("rest_state IN ('sleeping','interrupted')")
    ? failFirstCall(wakeCalls, () => EMPTY_PLACED_SINGLE_READ_ROW) : undefined);
  assert.deepEqual(await new PostgresRegistrationRebornRepository(wake.database, wake.database, { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 })
    .wakeResting({ commandId: "wake-1", channelId: "channel-1", sourceMessageId: "msg-1" }), { woken: [], refused: [] });
  assert.equal(wakeCalls.n, 2);
  assertLockFreeSingleReads(wake.pools);

  // channel.public_id.persist uses READ COMMITTED (never SERIALIZABLE) and replays pre-COMMIT 08006.
  const persistCalls = { n: 0 };
  const mintedId = "chpub1234567";
  const pub = wireRecoveryDatabase("none", [], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) return [activePlacementRow("space-1", { planClass: "single" })];
      if (text.includes("FROM data.channels c JOIN data.spaces s")) {
        return placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", name: "General", mode: "open", public_id: null, public_slug: null, published_at: null, metadata_json: {}, version: 1, created_at: NOW, updated_at: NOW, created_by_fallback: "user-1", can_read: true, can_write: true, content_revision: 1 });
      }
      if (text.includes("FROM data.instances")) return EMPTY_PLACED_SINGLE_READ_ROW;
      if (text.includes("SELECT user_id FROM data.space_members")) return placedSingleReadRow({ user_id: "user-1" });
      if (text.includes("control.public_share_routes")) return [{ public_id: mintedId }];
      if (text.includes("UPDATE data.channels SET public_id = COALESCE(public_id, $3)")) return failFirstCall(persistCalls, () => [{ public_id: mintedId }]);
      return placedCommitFenceRows(text, { confirm: true, shardId: "shard-0", placementEpoch: 1 }) ?? [];
    },
  });
  const ch = await new PostgresSpaceControlRepository(pub.database, "shard-0").getChannel({
    requestId: "req-pub-id", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" },
  });
  assert.deepEqual([ch.channel.publicId, persistCalls.n], [mintedId, 2]);
  assert.ok(pub.pools.flatMap((p) => p.queries).every((sql) => !sql.includes("ISOLATION LEVEL SERIALIZABLE")));
});

test("recordInstancePresentation reconciles COMMIT loss via xmin, zero-row no-op, superseded, and proved-aborted retry", async () => {
  const placement = { space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "shared" };
  const input = { requestId: "pres-cl", actorUserId: "owner", spaceId: "space-1", instanceId: "instance-1", presentation: { model: "m" }, at: "2026-12-19T10:11:24.000Z" };
  const orderedInput = { ...input, expectedVersion: 1, runId: "run-1", presenceSequence: 2 };
  const commitLoss = () => Object.assign(new Error("connection lost during COMMIT"), { code: "08006" });

  const wire = ({ confirm = true, reconcileRow, updateRows } = {}) => wireRecoveryDatabase("commit", [undefined, commitLoss()], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (reconcileRow && text.includes("AS exact_xmin")) return placedSingleReadRow(reconcileRow);
      const fence = placedCommitFenceRows(text, { confirm });
      if (fence) return fence;
      if (/FROM control\.space_placement/u.test(text)) return [placement];
      if (/UPDATE data\.instances SET presentation_json=/u.test(text)) {
        return updateRows ?? [{ instance_id: "instance-1", run_id: "run-1", channel_id: "channel-1", written_version: "777" }];
      }
      return [];
    },
  });
  const countWrites = (pools) => pools.flatMap((p) => p.queries.filter((t) => /UPDATE data\.instances SET presentation_json=/u.test(t))).length;

  const confirmed = wire();
  assert.equal((await new PostgresRuntimeRepository(confirmed.database).recordInstancePresentation(input)).recorded, true);
  assert.deepEqual([confirmed.pools.length, countWrites(confirmed.pools)], [3, 1]);
  assert.match(confirmed.pools[2].queries[0], /SELECT TRUE AS confirmed FROM data\.instances WHERE instance_id=\$1 AND xmin::text=\$2/u);
  assert.deepEqual(confirmed.pools.map((p) => p.ended), [true, true, true]);

  const unconfirmed = wire({ confirm: false });
  await assert.rejects(() => new PostgresRuntimeRepository(unconfirmed.database).recordInstancePresentation(input), DatabaseCommitUnknownError);
  assert.deepEqual([unconfirmed.pools.length, countWrites(unconfirmed.pools)], [3, 1]);

  const noop = wire({ updateRows: [] });
  assert.equal((await new PostgresRuntimeRepository(noop.database).recordInstancePresentation(orderedInput)).recorded, false);
  assert.equal(noop.pools.length, 2);

  const superseded = wire({ reconcileRow: { exact_xmin: false, superseded_or_applied: true, rolled_back: false } });
  const supRes = await new PostgresRuntimeRepository(superseded.database).recordInstancePresentation(orderedInput);
  assert.deepEqual([supRes.recorded, supRes.record, superseded.pools.length, countWrites(superseded.pools)], [false, undefined, 3, 1]);

  const rolledBack = wire({ reconcileRow: { exact_xmin: false, superseded_or_applied: false, rolled_back: true } });
  assert.equal((await new PostgresRuntimeRepository(rolledBack.database).recordInstancePresentation(orderedInput)).recorded, true);
  assert.deepEqual([rolledBack.pools.length, countWrites(rolledBack.pools)], [4, 2]);
});

test("Norn program channelWork/advance wire recovery and listRetirableCompletedPageNorns governance SQL", async () => {
  const scope = { requestId: "request", programId: "program", channelId: "channel" };
  const placement = { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 };
  const lost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const indexSql = "FROM (SELECT 1) one LEFT JOIN data.norn_requests";
  const noticesSql = "FROM data.norn_notices n";
  const programSql = "FROM data.norn_programs p";

  const nornFixture = (stage, failures) => {
    let locks = 0;
    const { database, pools } = wireRecoveryDatabase(stage, failures, {
      shardId: placement.shardId,
      phaseForQuery: (text) => text.includes(indexSql) ? "index" : text.includes(noticesSql) ? "notices" : "other",
      rowsForQuery: (text) => {
        if (text.startsWith("BEGIN")) return [activePlacementRow()];
        if (text.includes("__xmatrix_fence_shard_id")) return [{ __xmatrix_fence_shard_id: placement.shardId, __xmatrix_fence_placement_epoch: 1, __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: null }];
        if (text.includes(programSql)) return [{ program_id: scope.programId, channel_id: scope.channelId, authority_user_id: "owner", stop_reason: null, ledger_json: { revision: ++locks } }];
        if (text.includes(indexSql)) return [{ request_id: null, authority_present: true, already_delivered: false, now_millis: "1000" }];
        return [];
      },
    });
    const repo = new PostgresNornProgramRepository(database, placement);
    return { pools, repo, advance: () => repo.advance(scope, (state) => ({ write: { retryAtMs: 2000 }, result: state.ledger.revision })) };
  };

  const work = nornFixture("notices", [lost()]);
  assert.deepEqual((await work.repo.channelWork(scope)).notices, []);
  assert.equal(work.pools.length, 1);
  assert.deepEqual(work.pools[0].releases, [true, false]);
  assert.ok(work.pools[0].queries.every((sql) => sql.includes("__xmatrix_fence_shard_id") && !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(work.pools[0].queries.filter((sql) => sql.includes(noticesSql)).length, 2);
  const secondNotice = lost();
  const workTwice = nornFixture("notices", [lost(), secondNotice]);
  await assert.rejects(workTwice.repo.channelWork(scope), (err) => err === secondNotice);
  assert.ok(workTwice.pools.every((p) => p.ended));

  const adv = nornFixture("index", [lost()]);
  assert.equal(await adv.advance(), 2);
  assert.deepEqual(adv.pools.map((p) => p.queries.includes("COMMIT")), [false, true]);
  assert.ok(adv.pools.every((p) => p.ended && p.queries.some((sql) => sql.includes(programSql) && sql.includes("FOR UPDATE"))));
  const secondIdx = lost();
  const advTwice = nornFixture("index", [lost(), secondIdx]);
  await assert.rejects(advTwice.advance(), (err) => err === secondIdx);
  assert.deepEqual([databaseFailureEvidence(secondIdx).length, advTwice.pools.length], [2, 2]);
  const advCommit = nornFixture("commit", [lost()]);
  await assert.rejects(advCommit.advance(), DatabaseCommitUnknownError);
  assert.equal(advCommit.pools.length, 1);

  // listRetirableCompletedPageNorns derives governance from data.spaces.metadata_json, not pg.governance.
  const captured = [];
  const rows = await listRetirableCompletedPageNorns({
    async transaction(meta, fn) {
      assert.deepEqual([meta.operation, meta.statement], ["norn.retirable-completed-page", "single_read"]);
      return fn({
        async query(spec) {
          captured.push(spec);
          return [{
            space_id: "sp-1", page_id: "pg-1", page_name: "patrol", program_id: "prog-1", channel_id: "ch-1",
            source: "after(2026-12-01T00:00Z)->wait", authority_user_id: "u-1", updated_at: new Date("2026-12-09T00:00:00.000Z"),
            stop_reason: null, ended_error: null, is_governance: false, agent_suggest_only: false,
          }];
        },
      });
    },
  }, { requestId: "req-g2", shardId: "shard-0", limit: 10, graceMs: 86_400_000 });
  assert.equal(captured[0].name, "norn_retirable_completed_page_v4");
  assert.doesNotMatch(captured[0].text, /\bpg\.governance\b/u);
  assert.match(captured[0].text, /LEFT JOIN data\.spaces s ON s\.space_id=p\.space_id/u);
  assert.match(captured[0].text, /s\.metadata_json->>'governancePageId'/u);
  assert.deepEqual([rows.length, rows[0].governance, rows[0].agentSuggestOnly, rows[0].programId], [1, false, false, "prog-1"]);
});
