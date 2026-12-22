import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parse as parseYaml } from "yaml";

import {
  buildServerBetaReceipt,
  createSiblingReleaseCommit,
  inlineWebBuildEnv,
  orchestrateServerBetaDeploy,
  parseServerBetaScope,
  renderServerBetaConfigs,
  requiredLedgerJobsForScope,
  resolveInlineWebSkipChecks,
  serverBetaTagMessage,
  verifyCiLedgerForScope,
} from "./server-beta-deploy.mjs";
import { loadProfile, profileEnvironment, resolveProfile } from "./deploy-config.mjs";
import { releaseCommitProblemAt } from "./release-commit.mjs";
import { listReleaseTags } from "./release-version-order.mjs";
import { verifyProductionDeploymentReceipt } from "./verify-production-deployment-receipt.mjs";

const SHA = "c".repeat(40);
const TREE = "d".repeat(40);

test("parseServerBetaScope canonicalizes server components and rejects non-server or invalid inputs", () => {
  assert.deepEqual(parseServerBetaScope("hub"), ["hub"]);
  assert.deepEqual(parseServerBetaScope("web"), ["web"]);
  assert.deepEqual(parseServerBetaScope("hub,web"), ["hub", "web"]);
  assert.deepEqual(parseServerBetaScope("web,hub"), ["hub", "web"]);
  for (const bad of ["", "cli", "all", "hub,hub", "hub,cli", "desktop"]) {
    assert.throws(() => parseServerBetaScope(bad), /unique subset of hub,web/u);
  }
});

test("requiredLedgerJobsForScope enforces node-checks for all scopes and hub-suite whenever Hub ships", () => {
  assert.deepEqual(requiredLedgerJobsForScope(["web"]), ["node-checks"]);
  assert.deepEqual(requiredLedgerJobsForScope(["hub"]), ["node-checks", "hub-suite"]);
  assert.deepEqual(requiredLedgerJobsForScope(["hub", "web"]), ["node-checks", "hub-suite"]);
});

test("verifyCiLedgerForScope fails closed when any required ledger proof is missing", () => {
  const ok = verifyCiLedgerForScope({
    scope: ["hub", "web"],
    ledgerKeyImpl: () => TREE,
    remoteCommitsImpl: () => new Map([
      [`refs/ci-ledger/node-checks/${TREE}`, SHA],
      [`refs/ci-ledger/hub-suite/${TREE}`, SHA],
    ]),
  });
  assert.equal(ok.treeKey, TREE);
  assert.deepEqual(ok.proofs, { "node-checks": SHA, "hub-suite": SHA });

  assert.throws(
    () => verifyCiLedgerForScope({
      scope: ["hub", "web"],
      ledgerKeyImpl: () => TREE,
      remoteCommitsImpl: () => new Map([[`refs/ci-ledger/node-checks/${TREE}`, SHA]]),
    }),
    /missing required passing proof\(s\).*hub-suite/u,
  );
});

test("serverBetaTagMessage and buildServerBetaReceipt satisfy release-train and R2 receipt contracts", () => {
  const msg = serverBetaTagMessage({ tag: "xmatrix-v4.16.1-beta.422", scope: ["hub", "web"], sha: SHA, runId: 999, requestRef: "refs/heads/beta" });
  assert.match(msg, /^scope: hub,web$/mu);
  assert.match(msg, new RegExp(`^source: ${SHA}$`, "mu"));
  assert.match(msg, /^channel: beta$/mu);
  assert.match(msg, /^request_ref: refs\/heads\/beta$/mu);
  assert.match(msg, /^workflow: deploy-server-beta\.yml$/mu);
  assert.match(msg, /^run: 999$/mu);

  const receipt = buildServerBetaReceipt({
    tag: "xmatrix-v4.16.1-beta.422",
    version: "4.16.1-beta.422",
    scope: ["hub", "web"],
    deploySha: SHA,
    runId: 51175025886,
    runAttempt: 1,
    serverUrl: "https://github.com",
    repository: "LambdaLabsHQ/xmatrix",
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    webUrl: "https://beta.xmatrix.sh",
  });
  const verified = verifyProductionDeploymentReceipt(receipt, {
    scope: "hub,web",
    sha: SHA,
    tag: "xmatrix-v4.16.1-beta.422",
    runId: 51175025886,
    runAttempt: 1,
  });
  assert.equal(verified.runUrl, "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/51175025886");
  assert.equal(verified.releaseTag, "xmatrix-v4.16.1-beta.422");
});

