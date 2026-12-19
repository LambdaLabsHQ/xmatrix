import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { parse } from "yaml";

import {
  HUB_SUITE_LEDGER_JOB,
  LEDGER_JOBS,
  RECORDED_WORKFLOWS,
  currentLedgerKey,
  ledgerJobOf,
  ledgerRef,
  passedLedgerJobs,
  remoteCommits,
  requiredReleaseLedgerJobs,
  sourceContainedInHead,
  subjectMatchesRun,
  unzipSingleFile,
} from "./ci-ledger.mjs";
import { stampVersionText, versionedPaths } from "./version.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function runRecorder(stub, env = {}) {
  return spawnSync(process.execPath, [
    "--import", `data:text/javascript,${encodeURIComponent(stub)}`,
    "scripts/ci-ledger.mjs", "record-run", "123",
  ], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, GITHUB_TOKEN: "test-token", GITHUB_REPOSITORY: "owner/repo", ...env },
  });
}

// The recorder must recover a transient jobs-list failure before deciding
// what can be recorded. Pure proof/key tests never exercise that HTTP boundary.
test("the recorder recovers a GitHub 502 while reading CI jobs", () => {
  const stub = `
    let jobsReads = 0;
    globalThis.fetch = async (url) => {
      if (url.endsWith('/actions/runs/123')) return Response.json({
        path: '.github/workflows/ci.yml', head_repository: { full_name: 'owner/repo' }
      });
      if (url.endsWith('/jobs?filter=latest&per_page=100')) {
        if (++jobsReads === 1) return new Response('', { status: 502 });
        return Response.json({ jobs: [] });
      }
      throw new Error('unexpected request: ' + url);
    };
    process.on('exit', () => console.log('jobs reads: ' + jobsReads));
  `;
  const result = runRecorder(stub);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /jobs reads: 2/u);
  assert.match(result.stderr, /passed no ledgered job; nothing recorded/u);
});

