import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  disableDetachedGitMaintenance,
  execFileSync,
  removeTemporaryDirectory,
  spawnSync,
  test,
  tmpdir,
} from "./script-test-fixture.mjs";
import { CI_METRICS_FILENAME, CI_METRICS_REF } from "./ci-budget.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const posix = { skip: process.platform === "win32" };

function resolveRealGit() {
  return execFileSync("which", ["git"], { encoding: "utf8" }).trim();
}

function createGitFixture(t, prefix) {
  const realGit = resolveRealGit();
  const root = mkdtempSync(path.join(tmpdir(), prefix));
  t.after(() => removeTemporaryDirectory(root));
  const origin = path.join(root, "origin.git");
  const work = path.join(root, "work");
  const bin = path.join(root, "bin");
  mkdirSync(work, { recursive: true });
  mkdirSync(bin, { recursive: true });
  execFileSync(realGit, ["init", "--quiet", "--bare", origin]);
  disableDetachedGitMaintenance(origin);
  execFileSync(realGit, ["init", "--quiet", "--initial-branch=beta", work]);
  disableDetachedGitMaintenance(work);
  execFileSync(realGit, ["remote", "add", "origin", origin], { cwd: work });
  return { root, origin, work, bin, realGit };
}

function writeGitShim(binDir, scriptBody) {
  const shim = path.join(binDir, "git");
  writeFileSync(shim, `#!/usr/bin/env bash\nset -euo pipefail\n${scriptBody}\n`);
  chmodSync(shim, 0o755);
  return shim;
}

function writeTransientLsRemoteShim(binDir, marker, realGit) {
  return writeGitShim(
    binDir,
    `
if [ "\${1:-}" = "ls-remote" ] && [ ! -f ${JSON.stringify(marker)} ]; then
  touch ${JSON.stringify(marker)}
  echo "fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': Failed to connect to github.com port 443 after 33 ms: Couldn't connect to server" >&2
  exit 128
fi
exec ${JSON.stringify(realGit)} "$@"
`,
  );
}

function makeFetchStub(runId) {
  const base = Date.parse("2026-12-18T19:30:00Z");
  const iso = (offsetSec) => new Date(base + offsetSec * 1000).toISOString();
  return `
    globalThis.fetch = async (url) => {
      if (url.endsWith('/actions/runs/${runId}')) {
        return Response.json({
          id: ${runId},
          path: '.github/workflows/ci.yml',
          event: 'pull_request',
          conclusion: 'success',
          head_sha: '${"a".repeat(40)}',
          head_branch: 'feat/git-remote-retry-test',
          head_repository: { full_name: 'owner/repo' },
          html_url: 'https://github.com/owner/repo/actions/runs/${runId}',
          created_at: '${iso(0)}',
          updated_at: '${iso(60)}',
        });
      }
      if (url.includes('/actions/runs/${runId}/jobs')) {
        return Response.json({
          total_count: 3,
          jobs: [
            { name: 'changes', conclusion: 'success', created_at: '${iso(0)}', started_at: '${iso(1)}', completed_at: '${iso(5)}' },
            { name: 'node-tests', conclusion: 'success', created_at: '${iso(5)}', started_at: '${iso(8)}', completed_at: '${iso(48)}' },
            { name: 'ci', conclusion: 'success', created_at: '${iso(48)}', started_at: '${iso(49)}', completed_at: '${iso(52)}' },
          ],
        });
      }
      throw new Error('unexpected fetch: ' + url);
    };
  `;
}

