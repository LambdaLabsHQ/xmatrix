#!/usr/bin/env node
/**
 * Single-VM Server Beta Push-to-Deploy orchestrator (Wave 4B).
 *
 * Replaces the 7-VM serial release train (`plan -> gates -> authorize ->
 * preflight -> verify-production-postgres -> hub/web -> deployment-receipt`)
 * for `beta` server releases (`hub`, `web`, or `hub,web`) while preserving
 * every security, semver, PG-expand, canary, secret-policy, and receipt
 * invariant:
 *   1. Fail-closed CI ledger verification (`node-checks`, + `hub-suite` for Hub)
 *      on the exact `main` Git tree.
 *   2. Atomic CAS semver beta tag (`xmatrix-vX.Y.Z-beta.N`) placed directly on
 *      the `main` commit SHA (no 10-file release commit).
 *   3. In-process parallel prep & staging (R2 prebuilt bundles + PG expand +
 *      0%-traffic Web staging) -> causal activation (Hub canary -> 100% live ->
 *      Hub compat smoke -> 1s Web REST activation) -> parallel R2 receipt &
 *      immutable GitHub Release publication.
 */

import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";
import { currentLedgerKey, HUB_SUITE_LEDGER_JOB, ledgerRef, remoteCommits } from "./ci-ledger.mjs";
import { createCloudflareWorkersApi, extractUploadedVersionId } from "./cloudflare-workers-api.mjs";
import { loadProfile, profileEnvironment, renderComponent, renderedConfigPath, resolveProfile } from "./deploy-config.mjs";
import { createHealthChecker, createWranglerRunner, DEFAULT_HOLD_SECONDS, deployWithCanary } from "./hub-canary-deploy.mjs";
import { buildProductionHubSecrets } from "./hub-production-secrets.mjs";
import { computeHubContentKey, restoreHubContentHandoff } from "./hub-release-handoff.mjs";
import { claimRelease } from "./release-claim.mjs";
import { nextBetaVersion } from "./release-train.mjs";
import { verifyProductionDeploymentReceipt } from "./verify-production-deployment-receipt.mjs";
import { computeWebContentKey, restoreWebContentHandoff } from "./web-release-handoff.mjs";
import { assertSecretPolicy, SECRET_POLICIES } from "./wrangler-secret-policy.mjs";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RELEASE_IDENTITY = ["-c", "user.name=xMatrix Release", "-c", "user.email=release@xmatrix.sh"];
export const SERVER_BETA_COMPONENTS = Object.freeze(["hub", "web"]);

