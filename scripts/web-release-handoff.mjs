import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  createReleaseAssetHandoff,
  verifyReleaseAssetHandoff,
} from "./release-asset-handoff.mjs";

// The production Web build crosses from the build job to the deploy job as one
// archive of the OpenNext output plus its exact identity (commit SHA, and for
// content-addressed prebuilds, channel + contentKey).
export const WEB_HANDOFF_MANIFEST = "web-release-bundle.json";
export const WEB_HANDOFF_ARCHIVE = "xmatrix-web-open-next.tar.gz";
export const WEB_HANDOFF_IDENTITY = "web-build-identity.json";
const WEB_HANDOFF_ASSETS = [WEB_HANDOFF_ARCHIVE, WEB_HANDOFF_IDENTITY];
const OPEN_NEXT_DIRECTORY = ".open-next";
const handoffOptions = { manifestName: WEB_HANDOFF_MANIFEST, label: "Web" };

/**
 * Every repository path whose contents can influence the compiled production
 * `.open-next/` bundle. Per-release metadata (`XMATRIX_WEB_BUILD_ID`,
 * `XMATRIX_SENTRY_RELEASE`, `XMATRIX_RELEASE_VERSION`) is injected at Cloudflare
 * Worker deploy time by `deploy-config.mjs` and `apps/web/worker.mjs`, so the
 * bundle is a pure function of these paths plus channel/build-time env.
 */
export const WEB_CONTENT_INPUT_PATHS = Object.freeze([
  "package.json",
  "apps/web",
  "packages/protocol",
  "packages/core-mbt",
  "docs/guide",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "patches",
  "deploy/profiles/production.json",
  "scripts/deploy-config.mjs",
  "scripts/next-build-cache.mjs",
  "scripts/web-release-handoff.mjs",
]);

const VERSION_STAMPED_MANIFESTS = new Set([
  "package.json",
  "apps/web/package.json",
  "packages/protocol/package.json",
]);

const CHANNELS = new Set(["beta", "stable"]);

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assertDeploySha(deploySha) {
  if (!/^[0-9a-f]{40}$/u.test(deploySha ?? "")) {
    throw new Error(`Web handoff requires an exact 40-character commit, got ${JSON.stringify(deploySha)}`);
  }
}

function assertChannel(channel) {
  if (!CHANNELS.has(channel)) {
    throw new Error(`Web handoff channel must be beta or stable, got ${JSON.stringify(channel)}`);
  }
}

function assertContentKey(contentKey) {
  if (!/^[0-9a-f]{64}$/u.test(contentKey ?? "")) {
    throw new Error(`Web handoff requires a 64-character SHA-256 content key, got ${JSON.stringify(contentKey)}`);
  }
}

function git(args, { cwd } = {}) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/**
 * Computes a secret-free SHA-256 key over every Git input path that affects
 * `.open-next/`, stripping only the `"version"` field from the three release-
 * stamped `package.json` manifests so a `main` commit and its stamped release
 * commit produce the exact same key even in `fetch-depth: 1` shallow clones.
 */
export function computeWebTreeKey({
  rev = "HEAD",
  channel,
  googleAuthEnabled = process.env.NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED ?? "",
  cwd,
} = {}) {
  assertChannel(channel);
  const listing = git(["ls-tree", "-r", "--full-tree", rev, "--", ...WEB_CONTENT_INPUT_PATHS], { cwd });
  const entries = listing
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf("\t");
      if (tab === -1) throw new Error(`Unexpected git ls-tree line: ${line}`);
      const [mode, , oid] = line.slice(0, tab).split(" ");
      const filePath = line.slice(tab + 1);
      if (VERSION_STAMPED_MANIFESTS.has(filePath)) {
        const parsed = JSON.parse(git(["cat-file", "-p", oid], { cwd }));
        const { version: _ignored, ...rest } = parsed;
        return `${mode} manifest:${sha256Hex(JSON.stringify(rest))} ${filePath}`;
      }
      return `${mode} ${oid} ${filePath}`;
    })
    .sort();
  if (!entries.length) {
    throw new Error(`No Web content input files found at revision ${rev}`);
  }
  return sha256Hex(JSON.stringify({
    schema: 1,
    channel,
    googleAuthEnabled: String(googleAuthEnabled ?? "").trim(),
    entries,
  }));
}

