import assert from "node:assert/strict";
import { test } from "node:test";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

import {
  githubWorkflowRunSourceRef,
  githubWorkflowRunSuccessor,
  parseGitHubWorkflowRunUrl,
  subscribeRunToWorkflowRun,
  WorkflowRunUrlInvalid,
} from "../src/github-workflow-run-subscription.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";

/**
 * A conversation follows workflow runs in place: commit-bound runs share one
 * block by commit SHA, standalone runs keep their own block, replacements
 * follow their own commit, and failures wake subscribers in place without appending alert rows.
 */

const base = { installation: { id: 42 }, repository: { name: "app", owner: { login: "acme" }, private: true, default_branch: "main" } };
const runRoute = { relationId: "run-relation", installationId: "42", sourceRef: "github:run:acme/app#901",
  sourceKind: "workflow_run", createdAt: "2026-11-24T21:00:00.000Z", spaceId: "space-1", channelId: "channel-1",
  connectionId: "connection-1", authorityRootUserId: "user-1", features: ["status"] };

function harness(routes) {
  const { blocks, upserted, upsertFact, appended, woken, append } = createInMemoryGitHubFactStore();
  const h = { appended, upserted, blocks, woken, commands: [] };
  h.dependencies = {
    delegated: async () => true,
    exposure: { channel: async () => ({ id: "channel-1", spaceId: "space-1", mode: "closed" }),
      openParticipation: async () => false },
    resolveRoutes: async (_env, installationId, sourceRefs, feature) => routes.filter((route) =>
      installationId === "42" && sourceRefs.includes(route.sourceRef) && route.features.includes(feature)),
    append,
    upsertFact,
    checkVerdict: async () => assert.fail("a workflow run reads no check verdict"),
    command: async (_env, kind, input) => void h.commands.push({ kind, input }),
    successor: async () => assert.fail("only a cancelled run looks for the run that replaced it"),
  };
  return h;
}

function runEvent(action, run = {}) {
  return { env: {}, event: "workflow_run", delivery: `d-${action}`, payload: { ...base, action,
    workflow_run: { id: 901, name: "Production Release", display_title: "Release cli", run_number: 88,
      status: action === "completed" ? "completed" : "in_progress", conclusion: action === "completed" ? "failure" : null,
      html_url: "https://github.com/acme/app/actions/runs/901", ...run } } };
}

test("a workflow run is named by its URL", () => {
  assert.deepEqual(parseGitHubWorkflowRunUrl("https://github.com/Acme/app/actions/runs/901"),
    { owner: "Acme", repo: "app", runId: 901 });
  assert.deepEqual(parseGitHubWorkflowRunUrl(" https://github.com/acme/app/actions/runs/901/job/7 "),
    { owner: "acme", repo: "app", runId: 901 });
  for (const url of ["https://github.com/acme/app/pull/7", "https://example.com/acme/app/actions/runs/1",
    "https://github.com/acme/app/actions/runs/0", 7]) {
    assert.throws(() => parseGitHubWorkflowRunUrl(url), WorkflowRunUrlInvalid, String(url));
  }
  assert.equal(githubWorkflowRunSourceRef("Acme/App", 901), "github:run:acme/app#901");
});

test("a followed run updates its single block in place, wakes subscribers on failure without appending alerts, and stops following on completion", async () => {
  const h = harness([runRoute]);
  assert.equal((await dispatchProductGitHubWebhook(runEvent("in_progress"), h.dependencies)).delivered, 1);
  assert.equal(h.commands.length, 0, "a run still going keeps its relation");
  assert.equal(h.woken.length, 0, "non-terminal in_progress update wakes nobody");
  assert.equal(h.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "running");

  assert.equal((await dispatchProductGitHubWebhook(runEvent("completed"), h.dependencies)).delivered, 1);
  assert.equal(h.upserted[1].mode, "edited", "completion edits the same block in place");
  assert.equal(h.upserted[1].messageId, "app:github:run:901:channel-1");
  assert.equal(h.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "failed");
  assert.equal(h.appended.length, 0, "failure updates the run block in place without appending a separate alert card");
  assert.equal(h.woken[0].sourceMessageId, "app:github:run:901:channel-1", "in-place failure update wakes the waiting Agent");
  assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.relationId, input.principal.id]),
    [["remove-relation", "run-relation", "user-1"]]);

  await dispatchProductGitHubWebhook({ ...runEvent("completed"), delivery: "d-again" }, h.dependencies);
  assert.equal(h.appended.length, 0, "redelivered failure for the same attempt does not append an alert");
  assert.equal(h.woken.length, 1, "redelivered failure for the same attempt does not wake again");
});

