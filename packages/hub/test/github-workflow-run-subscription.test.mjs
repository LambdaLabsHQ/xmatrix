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
import { createGitHubWebhookHarness, GITHUB_WEBHOOK_BASE, makeGitHubRoute } from "./support/github-contract-harness.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

const runRoute = makeGitHubRoute({
  relationId: "run-relation",
  sourceRef: "github:run:acme/app#901",
  sourceKind: "workflow_run",
  createdAt: "2026-11-24T21:00:00.000Z",
  features: ["status"],
});

function harness(routes) {
  return createGitHubWebhookHarness({
    routes,
    checkVerdict: async () => assert.fail("a workflow run reads no check verdict"),
    successor: async () => assert.fail("only a cancelled run looks for its replacement"),
  });
}

function runEvent(action, run = {}, delivery = `d-${action}`) {
  return {
    env: {},
    event: "workflow_run",
    delivery,
    payload: {
      ...GITHUB_WEBHOOK_BASE,
      action,
      workflow_run: {
        id: 901, name: "Production Release", display_title: "Release cli", run_number: 88,
        status: action === "completed" ? "completed" : "in_progress",
        conclusion: action === "completed" ? "failure" : null,
        html_url: "https://github.com/acme/app/actions/runs/901",
        ...run,
      },
    },
  };
}

function releaseHandoff(nextSha = "18ef9bf", conclusion = "") {
  const routes = [{ ...runRoute, features: ["status", "subscriber:inst-release", "anchor:under:work"] }];
  const h = harness(routes);
  const dispatch = { event: "workflow_dispatch", head_branch: "main", head_sha: "351b538" };
  const cancel = runEvent("completed", { ...dispatch, conclusion: "cancelled", display_title: "Train from 351b538" });
  const name = `Train from ${nextSha}`;
  const url = "https://github.com/acme/app/actions/runs/905";
  h.dependencies.successor = async () => ({
    id: 905, status: conclusion ? "completed" : "queued", conclusion, runNumber: 90, name, url,
    event: dispatch.event, headBranch: dispatch.head_branch, headSha: dispatch.head_sha,
  });
  const successorEvent = (action) => runEvent(action, {
    ...dispatch, id: 905, run_number: 90, html_url: url, display_title: name,
    conclusion: action === "completed" ? "success" : null,
  });
  return { ...h, routes, cancel, successorEvent };
}

test("workflow run URLs and successor selection follow strict contracts", () => {
  assert.deepEqual(parseGitHubWorkflowRunUrl("https://github.com/Acme/app/actions/runs/901"), { owner: "Acme", repo: "app", runId: 901 });
  assert.deepEqual(parseGitHubWorkflowRunUrl(" https://github.com/acme/app/actions/runs/901/job/7 "), { owner: "acme", repo: "app", runId: 901 });
  for (const url of ["https://github.com/acme/app/pull/7", "https://example.com/acme/app/actions/runs/1", "https://github.com/acme/app/actions/runs/0", 7]) {
    assert.throws(() => parseGitHubWorkflowRunUrl(url), WorkflowRunUrlInvalid, String(url));
  }
  assert.equal(githubWorkflowRunSourceRef("Acme/App", 901), "github:run:acme/app#901");

  const run = (id, status, conclusion = "") => ({ id, status, conclusion, name: "", runNumber: id, url: "" });
  assert.equal(githubWorkflowRunSuccessor([run(905, "in_progress"), run(903, "completed", "cancelled"), run(904, "queued"), run(899, "in_progress")], 901)?.id, 904);
  assert.equal(githubWorkflowRunSuccessor([run(900, "in_progress")], 901), undefined);
});

