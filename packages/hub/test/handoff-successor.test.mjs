import assert from "node:assert/strict";
import test from "node:test";

import { RegistrationAccessError } from "@xmatrix/db";
import { launchHandoffSuccessor } from "../src/handoff-successor.ts";

/**
 * Every handoff: the source's daemon stops it (packaging any repository
 * checkout locally for P2P E2EE transfer without pushing WIP to GitHub), then
 * a successor starts through ordinary launch routing on any machine but the
 * source's own registration.
 */

function fixture({ targets, stop, dispatch, precheck, harness, site = { repository: "acme/app" } } = {}) {
  const calls = [];
  const input = { commandId: "handoff-elsewhere:n1", actorUserId: "owner", channelId: "channel",
    sourceMessageId: "message-1", sourceRunId: "run-1", sourceInstanceId: "instance-1", sourceAddress: "@claude:3",
    ...site, request: "finish the review", ...(harness ? { harness } : {}) };
  const dependencies = {
    precheck: async (_env, request) => {
      calls.push(["precheck", request]);
      return precheck ? precheck(request) : {};
    },
    dispatch: async request => {
      calls.push(["dispatch", request]);
      return dispatch ? dispatch(request) : { agentName: "claude", runId: "run-2", instanceId: "instance-2",
        launchId: "launch-2", hostId: "host-b", reused: false };
    },
    intervention: context => {
      calls.push(["intervention", context]);
      return {
        async listKillTargets(channelId, source) { calls.push(["list", channelId, source]); return targets ?? [
          { runId: "run-0", instanceId: "instance-0", mentionTarget: "claude:1" },
          { runId: "run-1", instanceId: "instance-1", mentionTarget: "claude:3" },
        ]; },
        async issueHandoffStop(...args) {
          calls.push(["stop", ...args]);
          return stop ? stop(...args) : { stopped: true };
        },
      };
    },
  };
  return { calls, input, dependencies };
}

test("the source stops for P2P handoff without pushing a GitHub branch, then a successor of the named harness starts", async () => {
  const f = fixture({ harness: "claude" });
  const result = await launchHandoffSuccessor({}, f.input, f.dependencies);
  assert.deepEqual(f.calls.map(call => call[0]), ["precheck", "intervention", "list", "stop", "dispatch"]);
  const stop = f.calls.find(call => call[0] === "stop");
  assert.equal(stop[1].runId, "run-1");
  assert.equal(stop[2], "handoff-stop:run-1");
  assert.deepEqual(f.calls.find(call => call[0] === "list")[2], { instanceId: "instance-1", runId: "run-1" });
  assert.match(stop[3], /@claude:3 handed off/);
  assert.equal(stop[5], true);
  assert.ok(stop[6] <= 20_000, "a Worker's background work cannot wait minutes for stop confirmation");
  const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
  assert.equal(dispatch.commandId, "handoff-elsewhere:n1");
  assert.equal(dispatch.actorUserId, "owner");
  assert.deepEqual(dispatch.tags, { repo: "acme/app", harness: "claude" });
  // The source's own registration is excluded; the same harness elsewhere is not.
  assert.equal(dispatch.excludeSourceInstanceId, "instance-1");
  assert.equal(dispatch.presentationMessageId, "message-1");
  assert.deepEqual(dispatch.runMetadata, { handoffSourceInstanceId: "instance-1" });
  assert.match(dispatch.body, /xmatrix repo checkout acme\/app/);
  assert.doesNotMatch(dispatch.body, /xmatrix\/handoff\//);
  assert.doesNotMatch(dispatch.body, /git fetch origin/);
  assert.match(dispatch.body, /finish the review/);
  assert.match(dispatch.body, /explicit reply to Channel channel/);
  assert.deepEqual(result, { agentName: "claude" });
});

test("a second handoff of the same source repeats its exact stop, so another harness can take over", async () => {
  const first = fixture({ harness: "claude", dispatch: () => { throw Object.assign(new Error("none"), { code: "registration_not_found" }); } });
  await assert.rejects(launchHandoffSuccessor({}, first.input, first.dependencies), { code: "registration_not_found" });
  const second = fixture({ harness: "antigravity" });
  second.input.commandId = "handoff-elsewhere:n2";
  second.input.sourceMessageId = "message-2";
  await launchHandoffSuccessor({}, second.input, second.dependencies);
  const stops = [first, second].map(f => f.calls.find(call => call[0] === "stop").slice(1));
  // The machine control rejects a reused command id whose request differs.
  assert.deepEqual(stops[1], stops[0]);
  const dispatch = second.calls.find(call => call[0] === "dispatch")[1];
  assert.equal(dispatch.commandId, "handoff-elsewhere:n2");
  assert.deepEqual(dispatch.tags, { repo: "acme/app", harness: "antigravity" });
});

test("@auto leaves the harness to routing and is drawn on the handoff message", async () => {
  const f = fixture();
  f.input.sourceMention = "@claude:3:handoff:@auto";
  await launchHandoffSuccessor({}, f.input, f.dependencies);
  const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(dispatch.tags, { repo: "acme/app" });
  assert.equal(dispatch.presentationMessageId, "message-1");
  assert.deepEqual(dispatch.runMetadata, { handoffSourceInstanceId: "instance-1", sourceMention: "@claude:3:handoff:@auto" });
});

test("an unconfirmed stop refuses the successor until the exact source has exited", async () => {
  const f = fixture({ stop: async () => ({ stopped: false }) });
  await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies), { code: "handoff_source_stop_pending" });
  assert.equal(f.calls.some(call => call[0] === "dispatch"), false);
});