test("re-running a failed run updates the same block in place and clears failure when attempt 2 passes", async () => {
  const h = harness([runRoute]);
  await dispatchProductGitHubWebhook(runEvent("completed"), h.dependencies);
  assert.equal(h.appended.length, 0);
  await dispatchProductGitHubWebhook({ ...runEvent("completed", { run_attempt: 2, conclusion: "success" }), delivery: "d-2" },
    h.dependencies);
  assert.equal(h.upserted[1].messageId, "app:github:run:901:channel-1");
  assert.equal(h.upserted[1].mode, "edited");
  assert.equal(h.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "passed");
  assert.equal(h.appended.length, 0, "passing attempt 2 edits in place without appending a new row");
  assert.equal(h.woken[1].sourceMessageId, "app:github:run:901:channel-1");
});

test("a cancelled run hands off to its replacement inside the same block and carries subscriber + block identity", async () => {
  const subscribedRoute = { ...runRoute, features: ["status", "subscriber:inst-release-1"] };
  const h = harness([subscribedRoute]);
  const asked = [];
  h.dependencies.successor = async (_env, input) => (asked.push(input), { id: 905, status: "queued", conclusion: "",
    name: "Production Release train from 6507b9f25e46e9571f9d6db6d7c395dc9852aa1c", runNumber: 90,
    url: "https://github.com/acme/app/actions/runs/905" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled", workflow_id: 7, head_branch: "main" }),
    h.dependencies);
  assert.deepEqual(asked.map(({ spaceId, actorUserId, owner, repo }) => [spaceId, actorUserId, owner, repo]),
    [["space-1", "user-1", "acme", "app"]]);
  const fact = h.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun;
  assert.equal(fact.kind, "group");
  assert.equal(fact.state, "running");
  assert.equal(fact.runs[0].status, "handed_off");
  assert.equal(fact.runs[0].replacedByRunId, 905);
  assert.equal(fact.runs[1].runId, 905);
  assert.equal(fact.runs[1].status, "running");
  assert.equal(fact.runs[1].name, "Production Release train from 6507b9f");
  assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.sourceRef ?? input.relationId]),
    [["put-relation", "github:run:acme/app#905"], ["remove-relation", "run-relation"]]);
  assert.ok(h.commands[0].input.features.includes("subscriber:inst-release-1"), "carries subscriber to successor");
  assert.ok(h.commands[0].input.features.includes("block:app:github:run:901:channel-1"), "carries block id to successor");
  assert.equal(h.woken.length, 0, "cancelled run with running successor is non-terminal and wakes nobody yet");

  // A replacement that already finished settles the block immediately and wakes its subscriber.
  const done = harness([subscribedRoute]);
  done.dependencies.successor = async () => ({ id: 905, status: "completed", conclusion: "success", name: "Release cli",
    runNumber: 90, url: "https://github.com/acme/app/actions/runs/905" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), done.dependencies);
  assert.equal(done.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "passed");
  assert.deepEqual(done.commands.map(({ kind }) => kind), ["remove-relation"]);
  assert.equal(done.woken.length, 1);
  assert.equal(done.woken[0].targetInstanceId, "inst-release-1");

  // No replacement, or none readable: block ends in cancelled state.
  const alone = harness([runRoute]);
  alone.dependencies.successor = async () => { throw new Error("github_api_403"); };
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), alone.dependencies);
  assert.equal(alone.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "cancelled");
});

