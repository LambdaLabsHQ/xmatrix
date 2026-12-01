import assert from "node:assert/strict";
import { test } from "node:test";

import {
  githubWorkflowRunSourceRef,
  githubWorkflowRunSuccessor,
  parseGitHubWorkflowRunUrl,
  subscribeRunToWorkflowRun,
  WorkflowRunUrlInvalid,
} from "../src/github-workflow-run-subscription.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";

/**
 * A conversation follows one workflow run instead of an Agent polling GitHub:
 * the run's verdict arrives once, when it completes, and ends the relation.
 */

const base = { installation: { id: 42 }, repository: { name: "app", owner: { login: "acme" }, private: true } };
const runRoute = { relationId: "run-relation", installationId: "42", sourceRef: "github:run:acme/app#901",
  sourceKind: "workflow_run", createdAt: "2026-11-24T21:00:00.000Z", spaceId: "space-1", channelId: "channel-1",
  connectionId: "connection-1", authorityRootUserId: "user-1", features: ["status"] };

function harness(routes) {
  const h = { appended: [], woken: [], commands: [] };
  h.dependencies = {
    delegated: async () => true,
    exposure: { channel: async () => ({ id: "channel-1", spaceId: "space-1", mode: "closed" }),
      openParticipation: async () => false },
    resolveRoutes: async (_env, installationId, sourceRefs, feature) => routes.filter((route) =>
      installationId === "42" && sourceRefs.includes(route.sourceRef) && route.features.includes(feature)),
    append: async (_env, channelId, input) => (h.appended.push({ channelId, ...input }), { ok: true }),
    checkVerdict: async () => assert.fail("a workflow run reads no check verdict"),
    wake: async (_env, input) => void h.woken.push(input),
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

test("a followed run says nothing until it completes, then its verdict once, and stops following", async () => {
  const h = harness([runRoute]);
  assert.equal((await dispatchProductGitHubWebhook(runEvent("in_progress"), h.dependencies)).delivered, 0);
  assert.equal(h.commands.length, 0, "a run still going keeps its relation");
  assert.equal((await dispatchProductGitHubWebhook(runEvent("completed"), h.dependencies)).delivered, 1);
  assert.equal(h.appended[0].body,
    "Workflow run [Release cli #88](https://github.com/acme/app/actions/runs/901) in acme/app failed.");
  assert.deepEqual(h.appended[0].residual, { appMetadata: { xmatrixGitHubWorkflowRun: {
    kind: "completed", repository: "acme/app",
    run: { name: "Release cli", number: 88, url: "https://github.com/acme/app/actions/runs/901" },
    verdict: "failed",
  } } });
  assert.equal(h.appended[0].appAuthorId, "github");
  assert.equal(h.woken[0].sourceMessageId, h.appended[0].messageId, "the verdict wakes the waiting Agent");
  assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.relationId, input.principal.id]),
    [["remove-relation", "run-relation", "user-1"]]);
  await dispatchProductGitHubWebhook({ ...runEvent("completed"), delivery: "d-again" }, h.dependencies);
  assert.equal(h.appended[1].messageId, h.appended[0].messageId, "a redelivered verdict is the same message");
});

test("each attempt of a re-run run says its own verdict", async () => {
  const h = harness([runRoute]);
  await dispatchProductGitHubWebhook(runEvent("completed"), h.dependencies);
  await dispatchProductGitHubWebhook({ ...runEvent("completed", { run_attempt: 2, conclusion: "success" }), delivery: "d-2" },
    h.dependencies);
  assert.notEqual(h.appended[1].messageId, h.appended[0].messageId, "a re-run's verdict is not the first one again");
  assert.equal(h.appended[1].messageId, "app:github:run:901:channel-1:a2");
  assert.equal(h.woken[1].sourceMessageId, h.appended[1].messageId, "and it wakes whoever follows the run now");
});