test("the recorder reads every job page before a matrix can vouch", () => {
  const stub = `
    let pages = 0;
    globalThis.fetch = async (url) => {
      if (url.endsWith('/actions/runs/123')) return Response.json({
        path: '.github/workflows/production-release-request.yml',
        event: 'workflow_dispatch',
        head_repository: { full_name: 'owner/repo' },
        head_branch: 'main',
        head_sha: '${"a".repeat(40)}'
      });
      if (url.includes('/jobs?filter=latest&per_page=100&page=2')) {
        pages += 1;
        return Response.json({ total_count: 101, jobs: [{ name: 'ci / hub (2/4)', conclusion: 'failure' }] });
      }
      if (url.endsWith('/jobs?filter=latest&per_page=100')) {
        pages += 1;
        const jobs = Array.from({ length: 100 }, () => ({ name: 'ci / hub (1/4)', conclusion: 'success' }));
        return Response.json({ total_count: 101, jobs });
      }
      throw new Error('unexpected request: ' + url);
    };
    process.on('exit', () => console.log('job pages: ' + pages));
  `;
  const result = runRecorder(stub, { DEFAULT_BRANCH: "main" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /job pages: 2/u);
  assert.match(result.stderr, /passed no ledgered job; nothing recorded/u);
});

test("the key is the content tree, and a release commit reuses its source's", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-ledger-key-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  try {
    git("init", "--quiet", "--initial-branch=main");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("config", "commit.gpgsign", "false");
    for (const file of versionedPaths) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), readFileSync(path.join(repoRoot, file), "utf8"));
    }
    writeFileSync(path.join(root, "a.ts"), "a\n");
    git("add", "--all");
    git("commit", "--quiet", "--message", "source");
    const source = git("rev-parse", "HEAD");
    const commit = (message, edit) => {
      edit();
      git("commit", "--quiet", "--all", "--message", message);
      return git("rev-parse", "HEAD");
    };
    const stamp = (version) => () => {
      for (const file of versionedPaths) {
        const target = path.join(root, file);
        writeFileSync(target, stampVersionText(file, readFileSync(target, "utf8"), version));
      }
    };
    assert.equal(currentLedgerKey(source, root), git("rev-parse", `${source}^{tree}`));
    const release = commit("Release 99.0.0", stamp("99.0.0"));
    assert.equal(currentLedgerKey(release, root), currentLedgerKey(source, root));
    // Anything besides the stamp is new content with its own key.
    git("checkout", "--quiet", "--detach", source);
    const edited = commit("Release 99.0.1", () => {
      stamp("99.0.1")();
      writeFileSync(path.join(root, "a.ts"), "b\n");
    });
    assert.equal(currentLedgerKey(edited, root), git("rev-parse", `${edited}^{tree}`));
    assert.notEqual(currentLedgerKey(edited, root), currentLedgerKey(source, root));

    // Authored release-notes Markdown under docs/releases/ keeps the ledger key
    // identical to the code tree without docs/releases/ so merging release notes
    // never invalidates existing CI evidence (both when docs/ has sibling files
    // and when docs/ holds only releases/).
    git("checkout", "--quiet", "--detach", source);
    mkdirSync(path.join(root, "docs/releases/5.1.18"), { recursive: true });
    writeFileSync(path.join(root, "docs/releases/5.1.18/web.md"), "- Cleaner release notes.\n");
    writeFileSync(path.join(root, "docs/releases/README.md"), "# Authoring release notes\n");
    git("add", "--all");
    git("commit", "--quiet", "--message", "docs(release): add 5.1.18 notes");
    const withNotesOnlyDocs = git("rev-parse", "HEAD");
    assert.equal(currentLedgerKey(withNotesOnlyDocs, root), currentLedgerKey(source, root));

    git("checkout", "--quiet", "--detach", source);
    mkdirSync(path.join(root, "docs"), { recursive: true });
    writeFileSync(path.join(root, "docs/guide.md"), "# Guide\n");
    git("add", "--all");
    git("commit", "--quiet", "--message", "docs: add guide");
    const withGuide = git("rev-parse", "HEAD");
    const guideTree = git("rev-parse", `${withGuide}^{tree}`);
    assert.equal(currentLedgerKey(withGuide, root), guideTree);

    mkdirSync(path.join(root, "docs/releases/5.1.18"), { recursive: true });
    writeFileSync(path.join(root, "docs/releases/5.1.18/web.md"), "- Cleaner release notes.\n");
    git("add", "--all");
    git("commit", "--quiet", "--message", "docs(release): add 5.1.18 notes beside guide");
    const withGuideAndNotes = git("rev-parse", "HEAD");
    assert.equal(currentLedgerKey(withGuideAndNotes, root), guideTree);

    // Adding an unexpected file under docs/releases/ fails closed to the raw Git tree.
    writeFileSync(path.join(root, "docs/releases/5.1.18/evil.mjs"), "export default 1;\n");
    git("add", "--all");
    git("commit", "--quiet", "--message", "unexpected file in docs/releases");
    const withUnexpected = git("rev-parse", "HEAD");
    assert.equal(currentLedgerKey(withUnexpected, root), git("rev-parse", `${withUnexpected}^{tree}`));
    assert.notEqual(currentLedgerKey(withUnexpected, root), guideTree);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a run vouches only for the commit it could have tested", () => {
  const head = "a".repeat(40);
  const base = "b".repeat(40);
  const merge = "c".repeat(40);
  assert.ok(subjectMatchesRun({ event: "push", head_sha: head }, head, [base]));
  assert.ok(!subjectMatchesRun({ event: "push", head_sha: head }, merge, [base, head]));
  assert.ok(subjectMatchesRun({ event: "pull_request", head_sha: head }, merge, [base, head]));
  assert.ok(!subjectMatchesRun({ event: "pull_request", head_sha: head }, merge, [head, base]));
  assert.ok(!subjectMatchesRun({ event: "pull_request", head_sha: head }, "not-a-sha", [base, head]));
  assert.ok(!subjectMatchesRun({ event: "workflow_dispatch", head_sha: head }, head, [base]));
  const train = {
    event: "workflow_dispatch",
    path: ".github/workflows/production-release-request.yml",
    head_sha: head,
    head_branch: "main",
    default_branch: "main",
  };
  // The shape admits the head or one parent. The stamp proof is verifyRelease,
  // which the recorder runs before it derives the ledger key.
  assert.ok(subjectMatchesRun(train, head, [base]));
  assert.ok(subjectMatchesRun(train, merge, [head]));
  assert.ok(!subjectMatchesRun(train, merge, [base, head]));
  assert.ok(!subjectMatchesRun(train, merge, ["short"]));
  assert.ok(!subjectMatchesRun({ ...train, head_branch: "topic" }, head, [base]));
  assert.ok(!subjectMatchesRun({ ...train, default_branch: undefined }, head, [base]));
  assert.ok(!subjectMatchesRun({ ...train, path: ".github/workflows/public-ci.yml" }, head, [base]));
  assert.ok(!subjectMatchesRun({ ...train, path: ".github/workflows/ci.yml" }, head, [base]));
});

