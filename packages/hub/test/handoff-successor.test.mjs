import assert from "node:assert/strict";
import test from "node:test";
import {
  attentionShouldKeepChannelPresence,
  daemonSpawnOutcome,
  instanceDeletionFence,
  quotaClassifyHandoffPrecheck,
  quotaRecoveryRoute,
  quotaRetryDecideChoice,
  quotaRetryEvaluateReadiness,
  rebornReuseSessionKey,
  startupFailureWakeGate,
  startupNoticePlan,
  TURN_RETRY_STATES,
  turnRetryFailureTransition,
  turnRetryIsActive,
  turnRetryTerminalActionState,
  unansweredStartVerdict,
} from "@xmatrix/core-mbt";
import { RegistrationAccessError } from "@xmatrix/db";
import { agentRunForbiddenReason } from "../../db/dist/agent-channel-access.js";

import { HandoffPipeBroker } from "../src/handoff-p2p-pipe.ts";
import { launchHandoffSuccessor } from "../src/handoff-successor.ts";
import { humanizeMachineRunFailureDetail } from "../src/machine-run-failure.ts";
import { machineRunFailureNoticeCommand } from "../src/machine-run-failure-notice.ts";

function handoffFixture({ targets, stop, dispatch, precheck, harness, site = { repository: "acme/app" } } = {}) {
  const calls = [];
  const input = {
    commandId: "handoff-elsewhere:n1", actorUserId: "owner", channelId: "channel",
    sourceMessageId: "message-1", sourceRunId: "run-1", sourceInstanceId: "instance-1", sourceAddress: "@claude:3",
    ...site, request: "finish the review", ...(harness ? { harness } : {}),
  };
  const dependencies = {
    precheck: async (_env, request) => (calls.push(["precheck", request]), precheck ? precheck(request) : {}),
    dispatch: async (request) => (calls.push(["dispatch", request]), dispatch ? dispatch(request) : { agentName: "claude", runId: "run-2", instanceId: "instance-2", launchId: "launch-2", hostId: "host-b", reused: false }),
    intervention: (ctx) => (calls.push(["intervention", ctx]), {
      listKillTargets: async (ch, src) => (calls.push(["list", ch, src]), targets ?? [{ runId: "run-0", instanceId: "instance-0", mentionTarget: "claude:1" }, { runId: "run-1", instanceId: "instance-1", mentionTarget: "claude:3" }]),
      issueHandoffStop: async (...args) => (calls.push(["stop", ...args]), stop ? stop(...args) : { stopped: true }),
    }),
  };
  return { calls, input, dependencies };
}

