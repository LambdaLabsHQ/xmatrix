import assert from "node:assert/strict";
import test from "node:test";

import { runnerRetryDecision } from "./release-runner-retry.mjs";

// beta.28's macOS CLI job: `xcode-27`, never taken by a runner, no step ran.
const stranded = { name: "cli-build / build (aarch64-apple-darwin,x86_64-apple-darwin)", conclusion: "cancelled",
  runner_name: "", steps: [], labels: ["xcode-27"] };
const built = { name: "cli-build / build (x86_64-unknown-linux-gnu)", conclusion: "success", runner_name: "GitHub Actions 1",
  steps: [{}], labels: ["ubuntu-24.04"] };
const publish = { name: "cli", conclusion: "skipped", runner_name: "", steps: [], labels: [] };
const release = (overrides) => ({ tag: "xmatrix-v4.17.0", conclusion: "failure", attempt: 1,
  jobs: [built, stranded, publish], ...overrides });

test("a stable whose only failure is a macOS job no runner took is re-run once", () => {
  assert.equal(runnerRetryDecision(release()).retry, true);
  assert.equal(runnerRetryDecision(release({ attempt: 2 })).retry, false, "the re-run itself is not re-run");
});

test("a beta is left for the next train, which reopens its intents", () => {
  assert.equal(runnerRetryDecision(release({ tag: "xmatrix-v4.16.1-beta.28" })).retry, false);
});

test("any other failure, or a macOS job that had a runner, is not retried", () => {
  const failedBuild = { ...built, conclusion: "failure" };
  assert.equal(runnerRetryDecision(release({ jobs: [failedBuild, stranded, publish] })).retry, false);
  const ranAndCancelled = { ...stranded, runner_name: "GitHub Actions 2", steps: [{}] };
  assert.equal(runnerRetryDecision(release({ jobs: [built, ranAndCancelled, publish] })).retry, false);
  const linuxStranded = { ...stranded, labels: ["ubuntu-24.04"] };
  assert.equal(runnerRetryDecision(release({ jobs: [linuxStranded, publish] })).retry, false);
  assert.equal(runnerRetryDecision(release({ conclusion: "cancelled" })).retry, false);
});