test("followed run updates in place across running, failed, redelivery, re-run attempt 2, and unrelated runs", async () => {
  const h = harness([runRoute]);
  assert.equal((await dispatchProductGitHubWebhook(runEvent("in_progress"), h.dependencies)).delivered, 1);
  assert.equal(h.commands.length + h.woken.length, 0);
  assert.equal(h.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "running");

  assert.equal((await dispatchProductGitHubWebhook(runEvent("completed"), h.dependencies)).delivered, 1);
  assert.equal(h.upserted[1].mode, "edited");
  assert.equal(h.upserted[1].messageId, "app:github:run:901:channel-1");
  assert.equal(h.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "failed");
  assert.equal(h.appended.length, 0);
  assert.equal(h.woken[0].sourceMessageId, "app:github:run:901:channel-1");
  assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.relationId, input.principal.id]), [["remove-relation", "run-relation", "user-1"]]);

  await dispatchProductGitHubWebhook(runEvent("completed", {}, "d-again"), h.dependencies);
  assert.equal(h.woken.length, 1);

  await dispatchProductGitHubWebhook(runEvent("completed", { run_attempt: 2, conclusion: "success" }, "d-2"), h.dependencies);
  assert.equal(h.upserted.at(-1).outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "passed");
  assert.equal(h.woken.length, 2);

  assert.equal((await dispatchProductGitHubWebhook(runEvent("completed", { id: 902 }), h.dependencies)).delivered, 0);
});

