import { assert, disableDetachedGitMaintenance, execFileSync, mkdtempSync, removeTemporaryDirectory, spawnSync, tmpdir, path, test, writeFileSync } from "./script-test-fixture.mjs";
import { fixtureRepository } from "./release-commit-test-fixture.mjs";

// The same executables a delayed component job runs, against real remote tags
// and a fully stamped checkout. Existing source/stamp tests own stamp mutation.
const scripts = ["check-release-version.mjs", "cli-entrypoint.mjs", "version.mjs", "production-release-policy.mjs",
  "release-version-order.mjs", "release-commit.mjs", "release-notes.mjs", "git-output.mjs", "git-remote.mjs"].map((name) => `scripts/${name}`);

function componentFixture(t, prefix) {
  const repo = fixtureRepository({ scripts });
  const origin = mkdtempSync(path.join(tmpdir(), prefix));
  t.after(() => { removeTemporaryDirectory(repo.root); removeTemporaryDirectory(origin); });
  disableDetachedGitMaintenance(repo.root);
  execFileSync("git", ["init", "--bare", "--quiet", origin], { stdio: "pipe" });
  disableDetachedGitMaintenance(origin);
  repo.git("remote", "add", "origin", origin);
  repo.git("push", "origin", "main:beta");
  repo.event = path.join(origin, "dispatch.json");
  writeFileSync(repo.event, JSON.stringify({ repository: { default_branch: "beta" } }));
  return repo;
}

test("a frozen component finishes after a newer parallel tag without admitting changed release identity", (t) => {
  const repo = componentFixture(t, "xmatrix-component-origin-");
  const tag = "xmatrix-v1.11.2-beta.12";
  const release = repo.cut(repo.source, "1.11.2-beta.12");
  repo.git("tag", "-a", tag, "-m", "frozen component");
  repo.git("push", "origin", tag);
  repo.cut(repo.source, "1.11.2-beta.13");
  repo.git("tag", "-a", "xmatrix-v1.11.2-beta.13", "-m", "parallel Hub");
  repo.git("push", "origin", "xmatrix-v1.11.2-beta.13");
  repo.git("checkout", "--quiet", "--detach", release);
  const run = (overrides = {}, args = ["scripts/check-release-version.mjs"]) => spawnSync(process.execPath, args, {
    cwd: repo.root, encoding: "utf8", env: { ...process.env, XMATRIX_RELEASE_BASE_REF: "", GITHUB_EVENT_PATH: repo.event,
      GITHUB_REF_NAME: tag, GITHUB_SHA: release, ...overrides },
  });
  const finished = run();
  assert.equal(finished.status, 0, finished.stderr);
  // A stale local branch and a tag of the same name cannot stand in for
  // the active default branch during migration or recovery.
  writeFileSync(repo.event, JSON.stringify({ repository: { default_branch: "main" } }));
  repo.git("push", "origin", "main:refs/tags/main");
  assert.notEqual(run().status, 0);
  repo.git("push", "origin", "refs/heads/main:refs/heads/main");
  const recovered = run();
  assert.equal(recovered.status, 0, recovered.stderr);
  const newCut = run({}, ["scripts/version.mjs", "check-release-order", "--require-new-version"]);
  assert.notEqual(newCut.status, 0, "new release cuts still reject a version below the latest tag");
  assert.match(newCut.stderr, /downgrade detected/u);

  const wrongSha = run({ GITHUB_SHA: repo.source });
  assert.notEqual(wrongSha.status, 0);
  assert.match(wrongSha.stderr, /expected immutable SHA/u);
  const mismatched = "xmatrix-v1.11.2-beta.11";
  repo.git("tag", "-a", mismatched, "-m", "wrong version name", release);
  repo.git("push", "origin", mismatched);
  const wrongVersion = run({ GITHUB_REF_NAME: mismatched });
  assert.notEqual(wrongVersion.status, 0);
  assert.match(wrongVersion.stderr, /does not match version.json/u);
  writeFileSync(path.join(repo.root, "source.txt"), "uncommitted change\n");
  const dirty = run();
  assert.notEqual(dirty.status, 0);
  assert.match(dirty.stderr, /checkout must be clean/u);
});

test("a multi-wave stable tag verifies cleanly even after newer betas exist, while requiring wave 1", (t) => {
  const repo = componentFixture(t, "xmatrix-wave-origin-");

  repo.cut(repo.source, "2.0.0");
  repo.git("tag", "-a", "xmatrix-v2.0.0", "-m", "wave 1");
  repo.git("push", "origin", "xmatrix-v2.0.0");

  // Newer beta exists on origin while wave 2 ships remaining components of 2.0.0.
  repo.cut(repo.source, "2.0.1-beta.1");
  repo.git("tag", "-a", "xmatrix-v2.0.1-beta.1", "-m", "later beta");
  repo.git("push", "origin", "xmatrix-v2.0.1-beta.1");

  const wave2 = repo.cut(repo.source, "2.0.0");
  const wave2Tag = "xmatrix-v2.0.0+wave.2";
  repo.git("tag", "-a", wave2Tag, "-m", "wave 2");
  repo.git("push", "origin", wave2Tag);
  repo.git("checkout", "--quiet", "--detach", wave2);

  const run = (overrides = {}, args = ["scripts/check-release-version.mjs"]) => spawnSync(process.execPath, args, {
    cwd: repo.root, encoding: "utf8", env: {
      ...process.env,
      XMATRIX_RELEASE_BASE_REF: "", GITHUB_EVENT_PATH: repo.event,
      XMATRIX_LAST_PRODUCTION_VERSION: "2.0.1-beta.1",
      XMATRIX_LAST_STABLE_VERSION: "2.0.0",
      GITHUB_REF_NAME: wave2Tag,
      GITHUB_SHA: wave2,
      ...overrides,
    },
  });
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  const waveOrder = run({}, ["scripts/version.mjs", "check-release-order", "--require-new-version", "--allow-stable-wave"]);
  assert.equal(waveOrder.status, 0, waveOrder.stderr);
  // Deleting wave 1 makes wave 2 invalid.
  repo.git("push", "origin", ":refs/tags/xmatrix-v2.0.0");
  repo.git("tag", "-d", "xmatrix-v2.0.0");
  const missingWave1 = run();
  assert.notEqual(missingWave1.status, 0);
  assert.match(missingWave1.stderr, /requires primary stable tag xmatrix-v2\.0\.0/u);
});