/**
 * Computes the secret-bound content key used to store and verify R2 Web
 * prebuilds (`handoffs/web-content/<channel>/<contentKey>/bundle`). Rotating
 * `NEXT_PUBLIC_SENTRY_DSN` or toggling `XMATRIX_WEB_SOURCE_MAPS` automatically
 * misses stale R2 entries and rebuilds cleanly.
 */
export function computeWebContentKey({
  treeKey,
  rev = "HEAD",
  channel,
  env = process.env,
  cwd,
} = {}) {
  assertChannel(channel);
  const resolvedTreeKey = treeKey ?? computeWebTreeKey({
    rev,
    channel,
    googleAuthEnabled: env.NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED ?? "",
    cwd,
  });
  assertContentKey(resolvedTreeKey);
  const sentryDsnSha256 = sha256Hex(String(env.NEXT_PUBLIC_SENTRY_DSN ?? "").trim());
  const sourceMaps = String(env.XMATRIX_WEB_SOURCE_MAPS ?? "") === "1" ? "1" : "0";
  return sha256Hex(JSON.stringify({
    schema: 1,
    treeKey: resolvedTreeKey,
    sentryDsnSha256,
    sourceMaps,
  }));
}

export function webContentLedgerRef(channel, treeKey) {
  assertChannel(channel);
  assertContentKey(treeKey);
  return `refs/web-content-ledger/${channel}/${treeKey}`;
}

export function lookupWebContentLedger({ channel, rev = "HEAD", googleAuthEnabled, cwd } = {}) {
  const treeKey = computeWebTreeKey({ rev, channel, googleAuthEnabled, cwd });
  const ref = webContentLedgerRef(channel, treeKey);
  const output = git(["ls-remote", "origin", ref], { cwd }).trim();
  const commit = output.split(/\s+/u)[0] || "";
  return { hit: /^[0-9a-f]{40}$/u.test(commit), treeKey, ref, commit: commit || null };
}

async function packHandoff(directory, webDirectory, identity) {
  if (!existsSync(path.join(webDirectory, OPEN_NEXT_DIRECTORY, "worker.js"))) {
    throw new Error(`No OpenNext build output under ${webDirectory}`);
  }
  await mkdir(directory, { recursive: true });
  execFileSync("tar", [
    "-C", webDirectory,
    "-czf", path.join(directory, WEB_HANDOFF_ARCHIVE),
    OPEN_NEXT_DIRECTORY,
  ], { stdio: "inherit" });
  await writeFile(
    path.join(directory, WEB_HANDOFF_IDENTITY),
    `${JSON.stringify(identity)}\n`,
  );
  return createReleaseAssetHandoff(directory, WEB_HANDOFF_ASSETS, handoffOptions);
}

async function extractVerifiedArchive(directory, webDirectory) {
  if (existsSync(path.join(webDirectory, OPEN_NEXT_DIRECTORY))) {
    throw new Error(`Refusing to restore over an existing ${OPEN_NEXT_DIRECTORY} in ${webDirectory}`);
  }
  const archive = path.join(directory, WEB_HANDOFF_ARCHIVE);
  const entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\n")
    .filter(Boolean);
  const outside = entries.find((entry) =>
    entry !== OPEN_NEXT_DIRECTORY
    && entry !== `${OPEN_NEXT_DIRECTORY}/`
    && (!entry.startsWith(`${OPEN_NEXT_DIRECTORY}/`) || entry.split("/").includes("..")));
  if (outside !== undefined) throw new Error(`Web handoff archive has an entry outside ${OPEN_NEXT_DIRECTORY}: ${outside}`);
  execFileSync("tar", ["-C", webDirectory, "--no-same-owner", "-xzf", archive], { stdio: "inherit" });
  if (!existsSync(path.join(webDirectory, OPEN_NEXT_DIRECTORY, "worker.js"))) {
    throw new Error("Restored Web handoff has no OpenNext worker");
  }
}