/** Parses and canonicalizes `hub`, `web`, or `hub,web` (fail-closed on anything else). */
export function parseServerBetaScope(requested) {
  const raw = String(requested ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  if (raw.length === 0 || raw.some((item) => !SERVER_BETA_COMPONENTS.includes(item)) || new Set(raw).size !== raw.length) {
    throw new Error(`server beta components must be a unique subset of hub,web; got ${JSON.stringify(requested)}`);
  }
  return SERVER_BETA_COMPONENTS.filter((component) => raw.includes(component));
}

/** Exact CI ledger jobs required for a beta server deploy (mirrors `ci-areas.mjs` `releaseOutputs`). */
export function requiredLedgerJobsForScope(scope) {
  const normalized = Array.isArray(scope) ? parseServerBetaScope(scope.join(",")) : parseServerBetaScope(scope);
  return normalized.includes("hub") ? ["node-checks", HUB_SUITE_LEDGER_JOB] : ["node-checks"];
}

/** Fail-closed verification that every required CI ledger job passed for this exact Git tree. */
export function verifyCiLedgerForScope({
  scope,
  rev = "HEAD",
  cwd = REPOSITORY_ROOT,
  ledgerKeyImpl = currentLedgerKey,
  remoteCommitsImpl = remoteCommits,
}) {
  const jobs = requiredLedgerJobsForScope(scope);
  const treeKey = ledgerKeyImpl(rev, cwd);
  const refs = jobs.map((job) => ledgerRef(job, treeKey));
  const commits = remoteCommitsImpl(refs, { cwd });
  const missing = jobs.filter((job) => !commits.has(ledgerRef(job, treeKey)));
  if (missing.length > 0) {
    throw new Error(
      `CI ledger is missing required passing proof(s) for tree ${treeKey}: ${missing.join(", ")}. ` +
      "Wait for PR/main CI to record them before deploying.",
    );
  }
  return {
    treeKey,
    proofs: Object.fromEntries(jobs.map((job) => [job, commits.get(ledgerRef(job, treeKey))])),
  };
}

/** Fail-closed lookup of auxiliary `web-check` or full `web` ledger proof to skip redundant lint/tsc during inline Web builds. */
export function resolveInlineWebSkipChecks({
  treeKey,
  cwd = REPOSITORY_ROOT,
  remoteCommitsImpl = remoteCommits,
}) {
  if (!treeKey) return false;
  const refs = ["web-check", "web"].map((job) => ledgerRef(job, treeKey));
  try {
    const commits = remoteCommitsImpl(refs, { cwd });
    return refs.some((ref) => commits.has(ref));
  } catch {
    return false;
  }
}

/** Canonical build env for inline beta Web fallback (SSOT with `web-beta-prebuild.yml` so the compiler cache stays warm). */
export function inlineWebBuildEnv({ profile, env = process.env, skipWebChecks = false }) {
  return {
    ...env,
    ...profileEnvironment(profile, "web-beta"),
    NEXT_PUBLIC_SENTRY_DSN: env.SENTRY_DSN_WEB ?? "",
    XMATRIX_WEB_SOURCE_MAPS: env.SENTRY_AUTH_TOKEN ? "1" : "",
    XMATRIX_WEB_BUILD_SKIP_CHECKS: skipWebChecks ? "1" : "",
  };
}

/** Builds the canonical annotated tag body read by `scripts/release-train.mjs` (`tagRecord`). */
export function serverBetaTagMessage({ tag, scope, sha, runId }) {
  const scopeText = parseServerBetaScope(Array.isArray(scope) ? scope.join(",") : scope).join(",");
  return [
    `xMatrix production beta release ${tag}`,
    "",
    `scope: ${scopeText}`,
    `source: ${sha}`,
    "channel: beta",
    "workflow: deploy-server-beta.yml",
    `run: ${runId}`,
    "",
  ].join("\n");
}

/** Builds the canonical R2 deployment receipt validated by `verify-production-deployment-receipt.mjs`. */
export function buildServerBetaReceipt({
  tag,
  version,
  scope,
  deploySha,
  runId,
  runAttempt,
  serverUrl,
  repository,
  hubUrl,
  webUrl,
  recordedAt = new Date().toISOString(),
}) {
  const components = parseServerBetaScope(Array.isArray(scope) ? scope.join(",") : scope);
  return {
    schemaVersion: 1,
    scope: components.join(","),
    components,
    releaseTag: tag,
    version,
    channel: "beta",
    deploySha,
    ...(components.includes("hub") ? { hubUrl } : {}),
    ...(components.includes("web") ? { webUrl } : {}),
    runId: Number(runId),
    runAttempt: Number(runAttempt),
    runUrl: `${serverUrl}/${repository}/actions/runs/${runId}`,
    recordedAt,
  };
}

/**
 * Pure causal orchestrator for single-VM beta server deployment.
 * Guarantees:
 *   1. PG expand completes before Hub mutates any production traffic.
 *   2. Web staging (0% traffic) overlaps with PG expand and Hub canary.
 *   3. Hub reaches 100% live + verified before Web compatibility smoke & activation.
 *   4. Receipt & GitHub Release publish only after every selected surface is live.
 */
export async function orchestrateServerBetaDeploy({
  scope,
  prepareHub,
  prepareWeb,
  verifyPostgres,
  deployAndVerifyHub,
  stageWebInactive,
  verifyHubCompatForWeb,
  activateAndVerifyWeb,
  persistReceipt,
  publishGitHubRelease,
  log = (line) => console.log(line),
}) {
  const components = parseServerBetaScope(Array.isArray(scope) ? scope.join(",") : scope);
  const shipHub = components.includes("hub");
  const shipWeb = components.includes("web");
  const timings = {};

  const timed = async (name, fn) => {
    const start = Date.now();
    const result = await fn();
    timings[name] = Date.now() - start;
    log(`[server-beta] ${name} completed in ${(timings[name] / 1000).toFixed(1)}s`);
    return result;
  };

  // Run Hub lane (`prepare-hub` || `verify-postgres` -> `deploy-hub`) in
  // parallel with Web 0%-traffic staging (`prepare-web` -> `stage-web`), so
  // Web staging overlaps both PG expand and Hub canary without mutating live traffic.
  const hubLane = shipHub
    ? Promise.all([timed("prepare-hub", prepareHub), timed("verify-postgres", verifyPostgres)])
        .then(([hubPrep]) => timed("deploy-hub", () => deployAndVerifyHub(hubPrep)))
    : Promise.resolve(null);
  const webStageLane = shipWeb
    ? timed("prepare-web", prepareWeb).then((webPrep) => timed("stage-web", () => stageWebInactive(webPrep)))
    : Promise.resolve(null);
  const [hubResult, stagedWeb] = await Promise.all([hubLane, webStageLane]);

  // Phase 3: Web compatibility check & 1s REST activation (strictly after Hub is 100% live).
  let webResult = null;
  if (shipWeb) {
    await timed("hub-web-compat", verifyHubCompatForWeb);
    webResult = await timed("activate-web", () => activateAndVerifyWeb(stagedWeb));
  }

  // Phase 4: Parallel receipt persistence & immutable GitHub Release publication.
  await Promise.all([
    timed("persist-receipt", persistReceipt),
    timed("publish-release", publishGitHubRelease),
  ]);

  return { components, hubResult, webResult, timings };
}

function runAsync(command, args, { cwd = REPOSITORY_ROOT, env = process.env, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    if (capture) {
      child.stdout?.on("data", (chunk) => {
        const text = chunk.toString("utf8");
        stdout += text;
        process.stdout.write(text);
      });
      child.stderr?.on("data", (chunk) => {
        const text = chunk.toString("utf8");
        stderr += text;
        process.stderr.write(text);
      });
    }
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(Object.assign(new Error(`${command} ${args.slice(0, 3).join(" ")} exited with code ${code}`), { code, stdout, stderr }));
    });
  });
}

