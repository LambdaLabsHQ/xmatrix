#!/usr/bin/env node
// Selects which `refs/heads/beta` fast-tier cache scopes to warm after a push
// to `beta` (`.github/workflows/ci-cache-warm.yml`). Purely skips scopes whose
// inputs were untouched so commits confined to Hub, Rust CLI, or native clients
// do not spend hosted Linux runner slots.
import fs from "node:fs";
import { RUST_CROSS_PACKAGE_INPUTS } from "./ci-areas.mjs";
import { isCliMain } from "./cli-entrypoint.mjs";
import { isReleaseNotesDocPath } from "./release-notes.mjs";

const SHARED_CONFIG_PATHS = [
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "turbo.json",
  "tsconfig.base.json",
  "patches",
  ".github/actions/setup-pnpm-node",
  ".github/actions/clear-linux-proxy",
  ".github/workflows/ci-cache-warm.yml",
];

const NODE_CACHE_PATHS = [
  ...SHARED_CONFIG_PATHS,
  ".jscpd.json",
  ".oxlintrc.json",
  "knip.jsonc",
  "apps/chrome-extension",
  "apps/web/mbt",
  "apps/web/src",
  "apps/web/public",
  "packages/core-mbt",
  "packages/hub/mbt",
  "packages/hub/src/generated",
  "packages/protocol",
  "packages/billing",
  "packages/billing-official",
  "packages/db",
  "scripts",
  ".github",
  "docs",
];

const WEB_CACHE_PATHS = [
  ...SHARED_CONFIG_PATHS,
  "apps/web",
  "apps/chrome-extension/scripts/build-app-cache.mjs",
  "docs/guide",
  "packages/core-mbt",
  "packages/protocol",
  "scripts/check-unidirectional-ifc.mjs",
  "scripts/check-history-book-ports.mjs",
  "scripts/generated/scripts_bundle.js",
  "scripts/web-build-cache.mjs",
  "scripts/test-content-cache.mjs",
  "scripts/turbo-cache.mjs",
  "scripts/ci.mjs",
  ".github/actions/web-check-cache-restore",
  ".github/actions/web-check-cache-save",
];

const RUST_CACHE_PATHS = [
  "packages/cli-rs",
  ...RUST_CROSS_PACKAGE_INPUTS,
  "scripts/kache-env.mjs",
  "scripts/kache.toml",
  ".github/actions/cache-kache-bin",
  ".github/actions/rust-cli-kache-restore",
  ".github/actions/rust-cli-kache-save",
  ".github/actions/setup-rust-kache",
  ".github/actions/setup-unix-rust-toolchain",
  ".github/scripts/setup-kache.sh",
  ".github/scripts/stop-kache-daemon.sh",
  ".github/scripts/rust-compile-jobs.sh",
  ".github/workflows/ci-cache-warm.yml",
];

// Inputs that invalidate `turbo-Linux-hub-*` or `hub-typecheck-cache-*` on
// `refs/heads/beta` (built and saved by `hub-typecheck` without PostgreSQL).
const HUB_TYPECHECK_CACHE_PATHS = [
  ...SHARED_CONFIG_PATHS,
  "packages/core-mbt",
  "packages/protocol",
  "packages/billing",
  "packages/billing-official",
  "packages/db",
  "packages/hub/src",
  "packages/hub/scripts",
  "packages/hub/tsconfig.json",
  "packages/hub/package.json",
  "scripts/check-hub-db-write-ports.mjs",
  "scripts/generated/scripts_bundle.js",
  "scripts/deploy-config.mjs",
  "scripts/turbo-cache.mjs",
  "scripts/ci.mjs",
  ".github/actions/hub-caches-restore",
  ".github/actions/hub-caches-save",
  ".github/actions/scoped-turbo-cache-restore",
  ".github/actions/scoped-turbo-cache-save",
];

// Inputs that invalidate `pg17-seeded-*` or
// `test-pass-cache-Linux-hub-packages-*` on `refs/heads/beta`.
const HUB_PACKAGES_CACHE_PATHS = [
  ...SHARED_CONFIG_PATHS,
  "packages/core-mbt",
  "packages/protocol",
  "packages/billing",
  "packages/billing-official",
  "packages/db",
  "packages/hub/test/connector-dingtalk-crossdb.test.mjs",
  "packages/hub/test/support/platform-preload.mjs",
  "packages/hub/test/support/platform-preload-hooks.mjs",
  "packages/hub/test/support/prebundle-worker.mjs",
  "packages/hub/src/connectors/dingtalk-cross-database-effects.ts",
  "packages/hub/src/postgres-message-authority.ts",
  "scripts/run-auto-routing-repro.mjs",
  "scripts/test-content-cache.mjs",
  "scripts/test-postgres-tools.mjs",
  "scripts/setup-test-postgres.sh",
  "scripts/test-postgres-apt.conf",
  "scripts/turbo-cache.mjs",
  "scripts/ci.mjs",
  ".github/actions/hub-caches-restore",
  ".github/actions/hub-caches-save",
  ".github/actions/scoped-turbo-cache-restore",
  ".github/actions/scoped-turbo-cache-save",
];

