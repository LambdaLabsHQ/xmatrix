import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "libpg-query";
import {
  PostgresRegistrationLaunchRepository,
  REUSABLE_CHANNEL_INSTANCES_SQL,
  parseReusableInstanceRow,
  selectReusableChannelInstance,
} from "../dist/index.js";

function candidate(overrides = {}) {
  return {
    instanceId: "ch-1:1",
    runId: "run-1",
    channelInstanceId: 1,
    instanceStatus: "idle",
    restState: null,
    updatedAtMs: 1_000,
    ownerUserId: "u-1",
    machineId: "machine:m-1",
    harness: "antigravity",
    agentName: "antigravity",
    workspaceCanonicalCwd: "/work/xmatrix",
    repo: "LambdaLabsHQ/xmatrix",
    model: "gemini-pro",
    effort: "high",
    bindingSpaceId: "space-1",
    grantState: "active",
    policyState: "enabled",
    ownerIsMember: true,
    callerMayLaunch: true,
    executionFenceValid: true,
    hasActiveExec: false,
    lastCompletedMs: 900,
    isLiveEligible: true,
    isRestingEligible: false,
    ...overrides,
  };
}

test("selectReusableChannelInstance ranks live-idle > resting > live-busy (policy=any only)", () => {
  const busy = candidate({ instanceId: "ch-1:3", channelInstanceId: 3, instanceStatus: "busy", hasActiveExec: true, updatedAtMs: 3_000 });
  const resting = candidate({
    instanceId: "ch-1:2",
    channelInstanceId: 2,
    instanceStatus: "offline",
    restState: "sleeping",
    isLiveEligible: false,
    isRestingEligible: true,
    updatedAtMs: 2_000,
  });
  const idle = candidate({ instanceId: "ch-1:1", channelInstanceId: 1, instanceStatus: "idle", updatedAtMs: 1_000 });

  assert.equal(selectReusableChannelInstance([busy, resting, idle], { policy: "idle" })?.instanceId, "ch-1:1");
  assert.equal(selectReusableChannelInstance([busy, resting], { policy: "idle" })?.mode, "resting");
  assert.equal(selectReusableChannelInstance([busy], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([busy], { policy: "any" })?.instanceId, "ch-1:3");
});

test("selectReusableChannelInstance enforces harness, repo, pwd, model, effort, machine, access, and exclusions fail-closed", () => {
  const row = candidate();

  assert.equal(selectReusableChannelInstance([row], { policy: "idle", target: { harness: "claude" } }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", target: { harness: "antigravity" } })?.instanceId, "ch-1:1");

  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { repo: "other/repo" } }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { repo: "lambdalabshq/xmatrix" } })?.instanceId, "ch-1:1");

  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { pwd: "/other" } }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { pwd: "/work/xmatrix" } })?.instanceId, "ch-1:1");

  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { model: "claude-opus" } }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { model: "GEMINI-PRO" } })?.instanceId, "ch-1:1");

  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { effort: "low" } }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", tags: { effort: "high" } })?.instanceId, "ch-1:1");

  assert.equal(
    selectReusableChannelInstance([row], {
      policy: "idle",
      tags: { machine: "Laptop" },
      machineMatches: () => false,
    }),
    undefined,
  );
  assert.equal(
    selectReusableChannelInstance([row], {
      policy: "idle",
      tags: { machine: "Laptop" },
      machineMatches: (owner, machine) => owner === "u-1" && machine === "machine:m-1",
    })?.instanceId,
    "ch-1:1",
  );

  // Revoked, disabled, unbound, cross-space, non-member, unauthorized caller, or fenced runs never reuse.
  assert.equal(selectReusableChannelInstance([candidate({ grantState: "revoked" })], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([candidate({ policyState: "disabled" })], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([candidate({ bindingSpaceId: null })], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", spaceId: "space-other" }), undefined);
  assert.equal(selectReusableChannelInstance([row], { policy: "idle", spaceId: "space-1" })?.instanceId, "ch-1:1");
  assert.equal(selectReusableChannelInstance([candidate({ ownerIsMember: false })], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([candidate({ callerMayLaunch: false })], { policy: "idle" }), undefined);
  assert.equal(selectReusableChannelInstance([candidate({ executionFenceValid: false })], { policy: "idle" }), undefined);

  // Excluded instance is skipped so multiple @auto? in one message pick distinct instances.
  assert.equal(
    selectReusableChannelInstance([row], { policy: "idle", excludeInstanceIds: new Set(["ch-1:1"]) }),
    undefined,
  );
});

test("REUSABLE_CHANNEL_INSTANCES_SQL is valid Postgres SQL and never references dropped channels.archived_at", async () => {
  assert.doesNotMatch(REUSABLE_CHANNEL_INSTANCES_SQL, /\barchived_at\b/u);
  const parsed = await parse(REUSABLE_CHANNEL_INSTANCES_SQL);
  assert.ok(parsed.stmts?.length === 1, "expected one valid SELECT statement");
});

test("parseReusableInstanceRow extracts real production metadata, presentation, and requested_json fields", () => {
  const row = parseReusableInstanceRow({
    instance_id: "ch-1:3",
    run_id: "ch-1:3#1",
    channel_instance_id: 3,
    instance_status: "offline",
    rest_state: "sleeping",
    updated_at_ms: 5_000,
    owner_user_id: "u-1",
    machine_id: "machine:m-1",
    harness: "claude_code",
    display_name: "claude",
    workspace_canonical_cwd: "/work/managed",
    presentation_json: { repository: "LambdaLabsHQ/xmatrix" },
    metadata_json: {
      preferredRuntimeModel: "claude-opus-4-6",
      wakeRuntimeEffort: "high",
      checkedOutRepos: ["LambdaLabsHQ/xmatrix", "LambdaLabsHQ/other-repo"],
    },
    requested_json: { models: ["fallback-model"], workspaces: ["repo:LambdaLabsHQ/xmatrix"] },
    binding_space_id: "space-1",
    grant_state: "active",
    policy_state: "enabled",
    owner_is_member: true,
    caller_may_launch: true,
    execution_fence_valid: true,
    has_active_exec: false,
    last_completed_ms: 4_500,
    is_live_eligible: false,
    is_resting_eligible: true,
  });
  assert.ok(row);
  assert.equal(row.model, "claude-opus-4-6");
  assert.equal(row.effort, "high");
  assert.equal(row.repo, "LambdaLabsHQ/xmatrix");

  // Matches canonical harness alias (`claude` <-> `claude_code`), model, effort, and secondary checked-out repo.
  assert.equal(
    selectReusableChannelInstance([row], {
      policy: "idle",
      target: { harness: "claude" },
      tags: { model: "claude-opus-4-6", effort: "high", repo: "LambdaLabsHQ/other-repo" },
    })?.instanceId,
    "ch-1:3",
  );
});

test("selectReusableChannelInstance skips resting candidates whose machine daemon is offline while keeping live-idle instances", () => {
  const restingOffline = candidate({
    instanceId: "ch-1:4",
    channelInstanceId: 4,
    instanceStatus: "offline",
    restState: "sleeping",
    machineId: "machine:offline",
    isLiveEligible: false,
    isRestingEligible: true,
    updatedAtMs: 5_000,
    lastCompletedMs: 5_000,
  });
  const restingOnline = candidate({
    instanceId: "ch-1:2",
    channelInstanceId: 2,
    instanceStatus: "offline",
    restState: "sleeping",
    machineId: "machine:online",
    isLiveEligible: false,
    isRestingEligible: true,
    updatedAtMs: 2_000,
    lastCompletedMs: 2_000,
  });
  const restingNoMachine = candidate({
    instanceId: "ch-1:5",
    channelInstanceId: 5,
    instanceStatus: "offline",
    restState: "sleeping",
    machineId: null,
    isLiveEligible: false,
    isRestingEligible: true,
    updatedAtMs: 6_000,
    lastCompletedMs: 6_000,
  });
  const liveIdle = candidate({
    instanceId: "ch-1:1",
    channelInstanceId: 1,
    instanceStatus: "idle",
    machineId: "machine:offline",
    isLiveEligible: true,
    isRestingEligible: false,
    updatedAtMs: 1_000,
  });

  const onlineOnly = (owner, machine) => owner === "u-1" && machine === "machine:online";
  assert.equal(
    selectReusableChannelInstance([restingOffline, restingNoMachine], {
      policy: "idle",
      restingMachineOnline: onlineOnly,
    }),
    undefined,
  );
  assert.equal(
    selectReusableChannelInstance([restingOffline, restingOnline, restingNoMachine], {
      policy: "idle",
      restingMachineOnline: onlineOnly,
    })?.instanceId,
    "ch-1:2",
  );
  assert.equal(
    selectReusableChannelInstance([restingOffline, liveIdle], {
      policy: "idle",
      restingMachineOnline: () => false,
    })?.instanceId,
    "ch-1:1",
  );
});

test("PostgresRegistrationLaunchRepository.findReusableInstance queries online daemons for resting candidates and skips offline ones", async () => {
  const restingRow = {
    instance_id: "ch-dream:1",
    run_id: "ch-dream:1#1",
    channel_instance_id: 1,
    instance_status: "offline",
    rest_state: "sleeping",
    updated_at_ms: 5_000,
    owner_user_id: "u-1",
    machine_id: "machine:m-offline",
    harness: "codex",
    display_name: "codex",
    workspace_canonical_cwd: "/work/managed",
    presentation_json: {},
    metadata_json: {},
    requested_json: {},
    binding_space_id: "space-1",
    grant_state: "active",
    policy_state: "enabled",
    owner_is_member: true,
    caller_may_launch: true,
    execution_fence_valid: true,
    has_active_exec: false,
    last_completed_ms: 4_500,
    is_live_eligible: false,
    is_resting_eligible: true,
  };
  const spaceDb = {
    cacheMode: "disabled",
    transaction: async (_ctx, cb) => cb({
      query: async (q) => {
        assert.equal(q.name, "registration_launch_reusable_instances_v3");
        return [restingRow];
      },
    }),
  };
  let onlineRows = [];
  const directoryQueries = [];
  const directoryDb = {
    cacheMode: "disabled",
    transaction: async (ctx, cb) => {
      assert.equal(ctx.statement, "single_read");
      return cb({
        query: async (q) => {
          directoryQueries.push(q);
          assert.equal(q.name, "registration_launch_reusable_resting_daemons_v1");
          return onlineRows;
        },
      });
    },
  };
  const repo = new PostgresRegistrationLaunchRepository(spaceDb, directoryDb, {
    spaceId: "space-1",
    shardId: "shard-0",
    placementEpoch: 1,
  });

  // Offline daemon -> no reusable resting instance returned.
  assert.equal(
    await repo.findReusableInstance({
      commandId: "space-dream-reuse:1",
      channelId: "ch-dream",
      actorUserId: "u-1",
      policy: "idle",
    }),
    undefined,
  );
  assert.equal(directoryQueries.length, 1);
  assert.deepEqual(directoryQueries[0].values, [["u-1"], ["machine:m-offline"]]);
  const parsed = await parse(directoryQueries[0].text);
  assert.equal(parsed.stmts?.length, 1, "expected valid Postgres SQL for resting daemon liveness lookup");

  // Once daemon is online -> resting instance is returned.
  onlineRows = [{ owner_user_id: "u-1", machine_id: "machine:m-offline" }];
  const match = await repo.findReusableInstance({
    commandId: "space-dream-reuse:2",
    channelId: "ch-dream",
    actorUserId: "u-1",
    policy: "idle",
  });
  assert.equal(match?.instanceId, "ch-dream:1");
  assert.equal(match?.mode, "resting");
});
