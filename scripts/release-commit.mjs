#!/usr/bin/env node
// A release is cut from a frozen main SHA without a version-bump commit on
// main: the Production Release Request stamps the release version onto that
// SHA as a single child commit (the release commit) and tests, tags and ships
// exactly that commit.
//
// Everything downstream that proves "the request authorized this deploy" —
// production preflight, the Hub and Web deploys, the main-history check —
// accepts the deployed SHA when it is the request's own SHA, or its release
// commit: one parent, that SHA, and a tree that differs from it only in
// versioned files, each byte-identical to `stampVersionText` of the parent's
// file at the release version. The check re-derives the stamp rather than
// comparing normalized hashes, so nothing besides the stamp can pass. A stable
// is cut from a verified beta's source rather than the request's own SHA, so
// it is accepted as the release commit of a revision the request's SHA contains.
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";

import { gitOutput } from "./git-output.mjs";
import { gitRemoteSync } from "./git-remote.mjs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { assertSemver, releaseChannel } from "./release-version-order.mjs";
import { RELEASE_NOTE_PART_FILES, validateReleaseNotePart } from "./release-notes.mjs";
import { stampVersionText, versionedPaths } from "./version.mjs";

const FULL_SHA = /^[0-9a-f]{40}$/u;

/**
 * Pure: why `deploySha` is not `sourceSha` or its release commit, or null.
 * `changes` lists every path whose entry differs between the two trees, with
 * both sides' mode and text (null when the path is absent on that side).
 *
 * A beta release commit may only change `versionedPaths` (exact `stampVersionText`
 * output). A stable release commit may additionally stamp files under
 * `docs/releases/<version>/<part>.md` from `main` (regular file `100644` passing
 * `validateReleaseNotePart`, total <= 32 KiB) so authoring release notes never
 * forces rebuilding already-verified client betas.
 */
export function releaseCommitProblem({ deploySha, sourceSha, parents, version, changes }) {
  if (!FULL_SHA.test(deploySha ?? "") || !FULL_SHA.test(sourceSha ?? "")) {
    return "release and source must be full commit SHAs";
  }
  if (deploySha === sourceSha) return null;
  if (parents.length !== 1 || parents[0] !== sourceSha) {
    return `${deploySha} is not a release commit of ${sourceSha}: its parents are ${parents.join(",") || "none"}`;
  }
  const notStamp = (detail) => `${deploySha} changes more than the release version of ${sourceSha}: ${detail}`;
  let channel = null;
  try {
    channel = releaseChannel(version);
  } catch {
    channel = null;
  }
  const releaseNotesPrefix = channel === "stable" ? `docs/releases/${version}/` : null;
  let stampedNotesBytes = 0;
  for (const change of changes) {
    if (releaseNotesPrefix && change.file.startsWith(releaseNotesPrefix)) {
      const partName = change.file.slice(releaseNotesPrefix.length);
      if (partName.includes("/") || !RELEASE_NOTE_PART_FILES.includes(partName)) {
        return notStamp(`${change.file} is not a valid release notes part`);
      }
      if (change.deploy === null) return notStamp(`${change.file} was removed`);
      if (change.deployMode !== "100644") return notStamp(`${change.file} has invalid mode ${change.deployMode}`);
      try {
        validateReleaseNotePart(version, partName, change.deploy);
      } catch (error) {
        return notStamp(`${change.file} failed release notes validation (${error instanceof Error ? error.message : error})`);
      }
      stampedNotesBytes += Buffer.byteLength(change.deploy.replace(/\r\n/gu, "\n"));
      if (stampedNotesBytes > 32_768) return notStamp(`docs/releases/${version}/ exceeds 32 KiB`);
      continue;
    }
    if (!versionedPaths.includes(change.file)) return notStamp(`${change.file} is not a versioned file`);
    if (change.source === null || change.deploy === null) return notStamp(`${change.file} was added or removed`);
    if (change.sourceMode !== change.deployMode) return notStamp(`${change.file} changed mode`);
    let stamped;
    try {
      stamped = stampVersionText(change.file, change.source, version);
    } catch (error) {
      return notStamp(`${change.file} cannot be stamped (${error instanceof Error ? error.message : error})`);
    }
    if (change.deploy !== stamped) return notStamp(`${change.file} is not the ${version} stamp of its source`);
  }
  return null;
}