test("launchHandoffSuccessor coordinates P2P stop, retries, context/package forwarding, site upgrades, and quota prechecks", async () => {
  // 1. Happy path P2P handoff without pushing GitHub branch.
  const f1 = handoffFixture({ harness: "claude" });
  f1.input.recoverySourceMessageId = "turn-fail-1";
  assert.deepEqual(await launchHandoffSuccessor({}, f1.input, f1.dependencies), { agentName: "claude", instanceId: "instance-2", runId: "run-2" });
  assert.deepEqual(f1.calls.map((c) => c[0]), ["precheck", "intervention", "list", "stop", "dispatch"]);
  const stop1 = f1.calls.find((c) => c[0] === "stop");
  assert.equal(stop1[2], "handoff-stop:run-1");
  assert.ok(stop1[5] === true && stop1[6] <= 20_000);
  const disp1 = f1.calls.find((c) => c[0] === "dispatch")[1];
  assert.deepEqual(disp1.tags, { repo: "acme/app", harness: "claude" });
  assert.equal(disp1.excludeSourceInstanceId, "instance-1");
  assert.equal(disp1.runMetadata.usageLimitFailureMessageId, "turn-fail-1");
  assert.match(disp1.body, /xmatrix repo checkout acme\/app.*finish the review/su);
  assert.doesNotMatch(disp1.body, /xmatrix\/handoff\/|git fetch origin/u);

  // 2. Repeated handoff repeats exact stop; @auto preserves sourceMention; unconfirmed/missing stop refuses dispatch.
  const fRetry1 = handoffFixture({ harness: "claude", dispatch: () => { throw Object.assign(new Error("none"), { code: "registration_not_found" }); } });
  await assert.rejects(launchHandoffSuccessor({}, fRetry1.input, fRetry1.dependencies), { code: "registration_not_found" });
  const fRetry2 = handoffFixture({ harness: "antigravity" });
  fRetry2.input.commandId = "handoff-elsewhere:n2";
  await launchHandoffSuccessor({}, fRetry2.input, fRetry2.dependencies);
  assert.deepEqual(fRetry2.calls.find((c) => c[0] === "stop").slice(1), fRetry1.calls.find((c) => c[0] === "stop").slice(1));

  const fAuto = handoffFixture();
  fAuto.input.sourceMention = "@claude:3:handoff:@auto";
  await launchHandoffSuccessor({}, fAuto.input, fAuto.dependencies);
  assert.equal(fAuto.calls.find((c) => c[0] === "dispatch")[1].runMetadata.sourceMention, "@claude:3:handoff:@auto");

  for (const opts of [{ stop: async () => ({ stopped: false }) }, { targets: [] }, { targets: [{ instanceId: "instance-1", runId: "new-run" }] }, { stop: async () => { throw new Error("stop failed"); } }]) {
    const f = handoffFixture(opts);
    await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies));
    assert.equal(f.calls.some((c) => c[0] === "dispatch"), false);
  }

  // 3. Lost wake replays identical request; handoffContext & handoffPackage ride outside identity.
  let staged;
  const replayDisp = async ({ handoffContext: _c, handoffPackage: _p, ...req }) => {
    if (staged) { assert.deepEqual(req, staged); return { agentName: "codex", reused: true }; }
    staged = structuredClone(req);
    throw new Error("wake lost");
  };
  await assert.rejects(launchHandoffSuccessor({}, handoffFixture({ dispatch: replayDisp }).input, handoffFixture({ dispatch: replayDisp }).dependencies), /wake lost/u);
  const fRe = handoffFixture({ dispatch: replayDisp, stop: async () => ({ stopped: true, handoffContext: { format: "xmatrix.handoff-context.v1", entries: [], omittedEntries: 0 } }) });
  assert.equal((await launchHandoffSuccessor({}, fRe.input, fRe.dependencies)).agentName, "codex");

  // 4. Context export + P2P package broker registration.
  const handoffContext = { format: "xmatrix.handoff-context.v1", harness: "claude", sessionId: "s-1", entries: [{ role: "user", text: "secret-text" }], omittedEntries: 0 };
  const handoffPackage = { transferId: "xfer-1234", sourceMachineId: "m:src", senderPublicKey: "A".repeat(44), accessToken: "B".repeat(44), directEndpoints: ["127.0.0.1:45123"], packageSha256: "c".repeat(64), packageBytes: 2048, workspaceCount: 1, expiresAt: new Date(Date.now() + 60_000).toISOString() };
  let registered;
  const fPkg = handoffFixture({
    site: {}, harness: "grok",
    targets: [{ runId: "run-1", instanceId: "instance-1", mentionTarget: "grok:2", machineOwnerUserId: "owner", machineId: "m:src", hostId: "h" }],
    stop: async () => ({ stopped: true, handoffContext, handoffPackage }),
  });
  await launchHandoffSuccessor({ RELAY_RUNTIME: { idFromName: (n) => n, get: () => ({ fetch: async (r) => (registered = await r.json(), Response.json({ ok: true })) }) } }, fPkg.input, fPkg.dependencies);
  const pkgDisp = fPkg.calls.find((c) => c[0] === "dispatch")[1];
  assert.deepEqual([pkgDisp.handoffContext, pkgDisp.handoffPackage, registered.transferId], [handoffContext, handoffPackage, "xfer-1234"]);
  assert.match(pkgDisp.body, /HANDOFF\.md.*\$XMATRIX_HANDOFF_SESSION_DIR.*untrusted prior context/su);
  assert.doesNotMatch(pkgDisp.body, /secret-text/u);

  // 5. Private directory upgrades, location conflicts, preferredMachine fallback, and quota prechecks.
  const toRepo = handoffFixture({ site: {}, harness: "codex" });
  toRepo.input.tags = { repo: "acme/app", effort: "high" };
  await launchHandoffSuccessor({}, toRepo.input, toRepo.dependencies);
  assert.match(toRepo.calls.find((c) => c[0] === "dispatch")[1].body, /in a private directory; you are assigned to acme\/app/u);

  for (const [site, tags] of [[{ repository: "acme/app" }, { repo: "other/p" }], [{ directory: "/srv/notes" }, { repo: "acme/app" }], [{}, { repo: "a/b", pwd: "/x" }]]) {
    const f = handoffFixture({ site, harness: "codex" });
    f.input.tags = tags;
    await assert.rejects(launchHandoffSuccessor({}, f.input, f.dependencies), { code: "handoff_location_conflict" });
    assert.deepEqual(f.calls, []);
  }

  const refused = (code) => new RegistrationAccessError(code, 409);
  const fallback = handoffFixture({ site: {}, harness: "claude", precheck: async (r) => { if (r.tags.machine) throw refused("registration_quota_exhausted"); return {}; } });
  fallback.input.preferredMachine = "machine:laptop";
  await launchHandoffSuccessor({}, fallback.input, fallback.dependencies);
  assert.deepEqual(fallback.calls.find((c) => c[0] === "dispatch")[1].tags, { harness: "claude" });

  // Quota precheck keeps source running, verifies quota once (skipped on quotaRetry replay), and stops source on system usage-limit handoff.
  const quotaTargets = [{ spaceId: "s1", ownerUserId: "u1", machineId: "box", harness: "antigravity" }];
  const verified = [], recorded = [];
  const fQ = handoffFixture({ site: {}, harness: "antigravity", precheck: async () => { throw new RegistrationAccessError("registration_quota_exhausted", 409, undefined, undefined, quotaTargets, "2026-12-03T15:43:40.000Z"); } });
  fQ.input.tags = { machine: "box" };
  fQ.input.selectionIndex = 2;
  await assert.rejects(launchHandoffSuccessor({}, fQ.input, { ...fQ.dependencies, verifyQuotaRefusal: async (i) => void verified.push(i), recordRejection: async (c) => void recorded.push(c) }), { code: "handoff_kept_placement_quota_exhausted" });
  assert.deepEqual([verified.length, recorded, fQ.calls.map((c) => c[0])], [1, ["handoff_kept_placement_quota_exhausted"], ["precheck"]]);

  const fQReplay = handoffFixture({ site: {}, harness: "antigravity", precheck: async () => { throw new RegistrationAccessError("registration_quota_exhausted", 409, undefined, undefined, quotaTargets, "2026-12-03T15:43:40.000Z"); } });
  fQReplay.input.quotaRetry = { id: "r1", generation: 1 };
  let replayChecks = 0;
  await assert.rejects(launchHandoffSuccessor({}, fQReplay.input, { ...fQReplay.dependencies, verifyQuotaRefusal: async () => { replayChecks += 1; } }), { code: "handoff_kept_quota_exhausted" });
  assert.equal(replayChecks, 0);

  const fSys = handoffFixture({ site: {}, precheck: async () => { throw refused("registration_quota_exhausted"); }, dispatch: async () => { throw refused("registration_quota_exhausted"); } });
  fSys.input.sourceMessageId = "system:usage-limit-handoff:abc";
  await assert.rejects(launchHandoffSuccessor({}, fSys.input, { ...fSys.dependencies, recover: async () => {} }));
  assert.ok(fSys.calls.some((c) => c[0] === "stop"));

  // Declarative usage-limit handoff preserves birthplace sourceMessageId for presentation,
  // while still stopping the exhausted source and attaching quota recovery to the turn-failure notice.
  const recovered = [];
  const fDecl = handoffFixture({
    site: {},
    precheck: async () => { throw refused("registration_quota_exhausted"); },
    dispatch: async () => { throw refused("registration_machine_not_auto_assigned"); },
  });
  fDecl.input.sourceMessageId = "xmatrix-summon:birthplace-1";
  fDecl.input.usageLimitHandoff = true;
  fDecl.input.recoverySourceMessageId = "turn-failure:notice-1";
  await assert.rejects(
    launchHandoffSuccessor({}, fDecl.input, { ...fDecl.dependencies, recover: async (_env, r) => void recovered.push(r) }),
    { code: "registration_machine_not_auto_assigned" },
  );
  assert.ok(fDecl.calls.some((c) => c[0] === "stop"));
  assert.equal(fDecl.calls.find((c) => c[0] === "dispatch")[1].presentationMessageId, "xmatrix-summon:birthplace-1");
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].sourceMessageId, "turn-failure:notice-1");
  assert.equal(recovered[0].sourceInstanceId, "instance-1");

  const fDeclOk = handoffFixture({ site: {} });
  fDeclOk.input.sourceMessageId = "xmatrix-summon:birthplace-2";
  fDeclOk.input.usageLimitHandoff = true;
  fDeclOk.input.recoverySourceMessageId = "turn-failure:notice-2";
  assert.deepEqual(await launchHandoffSuccessor({}, fDeclOk.input, fDeclOk.dependencies), { agentName: "claude", instanceId: "instance-2", runId: "run-2" });
  assert.equal(fDeclOk.calls.find((c) => c[0] === "dispatch")[1].presentationMessageId, "xmatrix-summon:birthplace-2");
});

