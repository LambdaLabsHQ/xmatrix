import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { releaseCommitProblem, verifyRelease, verifyReleaseCommit, verifyReleaseCut } from "./release-commit.mjs";
import { isReleaseCommitOfDefaultBranch } from "./production-release-policy.mjs";
import { stampVersionText } from "./version.mjs";

import { fixtureRepository } from "./release-commit-test-fixture.mjs";
import { readRepoFile } from "./script-test-fixture.mjs";

const a = "a".repeat(40);
const b = "b".repeat(40);

test("a release commit is one child of its source differing only by the version stamp", () => {
  const lock = (own) => `[[package]]\nname = "anstream"\nversion = "1.0.0"\n\n[[package]]\nname = "xmatrix"\nversion = "${own}"\n`;
  const change = (file, source, deploy, modes = ["100644", "100644"]) =>
    ({ file, source, deploy, sourceMode: modes[0], deployMode: modes[1] });
  const stamped = [
    change("version.json", '{\n  "version": "1.0.0"\n}\n', '{\n  "version": "1.0.1"\n}\n'),
    // A dependency at the source's version keeps it: only the own entry moves.
    change("packages/cli-rs/Cargo.lock", lock("1.0.0"), lock("1.0.1")),
  ];
  const problem = (overrides) =>
    releaseCommitProblem({ deploySha: a, sourceSha: b, parents: [b], version: "1.0.1", changes: stamped, ...overrides });
  assert.equal(releaseCommitProblem({ deploySha: a, sourceSha: a, parents: [] }), null);
  assert.equal(problem({}), null);
  assert.equal(problem({ changes: [] }), null);
  assert.match(problem({ changes: [change("packages/cli-rs/Cargo.lock", lock("1.0.0"), lock("1.0.1").replace('"anstream"\nversion = "1.0.0"', '"anstream"\nversion = "1.0.1"'))] }),
    /Cargo.lock is not the 1.0.1 stamp/u);
  assert.match(problem({ changes: [...stamped, change("source.txt", "a\n", "b\n")] }), /source.txt is not a versioned file/u);
  assert.match(problem({ changes: [change("version.json", '{\n  "version": "1.0.0"\n}\n', null)] }), /added or removed/u);
  assert.match(problem({ changes: [change("version.json", '{\n  "version": "1.0.0"\n}\n', '{\n  "version": "1.0.1"\n}\n', ["100644", "100755"])] }), /changed mode/u);
  assert.match(problem({ version: "1.0.2" }), /not the 1.0.2 stamp/u);
  assert.match(problem({ parents: ["c".repeat(40)] }), /not a release commit/u);
  assert.match(problem({ parents: [b, "c".repeat(40)] }), /not a release commit/u);
  assert.match(releaseCommitProblem({ deploySha: "short", sourceSha: b, parents: [b] }), /full commit SHAs/u);

  // Stable release commits may additionally stamp docs/releases/<version>/<part>.md from main.
  const validNotes = [
    change("docs/releases/1.0.1/summary.md", null, "User-facing fixes.\n", ["000000", "100644"]),
    change("docs/releases/1.0.1/ios.md", null, "- Native shell fix.\n", ["000000", "100644"]),
  ];
  assert.equal(problem({ changes: [...stamped, ...validNotes] }), null);
  assert.match(
    problem({ changes: [...stamped, change("docs/releases/1.0.1/web.md", null, "# xMatrix 1.0.1\n\nBanner.\n", ["000000", "100644"])] }),
    /failed release notes validation/u,
  );
  assert.match(
    problem({ changes: [...stamped, change("docs/releases/1.0.1/unknown.md", null, "- Bad part.\n", ["000000", "100644"])] }),
    /not a valid release notes part/u,
  );
  assert.match(
    problem({ changes: [...stamped, change("docs/releases/1.0.1/ios.md", null, "- Executable.\n", ["000000", "100755"])] }),
    /invalid mode/u,
  );
  assert.match(
    problem({ changes: [...stamped, change("docs/releases/1.0.2/ios.md", null, "- Wrong version dir.\n", ["000000", "100644"])] }),
    /not a versioned file/u,
  );
  // Beta release commits still forbid touching docs/releases/.
  assert.match(
    problem({
      version: "1.0.1-beta.1",
      changes: [
        change("version.json", '{\n  "version": "1.0.0"\n}\n', '{\n  "version": "1.0.1-beta.1"\n}\n'),
        change("docs/releases/1.0.1-beta.1/ios.md", null, "- Nope.\n", ["000000", "100644"]),
      ],
    }),
    /not a versioned file/u,
  );
});


