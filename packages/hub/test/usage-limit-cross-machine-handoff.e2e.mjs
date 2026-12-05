import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { usageLimitedOnMachineA } from "./usage-limit-cross-machine-handoff.fixture.mjs";

// Combinatorial state/fence branches (terminal cancel 409, expired-hold fence,
// model-scoped alt-model resume, sleeping stop-before-wake, pinned placement)
// are formally proved in Z3 (`packages/core-mbt/mbt/quota_retry_machine.mbt` +
// `quota_handoff.mbt`) and verified by `quota-retry-formal-contract.test.mjs`
// and `packages/db/test/agent-quota-retry-postgres.test.mjs`.
// This E2E proves the two orthogonal Workerd + WebSocket + PostgreSQL vertical
// wiring slices end to end.
describe("usage-limit cross-machine handoff", { concurrency: 2 }, () => {
  test("a usage-limited Instance's checkout moves to another machine through one handoff:@auto", async () => {
    const commit = "d".repeat(40);
    const { branch, successor } = await usageLimitedOnMachineA(stop => ({
      handoffExport: { branch: stop.handoffExport.branch, state: "pushed", commit, base: "e".repeat(40), dirty: true },
    }));
    assert.ok(successor.prompt.includes(`git fetch origin ${branch} && git checkout --detach FETCH_HEAD`), successor.prompt);
    assert.match(successor.prompt, /including uncommitted and untracked work/);
    assert.match(successor.prompt, /retry for a few minutes/);
  });

  test("when no successor has quota, waiting is opt-in and quota recovery resumes the original session once", async () => {
    await usageLimitedOnMachineA(() => ({}), { waitForQuota: true });
  });
});
