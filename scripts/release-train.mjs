#!/usr/bin/env node
// Batched production release train (thin Git/GitHub I/O shell; pure semver,
// scope, ref parsing, reconciliation, wave targeting, and fast-server split live
// in `scripts/mbt/ci_and_gates_core`).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { githubRead } from "./github-read.mjs";
import { claimRelease } from "./release-claim.mjs";
import { releaseCommitProblemAt } from "./release-commit.mjs";
import { deferWaitingIntents } from "./release-dependencies.mjs";
import { authoredReleaseNotes } from "./release-notes.mjs";
import { compareSemver, parseReleaseTag, RELEASE_TAG_PATTERN } from "./release-version-order.mjs";
import {
  releaseTrainBumpVersionJson,
  releaseTrainCodeqlAnalysesJson,
  releaseTrainCodeqlLanguagesJson,
  releaseTrainInflightRefJson,
  releaseTrainIntentRefJson,
  releaseTrainNextBetaVersion,
  releaseTrainNormalizeIosReleaseTypeJson,
  releaseTrainNormalizeScopeJson,
  releaseTrainParseIntentRefJson,
  releaseTrainParseTagAnnotationJson,
  releaseTrainReconcileJson,
  releaseTrainShipHubAloneJson,
  releaseTrainStableBaseline,
  releaseTrainStableVersionJson,
  releaseTrainStableWaveTagsJson,
  releaseTrainStableWaveTargetJson,
} from "./generated/scripts_bundle.js";

export const COMPONENTS = Object.freeze(["hub", "web", "cli", "desktop", "android", "ios"]);
export const STABLE_COMPONENTS = Object.freeze(["web", "cli", "desktop", "android", "ios"]);
export const BUMPS = Object.freeze(["patch", "minor", "major", "same"]);
export const IOS_RELEASE_TYPES = Object.freeze(["AFTER_APPROVAL", "MANUAL"]);

const OPEN_PREFIX = "refs/release-intents/";
const INFLIGHT_PREFIX = "refs/release-inflight/";