// Inputs that invalidate `test-pass-cache-Linux-hub-files-*` (or the seeded
// PostgreSQL 17 template cluster) on `refs/heads/beta`.
const HUB_FILES_CACHE_PATHS = [
  ...HUB_PACKAGES_CACHE_PATHS,
  "packages/hub",
];

function normalizePath(file) {
  return String(file).replaceAll("\\", "/").replace(/^\.\//u, "").trim();
}

function touches(files, roots) {
  return files.some((file) =>
    roots.some((root) => file === root || file.startsWith(`${root}/`)),
  );
}

/**
 * Pure: returns `{ node, web, rust, hubTypecheck, hubPackages, hubFiles }`
 * indicating which `refs/heads/beta` fast-tier cache scopes need incremental
 * warming for the given changed repository paths.
 */
export function cacheWarmTargets(changedFiles) {
  const files = (changedFiles ?? [])
    .map(normalizePath)
    .filter((file) => Boolean(file) && !isReleaseNotesDocPath(file));
  return {
    node: touches(files, NODE_CACHE_PATHS),
    web: touches(files, WEB_CACHE_PATHS),
    rust: touches(files, RUST_CACHE_PATHS),
    hubTypecheck: touches(files, HUB_TYPECHECK_CACHE_PATHS),
    hubPackages: touches(files, HUB_PACKAGES_CACHE_PATHS),
    hubFiles: touches(files, HUB_FILES_CACHE_PATHS),
  };
}

export function hubWarmMatrix({ hubTypecheck = false, hubPackages, hubFiles }) {
  const entries = [];
  if (hubTypecheck) {
    entries.push({
      partition: "hub-typecheck",
      postgres: "false",
      save_turbo: "true",
      save_pg_seed: "false",
      save_hub_typecheck_cache: "true",
    });
  }
  if (hubPackages) {
    entries.push({
      partition: "hub-packages",
      postgres: "true",
      save_turbo: "false",
      save_pg_seed: "false",
      save_hub_typecheck_cache: "false",
    });
  }
  if (hubFiles) {
    entries.push({
      partition: "hub-files",
      postgres: "true",
      save_turbo: "false",
      save_pg_seed: "true",
      save_hub_typecheck_cache: "false",
    });
  }
  return entries;
}

/**
 * Pure: drops scopes that a newer commit already on `refs/heads/beta` will warm
 * so an older run whose `detect` job finishes late cannot enter the same
 * `concurrency: cancel-in-progress: true` group and cancel the newer commit's
 * warm job (which would overwrite `beta` caches with stale results).
 */
export function suppressSupersededWarmTargets(targets, newerTargets) {
  if (!newerTargets) return { ...targets };
  return {
    node: Boolean(targets.node && !newerTargets.node),
    web: Boolean(targets.web && !newerTargets.web),
    rust: Boolean(targets.rust && !newerTargets.rust),
    hubTypecheck: Boolean(targets.hubTypecheck && !newerTargets.hubTypecheck),
    hubPackages: Boolean(targets.hubPackages && !newerTargets.hubPackages),
    hubFiles: Boolean(targets.hubFiles && !newerTargets.hubFiles),
  };
}

function parseChangedPaths(raw) {
  return raw.includes("\0") ? raw.split("\0") : raw.split(/\r?\n/u);
}

async function readStdinUtf8() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

if (isCliMain(import.meta.url)) {
  const args = process.argv.slice(2);
  let supersededFile = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--superseded-file" && args[i + 1]) {
      supersededFile = args[i + 1];
      i += 1;
    }
  }
  const raw = await readStdinUtf8();
  const changedFiles = parseChangedPaths(raw);
  let targets = cacheWarmTargets(changedFiles);
  if (supersededFile) {
    const newerFiles = parseChangedPaths(fs.readFileSync(supersededFile, "utf8"));
    targets = suppressSupersededWarmTargets(targets, cacheWarmTargets(newerFiles));
  }
  const { node, web, rust, hubTypecheck, hubPackages, hubFiles } = targets;
  const hubMatrix = hubWarmMatrix({ hubTypecheck, hubPackages, hubFiles });
  console.log(
    `node=${node}\nweb=${web}\nrust=${rust}\nhub_typecheck=${hubTypecheck}\nhub_packages=${hubPackages}\nhub_files=${hubFiles}\nhub_matrix=${JSON.stringify(hubMatrix)}`,
  );
}
