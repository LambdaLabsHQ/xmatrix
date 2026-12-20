import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_LOAD_PLAN_SPEC,
  evaluateChannelLoadPlanDag,
  evaluateHubOpenObservedDag,
  verifyChannelLoadPlanBudget,
  verifyOpenBundleBatchRowCap,
} from "../dist/index.js";

test("declarative channel-load-plan DSL proves warm hit and ready preload meet P50 <= 30 ms and P95 <= 50 ms", () => {
  for (const plan of ["switch_hit", "switch_preload_or_network_race"]) {
    const p50 = verifyChannelLoadPlanBudget(plan, "switchP50", {
      workload: { openingRows: 18, preload: { state: "ready" } },
    });
    assert.equal(p50.verdict, "verified", `${plan} P50 must verify: ${JSON.stringify(p50)}`);
    assert.ok(p50.upperUs <= 30_000);

    const p95 = verifyChannelLoadPlanBudget(plan, "switchP95", {
      workload: { openingRows: 44, preload: { state: "ready" } },
    });
    assert.equal(p95.verdict, "verified", `${plan} P95 must verify: ${JSON.stringify(p95)}`);
    assert.ok(p95.upperUs <= 50_000);
    assert.ok(p95.totalViolBps <= 500);
  }
});

test("declarative channel-load-plan DSL proves cold network miss is mathematically infeasible for P95 <= 50 ms without pre-click local materialization", () => {
  const coldMiss = verifyChannelLoadPlanBudget("switch_miss_network", "switchP95");
  const hubOpenBound = evaluateChannelLoadPlanDag("hub_channel_open", {
    maxViolBps: CHANNEL_LOAD_PLAN_SPEC.targets.switchP95.maxViolBps,
  });
  assert.ok(hubOpenBound.lowerUs >= 36_000);
  assert.equal(coldMiss.verdict, "infeasible");
  assert.ok(
    coldMiss.lowerUs > CHANNEL_LOAD_PLAN_SPEC.targets.switchP95.targetUs,
    `expected physical lower bound ${coldMiss.lowerUs} us > 50,000 us`,
  );
});

test("union-bound P95 rejects unverified tail-violation sum and unmodeled 3,010 ms Hub gap (#164, #166)", () => {
  // Disjoint 5% slow tails across client stages exceed 5% end-to-end P95 tail budget.
  const tailOverflow = verifyChannelLoadPlanBudget("switch_hit", "switchP95", {
    stageOverrides: {
      client_shell_isolated_commit: { tailViolBps: 350 },
      client_paint_frame: { tailViolBps: 300 },
    },
  });
  assert.equal(tailOverflow.verdict, "unverified_gap");
  assert.ok(tailOverflow.totalViolBps > 500);

  // Live #166 sample: total 3,224 ms while history=39 ms and bundle=175 ms -> 3,010 ms unaccounted gap,
  // and 214 ms observed required work already exceeds 50 ms (`infeasible` against 50 ms).
  const unclosed = evaluateHubOpenObservedDag({
    totalWallMs: 3_224,
    historyWallMs: 39,
    memoryContextWallMs: 28,
    editsAndPagesWallMs: 175,
    launchesWallMs: 22,
    privateResultsWallMs: 0,
  });
  assert.equal(unclosed.modeledWallMs, 214);
  assert.equal(unclosed.unaccountedWallMs, 3_010);
  assert.equal(unclosed.p95Decision.verdict, "infeasible");

  // When modeled work is 35 ms (<= 50 ms) but total is 3,045 ms, the 3,010 ms unaccounted gap forces `unverified_gap`.
  const fastDbWithUnmodeledStall = evaluateHubOpenObservedDag({
    totalWallMs: 3_045,
    historyWallMs: 15,
    memoryContextWallMs: 12,
    editsAndPagesWallMs: 20,
    launchesWallMs: 10,
    privateResultsWallMs: 0,
  });
  assert.equal(fastDbWithUnmodeledStall.modeledWallMs, 35);
  assert.equal(fastDbWithUnmodeledStall.unaccountedWallMs, 3_010);
  assert.equal(fastDbWithUnmodeledStall.p95Decision.verdict, "unverified_gap");

  // Once authParseWallMs + revocationWallMs account for the pre/post phases, unaccountedWallMs drops to 0.
  const closed = evaluateHubOpenObservedDag({
    totalWallMs: 3_224,
    authParseWallMs: 120,
    historyWallMs: 39,
    memoryContextWallMs: 28,
    editsAndPagesWallMs: 175,
    launchesWallMs: 22,
    privateResultsWallMs: 0,
    sidecarsWallMs: 45,
    revocationWallMs: 2_890,
  });
  assert.equal(closed.unaccountedWallMs, 0);
  assert.equal(closed.modeledWallMs, 3_224);
});

