#!/usr/bin/env node
// Batched production release train.
//
// A release request is an intent, not a train: the Production Release Intent
// workflow records it in a ref and wakes the train. The train (Production
// Release Request) is serialized repository-wide and chooses the version
// itself. A train that GitHub displaces while pending loses nothing: the
// intents stay in refs and the next train takes them. Its releases deploy side
// by side unless one ships a component the other ships or depends on
// (release-dependencies.mjs); a beta train leaves open the intents that would
// wait long for an active release, so they do not hold the train in front of
// changes that could ship now. A beta train that ships the Hub ships it alone
// (shipHubAlone): the rest of what it selected stays open for the train it
// wakes, so the Hub's place in line is held for a Hub deploy, not for the
// slowest client build that rode with it.
//
// Releases come in two channels, and the version alone says which one
// (release-version-order.mjs):
//
//   beta    X.Y.Z-beta.N  Any Agent asks for one after merging. A beta train
//                         freezes its own main revision and ships the union of
//                         every open beta intent that revision contains: Hub
//                         and Web to production, clients to their dev channel
//                         and TestFlight. X.Y.Z is the patch after the last
//                         stable, unless main or an earlier beta names a
//                         higher one.
//   stable  X.Y.Z         The stable release Agent asks for one with a beta it
//                         verified and the patch, minor or major bump its
//                         changes call for. The train rebuilds exactly that
//                         beta's source at the stable version and ships only
//                         what it names: the stable Web, and clients to their
//                         stable channel and App Review. The Hub runs every
//                         beta. It never rides with betas, never takes newer
//                         main content and never moves a stable source back.
//
//   open beta:   refs/release-intents/<intent-run>/<scope>                         -> main SHA
//   open stable: refs/release-intents/<intent-run>/<scope>/<bump>/<beta tag>[/manual]/base-<stable tag or none>/checked-<revision> -> beta commit
//   in flight:   refs/release-inflight/<tag>/<intent-run>/<scope>[/<bump>/<beta tag>] -> intent SHA
//
// An in-flight ref keeps its intent's stable suffix, so a train knows a stable
// as one before any tag exists; an in-flight ref without it is a beta, or a
// release cut before channels existed, which reconciles like one.
//
// An in-flight intent closes when its tag's Production Release succeeds and
// waits while that run is active. A beta reopens when its train never tagged
// or its production run failed, so the next train retries it. A stable is
// never retried by a new train: one that never tagged changed nothing and
// closes; one whose production run failed stays in flight, pending recovery of
// that same run, until it succeeds or a later successful stable ships every
// component it names.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { claimRelease } from "./release-claim.mjs";
import { githubRead } from "./github-read.mjs";
import { releaseCommitProblemAt } from "./release-commit.mjs";
import { deferWaitingIntents } from "./release-dependencies.mjs";
import { authoredReleaseNotes } from "./release-notes.mjs";
import {
  compareSemver,
  parseReleaseTag,
  parseSemver,
  RELEASE_TAG_PATTERN,
  releaseChannel,
  releaseCore,
  releaseTagForVersion,
} from "./release-version-order.mjs";

export const COMPONENTS = Object.freeze(["hub", "web", "cli", "desktop", "android", "ios"]);
// The Hub is the single production service every beta deploys; a beta
// deploys the beta Web and a stable the stable Web.
export const STABLE_COMPONENTS = Object.freeze(["web", "cli", "desktop", "android", "ios"]);
export const BUMPS = Object.freeze(["patch", "minor", "major", "same"]);
export const IOS_RELEASE_TYPES = Object.freeze(["AFTER_APPROVAL", "MANUAL"]);
// The CodeQL language each component is written in.
const CODEQL_LANGUAGE = Object.freeze({
  hub: "javascript-typescript",
  web: "javascript-typescript",
  cli: "rust",
  desktop: "javascript-typescript",
  android: "java-kotlin",
  ios: "swift",
});
const OPEN_PREFIX = "refs/release-intents/";
const INFLIGHT_PREFIX = "refs/release-inflight/";
const RUN_ID = /^[1-9]\d*$/u;
const RELEASE_TAG_PREFIX = /^(?:cli|desktop|android|xmatrix)-v/u;

/**
 * Canonical component list from `hub,web` or `all`; desktop requires cli. A
 * stable release names the stable Web and clients only, and `all` means all
 * of them.
 */
export function normalizeScope(requested, channel = "beta") {
  const allowed = channel === "stable" ? STABLE_COMPONENTS : COMPONENTS;
  const items = requested === "all" ? [...allowed] : String(requested ?? "").split(",");
  if (!items.length || items.some((item) => !allowed.includes(item)) || new Set(items).size !== items.length ||
      (items.includes("desktop") && !items.includes("cli"))) {
    throw new Error(channel === "stable"
      ? "a stable release names unique components among web, cli, desktop, android and ios; the hub ships with every beta; desktop requires cli"
      : "release_components must name unique supported components; desktop requires cli");
  }
  return COMPONENTS.filter((item) => items.includes(item));
}

// Rust, Kotlin and Swift reach only a dev channel or TestFlight on a beta,
// and their analyses are the long ones: the daily scan reads them, not the
// scan of each push to main.
const STABLE_ONLY_CODEQL_LANGUAGES = new Set(["rust", "java-kotlin", "swift"]);

