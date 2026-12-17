import assert from "node:assert/strict";
import test from "node:test";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";

import {
  DatabaseCommitUnknownError,
  PostgresFirstMessageLaunchChoiceRepository,
  PostgresQuotaRetryRepository,
  PostgresRegistrationLaunchRepository,
  PostgresSpaceControlRepository,
  reconcileRegistrationPreparationCancellations,
} from "../dist/index.js";
import {
  createRecoveryHarness,
  lockTimeoutError,
  originLostError,
  placedRows,
} from "./recovery-harness.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";

const SPACE_ID = "space-1";
const CHANNEL_ID = "channel-1";
const ACTOR_ID = "user-1";
const PLACEMENT = { spaceId: SPACE_ID, shardId: "shard-0", placementEpoch: 1 };
const KEY = { spaceId: SPACE_ID, ownerUserId: ACTOR_ID, machineId: "machine-1", harness: "claude" };
const BODY = "@claude review this";
const BODY_HASH = await digestCanonicalCloneCborV1(BODY);

function createHarness(answer) {
  return createRecoveryHarness(answer, {
    applicationName: "xmatrix-registration-launch-recovery-test",
    defaultSpaceId: SPACE_ID,
  });
}

function assertTransactionFreeLockFree(executed, label) {
  assert.equal(
    executed.some((call) => call.text.startsWith("BEGIN") || call.text === "COMMIT" || call.text === "ROLLBACK"),
    false,
    `${label} must not open a BEGIN/COMMIT transaction`,
  );
  assert.equal(
    executed.some((call) => /\bFOR\s+(?:UPDATE|NO\s+KEY\s+UPDATE|SHARE|KEY\s+SHARE)\b/u.test(
      call.text.replace(/LEFT JOIN LATERAL \([\s\S]*?\) fence ON true/u, ""),
    )),
    false,
    `${label} must not take row locks outside the placement fence`,
  );
}

function answerSourceRead({ text }, { launch = false, hasPrior = false, priorRows = [] } = {}) {
  if (text.includes("FROM data.channels c")) {
    return {
      rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]),
      rowCount: 1,
    };
  }
  if (text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")) {
    return {
      rows: placedRows([{
        author_kind: "user",
        author_id: ACTOR_ID,
        timeline_sequence: 7,
        body_hash: BODY_HASH,
        input_version: 1,
        agent_invocation_targets_json: { launch },
      }]),
      rowCount: 1,
    };
  }
  if (text.includes("FROM data.page_co_writing")) {
    return { rows: placedRows([]), rowCount: 1 };
  }
  if (text.includes("FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY")) {
    return { rows: placedRows(hasPrior ? [{ "?column?": 1 }] : []), rowCount: 1 };
  }
  if (text.includes("SELECT command_id,launch_request_json,source_body_hash")) {
    return { rows: placedRows(priorRows), rowCount: 1 };
  }
  return undefined;
}

test("dispatchFromMessage read-source runs lock-free single_read and recovers once on 08006 at every read stage (XMATRIX-HUB-GF)", async () => {
  const stages = [
    ["channel capability", "FROM data.channels c"],
    ["source message", "FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3"],
    ["writesPage", "FROM data.page_co_writing"],
    ["hasPriorIntents", "FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY"],
  ];

  for (const [label, match] of stages) {
    let stageHits = 0;
    const { database, executed, checkouts } = createHarness((call) => {
      if (call.text.includes(match)) {
        stageHits += 1;
        if (stageHits === 1) throw originLostError();
      }
      return answerSourceRead(call, { launch: false, hasPrior: false });
    });

    const repo = new PostgresRegistrationLaunchRepository(database, database, PLACEMENT);
    const result = await repo.dispatchFromMessage({
      commandId: "registration-launch:msg-1",
      actorUserId: ACTOR_ID,
      channelId: CHANNEL_ID,
      sourceMessageId: "msg-1",
      body: BODY,
    });

    assert.equal(result.selectionCount, 1, label);
    assert.deepEqual(result.rejected, [{ selectionIndex: 0, code: "launch_not_requested", sourceMention: "@claude" }], label);
    assert.equal(stageHits, 2, `${label} retries once on fresh checkout`);
    assert.ok(checkouts.some((checkout) => checkout.destroyed), `${label} destroys stalled checkout`);
    assertTransactionFreeLockFree(executed, `read-source (${label})`);
  }
});