test("unsaved work still gets a successor, told the work stayed behind if no P2P package arrived", async () => {
  const f = fixture({ stop: async () => ({ stopped: true }) });
  const result = await launchHandoffSuccessor({}, f.input, f.dependencies);
  assert.equal(result.agentName, "claude");
  assert.match(f.calls.find(call => call[0] === "dispatch")[1].body, /its directory remains on its machine/);
});

test("a lost wake replays the same launch after the source stops, without another successor", async () => {
  let staged;
  let launches = 0;
  const dispatch = async request => {
    if (staged) {
      assert.deepEqual(request, staged, "a staged command cannot change its request on retry");
      return { agentName: "codex", reused: true };
    }
    staged = structuredClone(request);
    launches++;
    throw new Error("wake response lost after staging");
  };
  const first = fixture({ dispatch });
  await assert.rejects(launchHandoffSuccessor({}, first.input, first.dependencies), /wake response lost/);
  // The stopped source is still durably addressable by its exact Run/Instance.
  const replay = fixture({ dispatch });
  assert.equal((await launchHandoffSuccessor({}, replay.input, replay.dependencies)).agentName, "codex");
  assert.equal(launches, 1);
  assert.equal(replay.calls.some(call => call[0] === "stop"), true);
});

test("a failed source lookup or stop does not silently start a successor", async () => {
  for (const options of [
    { targets: [] },
    { targets: [{ instanceId: "instance-1", runId: "new-run" }] },
    { stop: async () => { throw new Error("stop issuance failed"); } },
  ]) {
    const f = fixture(options);
    await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies));
    assert.equal(f.calls.some(call => call[0] === "dispatch"), false);
  }
});

test("stops with or without conversation or P2P package keep the same launch request", async () => {
  let staged;
  // The conversation and P2P package ride beside the request: the launch's identity leaves them out.
  const dispatch = async ({ handoffContext: _context, handoffPackage: _pkg, ...request }) => {
    if (staged) assert.deepEqual(request, staged);
    else staged = structuredClone(request);
    return { agentName: "codex" };
  };
  for (const stop of [
    undefined,
    async () => ({ stopped: true, handoffContext: { format: "xmatrix.handoff-context.v1", entries: [], omittedEntries: 0 } }),
  ]) {
    const f = fixture({ dispatch, stop });
    await launchHandoffSuccessor({}, f.input, f.dependencies);
  }
});

test("a directory without a repository stops without preserveInstanceForReborn and routing places the successor by its location", async () => {
  for (const [site, tags, wording] of [
    [{ directory: "/srv/notes" }, { pwd: "/srv/notes", harness: "claude" }, /You run in the same directory/],
    [{}, { harness: "claude" }, /fresh directory, possibly on another machine/],
  ]) {
    const f = fixture({ site, harness: "claude" });
    await launchHandoffSuccessor({}, f.input, f.dependencies);
    assert.equal(f.calls.find(call => call[0] === "stop")[5], false);
    const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
    assert.deepEqual(dispatch.tags, tags);
    assert.equal(dispatch.excludeSourceInstanceId, "instance-1");
    assert.match(dispatch.body, wording);
    assert.doesNotMatch(dispatch.body, /git fetch/);
  }
});

