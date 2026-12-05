import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { usageLimitedOnMachineA } from "./usage-limit-cross-machine-handoff.fixture.mjs";

describe("usage-limit cross-machine handoff", { concurrency: 8 }, () => {
test("a usage-limited Instance's checkout moves to another machine through one handoff:@auto", async () => {
  const commit = "d".repeat(40);
  const { branch, successor } = await usageLimitedOnMachineA(stop => ({
    handoffExport: { branch: stop.handoffExport.branch, state: "pushed", commit, base: "e".repeat(40), dirty: true } }));
  assert.ok(successor.prompt.includes(`git fetch origin ${branch} && git checkout --detach FETCH_HEAD`), successor.prompt);
  assert.match(successor.prompt, /including uncommitted and untracked work/);
  assert.match(successor.prompt, /retry for a few minutes/);
});

test("a machine whose daemon predates exports still hands off with branch retries and recovery instructions", async () => {
  const { branch, successor } = await usageLimitedOnMachineA(() => ({}));
  assert.ok(successor.prompt.includes(`git fetch origin ${branch} && git checkout --detach FETCH_HEAD`));
  assert.match(successor.prompt, /If the branch never appears, its directory remains on its machine/);
});

test("an explicit source machine is only preferred: with no quota there, the quota handoff moves to another machine", async () => {
  const { branch, successor } = await usageLimitedOnMachineA(() => ({}), { pinned: true });
  assert.ok(successor.prompt.includes(`git fetch origin ${branch} && git checkout --detach FETCH_HEAD`));
});

test("handing off a sleeping source stops it before the successor's reply can wake it", async () => {
  const { branch, successor } = await usageLimitedOnMachineA(stop => ({ handoffExport: {
    branch: stop.handoffExport.branch, state: "pushed", commit: "d".repeat(40), base: "e".repeat(40), dirty: true,
  } }), { sleeping: true });
  assert.ok(successor.prompt.includes(`git fetch origin ${branch} && git checkout --detach FETCH_HEAD`));
  assert.match(successor.prompt, /including uncommitted and untracked work/);
});

test("when no successor has quota, waiting is opt-in and quota recovery resumes the original session once", async () => {
  await usageLimitedOnMachineA(() => ({}), { waitForQuota: true });
});

test("a turn refused for its model's own quota continues on another model of the same harness", async () => {
  await usageLimitedOnMachineA(() => ({}), { modelScoped: true });
});

test("a cancelled quota wait cannot be reopened by a stale device or create a continuation", async () => {
  await usageLimitedOnMachineA(() => ({}), { waitForQuota: true, cancelWaiting: true });
});

test("a quota-refused initial summon starts once after its author's choice and fresh quota", async () => {
  await usageLimitedOnMachineA(() => ({}), { initialQuota: true });
});
});
