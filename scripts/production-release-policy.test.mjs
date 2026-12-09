import { assert, disableDetachedGitMaintenance, execFileSync, gitMaintenanceCloneArgs, mkdtempSync, removeTemporaryDirectory, writeFileSync, tmpdir, path, test } from "./script-test-fixture.mjs";
import {
  productionTagFromVersion,
  productionVersionFromTag,
  validateCandidateTag,
  validateProductionRelease,
  verifyRemoteProductionTag,
} from "./production-release-policy.mjs";

const sha = "a".repeat(40);

test("production tags are a stable X.Y.Z (optional +wave.N) or a beta X.Y.Z-beta.N, nothing else", () => {
  assert.equal(productionVersionFromTag("xmatrix-v0.16.3"), "0.16.3");
  assert.equal(productionVersionFromTag("xmatrix-v5.0.0+wave.2"), "5.0.0");
  assert.equal(productionVersionFromTag("xmatrix-v1.0.606-beta.12"), "1.0.606-beta.12");
  assert.equal(productionTagFromVersion("1.2.3"), "xmatrix-v1.2.3");
  assert.equal(productionTagFromVersion("5.0.0", 2), "xmatrix-v5.0.0+wave.2");
  for (const tag of ["v0.16.3", "xmatrix-v0.16.3-rc.1", "xmatrix-v0.16.3+build", "xmatrix-v01.2.3",
    "xmatrix-v0.16.3-beta.0", "xmatrix-v0.16.3-beta", "xmatrix-v0.16.3-beta.1+build",
    "xmatrix-v5.0.0+wave.1", "xmatrix-v5.0.0-beta.1+wave.2"]) {
    assert.throws(() => productionVersionFromTag(tag), /Invalid production tag/);
  }
});

test("betas and stables share one ascending production line, and stable waves may complete the current stable", () => {
  const release = (tag, lastProductionVersion, lastStableVersion = null) => validateProductionRelease({
    tag, version: productionVersionFromTag(tag), tagSha: sha, checkoutSha: sha, lastProductionVersion, lastStableVersion,
  });
  assert.doesNotThrow(() => release("xmatrix-v1.0.606-beta.2", "1.0.606-beta.1"));
  assert.doesNotThrow(() => release("xmatrix-v1.0.606", "1.0.606-beta.9"));
  assert.doesNotThrow(() => release("xmatrix-v1.0.607-beta.1", "1.0.606"));
  assert.doesNotThrow(() => release("xmatrix-v5.0.0+wave.2", "5.0.1-beta.15", "5.0.0"));
  assert.throws(() => release("xmatrix-v5.0.0+wave.2", "5.0.2-beta.1", "5.0.1"), /behind stable 5\.0\.1/u);
  assert.throws(() => release("xmatrix-v1.0.606-beta.9", "1.0.606"), /rollback releases are not supported/u);
  assert.throws(() => release("xmatrix-v1.0.606-beta.2", "1.0.606-beta.10"), /rollback releases are not supported/u);
});

test("the first candidate must be newer than the 0.16.2 baseline", () => {
  assert.throws(() => validateCandidateTag({ version: "0.16.2", candidateSha: sha }), /newer/);
  assert.equal(validateCandidateTag({ version: "0.16.3", candidateSha: sha }).tag, "xmatrix-v0.16.3");
});

test("candidate tags are immutable and same-SHA retries are idempotent", () => {
  assert.equal(validateCandidateTag({ version: "0.16.3", candidateSha: sha, existingTagSha: sha }).idempotent, true);
  assert.throws(
    () => validateCandidateTag({ version: "0.16.3", candidateSha: sha, existingTagSha: "b".repeat(40) }),
    /refusing to move/,
  );
});

test("production refuses mismatched tags, SHAs, and downgrades", () => {
  assert.throws(
    () => validateProductionRelease({ tag: "xmatrix-v0.16.3", version: "0.16.4", tagSha: sha, checkoutSha: sha }),
    /does not match/,
  );
  assert.throws(
    () => validateProductionRelease({ tag: "xmatrix-v0.16.3", version: "0.16.3", tagSha: sha, checkoutSha: "b".repeat(40) }),
    /does not match checkout/,
  );
  assert.throws(
    () => validateProductionRelease({ tag: "xmatrix-v0.16.3", version: "0.16.3", tagSha: sha, checkoutSha: sha, lastProductionVersion: "0.16.3" }),
    /rollback releases are not supported/,
  );
});

test("remote production tag verification detects movement", (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "xmatrix-production-tag-"));
  t.after(() => removeTemporaryDirectory(directory));
  const origin = path.join(directory, "origin.git");
  const seed = path.join(directory, "seed");
  const checkout = path.join(directory, "checkout");
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, stdio: "pipe", encoding: "utf8" }).trim();

  execFileSync("git", ["init", "--bare", origin], { stdio: "pipe" });
  execFileSync("git", ["init", seed], { stdio: "pipe" });
  disableDetachedGitMaintenance(origin);
  disableDetachedGitMaintenance(seed);
  git(seed, "config", "user.name", "Release Test");
  git(seed, "config", "user.email", "release-test@example.invalid");
  writeFileSync(path.join(seed, "version.json"), '{"version":"0.16.3"}\n');
  git(seed, "add", "version.json");
  git(seed, "commit", "-m", "candidate");
  const candidateSha = git(seed, "rev-parse", "HEAD");
  git(seed, "tag", "-a", "xmatrix-v0.16.3", "-m", "candidate");
  git(seed, "remote", "add", "origin", origin);
  git(seed, "push", "origin", "HEAD:main", "refs/tags/xmatrix-v0.16.3");
  execFileSync("git", ["clone", ...gitMaintenanceCloneArgs(), origin, checkout], { stdio: "pipe" });

  assert.deepEqual(
    verifyRemoteProductionTag(checkout, "xmatrix-v0.16.3", candidateSha),
    { tag: "xmatrix-v0.16.3", sha: candidateSha },
  );

  writeFileSync(path.join(seed, "version.json"), '{"version":"0.16.3","moved":true}\n');
  git(seed, "add", "version.json");
  git(seed, "commit", "-m", "moved");
  git(seed, "tag", "-f", "-a", "xmatrix-v0.16.3", "-m", "moved");
  git(seed, "push", "--force", "origin", "refs/tags/xmatrix-v0.16.3");
  assert.throws(
    () => verifyRemoteProductionTag(checkout, "xmatrix-v0.16.3", candidateSha),
    /expected immutable SHA/u,
  );
});