test("orchestrateServerBetaDeploy enforces strict causal ordering: PG -> Hub -> compat -> Web -> receipt", async () => {
  const events = [];
  const step = (name, delayMs = 0) => async () => {
    events.push(`start:${name}`);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    events.push(`end:${name}`);
    return name;
  };

  await orchestrateServerBetaDeploy({
    scope: ["hub", "web"],
    prepareHub: step("prepareHub", 5),
    verifyPostgres: step("verifyPostgres", 15),
    prepareWeb: step("prepareWeb", 5),
    deployAndVerifyHub: step("deployHub", 20),
    stageWebInactive: step("stageWeb", 10),
    verifyHubCompatForWeb: step("compat"),
    activateAndVerifyWeb: step("activateWeb"),
    persistReceipt: step("receipt"),
    publishGitHubRelease: step("release"),
    log: () => {},
  });

  const idx = (label) => events.indexOf(label);
  assert.ok(idx("end:verifyPostgres") < idx("start:deployHub"), "PG expand must finish before Hub deploy");
  assert.ok(idx("end:prepareHub") < idx("start:deployHub"), "Hub bundle prep must finish before Hub deploy");
  assert.ok(idx("end:deployHub") < idx("start:compat"), "Hub must be live before Web compatibility check");
  assert.ok(idx("end:stageWeb") < idx("start:activateWeb"), "Web must finish staging before activation");
  assert.ok(idx("end:compat") < idx("start:activateWeb"), "Compat check must finish before Web activation");
  assert.ok(idx("end:activateWeb") < idx("start:receipt"), "Receipt must wait for Web activation");
  assert.ok(idx("end:activateWeb") < idx("start:release"), "Release must wait for Web activation");
});

test("orchestrateServerBetaDeploy halts before Web activation and receipts if PG or Hub fails", async () => {
  const ran = [];
  await assert.rejects(
    () => orchestrateServerBetaDeploy({
      scope: ["hub", "web"],
      prepareHub: async () => { ran.push("prepareHub"); },
      verifyPostgres: async () => { ran.push("verifyPostgres"); throw new Error("pg expand failed"); },
      prepareWeb: async () => { ran.push("prepareWeb"); },
      deployAndVerifyHub: async () => { ran.push("deployHub"); },
      stageWebInactive: async () => { ran.push("stageWeb"); },
      verifyHubCompatForWeb: async () => { ran.push("compat"); },
      activateAndVerifyWeb: async () => { ran.push("activateWeb"); },
      persistReceipt: async () => { ran.push("receipt"); },
      publishGitHubRelease: async () => { ran.push("release"); },
      log: () => {},
    }),
    /pg expand failed/u,
  );
  assert.equal(ran.includes("deployHub"), false);
  assert.equal(ran.includes("activateWeb"), false);
  assert.equal(ran.includes("receipt"), false);
  assert.equal(ran.includes("release"), false);
});

test("renderServerBetaConfigs resolves async production profile and stamps beta release metadata", async () => {
  const env = {
    CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    XMATRIX_HYPERDRIVE_ID: "fedcba9876543210fedcba9876543210",
    XMATRIX_HYPERDRIVE_SHARD_1_ID: "0123456789abcdef0123456789abcdef",
    XMATRIX_PLATFORM_ADMIN_EMAILS: "admin@xmatrix.sh",
    XMATRIX_PLATFORM_ADMIN_SPACE_ID: "space-admin",
    XMATRIX_RUNTIME_LOCATION_HINT: "apac",
  };
  const profile = resolveProfile(await loadProfile("production"), env);
  const rendered = await renderServerBetaConfigs({
    scope: ["hub", "web"],
    profile,
    deploySha: SHA,
    tag: "xmatrix-v4.16.1-beta.434",
    version: "4.16.1-beta.434",
    env,
    write: false,
  });
  assert.match(rendered.hubConfigText, /XMATRIX_SENTRY_RELEASE = "xmatrix-v4\.16\.1-beta\.434"/u);
  assert.match(rendered.hubConfigText, /XMATRIX_RELEASE_CHANNEL = "beta"/u);
  const webJson = JSON.parse(rendered.webConfigText);
  assert.equal(webJson.vars.XMATRIX_WEB_BUILD_ID, SHA);
  assert.equal(webJson.vars.XMATRIX_SENTRY_RELEASE, "xmatrix-v4.16.1-beta.434");
  assert.equal(webJson.vars.XMATRIX_RELEASE_VERSION, "4.16.1-beta.434");

  const inlineEnv = inlineWebBuildEnv({
    profile,
    env: { ...env, SENTRY_DSN_WEB: "https://dsn.example/1", SENTRY_AUTH_TOKEN: "tok" },
    skipWebChecks: true,
  });
  const canonical = profileEnvironment(profile, "web-beta");
  for (const [key, value] of Object.entries(canonical)) {
    assert.equal(inlineEnv[key], value, `inline Web build must match web-beta-prebuild SSOT for ${key}`);
  }
  assert.equal(inlineEnv.NEXT_PUBLIC_SITE_URL, "https://beta.xmatrix.page");
  assert.equal(inlineEnv.NEXT_PUBLIC_SHARE_SITE_URL, "https://xmatrix.page");
  assert.equal(inlineEnv.NEXT_PUBLIC_AUTH_BASE_URL, "https://auth.xmatrix.page");
  assert.equal(inlineEnv.NEXT_PUBLIC_SENTRY_DSN, "https://dsn.example/1");
  assert.equal(inlineEnv.XMATRIX_WEB_SOURCE_MAPS, "1");
  assert.equal(inlineEnv.XMATRIX_WEB_BUILD_SKIP_CHECKS, "1");
});