/**
 * The CodeQL languages scanned for `scope` (.github/workflows/codeql.yml; no
 * release train waits for them). Hub, Web and Desktop JavaScript and
 * TypeScript, plus the workflows, are scanned for either channel, which is
 * what each push to main scans. Rust, Kotlin and Swift are scanned only when
 * `channel` is stable, which is what the daily scan reads.
 */
export function codeqlLanguages(scope, channel) {
  if (channel !== "beta" && channel !== "stable") {
    throw new Error("CodeQL channel must be beta or stable");
  }
  const languages = scope.map((component) => CODEQL_LANGUAGE[component])
    .filter((language) => channel === "stable" || !STABLE_ONLY_CODEQL_LANGUAGES.has(language));
  return [...new Set(["actions", ...languages])];
}

// Test code never ships, so no analysis reads it.
const CODEQL_TEST_PATHS = Object.freeze(["**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**", "**/e2e/**", "**/__tests__/**"]);
// The JavaScript and TypeScript analysis is the longest of a push's scans, so
// it runs as two halves side by side: the Web app, and everything else. Each half
// uploads to its own alert category; together they read all of it. Other
// languages are analysed whole.
const CODEQL_PARTS = Object.freeze({
  "javascript-typescript": [{ part: "web", paths: ["apps/web"] }, { part: "server", ignore: ["apps/web"] }],
});

function codeqlConfig({ paths = [], ignore = [] }) {
  const list = (items) => items.map((item) => `  - ${JSON.stringify(item)}`);
  return [
    ...(paths.length ? ["paths:", ...list(paths)] : []),
    "paths-ignore:", ...list([...ignore, ...CODEQL_TEST_PATHS]),
  ].join("\n");
}

const CODEQL_CUSTOM_QUERIES = Object.freeze({
  "javascript-typescript": "security-extended,./.github/codeql/xmatrix-js-queries",
});

/**
 * The CodeQL analyses for `scope` on `channel`: its languages
 * (codeqlLanguages), each whole or in its parts, with the alert category each
 * uploads to and its configuration.
 */
export function codeqlAnalyses(scope, channel) {
  return codeqlLanguages(scope, channel).flatMap((language) => (CODEQL_PARTS[language] ?? [{ part: "all" }]).map((part) => ({
    language,
    part: part.part,
    category: part.part === "all" ? `/language:${language}` : `/language:${language}/${part.part}`,
    queries: CODEQL_CUSTOM_QUERIES[language] ?? "security-extended",
    config: codeqlConfig(part),
  })));
}

function isBetaTag(tag) {
  return RELEASE_TAG_PATTERN.test(tag ?? "") && parseReleaseTag(tag).channel === "beta";
}

export function normalizeIosReleaseType(value, scope) {
  const normalized = value ? String(value).trim().toUpperCase() : "AFTER_APPROVAL";
  if (!IOS_RELEASE_TYPES.includes(normalized)) {
    throw new Error(`ios_release_type must be one of ${IOS_RELEASE_TYPES.join(", ")}`);
  }
  if (normalized === "MANUAL" && !scope.includes("ios")) {
    throw new Error("ios_release_type=MANUAL requires ios in release_components");
  }
  return normalized;
}

function validBaseline(value) {
  return value === "none" || (RELEASE_TAG_PATTERN.test(value) && parseReleaseTag(value).channel === "stable");
}

const CHECKED_REVISION = /^[0-9a-f]{40}$/u;

/** Pin the reviewed stable wave and the development revision that validated the notes. */
export function intentRef(runId, scope, stable = null) {
  if (!RUN_ID.test(String(runId))) throw new Error(`Invalid intent run id ${runId}`);
  const canonicalScope = normalizeScope(scope.join(","), stable ? "stable" : "beta");
  const ref = `${OPEN_PREFIX}${runId}/${canonicalScope.join("+")}`;
  if (!stable) return ref;
  if (!BUMPS.includes(stable.bump)) throw new Error(`bump must be one of ${BUMPS.join(", ")}`);
  if (!isBetaTag(stable.candidate)) {
    throw new Error(`A stable release ships a verified beta tag xmatrix-vX.Y.Z-beta.N, not '${stable.candidate}'`);
  }
  const iosReleaseType = normalizeIosReleaseType(stable.iosReleaseType, canonicalScope);
  const reviewed = `${ref}/${stable.bump}/${stable.candidate}${iosReleaseType === "MANUAL" ? "/manual" : ""}`;
  if (stable.baseline === undefined && stable.checkedSha === undefined) return reviewed;
  if (!validBaseline(stable.baseline)) throw new Error("Invalid stable baseline");
  const pinned = `${reviewed}/base-${stable.baseline}`;
  if (stable.checkedSha === undefined) return pinned;
  if (!CHECKED_REVISION.test(stable.checkedSha)) throw new Error("Invalid checked revision");
  return `${pinned}/checked-${stable.checkedSha}`;
}