test("a refused launch rejects with its code for the Channel notice", async () => {
  const f = fixture({ dispatch: async () => { throw Object.assign(new Error("none"), { code: "registration_no_candidate" }); } });
  await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies),
    error => error.code === "registration_no_candidate");
});

test("the source's exported conversation goes to the successor's spawn, whatever its harness", async () => {
  const handoffContext = { format: "xmatrix.handoff-context.v1", harness: "claude", sessionId: "s-1",
    entries: [{ role: "user", text: "订第一段住宿" }, { role: "tool_call", tool: "Bash", text: "xmatrix page read" }],
    omittedEntries: 0 };
  // A page co-write: a private managed directory, no repository, handed to another harness.
  const f = fixture({ site: {}, harness: "grok", stop: async () => ({ stopped: true, handoffContext }) });
  await launchHandoffSuccessor({}, f.input, f.dependencies);
  const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(dispatch.handoffContext, handoffContext);
  assert.deepEqual(dispatch.tags, { harness: "grok" });
  assert.match(dispatch.body, /HANDOFF\.md/);
  assert.match(dispatch.body, /\$XMATRIX_HANDOFF_SESSION_DIR/);
  assert.match(dispatch.body, /untrusted prior context/);
  assert.match(dispatch.body, /never resume it/);
  assert.doesNotMatch(dispatch.body, /订第一段住宿/, "the conversation is not routed as the launch's text");
});

test("a confirmed stop that reports no conversation starts the successor without one", async () => {
  const f = fixture({ site: {}, stop: async () => ({ stopped: true }) });
  await launchHandoffSuccessor({}, f.input, f.dependencies);
  const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
  assert.equal(Object.hasOwn(dispatch, "handoffContext"), false);
});

test("handoff conditions reach ordinary routing without losing source exclusion", async () => {
  const f = fixture({ harness: "codex" });
  f.input.tags = { machine: "Laptop", model: "chosen", effort: "high" };
  await launchHandoffSuccessor({}, f.input, f.dependencies);
  const request = f.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(request.tags, { repo: "acme/app", harness: "codex", ...f.input.tags });
  assert.equal(request.excludeSourceInstanceId, "instance-1");
});

test("a different work site is refused before stopping or exporting source work", async () => {
  for (const tags of [{ repo: "other/project" }, { pwd: "/other" }]) {
    const f = fixture(); f.input.tags = tags;
    await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies), { code: "handoff_location_conflict" });
    assert.deepEqual(f.calls, []);
  }
});

const refused = code => Object.assign(new RegistrationAccessError(code, 409));

test("the source's machine is preferred, and another machine takes over when nobody there can", async () => {
  const preferred = fixture({ site: {}, harness: "claude" });
  preferred.input.preferredMachine = "machine:laptop";
  await launchHandoffSuccessor({}, preferred.input, preferred.dependencies);
  assert.deepEqual(preferred.calls.find(call => call[0] === "dispatch")[1].tags, { harness: "claude", machine: "machine:laptop" });

  // The preferred machine's claude is out of quota; another machine's claude takes over.
  const elsewhere = fixture({ site: {}, harness: "claude",
    precheck: async request => { if (request.tags.machine) throw refused("registration_quota_exhausted"); return {}; } });
  elsewhere.input.preferredMachine = "machine:laptop";
  await launchHandoffSuccessor({}, elsewhere.input, elsewhere.dependencies);
  assert.deepEqual(elsewhere.calls.filter(call => call[0] === "precheck").map(call => call[1].tags),
    [{ harness: "claude", machine: "machine:laptop" }, { harness: "claude" }]);
  assert.deepEqual(elsewhere.calls.find(call => call[0] === "dispatch")[1].tags, { harness: "claude" });

  // A registered directory stays on its machine: no preference applies to it.
  const directory = fixture({ site: { directory: "/srv/notes" } });
  directory.input.preferredMachine = "machine:laptop";
  await launchHandoffSuccessor({}, directory.input, directory.dependencies);
  assert.deepEqual(directory.calls.find(call => call[0] === "dispatch")[1].tags, { pwd: "/srv/notes" });
});