test("a train subject is proved before its ledger key is derived", () => {
  const source = readFileSync(new URL("./ci-ledger.mjs", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("async function recordRun"));
  const proof = body.indexOf("await assertReleaseTrainSubject(");
  const key = body.indexOf("const key = currentLedgerKey(subject)");
  assert.ok(proof > 0 && proof < key);
});

test("a compare status contains the source only when the head has it", () => {
  assert.equal(sourceContainedInHead("ahead"), true);
  assert.equal(sourceContainedInHead("identical"), true);
  assert.equal(sourceContainedInHead("behind"), false);
  assert.equal(sourceContainedInHead("diverged"), false);
  assert.equal(sourceContainedInHead(undefined), false);
});

test("artifact zips are read whether stored or deflated", () => {
  const body = Buffer.from('{"sha":"' + "c".repeat(40) + '"}\n');
  for (const [method, data] of [[0, body], [8, deflateRawSync(body)]]) {
    const name = Buffer.from("ci-ledger-subject.json");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(body.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(0, 42);
    const centralOffset = local.length + name.length + data.length;
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt32LE(central.length + name.length, 12);
    eocd.writeUInt32LE(centralOffset, 16);
    const zip = Buffer.concat([local, name, data, central, name, eocd]);
    assert.deepEqual(unzipSingleFile(zip), body);
  }
});

test("ledger refs are confined to their namespace", () => {
  assert.equal(ledgerRef("hub", "k"), "refs/ci-ledger/hub/k");
  assert.throws(() => ledgerRef("../heads/main", "k"));
});

test("every ledgered job gates on its lookup and CI never holds a write token", () => {
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const job of LEDGER_JOBS) {
    // The Hub suite's ledger entry belongs to the sharded `hub` matrix job.
    const start = ci.indexOf(`\n  ${job === HUB_SUITE_LEDGER_JOB ? "hub" : job}:\n`);
    assert.ok(start >= 0, job);
    const next = ci.slice(start + 1).search(/\n  [a-z][a-z0-9-]*:\n/u);
    const block = ci.slice(start, next < 0 ? undefined : start + 1 + next);
    assert.ok(block.includes(`run: node scripts/ci-ledger.mjs lookup ${job}\n`), job);
    const steps = block.split("\n      - ").slice(1);
    const lookup = steps.findIndex((step) => step.includes("ci-ledger.mjs lookup"));
    // This first-wave job cannot use the selector's result. Its cache hit
    // must avoid dependency installation as well as validation; otherwise
    // the no-op gate still holds a runner and delays the release train.
    if (job === "node-checks") {
      const bootstrap = steps.findIndex((step) => step.includes("uses: ./.github/actions/setup-pnpm-node"));
      assert.ok(bootstrap > lookup, "look up Node evidence before installing dependencies");
      assert.match(steps[bootstrap], /if: steps\.ledger\.outputs\.hit != 'true'/u);
    }
    // Every step after the lookup that runs a check is skipped on a hit.
    for (const step of steps.slice(lookup + 1)) {
      if (/\n        run: /u.test(step) || step.startsWith("name:")) {
        assert.match(step, /if: (?:\$\{\{ .*)?steps\.ledger\.outputs\.hit != 'true'/u, `${job}: ${step.split("\n")[0]}`);
      }
    }
  }
  assert.doesNotMatch(ci, /(?:actions|contents|pull-requests): write/u);
  assert.match(ci, /name: ci-ledger-subject/u);
});

test("a selector-gated ledgered job is never scheduled for content that already passed it", () => {
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const changes = ci.slice(ci.indexOf("\n  changes:\n"), ci.indexOf("\n  node-checks:\n"));
  for (const job of LEDGER_JOBS) {
    const name = job === HUB_SUITE_LEDGER_JOB ? "hub" : job;
    const start = ci.indexOf(`\n  ${name}:\n`);
    const next = ci.slice(start + 1).search(/\n  [a-z][a-z0-9-]*:\n/u);
    const block = ci.slice(start, next < 0 ? undefined : start + 1 + next);
    assert.match(block, /^    needs: changes$/mu, job);
    assert.ok(block.includes(`&& !contains(needs.changes.outputs.reused, ' ${job} ')`), job);
    assert.ok(changes.includes(`jobs+=(`) && new RegExp(`jobs\\+=\\([^)]*\\b${job}\\b`, "u").test(changes), `selector looks up ${job}`);
  }
  assert.ok(changes.includes("node scripts/ci-ledger.mjs reused"));
});

test("release train ledger lookup requires the exact partition set for each scope and channel", () => {
  assert.deepEqual(requiredReleaseLedgerJobs("hub", "beta"), ["node-checks", HUB_SUITE_LEDGER_JOB]);
  assert.deepEqual(requiredReleaseLedgerJobs("hub,web", "beta"), ["node-checks", HUB_SUITE_LEDGER_JOB]);
  assert.deepEqual(requiredReleaseLedgerJobs("web", "beta"), ["node-checks"]);
  assert.deepEqual(requiredReleaseLedgerJobs("web,cli", "stable"), ["node-checks", "web", "rust-cli", "rust-cli-windows"]);
});

test("CI selects a release ref only after verifying its stamp with triggering-revision code", () => {
  const ci = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"));
  for (const [name, job] of Object.entries(ci.jobs)) {
    const checkout = job.steps.findIndex((step) => step.uses === "actions/checkout@v6");
    assert.equal(job.steps[checkout].with.ref, "${{ github.sha }}", name);
    const select = job.steps.findIndex((step) => step.name === "Select the verified release revision");
    assert.ok(select > checkout, name);
    const step = job.steps[select];
    assert.equal(step.if, "inputs.ref != ''", name);
    assert.equal(step.env.CI_SOURCE_SHA, "${{ github.sha }}", name);
    assert.equal(step.env.CI_RELEASE_REF, "${{ inputs.ref }}", name);
    // The existing release-commit tests own rejection of non-stamp changes.
    // This workflow boundary must invoke that verifier before switching code.
    assert.match(step.run, /set -euo pipefail/u);
    const verify = step.run.indexOf('node scripts/release-commit.mjs verify-release "$CI_RELEASE_REF" "$CI_SOURCE_SHA"');
    assert.ok(verify >= 0 && verify < step.run.indexOf('git checkout --detach "$CI_RELEASE_REF"'), name);
    assert.ok(job.steps.slice(checkout + 1, select).every((entry) => !entry.uses?.startsWith("./")), name);
  }
});

test("the recorder runs for every workflow whose runs it accepts", () => {
  const recorder = readFileSync(new URL("../.github/workflows/ci-ledger.yml", import.meta.url), "utf8");
  const names = [...RECORDED_WORKFLOWS].map((file) =>
    readFileSync(new URL(`../${file}`, import.meta.url), "utf8").match(/^name: (.+)$/mu)[1]);
  assert.deepEqual(names, ["CI", "Public Snapshot CI", "Production Release Request"]);
  // The write-token workflow must not admit events its proof verifier rejects.
  assert.match(recorder, /github\.event\.workflow_run\.event == 'push' \|\| github\.event\.workflow_run\.event == 'pull_request'/u);
  // workflow_run.name is the run-name. This request's run-name is the train
  // title, so matching the workflow title skips a real train.
  const request = readFileSync(new URL("../.github/workflows/production-release-request.yml", import.meta.url), "utf8");
  assert.notEqual(request.match(/^name: (.+)$/mu)[1], request.match(/^run-name: (.+)$/mu)[1]);
  assert.match(recorder, /github\.event\.workflow_run\.path == '\.github\/workflows\/production-release-request\.yml'/u);
  assert.doesNotMatch(recorder, /workflow_run\.name ==/u);
  assert.match(recorder, /github\.event\.workflow_run\.event == 'workflow_dispatch'/u);
  assert.match(recorder, /github\.event\.workflow_run\.head_branch == github\.event\.repository\.default_branch/u);
  assert.match(recorder, new RegExp(`workflows: \\[${names.join(", ")}\\]`, "u"));
  assert.match(recorder, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/u);
  assert.match(recorder, /DEFAULT_BRANCH: \$\{\{ github\.event\.repository\.default_branch \}\}/u);
  assert.match(recorder, /run: node scripts\/ci-ledger\.mjs record-run "\$RUN_ID"/u);
});

test("one ls-remote reports exactly the recorded refs among many", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-ledger-"));
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const origin = path.join(root, "origin.git");
  const work = path.join(root, "work");
  git(root, "init", "--quiet", "--bare", origin);
  git(root, "init", "--quiet", work);
  git(work, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "--quiet", "--allow-empty", "-m", "subject");
  const subject = git(work, "rev-parse", "HEAD");
  git(work, "remote", "add", "origin", origin);
  const key = "a".repeat(40);
  git(work, "push", "--quiet", "origin", `${subject}:${ledgerRef("hub", key)}`, `${subject}:${ledgerRef("web", "b".repeat(40))}`);

  const refs = ["hub", "hub-2", "web"].map((job) => ledgerRef(job, key));
  const commits = remoteCommits(refs, { cwd: work });
  assert.deepEqual([...commits], [[ledgerRef("hub", key), subject]]);
});

test("the Hub suite is recorded only from a run that passed all of it", () => {
  const job = (name, conclusion = "success") => ({ name, conclusion });
  assert.deepEqual(passedLedgerJobs([job("hub"), job("web")]).sort(), ["web", HUB_SUITE_LEDGER_JOB].sort());
  assert.deepEqual(passedLedgerJobs([job("hub", "failure")]), []);
  // A run from the retired two-shard layout proves the suite only when both shards passed.
  assert.deepEqual(passedLedgerJobs([job("hub"), job("hub-2")]), [HUB_SUITE_LEDGER_JOB]);
  assert.deepEqual(passedLedgerJobs([job("hub"), job("hub-2", "failure")]), []);
  assert.deepEqual(passedLedgerJobs([job("hub"), job("hub-2", "cancelled")]), []);
  assert.deepEqual(passedLedgerJobs([job(HUB_SUITE_LEDGER_JOB)]), [], "no job can claim the suite by name");
});

test("a pull request's subset jobs never vouch for the full tier a release reuses", () => {
  const fast = ["web-unit", "web-build", "rust-clippy", "rust-clippy-linux", "rust-clippy-windows"];
  assert.deepEqual(passedLedgerJobs(fast.map((name) => ({ name, conclusion: "success" }))), []);
  // `web-check` and `web-channel-perf` are recorded under separate auxiliary
  // names so neither vouches for full `web` E2E, and PR-only `web-check` never
  // vouches for `web-channel-perf`.
  assert.deepEqual(passedLedgerJobs([{ name: "web-check", conclusion: "success" }]), ["web-check"]);
  assert.deepEqual(passedLedgerJobs([{ name: "web-channel-perf", conclusion: "success" }]), ["web-channel-perf"]);
  assert.deepEqual(passedLedgerJobs([{ name: "web-channel-perf", conclusion: "failure" }]), []);
  assert.equal(LEDGER_JOBS.has("web-channel-perf"), false);
});

test("a pull request vouches for the Node checks and Hub suite it ran in full", () => {
  const job = (name, conclusion = "success") => ({ name, conclusion });
  const node = ["node-tests", "node-tests (static)"];
  const hub = ["hub (static)", ...[1, 2, 3, 4].map((shard) => `hub (${shard}/4)`)];
  assert.deepEqual(passedLedgerJobs(node.map((name) => job(name))), ["node-checks"]);
  assert.deepEqual(
    passedLedgerJobs([...node, ...hub, "web-unit"].map((name) => job(name))).sort(),
    [HUB_SUITE_LEDGER_JOB, "node-checks"].sort(),
  );
  // Either half failing, or a cancelled shard, leaves nothing to reuse.
  assert.deepEqual(passedLedgerJobs([job("node-tests"), job("node-tests (static)", "failure")]), []);
  assert.deepEqual(passedLedgerJobs([job("node-tests", "failure"), job("node-tests (static)")]), []);
  assert.deepEqual(passedLedgerJobs([...hub.slice(0, 4).map((name) => job(name)), job("hub (4/4)", "cancelled")]), []);
});

test("a job split over a matrix is recorded only when every entry passed", () => {
  const job = (name, conclusion = "success") => ({ name, conclusion });
  const hub = ["hub (static)", ...[1, 2, 3, 4, 5, 6].map((shard) => `hub (${shard}/6)`)];
  const web = ["web", "web (performance)",
    ...[1, 2, 3, 4].map((shard) => `web (browser ${shard}/4)`)];
  const rust = ["rust-cli (clippy)", "rust-cli (test)"];
  assert.deepEqual(
    passedLedgerJobs([...hub, ...web, ...rust, "rust-cli-windows"].map((name) => job(name))).sort(),
    [HUB_SUITE_LEDGER_JOB, "rust-cli", "rust-cli-windows", "web"].sort(),
  );
  assert.deepEqual(passedLedgerJobs([...hub.slice(0, 6).map((name) => job(name)), job("hub (6/6)", "failure")]), []);
  assert.deepEqual(passedLedgerJobs([job("web"), job("web (browser 2/4)", "cancelled")]), []);
  for (const performance of web.filter((name) => name.includes("performance"))) {
    assert.deepEqual(passedLedgerJobs(web.map((name) => job(name, name === performance ? "failure" : "success"))), []);
  }
  assert.deepEqual(passedLedgerJobs([job("rust-cli (clippy)"), job("rust-cli (test)", "skipped")]), []);
  assert.equal(ledgerJobOf("rust-cli-windows"), "rust-cli-windows");
  assert.equal(ledgerJobOf("hub (static)"), HUB_SUITE_LEDGER_JOB);
  assert.equal(ledgerJobOf("hub (packages)"), HUB_SUITE_LEDGER_JOB);
  assert.equal(ledgerJobOf("hub (tests)"), HUB_SUITE_LEDGER_JOB);
  assert.deepEqual(
    passedLedgerJobs([job("hub (static)"), job("hub (packages)"), job("hub (tests)")]),
    [HUB_SUITE_LEDGER_JOB],
  );
  assert.deepEqual(
    passedLedgerJobs([job("hub (static)"), job("hub (packages)"), job("hub (tests)", "failure")]),
    [],
  );
  // The current hosted layout: the primary web shard also runs the unit tests.
  assert.deepEqual(
    passedLedgerJobs([1, 2, 3, 4].map((shard) => job(`web (${shard}/4)`))),
    ["web"],
  );
  assert.deepEqual(passedLedgerJobs([job("web (1/4)"), job("web (3/4)", "failure")]), []);
  // The public snapshot calls CI as its `validate` job.
  assert.equal(ledgerJobOf("validate / web (browser 1/4)"), "web");
  assert.equal(ledgerJobOf("validate / hub (3/6)"), HUB_SUITE_LEDGER_JOB);
  // The release train calls CI as its `ci` job, so the request run wears that prefix.
  assert.equal(ledgerJobOf("ci / hub (4/4)"), HUB_SUITE_LEDGER_JOB);
  assert.equal(ledgerJobOf("ci / node-checks (duplicates)"), "node-checks");
  assert.deepEqual(
    passedLedgerJobs([
      "ci / hub (static)",
      ...[1, 2, 3, 4].map((shard) => `ci / hub (${shard}/4)`),
      "ci / node-checks",
      "ci / node-checks (duplicates)",
    ].map((name) => job(name))).sort(),
    [HUB_SUITE_LEDGER_JOB, "node-checks"].sort(),
  );
  assert.deepEqual(passedLedgerJobs([
    job("ci / hub (1/4)"), job("ci / hub (2/4)"), job("ci / hub (3/4)"), job("ci / hub (4/4)", "failure"),
  ]), []);
  assert.deepEqual(
    passedLedgerJobs(["rust-cli (clippy)", "rust-cli (test)"].map((name) => job(`validate / ${name}`))),
    ["rust-cli"],
  );
});

test("a retired single-shard hub record never satisfies a Hub suite lookup", () => {
  // Before 2026-09-27 refs/ci-ledger/hub/<key> meant only the first shard passed.
  assert.notEqual(ledgerRef(HUB_SUITE_LEDGER_JOB, "k"), ledgerRef("hub", "k"));
  assert.equal(LEDGER_JOBS.has("hub"), false);
  assert.equal(LEDGER_JOBS.has("hub-2"), false);
});