test("verifyOpenBundleBatchRowCap enforces 16 x 2,000 active block non-truncation invariant", () => {
  assert.equal(verifyOpenBundleBatchRowCap(), true);
  assert.equal(verifyOpenBundleBatchRowCap({ sharedActiveBlockRowCap: 10_000 }), false);
  assert.equal(verifyOpenBundleBatchRowCap({ perPageActiveBlockLimit: 1_000 }), false);
});

test("CEGAR #188: warm startup list <= 50 ms and visible <= 100 ms verify, while post-entry auth/chunk serialization fails", () => {
  const warmList = verifyChannelLoadPlanBudget("startup_warm_list", "startupListP95");
  assert.equal(warmList.verdict, "verified", `startup_warm_list must verify: ${JSON.stringify(warmList)}`);
  assert.ok(warmList.upperUs <= 50_000);

  const warmVisible = verifyChannelLoadPlanBudget("startup_warm_visible", "startupVisibleP95", {
    workload: { startupSnapshot: "complete" },
  });
  assert.equal(warmVisible.verdict, "verified", `startup_warm_visible must verify: ${JSON.stringify(warmVisible)}`);
  assert.ok(warmVisible.upperUs <= 100_000);

  // Counterexample 19:45:24 (#188): serializing list behind post-entry get-session / low-priority chunk wave blows 50 ms.
  const serializedAuthList = verifyChannelLoadPlanBudget("startup_warm_list", "startupListP95", {
    stageOverrides: {
      startup_shell_list_commit: { minFixedUs: 55_000, baseUpperUs: 4_083_000 },
    },
  });
  assert.equal(serializedAuthList.verdict, "infeasible");
});

test("CEGAR #188: asymmetric WS focus vs preload openBundle race eliminates 3s+ sidecar waterfall when preload is preserved", () => {
  const proxyOverrides = {
    network_edge_rtt: { minFixedUs: 450_000, baseUpperUs: 550_000 },
    ws_focus_bare_messages: { minFixedUs: 380_000, baseUpperUs: 483_000 },
    client_sidecar_waterfall_fallback: { minFixedUs: 1_650_000, baseUpperUs: 3_200_000 },
  };
  const droppedPreload = evaluateChannelLoadPlanDag("switch_ws_vs_preload_bundle_race", {
    stageOverrides: proxyOverrides,
    preservesCompleteBranchOverride: false,
  });
  const preservedPreload = evaluateChannelLoadPlanDag("switch_ws_vs_preload_bundle_race", {
    stageOverrides: proxyOverrides,
    preservesCompleteBranchOverride: true,
  });
  assert.deepEqual(evaluateChannelLoadPlanDag("switch_ws_vs_preload_bundle_race", {
    stageOverrides: proxyOverrides,
  }), droppedPreload, "a surviving complete read needs evidence");
  assert.ok(
    droppedPreload.upperUs >= 3_500_000,
    `orphaned preload must expose >= 3.5 s sidecar waterfall: ${droppedPreload.upperUs} us`,
  );
  assert.ok(
    preservedPreload.upperUs <= 850_000,
    `preserved preload must bound frame-ready latency by single openBundle RTT: ${preservedPreload.upperUs} us`,
  );
  assert.ok(preservedPreload.upperUs < droppedPreload.upperUs / 4);
});