const git = (root, args) => gitOutput(root, args, { stdio: ["ignore", "pipe", "pipe"] });
// File contents are compared exactly, so they are read untrimmed. On blobless
// partial clones (`filter: blob:none`), `cat-file --batch` / `show` can lazily
// fetch blobs from the promisor remote, so retry transient transport timeouts.
const gitRaw = (root, args) => gitRemoteSync(args, { cwd: root, maxBuffer: 1 << 30 });
const gitFetch = (root, args) => gitRemoteSync(["fetch", ...args], { cwd: root });

function hasCommit(root, sha) {
  try {
    git(root, ["cat-file", "-e", `${sha}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

// Batch the two sides of the stamp in a single Git process. cat-file frames
// each blob with its byte count and a separate LF, even for empty blobs and
// blobs ending in LF. Never split the content on lines or decode it lossily.
function readBlobs(root, ids) {
  const blobs = new Map();
  if (!ids.size) return blobs;
  const output = gitRemoteSync(["cat-file", "--batch"], {
    cwd: root,
    maxBuffer: 1 << 30,
    input: Buffer.from([...ids].join("\n") + "\n"),
    encoding: "buffer",
  });
  let offset = 0;
  for (const id of ids) {
    const newline = output.indexOf(10, offset);
    const header = newline < 0 ? "" : output.toString("latin1", offset, newline);
    const match = /^([a-f0-9]{40}) blob (\d+)$/u.exec(header);
    if (match?.[1] !== id) throw new Error(`Missing or unexpected Git blob for ${id}`);
    const end = newline + 1 + Number(match[2]);
    if (output[end] !== 10) throw new Error(`Incomplete Git blob for ${id}`);
    const bytes = output.subarray(newline + 1, end);
    if (!isUtf8(bytes)) throw new Error(`Release blob ${id} is not valid UTF-8`);
    blobs.set(id, bytes.toString("utf8"));
    offset = end + 1;
  }
  if (offset !== output.length) throw new Error("Unexpected trailing Git blob data");
  return blobs;
}

/** Every path whose tree entry differs between `from` and `to`, with both sides. */
function treeChanges(root, from, to) {
  const raw = gitRaw(root, ["diff-tree", "-r", "-z", "--no-renames", "--no-abbrev", from, to]);
  const fields = raw.split("\0");
  if (fields.pop() !== "" || fields.length % 2) throw new Error("Incomplete Git tree diff");
  const changes = [];
  const ids = new Set();
  for (let index = 0; index < fields.length; index += 2) {
    // ":<src mode> <dst mode> <src blob> <dst blob> <status>" then the path.
    const [sourceMode, deployMode, sourceBlob, deployBlob] = fields[index].slice(1).split(" ");
    for (const id of [sourceBlob, deployBlob]) {
      if (!FULL_SHA.test(id)) throw new Error("Invalid Git blob ID in release diff");
      if (!/^0+$/u.test(id)) ids.add(id);
    }
    changes.push({ file: fields[index + 1], sourceMode, deployMode, sourceBlob, deployBlob });
  }
  const blobs = readBlobs(root, ids);
  return changes.map(({ sourceBlob, deployBlob, ...change }) => ({
    ...change,
    source: blobs.get(sourceBlob) ?? null,
    deploy: blobs.get(deployBlob) ?? null,
  }));
}

/** Why `deploySha` is not `sourceSha` or its release commit, or null. */
export function releaseCommitProblemAt(root, deploySha, sourceSha) {
  for (const sha of [deploySha, sourceSha]) {
    if (FULL_SHA.test(sha ?? "") && !hasCommit(root, sha)) {
      gitFetch(root, ["--no-tags", "--depth=2", "origin", sha]);
    }
  }
  if (deploySha === sourceSha || !FULL_SHA.test(deploySha ?? "") || !FULL_SHA.test(sourceSha ?? "")) {
    return releaseCommitProblem({ deploySha, sourceSha, parents: [], version: null, changes: [] });
  }
  const version = JSON.parse(gitRaw(root, ["show", `${deploySha}:version.json`])).version;
  assertSemver(version);
  return releaseCommitProblem({
    deploySha,
    sourceSha,
    parents: git(root, ["rev-list", "--parents", "-n", "1", deploySha]).split(" ").slice(1),
    version,
    changes: treeChanges(root, sourceSha, deploySha),
  });
}

/** Throws unless `deploySha` is `sourceSha` or its release commit. */
export function verifyReleaseCommit(root, deploySha, sourceSha) {
  const problem = releaseCommitProblemAt(root, deploySha, sourceSha);
  if (problem) throw new Error(problem);
}

/** Throws unless `deploySha` is the release commit of a revision `mainSha` contains. */
export function verifyReleaseCut(root, deploySha, mainSha) {
  for (const sha of [deploySha, mainSha]) {
    if (!FULL_SHA.test(sha ?? "")) throw new Error("release and main must be full commit SHAs");
    if (!hasCommit(root, sha)) gitFetch(root, ["--no-tags", "origin", sha]);
  }
  const parents = git(root, ["rev-list", "--parents", "-n", "1", deploySha]).split(" ").slice(1);
  if (parents.length !== 1) throw new Error(`${deploySha} is not a release commit: its parents are ${parents.join(",") || "none"}`);
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", parents[0], mainSha], { cwd: root, stdio: "ignore" });
  } catch {
    throw new Error(`${deploySha} was cut from ${parents[0]}, which ${mainSha} does not contain`);
  }
  verifyReleaseCommit(root, deploySha, parents[0]);
}

/**
 * Throws unless `deploySha` is a release a train may cut while `mainSha` is
 * main, by the version it carries: a beta (or a release from before channels
 * existed) is `mainSha` or its release commit; a stable is the release commit
 * of a verified beta's source, which `mainSha` contains.
 */
export function verifyRelease(root, deploySha, mainSha) {
  if (!FULL_SHA.test(deploySha ?? "") || !FULL_SHA.test(mainSha ?? "")) {
    throw new Error("release and main must be full commit SHAs");
  }
  if (!hasCommit(root, deploySha)) gitFetch(root, ["--no-tags", "origin", deploySha]);
  const version = JSON.parse(gitRaw(root, ["show", `${deploySha}:version.json`])).version;
  if (deploySha !== mainSha && releaseChannel(version) === "stable") verifyReleaseCut(root, deploySha, mainSha);
  else verifyReleaseCommit(root, deploySha, mainSha);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, deploySha, sourceSha] = process.argv.slice(2);
  if (!["verify", "verify-cut", "verify-release"].includes(command) || !deploySha || !sourceSha) {
    console.error("Usage: node scripts/release-commit.mjs <verify <deploy-sha> <source-sha>|" +
      "verify-cut <deploy-sha> <main-sha>|verify-release <deploy-sha> <main-sha>>");
    process.exit(2);
  }
  try {
    if (command === "verify-cut" || command === "verify-release") {
      (command === "verify-cut" ? verifyReleaseCut : verifyRelease)(process.cwd(), deploySha, sourceSha);
      console.log(`${deploySha} is a release ${sourceSha} may ship.`);
      process.exit(0);
    }
    verifyReleaseCommit(process.cwd(), deploySha, sourceSha);
    console.log(deploySha === sourceSha
      ? `${deploySha} is the authorized source revision.`
      : `${deploySha} is the release commit of ${sourceSha}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