function releaseHandoff(nextSha = "18ef9bf", conclusion = "") {
  const features = ["status", "subscriber:inst-release", "anchor:under:work"];
  const routes = [{ ...runRoute, features }];
  const h = harness(routes);
  const dispatch = { event: "workflow_dispatch", head_branch: "main", head_sha: "351b538" };
  const cancel = runEvent("completed", { ...dispatch, conclusion: "cancelled", display_title: "Train from 351b538" });
  // The release target in the title can differ from the ref used to dispatch it.
  const name = `Train from ${nextSha}`;
  const url = "https://github.com/acme/app/actions/runs/905";
  h.dependencies.successor = async () => ({
    id: 905, status: conclusion ? "completed" : "queued", conclusion, runNumber: 90, name, url,
    event: dispatch.event, headBranch: dispatch.head_branch, headSha: dispatch.head_sha,
  });
  const successorEvent = (action) => runEvent(action, {
    ...dispatch, id: 905, run_number: 90, html_url: url, display_title: name, conclusion: action === "completed" ? "success" : null,
  });
  return { ...h, routes, cancel, successorEvent };
}

test("a cross-commit handoff creates one successor row and updates only its own commit through completion", async () => {
  const h = releaseHandoff();
  await dispatchProductGitHubWebhook(h.cancel, h.dependencies);
  const block = sha => h.blocks.get(`channel-1:app:github:commit:acme/app@${sha}:channel-1`);
  const old = block("351b538");
  const prior = old.appMetadata.xmatrixGitHubWorkflowRun;
  assert.deepEqual(prior.runs.map(r => [r.runId, r.status, r.replacedByRunId]), [[901, "handed_off", 905]]);
  assert.equal(prior.state, "cancelled");
  assert.doesNotMatch(old.body, /Train from 18ef9bf/u);
  assert.equal(block("18ef9bf").appMetadata.xmatrixGitHubWorkflowRun.state, "running");
  assert.equal(h.woken.length, 0);
  const carried = h.commands.find(c => c.kind === "put-relation").input;
  assert.ok(carried.features.includes("anchor:under:work"));
  h.routes.push({ ...runRoute, ...carried, relationId: "next" });
  for (const action of ["in_progress", "completed"]) {
    await dispatchProductGitHubWebhook(h.successorEvent(action), h.dependencies);
  }
  assert.equal(h.blocks.size, 2);
  assert.equal(block("351b538"), old);
  assert.deepEqual(block("18ef9bf").appMetadata.xmatrixGitHubWorkflowRun.runs.map(r => [r.runId, r.status]), [[905, "passed"]]);
  assert.deepEqual(h.woken.map(w => [w.sourceMessageId, w.targetInstanceId]), [[block("18ef9bf").messageId, "inst-release"]]);
});

test("an already-finished replacement settles on its own commit and same-commit replacements stay together", async () => {
  for (const sha of ["18ef9bf", "351b538"]) {
    const h = releaseHandoff(sha, "failure");
    await dispatchProductGitHubWebhook(h.cancel, h.dependencies);
    assert.equal(h.blocks.size, sha === "351b538" ? 1 : 2);
    assert.deepEqual(h.commands.map(c => c.kind), ["remove-relation"]);
    assert.deepEqual(h.woken.map(w => w.sourceMessageId), [`app:github:commit:acme/app@${sha}:channel-1`]);
    const facts = [...h.blocks.values()].map(b => b.appMetadata.xmatrixGitHubWorkflowRun);
    assert.deepEqual(facts.flatMap(f => f.runs.map(r => [r.runId, r.status])).sort(), [[901, "handed_off"], [905, "failed"]]);
  }
});

test("a late handoff snapshot cannot reopen a successor already settled by its webhook", async () => {
  const h = releaseHandoff();
  h.routes.push({ ...runRoute, sourceRef: "github:run:acme/app#905", relationId: "direct" });
  await dispatchProductGitHubWebhook(h.successorEvent("completed"), h.dependencies);
  await dispatchProductGitHubWebhook(h.cancel, h.dependencies);
  const rows = [...h.blocks.values()].flatMap(b => b.appMetadata.xmatrixGitHubWorkflowRun.runs);
  assert.deepEqual(rows.filter(r => r.runId === 905).map(r => r.status), ["passed"]);
  assert.equal(h.woken.length, 1);
});