function unwrapMbt(raw) {
  const res = JSON.parse(raw);
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

export function normalizeScope(requested, channel = "beta") {
  return unwrapMbt(releaseTrainNormalizeScopeJson(String(requested ?? ""), channel));
}

export function codeqlLanguages(scope, channel) {
  return unwrapMbt(releaseTrainCodeqlLanguagesJson(scope, channel));
}

export function codeqlAnalyses(scope, channel) {
  return unwrapMbt(releaseTrainCodeqlAnalysesJson(scope, channel));
}

function isBetaTag(tag) {
  return RELEASE_TAG_PATTERN.test(tag ?? "") && parseReleaseTag(tag).channel === "beta";
}

export function normalizeIosReleaseType(value, scope) {
  return unwrapMbt(releaseTrainNormalizeIosReleaseTypeJson(value ? String(value) : "", scope));
}

export function intentRef(runId, scope, stable = null) {
  return unwrapMbt(releaseTrainIntentRefJson(String(runId), scope, stable ? JSON.stringify(stable) : ""));
}

export function inflightRef(tag, runId, scope, stable = null) {
  return unwrapMbt(releaseTrainInflightRefJson(String(tag), String(runId), scope, stable ? JSON.stringify(stable) : ""));
}

export function parseIntentRef(ref, sha) {
  return JSON.parse(releaseTrainParseIntentRefJson(ref, sha));
}

export function planTrain({ refs, trainSha, isAncestor, tagExists, productionState, stables = [] }) {
  const intents = refs.map(({ ref, sha }) => parseIntentRef(ref, sha)).filter(Boolean);
  const tagStates = {};
  const ancestors = {};
  for (const intent of intents) {
    if (intent.state === "inflight" && !(intent.tag in tagStates)) {
      tagStates[intent.tag] = tagExists(intent.tag) ? productionState(intent.tag) : "untagged";
    }
    if (intent.sha && !(intent.sha in ancestors)) {
      ancestors[intent.sha] = Boolean(isAncestor(intent.sha, trainSha));
    }
    const chk = intent.stable?.checkedSha;
    if (chk && !(chk in ancestors)) {
      ancestors[chk] = Boolean(isAncestor(chk, trainSha));
    }
  }
  return JSON.parse(
    releaseTrainReconcileJson(JSON.stringify({ intents, tagStates, ancestors, stables })),
  );
}

export function shipHubAlone(eligible) {
  return JSON.parse(releaseTrainShipHubAloneJson(JSON.stringify(eligible)));
}

export function bumpVersion(version, bump) {
  return unwrapMbt(releaseTrainBumpVersionJson(String(version), String(bump)));
}

export function stableWaveTags(tagNames, version) {
  return unwrapMbt(releaseTrainStableWaveTagsJson(tagNames, String(version)));
}

export function nextBetaVersion({ tagNames, mainVersion }) {
  return releaseTrainNextBetaVersion(tagNames, String(mainVersion ?? ""));
}

export function stableVersion({ tagNames, candidate, bump }) {
  return unwrapMbt(releaseTrainStableVersionJson(tagNames, String(candidate), String(bump)));
}

export function stableWaveTarget({ tagNames, candidate, bump, scope = [], existingWaves = [] }) {
  return unwrapMbt(
    releaseTrainStableWaveTargetJson(
      tagNames,
      String(candidate),
      String(bump),
      scope,
      JSON.stringify(existingWaves),
    ),
  );
}

export function stableBaseline(tagNames) {
  return releaseTrainStableBaseline(tagNames);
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

export function tagRecord(root, tag) {
  git(root, ["fetch", "--no-tags", "--force", "origin", `+refs/tags/${tag}:refs/tags/${tag}`]);
  return localTagRecord(root, tag);
}

export function localTagRecord(root, tag) {
  const message = git(root, ["for-each-ref", "--format=%(contents)", `refs/tags/${tag}`]);
  const commit = git(root, ["rev-parse", `refs/tags/${tag}^{commit}`]);
  return JSON.parse(releaseTrainParseTagAnnotationJson(tag, commit, message));
}

function sourceOf(root, commit, mainSha) {
  const isAncestor = isAncestorIn(root);
  if (isAncestor(commit, mainSha)) return commit;
  const parents = git(root, ["rev-list", "--parents", "-n", "1", commit]).split(" ").slice(1);
  if (parents.length === 1 && isAncestor(parents[0], mainSha) && releaseCommitProblemAt(root, commit, parents[0]) === null) {
    return parents[0];
  }
  throw new Error(`${commit} is neither a main revision nor a release commit of one`);
}

export async function api(pathname, token, options) {
  return githubRead(`/repos/${process.env.GITHUB_REPOSITORY}${pathname}`, token, options);
}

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
  const deadline = Date.now() + 10 * 60_000;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 5_000));
    if (Date.now() >= deadline) break;
    const { workflow_runs: runs } = await api(
      `/actions/workflows/production-release.yml/runs?per_page=100&_xmatrix_read=${randomUUID()}`, token);
    const latest = runs
      .filter((run) => run.head_branch === tag && run.event === "workflow_dispatch")
      .sort((left, right) => right.id - left.id)[0];
    if (!latest) continue;
    if (latest.status !== "completed") return "active";
    return latest.conclusion === "success" ? "success" : "failed";
  }
  return "none";
}

async function activeReleases(root, token) {
  const fresh = (pathname) => `${pathname}${pathname.includes("?") ? "&" : "?"}_xmatrix_read=${randomUUID()}`;
  let runs;
  try {
    ({ workflow_runs: runs } = await api(fresh("/actions/workflows/production-release.yml/runs?per_page=20"), token));
    runs = await Promise.all(
      runs.filter((run) => run.status !== "completed" && run.event === "workflow_dispatch")
        .map((run) => api(fresh(`/actions/runs/${run.id}`), token)),
    );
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
  if (missing.length) throw new Error(`${candidate} did not ship ${missing.join(",")}; verify a beta that did`);

  const previousTag = stableBaseline(tagNames);
  const previous = previousTag !== "none" ? parseReleaseTag(previousTag).version : null;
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
    tagNames, candidate, bump, scope, existingWaves: bump === "same" ? previousWaves : [],
  });
  const sourceSha = sourceOf(root, record.commit, mainSha);
  for (const prevWave of previousWaves) {
    if (prevWave.state === "failed") continue;
    const previousSource = sourceOf(root, prevWave.commit, mainSha);
    if (!isAncestorIn(root)(previousSource, sourceSha)) {
      throw new Error(`${candidate} was cut from ${sourceSha}, which does not contain ${previousSource}, the source of stable ${prevWave.tag.slice("xmatrix-v".length)}; a stable never moves back`);
    }
  }
  authoredReleaseNotes(root, version, mainSha);
  return { version, wave, tag, sourceSha, commit: record.commit, iosReleaseType: resolvedIosReleaseType };
}

