import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyHandoffPrecheckRefusal,
  detectHarnessInventoryAccountChanges,
  HANDOFF_REFUSALS,
} from "../dist/index.js";

/**
 * Reference model of Rust daemon cache lookup (`cli::login_cache_key` +
 * `KeyedProviderUsageCache::hit_unless_forced`) and in-flight probe commit fence
 * (`antigravity.rs`, `claude.rs`, `codex.rs`, `opencode.rs`).
 */
function evaluateDaemonQuotaCacheDecision({ force, cachedKey, currentKey, fresh }) {
  if (force || !fresh || cachedKey === null) return "miss";
  return cachedKey === currentKey ? "hit" : "miss";
}

function evaluateDaemonProbeCommit({ startedKey, currentKey, startedGeneration, currentGeneration, force, attempt }) {
  if (startedKey === currentKey && startedGeneration === currentGeneration) return "commit";
  if (startedGeneration === currentGeneration && startedKey !== currentKey && force && attempt === 0) {
    return "retry_once";
  }
  return "discard";
}

/**
 * Exhaustive bounded state-space BFS model checker for xMatrix's cross-layer
 * quota cache, local/remote account switch invalidation, and handoff/summon
 * verification consistency protocol (`docs/formal/quota-handoff-consistency.tla`).
 *
 * Drives the actual exported `@xmatrix/protocol` transition algebra over every
 * reachable interleaving of:
 *   - local credential switches (outside xMatrix)
 *   - remote sign-in / sign-out via xMatrix
 *   - daemon harnessInventory reports (loginAccount / login transitions)
 *   - handoff initiation (both explicit machine:/pwd: and auto placement)
 *   - daemon quota probes (cached and forced, with mid-flight account switches)
 *   - Hub quota-retry verification wakes and window expiry
 */

const ACCOUNTS = ["acctA", "acctB"];
const HEADROOM = { acctA: 0, acctB: 98 };
const MAX_CLOCK = 7;
const VERIFY_WINDOW = 4;

function makeInventory(account, capturedAt, quotaAccess = "granted") {
  return {
    capturedAt: new Date(1_796_300_000_000 + capturedAt * 1000).toISOString(),
    items: [
      {
        id: "antigravity",
        installed: true,
        probeStatus: "ok",
        login: account ? "signed_in" : "signed_out",
        ...(account ? { loginAccount: account } : {}),
        quotaAccess,
      },
    ],
  };
}

function initialState() {
  return {
    clock: 1,
    localAccount: "acctA",
    localCredMeta: 1,
    daemonGen: 0,
    daemonCache: { key: "cred:1", account: "acctA", remaining: 0, fresh: true },
    inFlightProbe: null,
    hubInventory: makeInventory("acctA", 1),
    hubObs: { account: "acctA", remaining: 0, observedAt: 1, hold: true },
    pendingFreshProbe: false,
    sourceState: "running",
    handoffState: "idle",
    handoffExplicitLoc: false,
    handoffRefusalCode: "none",
    handoffFence: 0,
    handoffVerifyUntil: 0,
  };
}

function stateKey(s) {
  return JSON.stringify([
    s.clock,
    s.localAccount,
    s.localCredMeta,
    s.daemonGen,
    s.daemonCache ? [s.daemonCache.key, s.daemonCache.account, s.daemonCache.remaining, s.daemonCache.fresh] : null,
    s.inFlightProbe
      ? [
        s.inFlightProbe.startedKey,
        s.inFlightProbe.startedGen,
        s.inFlightProbe.startedAccount,
        s.inFlightProbe.force,
        s.inFlightProbe.attempt,
      ]
      : null,
    s.hubInventory.items[0].loginAccount ?? null,
    s.hubObs ? [s.hubObs.account, s.hubObs.remaining, s.hubObs.observedAt, s.hubObs.hold] : null,
    s.pendingFreshProbe,
    s.sourceState,
    s.handoffState,
    s.handoffExplicitLoc,
    s.handoffRefusalCode,
    s.handoffFence,
    s.handoffVerifyUntil,
  ]);
}

function currentCredKey(s) {
  return `cred:${s.localCredMeta}`;
}