test("a retried handoff repairs an old inline copy and keeps its route until both commits are saved", async () => {
  const h = releaseHandoff("18ef9bf", "success");
  const id = "app:github:commit:acme/app@351b538:channel-1";
  const url = "https://github.com/acme/app/actions/runs/";
  h.blocks.set(`channel-1:${id}`, {
    messageId: id, channelId: "channel-1", entityVersion: 1,
    appMetadata: { xmatrixGitHubWorkflowRun: {
      kind: "group", repository: "acme/app", commitSha: "351b538", state: "running",
      runs: [
        { runId: 900, name: "Intent", url: url + 900, status: "passed" },
        { runId: 901, name: "Train", url: url + 901, status: "handed_off", replacedByRunId: 905 },
        { runId: 905, name: "Train", url: url + 905, status: "running" },
      ],
    } },
  });
  await assert.rejects(dispatchProductGitHubWebhook(h.cancel, {
    ...h.dependencies,
    upsertFact: async (env, input) => {
      if (input.messageId !== id) throw new Error("second write failed");
      return h.dependencies.upsertFact(env, input);
    },
  }), /second write failed/u);
  assert.equal(h.commands.length, 0);
  await dispatchProductGitHubWebhook(h.cancel, h.dependencies);
  const old = h.blocks.get(`channel-1:${id}`).appMetadata.xmatrixGitHubWorkflowRun;
  assert.deepEqual(old.runs.map(r => r.runId), [900, 901]);
  assert.equal(old.state, "passed");
  assert.equal(h.woken.length, 1);
  assert.deepEqual(h.commands.map(c => c.kind), ["remove-relation"]);
});

test("the run that replaced a cancelled one is the first later run of its workflow that went on", () => {
  const run = (id, status, conclusion = "") => ({ id, status, conclusion, name: "", runNumber: id, url: "" });
  assert.equal(githubWorkflowRunSuccessor([run(905, "in_progress"), run(903, "completed", "cancelled"), run(904, "queued"),
    run(899, "in_progress")], 901)?.id, 904, "earlier runs and runs cancelled in turn are passed over");
  assert.equal(githubWorkflowRunSuccessor([run(900, "in_progress")], 901), undefined);
});

test("commit-bound runs share one block by 7-char commit SHA without workflow name allowlists", async () => {
  const sha = "5a840e2bf410162ca7f91cf8a833af805960effe";
  const r1 = { ...runRoute, relationId: "r1", sourceRef: "github:run:acme/app#901" };
  const r2 = { ...runRoute, relationId: "r2", sourceRef: "github:run:acme/app#902" };
  const h = harness([r1, r2]);
  await dispatchProductGitHubWebhook(runEvent("completed", {
    id: 901,
    event: "workflow_dispatch",
    head_branch: "main",
    head_sha: sha,
    display_title: `Production Release Intent beta hub at ${sha}`,
    conclusion: "success",
  }), h.dependencies);
  await dispatchProductGitHubWebhook(runEvent("completed", {
    id: 902,
    event: "workflow_dispatch",
    head_branch: "main",
    head_sha: sha,
    display_title: `Production Release train from ${sha}`,
    conclusion: "success",
  }), h.dependencies);
  assert.equal(h.blocks.size, 1, "both commit-bound runs share one commit block");
  assert.equal(h.upserted[0].messageId, "app:github:commit:acme/app@5a840e2:channel-1");
  assert.equal(h.upserted[1].messageId, "app:github:commit:acme/app@5a840e2:channel-1");
  assert.equal(h.upserted[1].mode, "edited");
  const fact = h.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun;
  assert.equal(fact.commitSha, "5a840e2");
  assert.equal(fact.runs.length, 2);
  assert.match(h.upserted[1].outcome.body, /Commit `5a840e2`/u);
});

test("another run of the repository reaches no run subscription", async () => {
  const h = harness([runRoute]);
  const other = runEvent("completed", { id: 902 });
  assert.equal((await dispatchProductGitHubWebhook(other, h.dependencies)).delivered, 0);
  assert.equal(h.upserted.length + h.appended.length + h.commands.length, 0);
});