function downloadR2Bundle(prefix, directory) {
  return runAsync(process.execPath, [
    "scripts/r2-release-store.mjs", "download-latest-attempt",
    "--bucket", "xmatrix-release-assets",
    "--prefix", prefix,
    "--suffix", "bundle",
    "--attempt", "1",
    "--directory", directory,
    "--exclude-manifest",
  ]);
}

function gitAuthEnv(token) {
  if (!token) throw new Error("XMATRIX_RELEASE_GITHUB_TOKEN is required to claim and tag releases");
  const auth = Buffer.from(`x-access-token:${token}`).toString("base64");
  console.log(`::add-mask::${auth}`);
  return {
    ...process.env,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${auth}`,
  };
}

/**
 * Creates a detached sibling commit (`parent = sha`, identical tree) so the
 * immutable semver tag never sits on `main`'s ancestor chain (preserving
 * `check-release-order --merged-tags-only` on `main` at `1.0.0`) while
 * remaining a valid `release-commit.mjs` child of `sha`.
 */
export function createSiblingReleaseCommit({ root = REPOSITORY_ROOT, sha, tag, env = process.env }) {
  const tree = execFileSync("git", ["rev-parse", `${sha}^{tree}`], {
    cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  return execFileSync(
    "git",
    [...RELEASE_IDENTITY, "commit-tree", tree, "-p", sha, "-m", `release: ${tag}`],
    { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

/** Atomically claims the next monotonic semver beta tag on a sibling commit of `sha` via Git CAS. */
export async function claimAndTagServerBeta({
  root = REPOSITORY_ROOT,
  sha,
  scope,
  runId,
  token,
  repository = process.env.GITHUB_REPOSITORY,
  maxAttempts = 5,
}) {
  if (!/^[0-9a-f]{40}$/u.test(sha ?? "")) throw new Error("sha must be a 40-character Git commit SHA");
  const components = parseServerBetaScope(Array.isArray(scope) ? scope.join(",") : scope);
  const authEnv = gitAuthEnv(token);
  const mainVersion = JSON.parse(readFileSync(path.join(root, "version.json"), "utf8")).version;
  const readHolderRun = async (holder) => {
    const response = await fetch(`https://api.github.com/repos/${repository}/actions/runs/${holder}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    });
    return response.ok ? response.json() : null;
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const lsRaw = execFileSync("git", ["ls-remote", "origin", "refs/tags/*"], {
      cwd: root, env: authEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    const tagNames = lsRaw
      ? lsRaw.split("\n").map((line) => line.split(/\s+/u)[1]).filter((ref) => ref && !ref.endsWith("^{}"))
          .map((ref) => ref.slice("refs/tags/".length))
      : [];
    const version = nextBetaVersion({ tagNames, mainVersion });
    const tag = `xmatrix-v${version}`;
    const prevEnv = { ...process.env };
    Object.assign(process.env, authEnv);
    try {
      await claimRelease({ root, tag, runId, sha, readHolderRun });
      const tagCommitSha = createSiblingReleaseCommit({ root, sha, tag, env: authEnv });
      const message = serverBetaTagMessage({ tag, scope: components, sha, runId });
      execFileSync("git", [...RELEASE_IDENTITY, "tag", "--force", "--annotate", "--message", message, tag, tagCommitSha], {
        cwd: root, env: authEnv, stdio: ["ignore", "pipe", "pipe"],
      });
      execFileSync("git", ["push", "--no-verify", "origin", `refs/tags/${tag}:refs/tags/${tag}`], {
        cwd: root, env: authEnv, stdio: ["ignore", "pipe", "pipe"],
      });
      return { tag, version, scope: components, sha, tagCommitSha };
    } catch (error) {
      if (attempt === maxAttempts || !/Lost the race|held by running request|already exists/iu.test(error?.message ?? "")) {
        throw error;
      }
      console.log(`[server-beta] claim race on ${tag} (attempt ${attempt}/${maxAttempts}), retrying with next beta number`);
    } finally {
      for (const key of ["GIT_CONFIG_COUNT", "GIT_CONFIG_KEY_0", "GIT_CONFIG_VALUE_0"]) {
        if (prevEnv[key] === undefined) delete process.env[key];
        else process.env[key] = prevEnv[key];
      }
    }
  }
  throw new Error("Exhausted atomic beta version claim attempts");
}

async function fetchJsonWithRetry(url, check, { attempts = 20, delayMs = 1000, label = url } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (check(payload)) return payload;
      lastError = new Error(`unexpected response from ${label}: ${JSON.stringify(payload).slice(0, 200)}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw lastError ?? new Error(`Timed out verifying ${label}`);
}

/** Renders Hub and Beta Web configs from a resolved production profile with runtime release identity. */
export async function renderServerBetaConfigs({ scope, profile, deploySha, tag, version, env = process.env, write = true }) {
  const components = parseServerBetaScope(Array.isArray(scope) ? scope.join(",") : scope);
  let hubConfigPath = null;
  let hubConfigText = null;
  let webConfigPath = null;
  let webConfigText = null;
  if (components.includes("hub")) {
    hubConfigPath = renderedConfigPath("hub", profile);
    hubConfigText = await renderComponent("hub", profile, {
      ...env,
      XMATRIX_SENTRY_RELEASE: tag,
      XMATRIX_RELEASE_CHANNEL: "beta",
    });
    if (write) writeFileSync(hubConfigPath, hubConfigText);
  }
  if (components.includes("web")) {
    webConfigPath = renderedConfigPath("web-beta", profile);
    webConfigText = await renderComponent("web-beta", profile, {
      ...env,
      XMATRIX_DEPLOY_SHA: deploySha,
      XMATRIX_SENTRY_RELEASE: tag,
      XMATRIX_RELEASE_VERSION: version,
    });
    if (write) writeFileSync(webConfigPath, webConfigText);
  }
  return { hubConfigPath, hubConfigText, webConfigPath, webConfigText };
}

async function runDeployCli(argv) {
  const scope = parseServerBetaScope(argumentValue(argv, "--components", "hub,web"));
  const env = process.env;
  const hubSecretSource = env;
  const deploySha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPOSITORY_ROOT, encoding: "utf8" }).trim();
  const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: REPOSITORY_ROOT, encoding: "utf8" }).trim();
  if (dirty) throw new Error("Refusing to deploy from a dirty checkout");
  const runId = Number(env.GITHUB_RUN_ID);
  const runAttempt = Number(env.GITHUB_RUN_ATTEMPT || "1");
  const serverUrl = env.GITHUB_SERVER_URL || "https://github.com";
  const repository = env.GITHUB_REPOSITORY;
  const releaseToken = env.XMATRIX_RELEASE_GITHUB_TOKEN;
  const tempRoot = env.RUNNER_TEMP || os.tmpdir();

  // 1. Validate production profile and fail-closed CI ledger proof before claiming a tag.
  const profile = resolveProfile(await loadProfile("production"), env);
  const ledger = verifyCiLedgerForScope({ scope, rev: deploySha, cwd: REPOSITORY_ROOT });
  console.log(`[server-beta] CI ledger verified for tree ${ledger.treeKey}: ${JSON.stringify(ledger.proofs)}`);

  // 2. Atomically claim and push immutable semver beta tag on a 5ms sibling commit of main.
  const { tag, version, tagCommitSha } = await claimAndTagServerBeta({
    root: REPOSITORY_ROOT,
    sha: deploySha,
    scope,
    runId,
    token: releaseToken,
    repository,
  });
  console.log(`[server-beta] claimed and pushed immutable tag ${tag} -> ${tagCommitSha} (source ${deploySha})`);

  // 3. Render Hub and Beta Web configs with runtime release identity.
  const hubOrigin = profile.hub.origin;
  const authOrigin = profile.hub.auth?.origin ?? hubOrigin;
  const webOrigin = profile.web.beta.origin;
  const betaLegacyOrigins = (profile.web.beta.legacyOrigins ?? []).map((entry) => entry.origin);
  const webWorkerName = profile.web.beta.workerName;
  const { hubConfigPath, webConfigPath } = await renderServerBetaConfigs({
    scope, profile, deploySha, tag, version, env,
  });

  const hubBundleDir = path.join(tempRoot, "server-beta-hub-bundle");
  const hubHandoffDir = path.join(tempRoot, "server-beta-hub-handoff");
  const webHandoffDir = path.join(tempRoot, "server-beta-web-handoff");

  const result = await orchestrateServerBetaDeploy({
    scope,
    async prepareHub() {
      const contentKey = computeHubContentKey({
        rev: "HEAD",
        cwd: REPOSITORY_ROOT,
        env: {
          SENTRY_DSN_HUB: env.SENTRY_DSN_HUB ?? "",
          XMATRIX_HUB_SOURCE_MAPS: env.SENTRY_AUTH_TOKEN && env.SENTRY_DSN_HUB ? "1" : "",
        },
      });
      rmSync(hubHandoffDir, { recursive: true, force: true });
      rmSync(hubBundleDir, { recursive: true, force: true });
      try {
        await downloadR2Bundle(`handoffs/hub-content/${contentKey}`, hubHandoffDir);
        await restoreHubContentHandoff(hubHandoffDir, hubBundleDir, contentKey);
        rmSync(hubHandoffDir, { recursive: true, force: true });
        console.log(`[server-beta] reusing verified prebuilt Hub bundle (${contentKey})`);
        return { prebuiltHit: true, contentKey };
      } catch {
        rmSync(hubHandoffDir, { recursive: true, force: true });
        rmSync(hubBundleDir, { recursive: true, force: true });
        console.log(`[server-beta] prebuilt Hub miss (${contentKey}); installing & building workspace deps inline`);
        await runAsync("pnpm", ["install", "--frozen-lockfile", "--prefer-offline", "--filter", "@xmatrix/hub..."]);
        if (!existsSync(path.join(REPOSITORY_ROOT, "packages/protocol/dist/index.js"))) {
          await runAsync("pnpm", ["--filter", "@xmatrix/hub^...", "run", "build"]);
        }
        return { prebuiltHit: false, contentKey };
      }
    },

    async verifyPostgres() {
      const primary = env.POSTGRES_MIGRATION_DATABASE_URL ?? "";
      const shard1 = env.POSTGRES_SHARD_1_MIGRATION_DATABASE_URL ?? "";
      if (!primary || !shard1) throw new Error("Missing isolated production PostgreSQL migration URLs");
      if (primary === shard1) throw new Error("Production PostgreSQL shard credentials must be isolated");
      await runAsync(process.execPath, [
        "scripts/production-readiness.mjs",
        `--revision=${deploySha}`,
        `--out-dir=${tempRoot}`,
      ], {
        cwd: path.join(REPOSITORY_ROOT, "packages/db"),
        env: {
          ...env,
          PRIMARY_DATABASE_URL: primary,
          SHARD_1_DATABASE_URL: shard1,
          POSTGRES_FLEET_SHARD_IDS: "shard-0,shard-1",
          POSTGRES_CAPACITY_CLASS: "shared-single-node-v1",
        },
      });
      await runAsync(process.execPath, [
        "scripts/production-postgres-config-policy.mjs",
        "verify-config",
        hubConfigPath,
      ]);
    },

    async deployAndVerifyHub(hubPrep) {
      await runAsync(process.execPath, ["scripts/hub-deploy-source-guard.mjs", "source", "--expected-sha", deploySha]);
      const secrets = buildProductionHubSecrets(hubSecretSource, REPOSITORY_ROOT);
      const expectedSecretNames = Object.keys(secrets);
      const secretsFile = path.join(tempRoot, "server-beta-hub-secrets.json");
      writeFileSync(secretsFile, JSON.stringify(secrets), { mode: 0o600 });
      chmodSync(secretsFile, 0o600);
      const defines = [];
      if (env.SENTRY_DSN_HUB) {
        if (!/^https:\/\/[a-f0-9]+@[a-z0-9.-]+\/[0-9]+$/u.test(env.SENTRY_DSN_HUB)) {
          throw new Error("Invalid production Sentry DSN");
        }
        defines.push(`XMATRIX_SENTRY_DSN:"${env.SENTRY_DSN_HUB}"`, `XMATRIX_SENTRY_RELEASE:"${tag}"`);
      }
      const hubApi = createCloudflareWorkersApi({ workerName: profile.hub.workerName });
      try {
        await deployWithCanary({
          run: createWranglerRunner({ cwd: path.join(REPOSITORY_ROOT, "packages/hub") }),
          api: hubApi,
          health: createHealthChecker({ url: `${hubOrigin}/` }),
          sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          workerName: profile.hub.workerName,
          tag: deploySha,
          config: hubConfigPath,
          secretsFile,
          outdir: hubBundleDir,
          prebuiltBundleDir: hubPrep.prebuiltHit ? hubBundleDir : null,
          url: `${hubOrigin}/`,
          defines,
          expectedSecretNames,
          holdMs: Number(env.XMATRIX_HUB_CANARY_HOLD_SECONDS || DEFAULT_HOLD_SECONDS) * 1000,
        });
      } finally {
        rmSync(secretsFile, { force: true });
      }
      // `deployWithCanary` already verified 100% live Hub health for `deploySha`;
      // verify live secret policy, MCP edge policy, and HTTPS redirect in parallel.
      await Promise.all([
        (async () => {
          const liveSecrets = await hubApi.listSecrets();
          const liveNames = liveSecrets.map((entry) => entry.name);
          assertSecretPolicy(liveNames, SECRET_POLICIES["production-hub"]);
          assertSecretPolicy(liveNames, { required: expectedSecretNames });
          if (secrets.STRIPE_SECRET_KEY) assertSecretPolicy(liveNames, SECRET_POLICIES["production-hub-billing"]);
        })(),
        runAsync(process.execPath, ["scripts/mcp-edge-policy.mjs"], {
          env: {
            ...env,
            XMATRIX_HUB_ORIGIN: hubOrigin,
            XMATRIX_APP_ORIGIN: profile.web.origin,
            XMATRIX_LEGACY_ORIGINS: (profile.web.legacyOrigins ?? []).map((entry) => entry.origin).join(","),
          },
        }),
        runAsync(process.execPath, [
          "scripts/https-postdeploy-smoke.mjs",
          hubOrigin,
          ...(authOrigin !== hubOrigin ? [authOrigin] : []),
        ]),
      ]);
      rmSync(hubBundleDir, { recursive: true, force: true });
      return { workerName: profile.hub.workerName, prebuiltHit: hubPrep.prebuiltHit };
    },

    async prepareWeb() {
      const contentKey = computeWebContentKey({
        rev: "HEAD",
        channel: "beta",
        cwd: REPOSITORY_ROOT,
        env: {
          NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED: env.NEXT_PUBLIC_BETTER_AUTH_GOOGLE_ENABLED ?? "",
          NEXT_PUBLIC_SENTRY_DSN: env.SENTRY_DSN_WEB ?? "",
          XMATRIX_WEB_SOURCE_MAPS: env.SENTRY_AUTH_TOKEN ? "1" : "",
        },
      });
      rmSync(webHandoffDir, { recursive: true, force: true });
      rmSync(path.join(REPOSITORY_ROOT, "apps/web/dist/worker"), { recursive: true, force: true });
      const precheckedHandoffDir = env.XMATRIX_SERVER_BETA_WEB_HANDOFF_DIR || "";
      if (precheckedHandoffDir && existsSync(precheckedHandoffDir)) {
        try {
          await restoreWebContentHandoff(precheckedHandoffDir, path.join(REPOSITORY_ROOT, "apps/web"), "beta", contentKey);
          rmSync(precheckedHandoffDir, { recursive: true, force: true });
          console.log(`[server-beta] reusing pre-fetched verified beta Web bundle (${contentKey})`);
          return { prebuiltHit: true, contentKey };
        } catch {
          rmSync(precheckedHandoffDir, { recursive: true, force: true });
          rmSync(path.join(REPOSITORY_ROOT, "apps/web/dist/worker"), { recursive: true, force: true });
        }
      }
      try {
        await downloadR2Bundle(`handoffs/web-content/beta/${contentKey}`, webHandoffDir);
        await restoreWebContentHandoff(webHandoffDir, path.join(REPOSITORY_ROOT, "apps/web"), "beta", contentKey);
        rmSync(webHandoffDir, { recursive: true, force: true });
        console.log(`[server-beta] reusing verified prebuilt beta Web bundle (${contentKey})`);
        return { prebuiltHit: true, contentKey };
      } catch {
        rmSync(webHandoffDir, { recursive: true, force: true });
        const skipWebChecks = resolveInlineWebSkipChecks({ treeKey: ledger.treeKey, cwd: REPOSITORY_ROOT });
        console.log(
          `[server-beta] prebuilt beta Web miss (${contentKey}); building inline ` +
          `(skipChecks=${skipWebChecks}, cacheDir=${env.XMATRIX_WEB_COMPILER_CACHE_DIR || "(default)"})`,
        );
        await runAsync("pnpm", ["install", "--frozen-lockfile", "--prefer-offline", "--filter", "@xmatrix/web..."], {
          env: { ...env, ELECTRON_SKIP_BINARY_DOWNLOAD: "1" },
        });
        await runAsync(process.execPath, [
          "scripts/web-build-cache.mjs", "--", "pnpm", "--filter", "@xmatrix/web", "build:cloudflare",
        ], {
          env: inlineWebBuildEnv({ profile, env, skipWebChecks }),
        });
        await runAsync(process.execPath, ["scripts/upload-browser-maps.mjs", tag], {
          cwd: path.join(REPOSITORY_ROOT, "apps/web"), env,
        });
        return { prebuiltHit: false, contentKey };
      }
    },

    async stageWebInactive() {
      if (!releaseToken) throw new Error("Missing production GitHub release token for Web");
      const secretsFile = path.join(tempRoot, "server-beta-web-secrets.json");
      writeFileSync(secretsFile, JSON.stringify({ GITHUB_TOKEN: releaseToken }), { mode: 0o600 });
      chmodSync(secretsFile, 0o600);
      try {
        const upload = await runAsync("pnpm", [
          "exec", "wrangler", "versions", "upload",
          "--config", webConfigPath,
          "--secrets-file", secretsFile,
          "--tag", deploySha,
        ], { cwd: path.join(REPOSITORY_ROOT, "apps/web"), capture: true });
        const versionId = extractUploadedVersionId(upload.stdout);
        console.log(`[server-beta] staged inactive beta Web version ${versionId ?? "(none)"}`);
        return { versionId };
      } catch (error) {
        console.log(`::warning::Staged beta Web upload did not complete (${error.message}); will run wrangler deploy after Hub`);
        return { versionId: null };
      } finally {
        rmSync(secretsFile, { force: true });
      }
    },

    async verifyHubCompatForWeb() {
      await runAsync(process.execPath, [
        "scripts/hub-postdeploy-smoke.mjs",
        "--url", `${hubOrigin}/`,
        "--attempts", "12",
        "--delay-ms", "1500",
        "--web-version", version,
      ]);
    },

    async activateAndVerifyWeb(staged) {
      const webApi = createCloudflareWorkersApi({ workerName: webWorkerName });
      let activated = false;
      if (staged?.versionId && webApi) {
        try {
          await webApi.createDeployment({
            versions: [{ versionId: staged.versionId, percentage: 100 }],
            message: `xMatrix Web ${tag} (${deploySha})`,
          });
          activated = true;
          console.log(`[server-beta] activated staged beta Web version ${staged.versionId} at 100%`);
        } catch (error) {
          console.log(`::warning::Direct REST activation of beta Web failed (${error.message}); falling back to wrangler deploy`);
        }
      }
      if (!activated) {
        const secretsFile = path.join(tempRoot, "server-beta-web-deploy-secrets.json");
        writeFileSync(secretsFile, JSON.stringify({ GITHUB_TOKEN: releaseToken }), { mode: 0o600 });
        chmodSync(secretsFile, 0o600);
        try {
          await runAsync("pnpm", [
            "exec", "wrangler", "deploy",
            "--config", webConfigPath,
            "--secrets-file", secretsFile,
          ], { cwd: path.join(REPOSITORY_ROOT, "apps/web") });
        } finally {
          rmSync(secretsFile, { force: true });
        }
      }
      // Verify Web secret policy, live build identity, login preflight, and HTTPS.
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        try {
          const secrets = await webApi.listSecrets();
          assertSecretPolicy(secrets.map((entry) => entry.name), SECRET_POLICIES.web);
          break;
        } catch (error) {
          if (attempt === 5) throw error;
          await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
        }
      }
      await Promise.all([
        fetchJsonWithRetry(`${webOrigin}/api/web-build`, (payload) => payload?.buildId === deploySha, {
          attempts: 20, delayMs: 1000, label: `${webOrigin}/api/web-build`,
        }),
        fetch(`${authOrigin}/api/auth/get-session`, { signal: AbortSignal.timeout(15_000) }).then((res) => {
          if (!res.ok) throw new Error(`Login preflight failed with HTTP ${res.status}`);
        }),
        runAsync(process.execPath, [
          "scripts/https-postdeploy-smoke.mjs",
          webOrigin,
          ...betaLegacyOrigins,
          ...(authOrigin !== hubOrigin ? [authOrigin] : []),
          hubOrigin,
        ]),
      ]);
      return { workerName: webWorkerName, versionId: staged?.versionId ?? null };
    },

    async persistReceipt() {
      const receipt = buildServerBetaReceipt({
        tag, version, scope, deploySha, runId, runAttempt, serverUrl, repository, hubUrl: hubOrigin, webUrl: webOrigin,
      });
      verifyProductionDeploymentReceipt(receipt, {
        scope: scope.join(","), sha: deploySha, tag, runId, runAttempt,
      });
      const receiptDir = path.join(tempRoot, "server-beta-deployment-receipt");
      rmSync(receiptDir, { recursive: true, force: true });
      mkdirSync(receiptDir, { recursive: true });
      writeFileSync(path.join(receiptDir, "production-deployment-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
      await runAsync(process.execPath, [
        "scripts/r2-release-store.mjs", "upload-directory",
        "--bucket", "xmatrix-release-receipts",
        "--prefix", `production/${tag}/deployment`,
        "--directory", receiptDir,
      ], {
        env: {
          ...env,
          XMATRIX_RELEASE_TAG: tag,
          XMATRIX_RELEASE_COMPONENT: "production-deployment-receipt",
          XMATRIX_RELEASE_SHA: deploySha,
        },
      });
    },

    async publishGitHubRelease() {
      const scopeText = scope.join(",");
      await runAsync(process.execPath, ["scripts/release-notes.mjs"], {
        env: {
          ...env,
          GITHUB_SHA: tagCommitSha,
          GITHUB_TOKEN: releaseToken || env.GITHUB_TOKEN,
          RELEASE_TAG: tag,
          RELEASE_TITLE: `xMatrix v${version}`,
          RELEASE_NOTES: [
            `Production beta ${scopeText} release completed from \`${deploySha}\` via single-VM fast path.`,
            "",
            `- Scope: \`${scopeText}\``,
            `- Deployment receipt: R2 \`xmatrix-release-receipts/production/${tag}/deployment\``,
            `- Authoritative run: \`${serverUrl}/${repository}/actions/runs/${runId}\``,
          ].join("\n"),
          RELEASE_DRAFT: "false",
          RELEASE_PRERELEASE: "true",
          RELEASE_FORCE_TAG: "false",
          RELEASE_ALLOW_EMPTY_ASSETS: "true",
          RELEASE_KEEP_STALE_ASSETS: "true",
          RELEASE_IMMUTABLE_VERSION: "true",
          RELEASE_TRANSACTION_ID: `${runId}:${runAttempt}`,
        },
      });
    },
  });

  if (env.GITHUB_STEP_SUMMARY) {
    const rows = Object.entries(result.timings).map(([phase, ms]) => `| ${phase} | ${(ms / 1000).toFixed(1)}s |`);
    writeFileSync(
      env.GITHUB_STEP_SUMMARY,
      `### Server Beta Deploy: \`${tag}\`\n\n- **Commit**: \`${deploySha}\`\n- **Scope**: \`${scope.join(",")}\`\n\n| Phase | Duration |\n| --- | --- |\n${rows.join("\n")}\n`,
      { flag: "a" },
    );
  }
}

runCliMain(import.meta.url, async (argv = process.argv.slice(2)) => {
  const [command, ...rest] = argv;
  if (command !== "deploy") {
    throw new Error("Usage: node scripts/server-beta-deploy.mjs deploy --components <hub|web|hub,web>");
  }
  await runDeployCli(rest);
});
