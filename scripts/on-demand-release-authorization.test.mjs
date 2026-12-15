import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "yaml";

const awaitedRequest = await readFile(new URL("../.github/workflows/production-release-request.yml", import.meta.url), "utf8");
const production = await readFile(new URL("../.github/workflows/production-release.yml", import.meta.url), "utf8");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const sha = "a".repeat(40);

function scriptFrom(workflow, stepName) {
  const parsed = parse(workflow);
  const steps = parsed.jobs
    ? Object.values(parsed.jobs).flatMap(job => job?.steps ?? [])
    : parsed.runs?.steps ?? [];
  const step = steps.find(step => step.name === stepName);
  assert.equal(typeof step?.with?.script, "string", `Missing workflow script ${stepName}`);
  return new AsyncFunction("github", "context", "core", "process", "require", "setTimeout", step.with.script);
}

const intent = await readFile(new URL("../.github/workflows/production-release-intent.yml", import.meta.url), "utf8");
const record = scriptFrom(intent, "Record the intent and wake the train");
const authorize = scriptFrom(production, "Require successful exact-SHA selected request evidence");
const server = await readFile(new URL("../.github/workflows/server-release.yml", import.meta.url), "utf8");
const gateAction = await readFile(new URL("../.github/actions/reverify-release-gate/action.yml", import.meta.url), "utf8");
const gate = scriptFrom(gateAction, "Reverify exact selected request before reusing its test result");
const hub = gate;
const web = gate;

async function runIntent(env) {
  const failures = [];
  const created = [];
  const dispatched = [];
  const summary = { addHeading: () => summary, addRaw: () => summary, write: async () => {} };
  const github = {
    rest: {
      git: { createRef: async (input) => { created.push([input.ref, input.sha]); } },
      actions: { createWorkflowDispatch: async (input) => { dispatched.push(input.workflow_id); } },
    },
  };
  await record(github, {
    ref: "refs/heads/main", payload: { repository: { default_branch: "main" } }, sha, runId: 77, repo: {},
  }, { setFailed: (message) => failures.push(message), notice: () => {}, summary },
  { env: { RELEASE_TOKEN: "token", ...env } });
  return { failures, created, dispatched };
}

// scripts/release-train.mjs checks the intent and names its ref
// (release-train.test.mjs); this step records exactly that and wakes the train.
test("the intent step records the checked intent and wakes the train, or nothing", async () => {
  const stable = "refs/release-intents/77/cli+ios/minor/xmatrix-v1.0.606-beta.3";
  assert.deepEqual(await runIntent({ INTENT_REF: stable, INTENT_SHA: sha }),
    { failures: [], created: [[stable, sha]], dispatched: ["production-release-request.yml"] });
  for (const env of [{}, { INTENT_REF: "", INTENT_SHA: sha }, { INTENT_REF: "refs/heads/main", INTENT_SHA: sha },
    { INTENT_REF: stable, INTENT_SHA: "short" }, { INTENT_REF: stable, INTENT_SHA: sha, RELEASE_TOKEN: "" }]) {
    const result = await runIntent(env);
    assert.deepEqual([result.created, result.dispatched, result.failures.length], [[], [], 1], JSON.stringify(env));
  }
});

// Stands in for scripts/release-commit.mjs: the deploy SHA is authorized when it
// is the request's SHA or a known release commit of it.
const releaseCommits = new Map([["c".repeat(40), sha]]);
// A stable is the release commit of a verified beta's source that the
// request's main revision contains (`verify-cut`).
const stableCuts = new Map([["d".repeat(40), sha]]);
const fakeRequire = (name) => {
  assert.equal(name, "child_process");
  return {
    execFileSync: (command, [script, verb, deploySha, sourceSha]) => {
      assert.deepEqual([command, script], ["node", "scripts/release-commit.mjs"]);
      const commits = { verify: releaseCommits, "verify-cut": stableCuts }[verb];
      assert.ok(commits, verb);
      if ((verb === "verify-cut" || deploySha !== sourceSha) && commits.get(deploySha) !== sourceSha) {
        throw new Error("not a release commit");
      }
    },
  };
};

