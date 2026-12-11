import assert from "node:assert/strict";
import test from "node:test";
import { selectReusableChannelInstance } from "../dist/index.js";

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