export function inflightRef(tag, runId, scope, stable = null) {
  if (!RELEASE_TAG_PATTERN.test(tag)) throw new Error(`Invalid release tag ${tag}`);
  if (stable && parseReleaseTag(tag).channel !== "stable") {
    throw new Error(`Stable intent cannot ship as ${tag}`);
  }
  return `${INFLIGHT_PREFIX}${tag}/${intentRef(runId, scope, stable).slice(OPEN_PREFIX.length)}`;
}

/** An intent from a ref name, or null for anything that is not one. */
export function parseIntentRef(ref, sha) {
  const inflight = ref.startsWith(INFLIGHT_PREFIX);
  if (!inflight && !ref.startsWith(OPEN_PREFIX)) return null;
  const parts = ref.slice(inflight ? INFLIGHT_PREFIX.length : OPEN_PREFIX.length).split("/");
  const tag = inflight ? parts.shift() : undefined;
  const checkedSha = parts.at(-1)?.startsWith("checked-") ? parts.pop().slice("checked-".length) : undefined;
  const baseline = parts.length >= 5 && parts.at(-1).startsWith("base-") ? parts.pop().slice(5) : undefined;
  if (checkedSha !== undefined && (baseline === undefined || !CHECKED_REVISION.test(checkedSha))) return null;
  if (baseline !== undefined && !validBaseline(baseline)) return null;
  if (parts.length !== 2 && parts.length !== 4 && parts.length !== 5) return null;
  const [id, scopeText, bump, candidate, mode] = parts;
  if ((inflight && (!RELEASE_TAG_PATTERN.test(tag) ||
      (candidate !== undefined && parseReleaseTag(tag).channel !== "stable"))) ||
      !RUN_ID.test(id) || (candidate !== undefined && (!BUMPS.includes(bump) || !isBetaTag(candidate))) ||
      (mode !== undefined && mode !== "manual")) return null;
  let scope;
  try {
    scope = normalizeScope(scopeText.split("+").join(","), candidate === undefined ? "beta" : "stable");
  } catch {
    return null;
  }
  if (scope.join("+") !== scopeText) return null;
  if (mode === "manual" && !scope.includes("ios")) return null;
  const stable = candidate === undefined ? undefined : {
    bump, candidate,
    ...(baseline === undefined ? {} : { baseline }),
    ...(checkedSha === undefined ? {} : { checkedSha }),
    ...(mode === "manual" ? { iosReleaseType: "MANUAL" } : {}),
  };
  return {
    ref, sha, id, scope, ...(inflight ? { tag, state: "inflight" } : { state: "open" }),
    ...(stable ? { stable } : {}),
  };
}

const byId = (left, right) => Number(left.id) - Number(right.id);

/** Whether a later successful stable shipped every component a pending one names. */
function superseded(stables, intent) {
  const version = parseReleaseTag(intent.tag).version;
  return stables.some((stable) => compareSemver(parseReleaseTag(stable.tag).version, version) > 0 &&
    intent.scope.every((component) => stable.scope.includes(component)));
}

/**
 * Pure: reconcile in-flight intents and choose what this train may ship.
 * `productionState(tag)` is "success", "failed", "active" or "none" (no run).
 * `stables` lists successful stable releases as { tag, scope }.
 *
 * Open stable intents come back in `stable`, oldest first: the caller checks
 * each against its evidence (checkStable) and ships the first that holds, alone.
 * Otherwise the train ships `scope`, the union of the `eligible` betas.
 */
export function planTrain({ refs, trainSha, isAncestor, tagExists, productionState, stables = [] }) {
  const intents = refs.map(({ ref, sha }) => parseIntentRef(ref, sha)).filter(Boolean);
  const inflight = intents.filter((intent) => intent.state === "inflight");
  // One request can be in flight for its Hub while the rest of it is still open.
  const part = (intent) => `${intent.id}/${intent.scope.join("+")}`;
  const inflightParts = new Set(inflight.map(part));
  const updates = [];
  const open = [];
  const pending = [];

  const stateByTag = new Map();
  for (const intent of inflight) {
    if (!stateByTag.has(intent.tag)) {
      stateByTag.set(intent.tag, tagExists(intent.tag) ? productionState(intent.tag) : "untagged");
    }
    const state = stateByTag.get(intent.tag);
    if (state === "success") {
      updates.push({ delete: intent.ref });
    } else if (state === "active") {
      // Its production run is still deploying; the next train reconciles it.
    } else if (!intent.stable) {
      const reopened = intentRef(intent.id, intent.scope);
      updates.push({ delete: intent.ref }, { create: reopened, sha: intent.sha });
      open.push({ ...intent, ref: reopened, state: "open", tag: undefined });
    } else if (state === "untagged" || superseded(stables, intent)) {
      // A stable that never tagged changed nothing, so that decision is over;
      // one a later successful stable fully covers was recovered by it.
      updates.push({ delete: intent.ref });
    } else {
      // Tagged, then its production run failed: recover that same run.
      pending.push(intent);
    }
  }
  for (const intent of intents.filter((candidate) => candidate.state === "open")) {
    // A move to in flight that stopped half way: the in-flight copy is the one.
    if (inflightParts.has(part(intent))) updates.push({ delete: intent.ref });
    else open.push(intent);
  }

  // The ref points to the verified candidate. Its release notes can land later.
  // A train already queued before those notes must leave the request open.
  const stable = open.filter(({ stable }) => stable &&
    (stable.checkedSha === undefined || isAncestor(stable.checkedSha, trainSha))).sort(byId);
  const eligible = open.filter((intent) => !intent.stable && isAncestor(intent.sha, trainSha)).sort(byId);
  const selected = new Set(eligible.flatMap((intent) => intent.scope));
  return { updates, pending, stable, eligible, scope: COMPONENTS.filter((item) => selected.has(item)) };
}

