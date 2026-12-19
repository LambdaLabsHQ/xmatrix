import os from "node:os";
import process from "node:process";

const parallelGroup = "node-check-tests";
const pureContractFiles = Object.freeze([
  "scripts/agent-lifecycle-cleanup-policy.test.mjs",
  "scripts/android-gradle-retry.test.mjs",
  "scripts/android-release-assets.test.mjs",
  "scripts/beta-ui-walkthrough.test.mjs",
  "scripts/channel-release.test.mjs",
  "scripts/check-css-duplicate-rules.test.mjs",
  "scripts/check-declarative-control-invariants.test.mjs",
  "scripts/check-formal-verification-hygiene.test.mjs",
  "scripts/check-lifecycle-ratchet.test.mjs",
  "scripts/check-problem-surface.test.mjs",
  "scripts/check-release-version.test.mjs",
  "scripts/check-unused-imports.test.mjs",
  "scripts/ci-android-toolchain.test.mjs",
  "scripts/ci-areas.test.mjs",
  "scripts/ci-budget.test.mjs",
  "scripts/ci-cache-warm.test.mjs",
  "scripts/ci-cargo-fetch.test.mjs",
  "scripts/ci-host-admission.test.mjs",
  "scripts/ci-playwright-port.test.mjs",
  "scripts/cli-release-toolchain.test.mjs",
  "scripts/cloudflare-workers-api.test.mjs",
  "scripts/configure-release-storage.test.mjs",
  "scripts/deploy-config.test.mjs",
  "scripts/desktop-app-version.test.mjs",
  "scripts/desktop-cli-seed.test.mjs",
  "scripts/desktop-release-signing.test.mjs",
  "scripts/desktop-updater-modules.test.mjs",
  "scripts/formal-coverage.test.mjs",
  "scripts/git-remote.test.mjs",
  "scripts/github-rate-limit.test.mjs",
  "scripts/github-read.test.mjs",
  "scripts/https-enforcement.test.mjs",
  "scripts/hub-canary-deploy.test.mjs",
  "scripts/hub-live-signal.test.mjs",
  "scripts/hub-network-reconnect-catchup.test.mjs",
  "scripts/hub-postdeploy-smoke.test.mjs",
  "scripts/hub-release-handoff.test.mjs",
  "scripts/install-daemon-setup.test.mjs",
  "scripts/install-daemon-setup.windows.test.mjs",
  "scripts/ios-app-store.test.mjs",
  "scripts/ios-testflight.test.mjs",
  "scripts/kache-env.test.mjs",
  "scripts/macos-signing-keychain.test.mjs",
  "scripts/mcp-edge-policy.test.mjs",
  "scripts/new-branch.test.mjs",
  "scripts/web-build-cache.test.mjs",
  "scripts/on-demand-release-authorization.test.mjs",
  "scripts/playwright-linux-deps.test.mjs",
  "scripts/playwright-runtime-policy.test.mjs",
  "scripts/postgres-connection-report.test.mjs",
  "scripts/postgres-lifecycle-maintenance-policy.test.mjs",
  "scripts/postgres-lifecycle-maintenance-workflow.test.mjs",
  "scripts/prepare-windows-desktop-release.test.mjs",
  "scripts/production-deployment-config.test.mjs",
  "scripts/production-release-policy.test.mjs",
  "scripts/prune-actions-caches.test.mjs",
  "scripts/prune-r2-release-assets.test.mjs",
  "scripts/r2-release-download.test.mjs",
  "scripts/r2-sigv4.test.mjs",
  "scripts/release-asset-handoff.test.mjs",
  "scripts/release-commit.test.mjs",
  "scripts/release-dependencies.test.mjs",
  "scripts/release-notes.test.mjs",
  "scripts/release-publication-policy.test.mjs",
  "scripts/release-runner-retry.test.mjs",
  "scripts/release-version-order.test.mjs",
  "scripts/rust-test-threads.test.mjs",
  "scripts/server-beta-deploy.test.mjs",
  "scripts/setup-test-postgres-release.test.mjs",
  "scripts/sparse-checkout-imports.test.mjs",
  "scripts/stable-web-compatibility.test.mjs",
  "scripts/test-content-cache.test.mjs",
  "scripts/test-postgres-tools.test.mjs",
  "scripts/test-telemetry.test.mjs",
  "scripts/turbo-cache.test.mjs",
  "scripts/unidirectional-ifc-redteam.test.mjs",
  "scripts/verify-production-deployment-receipt.test.mjs",
  "scripts/web-postdeploy-smoke.test.mjs",
  "scripts/web-release-handoff.test.mjs",
  "scripts/web-release-retry.test.mjs",
  "scripts/workflow-source.test.mjs",
  "scripts/wrangler-d1-readback.test.mjs",
  "scripts/wrangler-secret-policy.test.mjs",
]);