test("verification accepts the stamped release commit and nothing more", () => {
  const repo = fixtureRepository();
  try {
    const release = repo.commit("Release 99.0.0", repo.stamp("99.0.0"));
    verifyReleaseCommit(repo.root, release, repo.source);
    verifyReleaseCommit(repo.root, repo.source, repo.source);

    // Anything besides the version, even alongside it, is not a release commit.
    const smuggled = repo.commit("Release 99.0.1", () => {
      repo.stamp("99.0.1")();
      writeFileSync(path.join(repo.root, "source.txt"), "changed\n");
    });
    assert.throws(() => verifyReleaseCommit(repo.root, smuggled, release), /changes more than the release version/u);
    // Moving a dependency that happens to share the version is not a stamp.
    const dependency = repo.commit("Release 99.0.2", () => {
      repo.stamp("99.0.2")();
      const lock = path.join(repo.root, "packages/cli-rs/Cargo.lock");
      writeFileSync(lock, readFileSync(lock, "utf8").replace(/(\nname = "anstream"\nversion = )"[^"]*"/u, '$1"99.0.2"'));
    });
    assert.throws(() => verifyReleaseCommit(repo.root, dependency, smuggled), /Cargo.lock is not the 99.0.2 stamp/u);
    // A grandchild is not a release commit of the source.
    assert.throws(() => verifyReleaseCommit(repo.root, smuggled, repo.source), /not a release commit/u);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test("release verification preserves UTF-8 byte boundaries across manifests and new release notes", (t) => {
  const repo = fixtureRepository();
  t.after(() => rmSync(repo.root, { recursive: true, force: true }));
  const manifest = path.join(repo.root, "packages/cli-rs/Cargo.toml");
  const source = repo.commit("multibyte source", () => {
    writeFileSync(manifest, "# 版本 \uFFFD\n", { flag: "a" });
  });
  const version = "99.2.0";
  const stamp = repo.stamp(version);
  const release = repo.commit("stable with notes", () => {
    stamp();
    const notes = path.join(repo.root, "docs/releases", version);
    mkdirSync(notes, { recursive: true });
    writeFileSync(path.join(notes, "summary.md"), "版本更新\n第二行\n");
    repo.git("add", "docs/releases");
  });
  verifyReleaseCommit(repo.root, release, source);

  // A lossy UTF-8 decode turns 0xff into the same U+FFFD as the valid source.
  repo.git("checkout", "--quiet", "--detach", source);
  const corrupt = repo.commit("different bytes", () => {
    stamp();
    const bytes = readFileSync(manifest);
    const offset = bytes.lastIndexOf("\uFFFD");
    assert.ok(offset >= 0);
    writeFileSync(manifest, Buffer.concat([bytes.subarray(0, offset), Buffer.from([0xff]), bytes.subarray(offset + 3)]));
  });
  assert.throws(() => verifyReleaseCommit(repo.root, corrupt, source), /UTF-8/u);
});

test("main history admits a release commit whose parent is on main", () => {
  const repo = fixtureRepository();
  try {
    repo.git("checkout", "--quiet", "--detach");
    const release = repo.commit("Release 99.0.0", repo.stamp("99.0.0"));
    assert.equal(isReleaseCommitOfDefaultBranch(repo.root, release, repo.source), true);
    const other = repo.commit("unrelated", () => writeFileSync(path.join(repo.root, "source.txt"), "x\n"));
    assert.equal(isReleaseCommitOfDefaultBranch(repo.root, other, repo.source), false);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test("a stable cut is the stamped release commit of a revision main contains, at a beta or stable version", () => {
  const repo = fixtureRepository();
  try {
    const verified = repo.source;
    const later = repo.commit("later main", () => writeFileSync(path.join(repo.root, "source.txt"), "later\n"));
    const stable = repo.cut(verified, "99.1.0");
    verifyReleaseCut(repo.root, stable, later);
    const beta = repo.commit("Release 99.2.0-beta.1", repo.stamp("99.2.0-beta.1"));
    assert.throws(() => verifyReleaseCut(repo.root, beta, later), /which [0-9a-f]{40} does not contain/u,
      "a grandchild's parent is not on main");
    // Newer main content is not a stamp of the verified source.
    assert.throws(() => verifyReleaseCut(repo.root, repo.cut(verified, "99.1.1", { carry: true }), later),
      /changes more than the release version/u);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test("a release stamps every manifest with its version, and iOS with the three numbers Apple takes", () => {
  const project = readRepoFile("apps/ios/xMatrix.xcodeproj/project.pbxproj");
  const stamped = stampVersionText("apps/ios/xMatrix.xcodeproj/project.pbxproj", project, "1.0.606-beta.3");
  const marketing = [...stamped.matchAll(/MARKETING_VERSION = ([^;]+);/gu)].map((match) => match[1]);
  assert.ok(marketing.length > 0);
  assert.deepEqual([...new Set(marketing)], ["1.0.606"]);
  assert.equal(JSON.parse(stampVersionText("version.json", '{"version":"1.0.0"}', "1.0.606-beta.3")).version, "1.0.606-beta.3");
});

test("CI accepts a beta only as the stamp of its main revision, a stable as the stamp of a revision main contains", () => {
  const repo = fixtureRepository();
  try {
    const verified = repo.source;
    const main = repo.commit("later main", () => writeFileSync(path.join(repo.root, "source.txt"), "later\n"));
    const beta = repo.commit("Release 99.0.1-beta.2", repo.stamp("99.0.1-beta.2"));
    verifyRelease(repo.root, beta, main);
    verifyRelease(repo.root, main, main);
    verifyRelease(repo.root, repo.cut(verified, "99.1.0"), main);
    // A beta is never a cut of an older revision, and a stable never carries more than its stamp.
    assert.throws(() => verifyRelease(repo.root, repo.cut(verified, "99.0.1-beta.1"), main), /not a release commit/u);
    const carried = repo.cut(verified, "99.1.1", { carry: true });
    assert.throws(() => verifyRelease(repo.root, carried, main), /changes more than the release version/u);
    const offMain = repo.commit("Release 99.2.0", repo.stamp("99.2.0"));
    assert.throws(() => verifyRelease(repo.root, offMain, main), /does not contain/u);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});
