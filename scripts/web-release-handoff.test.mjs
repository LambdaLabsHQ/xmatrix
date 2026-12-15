import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  WEB_HANDOFF_ARCHIVE,
  WEB_HANDOFF_IDENTITY,
  computeWebContentKey,
  computeWebTreeKey,
  createWebContentHandoff,
  createWebReleaseHandoff,
  restoreWebContentHandoff,
  restoreWebReleaseHandoff,
  verifyWebContentHandoff,
  verifyWebReleaseHandoff,
  webContentLedgerRef,
} from "./web-release-handoff.mjs";

const deploySha = "a".repeat(40);

function builtWebDirectory() {
  const root = mkdtempSync(path.join(os.tmpdir(), "xmatrix-web-handoff-"));
  const web = path.join(root, "web");
  mkdirSync(path.join(web, "dist/worker", "assets"), { recursive: true });
  writeFileSync(path.join(web, "dist/worker", "worker.mjs"), "export default {};\n");
  writeFileSync(path.join(web, "dist/worker", "assets", "app.js"), "console.log('app');\n");
  return { root, web, handoff: path.join(root, "handoff"), target: path.join(root, "target") };
}

test("a Web build crosses the handoff intact for its exact commit", async () => {
  const { web, handoff, target } = builtWebDirectory();
  await createWebReleaseHandoff(handoff, web, deploySha);
  mkdirSync(target);
  await restoreWebReleaseHandoff(handoff, target, deploySha);
  assert.equal(readFileSync(path.join(target, "dist/worker", "worker.mjs"), "utf8"), "export default {};\n");
  assert.equal(readFileSync(path.join(target, "dist/worker", "assets", "app.js"), "utf8"), "console.log('app');\n");
});

test("a Web handoff built from another commit is refused", async () => {
  const { web, handoff, target } = builtWebDirectory();
  await createWebReleaseHandoff(handoff, web, deploySha);
  mkdirSync(target);
  await assert.rejects(restoreWebReleaseHandoff(handoff, target, "b".repeat(40)), /built from a{40}, not b{40}/u);
});

test("a tampered Web handoff is refused before extraction", async () => {
  const { web, handoff, target } = builtWebDirectory();
  await createWebReleaseHandoff(handoff, web, deploySha);
  appendFileSync(path.join(handoff, WEB_HANDOFF_ARCHIVE), "tampered");
  mkdirSync(target);
  await assert.rejects(restoreWebReleaseHandoff(handoff, target, deploySha), /size mismatch|SHA-256 mismatch/u);

  const second = builtWebDirectory();
  await createWebReleaseHandoff(second.handoff, second.web, deploySha);
  writeFileSync(path.join(second.handoff, WEB_HANDOFF_IDENTITY), `${JSON.stringify({ schema: 1, deploySha: "c".repeat(40) })}\n`);
  mkdirSync(second.target);
  await assert.rejects(restoreWebReleaseHandoff(second.handoff, second.target, deploySha), /mismatch/u);
});

test("a Web handoff never restores over an existing build", async () => {
  const { web, handoff } = builtWebDirectory();
  await createWebReleaseHandoff(handoff, web, deploySha);
  await assert.rejects(restoreWebReleaseHandoff(handoff, web, deploySha), /Refusing to restore over an existing/u);
});

test("a Web handoff requires an exact commit and real build output", async () => {
  const { root, handoff } = builtWebDirectory();
  const empty = path.join(root, "empty");
  mkdirSync(empty);
  await assert.rejects(createWebReleaseHandoff(handoff, empty, deploySha), /No Web Worker build output/u);
  await assert.rejects(createWebReleaseHandoff(handoff, empty, "main"), /exact 40-character commit/u);
});

test("a prebuilt Web handoff is reused only for its exact commit and intact bytes", async () => {
  const { web, handoff } = builtWebDirectory();
  await createWebReleaseHandoff(handoff, web, deploySha);
  await verifyWebReleaseHandoff(handoff, deploySha);
  await assert.rejects(verifyWebReleaseHandoff(handoff, "b".repeat(40)), /built from a{40}, not b{40}/u);
  appendFileSync(path.join(handoff, WEB_HANDOFF_ARCHIVE), "tampered");
  await assert.rejects(verifyWebReleaseHandoff(handoff, deploySha), /size mismatch|SHA-256 mismatch/u);
  await assert.rejects(verifyWebReleaseHandoff(path.join(handoff, "absent"), deploySha));
});

