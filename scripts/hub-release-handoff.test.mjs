import {
  HUB_HANDOFF_ARCHIVE,
  computeHubContentKey,
  computeHubTreeKey,
  createHubContentHandoff,
  restoreHubContentHandoff,
  verifyHubContentHandoff,
} from "./hub-release-handoff.mjs";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import os from "node:os";

const SHA = "b".repeat(40);

function commitFiles(repo, files, message) {
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(repo, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, typeof body === "string" ? body : JSON.stringify(body));
  }
  execFileSync("git", ["add", "."], { cwd: repo });
  execFileSync("git", ["commit", "-q", "-m", message], { cwd: repo });
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
}

test("content-addressed Hub keys ignore version stamps and Web-only edits, and isolate Sentry DSN", async () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-key-"));
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["config", "user.email", "hub-test@xmatrix.sh"], { cwd: repo });
  execFileSync("git", ["config", "user.name", "Hub Test"], { cwd: repo });

  const baseSha = commitFiles(repo, {
    "package.json": { name: "xmatrix", version: "1.0.0" },
    "packages/hub/package.json": { name: "@xmatrix/hub", version: "1.0.0" },
    "packages/hub/src/index.ts": "export default { fetch() {} };\n",
    "packages/protocol/package.json": { name: "@xmatrix/protocol", version: "1.0.0" },
    "packages/db/package.json": { name: "@xmatrix/db", version: "1.0.0" },
    "apps/web/src/page.tsx": "export default function Page() { return 1; }\n",
  }, "base");

  // Release version bump + Web-only edit must keep Hub content key identical.
  const stampedSha = commitFiles(repo, {
    "package.json": { name: "xmatrix", version: "4.16.1-beta.421" },
    "packages/hub/package.json": { name: "@xmatrix/hub", version: "4.16.1-beta.421" },
    "packages/protocol/package.json": { name: "@xmatrix/protocol", version: "4.16.1-beta.421" },
    "packages/db/package.json": { name: "@xmatrix/db", version: "4.16.1-beta.421" },
    "apps/web/src/page.tsx": "export default function Page() { return 2; }\n",
  }, "version stamp and web edit");

  const baseTree = computeHubTreeKey({ rev: baseSha, cwd: repo });
  assert.equal(computeHubTreeKey({ rev: stampedSha, cwd: repo }), baseTree);

  const keyA = computeHubContentKey({ treeKey: baseTree, env: { SENTRY_DSN_HUB: "https://a@sentry.example/1" } });
  const keyB = computeHubContentKey({ treeKey: baseTree, env: { SENTRY_DSN_HUB: "https://b@sentry.example/2" } });
  const keyMap = computeHubContentKey({
    treeKey: baseTree,
    env: { SENTRY_DSN_HUB: "https://a@sentry.example/1", XMATRIX_HUB_SOURCE_MAPS: "1" },
  });
  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyMap);

  // Editing Hub source rotates the tree key.
  commitFiles(repo, {
    "packages/hub/src/index.ts": "export default { fetch() { return new Response('v2'); } };\n",
  }, "hub edit");
  assert.notEqual(computeHubTreeKey({ rev: "HEAD", cwd: repo }), baseTree);

  // Create, verify, restore, and tamper rejection.
  const bundle = path.join(repo, "bundle");
  const handoff = path.join(repo, "handoff");
  const target = path.join(repo, "restored");
  mkdirSync(bundle);
  writeFileSync(path.join(bundle, "index.js"), "export default {};\n");
  writeFileSync(path.join(bundle, "index.js.map"), "{\"version\":3}\n");

  await createHubContentHandoff(handoff, bundle, SHA, keyA);
  await verifyHubContentHandoff(handoff, keyA);
  await assert.rejects(verifyHubContentHandoff(handoff, keyB), /does not match/u);
  await restoreHubContentHandoff(handoff, target, keyA);
  assert.equal(readFileSync(path.join(target, "index.js"), "utf8"), "export default {};\n");
  assert.equal(readFileSync(path.join(target, "index.js.map"), "utf8"), "{\"version\":3}\n");

  appendFileSync(path.join(handoff, HUB_HANDOFF_ARCHIVE), "tamper");
  await assert.rejects(verifyHubContentHandoff(handoff, keyA), /size mismatch|SHA-256 mismatch/u);

  const cliTree = execFileSync(
    process.execPath,
    [path.resolve("scripts/hub-release-handoff.mjs"), "tree-key", baseSha],
    { cwd: repo, encoding: "utf8" },
  ).trim();
  assert.equal(cliTree, baseTree);
  const cliContent = execFileSync(
    process.execPath,
    [path.resolve("scripts/hub-release-handoff.mjs"), "content-key", baseSha],
    { cwd: repo, encoding: "utf8", env: { ...process.env, SENTRY_DSN_HUB: "https://a@sentry.example/1", XMATRIX_HUB_SOURCE_MAPS: "" } },
  ).trim();
  assert.equal(cliContent, keyA);
});