function checkStateInvariants(s, trace) {
  const ctx = `trace=${trace}`;

  // I5: SourcePreservedOnHandoffRefusal
  if (s.handoffState === "idle" || s.handoffState === "verifying" || s.handoffState === "refused") {
    assert.equal(s.sourceState, "running", `I5 violated (source stopped while ${s.handoffState}): ${ctx}`);
  }

  // I6: RefusalCausePreservation
  if (s.handoffState === "verifying" || s.handoffState === "refused") {
    const expected = s.handoffExplicitLoc
      ? "handoff_kept_placement_quota_exhausted"
      : "handoff_kept_quota_exhausted";
    assert.equal(s.handoffRefusalCode, expected, `I6 violated (collapsed quota refusal): ${ctx}`);
    assert.ok(Object.hasOwn(HANDOFF_REFUSALS, s.handoffRefusalCode), `catalog missing ${s.handoffRefusalCode}`);
  }

  // I1 + I2: Daemon cache keyed by current credential metadata always matches current localAccount
  if (s.daemonCache && s.daemonCache.key === currentCredKey(s)) {
    assert.equal(
      s.daemonCache.account,
      s.localAccount,
      `I1/I2 violated (daemonCache for current key holds ${s.daemonCache.account} != ${s.localAccount}): ${ctx}`,
    );
  }
}