test("recoverFromMessage and startupFallbackOrigin run lock-free single_read and recover once on 08006 (XMATRIX-HUB-GF)", async () => {
  let recoverHits = 0;
  const recoverHarness = createHarness((call) => {
    if (call.text.includes("SELECT command_id,launch_request_json,source_body_hash")) {
      recoverHits += 1;
      if (recoverHits === 1) throw originLostError();
    }
    return answerSourceRead(call, { priorRows: [] });
  });
  const recoverRepo = new PostgresRegistrationLaunchRepository(recoverHarness.database, recoverHarness.database, PLACEMENT);
  const recovered = await recoverRepo.recoverFromMessage({
    commandId: "registration-launch:msg-1:0",
    actorUserId: ACTOR_ID,
    channelId: CHANNEL_ID,
    sourceMessageId: "msg-1",
    selectionIndex: 0,
    body: BODY,
  });
  assert.equal(recovered, undefined);
  assert.equal(recoverHits, 2);
  assertTransactionFreeLockFree(recoverHarness.executed, "recoverFromMessage");

  const autoBody = "@auto fix this";
  const autoHash = await digestCanonicalCloneCborV1(autoBody);
  let fallbackSourceHits = 0;
  const fallbackHarness = createHarness((call) => {
    if (call.text.includes("FROM data.registration_launch_intents intent JOIN data.messages message")) {
      return {
        rows: placedRows([{
          actor_user_id: ACTOR_ID,
          source_message_id: "msg-auto",
          selection_index: 0,
          owner_user_id: ACTOR_ID,
          machine_id: "machine-1",
          harness: "claude",
          timeline_sequence: "7",
        }]),
        rowCount: 1,
      };
    }
    if (call.text.includes("FROM data.channels c")) {
      return {
        rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]),
        rowCount: 1,
      };
    }
    if (call.text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")) {
      fallbackSourceHits += 1;
      if (fallbackSourceHits === 1) throw originLostError();
      return {
        rows: placedRows([{
          author_kind: "user",
          author_id: ACTOR_ID,
          timeline_sequence: 7,
          body_hash: autoHash,
          input_version: 1,
          agent_invocation_targets_json: { launch: true },
        }]),
        rowCount: 1,
      };
    }
    return undefined;
  });
  const fallbackRepo = new PostgresRegistrationLaunchRepository(fallbackHarness.database, fallbackHarness.database, PLACEMENT);
  const origin = await fallbackRepo.startupFallbackOrigin({
    commandId: "startup-fallback:run-1",
    channelId: CHANNEL_ID,
    runId: "run-1",
    readBody: async () => autoBody,
  });
  assert.equal(origin?.sourceMessageId, "msg-auto");
  assert.equal(fallbackSourceHits, 2);
  assertTransactionFreeLockFree(fallbackHarness.executed, "startupFallbackOrigin");
});

