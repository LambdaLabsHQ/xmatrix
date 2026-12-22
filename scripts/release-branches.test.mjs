import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { inspectBranches, stableUpdate } from "./release-branches.mjs";
import { fixtureRepository } from "./release-commit-test-fixture.mjs";

function rehearsal(t) {
  const repo = fixtureRepository();
  const { root, git, source, cut } = repo;
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tag = (revision, version, options) => {
    const deploy = cut(revision, version, options);
    const name = `xmatrix-v${version}`;
    const channel = version.includes("-beta.") ? "beta" : "stable";
    git("tag", "-a", name, deploy, "-m", `scope: web\nchannel: ${channel}\nsource: ${revision}`);
    return name;
  };
  const stable = tag(source, "5.1.14");
  git("switch", "-q", "main");
  const fix = repo.commit("fix", () => writeFileSync(join(root, "source.txt"), "corrected\n"));
  return { ...repo, tag, stable, fix, check: (...args) => inspectBranches(root, args) };
}

test("a hotfix uses the source, rejects unrelated changes and must retain its identity on rejoin", (t) => {
  const { root, git, stable, source, fix, check } = rehearsal(t);
  git("switch", "-q", "-c", "beta", source);
  writeFileSync(join(root, "later"), "unreleased\n");
  git("add", "later");
  git("commit", "-qm", "unrelated feature");
  git("cherry-pick", fix);
  const copy = git("rev-parse", "HEAD");
  assert.equal(check("hotfix", stable, fix).base.source, source);
  assert.throws(() => check("hotfix", stable, copy), /isolated fix/u);
  assert.throws(() => check("hotfix", stable, git("rev-parse", `${stable}^{}`)), /release stamp/u);
  assert.throws(() => check("rejoin", stable, fix, copy), /missing the original/u);
  git("merge", "--no-ff", "--quiet", "-m", "retain original", fix);
  const merged = git("rev-parse", "HEAD");
  assert.equal(git("rev-parse", `${merged}^{tree}`), git("rev-parse", `${copy}^{tree}`));
  assert.equal(check("rejoin", stable, fix, merged).development, merged);
});

test("promotions freeze a checked beta source; recovery never overwrites a different stable head", (t) => {
  const { git, source, stable, tag, fix, check, commit, root } = rehearsal(t);
  const later = commit("next", () => writeFileSync(join(root, "source.txt"), "next\n"));
  const beta = tag(fix, "5.1.15-beta.2");
  const next = tag(fix, "5.1.15");
  const stale = tag(source, "5.1.15-beta.1");
  const bad = tag(fix, "5.1.16-beta.1", { carry: true });
  const before = git("show-ref");
  assert.equal(check("promote", stable, beta, later).candidate.source, fix);
  assert.throws(() => check("promote", next, stale, later), /omits the stable/u);
  assert.throws(() => check("promote", stable, beta, source), /outside development/u);
  assert.throws(() => check("promote", stable, next, later), /Expected a beta/u);
  assert.throws(() => check("promote", stable, bad, later), /more than the release version/u);
  assert.equal(check("recover", stable, next, source).alreadyCurrent, false);
  assert.equal(check("recover", stable, next, fix).alreadyCurrent, true);
  assert.throws(() => check("recover", stable, next, later), /Stable changed/u);
  assert.throws(() => check("recover", stable, stable, source), /newer stable/u);
  assert.equal(git("show-ref"), before);
});

test("only successful production evidence for the newest stable can advance its exact source", (t) => {
  const { root, git, source, stable, fix, tag, commit } = rehearsal(t);
  const later = commit("unreleased", () => writeFileSync(join(root, "source.txt"), "later\n"));
  const repository = "test/repo";
  const run = {
    id: 72, repository: { full_name: repository }, event: "workflow_dispatch",
    path: ".github/workflows/production-release.yml", status: "completed", conclusion: "success",
    head_branch: stable, head_sha: git("rev-parse", `${stable}^{}`),
  };
  const plan = (receipt, options = {}) => stableUpdate(root, {
    run: receipt, repository, runId: "72", development: later, current: "", ...options,
  });
  assert.throws(() => plan(run), /manual dispatch/u);
  assert.deepEqual(plan(run, { bootstrap: true }), { expected: "", target: source });
  for (const invalid of [
    { id: 73 }, { repository: { full_name: "other/repo" } }, { status: "in_progress" },
    { event: "pull_request" }, { path: ".github/workflows/ci.yml" }, { conclusion: "failure" },
  ]) assert.throws(() => plan({ ...run, ...invalid }, { bootstrap: true }), /successful Production Release/u);
  assert.throws(() => plan({ ...run, head_sha: fix }), /immutable tag/u);
  const next = tag(fix, "5.1.15");
  const beta = tag(later, "5.1.16-beta.1");
  const success = { ...run, head_branch: next, head_sha: git("rev-parse", `${next}^{}`) };
  assert.throws(() => plan(run, { bootstrap: true }), /latest stable/u);
  assert.throws(() => plan({ ...run, head_branch: beta }), /latest stable/u);
  assert.throws(() => plan(success, { current: source, development: source }), /outside development/u);
  assert.throws(() => plan(success, { current: later }), /Stable changed/u);
  assert.deepEqual(plan(success, { current: source }), { expected: source, target: fix });
  assert.equal(plan(success, { current: fix }), null);
  // If an intermediate tagged release (5.1.15) never synced `stable`, a newer
  // superseding stable release (5.1.16) can still advance `stable` from the
  // last synced verified stable source (5.1.14), while arbitrary heads still fail.
  const hotfixTag = tag(later, "5.1.16");
  const hotfixRun = { ...run, head_branch: hotfixTag, head_sha: git("rev-parse", `${hotfixTag}^{}`) };
  assert.deepEqual(plan(hotfixRun, { current: source }), { expected: source, target: later });
  assert.throws(() => plan(hotfixRun, { current: git("rev-parse", `${next}^{}`) }), /Stable changed/u);
});