function pushUpdates(root, updates) {
  if (!updates.length) return;
  const refspecs = updates.map((u) => (u.delete ? `:${u.delete}` : `${u.sha}:${u.create}`));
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
  console.log(`Train ${tag} ships ${scope.join(",")} (${channel}, wave=${wave}, ios_release_type=${iosReleaseType}) for intents ${intents.map((i) => i.id).join(", ")}.`);
  for (const [k, v] of [
    ["scope", scope.join(",")], ["version", version], ["wave", String(wave)],
    ["ios_release_type", iosReleaseType], ["tag", tag], ["channel", channel],
    ["source_sha", sourceSha], ["intents", intents.map((i) => i.id).join(",")],
  ]) output(k, v);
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
  const inflight = refs.map(({ ref, sha }) => parseIntentRef(ref, sha)).filter((i) => i?.state === "inflight");
  for (const intent of inflight) await productionState(intent.tag);

  const stables = [];
  const oldestPending = inflight
    .filter((i) => i.stable && tagNames.includes(i.tag) && !["success", "active"].includes(productionStates.get(i.tag)))
    .map((i) => parseReleaseTag(i.tag).version)
    .sort(compareSemver)[0];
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
    refs, trainSha, isAncestor: isAncestorIn(root),
    tagExists: (tag) => tagNames.includes(tag),
    productionState: (tag) => productionStates.get(tag),
    stables,
  });
  pushUpdates(root, result.updates);
  for (const intent of result.pending) {
    console.log(`::warning::Stable ${intent.tag} (${intent.scope.join(",")}) is pending recovery: re-run the failed jobs of its Production Release.`);
  }
  for (const intent of result.stable) {
    let stable;
    try {
      stable = await checkStable(root, { ...intent.stable, scope: intent.scope, sha: intent.sha },
        { tagNames, mainSha: trainSha, productionState, requestRef: process.env.GITHUB_REF });
    } catch (error) {
      if (error instanceof ProductionEvidenceUnavailable) throw error;
      console.log(`::error::Stable intent ${intent.id} for ${intent.stable.candidate} refused: ${error.message}`);
      pushUpdates(root, [{ delete: intent.ref }]);
      continue;
    }
    await claimAndShip(root, { ...stable, channel: "stable", runId, intents: [intent], scope: intent.scope, token });
    output("betas_waiting", result.eligible.length ? "true" : "false");
    return;
  }

  let { eligible, scope } = result;
  if (eligible.length) {
    const ready = deferWaitingIntents(eligible, await activeReleases(root, token));
    if (ready.deferred.length) {
      console.log(`Intents ${ready.deferred.map((i) => i.id).join(", ")} would wait long for an active release; they stay open for the train it wakes when it finishes.`);
    }
    ({ eligible, scope } = ready);
  }
  const hubFirst = shipHubAlone(eligible);
  if (hubFirst.waiting) {
    const rideSet = new Set(hubFirst.eligible.flatMap((i) => i.scope));
    const rideScope = COMPONENTS.filter((c) => rideSet.has(c));
    console.log(`Fast server components (${rideScope.join(",")}) ship first; ${scope.filter((c) => !rideSet.has(c)).join(",")} ships from the next train.`);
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
  await claimAndShip(root, { tag: `xmatrix-v${version}`, version, channel: "beta", sourceSha: trainSha, runId, intents: eligible, scope, token });
  if (hubFirst.waiting) output("betas_waiting", "true");
}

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
  for (const [k, v] of [["ref", ref], ["sha", stable.commit], ["version", stable.version], ["wave", String(stable.wave)], ["ios_release_type", stable.iosReleaseType]]) {
    output(k, v);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === "plan") await plan(process.cwd());
    else if (command === "codeql") {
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