export async function createWebReleaseHandoff(directory, webDirectory, deploySha) {
  assertDeploySha(deploySha);
  return packHandoff(directory, webDirectory, { schema: 1, deploySha });
}

export async function createWebContentHandoff(directory, webDirectory, deploySha, channel, contentKey) {
  assertDeploySha(deploySha);
  assertChannel(channel);
  assertContentKey(contentKey);
  return packHandoff(directory, webDirectory, { schema: 1, deploySha, channel, contentKey });
}

/**
 * A handoff is usable for `deploySha` when its checksums hold and its identity
 * names that exact commit. This is also the check a tagged build runs on a
 * bundle its train built beside the gates, before deciding to reuse it.
 */
export async function verifyWebReleaseHandoff(directory, deploySha) {
  assertDeploySha(deploySha);
  await verifyReleaseAssetHandoff(directory, WEB_HANDOFF_ASSETS, handoffOptions);
  const identity = JSON.parse(await readFile(path.join(directory, WEB_HANDOFF_IDENTITY), "utf8"));
  if (identity?.schema !== 1 || identity.deploySha !== deploySha) {
    throw new Error(`Web handoff was built from ${identity?.deploySha}, not ${deploySha}`);
  }
}

export async function verifyWebContentHandoff(directory, channel, contentKey) {
  assertChannel(channel);
  assertContentKey(contentKey);
  await verifyReleaseAssetHandoff(directory, WEB_HANDOFF_ASSETS, handoffOptions);
  const identity = JSON.parse(await readFile(path.join(directory, WEB_HANDOFF_IDENTITY), "utf8"));
  if (identity?.schema !== 1 || identity.channel !== channel || identity.contentKey !== contentKey) {
    throw new Error(
      `Web content handoff was built for ${identity?.channel}/${identity?.contentKey}, not ${channel}/${contentKey}`,
    );
  }
}

export async function restoreWebReleaseHandoff(directory, webDirectory, deploySha) {
  await verifyWebReleaseHandoff(directory, deploySha);
  await extractVerifiedArchive(directory, webDirectory);
}

export async function restoreWebContentHandoff(directory, webDirectory, channel, contentKey) {
  await verifyWebContentHandoff(directory, channel, contentKey);
  await extractVerifiedArchive(directory, webDirectory);
}

function writeGithubOutput(entries) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${v}\n`).join("");
  appendFileSync(outputPath, lines, "utf8");
}

const commands = {
  create: createWebReleaseHandoff,
  restore: restoreWebReleaseHandoff,
  verify: (directory, _webDirectory, deploySha) => verifyWebReleaseHandoff(directory, deploySha),
  "create-content": createWebContentHandoff,
  "verify-content": (directory, channel, contentKey) => verifyWebContentHandoff(directory, channel, contentKey),
  "restore-content": restoreWebContentHandoff,
  "tree-key": (channel, rev = "HEAD") => {
    const key = computeWebTreeKey({ channel, rev });
    process.stdout.write(`${key}\n`);
  },
  "content-key": (channel, rev = "HEAD") => {
    const treeKey = computeWebTreeKey({ channel, rev });
    const contentKey = computeWebContentKey({ treeKey, channel });
    process.stdout.write(`${contentKey}\n`);
  },
  "lookup-ledger": (channel, rev = "HEAD") => {
    const result = lookupWebContentLedger({ channel, rev });
    writeGithubOutput({ hit: String(result.hit), tree_key: result.treeKey });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  },
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(commands, command)) {
      throw new Error(
        "Usage: node scripts/web-release-handoff.mjs <create|restore|verify|create-content|verify-content|restore-content|tree-key|content-key|lookup-ledger> ...",
      );
    }
    await commands[command](...args);
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}