test("CEGAR #204: 3x pre-paint React commit amplification + unpooled portal listeners + sync EditorView.destroy + 60Hz VSync quantization fails 30/50 ms switch budget, while sub-8.33ms pre-paint path verifies", () => {
  const counterexample204 = verifyChannelLoadPlanBudget("switch_hit", "switchP95", {
    workload: { openingRows: 25 },
    stageOverrides: {
      client_shell_isolated_commit: { baseUpperUs: 4_500, queueWaitUs: 2_000, perItemUs: 450 },
    },
    frame0CommitOverride: {
      commitPasses: 3,
      unpooledPortalRowUs: 140,
      syncEditorTeardownUs: 4_000,
    },
  });
  assert.equal(counterexample204.verdict, "unverified_gap");
  assert.ok(
    counterexample204.upperUs > 65_000,
    `expected 3x pre-paint commit amplification to exceed 65 ms (matching 65.7 ms benchmark), got ${counterexample204.upperUs} us`,
  );

  // 60Hz VSync counterexample: even with 1 commit pass, uncached 25.6 ms pre-paint work misses VSync #1 (8.33 ms)
  // and VSync #2 (25.0 ms), forcing P50 >= 41.9 ms (> 30 ms) and P95 > 50 ms!
  const uncachedPrePaintP50 = verifyChannelLoadPlanBudget("switch_hit", "switchP50", {
    workload: { openingRows: 28 },
    stageOverrides: {
      client_shell_isolated_commit: { minFixedUs: 25_200, baseUpperUs: 25_600, queueWaitUs: 0, perItemUs: 0 },
    },
  });
  assert.equal(uncachedPrePaintP50.verdict, "infeasible");
  assert.ok(uncachedPrePaintP50.lowerUs > 40_000);

  const doubleCommitOnly = verifyChannelLoadPlanBudget("switch_hit", "switchP50", {
    workload: { openingRows: 18 },
    frame0CommitOverride: { commitPasses: 2 },
  });
  assert.equal(doubleCommitOnly.verdict, "unverified_gap");
  assert.ok(doubleCommitOnly.upperUs > 30_000);

  const doubleCommitWithPreempt = verifyChannelLoadPlanBudget("switch_hit", "switchP95", {
    workload: { openingRows: 25 },
    frame0CommitOverride: {
      commitPasses: 2,
      syncEditorTeardownUs: 3_760,
      deferredPreemptUs: 12_100,
    },
  });
  assert.equal(doubleCommitWithPreempt.verdict, "unverified_gap");
  assert.ok(
    doubleCommitWithPreempt.upperUs > 56_000,
    `expected passive catalog-resolve re-render + useDeferredValue MessageChannel preemption to exceed 56 ms (matching 56.2/61.6 ms counterexample), got ${doubleCommitWithPreempt.upperUs} us`,
  );

  const singleCommitPooled = verifyChannelLoadPlanBudget("switch_hit", "switchP50", {
    workload: { openingRows: 18 },
  });
  assert.equal(singleCommitPooled.verdict, "verified");
  assert.ok(singleCommitPooled.upperUs <= 30_000);
});