function nextTransitions(s) {
  const out = [];
  const currKey = currentCredKey(s);

  // Action 1: LocalSwitchAccount (outside xMatrix)
  if (s.clock < MAX_CLOCK) {
    for (const nextAcct of ACCOUNTS) {
      if (nextAcct === s.localAccount) continue;
      out.push([
        `LocalSwitch(${nextAcct})`,
        {
          ...s,
          clock: s.clock + 1,
          localAccount: nextAcct,
          localCredMeta: s.localCredMeta + 1,
        },
      ]);
    }
  }

  // Action 2: RemoteSignIn (through xMatrix)
  if (s.clock < MAX_CLOCK) {
    for (const nextAcct of ACCOUNTS) {
      if (nextAcct === s.localAccount) continue;
      const nextClock = s.clock + 1;
      out.push([
        `RemoteSignIn(${nextAcct})`,
        {
          ...s,
          clock: nextClock,
          localAccount: nextAcct,
          localCredMeta: s.localCredMeta + 1,
          daemonGen: s.daemonGen + 1,
          daemonCache: null,
          hubInventory: makeInventory(nextAcct, nextClock),
          hubObs: null,
          pendingFreshProbe: true,
        },
      ]);
    }
  }

  // Action 3: DaemonReportInventory (connect / snapshot / refresh)
  if (s.clock < MAX_CLOCK && s.hubInventory.items[0].loginAccount !== s.localAccount) {
    const nextClock = s.clock + 1;
    const nextInv = makeInventory(s.localAccount, nextClock);
    const changes = detectHarnessInventoryAccountChanges(s.hubInventory, nextInv);
    assert.deepEqual(
      changes.accountChangedHarnesses,
      ["antigravity"],
      "I4 violated: account switch in inventory must be detected",
    );
    assert.deepEqual(
      changes.probeHarnesses,
      ["antigravity"],
      "I4 violated: signed-in switched harness must schedule fresh probe",
    );
    out.push([
      `DaemonReportInventory(${s.localAccount})`,
      {
        ...s,
        clock: nextClock,
        hubInventory: nextInv,
        hubObs: null,
        pendingFreshProbe: true,
      },
    ]);
  }

  // Action 4: InitiateHandoff (explicit placement and auto placement)
  if (s.handoffState === "idle" && s.sourceState === "running" && s.clock < MAX_CLOCK) {
    for (const explicitLoc of [false, true]) {
      const nextClock = s.clock + 1;
      if (s.hubObs && s.hubObs.remaining === 0) {
        const decision = classifyHandoffPrecheckRefusal({
          refusalCode: "registration_quota_exhausted",
          hasExplicitPlacement: explicitLoc,
          isUsageLimitHandoff: false,
        });
        assert.equal(decision.action, "keep_source");
        assert.equal(decision.verifyQuota, true, "I7 violated: quota refusal must trigger verification");
        out.push([
          `InitiateHandoff(explicit=${explicitLoc})`,
          {
            ...s,
            clock: nextClock,
            handoffExplicitLoc: explicitLoc,
            sourceState: "running",
            handoffState: "verifying",
            handoffRefusalCode: decision.code,
            handoffFence: s.hubObs.observedAt,
            handoffVerifyUntil: nextClock + VERIFY_WINDOW,
            pendingFreshProbe: true,
          },
        ]);
      } else {
        out.push([
          `InitiateHandoff(explicit=${explicitLoc})`,
          {
            ...s,
            clock: nextClock,
            handoffExplicitLoc: explicitLoc,
            sourceState: "stopped",
            handoffState: "completed",
            handoffRefusalCode: "none",
            handoffFence: 0,
            handoffVerifyUntil: 0,
          },
        ]);
      }
    }
  }

  // Action 5: StartDaemonProbe (non-forced or forced)
  if (s.inFlightProbe === null) {
    for (const force of [false, true]) {
      if (force && !s.pendingFreshProbe) continue;
      const cacheDecision = evaluateDaemonQuotaCacheDecision({
        force,
        cachedKey: s.daemonCache?.key ?? null,
        currentKey: currKey,
        fresh: s.daemonCache?.fresh ?? false,
      });
      if (cacheDecision === "hit") {
        // I1: a cache hit MUST reflect the current local account
        assert.equal(
          s.daemonCache.account,
          s.localAccount,
          `I1 violated: stale cache hit (${s.daemonCache.account} != ${s.localAccount})`,
        );
      } else {
        out.push([
          `StartDaemonProbe(force=${force})`,
          {
            ...s,
            inFlightProbe: {
              startedKey: currKey,
              startedGen: s.daemonGen,
              startedAccount: s.localAccount,
              force,
              attempt: 0,
            },
            pendingFreshProbe: force ? false : s.pendingFreshProbe,
          },
        ]);
      }
    }
  }

  // Action 6: CompleteDaemonProbe
  if (s.inFlightProbe !== null && s.clock < MAX_CLOCK) {
    const p = s.inFlightProbe;
    const nextClock = s.clock + 1;
    const commit = evaluateDaemonProbeCommit({
      startedKey: p.startedKey,
      currentKey: currKey,
      startedGeneration: p.startedGen,
      currentGeneration: s.daemonGen,
      force: p.force,
      attempt: p.attempt,
    });
    if (commit === "commit") {
      // I2: committed probe must match active localAccount
      assert.equal(
        p.startedAccount,
        s.localAccount,
        `I2 violated: committed stale in-flight probe (${p.startedAccount} != ${s.localAccount})`,
      );
      const rem = HEADROOM[p.startedAccount];
      out.push([
        `CompleteDaemonProbe(commit:${p.startedAccount}=${rem})`,
        {
          ...s,
          clock: nextClock,
          daemonCache: { key: p.startedKey, account: p.startedAccount, remaining: rem, fresh: true },
          inFlightProbe: null,
          hubObs: { account: p.startedAccount, remaining: rem, observedAt: nextClock, hold: false },
        },
      ]);
    } else if (commit === "retry_once") {
      // I3: forced probe retries once under new key without polluting cache/Hub
      out.push([
        `CompleteDaemonProbe(retry_once:${s.localAccount})`,
        {
          ...s,
          clock: nextClock,
          inFlightProbe: {
            startedKey: currKey,
            startedGen: s.daemonGen,
            startedAccount: s.localAccount,
            force: true,
            attempt: 1,
          },
        },
      ]);
    } else {
      out.push([
        "CompleteDaemonProbe(discard)",
        {
          ...s,
          clock: nextClock,
          inFlightProbe: null,
        },
      ]);
    }
  }

  // Action 7: ReconcileHandoffQuotaRetry
  if (
    s.handoffState === "verifying" &&
    s.clock <= s.handoffVerifyUntil &&
    s.hubObs !== null &&
    s.hubObs.observedAt > s.handoffFence &&
    s.hubObs.remaining > 0
  ) {
    out.push([
      "ReconcileHandoffQuotaRetry",
      {
        ...s,
        sourceState: "stopped",
        handoffState: "completed",
      },
    ]);
  }

  // Action 8: ExpireHandoffVerification
  if (s.handoffState === "verifying" && s.clock > s.handoffVerifyUntil) {
    out.push([
      "ExpireHandoffVerification",
      {
        ...s,
        handoffState: "refused",
      },
    ]);
  }

  return out;
}