function runCiBudget(cwd, binDir, runId) {
  const scriptPath = path.join(repoRoot, "scripts", "ci-budget.mjs");
  const stub = makeFetchStub(runId);
  return spawnSync(
    process.execPath,
    ["--import", `data:text/javascript,${encodeURIComponent(stub)}`, scriptPath, "record-and-check", String(runId)],
    {
      cwd,
      encoding: "utf8",
      timeout: 30_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH ?? ""}`,
        GITHUB_TOKEN: "test-token",
        GITHUB_REPOSITORY: "owner/repo",
      },
    },
  );
}

function readRecordedRunIds(realGit, origin) {
  const raw = execFileSync(realGit, ["show", `${CI_METRICS_REF}:${CI_METRICS_FILENAME}`], {
    cwd: origin,
    encoding: "utf8",
  });
  return JSON.parse(raw).runs.map((item) => item.runId);
}

test("ci-budget record-and-check recovers from transient git ls-remote connect failure", posix, (t) => {
  const { root, origin, work, bin, realGit } = createGitFixture(t, "xmatrix-ci-budget-transient-");
  writeTransientLsRemoteShim(bin, path.join(root, "failed-once"), realGit);

  const result = runCiBudget(work, bin, 50372287362);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Transient git ls-remote failure \(attempt 1\/5\)/u);
  assert.match(result.stdout, /# CI Budget Guard \(PASS\)/u);
  assert.deepEqual(readRecordedRunIds(realGit, origin), [50372287362]);
});

test("ci-budget record-and-check retries real force-with-lease push conflicts and merges concurrent entries", posix, (t) => {
  const { root, origin, work, bin, realGit } = createGitFixture(t, "xmatrix-ci-budget-lease-");
  const peer = path.join(root, "peer");
  mkdirSync(peer, { recursive: true });
  execFileSync(realGit, ["init", "--quiet", peer]);
  disableDetachedGitMaintenance(peer);
  execFileSync(realGit, ["remote", "add", "origin", origin], { cwd: peer });

  const peerHistory = JSON.stringify({
    schemaVersion: 1,
    runs: [{
      runId: 10001,
      sha: "b".repeat(40),
      event: "pull_request",
      branch: "feat/peer",
      url: "https://github.com/owner/repo/actions/runs/10001",
      createdAt: "2026-12-18T19:00:00.000Z",
      updatedAt: "2026-12-18T19:01:00.000Z",
      tier: "fast",
      hasHub: false,
      wallSec: 50,
      queueMedianSec: 3,
      queueMaxSec: 3,
      activeCriticalSec: 40,
      criticalJob: "node-tests",
      jobs: { "node-tests": 40 },
      hubShardSkewSec: null,
      hubShardSpreadSec: null,
    }],
    alerts: {},
  });
  const peerJsonPath = path.join(root, "peer-history.json");
  writeFileSync(peerJsonPath, `${peerHistory}\n`);

  const conflictMarker = path.join(root, "conflicted-once");
  writeGitShim(
    bin,
    `
if [ "\${1:-}" = "push" ] && [ ! -f ${JSON.stringify(conflictMarker)} ]; then
  touch ${JSON.stringify(conflictMarker)}
  blob=$(${JSON.stringify(realGit)} -C ${JSON.stringify(peer)} hash-object -w ${JSON.stringify(peerJsonPath)})
  tree=$(printf '100644 blob %s\\t${CI_METRICS_FILENAME}\\n' "$blob" | ${JSON.stringify(realGit)} -C ${JSON.stringify(peer)} mktree)
  commit=$(${JSON.stringify(realGit)} -C ${JSON.stringify(peer)} -c user.name=peer -c user.email=peer@example.com commit-tree "$tree" -m "peer write")
  ${JSON.stringify(realGit)} -C ${JSON.stringify(peer)} push --quiet --no-verify origin "$commit:${CI_METRICS_REF}"
fi
exec ${JSON.stringify(realGit)} "$@"
`,
  );

  const result = runCiBudget(work, bin, 10002);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Retrying metrics push after lease conflict \(attempt 1\/3\)/u);
  assert.deepEqual(readRecordedRunIds(realGit, origin), [10001, 10002]);
});

test("ci-budget record-and-check fails closed without retrying permanent 403 git errors", posix, (t) => {
  const { root, work, bin, realGit } = createGitFixture(t, "xmatrix-ci-budget-403-");
  const counterFile = path.join(root, "ls-remote-calls");
  writeGitShim(
    bin,
    `
if [ "\${1:-}" = "ls-remote" ]; then
  echo x >> ${JSON.stringify(counterFile)}
  echo "fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': The requested URL returned error: 403" >&2
  exit 128
fi
exec ${JSON.stringify(realGit)} "$@"
`,
  );

  const result = runCiBudget(work, bin, 10003);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stderr, /Transient git/u);
  assert.equal(readFileSync(counterFile, "utf8").trim().split("\n").length, 1);
});

test("ci-ledger lookup recovers from transient git ls-remote connect failure instead of missing the ledger", posix, (t) => {
  const { root, work, bin, realGit } = createGitFixture(t, "xmatrix-ci-ledger-transient-");
  writeFileSync(path.join(work, "a.txt"), "hello\n");
  execFileSync(realGit, ["add", "a.txt"], { cwd: work });
  execFileSync(
    realGit,
    ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "init"],
    { cwd: work },
  );
  const head = execFileSync(realGit, ["rev-parse", "HEAD"], { cwd: work, encoding: "utf8" }).trim();
  const tree = execFileSync(realGit, ["rev-parse", "HEAD^{tree}"], { cwd: work, encoding: "utf8" }).trim();
  execFileSync(realGit, ["push", "--quiet", "origin", `${head}:refs/ci-ledger/node-checks/${tree}`], { cwd: work });

  writeTransientLsRemoteShim(bin, path.join(root, "ledger-failed-once"), realGit);

  const ledgerScript = path.join(repoRoot, "scripts", "ci-ledger.mjs");
  const result = spawnSync(process.execPath, [ledgerScript, "lookup", "node-checks"], {
    cwd: work,
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}` },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Transient git ls-remote failure \(attempt 1\/5\)/u);
  assert.match(result.stdout, /^hit=true$/mu);
});
