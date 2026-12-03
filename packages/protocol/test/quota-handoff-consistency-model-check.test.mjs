import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyHandoffPrecheckRefusal,
  detectHarnessInventoryAccountChanges,
  HANDOFF_REFUSALS,
} from "../dist/index.js";

/**
 * Contract & boundary integration tests for the quota/handoff consistency adapter.
 * Universal safety invariants I1-I7 are formally proved by Z3 in
 * `packages/core-mbt/mbt/quota_handoff.mbt` (`moon prove --deny-warn`).
 */

function makeInventory(account, capturedAt, quotaAccess = "granted", extraItems = []) {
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
      ...extraItems,
    ],
  };
}

test("classifyHandoffPrecheckRefusal maps Z3-proved codes to registered HANDOFF_REFUSALS entries", () => {
  for (const hasExplicitPlacement of [false, true]) {
    const quota = classifyHandoffPrecheckRefusal({
      refusalCode: "registration_quota_exhausted",
      hasExplicitPlacement,
      isUsageLimitHandoff: false,
    });
    assert.equal(quota.action, "keep_source");
    assert.equal(quota.verifyQuota, true);
    assert.equal(
      quota.code,
      hasExplicitPlacement ? "handoff_kept_placement_quota_exhausted" : "handoff_kept_quota_exhausted",
    );
    assert.ok(Object.hasOwn(HANDOFF_REFUSALS, quota.code));

    const other = classifyHandoffPrecheckRefusal({
      refusalCode: "machine_offline",
      hasExplicitPlacement,
      isUsageLimitHandoff: false,
    });
    assert.equal(other.action, "keep_source");
    assert.equal(other.verifyQuota, false);
    assert.ok(Object.hasOwn(HANDOFF_REFUSALS, other.code));
  }

  assert.deepEqual(
    classifyHandoffPrecheckRefusal({
      refusalCode: "registration_quota_exhausted",
      hasExplicitPlacement: true,
      isUsageLimitHandoff: true,
    }),
    { action: "proceed_stop_then_offer" },
  );
});

test("detectHarnessInventoryAccountChanges ignores discovery/denied, catches switches, and deduplicates ids", () => {
  const invA = makeInventory("old@example.com", 1, "granted");
  const invB = makeInventory("new@example.com", 2, "granted");
  const invBDup = makeInventory("new@example.com", 2, "granted", [
    { id: "antigravity", installed: true, probeStatus: "ok", login: "signed_in", loginAccount: "new@example.com", quotaAccess: "granted" },
  ]);
  const invBUngranted = makeInventory("new@example.com", 2, "denied");
  const invSignedOut = makeInventory(undefined, 3, "granted");
  const invBackIn = makeInventory("new@example.com", 4, "granted");

  assert.deepEqual(detectHarnessInventoryAccountChanges(undefined, invA), { accountChangedHarnesses: [], probeHarnesses: [] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invA), { accountChangedHarnesses: [], probeHarnesses: [] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invB), { accountChangedHarnesses: ["antigravity"], probeHarnesses: ["antigravity"] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invBDup), { accountChangedHarnesses: ["antigravity"], probeHarnesses: ["antigravity"] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invA, invBUngranted), { accountChangedHarnesses: ["antigravity"], probeHarnesses: [] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invB, invSignedOut), { accountChangedHarnesses: ["antigravity"], probeHarnesses: [] });
  assert.deepEqual(detectHarnessInventoryAccountChanges(invSignedOut, invBackIn), { accountChangedHarnesses: ["antigravity"], probeHarnesses: ["antigravity"] });
});