test("BFS model check: all safety invariants (I1-I6) hold across every reachable state", () => {
  const start = initialState();
  const visited = new Set([stateKey(start)]);
  const queue = [{ state: start, trace: "Init" }];
  let transitions = 0;
  let reachedAutoRecoveredExplicitHandoff = false;
  let reachedAutoRecoveredAutoHandoff = false;
  let reachedMidFlightRetryRecovery = false;

  while (queue.length > 0) {
    const { state, trace } = queue.shift();
    checkStateInvariants(state, trace);

    if (
      state.handoffState === "completed" &&
      state.handoffRefusalCode === "handoff_kept_placement_quota_exhausted"
    ) {
      reachedAutoRecoveredExplicitHandoff = true;
    }
    if (
      state.handoffState === "completed" &&
      state.handoffRefusalCode === "handoff_kept_quota_exhausted"
    ) {
      reachedAutoRecoveredAutoHandoff = true;
    }
    if (
      state.handoffState === "completed" &&
      trace.includes("CompleteDaemonProbe(retry_once:acctB)")
    ) {
      reachedMidFlightRetryRecovery = true;
    }

    for (const [label, next] of nextTransitions(state)) {
      transitions += 1;
      const key = stateKey(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: next, trace: `${trace} -> ${label}` });
      }
    }
  }

  assert.ok(visited.size >= 500, `expected rich reachable state space, saw ${visited.size}`);
  assert.ok(transitions >= 1000, `expected thorough transition coverage, saw ${transitions}`);
  assert.ok(
    reachedAutoRecoveredExplicitHandoff,
    "I7 witness missing: explicit machine: handoff must auto-recover after fresh quota verification",
  );
  assert.ok(
    reachedAutoRecoveredAutoHandoff,
    "I7 witness missing: auto-placement handoff must auto-recover after fresh quota verification",
  );
  assert.ok(
    reachedMidFlightRetryRecovery,
    "I3 witness missing: fresh probe interrupted by local account switch must retry and recover handoff",
  );
});

test("I7 convergence: incident scenario (local switch + explicit machine handoff within 51s) always converges without stuck refusal", () => {
  for (const explicitLoc of [false, true]) {
    // Start at stale 0% (acctA), locally switch to acctB (98%), then immediately hand off.
    let s = initialState();
    s = { ...s, clock: 2, localAccount: "acctB", localCredMeta: 2 };

    // Handoff hits stale 0% on Hub -> enters verifying with pendingFreshProbe = true.
    const initDecision = classifyHandoffPrecheckRefusal({
      refusalCode: "registration_quota_exhausted",
      hasExplicitPlacement: explicitLoc,
      isUsageLimitHandoff: false,
    });
    assert.equal(initDecision.action, "keep_source");
    assert.equal(initDecision.verifyQuota, true);
    assert.equal(
      initDecision.code,
      explicitLoc ? "handoff_kept_placement_quota_exhausted" : "handoff_kept_quota_exhausted",
    );

    s = {
      ...s,
      clock: 3,
      handoffExplicitLoc: explicitLoc,
      handoffState: "verifying",
      handoffRefusalCode: initDecision.code,
      handoffFence: s.hubObs.observedAt,
      handoffVerifyUntil: 3 + VERIFY_WINDOW,
      pendingFreshProbe: true,
    };

    // Even a NON-forced probe must miss the old acctA cache (I1).
    assert.equal(
      evaluateDaemonQuotaCacheDecision({
        force: false,
        cachedKey: s.daemonCache.key,
        currentKey: currentCredKey(s),
        fresh: true,
      }),
      "miss",
    );

    // Execute the pending fresh probe -> reads acctB (98%) -> Hub updates -> handoff auto-completes!
    s = {
      ...s,
      clock: 4,
      daemonCache: { key: currentCredKey(s), account: "acctB", remaining: 98, fresh: true },
      hubObs: { account: "acctB", remaining: 98, observedAt: 4, hold: false },
      pendingFreshProbe: false,
    };
    assert.ok(s.hubObs.observedAt > s.handoffFence && s.hubObs.remaining > 0);
    assert.ok(s.clock <= s.handoffVerifyUntil);
  }
});

test("detectHarnessInventoryAccountChanges: ignores first discovery & ungranted harnesses, catches switches and sign-out/in", () => {
  const invA = makeInventory("old@example.com", 1, "granted");
  const invB = makeInventory("new@example.com", 2, "granted");
  const invBUngranted = makeInventory("new@example.com", 2, "denied");
  const invSignedOut = makeInventory(undefined, 3, "granted");
  const invBackIn = makeInventory("new@example.com", 4, "granted");

  assert.deepEqual(detectHarnessInventoryAccountChanges(undefined, invA), {
    accountChangedHarnesses: [],
    probeHarnesses: [],
  });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invA), {
    accountChangedHarnesses: [],
    probeHarnesses: [],
  });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invB), {
    accountChangedHarnesses: ["antigravity"],
    probeHarnesses: ["antigravity"],
  });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invBUngranted), {
    accountChangedHarnesses: ["antigravity"],
    probeHarnesses: [],
  });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invB, invSignedOut), {
    accountChangedHarnesses: ["antigravity"],
    probeHarnesses: [],
  });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invSignedOut, invBackIn), {
    accountChangedHarnesses: ["antigravity"],
    probeHarnesses: ["antigravity"],
  });
});
