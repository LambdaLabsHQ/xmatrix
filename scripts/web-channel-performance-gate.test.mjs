import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "yaml";

const root = new URL("../", import.meta.url);
const readText = (file) => readFileSync(new URL(file, root), "utf8");
const readYaml = (file) => parse(readText(file));

const action = readYaml(".github/actions/web-channel-performance-gate/action.yml");
const serverRelease = readYaml(".github/workflows/server-release.yml");
const releaseRequest = readYaml(".github/workflows/production-release-request.yml");
const ciScript = readText("scripts/ci.mjs");

function evaluateExpr(expression, context) {
  return new Function(
    "github",
    "inputs",
    "needs",
    "always",
    "cancelled",
    "contains",
    "format",
    `return (${expression});`,
  )(
    context.github,
    context.inputs,
    context.needs,
    () => true,
    () => Boolean(context.cancelled),
    (value, part) => String(value).includes(String(part)),
    (template, ...args) => template.replace(/\{(\d+)\}/gu, (_, i) => String(args[Number(i)])),
  );
}

test("web-channel-performance-gate reuses only web-channel-perf or full web ledger proofs, never PR-only checks", () => {
  const steps = action.runs.steps;
  const ledgerStep = steps.find((step) => step.id === "ledger");
  assert.ok(ledgerStep, "gate action must check the CI ledger before installing/building");
  assert.equal(ledgerStep.run.trim(), "node scripts/ci-ledger.mjs lookup-any web-channel-perf web");
  for (const prOnly of ["node-checks", "web-check", "web-unit", "web-build", "hub-suite"]) {
    assert.equal(ledgerStep.run.includes(prOnly), false, `PR-only ledger entry ${prOnly} must not bypass beta Web performance gate`);
  }

  const runStep = steps.find((step) => step.name === "Run channel loading visibility baseline");
  assert.ok(runStep, "gate action must run the channel loading visibility baseline");
  assert.equal(runStep.env?.XMATRIX_PLAYWRIGHT_SHARD, "channel-visible");
  assert.equal(runStep.run.trim(), "node scripts/ci.mjs web-browser");
  assert.match(runStep.if ?? "", /steps\.ledger\.outputs\.hit != 'true'/u);
});