async function runAuthorization({ scope = "web", requestBranch = "beta", defaultBranch = "beta", overrides = {}, authorityScope = scope, authorityConclusion = "success",
  authorityStatus = "completed", authorityCount = 1, requestSha = sha, deploySha = sha, lagging = 0, laggingGates = 0, reader = authorize,
  tag = "xmatrix-v0.16.339", authorityTag = tag, channel = "beta", laggingRuns = 0, otherProductionRuns = [], capture,
  jobFaults = 0, jobFaultStatus = 502, runFaults = 0, runFaultStatus = 502, counts } = {}) {
  const failures = [];
  // The request's own `gates` job stands for every gate its scope selected;
  // ci.yml's job names (`ci / hub (1/6)`, ...) are not part of the evidence.
  const jobs = ["plan", "ci / changes", "ci / hub (1/6)", "ci / web", "gates"]
    .map((name) => ({ name, conclusion: overrides[name] ?? "success" }));
  const authority = { name: `authorize ${authorityScope} production ${authorityTag}`, status: authorityStatus,
    conclusion: authorityConclusion, steps: [] };
  jobs.push(...Array.from({ length: authorityCount }, () => authority));
  let reads = 0;
  let runReads = 0;
  let jobThrows = jobFaults;
  let runThrows = runFaults;
  const throwStatus = (status) => {
    if (status === "network") throw new TypeError("fetch failed");
    const error = new Error(`HTTP ${status}`);
    error.status = status;
    error.name = "HttpError";
    throw error;
  };
  const listRuns = async (parameters) => {
    if (capture) capture.push(parameters);
    if (counts) counts.runReads = (counts.runReads ?? 0) + 1;
    if (runThrows > 0) {
      runThrows -= 1;
      throwStatus(runFaultStatus);
    }
    runReads += 1;
    const own = runReads <= laggingRuns ? [] : [{ id: 456, event: "workflow_dispatch", head_sha: deploySha }];
    const others = otherProductionRuns.map((run) => ({ event: "workflow_dispatch", ...run }));
    return { data: { workflow_runs: [...own, ...others] } };
  };
  const listJobs = () => {};
  const github = {
    rest: {
      actions: {
        listWorkflowRuns: listRuns,
        listJobsForWorkflowRun: listJobs,
        getWorkflowRun: async ({ run_id }) => ({ data: run_id === 456 ? {
          path: ".github/workflows/production-release.yml", event: "workflow_dispatch", head_sha: deploySha,
        } : {
          id: 123, path: ".github/workflows/production-release-request.yml",
          event: "workflow_dispatch", head_branch: requestBranch, head_sha: requestSha,
        } }),
      },
    },
    // The first `lagging` reads lack the authorization job conclusion;
    // no step metadata is available even after every job completes.
    paginate: async (method, parameters) => {
      if (capture) capture.push(parameters);
      assert.equal(method, listJobs);
      if (counts) counts.jobReads = (counts.jobReads ?? 0) + 1;
      if (jobThrows > 0) {
        jobThrows -= 1;
        throwStatus(jobFaultStatus);
      }
      reads += 1;
      return jobs.map(job => {
        if ((job === authority && reads <= lagging) ||
            (["plan", "gates"].includes(job.name) && reads <= laggingGates)) {
          return { ...job, status: "in_progress", conclusion: null };
        }
        return job;
      });
    },
  };
  await reader(github, {
    payload: { repository: { default_branch: defaultBranch } },
    repo: { owner: "LambdaLabsHQ", repo: "xmatrix" }, ref: `refs/tags/${tag}`, runId: 456,
  }, { setFailed: (message) => failures.push(message) }, {
    env: {
      DEPLOY_SHA: deploySha, REQUEST_RUN_ID: "123", RELEASE_SCOPE: scope, RELEASE_CHANNEL: channel,
      GATE_COMPONENT: scope === "hub" || scope === "web" ? scope : "web",
    },
  }, fakeRequire, (resolve) => { resolve(); });
  return failures;
}