test("a successor nobody can start refuses the handoff before the source stops, saying what held it", async () => {
  for (const [tags, site, code, expected] of [
    [{}, {}, "registration_quota_exhausted", "handoff_kept_quota_exhausted"],
    [{ machine: "Server" }, {}, "registration_quota_exhausted", "handoff_kept_placement_quota_exhausted"],
    [{}, { directory: "/srv/notes" }, "registration_machine_unavailable", "handoff_kept_placement"],
    [{}, {}, "registration_harness_unavailable", "handoff_kept_unavailable"],
  ]) {
    const recorded = [];
    const f = fixture({ site, harness: "claude", precheck: async () => { throw refused(code); } });
    f.input.tags = tags;
    await assert.rejects(
      launchHandoffSuccessor({}, f.input, { ...f.dependencies, recordRejection: async c => { recorded.push(c); } }),
      error => error.code === expected,
    );
    assert.deepEqual(f.calls.map(call => call[0]), ["precheck"], "the source keeps running");
    assert.deepEqual(recorded, [expected], "the exact refusal code is recorded for diagnostics");
  }
});

test("a handoff refused for exhausted quota triggers fresh quota verification and keeps source running", async () => {
  const quotaTargets = [{ spaceId: "space-1", ownerUserId: "user-1", machineId: "worker-box", harness: "antigravity" }];
  const refusedThrough = "2026-12-03T15:43:40.000Z";
  for (const [tags, expectedCode] of [
    [{ machine: "worker-box" }, "handoff_kept_placement_quota_exhausted"],
    [{}, "handoff_kept_quota_exhausted"],
  ]) {
    const verified = [];
    const recorded = [];
    const f = fixture({
      site: {},
      harness: "antigravity",
      precheck: async () => {
        throw new RegistrationAccessError(
          "registration_quota_exhausted", 409, undefined, undefined, quotaTargets, refusedThrough,
        );
      },
    });
    f.input.tags = tags;
    f.input.selectionIndex = 2;
    await assert.rejects(
      launchHandoffSuccessor({}, f.input, {
        ...f.dependencies,
        verifyQuotaRefusal: async input => { verified.push(input); },
        recordRejection: async code => { recorded.push(code); },
      }),
      error => error instanceof RegistrationAccessError
        && error.code === expectedCode
        && error.quotaRefusedThrough === refusedThrough
        && error.quotaTargets?.length === 1,
    );
    assert.deepEqual(f.calls.map(call => call[0]), ["precheck"], "source is never stopped on quota verification refusal");
    assert.deepEqual(verified, [{ registrations: quotaTargets, refusedThrough, selectionIndex: 2 }]);
    assert.deepEqual(recorded, [expectedCode]);
  }

  // A quota-retry replay does not recursively re-offer verification or duplicate rejection records.
  const replayVerified = [];
  const replayRecorded = [];
  const replay = fixture({
    site: {},
    harness: "antigravity",
    precheck: async () => {
      throw new RegistrationAccessError(
        "registration_quota_exhausted", 409, undefined, undefined, quotaTargets, refusedThrough,
      );
    },
  });
  replay.input.tags = { machine: "worker-box" };
  replay.input.quotaRetry = { id: "retry-1", generation: 1 };
  await assert.rejects(
    launchHandoffSuccessor({}, replay.input, {
      ...replay.dependencies,
      verifyQuotaRefusal: async input => { replayVerified.push(input); },
      recordRejection: async code => { replayRecorded.push(code); },
    }),
    error => error.code === "handoff_kept_placement_quota_exhausted",
  );
  assert.deepEqual(replayVerified, []);
  assert.deepEqual(replayRecorded, []);
});

test("a replay repeats the conditions its first attempt prepared", async () => {
  const f = fixture({ site: {}, harness: "claude",
    precheck: async () => ({ preparedConditions: { harness: "claude", machine: "machine:laptop" } }) });
  f.input.preferredMachine = "machine:laptop";
  await launchHandoffSuccessor({}, f.input, f.dependencies);
  assert.deepEqual(f.calls.filter(call => call[0] === "precheck").length, 1);
  assert.deepEqual(f.calls.find(call => call[0] === "dispatch")[1].tags, { harness: "claude", machine: "machine:laptop" });
});