test("subscribing tells the Agent whether to wait and records subscriber instance id", async () => {
  const commands = [];
  const connection = { id: "connection-1", status: "configured" };
  const subscriber = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1", commandId: "c-1",
    subscriberInstanceId: "channel-1:8", url: "https://github.com/acme/app/actions/runs/901" };
  const dependencies = (run, reach = true) => ({
    findConnection: async () => connection,
    installationFor: async () => { if (!reach) throw new Error("github_installation_missing"); },
    readRun: async () => run,
    command: async (_env, kind, input) => { commands.push({ kind, input }); },
  });
  const running = { status: "in_progress", conclusion: "", name: "Release cli", runNumber: 88,
    url: "https://github.com/acme/app/actions/runs/901" };
  assert.deepEqual(await subscribeRunToWorkflowRun({}, subscriber, dependencies(running)), {
    repository: "acme/app", runId: 901, subscription: "subscribed", blockMessageId: "app:github:run:901:channel-1",
    name: "Release cli", url: "https://github.com/acme/app/actions/runs/901" });
  assert.deepEqual(commands.map(({ kind, input }) => [kind, input.sourceKind, input.sourceRef, input.features]),
    [["put-relation", "workflow_run", "github:run:acme/app#901", ["status", "subscriber:channel-1:8"]]]);
  const done = await subscribeRunToWorkflowRun({}, subscriber,
    dependencies({ ...running, status: "completed", conclusion: "success" }));
  assert.equal(done.subscription, "completed");
  assert.equal(done.conclusion, "success");
  assert.equal((await subscribeRunToWorkflowRun({}, subscriber, dependencies(running, false))).subscription,
    "unreachable");
});

test("workflow run facts persist startedAt from webhook, initial subscribe, and successor handoff", async () => {
  const h = harness([runRoute]);
  await dispatchProductGitHubWebhook(
    runEvent("in_progress", { run_started_at: "2026-12-12T20:55:00Z", created_at: "2026-12-12T20:54:50Z" }),
    h.dependencies,
  );
  assert.equal(
    h.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt,
    "2026-12-12T20:55:00Z",
    "webhook run_started_at is preferred over created_at",
  );

  // Re-run attempt 2 updates startedAt to the new attempt's run_started_at.
  await dispatchProductGitHubWebhook(
    {
      ...runEvent("in_progress", { run_attempt: 2, run_started_at: "2026-12-12T21:02:00Z" }),
      delivery: "d-attempt-2",
    },
    h.dependencies,
  );
  assert.equal(
    h.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt,
    "2026-12-12T21:02:00Z",
  );

  // Successor carries its own startedAt when taking over a cancelled run.
  h.dependencies.successor = async () => ({
    id: 909,
    status: "in_progress",
    conclusion: "",
    name: "Release cli",
    runNumber: 91,
    url: "https://github.com/acme/app/actions/runs/909",
    startedAt: "2026-12-12T21:04:10Z",
  });
  await dispatchProductGitHubWebhook(
    { ...runEvent("completed", { conclusion: "cancelled", workflow_id: 7, head_branch: "main" }), delivery: "d-cancel" },
    h.dependencies,
  );
  assert.equal(
    h.upserted[2].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[1].startedAt,
    "2026-12-12T21:04:10Z",
  );

  // Initial subscription via xmatrix channel subscribe writes startedAt into the initial fact block.
  const store = createInMemoryGitHubFactStore();
  await subscribeRunToWorkflowRun(
    {},
    {
      spaceId: "space-1",
      channelId: "channel-1",
      ownerUserId: "user-1",
      commandId: "c-init-started",
      url: "https://github.com/acme/app/actions/runs/910",
    },
    {
      findConnection: async () => ({ id: "connection-1", status: "configured" }),
      installationFor: async () => "42",
      readRun: async () => ({
        status: "in_progress",
        conclusion: "",
        name: "Production Release train from fbefdcd",
        runNumber: 6003,
        url: "https://github.com/acme/app/actions/runs/910",
        startedAt: "2026-12-12T21:00:05Z",
      }),
      command: async () => {},
      upsertFact: store.upsertFact,
    },
  );
  assert.equal(
    store.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt,
    "2026-12-12T21:00:05Z",
  );
});
