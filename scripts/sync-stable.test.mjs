import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { planStableSync, STABLE_TAG_RE } from "./sync-stable.mjs";

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  }).trim();
}

function makeFixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-sync-stable-"));
  git(dir, ["init", "-b", "beta"]);
  fs.writeFileSync(path.join(dir, "file.txt"), "v1\n");
  git(dir, ["add", "file.txt"]);
  git(dir, ["commit", "-m", "v1"]);
  const c1 = git(dir, ["rev-parse", "HEAD"]);

  fs.writeFileSync(path.join(dir, "file.txt"), "v2\n");
  git(dir, ["add", "file.txt"]);
  git(dir, ["commit", "-m", "v2"]);
  const c2 = git(dir, ["rev-parse", "HEAD"]);

  fs.writeFileSync(path.join(dir, "file.txt"), "v3\n");
  git(dir, ["add", "file.txt"]);
  git(dir, ["commit", "-m", "v3"]);
  const c3 = git(dir, ["rev-parse", "HEAD"]);
  return { dir, c1, c2, c3 };
}

test("STABLE_TAG_RE accepts stable and wave tags and rejects beta tags", () => {
  assert.equal(STABLE_TAG_RE.test("xmatrix-v5.1.67"), true);
  assert.equal(STABLE_TAG_RE.test("xmatrix-v5.1.67+wave.2"), true);
  assert.equal(STABLE_TAG_RE.test("xmatrix-v5.1.67-beta.1"), false);
  assert.equal(STABLE_TAG_RE.test("v5.1.67"), false);
});

test("planStableSync fast-forwards stable within beta history and stays idempotent", () => {
  const { dir, c1, c2, c3 } = makeFixtureRepo();
  try {
    const plan = planStableSync(dir, {
      releaseTag: "xmatrix-v5.1.67",
      sourceSha: c2,
      development: c3,
      current: c1,
    });
    assert.deepEqual(plan, { expected: c1, target: c2, releaseTag: "xmatrix-v5.1.67" });

    const noop = planStableSync(dir, {
      releaseTag: "xmatrix-v5.1.67",
      sourceSha: c2,
      development: c3,
      current: c2,
    });
    assert.equal(noop, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("planStableSync rejects beta tags, downgrades, and commits outside beta history", () => {
  const { dir, c1, c2, c3 } = makeFixtureRepo();
  try {
    assert.throws(
      () =>
        planStableSync(dir, {
          releaseTag: "xmatrix-v5.1.67-beta.1",
          sourceSha: c2,
          development: c3,
          current: c1,
        }),
      /Only stable tags/u,
    );

    assert.throws(
      () =>
        planStableSync(dir, {
          releaseTag: "xmatrix-v5.1.67",
          sourceSha: c1,
          development: c3,
          current: c2,
        }),
      /does not fast-forward/u,
    );

    git(dir, ["checkout", "-b", "side", c1]);
    fs.writeFileSync(path.join(dir, "side.txt"), "side\n");
    git(dir, ["add", "side.txt"]);
    git(dir, ["commit", "-m", "side"]);
    const side = git(dir, ["rev-parse", "HEAD"]);

    assert.throws(
      () =>
        planStableSync(dir, {
          releaseTag: "xmatrix-v5.1.67",
          sourceSha: side,
          development: c3,
          current: c1,
        }),
      /outside beta development history/u,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