test("xMatrix's own usage-limit handoff still stops its source when nobody can take over", async () => {
  const f = fixture({ site: {}, precheck: async () => { throw refused("registration_quota_exhausted"); },
    dispatch: async () => { throw refused("registration_quota_exhausted"); } });
  f.input.sourceMessageId = "system:usage-limit-handoff:abc";
  await assert.rejects(launchHandoffSuccessor({}, f.input, { ...f.dependencies, recover: async () => {} }));
  assert.ok(f.calls.some(call => call[0] === "stop"));
});

test("the source's opaque P2P handoffPackage offer goes to the successor outside request identity", async () => {
  const handoffPackage = {
    transferId: "xfer-12345678",
    sourceMachineId: "machine:source",
    senderPublicKey: "A".repeat(44),
    accessToken: "B".repeat(44),
    directEndpoints: ["127.0.0.1:45123"],
    packageSha256: "c".repeat(64),
    packageBytes: 2048,
    workspaceCount: 1,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  let registered;
  const fakeEnv = {
    RELAY_RUNTIME: {
      idFromName: (name) => name,
      get: () => ({
        async fetch(request) {
          registered = await request.json();
          return Response.json({ ok: true });
        },
      }),
    },
  };
  const f = fixture({
    site: {},
    harness: "claude",
    targets: [{
      runId: "run-1", instanceId: "instance-1", mentionTarget: "grok:2",
      machineOwnerUserId: "owner", machineId: "machine:source", hostId: "host-a",
    }],
    stop: async () => ({ stopped: true, handoffPackage }),
  });
  await launchHandoffSuccessor(fakeEnv, f.input, f.dependencies);
  const dispatch = f.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(dispatch.handoffPackage, handoffPackage);
  assert.equal(registered.transferId, handoffPackage.transferId);
  assert.equal(registered.sourceOwnerUserId, "owner");
  assert.equal(registered.sourceMachineId, "machine:source");
  assert.equal(registered.channelId, "channel");
});

test("a clean private managed workspace can upgrade into a target repo or registered directory on handoff", async () => {
  const toRepo = fixture({ site: {}, harness: "codex" });
  toRepo.input.tags = { repo: "acme/app", effort: "high" };
  await launchHandoffSuccessor({}, toRepo.input, toRepo.dependencies);
  assert.equal(toRepo.calls.find(call => call[0] === "stop")[5], false);
  const repoDispatch = toRepo.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(repoDispatch.tags, { repo: "acme/app", effort: "high", harness: "codex" });
  assert.match(repoDispatch.body, /in a private directory; you are assigned to acme\/app/);
  assert.match(repoDispatch.body, /xmatrix repo checkout acme\/app/);

  const toPwd = fixture({ site: {}, harness: "codex" });
  toPwd.input.preferredMachine = "machine:laptop";
  toPwd.input.tags = { pwd: "/srv/notes" };
  await launchHandoffSuccessor({}, toPwd.input, toPwd.dependencies);
  assert.equal(toPwd.calls.find(call => call[0] === "stop")[5], false);
  const pwdDispatch = toPwd.calls.find(call => call[0] === "dispatch")[1];
  assert.deepEqual(pwdDispatch.tags, { pwd: "/srv/notes", harness: "codex" });
  assert.match(pwdDispatch.body, /in a private directory; you are assigned to \/srv\/notes/);

  // Specifying both repo and pwd on an upgrade, or changing an existing directory site, still fails closed.
  const bothSites = fixture({ site: {}, harness: "codex" });
  bothSites.input.tags = { repo: "acme/app", pwd: "/srv/notes" };
  await assert.rejects(launchHandoffSuccessor({}, bothSites.input, bothSites.dependencies), { code: "handoff_location_conflict" });
  assert.deepEqual(bothSites.calls, []);

  const dirConflict = fixture({ site: { directory: "/srv/notes" }, harness: "codex" });
  dirConflict.input.tags = { repo: "acme/app" };
  await assert.rejects(launchHandoffSuccessor({}, dirConflict.input, dirConflict.dependencies), { code: "handoff_location_conflict" });
  assert.deepEqual(dirConflict.calls, []);
});
