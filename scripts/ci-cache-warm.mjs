#!/usr/bin/env node
// Selects which `refs/heads/main` fast-tier cache scopes to warm after a push
// to `main` (`.github/workflows/ci-cache-warm.yml`). Purely skips scopes whose
// inputs were untouched so commits confined to Hub, Rust CLI, or native clients
// do not spend hosted Linux runner slots.
import fs from "node:fs";
import { isCliMain } from "./cli-entrypoint.mjs";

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
  ".oxlintrc.json",
  "apps/chrome-extension",
  "apps/web/src",
  "apps/web/public",
  "packages/core-mbt",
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
  "docs/guide",
  "packages/core-mbt",
  "packages/protocol",
  "scripts/next-build-cache.mjs",
  "scripts/turbo-cache.mjs",
  "scripts/ci.mjs",
];

const RUST_CACHE_PATHS = [
  "packages/cli-rs",
  "scripts/kache-env.mjs",
  "scripts/kache.toml",
  ".github/actions/setup-rust-kache",
  ".github/actions/setup-unix-rust-toolchain",
  ".github/scripts/setup-kache.sh",
  ".github/scripts/stop-kache-daemon.sh",
  ".github/scripts/rust-compile-jobs.sh",
  ".github/workflows/ci-cache-warm.yml",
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
 * Pure: returns `{ node, web, rust }` indicating which `refs/heads/main`
 * fast-tier cache scopes need incremental warming for the given changed
 * repository paths.
 */
export function cacheWarmTargets(changedFiles) {
  const files = (changedFiles ?? []).map(normalizePath).filter(Boolean);
  return {
    node: touches(files, NODE_CACHE_PATHS),
    web: touches(files, WEB_CACHE_PATHS),
    rust: touches(files, RUST_CACHE_PATHS),
  };
}

if (isCliMain(import.meta.url)) {
  const raw = fs.readFileSync(0, "utf8");
  const changedFiles = raw.includes("\0") ? raw.split("\0") : raw.split(/\r?\n/u);
  const { node, web, rust } = cacheWarmTargets(changedFiles);
  console.log(`node=${node}\nweb=${web}\nrust=${rust}`);
}