test("tagged preflight accepts only the tested exact scope and its passed gates", async () => {
  assert.deepEqual(await runAuthorization(), []);
  assert.deepEqual(await runAuthorization({ scope: "hub,web,cli,desktop,android,ios" }), []);
  assert.notDeepEqual(await runAuthorization({ scope: "hub", authorityScope: "web" }), []);
  for (const job of ["plan", "gates"]) {
    for (const conclusion of ["failure", "skipped", "cancelled"]) {
      assert.notDeepEqual(await runAuthorization({ overrides: { [job]: conclusion } }), [], `${job} ${conclusion}`);
    }
  }
  assert.notDeepEqual(await runAuthorization({ scope: "web,hub" }), []);
  assert.notDeepEqual(await runAuthorization({ scope: "desktop" }), []);
  assert.notDeepEqual(await runAuthorization({ authorityScope: "hub" }), []);
  assert.notDeepEqual(await runAuthorization({ requestSha: "b".repeat(40) }), []);
  // The request's release commit (its SHA plus the stamped version) is the same authorization.
  assert.deepEqual(await runAuthorization({ deploySha: "c".repeat(40) }), []);
  assert.notDeepEqual(await runAuthorization({ deploySha: "c".repeat(40), requestSha: "b".repeat(40) }), []);
  // The authorization names the tag it gated; another tag's passed gates do not count.
  assert.notDeepEqual(await runAuthorization({ authorityTag: "xmatrix-v0.16.338" }), []);
});

test("a stable preflight accepts the cut of a revision its request contains, never a beta's authorization", async () => {
  const stable = { tag: "xmatrix-v1.1.0", channel: "stable", scope: "cli,ios", deploySha: "d".repeat(40) };
  assert.deepEqual(await runAuthorization(stable), []);
  assert.notDeepEqual(await runAuthorization({ ...stable, deploySha: "c".repeat(40) }), [],
    "a beta release commit is not a stable cut");
  assert.notDeepEqual(await runAuthorization({ ...stable, requestSha: "b".repeat(40) }), []);
  assert.notDeepEqual(await runAuthorization({ ...stable, authorityTag: "xmatrix-v1.0.606-beta.3" }), []);
});

test("hub and web reuse a stable cut of a revision the request contains", async () => {
  const jobs = parse(server).jobs;
  const gateScript = parse(gateAction).runs.steps.find((step) => step.with?.script).with.script;
  assert.match(gateScript, /RELEASE_CHANNEL === "stable" \? "verify-cut" : "verify"/);
  for (const [job, component] of [[jobs.hub, "hub"], [jobs.web, "web"]]) {
    const channel = job.steps.find((step) => step.id === "release-channel");
    const reverify = job.steps.find((step) => String(step.name).startsWith("Reverify exact selected request"));
    assert.equal(channel.run, 'echo "channel=$(node scripts/version.mjs channel)" >> "$GITHUB_OUTPUT"');
    assert.equal(reverify.uses, "./.github/actions/reverify-release-gate");
    assert.equal(reverify.with.component, component);
    assert.equal(reverify.with.release_channel, "${{ steps.release-channel.outputs.channel }}");
  }
  for (const [reader, scope] of [[hub, "hub"], [web, "web"]]) {
    const stable = { reader, scope, tag: "xmatrix-v1.1.0", channel: "stable", deploySha: "d".repeat(40) };
    assert.deepEqual(await runAuthorization(stable), []);
    assert.notDeepEqual(await runAuthorization({ ...stable, deploySha: "c".repeat(40) }), [],
      `${scope} rejects a beta release commit as a stable cut`);
    assert.notDeepEqual(await runAuthorization({ ...stable, requestSha: "b".repeat(40) }), []);
  }
});

test("tagged preflight re-reads exact authorization whose conclusion is not yet reported", async () => {
  assert.deepEqual(await runAuthorization({ lagging: 1 }), []);
});