test("createSiblingReleaseCommit keeps beta tags off main's merged history and passes release-commit check", () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "xmatrix-sibling-tag-"));
  try {
    const git = (args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
    git(["init", "-q"]);
    git(["config", "user.email", "beta@xmatrix.sh"]);
    git(["config", "user.name", "Beta"]);
    writeFileSync(path.join(repo, "version.json"), '{"version":"1.0.0"}\n');
    git(["add", "."]);
    git(["commit", "-q", "-m", "main"]);
    const mainSha = git(["rev-parse", "HEAD"]);

    const tagCommitSha = createSiblingReleaseCommit({ root: repo, sha: mainSha, tag: "xmatrix-v4.16.1-beta.434" });
    assert.notEqual(tagCommitSha, mainSha);
    git(["tag", "-a", "xmatrix-v4.16.1-beta.434", "-m", "beta", tagCommitSha]);

    assert.equal(releaseCommitProblemAt(repo, tagCommitSha, mainSha), null);
    assert.deepEqual(listReleaseTags(repo, { mergedOnly: true }), []);
    assert.deepEqual(listReleaseTags(repo, { mergedOnly: false }), ["xmatrix-v4.16.1-beta.434"]);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("resolveInlineWebSkipChecks enables skipping Next lint/tsc only when web-check or web ledger proof exists", () => {
  assert.equal(
    resolveInlineWebSkipChecks({
      treeKey: TREE,
      remoteCommitsImpl: () => new Map([[`refs/ci-ledger/web-check/${TREE}`, SHA]]),
    }),
    true,
  );
  assert.equal(
    resolveInlineWebSkipChecks({
      treeKey: TREE,
      remoteCommitsImpl: () => new Map([[`refs/ci-ledger/web/${TREE}`, SHA]]),
    }),
    true,
  );
  assert.equal(
    resolveInlineWebSkipChecks({
      treeKey: TREE,
      remoteCommitsImpl: () => new Map(),
    }),
    false,
  );
  assert.equal(
    resolveInlineWebSkipChecks({
      treeKey: TREE,
      remoteCommitsImpl: () => { throw new Error("network"); },
    }),
    false,
  );
});

test("deploy-server-beta.yml and server-release.yml never dump toJSON(secrets) and share explicit Hub secrets", () => {
  const betaRaw = readFileSync(new URL("../.github/workflows/deploy-server-beta.yml", import.meta.url), "utf8");
  const serverRaw = readFileSync(new URL("../.github/workflows/server-release.yml", import.meta.url), "utf8");
  assert.doesNotMatch(betaRaw, /toJSON\(\s*secrets\s*\)/iu);
  assert.doesNotMatch(serverRaw, /toJSON\(\s*secrets\s*\)/iu);

  const server = parseYaml(serverRaw);
  const hubDeployEnv = server.jobs.hub.steps.find((s) => s.name === "Deploy tagged Hub to production")?.env;
  const betaStepEnv = server.jobs["server-beta"].steps.find((s) => s.run?.includes("scripts/server-beta-deploy.mjs"))?.env;
  assert.ok(hubDeployEnv && betaStepEnv, "both Hub deploy steps must declare explicit secret maps");
  assert.deepEqual(Object.keys(betaStepEnv).sort(), Object.keys(hubDeployEnv).sort());

  const precheckStep = server.jobs["server-beta"].steps.find((s) => s.id === "web-prebuild");
  const cacheRestoreStep = server.jobs["server-beta"].steps.find((s) => s.uses === "actions/cache/restore@v6");
  assert.ok(precheckStep, "server-beta must precheck R2 Web handoff before restoring Next cache");
  assert.ok(cacheRestoreStep, "server-beta must restore production Next cache on R2 prebuild miss");
  assert.match(cacheRestoreStep.if ?? "", /steps\.web-prebuild\.outputs\.hit != 'true'/u);
  assert.equal(cacheRestoreStep.with?.path, "~/.cache/xmatrix/web-compiler-cache/prod");
});
