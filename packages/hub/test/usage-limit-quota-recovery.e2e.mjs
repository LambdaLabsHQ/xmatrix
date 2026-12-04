import { describe, test } from "node:test";
import { usageLimitedOnMachineA } from "./usage-limit-cross-machine-handoff.fixture.mjs";

describe("usage-limit quota recovery", { concurrency: 4 }, () => {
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
