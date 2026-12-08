#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { runCliMain } from "./cli-entrypoint.mjs";
import { computeGitTreeContentKey, sha256Hex } from "./content-tree-key.mjs";
import {
  createReleaseAssetHandoff,
  verifyReleaseAssetHandoff,
} from "./release-asset-handoff.mjs";

// Content-addressed prebuilt Hub Worker bundle (`index.js` + `index.js.map`)
// produced on `push: main` and verified by SHA-256 + secret-bound `contentKey`
// before direct Cloudflare Workers v4 REST upload.
export const HUB_HANDOFF_MANIFEST = "hub-release-bundle.json";
export const HUB_HANDOFF_ARCHIVE = "xmatrix-hub-bundle.tar.gz";
export const HUB_HANDOFF_IDENTITY = "hub-build-identity.json";
const HUB_HANDOFF_ASSETS = [HUB_HANDOFF_ARCHIVE, HUB_HANDOFF_IDENTITY];
const handoffOptions = { manifestName: HUB_HANDOFF_MANIFEST, label: "Hub" };

export const HUB_CONTENT_INPUT_PATHS = Object.freeze([
  "package.json",
  "packages/hub",
  "packages/protocol",
  "packages/core-mbt",
  "packages/billing",
  "packages/billing-official",
  "packages/db",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "patches",
  "deploy/profiles/production.json",
  "scripts/deploy-config.mjs",
  "scripts/hub-release-handoff.mjs",
]);

const HUB_VERSION_STAMPED_MANIFESTS = new Set([
  "package.json",
  "packages/hub/package.json",
  "packages/protocol/package.json",
  "packages/db/package.json",
]);

function assertSha(value, label) {
  if (!/^[0-9a-f]{40}$/u.test(value ?? "")) {
    throw new Error(`Hub handoff ${label} must be a 40-character lowercase git SHA, got ${JSON.stringify(value)}`);
  }
}

function assertKey(value) {
  if (!/^[0-9a-f]{64}$/u.test(value ?? "")) {
    throw new Error(`Hub handoff requires a 64-character SHA-256 content key, got ${JSON.stringify(value)}`);
  }
}

export function computeHubTreeKey({ rev = "HEAD", cwd } = {}) {
  return computeGitTreeContentKey({
    rev,
    paths: HUB_CONTENT_INPUT_PATHS,
    versionStampedManifests: HUB_VERSION_STAMPED_MANIFESTS,
    extra: { component: "hub" },
    cwd,
  });
}

export function computeHubContentKey({ treeKey, rev = "HEAD", env = process.env, cwd } = {}) {
  const resolvedTreeKey = treeKey ?? computeHubTreeKey({ rev, cwd });
  assertKey(resolvedTreeKey);
  const sentryDsnSha256 = sha256Hex(String(env.SENTRY_DSN ?? env.SENTRY_DSN_HUB ?? "").trim());
  const sourceMaps = String(env.XMATRIX_HUB_SOURCE_MAPS ?? "") === "1" ? "1" : "0";
  return sha256Hex(JSON.stringify({
    schema: 1,
    component: "hub",
    treeKey: resolvedTreeKey,
    sentryDsnSha256,
    sourceMaps,
  }));
}

export async function createHubContentHandoff(handoffDirectory, bundleDirectory, sourceSha, contentKey) {
  assertSha(sourceSha, "sourceSha");
  assertKey(contentKey);
  if (!existsSync(path.join(bundleDirectory, "index.js"))) {
    throw new Error(`No prebuilt Hub Worker bundle (index.js) under ${bundleDirectory}`);
  }
  await mkdir(handoffDirectory, { recursive: true });
  execFileSync("tar", [
    "-C", bundleDirectory,
    "-czf", path.join(handoffDirectory, HUB_HANDOFF_ARCHIVE),
    ".",
  ], { stdio: "inherit" });
  await writeFile(
    path.join(handoffDirectory, HUB_HANDOFF_IDENTITY),
    `${JSON.stringify({ schema: 1, component: "hub", sourceSha, contentKey })}\n`,
  );
  return createReleaseAssetHandoff(handoffDirectory, HUB_HANDOFF_ASSETS, handoffOptions);
}

export async function verifyHubContentHandoff(handoffDirectory, contentKey) {
  assertKey(contentKey);
  await verifyReleaseAssetHandoff(handoffDirectory, HUB_HANDOFF_ASSETS, handoffOptions);
  const identity = JSON.parse(await readFile(path.join(handoffDirectory, HUB_HANDOFF_IDENTITY), "utf8"));
  if (identity?.schema !== 1 || identity.component !== "hub" || identity.contentKey !== contentKey) {
    throw new Error(`Hub content handoff key ${identity?.contentKey} does not match expected ${contentKey}`);
  }
  return identity;
}

export async function restoreHubContentHandoff(handoffDirectory, targetDirectory, contentKey) {
  await verifyHubContentHandoff(handoffDirectory, contentKey);
  if (existsSync(path.join(targetDirectory, "index.js"))) {
    throw new Error(`Refusing to restore Hub bundle over existing index.js in ${targetDirectory}`);
  }
  const archive = path.join(handoffDirectory, HUB_HANDOFF_ARCHIVE);
  const entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .split("\n")
    .filter(Boolean);
  const unsafe = entries.find((entry) => entry.startsWith("/") || entry.split("/").includes(".."));
  if (unsafe !== undefined) {
    throw new Error(`Hub bundle archive contains unsafe path: ${unsafe}`);
  }
  await mkdir(targetDirectory, { recursive: true });
  execFileSync("tar", ["-C", targetDirectory, "--no-same-owner", "-xzf", archive], { stdio: "inherit" });
  if (!existsSync(path.join(targetDirectory, "index.js"))) {
    throw new Error("Restored Hub bundle has no index.js");
  }
}

const commands = {
  "tree-key": (rev = "HEAD") => process.stdout.write(`${computeHubTreeKey({ rev })}\n`),
  "content-key": (rev = "HEAD") => process.stdout.write(`${computeHubContentKey({ rev })}\n`),
  "create-content": createHubContentHandoff,
  "verify-content": verifyHubContentHandoff,
  "restore-content": restoreHubContentHandoff,
};

runCliMain(import.meta.url, async (argv = process.argv.slice(2)) => {
  const [command, ...args] = argv;
  if (!Object.hasOwn(commands, command)) {
    throw new Error("Usage: node scripts/hub-release-handoff.mjs <tree-key|content-key|create-content|verify-content|restore-content> ...");
  }
  await commands[command](...args);
});