/** Pure: `version` raised by a patch, minor or major bump. */
/**
 * Pure: a beta train that includes fast server surfaces (`hub`, `web`) ships
 * them ahead of slow client builds (`cli`, `desktop`, `android`, `ios`). A
 * release holds the train's place in line until its slowest component is
 * published: Hub and Web build in parallel and finish in ~1–2 minutes, while
 * native client builds and TestFlight uploads can take 10–20+ minutes. Slow
 * clients stay open under the same id for the train this one wakes.
 */
const FAST_SERVER_SURFACES = new Set(["hub", "web"]);

export function shipHubAlone(eligible) {
  const selected = new Set(eligible.flatMap((intent) => intent.scope));
  const hasFastServer = [...selected].some((component) => FAST_SERVER_SURFACES.has(component));
  if (!hasFastServer || [...selected].every((component) => FAST_SERVER_SURFACES.has(component))) {
    return { eligible, waiting: false };
  }
  const fast = [];
  for (const intent of eligible) {
    const ride = intent.scope.filter((component) => FAST_SERVER_SURFACES.has(component));
    if (!ride.length) continue;
    const rest = intent.scope.filter((component) => !FAST_SERVER_SURFACES.has(component));
    fast.push(rest.length ? { ...intent, scope: ride, rest } : intent);
  }
  return { eligible: fast, waiting: true };
}

export function bumpVersion(version, bump) {
  const [major, minor, patch] = parseSemver(version).core;
  if (bump === "major") return `${major + 1n}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1n}.0`;
  if (bump === "patch") return `${major}.${minor}.${patch + 1n}`;
  throw new Error(`bump must be one of ${BUMPS.join(", ")}`);
}

/** Every release version the tags name, highest first. */
function releaseVersions(tagNames) {
  const versions = [];
  for (const tag of tagNames) {
    if (!RELEASE_TAG_PREFIX.test(tag)) continue;
    let version;
    if (tag.startsWith("xmatrix-v")) {
      if (!RELEASE_TAG_PATTERN.test(tag)) continue;
      version = parseReleaseTag(tag).version;
    } else {
      version = tag.replace(RELEASE_TAG_PREFIX, "");
      try {
        releaseChannel(version);
      } catch {
        continue;
      }
    }
    versions.push(version);
  }
  return versions.sort((left, right) => compareSemver(right, left));
}

const isStable = (version) => releaseChannel(version) === "stable";

/** All immutable production tags belonging to one stable version, wave 1 first. */
export function stableWaveTags(tagNames, version) {
  if (releaseChannel(version) !== "stable") {
    throw new Error(`Expected stable version, got '${version}'`);
  }
  const waves = [];
  for (const tag of tagNames) {
    if (!RELEASE_TAG_PATTERN.test(tag)) continue;
    const parsed = parseReleaseTag(tag);
    if (parsed.channel === "stable" && parsed.version === version) {
      waves.push(parsed);
    }
  }
  return waves.sort((left, right) => left.wave - right.wave);
}

/**
 * Pure: the next beta. Its X.Y.Z is the patch after the highest stable, unless
 * main's version.json or an earlier beta already names a higher one (planning
 * a minor or major); N counts that X.Y.Z's betas.
 */
export function nextBetaVersion({ tagNames, mainVersion }) {
  const versions = releaseVersions(tagNames);
  const highestStable = versions.find(isStable);
  let core = highestStable ? bumpVersion(highestStable, "patch") : "0.0.1";
  for (const version of [mainVersion, ...versions.filter((item) => !isStable(item))]) {
    let planned;
    try {
      planned = releaseCore(version);
    } catch {
      continue;
    }
    if (compareSemver(planned, core) > 0) core = planned;
  }
  const latest = versions.find((version) => !isStable(version) && releaseCore(version) === core);
  return `${core}-beta.${latest ? Number(latest.split("-beta.")[1]) + 1 : 1}`;
}

/**
 * Pure: the version a verified beta ships as: the last stable raised by
 * `bump`. It must reach the beta's own X.Y.Z, so the beta precedes it, and be
 * newer than every release, so versions only ever go up.
 */
export function stableVersion({ tagNames, candidate, bump }) {
  const versions = releaseVersions(tagNames);
  const core = releaseCore(parseReleaseTag(candidate).version);
  const highestStable = versions.find(isStable);
  const version = highestStable ? bumpVersion(highestStable, bump) : core;
  if (compareSemver(version, core) < 0) {
    throw new Error(`A ${bump} bump of ${highestStable} is ${version}, which does not reach ${candidate}; choose a larger bump`);
  }
  if (versions.length && compareSemver(version, versions[0]) <= 0) {
    throw new Error(`${version} must be newer than every release, and ${versions[0]} exists`);
  }
  return version;
}