test("prepare replays stage and commit once on pre-COMMIT 08006/55P03, runs workspace as single_read, and never replays COMMIT uncertainty", async () => {
  const stagedRow = {
    run_id: "channel-1:i1:r1",
    instance_id: "channel-1:i1",
    launch_id: "launch-1",
    execution_key: "exec-1",
    control_id: "ctrl-1",
    authorization_digest: "a".repeat(64),
    request_digest: "",
    state: "preparing",
    display_name: "Claude",
    source_revision: 1,
    source_body_hash: BODY_HASH,
    grant_revision: 1,
    grant_execution_revision: 1,
    policy_revision: 1,
    policy_execution_revision: 1,
    resources_json: { workspaces: [], models: ["claude-sonnet-5"], capabilities: [] },
    configuration_json: { workspaceReferences: [] },
  };
  const envDeclaration = {
    schemaVersion: 1,
    enabled: true,
    description: "",
    availability: "unattended",
    models: ["claude-sonnet-5"],
    capabilities: [],
    launch: { runtime: "claude", runtimeArgs: [], access: "full" },
  };

  function makePrepareAnswer({
    failStageWith,
    failWorkspaceWith,
    failCommitWith,
    failCommitAtCommit = false,
  } = {}) {
    let stageHits = 0;
    let stageCommitted = false;
    let workspaceHits = 0;
    let commitHits = 0;
    let commitStatements = 0;
    const answer = (call) => {
      const { text, values } = call;
      if (text === "COMMIT") {
        commitStatements += 1;
        if (failCommitAtCommit && commitHits > 0) throw originLostError();
        return { rows: [], rowCount: 0 };
      }
      if (text.includes("FROM data.channels c")) {
        return {
          rows: [{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }],
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")) {
        return {
          rows: [{
            author_kind: "user",
            author_id: ACTOR_ID,
            timeline_sequence: 1,
            body_hash: BODY_HASH,
            input_version: 1,
            agent_invocation_targets_json: { launch: true },
          }],
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.registration_launch_intents WHERE channel_id=$1 AND source_message_id=$2")) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes("UPDATE data.agent_quota_retries")) return { rows: [], rowCount: 0 };
      if (text.includes("FROM data.registration_launch_intents") && text.includes("WHERE actor_user_id=$1 AND command_id=$2 FOR UPDATE")) {
        if (!stageCommitted) return { rows: [], rowCount: 0 };
        commitHits += 1;
        if (failCommitWith && commitHits === 1) throw failCommitWith();
        return { rows: [stagedRow], rowCount: 1 };
      }
      if (text.includes("FROM data.space_agent_registrations WHERE")) {
        return { rows: [{ display_name: "Claude", configuration_json: { workspaceReferences: [] } }], rowCount: 1 };
      }
      if (text.includes("FROM data.space_agent_registration_access")) {
        const resources = { workspaces: [], models: ["claude-sonnet-5"], capabilities: [] };
        return {
          rows: [{
            space_id: SPACE_ID, owner_user_id: ACTOR_ID, machine_id: KEY.machineId, harness: KEY.harness,
            grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
            policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources,
          }],
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.space_members")) {
        return {
          rows: registeredRunRows({ name: "registration_admission_members_v2" }, {
            runId: stagedRow.run_id, spaceId: SPACE_ID, channelId: CHANNEL_ID,
            ownerUserId: ACTOR_ID, actorUserId: ACTOR_ID, machineId: KEY.machineId, harness: KEY.harness,
          }),
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.natural_key_reservations")) return { rows: [], rowCount: 0 };
      if (text.includes("INSERT INTO data.natural_key_reservations")) return { rows: [], rowCount: 1 };
      if (text.includes("natural_key_counters")) return { rows: [{ last_value: 1 }], rowCount: 1 };
      if (text.includes("INSERT INTO data.registration_launch_intents")) {
        stageHits += 1;
        if (failStageWith && stageHits === 1) throw failStageWith();
        stagedRow.request_digest = values[2];
        stageCommitted = true;
        return { rows: [stagedRow], rowCount: 1 };
      }
      if (text.includes("FROM control.registration_preparation_cancellations")) return { rows: [], rowCount: 0 };
      if (text.includes("UPDATE control.registration_execution_allocations a SET state='released'")) return { rows: [], rowCount: 0 };
      if (text.includes("FROM control.registration_execution_allocations WHERE run_id=$1")) return { rows: [], rowCount: 0 };
      if (text.includes("FROM control.agent_registration_environments")) {
        return { rows: [{ version: 7, declaration_json: envDeclaration }], rowCount: 1 };
      }
      if (text.includes("FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2 AND retired_at IS NOT NULL")) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes("INSERT INTO control.registration_execution_allocations")) {
        return {
          rows: [{
            allocation_id: "alloc-1", run_id: stagedRow.run_id, generation: 1, state: "reserved",
            runtime_model: "claude-sonnet-5", environment_version: 7,
          }],
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.machine_daemons daemon")) {
        assert.equal(/\bFOR\s+SHARE\b/u.test(text), false, "workspace route read must be lock-free");
        workspaceHits += 1;
        if (failWorkspaceWith && workspaceHits === 1) throw failWorkspaceWith();
        return { rows: [{ hostname: "workstation", reconnect_wait_until: null, managed_repo: true }], rowCount: 1 };
      }
      if (text.includes("FROM data.messages message WHERE message.space_id=$1")) {
        return {
          rows: [{
            entity_version: 1, input_version: 1, body_hash: BODY_HASH, timeline_sequence: 1,
          }],
          rowCount: 1,
        };
      }
      if (text.includes("FROM data.space_rules") || text.includes("FROM data.app_connector_connections") || text.includes("FROM data.spaces")) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes("INSERT INTO data.runs") ||
          text.includes("INSERT INTO data.run_agent_registrations") ||
          text.includes("INSERT INTO data.instances") ||
          text.includes("INSERT INTO data.agent_launches") ||
          text.includes("UPDATE data.registration_launch_intents SET") ||
          text.includes("INSERT INTO data.outbox") ||
          text.includes("data.channel_runtime_commits")) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("data.space_control_heads")) {
        return { rows: [{ commit_sequence: 1 }], rowCount: 1 };
      }
      return undefined;
    };
    return {
      answer,
      counts: () => ({ stageHits, workspaceHits, commitHits, commitStatements }),
    };
  }

  const request = {
    commandId: "cmd-prepare-recovery",
    actorUserId: ACTOR_ID,
    channelId: CHANNEL_ID,
    sourceMessageId: "msg-1",
    selectionIndex: 0,
    body: BODY,
    key: KEY,
    requirements: { harness: "claude", model: "claude-sonnet-5", unattended: false, requiredCapabilities: [] },
  };

  for (const [label, opts, expected] of [
    ["stage 08006", { failStageWith: originLostError }, { stageHits: 2, workspaceHits: 1, commitHits: 1 }],
    ["stage 55P03", { failStageWith: lockTimeoutError }, { stageHits: 2, workspaceHits: 1, commitHits: 1 }],
    ["workspace 08006", { failWorkspaceWith: originLostError }, { stageHits: 1, workspaceHits: 2, commitHits: 1 }],
    ["commit 08006", { failCommitWith: originLostError }, { stageHits: 1, workspaceHits: 1, commitHits: 2 }],
    ["commit 55P03", { failCommitWith: lockTimeoutError }, { stageHits: 1, workspaceHits: 1, commitHits: 2 }],
  ]) {
    const scenario = makePrepareAnswer(opts);
    const { database } = createHarness(scenario.answer);
    const repo = new PostgresRegistrationLaunchRepository(database, database, PLACEMENT);
    const result = await repo.prepare(request);
    assert.equal(result.runId, stagedRow.run_id, label);
    assert.equal(result.launchId, stagedRow.launch_id, label);
    const counts = scenario.counts();
    assert.equal(counts.stageHits, expected.stageHits, label);
    assert.equal(counts.workspaceHits, expected.workspaceHits, label);
    assert.equal(counts.commitHits, expected.commitHits, label);
  }

  const unknownCommit = makePrepareAnswer({ failCommitAtCommit: true });
  const { database: unknownDb } = createHarness(unknownCommit.answer);
  const unknownRepo = new PostgresRegistrationLaunchRepository(unknownDb, unknownDb, PLACEMENT);
  await assert.rejects(
    () => unknownRepo.prepare(request),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(unknownCommit.counts().commitHits, 1, "COMMIT uncertainty on prepare.commit must never be blindly replayed");
});

test("reconcileRegistrationPreparationCancellations uses single_read for cancel-pending and replays recheck/cancel-confirm before COMMIT", async () => {
  let recheckHits = 0;
  let pendingHits = 0;
  let confirmHits = 0;
  const { database } = createHarness((call) => {
    if (call.text.includes("FROM data.channels c WHERE c.channel_id=$1")) {
      recheckHits += 1;
      if (recheckHits === 1) throw lockTimeoutError();
      return { rows: [{ "?column?": 1 }], rowCount: 1 };
    }
    if (call.text.includes("FROM data.registration_launch_intents") && call.text.includes("FOR UPDATE SKIP LOCKED")) {
      return { rows: [], rowCount: 0 };
    }
    if (call.text.includes("FROM data.registration_launch_intents p WHERE channel_id=$1 AND state='aborted'")) {
      pendingHits += 1;
      if (pendingHits === 1) throw originLostError();
      return {
        rows: [{
          command_id: "cmd-1",
          run_id: "run-1",
          actor_user_id: ACTOR_ID,
          space_id: SPACE_ID,
          owner_user_id: ACTOR_ID,
          machine_id: KEY.machineId,
          harness: KEY.harness,
        }],
        rowCount: 1,
      };
    }
    if (call.text.includes("FROM control.registration_execution_allocations WHERE run_id=$1")) {
      return { rows: [], rowCount: 0 };
    }
    if (call.text.includes("INSERT INTO control.registration_preparation_cancellations")) {
      return { rows: [{ run_id: "run-1" }], rowCount: 1 };
    }
    if (call.text.includes("UPDATE data.registration_launch_intents SET cancellation_completed=TRUE")) {
      confirmHits += 1;
      if (confirmHits === 1) throw originLostError();
      return { rows: [], rowCount: 1 };
    }
    return undefined;
  });

  const count = await reconcileRegistrationPreparationCancellations(database, database, CHANNEL_ID);
  assert.equal(count, 1);
  assert.equal(recheckHits, 2);
  assert.equal(pendingHits, 2);
  assert.equal(confirmHits, 2);
});

test("quota-retry and first-message-launch reads use single_read and writes replay pre-COMMIT 08006/55P03 only", async () => {
  let quotaReadHits = 0;
  const quotaReadHarness = createHarness((call) => {
    if (call.text.includes("FROM data.channels c")) {
      return { rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]), rowCount: 1 };
    }
    if (call.text.includes("FROM data.agent_quota_retries q JOIN data.channels c")) {
      quotaReadHits += 1;
      if (quotaReadHits === 1) throw originLostError();
      return {
        rows: placedRows([{
          retry_id: "retry-1",
          actor_user_id: ACTOR_ID,
          state: "waiting",
          current: true,
          authorized: true,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
          next_check_at: null,
          last_error_code: null,
        }]),
        rowCount: 1,
      };
    }
    return undefined;
  });
  const quotaRepo = new PostgresQuotaRetryRepository(quotaReadHarness.database, PLACEMENT);
  const retryView = await quotaRepo.read({ channelId: CHANNEL_ID, actorUserId: ACTOR_ID, id: "retry-1" });
  assert.equal(retryView.state, "waiting");
  assert.equal(quotaReadHits, 2);
  assertTransactionFreeLockFree(quotaReadHarness.executed, "quota-retry.read");

  let eligibleHits = 0;
  let failWriteHits = 0;
  const firstMsgHarness = createHarness((call) => {
    if (call.text.includes("FROM data.instances WHERE channel_id=$1")) {
      eligibleHits += 1;
      if (eligibleHits === 1) throw originLostError();
      return { rows: placedRows([]), rowCount: 1 };
    }
    if (call.text.includes("UPDATE data.first_message_launch_choices")) {
      failWriteHits += 1;
      if (failWriteHits === 1) throw lockTimeoutError();
      return { rows: [], rowCount: 1 };
    }
    return undefined;
  });
  const firstMsgRepo = new PostgresFirstMessageLaunchChoiceRepository(firstMsgHarness.database, PLACEMENT);
  assert.equal(await firstMsgRepo.isChannelEligibleForAutoSummon({ requestId: "req-elig", channelId: CHANNEL_ID }), true);
  assert.equal(eligibleHits, 2);
  assertTransactionFreeLockFree(firstMsgHarness.executed, "first-message-launch.auto-eligible");

  await firstMsgRepo.fail({ requestId: "req-fail", channelId: CHANNEL_ID, messageId: "msg-1", failureCode: "unavailable" });
  assert.equal(failWriteHits, 2);
});

test("channelCatalogChangeAudiences uses lock-free single_read for Spaces under 10k members and recovers once on 08006", async () => {
  let audienceHits = 0;
  const { database, executed, checkouts } = createHarness((call) => {
    if (call.text.includes("FROM data.space_control_heads h")) {
      audienceHits += 1;
      if (audienceHits === 1) throw originLostError();
      return {
        rows: placedRows([
          { commit_sequence: 42, user_id: "user-1" },
          { commit_sequence: 42, user_id: "user-2" },
        ]),
        rowCount: 2,
      };
    }
    return undefined;
  });

  const repo = new PostgresSpaceControlRepository(database, "shard-0");
  const audiences = await repo.channelCatalogChangeAudiences({ requestId: "req-cat", spaceIds: [SPACE_ID] });
  assert.deepEqual(audiences, [{ spaceId: SPACE_ID, revision: 42, recipientUserIds: ["user-1", "user-2"] }]);
  assert.equal(audienceHits, 2);
  assert.ok(checkouts.some((checkout) => checkout.destroyed), "stalled checkout is destroyed before single_read retry");
  assertTransactionFreeLockFree(executed, "channelCatalogChangeAudiences");
});