const childProcessFiles = Object.freeze([
  "scripts/actions-batch-cleanup.test.mjs",
  "scripts/check-duplicates.test.mjs",
  "scripts/chrome-store.test.mjs",
  "scripts/ci-aggregate.test.mjs",
  "scripts/ci-budget-recovery.test.mjs",
  "scripts/ci-ledger.test.mjs",
  "scripts/ci-pnpm-bootstrap.test.mjs",
  "scripts/ci-port-lease.test.mjs",
  "scripts/ci-progress.test.mjs",
  "scripts/deny-scan.test.mjs",
  "scripts/desktop-updater-manifest.test.mjs",
  "scripts/hub-deploy-source-guard.test.mjs",
  "scripts/ios-simulator-gate.test.mjs",
  "scripts/jev-evaluate.test.mjs",
  "scripts/macos-keychain-search-list.test.mjs",
  "scripts/optional-catalog-deployment.test.mjs",
  "scripts/production-postgres-config-policy.test.mjs",
  "scripts/r2-release-store.test.mjs",
  "scripts/release-claim.test.mjs",
  "scripts/release-train.test.mjs",
  "scripts/rust-compile-jobs.test.mjs",
  "scripts/setup-test-postgres.test.mjs",
  "scripts/stop-kache-daemon.test.mjs",
  "scripts/web-build-environment.test.mjs",
]);

export const nodeTestResourceFiles = Object.freeze({
  pureContract: pureContractFiles,
  childProcess: childProcessFiles,
});

export function resolvedNodeTestResourceFiles(allFiles) {
  if (allFiles === undefined) return nodeTestResourceFiles;
  const discovered = new Set(allFiles);
  const classified = new Set();
  for (const files of Object.values(nodeTestResourceFiles)) {
    for (const file of files) {
      if (!discovered.has(file)) throw new Error(`Classified Node test does not exist: ${file}`);
      if (classified.has(file)) throw new Error(`Node test is classified more than once: ${file}`);
      classified.add(file);
    }
  }
  // Newly added tests execute immediately in the bounded child-process lane.
  // Maintainers may later move a test to a more precise resource class, but a
  // missing classification can never make a tracked test silently disappear.
  const unclassified = [...discovered].filter((file) => !classified.has(file)).sort();
  return Object.freeze({
    ...nodeTestResourceFiles,
    childProcess: Object.freeze([...nodeTestResourceFiles.childProcess, ...unclassified]),
  });
}

export function nodeTestConcurrencies(available = os.availableParallelism?.() || os.cpus().length) {
  const parallelism = Number.isSafeInteger(available) && available > 0 ? available : 1;
  return {
    pureContract: parallelism,
    // These files create their own subprocesses. Four file workers keep the
    // aggregate process and descriptor count bounded while the pure lane uses
    // every available core independently.
    childProcess: Math.max(1, Math.min(4, parallelism)),
  };
}

function testStage(label, files, lane, concurrency) {
  return {
    label,
    command: process.execPath,
    args: ["--test", `--test-concurrency=${concurrency}`, ...files],
    parallelGroup,
    parallelLane: lane,
  };
}

export function nodeTestStages(options = {}) {
  const concurrency = nodeTestConcurrencies(options.availableParallelism);
  const resourceFiles = resolvedNodeTestResourceFiles(options.allFiles);
  return [
    testStage("Test pure Node contracts", resourceFiles.pureContract, "pure-contract", concurrency.pureContract),
    testStage(
      "Test child-process Node contracts",
      resourceFiles.childProcess,
      "child-process",
      concurrency.childProcess
    ),
  ].filter((stage) => stage.args.some((arg) => arg.endsWith(".test.mjs") || arg.endsWith(".e2e.mjs")));
}

export const nodeTestParallelGroup = parallelGroup;