/**
 * Pure: resolve the exact stable version, wave number, and immutable tag for a
 * stable intent. `bump=patch|minor|major` opens wave 1 of a brand-new stable
 * version (`xmatrix-vX.Y.Z`). `bump=same` ships remaining unshipped components
 * under the latest stable version as wave N >= 2 (`xmatrix-vX.Y.Z+wave.N`),
 * enforcing strict per-component immutability.
 */
export function stableWaveTarget({ tagNames, candidate, bump, scope = [], existingWaves = [] }) {
  if (bump !== "same") {
    const version = stableVersion({ tagNames, candidate, bump });
    return { version, wave: 1, tag: releaseTagForVersion(version, 1) };
  }
  const versions = releaseVersions(tagNames);
  const highestStable = versions.find(isStable);
  if (!highestStable) {
    throw new Error("Cannot use bump=same before any stable release exists; choose patch, minor or major");
  }
  if (!existingWaves.length) {
    throw new Error(`Cannot extend stable ${highestStable}: no existing wave tags found for ${highestStable}`);
  }
  const shipped = new Set();
  let maxWave = 0;
  for (const wave of existingWaves) {
    if (!Array.isArray(wave.scope) || !wave.scope.length) {
      throw new Error(`Cannot extend stable ${highestStable}: ${wave.tag} does not record its shipped scope`);
    }
    if (wave.state !== "failed") {
      for (const component of wave.scope) shipped.add(component);
    }
    if (wave.wave > maxWave) maxWave = wave.wave;
  }
  const overlap = scope.filter((component) => shipped.has(component));
  if (overlap.length) {
    throw new Error(
      `Stable ${highestStable} already includes ${overlap.join(",")}; bump patch, minor or major to ship them again`,
    );
  }
  const nextWave = maxWave + 1;
  return { version: highestStable, wave: nextWave, tag: releaseTagForVersion(highestStable, nextWave) };
}

function git(root, args, options = {}) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();
}

function lsRemote(root, patterns) {
  const text = git(root, ["ls-remote", "origin", ...patterns]);
  return text ? text.split("\n").map((line) => {
    const [sha, ref] = line.split(/\s+/u);
    return { sha, ref };
  }).filter(({ ref }) => !ref.endsWith("^{}")) : [];
}

function isAncestorIn(root) {
  return (ancestor, descendant) => {
    try {
      git(root, ["merge-base", "--is-ancestor", ancestor, descendant]);
      return true;
    } catch {
      return false;
    }
  };
}

/**
 * A release tag's commit and the facts its train recorded in the annotation:
 * the components it shipped, the main revision it was cut from and, for a
 * stable, its channel. Tags cut before channels existed record none of them.
 */
export function tagRecord(root, tag) {
  git(root, ["fetch", "--no-tags", "--force", "origin", `+refs/tags/${tag}:refs/tags/${tag}`]);
  return localTagRecord(root, tag);
}

export function localTagRecord(root, tag) {
  const message = git(root, ["for-each-ref", "--format=%(contents)", `refs/tags/${tag}`]);
  const field = (name) => new RegExp(`^${name}: (\\S+)$`, "mu").exec(message)?.[1] ?? null;
  const wave = RELEASE_TAG_PATTERN.test(tag) ? parseReleaseTag(tag).wave : 1;
  return {
    commit: git(root, ["rev-parse", `refs/tags/${tag}^{commit}`]),
    scope: (field("scope") ?? "").split(",").filter(Boolean),
    source: field("source"),
    requestRef: field("request_ref"),
    channel: field("channel"),
    workflow: field("workflow"),
    run: field("run"),
    iosReleaseType: field("ios_release_type") ?? "AFTER_APPROVAL",
    wave,
  };
}

/** The main revision a release commit was cut from (or the commit, when main carried its version). */
function sourceOf(root, commit, mainSha) {
  const isAncestor = isAncestorIn(root);
  if (isAncestor(commit, mainSha)) return commit;
  const parents = git(root, ["rev-list", "--parents", "-n", "1", commit]).split(" ").slice(1);
  if (parents.length === 1 && isAncestor(parents[0], mainSha) && releaseCommitProblemAt(root, commit, parents[0]) === null) {
    return parents[0];
  }
  throw new Error(`${commit} is neither a main revision nor a release commit of one`);
}

/** A read of the GitHub API, retried through runner network failures and 5xx. */
export async function api(pathname, token, options) {
  return githubRead(`/repos/${process.env.GITHUB_REPOSITORY}${pathname}`, token, options);
}