test("CEGAR v3.3 (#188-rich): passive ProseMirror LiveBlockEditor instantiation on Frame 0 makes rich switch infeasible (>60 ms), while post-paint deferral + prewarmed rich AST verifies", () => {
  const eagerLiveEditor = verifyChannelLoadPlanBudget("switch_hit", "switchP95", {
    workload: { openingRows: 18 },
    frame0CommitOverride: {
      defersPassiveLiveEditor: false,
      prewarmedRestingAst: false,
    },
  });
  assert.equal(eagerLiveEditor.verdict, "infeasible");
  assert.ok(
    eagerLiveEditor.lowerUs > 55_000 && eagerLiveEditor.upperUs > 80_000,
    `expected eager passive ProseMirror mount to blow 50 ms P95 budget, got ${JSON.stringify(eagerLiveEditor)}`,
  );

  const coldAstOnly = verifyChannelLoadPlanBudget("switch_hit", "switchP50", {
    workload: { openingRows: 18 },
    frame0CommitOverride: {
      defersPassiveLiveEditor: true,
      prewarmedRestingAst: false,
    },
  });
  assert.equal(coldAstOnly.verdict, "unverified_gap");
  assert.ok(coldAstOnly.upperUs > 30_000);

  const deferredPrewarmedP50 = verifyChannelLoadPlanBudget("switch_hit", "switchP50", {
    workload: { openingRows: 18 },
  });
  assert.equal(deferredPrewarmedP50.verdict, "verified");
  assert.ok(deferredPrewarmedP50.upperUs <= 30_000);

  const deferredPrewarmedP95 = verifyChannelLoadPlanBudget("switch_hit", "switchP95", {
    workload: { openingRows: 23 },
  });
  assert.equal(deferredPrewarmedP95.verdict, "verified");
  assert.ok(deferredPrewarmedP95.upperUs <= 50_000);
});

test("a cached 18-row tail cannot certify a frame with outstanding Memory", () => {
  const budget = preload => verifyChannelLoadPlanBudget("switch_preload_or_network_race", "switchP95", {
    workload: { openingRows: 18, preload },
  });
  for (const partial of [undefined, { state: "invalid" }, { state: "pending" },
    { state: "pending", remaining: { lowerUs: 2_000_000, upperUs: 2_552_000, tailViolBps: 0 } }]) {
    assert.notEqual(budget(partial).verdict, "verified", JSON.stringify(partial));
  }
  const ready = budget({ state: "ready" });
  const bounded = budget({ state: "pending", remaining: { lowerUs: 900, upperUs: 1_000, tailViolBps: 0 } });
  assert.equal(ready.verdict, "verified");
  assert.equal(bounded.verdict, "verified");
  assert.ok(bounded.lowerUs > ready.lowerUs);
  assert.equal(budget({ state: "invalid" }).verdict, "infeasible");
});

test("joining the sole outstanding bundle cannot borrow an imaginary second network request", () => {
  const join = preload => verifyChannelLoadPlanBudget("switch_join_preload", "switchP95", {
    workload: { openingRows: 18, preload },
  });
  const delayed = join({ state: "pending", remaining: { lowerUs: 2_000_000, upperUs: 2_552_000, tailViolBps: 0 } });
  assert.equal(delayed.verdict, "infeasible");
  assert.ok(delayed.lowerUs >= 2_000_000);
  assert.equal(join({ state: "ready" }).verdict, "verified");
  for (const preload of [undefined, { state: "pending" }, { state: "invalid" }]) {
    assert.equal(join(preload).verdict, "unverified_gap");
  }
});

test("unusable remaining-work evidence cannot be rounded into a free preload", () => {
  for (const remaining of [
    { lowerUs: 0, upperUs: NaN, tailViolBps: 0 },
    { lowerUs: 300, upperUs: 0, tailViolBps: 0 },
    { lowerUs: 0, upperUs: 100, tailViolBps: -1 },
    { lowerUs: 0, upperUs: 100 },
  ]) {
    const result = verifyChannelLoadPlanBudget("switch_join_preload", "switchP95", {
      workload: { openingRows: 18, preload: { state: "pending", remaining } },
    });
    assert.equal(result.verdict, "unverified_gap");
  }
});

test("a warm list alone cannot certify the local startup frame, even with a fast IDB lookup", () => {
  for (const startupSnapshot of [undefined, "catalog_only", "stale"]) {
    const result = verifyChannelLoadPlanBudget("startup_warm_visible", "startupVisibleP95", {
      workload: { startupSnapshot },
      stageOverrides: { network_edge_rtt: { minFixedUs: 500_000 } },
    });
    assert.notEqual(result.verdict, "verified");
  }
});