test("cancelled run hands off in-place or across commits, prevents late reopen, and repairs partial retries", async () => {
  const subscribedRoute = { ...runRoute, features: ["status", "subscriber:inst-release-1"] };
  const h = harness([subscribedRoute]);
  const asked = [];
  h.dependencies.successor = async (_env, input) => (asked.push(input), {
    id: 905, status: "queued", conclusion: "",
    name: "Production Release train from 6507b9f25e46e9571f9d6db6d7c395dc9852aa1c",
    runNumber: 90, url: "https://github.com/acme/app/actions/runs/905",
  });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled", workflow_id: 7, head_branch: "main" }), h.dependencies);
  assert.deepEqual(asked.map(({ spaceId, actorUserId, owner, repo }) => [spaceId, actorUserId, owner, repo]), [["space-1", "user-1", "acme", "app"]]);
  const fact = h.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun;
  assert.equal(fact.state, "running");
  assert.equal(fact.runs[0].status, "handed_off");
  assert.equal(fact.runs[1].name, "Production Release train from 6507b9f");
  assert.ok(h.commands[0].input.features.includes("subscriber:inst-release-1"));
  assert.ok(h.commands[0].input.features.includes("block:app:github:run:901:channel-1"));
  assert.equal(h.woken.length, 0);

  // Completed replacement settles immediately; unreadable replacement settles as cancelled.
  const done = harness([subscribedRoute]);
  done.dependencies.successor = async () => ({ id: 905, status: "completed", conclusion: "success", name: "Release cli", runNumber: 90, url: "https://github.com/acme/app/actions/runs/905" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), done.dependencies);
  assert.equal(done.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "passed");
  assert.equal(done.woken[0].targetInstanceId, "inst-release-1");

  const alone = harness([runRoute]);
  alone.dependencies.successor = async () => { throw new Error("github_api_403"); };
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled" }), alone.dependencies);
  assert.equal(alone.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.state, "cancelled");

  // Cross-commit handoff isolates old vs new commit blocks and carries anchor.
  const cross = releaseHandoff();
  await dispatchProductGitHubWebhook(cross.cancel, cross.dependencies);
  const blockOf = (sha) => cross.blocks.get(`channel-1:app:github:commit:acme/app@${sha}:channel-1`);
  const old = blockOf("351b538");
  assert.equal(old.appMetadata.xmatrixGitHubWorkflowRun.state, "cancelled");
  assert.doesNotMatch(old.body, /Train from 18ef9bf/u);
  assert.equal(blockOf("18ef9bf").appMetadata.xmatrixGitHubWorkflowRun.state, "running");
  const carried = cross.commands.find((c) => c.kind === "put-relation").input;
  assert.ok(carried.features.includes("anchor:under:work"));
  cross.routes.push({ ...runRoute, ...carried, relationId: "next" });
  for (const action of ["in_progress", "completed"]) await dispatchProductGitHubWebhook(cross.successorEvent(action), cross.dependencies);
  assert.equal(cross.blocks.size, 2);
  assert.equal(blockOf("351b538"), old);
  assert.deepEqual(blockOf("18ef9bf").appMetadata.xmatrixGitHubWorkflowRun.runs.map((r) => [r.runId, r.status]), [[905, "passed"]]);
  assert.deepEqual(cross.woken.map((w) => [w.sourceMessageId, w.targetInstanceId]), [[blockOf("18ef9bf").messageId, "inst-release"]]);

  // Finished replacement settles on its own commit; same-commit stays in one block.
  for (const sha of ["18ef9bf", "351b538"]) {
    const settled = releaseHandoff(sha, "failure");
    await dispatchProductGitHubWebhook(settled.cancel, settled.dependencies);
    assert.equal(settled.blocks.size, sha === "351b538" ? 1 : 2);
    assert.deepEqual(settled.woken.map((w) => w.sourceMessageId), [`app:github:commit:acme/app@${sha}:channel-1`]);
  }

  // Late handoff snapshot cannot reopen a successor already settled by its webhook.
  const late = releaseHandoff();
  late.routes.push({ ...runRoute, sourceRef: "github:run:acme/app#905", relationId: "direct" });
  await dispatchProductGitHubWebhook(late.successorEvent("completed"), late.dependencies);
  await dispatchProductGitHubWebhook(late.cancel, late.dependencies);
  const rows = [...late.blocks.values()].flatMap((b) => b.appMetadata.xmatrixGitHubWorkflowRun.runs);
  assert.deepEqual(rows.filter((r) => r.runId === 905).map((r) => r.status), ["passed"]);
  assert.equal(late.woken.length, 1);

  // Retried handoff repairs old inline copy and keeps route until both writes succeed.
  const repair = releaseHandoff("18ef9bf", "success");
  const oldId = "app:github:commit:acme/app@351b538:channel-1";
  const url = "https://github.com/acme/app/actions/runs/";
  repair.blocks.set(`channel-1:${oldId}`, {
    messageId: oldId, channelId: "channel-1", entityVersion: 1,
    appMetadata: { xmatrixGitHubWorkflowRun: {
      kind: "group", repository: "acme/app", commitSha: "351b538", state: "running",
      runs: [
        { runId: 900, name: "Intent", url: url + 900, status: "passed" },
        { runId: 901, name: "Train", url: url + 901, status: "handed_off", replacedByRunId: 905 },
        { runId: 905, name: "Train", url: url + 905, status: "running" },
      ],
    } },
  });
  await assert.rejects(dispatchProductGitHubWebhook(repair.cancel, {
    ...repair.dependencies,
    upsertFact: async (env, input) => {
      if (input.messageId !== oldId) throw new Error("second write failed");
      return repair.dependencies.upsertFact(env, input);
    },
  }), /second write failed/u);
  assert.equal(repair.commands.length, 0);
  await dispatchProductGitHubWebhook(repair.cancel, repair.dependencies);
  const fixed = repair.blocks.get(`channel-1:${oldId}`).appMetadata.xmatrixGitHubWorkflowRun;
  assert.deepEqual(fixed.runs.map((r) => r.runId), [900, 901]);
  assert.equal(fixed.state, "passed");
  assert.deepEqual(repair.commands.map((c) => c.kind), ["remove-relation"]);
});