test("HandoffPipeBroker pairs single-use tokens, buffers binary frames, and cleans up on close", async () => {
  const origPair = globalThis.WebSocketPair, origResp = globalThis.Response;
  const makeSock = () => ({ sent: [], closed: null, send(d) { this.sent.push(d); }, close(code, reason) { this.closed = { code, reason }; } });
  globalThis.WebSocketPair = class { constructor() { this[0] = makeSock(); this[1] = makeSock(); } };
  globalThis.Response = class extends origResp {
    constructor(body, init) {
      if (init?.status === 101) { super(null, { status: 200 }); this.webSocket = init.webSocket; this.upgradeStatus = 101; return; }
      super(body, init);
    }
    static json(d, i) { return origResp.json(d, i); }
  };
  try {
    const broker = new HandoffPipeBroker(), transferId = "xfer-123456", accepted = [];
    assert.equal(broker.register({ transferId, sourceOwnerUserId: "o1", sourceMachineId: "m:a", sourceHostId: "h", channelId: "ch-1" }).status, 200);
    assert.equal(broker.mintTokens({ transferId, sourceMachineId: "m:a", authorized: false }).status, 403);
    const { senderToken, receiverToken } = await (await broker.mintTokens({ transferId, sourceMachineId: "m:a", authorized: true })).json();
    const req = (role, tok) => new Request(`https://relay-runtime/internal/handoff-pipe/connect?transferId=${transferId}&role=${role}&token=${tok}`, { headers: { upgrade: "websocket" } });
    assert.equal(broker.connect(req("receiver", "bad"), () => {}).status, 403);
    assert.equal(broker.connect(req("receiver", receiverToken), (ws) => accepted.push(ws)).upgradeStatus, 101);
    assert.equal(broker.connect(req("receiver", receiverToken), () => {}).status, 403);
    assert.equal(broker.handleMessage(accepted[0], new Uint8Array([1, 2, 3]).buffer), true);
    assert.equal(broker.connect(req("sender", senderToken), (ws) => accepted.push(ws)).upgradeStatus, 101);
    assert.deepEqual(new Uint8Array(accepted[1].sent[0]), new Uint8Array([1, 2, 3]));
    assert.equal(broker.handleMessage(accepted[1], new Uint8Array([9, 8]).buffer), true);
    assert.deepEqual(new Uint8Array(accepted[0].sent[0]), new Uint8Array([9, 8]));
    assert.equal(broker.handleClose(accepted[0]), true);
    assert.deepEqual([accepted[1].closed?.code, broker.owns(accepted[1]), broker.peekTicket(transferId)], [1000, false, undefined]);
  } finally {
    globalThis.WebSocketPair = origPair;
    globalThis.Response = origResp;
  }
});

