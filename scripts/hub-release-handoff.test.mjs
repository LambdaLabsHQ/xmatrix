import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  HUB_HANDOFF_ARCHIVE,
  computeHubContentKey,
  computeHubTreeKey,
  createHubContentHandoff,
  restoreHubContentHandoff,
  verifyHubContentHandoff,
} from "./hub-release-handoff.mjs";

const SHA = "a".repeat(40);

test("content-addressed Hub keys ignore version stamps and Web-only edits, and isolate Sentry DSN", async () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-content-key-"));
  const git = (args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  const write = (rel, content) => {
    const full = path.join(repo, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  };
  git(["init", "-q"]);
  git(["config", "user.email", "test@xmatrix.sh"]);
  git(["config", "user.name", "Test"]);
  write("package.json", JSON.stringify({ name: "xmatrix", version: "1.0.0" }));
  write("packages/hub/package.json", JSON.stringify({ name: "@xmatrix/hub", version: "1.0.0" }));
  write("packages/hub/src/index.ts", "export default { fetch() {} };\n");
  write("packages/protocol/package.json", JSON.stringify({ name: "@xmatrix/protocol", version: "1.0.0" }));
  write("packages/db/package.json", JSON.stringify({ name: "@xmatrix/db", version: "1.0.0" }));
  write("apps/web/src/page.tsx", "export default function Page() { return 1; }\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "base"]);
  const baseSha = git(["rev-parse", "HEAD"]);

  // Release version bump + Web-only edit must keep Hub content key identical.
  write("package.json", JSON.stringify({ name: "xmatrix", version: "4.16.1-beta.421" }));
  write("packages/hub/package.json", JSON.stringify({ name: "@xmatrix/hub", version: "4.16.1-beta.421" }));
  write("packages/protocol/package.json", JSON.stringify({ name: "@xmatrix/protocol", version: "4.16.1-beta.421" }));
  write("packages/db/package.json", JSON.stringify({ name: "@xmatrix/db", version: "4.16.1-beta.421" }));
  write("apps/web/src/page.tsx", "export default function Page() { return 2; }\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "version stamp and web edit"]);
  const stampedSha = git(["rev-parse", "HEAD"]);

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
  write("packages/hub/src/index.ts", "export default { fetch() { return new Response('v2'); } };\n");
  git(["add", "."]);
  git(["commit", "-q", "-m", "hub edit"]);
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
});
