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
      workload: { openingRows: 18 },
    });
    assert.equal(p50.verdict, "verified", `${plan} P50 must verify: ${JSON.stringify(p50)}`);
    assert.ok(p50.upperUs <= 30_000);

    const p95 = verifyChannelLoadPlanBudget(plan, "switchP95", {
      workload: { openingRows: 44 },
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

  const warmVisible = verifyChannelLoadPlanBudget("startup_warm_visible", "startupVisibleP95");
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