test("evidence reads bust the runs/jobs caches on every poll and avoid lagging branch/event/head_sha filters", async () => {
  const capture = [];
  assert.deepEqual(await runAuthorization({ lagging: 2, capture }), []);
  const runCalls = capture.filter((parameters) => parameters?.workflow_id === "production-release.yml");
  assert.ok(runCalls.length >= 1);
  for (const params of runCalls) {
    assert.equal("branch" in params, false, "listWorkflowRuns must not pass lagging branch filter");
    assert.equal("event" in params, false, "listWorkflowRuns must not pass lagging event filter");
    assert.equal("head_sha" in params, false, "listWorkflowRuns must not pass lagging head_sha filter");
  }
  const busts = capture.map((parameters) => parameters?.cachebust);
  assert.ok(busts.length >= 3);
  assert.ok(busts.every((bust) => /^(runs-\d+-\d+-\d+|jobs-\d+-\d+)$/.test(bust)));
  assert.equal(new Set(busts).size, busts.length);
  const reuse = [];
  assert.deepEqual(await runAuthorization({ reader: hub, scope: "hub", capture: reuse }), []);
  assert.match(reuse[0]?.cachebust, /^\d+-1$/);
});

test("tagged preflight waits for its own run without accepting an older duplicate", async () => {
  assert.deepEqual(await runAuthorization({ laggingRuns: 80 }), []);
  assert.deepEqual(await runAuthorization({ laggingRuns: 80, otherProductionRuns: [{ id: 457, head_sha: sha }] }), []);
  assert.notDeepEqual(await runAuthorization({ laggingRuns: Infinity }), [], "a missing own run never authorizes deployment");
  assert.notDeepEqual(await runAuthorization({ otherProductionRuns: [{ id: 455, head_sha: sha }] }), [],
    "a known older run remains authoritative");
  assert.deepEqual(await runAuthorization({ otherProductionRuns: [{ id: 1, head_sha: "b".repeat(40) }] }), []);
});

test("tagged preflight waits several minutes for the complete gate and authorization evidence", async () => {
  assert.deepEqual(await runAuthorization({ lagging: 80 }), []);
  assert.deepEqual(await runAuthorization({ laggingGates: 80 }), [],
    "a published authority cannot substitute for gates whose success is still missing");
  for (const delayed of [{ lagging: Infinity }, { laggingGates: Infinity }]) {
    assert.notDeepEqual(await runAuthorization(delayed), [], "unreported success never authorizes deployment");
  }
});

test("tagged preflight expires its evidence window even before exhausting the read budget", async t => {
  let elapsed = 0;
  t.mock.method(Date, "now", () => {
    elapsed += 60_000;
    return elapsed;
  });
  assert.notDeepEqual(await runAuthorization({ lagging: 20 }), [],
    "evidence that would arrive after the deadline cannot authorize deployment");
});

test("own-run discovery and request conclusions share the same evidence deadline", async t => {
  let elapsed = 0;
  t.mock.method(Date, "now", () => { elapsed += 6_000; return elapsed; });
  assert.deepEqual(await runAuthorization({ laggingRuns: 80 }), []);
  elapsed = 0;
  assert.deepEqual(await runAuthorization({ lagging: 80 }), []);
  elapsed = 0;
  assert.notDeepEqual(await runAuthorization({ laggingRuns: 80, lagging: 80 }), [],
    "discovery cannot grant a second ten-minute window for job conclusions");
});


