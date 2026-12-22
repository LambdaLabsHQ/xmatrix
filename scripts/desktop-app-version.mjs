#!/usr/bin/env node
// The version a packaged desktop app runs as: the `version` of the package.json
// inside its app.asar, which Electron's app.getVersion() and the updater read,
// and from which the app picks its update channel. Every desktop build machine
// checks the app it packaged carries exactly the release version, so the bytes
// people install follow the channel the release was published to.
import { execFileSync } from "node:child_process";
import { closeSync, copyFileSync, mkdtempSync, openSync, readSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { releaseChannel } from "./release-version-order.mjs";

function read(descriptor, length, position) {
  const buffer = Buffer.alloc(length);
  if (readSync(descriptor, buffer, 0, length, position) !== length) throw new Error("app.asar is truncated");
  return buffer;
}

/**
 * One file's bytes from an asar archive: an 8-byte pickle holding the header
 * size, the header pickle (its JSON string length, then the JSON), then file
 * data at the offsets the header names.
 */
export function asarFile(archive, name) {
  const descriptor = openSync(archive, "r");
  try {
    const headerSize = read(descriptor, 8, 0).readUInt32LE(4);
    const header = read(descriptor, headerSize, 8);
    const entry = JSON.parse(header.toString("utf8", 8, 8 + header.readUInt32LE(4))).files?.[name];
    if (!entry || entry.unpacked || !Number.isSafeInteger(entry.size) || !/^\d+$/u.test(entry.offset ?? "")) {
      throw new Error(`app.asar has no packed ${name}`);
    }
    return read(descriptor, entry.size, 8 + headerSize + Number(entry.offset)).toString("utf8");
  } finally {
    closeSync(descriptor);
  }
}

/** Throws unless the packaged app at `archive` runs as exactly `expected`. */
export function verifyPackagedAppVersion(archive, expected) {
  const version = JSON.parse(asarFile(archive, "package.json")).version;
  if (version !== expected) throw new Error(`${archive} runs as ${version}, not the release version ${expected}`);
  return version;
}

// A correct version and a working Electron binary do not guarantee the main
// process can import its dependencies. Load the actual channel module with
// the host Electron, outside the checkout so workspace packages cannot mask
// a missing file. The same JS runs on both Mac architectures.
function verifyPackagedUpdateFeed(archive, version) {
  const electron = createRequire(new URL("../apps/desktop/package.json", import.meta.url))("electron");
  const directory = mkdtempSync(path.join(tmpdir(), "xmatrix-desktop-probe-"));
  try {
    const isolated = path.join(directory, "app.asar");
    copyFileSync(archive, isolated);
    const feed = execFileSync(electron, [
      "-p", "require(process.argv[1]).desktopUpdateFeedUrl(process.argv[2])",
      path.join(isolated, "dist", "release-channel.js"), version,
    ], {
      cwd: directory,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_PATH: "" },
      encoding: "utf8",
      timeout: 30_000,
    }).trim();
    const channel = releaseChannel(version) === "beta" ? "dev" : "stable";
    if (feed !== `https://xmatrix.page/api/desktop/releases/${channel}`) {
      throw new Error(`${archive} selected an unexpected update feed for ${version}: ${feed}`);
    }
    return feed;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [archive, expected] = process.argv.slice(2);
  try {
    if (!archive || !expected) throw new Error("Usage: node scripts/desktop-app-version.mjs <app.asar> <release-version>");
    const version = verifyPackagedAppVersion(archive, expected);
    console.log(`${archive} runs as ${version} and loads ${verifyPackagedUpdateFeed(archive, version)}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
