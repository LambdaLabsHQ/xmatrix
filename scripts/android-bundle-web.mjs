#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { rootDir } from "./repository-paths.mjs";

const webDir = path.join(rootDir, "apps", "web");
const androidAssetsDir = path.join(rootDir, "apps", "android", "app", "src", "main", "assets", "xmatrix-web");
const canonicalVersion = JSON.parse(fs.readFileSync(path.join(rootDir, "version.json"), "utf8")).version;

function run(command, args, options = {}) {
  console.log(`Running ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    cwd: rootDir,
    env: process.env,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });

  if (result.error) {
    throw new Error(`Failed to start ${command}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const PRUNED_PUBLIC_DIRS = new Set([
  "skills",
  "prompts",
  "brand/stores",
]);

const PRUNED_PUBLIC_FILES = new Set([
  "71d38a28828cfa8a824127e9320a4668.txt",
  "install.ps1",
  "install.sh",
  "llms.txt",
  "llms-full.txt",
  "push-sw.js",
  "brand/xmatrix-app-conversations.webp",
  "brand/xmatrix-icon-source.png",
  "brand/xmatrix-icon-transparent.png",
  "brand/xmatrix-share-card.jpg",
]);

function shouldIncludePublicEntry(relativePosix, isDirectory) {
  if (isDirectory) {
    return !PRUNED_PUBLIC_DIRS.has(relativePosix);
  }
  if (PRUNED_PUBLIC_FILES.has(relativePosix)) {
    return false;
  }
  if (!relativePosix.includes("/") && relativePosix.endsWith(".md")) {
    return false;
  }
  return true;
}

function copyDirectory(from, to, filter = null, baseDir = from) {
  if (!fs.existsSync(from)) {
    throw new Error(`Required directory not found: ${path.relative(rootDir, from)}`);
  }

  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    const relativePosix = path.relative(baseDir, source).split(path.sep).join("/");
    if (filter && !filter(relativePosix, entry.isDirectory())) {
      continue;
    }
    if (entry.isDirectory()) {
      copyDirectory(source, target, filter, baseDir);
    } else if (entry.isFile()) {
      fs.copyFileSync(source, target);
    }
  }
}

function collectRelativeFiles(dir, baseDir = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRelativeFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      out.push(path.relative(baseDir, full).split(path.sep).join("/"));
    }
  }
  return out;
}

function copyFileIfExists(from, targets) {
  if (!fs.existsSync(from)) {
    return false;
  }
  for (const target of targets) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(from, target);
  }
  return true;
}

function webBuildEnv() {
  const isBeta = /-beta(?:\.|$)/u.test(String(canonicalVersion ?? "").trim());
  const profile = JSON.parse(fs.readFileSync(path.join(rootDir, "deploy", "profiles", "production.json"), "utf8"));
  const target = isBeta && profile.web?.beta ? profile.web.beta : profile.web;
  const clientHubOrigin = profile.hub.clientOrigin ?? profile.hub.origin;
  const legacyHubOrigins = Array.from(
    new Set([profile.hub.origin, ...(profile.hub.legacyOrigins ?? [])]),
  ).filter((origin) => origin !== clientHubOrigin);
  const defaults = {
    NEXT_PUBLIC_APP_URL: target.origin,
    NEXT_PUBLIC_SITE_URL: target.siteOrigin ?? target.origin,
    NEXT_PUBLIC_SHARE_SITE_URL: profile.web.siteOrigin ?? profile.web.origin,
    NEXT_PUBLIC_XMATRIX_WEB_CHANNEL: isBeta ? "beta" : "stable",
    NEXT_PUBLIC_AUTH_BASE_URL: profile.hub.authOrigin ?? profile.hub.origin,
    NEXT_PUBLIC_XMATRIX_HUB_URL: clientHubOrigin,
    ...(legacyHubOrigins.length > 0 ? { NEXT_PUBLIC_LEGACY_HUB_ORIGINS: legacyHubOrigins.join(",") } : {}),
  };
  const env = { ...process.env };
  for (const [key, value] of Object.entries(defaults)) {
    if (!env[key]?.trim()) env[key] = value;
  }
  return env;
}

if (process.env.SKIP_ANDROID_WEB_BUILD !== "1") {
  run("pnpm", ["--filter", "@xmatrix/protocol", "build"]);
  run("pnpm", ["--filter", "@xmatrix/web", "build"], { env: webBuildEnv() });
}

const nextStaticDir = path.join(webDir, ".next", "static");
const nextServerAppDir = path.join(webDir, ".next", "server", "app");

fs.rmSync(androidAssetsDir, { recursive: true, force: true });
fs.mkdirSync(androidAssetsDir, { recursive: true });

copyDirectory(nextStaticDir, path.join(androidAssetsDir, "next", "static"));
copyDirectory(path.join(webDir, "public"), androidAssetsDir, shouldIncludePublicEntry);

const htmlRoutes = [
  ["index.html", ["index.html"]],
  // Every /app address is the prerendered /workspace shell, as middleware.ts
  // rewrites it on the Web; there is no /app page of its own (#1403).
  // PackagedWebAssets.assetPathFor resolves every route to its root `.html` file,
  // so duplicate `<route>/index.html` copies are omitted to keep APK size lean.
  ["workspace.html", ["app.html"]],
  ["login.html", ["login.html"]],
  ["docs.html", ["docs.html"]],
  ["download.html", ["download.html"]],
  ["console.html", ["console.html"]],
];

for (const [sourceName, targetNames] of htmlRoutes) {
  copyFileIfExists(
    path.join(nextServerAppDir, sourceName),
    targetNames.map((targetName) => path.join(androidAssetsDir, targetName)),
  );
}

if (!fs.existsSync(path.join(androidAssetsDir, "app.html"))) {
  throw new Error("Packaged /app HTML was not generated: the Web build wrote no .next/server/app/workspace.html. Ensure apps/web/src/app/(en)/workspace can be statically prerendered.");
}

const buildIdPath = path.join(webDir, ".next", "BUILD_ID");
const immutableStaticAssets = collectRelativeFiles(path.join(androidAssetsDir, "next", "static")).sort();
const manifest = {
  version: canonicalVersion,
  buildId: fs.existsSync(buildIdPath) ? fs.readFileSync(buildIdPath, "utf8").trim() : null,
  generatedAt: new Date().toISOString(),
  startPath: "/app",
  immutableStaticAssets,
};

fs.writeFileSync(
  path.join(androidAssetsDir, "xmatrix-android-web-manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

console.log(`Bundled Android web assets in ${path.relative(rootDir, androidAssetsDir)}`);