test("scripts/ci.mjs channel-visible shard runs only channel-visible-performance.spec.ts on isolated performance project", () => {
  assert.match(
    ciScript,
    /if \(shard === "channel-visible"\)\s*\{[\s\S]*?"--project=performance"[\s\S]*?"--no-deps"[\s\S]*?"e2e\/channel-visible-performance\.spec\.ts"/u,
  );
  // Any non-empty shard that does not start with `1/` installs Chromium only (no WebKit).
  assert.match(
    ciScript,
    /const mobileInputMatrix = !process\.env\.XMATRIX_PLAYWRIGHT_SHARD\s*\|\|\s*process\.env\.XMATRIX_PLAYWRIGHT_SHARD\.startsWith\("1\/"\);/u,
  );
});

test("deploy-server-beta fast path blocks beta Web deployment unless channel loading baseline succeeds", () => {
  const gateJob = serverRelease.jobs.server_beta_web_performance;
  const deployJob = serverRelease.jobs["server-beta"];
  assert.ok(gateJob, "server-release.yml must declare server_beta_web_performance");
  assert.equal(
    gateJob.steps.some((step) => step.uses === "./.github/actions/web-channel-performance-gate"),
    true,
  );
  assert.equal(gateJob.environment, undefined, "performance gate job must not require production secrets");
  assert.ok(deployJob.needs.includes("server_beta_web_performance"));

  const github = { ref: "refs/heads/beta", event: { repository: { default_branch: "beta" } } };
  for (const scope of ["web", "hub,web"]) {
    const base = { github, inputs: { target: "server-beta", release_scope: scope }, needs: { server_beta_web_performance: { result: "success" } } };
    assert.equal(evaluateExpr(gateJob.if, base), true, `${scope}: gate must run`);
    assert.equal(evaluateExpr(deployJob.if, base), true, `${scope}: deploy runs after gate succeeds`);
    for (const bad of ["failure", "cancelled", "skipped"]) {
      assert.equal(
        evaluateExpr(deployJob.if, { ...base, needs: { server_beta_web_performance: { result: bad } } }),
        false,
        `${scope}: deploy must block when gate is ${bad}`,
      );
    }
  }

  // Hub-only beta skips the Web performance gate and deploys directly.
  const hubOnly = {
    github,
    inputs: { target: "server-beta", release_scope: "hub" },
    needs: { server_beta_web_performance: { result: "skipped" } },
  };
  assert.equal(evaluateExpr(gateJob.if, hubOnly), false);
  assert.equal(evaluateExpr(deployJob.if, hubOnly), true);
  assert.equal(evaluateExpr(deployJob.if, { ...hubOnly, cancelled: true }), false);

  // Non-server-beta targets skip both jobs.
  for (const target of ["hub", "web", "web-build", "web-prebuild"]) {
    const other = { github, inputs: { target, release_scope: "web" }, needs: { server_beta_web_performance: { result: "skipped" } } };
    assert.equal(evaluateExpr(gateJob.if, other), false, target);
    assert.equal(evaluateExpr(deployJob.if, other), false, target);
  }
});

test("beta release train gates beta Web on channel loading baseline even when PR CI ledger is reused", () => {
  const perfJob = releaseRequest.jobs.web_channel_perf;
  const gatesJob = releaseRequest.jobs.gates;
  assert.ok(perfJob, "production-release-request.yml must declare web_channel_perf");
  assert.equal(perfJob.name, "web-channel-perf", "job display name must match AUXILIARY_LEDGER_JOBS");
  assert.ok(gatesJob.needs.includes("web_channel_perf"));

  const checkoutIdx = perfJob.steps.findIndex((step) => step.uses === "actions/checkout@v6");
  const selectIdx = perfJob.steps.findIndex((step) => step.name === "Select the verified release revision");
  const gateIdx = perfJob.steps.findIndex((step) => step.uses === "./.github/actions/web-channel-performance-gate");
  assert.ok(checkoutIdx >= 0 && selectIdx > checkoutIdx && gateIdx > selectIdx);
  assert.match(perfJob.steps[selectIdx].run, /node scripts\/release-commit\.mjs verify-release "\$CI_RELEASE_REF" "\$CI_SOURCE_SHA"/u);
  assert.match(perfJob.steps[selectIdx].run, /git checkout --detach "\$CI_RELEASE_REF"/u);

  const evalTrain = ({ scope, channel, gatesReused = "true", ciResult = "skipped", iosResult = "skipped", perfResult = "success" }) => {
    const ctx = {
      github: {},
      inputs: {},
      needs: {
        plan: { result: "success", outputs: { scope, channel, gates_reused: gatesReused } },
        ci: { result: ciResult },
        ios: { result: iosResult },
        web_channel_perf: { result: perfResult },
      },
    };
    return {
      runsPerf: evaluateExpr(perfJob.if, ctx),
      passesGates: evaluateExpr(gatesJob.if, ctx),
    };
  };

  // Beta Web with reused PR CI (`gates_reused=true`, `ci=skipped`) still requires web-channel-perf!
  assert.deepEqual(evalTrain({ scope: "web", channel: "beta", gatesReused: "true", ciResult: "skipped", perfResult: "success" }), {
    runsPerf: true,
    passesGates: true,
  });
  for (const bad of ["failure", "cancelled", "skipped"]) {
    assert.deepEqual(evalTrain({ scope: "web", channel: "beta", gatesReused: "true", ciResult: "skipped", perfResult: bad }), {
      runsPerf: true,
      passesGates: false,
    }, `beta web with reused CI must block when web-channel-perf is ${bad}`);
  }

  // Beta Hub-only skips web-channel-perf.
  assert.deepEqual(evalTrain({ scope: "hub", channel: "beta", gatesReused: "true", ciResult: "skipped", perfResult: "skipped" }), {
    runsPerf: false,
    passesGates: true,
  });

  // Stable Web skips beta-only web-channel-perf because full `web` CI runs `web (performance)`.
  assert.deepEqual(evalTrain({ scope: "web", channel: "stable", gatesReused: "false", ciResult: "success", perfResult: "skipped" }), {
    runsPerf: false,
    passesGates: true,
  });
});