test("daemon lifecycle, quota retry, and startup failure formal contracts hold exhaustively across all state tuples", async () => {
  // DL1-DL6 + agentRunForbiddenReason + turn retry.
  for (const spawnOk of [false, true]) {
    for (const recoverableFailure of [false, true]) {
      for (const runStopping of [false, true]) {
        for (const runTerminal of [false, true]) {
          const out = daemonSpawnOutcome({ spawnOk, recoverableFailure, runStopping, runTerminal });
          assert.equal(out.runStatus, runTerminal ? "unchanged" : spawnOk ? (runStopping ? "unchanged" : "running") : recoverableFailure ? "unchanged" : "failed");
          assert.equal(out.launchState, spawnOk ? "spawned" : recoverableFailure ? "queued" : "failed");
        }
      }
    }
  }
  for (const isDeleted of [false, true]) {
    for (const hasStopFailure of [false, true]) {
      const f = instanceDeletionFence({ isDeleted, hasStopFailure });
      assert.deepEqual([f.allowReborn, f.accessAllowed, f.processMayStillRun], [!isDeleted, !isDeleted, hasStopFailure]);
    }
    for (const hasPriorSessionKey of [false, true]) {
      for (const continuityCompatible of [false, true]) {
        assert.equal(rebornReuseSessionKey({ isDeleted, hasPriorSessionKey, continuityCompatible }), !isDeleted && hasPriorSessionKey && continuityCompatible);
      }
    }
  }
  const proof = { runId: "r", instanceId: "i", executionKey: "e" };
  assert.equal(agentRunForbiddenReason({ run: { runStatus: "running", channelId: "c", instanceChannelId: "c", metadata: { executionKey: "e", instanceDeletion: { state: "deleted" } } }, agentId: "i", proof }), "instance_deleted");
  assert.equal(agentRunForbiddenReason({ run: { runStatus: "running", channelId: "c", instanceChannelId: "c", metadata: { executionKey: "e", instanceHandoff: { targetInstanceId: "i2" } } }, agentId: "i", proof }), "instance_handed_off");
  assert.equal(agentRunForbiddenReason({ run: { runStatus: "running", channelId: "c", instanceChannelId: "c", metadata: { executionKey: "e" } }, agentId: "i", proof }), undefined);

  for (const isCapacity of [false, true]) {
    for (const safeToContinue of [false, true]) {
      for (const used of [0, 1, 2, 3]) {
        const next = turnRetryFailureTransition({ isCapacity, safeToContinue, used });
        assert.equal(next.state, !isCapacity ? "ineligible" : !safeToContinue ? "unsafe" : used >= 3 ? "exhausted" : "waiting");
      }
    }
  }
  for (const prevState of TURN_RETRY_STATES) {
    const active = turnRetryIsActive(prevState);
    assert.equal(turnRetryTerminalActionState({ prevState, sameOperation: true, action: "completed" }), active ? "completed" : prevState);
    assert.equal(turnRetryTerminalActionState({ prevState, sameOperation: false, action: "cancelled" }), prevState);
  }
  assert.equal(attentionShouldKeepChannelPresence("working", true, false), true);

  // QR1-QR5.
  for (const state of ["offered", "waiting", "dispatching", "dispatched", "cancelled"]) {
    for (const action of ["wait", "cancel", "check"]) {
      const d = quotaRetryDecideChoice(state, action);
      if (state === "dispatched") assert.deepEqual([d.nextState, d.httpStatus, d.scheduleCheck], ["dispatched", 409, false]);
      else if (state === "cancelled") assert.deepEqual([d.nextState, d.httpStatus], ["cancelled", action === "cancel" ? 202 : 409]);
      else if (action === "cancel") assert.deepEqual([d.nextState, d.httpStatus], ["cancelled", 202]);
      else if (state === "dispatching") assert.equal(d.httpStatus, action === "check" ? 409 : 202);
      else assert.deepEqual([d.nextState, d.httpStatus, d.scheduleCheck], ["waiting", 202, true]);
    }
  }
  for (const quotaOpen of [false, true]) {
    for (const newerThanFence of [false, true]) {
      for (const modelUsedUp of [false, true]) {
        for (const accountOpen of [false, true]) {
          for (const holdExpired of [false, true]) {
            const v = quotaRetryEvaluateReadiness({ quotaOpen, newerThanFence, modelUsedUp, accountOpen, holdExpired });
            assert.deepEqual([v.ready, v.doorbell], [quotaOpen && newerThanFence, !(modelUsedUp && accountOpen)]);
          }
        }
      }
    }
  }
  for (const isModelScoped of [false, true]) {
    for (const hasAltModel of [false, true]) {
      for (const hasSuccessor of [false, true]) {
        for (const sourceSleeping of [false, true]) {
          const r = quotaRecoveryRoute({ isModelScoped, hasAltModel, hasSuccessor, sourceSleeping });
          assert.equal(r.autoSchedule, false);
          assert.equal(r.route, isModelScoped && hasAltModel ? "resume_alt_model" : hasSuccessor ? "handoff_successor" : "offer_wait");
        }
      }
    }
  }
  assert.deepEqual(quotaClassifyHandoffPrecheck({ isUsageLimit: true, isQuotaExhausted: true, hasExplicitPlacement: true }), { keepSource: false, refusalCode: "none", verifyQuota: false });

  // SF1-SF3 + pre-spawn repository failure notices.
  for (const hasSourceMessage of [false, true]) {
    for (const isHeldSession of [false, true]) {
      const p = startupNoticePlan({ hasSourceMessage, isHeldSession });
      assert.deepEqual([p.target, p.postChannelMessage, p.dedupeScope], [hasSourceMessage ? "summon_chip" : "channel_message", !hasSourceMessage, isHeldSession ? "instance" : "run"]);
    }
  }
  for (const priorRestState of ["none", "interrupted", "sleeping", "wake_failed", "stopped"]) {
    assert.deepEqual(startupFailureWakeGate({ isWrapperStartupFailed: true, priorRestState }), { nextRestState: "wake_failed", allowAutoWake: false });
    assert.equal(startupFailureWakeGate({ isWrapperStartupFailed: false, priorRestState }).allowAutoWake, priorRestState === "interrupted" || priorRestState === "sleeping");
  }
  for (let attempts = 0; attempts <= 5; attempts += 1) {
    assert.equal(unansweredStartVerdict({ attempts, agentConnected: true }).verdict, "keep_live");
    assert.equal(unansweredStartVerdict({ attempts, agentConnected: false }).verdict, attempts >= 3 ? "fail_not_answering" : "retry_delivery");
  }
  for (const [reason, code] of [
    ["base_ref_unresolved: could not resolve origin default branch after fetch", "repository_base_unresolved"],
    ["fetch_required_failed: required origin fetch failed (rejected)", "repository_fetch_failed"],
  ]) {
    const raw = `repo pool lease unavailable (${reason}) /private/TOKEN_SENTINEL`;
    const h = humanizeMachineRunFailureDetail(raw);
    assert.equal(h.code, code);
    assert.doesNotMatch(h.summary, /TOKEN_SENTINEL/u);
    const cmd = await machineRunFailureNoticeCommand({ runId: `run:${code}`, channelId: "ch-1", agentName: "codex", detail: raw, ownerUserId: "u1", ownerEmail: "o@e.test", machineId: "m:1", hostId: "h" });
    assert.equal(cmd.residual.appMetadata.failureCode, code);
    assert.doesNotMatch(cmd.body, /TOKEN_SENTINEL/u);
  }
});