/** "success", "failed", "active" or "none" for the latest production run of `tag`. */
async function productionStateOf(tag, token, root = null) {
  if (root && isBetaTag(tag)) {
    try {
      const record = tagRecord(root, tag);
      if (record.workflow === "deploy-server-beta.yml" && /^\d+$/u.test(record.run ?? "")) {
        const run = await api(`/actions/runs/${record.run}?_xmatrix_read=${randomUUID()}`, token);
        const matchesCommit = run?.head_sha === record.commit || (record.source && run?.head_sha === record.source);
        if (run?.path === ".github/workflows/deploy-server-beta.yml" && matchesCommit) {
          if (run.status !== "completed") return "active";
          return run.conclusion === "success" ? "success" : "failed";
        }
        return "none";
      }
    } catch {
      // Fall through to standard production-release.yml run lookup.
    }
  }
  // The list can temporarily omit a run that the intent already verified.
  // Never turn that first empty response into a lost stable or a duplicate beta.
  const deadline = Date.now() + 10 * 60_000;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 5_000));
    if (Date.now() >= deadline) break;
    // Query unfiltered workflow runs with cache-busting instead of `?branch=` /
    // `?event=`: GitHub's secondary filter index can lag 20-30+ minutes for
    // freshly dispatched tag runs while the unfiltered runs list is immediate.
    const { workflow_runs: runs } = await api(
      `/actions/workflows/production-release.yml/runs?per_page=100&_xmatrix_read=${randomUUID()}`, token);
    const matching = runs.filter((run) =>
      run.head_branch === tag && run.event === "workflow_dispatch");
    const latest = [...matching].sort((left, right) => right.id - left.id)[0];
    if (!latest) continue;
    if (latest.status !== "completed") return "active";
    return latest.conclusion === "success" ? "success" : "failed";
  }
  return "none";
}

/**
 * The Production Releases still running, as { scope, startedAt }, each scope
 * read from its tag's annotation; one that cannot be read waits for and
 * blocks everything. Only planning reads this, to keep long waits out of the
 * train: dispatch checks the dependencies again, so a list GitHub cannot serve
 * costs that, not an overlap.
 *
 * GitHub can keep serving one response for one URL, so every read names a new
 * one; and a run the list still shows running is read again by itself. A
 * stale "running" would leave the intents it defers open with nothing left to
 * wake the train: the release that would have woken it has already finished.
 */
async function activeReleases(root, token) {
  const fresh = (pathname) => `${pathname}${pathname.includes("?") ? "&" : "?"}_xmatrix_read=${randomUUID()}`;
  let runs;
  try {
    ({ workflow_runs: runs } = await api(
      fresh("/actions/workflows/production-release.yml/runs?per_page=20"), token));
    runs = await Promise.all(runs
      .filter((run) => run.status !== "completed" && run.event === "workflow_dispatch")
      .map((run) => api(fresh(`/actions/runs/${run.id}`), token)));
  } catch (error) {
    console.log(`::warning::Active releases could not be listed (${error.message}); no intent is deferred.`);
    return [];
  }
  return runs.filter((run) => run.status !== "completed").map((run) => {
    let scope = [];
    try {
      if (RELEASE_TAG_PATTERN.test(run.head_branch ?? "")) scope = tagRecord(root, run.head_branch).scope;
    } catch {
      // unreadable: waits for and blocks everything
    }
    return { scope, startedAt: run.run_started_at ?? run.created_at };
  });
}

class ProductionEvidenceUnavailable extends Error {}

// Include failed and in-flight tags: their immutable wave numbers are already occupied.
// Use the same release ordering as stableWaveTarget, independent of newer beta tags.
export function stableBaseline(tagNames) {
  const previous = releaseVersions(tagNames).find(isStable);
  return previous ? stableWaveTags(tagNames, previous).at(-1)?.tag ?? releaseTagForVersion(previous) : "none";
}

/**
 * Whether a stable intent may ship, and as what. The candidate must be the
 * immutable beta tag the intent recorded, delivered by a successful Production
 * Release that shipped every component asked for, and its source must contain
 * the last stable's source, so no component's stable ever moves back.
 */
export async function checkStable(root, { candidate, bump, scope, sha, iosReleaseType, baseline },
  { tagNames, mainSha, productionState, requestRef }) {
  if (!["refs/heads/main", "refs/heads/beta"].includes(requestRef)) throw new Error("Missing or invalid development ref");
  const resolvedIosReleaseType = normalizeIosReleaseType(iosReleaseType, scope);
  if (!isBetaTag(candidate) || !tagNames.includes(candidate)) {
    throw new Error(`${candidate} is not a published beta tag`);
  }
  if (baseline !== undefined) {
    const current = stableBaseline(tagNames);
    if (baseline !== current) {
      throw new Error(`stable baseline changed from ${baseline} to ${current}; review the candidate and submit a new intent`);
    }
  }
  const record = tagRecord(root, candidate);
  // A stable rebuild executes the candidate's own workflows. Older tags
  // predate request_ref and require the original main-only checks.
  if ((record.requestRef ?? "refs/heads/main") !== requestRef) {
    throw new Error(`${candidate} was verified on a different development branch. Verify a fresh beta from ${requestRef}`);
  }
  if (sha && record.commit !== sha) throw new Error(`${candidate} no longer points at ${sha}`);
  let state;
  try {
    state = await productionState(candidate);
  } catch (error) {
    throw new ProductionEvidenceUnavailable(`${candidate}'s Production Release could not be read: ${error.message}`);
  }
  if (state === "none" || state === "active") {
    throw new ProductionEvidenceUnavailable(`${candidate}'s Production Release is ${state}, not success; retry this train when its evidence is available`);
  }
  if (state !== "success") throw new Error(`${candidate}'s Production Release is ${state}, not success`);
  const missing = scope.filter((component) => !record.scope.includes(component));
  if (missing.length) {
    throw new Error(`${candidate} did not ship ${missing.join(",")}; verify a beta that did`);
  }
  const previous = releaseVersions(tagNames).find(isStable);
  const previousWaveRecords = previous
    ? stableWaveTags(tagNames, previous).map((entry) => ({ ...entry, ...tagRecord(root, entry.tag) }))
    : [];
  const previousWaves = bump === "same"
    ? await Promise.all(previousWaveRecords.map(async (entry) => {
      try {
        return { ...entry, state: await productionState(entry.tag) };
      } catch (error) {
        throw new ProductionEvidenceUnavailable(`${entry.tag}'s Production Release could not be read: ${error.message}`);
      }
    }))
    : previousWaveRecords;
  const { version, wave, tag } = stableWaveTarget({
    tagNames,
    candidate,
    bump,
    scope,
    existingWaves: bump === "same" ? previousWaves : [],
  });
  const sourceSha = sourceOf(root, record.commit, mainSha);
  for (const prevWave of previousWaves) {
    if (prevWave.state === "failed") continue;
    const previousSource = sourceOf(root, prevWave.commit, mainSha);
    if (!isAncestorIn(root)(previousSource, sourceSha)) {
      throw new Error(`${candidate} was cut from ${sourceSha}, which does not contain ${previousSource}, the source of ` +
        `stable ${prevWave.tag.slice("xmatrix-v".length)}; a stable never moves back`);
    }
  }
  authoredReleaseNotes(root, version, mainSha);
  return {
    version,
    wave,
    tag,
    sourceSha,
    commit: record.commit,
    iosReleaseType: resolvedIosReleaseType,
  };
}