test("the train builds the Web beside its gates and only a tagged job deploys", async () => {
  const { parse } = await import("yaml");
  const read = (file) => parse(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8"));
  const request = read("production-release-request.yml");
  const server = read("server-release.yml");
  const prebuild = request.jobs["web-prebuild"];
  assert.equal(prebuild.uses, "./.github/workflows/server-release.yml");
  assert.equal(prebuild.with.target, "web-prebuild");
  assert.equal(prebuild.with.deploy_sha, "${{ needs.plan.outputs.deploy_sha }}");
  assert.deepEqual([prebuild.needs].flat(), ["plan"]);
  // The gates never wait for the build; the unified authorization/dispatch waits for both.
  assert.ok(!request.jobs.gates.needs.includes("web-prebuild"));
  assert.ok(request.jobs.authorization.needs.includes("web-prebuild"));
  assert.doesNotMatch(request.jobs.authorization.if, /web-prebuild/u);
  // Off a tag, only the build may run, and only as the train's prebuild.
  for (const job of ["hub", "web"]) {
    assert.match(server.jobs[job].if, /^startsWith\(github\.ref, 'refs\/tags\/xmatrix-v'\) && inputs\.target == '/u, job);
  }
  assert.match(server.jobs.build.if, /github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\) && github\.event_name == 'workflow_dispatch' && inputs\.target == 'web-prebuild'/u);
  const steps = server.jobs.build.steps;
  const built = steps.filter((step) => /Typecheck and build|source maps|Prepare verified Web build handoff/u.test(step.name ?? ""));
  assert.equal(built.length, 3);
  for (const step of built) assert.equal(step.if, "steps.prebuilt.outputs.hit != 'true'", step.name);
  const lookup = steps.find((step) => step.id === "prebuilt");
  assert.equal(lookup.if, "inputs.target == 'web-build'");
  assert.match(lookup.run, /web-release-handoff\.mjs verify/u);
});

test("content-addressed Web keys ignore release version stamps and isolate channel and build-time secrets", async () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "xmatrix-web-content-key-"));
  const git = (args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  const write = (rel, content) => {
    const full = path.join(repo, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  };
  git(["init", "-q"]);
  git(["config", "user.email", "test@xmatrix.sh"]);
  git(["config", "user.name", "Test"]);
  write("package.json", JSON.stringify({ name: "xmatrix", version: "1.0.0", devDependencies: { wrangler: "4.79.0" } }));
  write("version.json", JSON.stringify({ version: "1.0.0" }));
  write("apps/web/package.json", JSON.stringify({ name: "@xmatrix/web", version: "1.0.0" }));
  write("apps/web/src/page.tsx", "export default function Page() { return 'v1'; }\n");
  write("packages/protocol/package.json", JSON.stringify({ name: "@xmatrix/protocol", version: "1.0.0" }));
  write("docs/guide/index.md", "# Guide\n");
  write("packages/hub/src/index.ts", "export const hub = 1;\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "base"]);
  const baseSha = git(["rev-parse", "HEAD"]);

  // Release version stamp + unrelated Hub edit must produce the exact same Web tree/content keys.
  write("package.json", JSON.stringify({ name: "xmatrix", version: "4.16.1-beta.405", devDependencies: { wrangler: "4.79.0" } }));
  write("version.json", JSON.stringify({ version: "4.16.1-beta.405" }));
  write("apps/web/package.json", JSON.stringify({ name: "@xmatrix/web", version: "4.16.1-beta.405" }));
  write("packages/protocol/package.json", JSON.stringify({ name: "@xmatrix/protocol", version: "4.16.1-beta.405" }));
  write("packages/hub/src/index.ts", "export const hub = 2;\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "release stamp and hub edit"]);
  const stampedSha = git(["rev-parse", "HEAD"]);

  const baseTree = computeWebTreeKey({ rev: baseSha, channel: "beta", cwd: repo });
  const stampedTree = computeWebTreeKey({ rev: stampedSha, channel: "beta", cwd: repo });
  assert.equal(stampedTree, baseTree, "version bumps and Hub-only changes keep the Web tree key identical");
  assert.notEqual(
    computeWebTreeKey({ rev: baseSha, channel: "stable", cwd: repo }),
    baseTree,
    "beta and stable never share a tree key",
  );
  assert.match(webContentLedgerRef("beta", baseTree), /^refs\/web-content-ledger\/beta\/[0-9a-f]{64}$/u);

  const envA = { NEXT_PUBLIC_SENTRY_DSN: "https://aaa@sentry.example/1", XMATRIX_WEB_SOURCE_MAPS: "1", NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED: "true" };
  const envB = { NEXT_PUBLIC_SENTRY_DSN: "https://bbb@sentry.example/2", XMATRIX_WEB_SOURCE_MAPS: "1", NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED: "true" };
  const envC = { NEXT_PUBLIC_SENTRY_DSN: "https://aaa@sentry.example/1", XMATRIX_WEB_SOURCE_MAPS: "1", NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED: "" };
  const keyA = computeWebContentKey({ treeKey: baseTree, channel: "beta", env: envA });
  const keyB = computeWebContentKey({ treeKey: baseTree, channel: "beta", env: envB });
  const keyC = computeWebContentKey({ treeKey: baseTree, channel: "beta", env: envC });
  assert.notEqual(keyA, keyB, "rotating Sentry DSN rotates the R2 content key");
  assert.notEqual(keyA, keyC, "toggling Google auth flag rotates the R2 content key");

  // Editing docs/guide invalidates the Web tree key.
  write("docs/guide/index.md", "# Guide v2\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "guide edit"]);
  assert.notEqual(computeWebTreeKey({ rev: "HEAD", channel: "beta", cwd: repo }), baseTree);

  // Content handoff verifies exact channel + contentKey and still verifies deploySha.
  const { web, handoff, target } = builtWebDirectory();
  await createWebContentHandoff(handoff, web, deploySha, "beta", keyA);
  await verifyWebContentHandoff(handoff, "beta", keyA);
  await verifyWebReleaseHandoff(handoff, deploySha);
  await assert.rejects(verifyWebContentHandoff(handoff, "stable", keyA), /not stable\//u);
  await assert.rejects(verifyWebContentHandoff(handoff, "beta", keyB), /not beta\//u);
  mkdirSync(target);
  await restoreWebContentHandoff(handoff, target, "beta", keyA);
  assert.equal(readFileSync(path.join(target, "dist/worker", "worker.mjs"), "utf8"), "export default {};\n");
});