test("commit-bound grouping, subscribeRunToWorkflowRun, and startedAt persistence across webhook, attempt 2, handoff, and initial subscribe", async () => {
  const sha = "5a840e2bf410162ca7f91cf8a833af805960effe";
  const groupH = harness([
    { ...runRoute, relationId: "r1", sourceRef: "github:run:acme/app#901" },
    { ...runRoute, relationId: "r2", sourceRef: "github:run:acme/app#902" },
  ]);
  await dispatchProductGitHubWebhook(runEvent("completed", { id: 901, event: "workflow_dispatch", head_branch: "main", head_sha: sha, display_title: `Production Release Intent beta hub at ${sha}`, conclusion: "success" }), groupH.dependencies);
  await dispatchProductGitHubWebhook(runEvent("completed", { id: 902, event: "workflow_dispatch", head_branch: "main", head_sha: sha, display_title: `Production Release train from ${sha}`, conclusion: "success" }), groupH.dependencies);
  assert.equal(groupH.blocks.size, 1);
  assert.equal(groupH.upserted[1].messageId, "app:github:commit:acme/app@5a840e2:channel-1");
  assert.equal(groupH.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs.length, 2);
  assert.match(groupH.upserted[1].outcome.body, /Commit `5a840e2`/u);

  const commands = [];
  const subInput = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1", commandId: "c-1", subscriberInstanceId: "channel-1:8", url: "https://github.com/acme/app/actions/runs/901" };
  const deps = (run, reach = true, extra = {}) => ({
    findConnection: async () => ({ id: "connection-1", status: "configured" }),
    installationFor: async () => { if (!reach) throw new Error("github_installation_missing"); },
    readRun: async () => run,
    command: async (_env, kind, input) => void commands.push({ kind, input }),
    ...extra,
  });
  const running = { status: "in_progress", conclusion: "", name: "Release cli", runNumber: 88, url: "https://github.com/acme/app/actions/runs/901", startedAt: "2026-12-12T21:00:05Z" };
  assert.deepEqual(await subscribeRunToWorkflowRun({}, subInput, deps(running)), {
    repository: "acme/app", runId: 901, subscription: "subscribed", blockMessageId: "app:github:run:901:channel-1",
    name: "Release cli", url: running.url,
  });
  assert.deepEqual(commands[0].input.features, ["status", "subscriber:channel-1:8"]);
  assert.equal((await subscribeRunToWorkflowRun({}, subInput, deps({ ...running, status: "completed", conclusion: "success" }))).subscription, "completed");
  assert.equal((await subscribeRunToWorkflowRun({}, subInput, deps(running, false))).subscription, "unreachable");

  const initStore = createInMemoryGitHubFactStore();
  await subscribeRunToWorkflowRun({}, { ...subInput, url: "https://github.com/acme/app/actions/runs/910" }, deps(running, true, { upsertFact: initStore.upsertFact }));
  assert.equal(initStore.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt, "2026-12-12T21:00:05Z");

  // Webhook startedAt -> attempt 2 -> successor startedAt.
  const startedH = harness([runRoute]);
  await dispatchProductGitHubWebhook(runEvent("in_progress", { run_started_at: "2026-12-12T20:55:00Z", created_at: "2026-12-12T20:54:50Z" }), startedH.dependencies);
  assert.equal(startedH.upserted[0].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt, "2026-12-12T20:55:00Z");
  await dispatchProductGitHubWebhook(runEvent("in_progress", { run_attempt: 2, run_started_at: "2026-12-12T21:02:00Z" }, "d-a2"), startedH.dependencies);
  assert.equal(startedH.upserted[1].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[0].startedAt, "2026-12-12T21:02:00Z");
  startedH.dependencies.successor = async () => ({ id: 909, status: "in_progress", conclusion: "", name: "Release cli", runNumber: 91, url: "https://github.com/acme/app/actions/runs/909", startedAt: "2026-12-12T21:04:10Z" });
  await dispatchProductGitHubWebhook(runEvent("completed", { conclusion: "cancelled", workflow_id: 7, head_branch: "main" }, "d-c"), startedH.dependencies);
  assert.equal(startedH.upserted[2].outcome.appMetadata.xmatrixGitHubWorkflowRun.runs[1].startedAt, "2026-12-12T21:04:10Z");
});