function pushUpdates(root, updates) {
  if (!updates.length) return;
  const refspecs = updates.map((update) => update.delete ? `:${update.delete}` : `${update.sha}:${update.create}`);
  git(root, ["push", "--no-verify", "--atomic", "origin", ...refspecs]);
}

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  console.log(`${name}=${value}`);
}

async function claimAndShip(root, { tag, version, wave = 1, iosReleaseType = "AFTER_APPROVAL", channel, sourceSha, runId, intents, scope, token }) {
  await claimRelease({
    root, tag, runId, sha: sourceSha,
    readHolderRun: async (holder) => {
      try {
        return await api(`/actions/runs/${holder}`, token);
      } catch {
        return null;
      }
    },
  });
  pushUpdates(root, intents.flatMap((intent) => [
    { create: inflightRef(tag, intent.id, intent.scope, intent.stable), sha: intent.sha },
    { delete: intent.ref },
    ...(intent.rest ? [{ create: intentRef(intent.id, intent.rest), sha: intent.sha }] : []),
  ]));
  console.log(`Train ${tag} ships ${scope.join(",")} (${channel}, wave=${wave}, ios_release_type=${iosReleaseType}) for intents ${intents.map((intent) => intent.id).join(", ")}.`);
  output("scope", scope.join(","));
  output("version", version);
  output("wave", String(wave));
  output("ios_release_type", iosReleaseType);
  output("tag", tag);
  output("channel", channel);
  output("source_sha", sourceSha);
  output("intents", intents.map((intent) => intent.id).join(","));
}