test("a cancelled run that a later run replaced hands its followers to that run", async () => {
  const h = harness([runRoute]);
  const asked = [];
  h.dependencies.successor = async (_env, input) => (asked.push(input), { id: 905, status: "queued", conclusion: "",
    name: "Production Release train from 6507b9f25e46e9571f9d6db6d7c395dc9852aa1c", runNumber: 90,
    url: "https://github.com/acme/app/actions/runs/905" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled", workflow_id: 7, head_branch: "main" }),
    h.dependencies);
  assert.deepEqual(asked.map(({ spaceId, actorUserId, owner, repo }) => [spaceId, actorUserId, owner, repo]),
    [["space-1", "user-1", "acme", "app"]]);
  assert.equal(h.appended[0].body, "Workflow run [Release cli #88](https://github.com/acme/app/actions/runs/901) in acme/app " +
    "was cancelled; [Production Release train from 6507b9f #90](https://github.com/acme/app/actions/runs/905) took its place, " +
    "and this conversation follows it now.");
  assert.deepEqual(h.appended[0].residual, { appMetadata: { xmatrixGitHubWorkflowRun: {
    kind: "handed_off", repository: "acme/app",
    run: { name: "Release cli", number: 88, url: "https://github.com/acme/app/actions/runs/901" },
    replacedBy: { name: "Production Release train from 6507b9f", number: 90, url: "https://github.com/acme/app/actions/runs/905" },
  } } });
  assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.sourceRef ?? input.relationId]),
    [["put-relation", "github:run:acme/app#905"], ["remove-relation", "run-relation"]],
    "the conversation follows the new run before it stops following the old one");
  assert.equal(h.woken.length, 1, "the hand-over is said, and wakes whoever waited");

  // A replacement that already finished is said with its verdict, and nothing more is followed.
  const done = harness([runRoute]);
  done.dependencies.successor = async () => ({ id: 905, status: "completed", conclusion: "success", name: "Release cli",
    runNumber: 90, url: "https://github.com/acme/app/actions/runs/905" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), done.dependencies);
  assert.match(done.appended[0].body, /took its place and passed\.$/u);
  assert.deepEqual(done.appended[0].residual, { appMetadata: { xmatrixGitHubWorkflowRun: {
    kind: "replaced_and_completed", repository: "acme/app",
    run: { name: "Release cli", number: 88, url: "https://github.com/acme/app/actions/runs/901" },
    replacedBy: { name: "Release cli", number: 90, url: "https://github.com/acme/app/actions/runs/905" },
    verdict: "passed",
  } } });
  assert.deepEqual(done.commands.map(({ kind }) => kind), ["remove-relation"]);

  // No replacement, or none readable: the run says it was cancelled, as before.
  const alone = harness([runRoute]);
  alone.dependencies.successor = async () => { throw new Error("github_api_403"); };
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), alone.dependencies);
  assert.equal(alone.appended[0].body,
    "Workflow run [Release cli #88](https://github.com/acme/app/actions/runs/901) in acme/app cancelled.");
});

test("the run that replaced a cancelled one is the first later run of its workflow that went on", () => {
  const run = (id, status, conclusion = "") => ({ id, status, conclusion, name: "", runNumber: id, url: "" });
  assert.equal(githubWorkflowRunSuccessor([run(905, "in_progress"), run(903, "completed", "cancelled"), run(904, "queued"),
    run(899, "in_progress")], 901)?.id, 904, "earlier runs and runs cancelled in turn are passed over");
  assert.equal(githubWorkflowRunSuccessor([run(900, "in_progress")], 901), undefined);
});

test("a run named by its commit names it by seven characters", async () => {
  const h = harness([runRoute]);
  await dispatchProductGitHubWebhook(runEvent("completed",
    { display_title: "Production Release train from 5a840e2bf410162ca7f91cf8a833af805960effe", conclusion: "success" }),
  h.dependencies);
  assert.equal(h.appended[0].body,
    "Workflow run [Production Release train from 5a840e2 #88](https://github.com/acme/app/actions/runs/901) in acme/app passed.");
});

test("another run of the repository reaches no run subscription", async () => {
  const h = harness([runRoute]);
  const other = runEvent("completed", { id: 902 });
  assert.equal((await dispatchProductGitHubWebhook(other, h.dependencies)).delivered, 0);
  assert.equal(h.appended.length + h.commands.length, 0);
});

test("subscribing tells the Agent whether to wait", async () => {
  const commands = [];
  const connection = { id: "connection-1", status: "configured" };
  const subscriber = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1", commandId: "c-1",
    url: "https://github.com/acme/app/actions/runs/901" };
  const dependencies = (run, reach = true) => ({
    findConnection: async () => connection,
    installationFor: async () => { if (!reach) throw new Error("github_installation_missing"); },
    readRun: async () => run,
    command: async (_env, kind, input) => { commands.push({ kind, input }); },
  });
  const running = { status: "in_progress", conclusion: "", name: "Release cli", runNumber: 88,
    url: "https://github.com/acme/app/actions/runs/901" };
  assert.deepEqual(await subscribeRunToWorkflowRun({}, subscriber, dependencies(running)), {
    repository: "acme/app", runId: 901, subscription: "subscribed", name: "Release cli",
    url: "https://github.com/acme/app/actions/runs/901" });
  assert.deepEqual(commands.map(({ kind, input }) => [kind, input.sourceKind, input.sourceRef, input.features]),
    [["put-relation", "workflow_run", "github:run:acme/app#901", ["status"]]]);
  const done = await subscribeRunToWorkflowRun({}, subscriber,
    dependencies({ ...running, status: "completed", conclusion: "success" }));
  assert.equal(done.subscription, "completed");
  assert.equal(done.conclusion, "success");
  assert.equal((await subscribeRunToWorkflowRun({}, subscriber, dependencies(running, false))).subscription,
    "unreachable");
  assert.equal(commands.length, 1, "a finished or unreachable run is not followed");
});