test("a GitHub 502 while reading release evidence is retried inside the window and never authorizes by itself", async () => {
  assert.deepEqual(await runAuthorization({ jobFaults: 3 }), []);
  assert.deepEqual(await runAuthorization({ runFaults: 3 }), []);
  assert.deepEqual(await runAuthorization({ jobFaults: 1, jobFaultStatus: "network" }), []);
  assert.deepEqual(await runAuthorization({ reader: hub, scope: "hub", jobFaults: 3 }), []);
  // A transport blip does not wash out a gate that actually failed.
  assert.notDeepEqual(await runAuthorization({ jobFaults: 2, overrides: { gates: "failure" } }), []);
  const unread = {};
  assert.notDeepEqual(await runAuthorization({ jobFaults: Infinity, counts: unread }), []);
  assert.ok(unread.jobReads > 1, "a 502 keeps polling instead of failing the first read");
  const unreadRuns = {};
  assert.notDeepEqual(await runAuthorization({ runFaults: Infinity, counts: unreadRuns }), []);
  assert.ok(unreadRuns.runReads > 1);
  const denied = {};
  await assert.rejects(() => runAuthorization({ jobFaults: Infinity, jobFaultStatus: 403, counts: denied }), /HTTP 403/);
  assert.equal(denied.jobReads, 1, "a 403 is not a transport failure");
  const missing = {};
  await assert.rejects(() => runAuthorization({ runFaults: Infinity, runFaultStatus: 404, counts: missing }), /HTTP 404/);
  assert.equal(missing.runReads, 1);
  const reuseDenied = {};
  await assert.rejects(() => runAuthorization({ reader: hub, scope: "hub", jobFaults: Infinity, jobFaultStatus: 403, counts: reuseDenied }), /HTTP 403/);
  assert.equal(reuseDenied.jobReads, 1);
  const reuseUnread = {};
  assert.notDeepEqual(await runAuthorization({ reader: hub, scope: "hub", jobFaults: Infinity, counts: reuseUnread }), []);
  assert.equal(reuseUnread.jobReads, 24, "gate reuse stops after its transport budget");
});

test("both deployment checks accept only the active development branch across a rename", async () => {
  for (const reader of [authorize, gate]) {
    assert.deepEqual(await runAuthorization({ reader, requestBranch: "main", defaultBranch: "main" }), []);
    for (const requestBranch of ["main", "stable", "topic"]) {
      assert.notDeepEqual(await runAuthorization({ reader, requestBranch }), []);
    }
    assert.notDeepEqual(await runAuthorization({ reader, defaultBranch: "", requestBranch: "" }), []);
  }
});

test("exact-scope job authorization works without steps and never accepts failed, missing or ambiguous evidence", async () => {
  for (const [reader, scope] of [[authorize, "web"], [hub, "hub"], [web, "web"]]) {
    assert.deepEqual(await runAuthorization({ reader, scope }), []);
    for (const override of [
      { authorityCount: 0 }, { authorityCount: 2 }, { authorityScope: "hub,web" },
      { authorityConclusion: "failure" }, { authorityConclusion: "cancelled" },
      { authorityConclusion: "skipped" }, { authorityStatus: "in_progress" },
      { requestSha: "b".repeat(40) }, { overrides: { gates: "failure" } },
    ]) assert.notDeepEqual(await runAuthorization({ reader, scope, ...override }), [], JSON.stringify(override));
  }
});


test("scope authority is a passed-gates job that dispatches without requiring web-prebuild success", () => {
  const jobs = parse(awaitedRequest).jobs;
  assert.equal(jobs.authorization.name, "authorize ${{ needs.plan.outputs.scope }} production ${{ needs.plan.outputs.tag }}");
  assert.deepEqual(jobs.authorization.needs, ["plan", "gates", "web-prebuild"]);
  assert.equal(jobs["authorize-and-dispatch"], undefined);
  const permits = new Function("needs", "always", `return (${jobs.authorization.if});`);
  const passed = { plan: { result: "success" }, gates: { result: "success" }, "web-prebuild": { result: "success" } };
  assert.equal(permits(passed, () => true), true);
  for (const prebuildResult of ["failure", "skipped", "cancelled"]) {
    assert.equal(permits({ ...passed, "web-prebuild": { result: prebuildResult } }, () => true), true, `web-prebuild ${prebuildResult}`);
  }
  for (const name of ["plan", "gates"]) for (const result of ["failure", "skipped", "cancelled"])
    assert.equal(permits({ ...passed, [name]: { result } }, () => true), false, `${name} ${result}`);
});