async function plan(root) {
  const token = process.env.GITHUB_TOKEN;
  const trainSha = process.env.GITHUB_SHA;
  const runId = process.env.GITHUB_RUN_ID;
  const refs = lsRemote(root, [`${OPEN_PREFIX}*`, `${INFLIGHT_PREFIX}*`]);
  const tagNames = lsRemote(root, ["refs/tags/*"]).map(({ ref }) => ref.slice("refs/tags/".length));
  const productionStates = new Map();
  const productionState = async (tag) => {
    if (!productionStates.has(tag)) {
      productionStates.set(tag, tagNames.includes(tag) ? await productionStateOf(tag, token, root) : "untagged");
    }
    return productionStates.get(tag);
  };
  const inflight = refs.map(({ ref, sha }) => parseIntentRef(ref, sha)).filter((intent) => intent?.state === "inflight");
  for (const intent of inflight) await productionState(intent.tag);
  // Later successful stables, to settle a failed stable they shipped over.
  const stables = [];
  const oldestPending = inflight.filter((intent) => intent.stable && tagNames.includes(intent.tag) &&
    !["success", "active"].includes(productionStates.get(intent.tag)))
    .map((intent) => parseReleaseTag(intent.tag).version).sort(compareSemver)[0];
  if (oldestPending) {
    for (const tag of tagNames) {
      if (!RELEASE_TAG_PATTERN.test(tag)) continue;
      const parsed = parseReleaseTag(tag);
      if (parsed.channel !== "stable" || compareSemver(parsed.version, oldestPending) <= 0) continue;
      const record = tagRecord(root, tag);
      if (record.channel === "stable" && await productionState(tag) === "success") stables.push({ tag, scope: record.scope });
    }
  }
  const result = planTrain({
    refs,
    trainSha,
    isAncestor: isAncestorIn(root),
    tagExists: (tag) => tagNames.includes(tag),
    productionState: (tag) => productionStates.get(tag),
    stables,
  });
  pushUpdates(root, result.updates);
  for (const intent of result.pending) {
    console.log(`::warning::Stable ${intent.tag} (${intent.scope.join(",")}) is pending recovery: ` +
      "re-run the failed jobs of its Production Release.");
  }

  for (const intent of result.stable) {
    let stable;
    try {
      stable = await checkStable(root, { ...intent.stable, scope: intent.scope, sha: intent.sha },
        { tagNames, mainSha: trainSha, productionState, requestRef: process.env.GITHUB_REF });
    } catch (error) {
      // An intent was checked before it was recorded. Temporary absence of
      // that proof is not a new decision to discard it or ship a beta instead.
      if (error instanceof ProductionEvidenceUnavailable) throw error;
      console.log(`::error::Stable intent ${intent.id} for ${intent.stable.candidate} refused: ${error.message}`);
      pushUpdates(root, [{ delete: intent.ref }]);
      continue;
    }
    await claimAndShip(root, { ...stable, channel: "stable", runId, intents: [intent], scope: intent.scope, token });
    // A stable train ships alone; the betas it left open get a train of their own.
    output("betas_waiting", result.eligible.length ? "true" : "false");
    return;
  }

  let { eligible, scope } = result;
  if (eligible.length) {
    const ready = deferWaitingIntents(eligible, await activeReleases(root, token));
    if (ready.deferred.length) {
      console.log(`Intents ${ready.deferred.map((intent) => intent.id).join(", ")} would wait long for an active ` +
        "release; they stay open for the train it wakes when it finishes.");
    }
    ({ eligible, scope } = ready);
  }
  const hubFirst = shipHubAlone(eligible);
  if (hubFirst.waiting) {
    const rideSet = new Set(hubFirst.eligible.flatMap((intent) => intent.scope));
    const rideScope = COMPONENTS.filter((component) => rideSet.has(component));
    console.log(`Fast server components (${rideScope.join(",")}) ship first; ${scope.filter((component) => !rideSet.has(component)).join(",")} ships from the next train.`);
    eligible = hubFirst.eligible;
    scope = rideScope;
  }
  if (!eligible.length) {
    console.log("No open release intent this revision contains can ship now; nothing to release.");
    output("scope", "");
    return;
  }
  const mainVersion = JSON.parse(readFileSync(path.join(root, "version.json"), "utf8")).version;
  const version = nextBetaVersion({ tagNames, mainVersion });
  await claimAndShip(root, {
    tag: `xmatrix-v${version}`, version, channel: "beta", sourceSha: trainSha, runId,
    intents: eligible, scope, token,
  });
  // The rest waits only for this Hub release, which the next train sees running.
  if (hubFirst.waiting) output("betas_waiting", "true");
}

/**
 * The ref and SHA of a new intent, for the Production Release Intent workflow.
 * A stable intent is checked against its evidence now, so a refusal reaches
 * the stable release Agent at once; the train checks it again before shipping.
 */
async function intent(root, { runId, channel, components, candidate, bump, iosReleaseType = "" }) {
  const mainSha = process.env.GITHUB_SHA;
  if (channel === "beta") {
    if (candidate || bump || (iosReleaseType && iosReleaseType !== "AFTER_APPROVAL")) {
      throw new Error("candidate, bump and ios_release_type belong to a stable release");
    }
    output("ref", intentRef(runId, normalizeScope(components)));
    output("sha", mainSha);
    return;
  }
  if (channel !== "stable") throw new Error("channel must be beta or stable");
  const scope = normalizeScope(components, "stable");
  const resolvedIosReleaseType = normalizeIosReleaseType(iosReleaseType, scope);
  const tagNames = lsRemote(root, ["refs/tags/*"]).map(({ ref: name }) => name.slice("refs/tags/".length));
  const ref = intentRef(runId, scope, {
    bump, candidate, iosReleaseType: resolvedIosReleaseType, baseline: stableBaseline(tagNames), checkedSha: mainSha,
  });
  const stable = await checkStable(root, { candidate, bump, scope, iosReleaseType: resolvedIosReleaseType }, {
    tagNames, mainSha, requestRef: process.env.GITHUB_REF, productionState: (tag) => productionStateOf(tag, process.env.GITHUB_TOKEN, root),
  });
  console.log(`${candidate} can ship as stable ${stable.tag} (${scope.join(",")}, wave=${stable.wave}, ios_release_type=${stable.iosReleaseType}) from ${stable.sourceSha}.`);
  output("ref", ref);
  output("sha", stable.commit);
  output("version", stable.version);
  output("wave", String(stable.wave));
  output("ios_release_type", stable.iosReleaseType);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === "plan") await plan(process.cwd());
    else if (command === "codeql") {
      // The scan of a push to main, or the full daily one (codeql.yml).
      if (rest[0] !== "push" && rest[0] !== "full") throw new Error("codeql takes push or full");
      console.log(JSON.stringify(codeqlAnalyses(COMPONENTS, rest[0] === "full" ? "stable" : "beta")));
    } else if (command === "intent") {
      const [runId, channel, components, candidate = "", bump = "", iosReleaseType = ""] = rest;
      await intent(process.cwd(), { runId, channel, components, candidate, bump, iosReleaseType });
    } else {
      console.error("Usage: node scripts/release-train.mjs <plan|codeql <push|full>|intent <run-id> <beta|stable> <components> [candidate bump [ios_release_type]]>");
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
