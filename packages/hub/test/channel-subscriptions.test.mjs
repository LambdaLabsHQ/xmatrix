import assert from "node:assert/strict";
import { test } from "node:test";
import { GITHUB_REPOSITORY_FEATURES } from "@xmatrix/protocol";
import { executeAppConnectorProviderAction } from "../src/app-connectors.ts";
import {
  ChannelSubscriptionNotFoundError,
  listChannelSubscriptions,
  parseChannelSubscriptionTarget,
  parsePullRequestUnsubscribeTarget,
  parseWorkflowRunUnsubscribeTarget,
  unsubscribeChannelSubscription,
} from "../src/channel-subscriptions.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { githubIssueUnsubscribeFeaturesFromCommand } from "../src/github-subscription-domain.ts";

const FIXTURE_RELATIONS = [
  {
    id: "rel-pr",
    connectionId: "sp-1:github",
    spaceId: "sp-1",
    channelId: "ch-1",
    kind: "issue",
    source: "github:issue:lambdalabshq/xmatrix#3434",
    features: ["pulls", "comments", "reviews", "checks"],
    updatedAt: "2026-12-18T00:00:00Z",
  },
  {
    id: "rel-asc",
    connectionId: "sp-1:appstoreconnect",
    spaceId: "sp-1",
    channelId: "ch-1",
    kind: "repository",
    source: "appstoreconnect:sh.xmatrix.app",
    features: ["build_upload", "testflight_feedback"],
    updatedAt: "2026-12-18T00:00:00Z",
  },
];

function runUnsubscribe(target, options = {}) {
  const {
    commandId = "cmd-1",
    requireExisting = false,
    commands = [],
    remainingRoutes = 0,
    sync,
  } = options;
  return unsubscribeChannelSubscription(
    {},
    { channelId: "ch-1", actorUserId: "user-1", commandId, target, requireExisting },
    {
      listRelations: async () => FIXTURE_RELATIONS,
      command: async (_env, kind, input) => {
        commands.push({ kind, input });
        return { ok: true };
      },
      providerFor: sync ? () => ({ id: "appstoreconnect", subscriptions: { sync } }) : () => undefined,
      remainingRoutes: async () => remainingRoutes,
      readCredentials: async () => ({ ingressKey: "k" }),
    },
  );
}

test("parseChannelSubscriptionTarget normalizes URLs, shorthands, Space feeds, and connector sources", () => {
  assert.deepEqual(
    parseChannelSubscriptionTarget({ relationId: "rel-1" }),
    { ok: true, relationId: "rel-1" },
  );

  assert.deepEqual(
    parseChannelSubscriptionTarget({ url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3434" }),
    {
      ok: true,
      candidates: [{ providerId: "github", kind: "issue", source: "github:issue:lambdalabshq/xmatrix#3434" }],
    },
  );

  assert.deepEqual(
    parseChannelSubscriptionTarget({ url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/987654" }),
    {
      ok: true,
      candidates: [{ providerId: "github", kind: "workflow_run", source: "github:run:lambdalabshq/xmatrix#987654" }],
    },
  );

  assert.deepEqual(
    parseChannelSubscriptionTarget({ url: "https://github.com/LambdaLabsHQ/xmatrix" }),
    {
      ok: true,
      candidates: [{ providerId: "github", kind: "repository", source: "github:repo:lambdalabshq/xmatrix" }],
    },
  );

  assert.deepEqual(
    parseChannelSubscriptionTarget({ source: "space:flows" }),
    {
      ok: true,
      candidates: [{ providerId: "space", kind: "repository", source: "space:flows" }],
    },
  );

  assert.deepEqual(
    parseChannelSubscriptionTarget({ source: "space:pages" }),
    {
      ok: true,
      candidates: [{ providerId: "space", kind: "repository", source: "space:pages" }],
    },
  );

  const shorthand = parseChannelSubscriptionTarget({ source: "LambdaLabsHQ/xmatrix#3434" });
  assert.equal(shorthand.ok, true);
  assert.equal(shorthand.candidates[0]?.source, "github:issue:lambdalabshq/xmatrix#3434");

  const asc = parseChannelSubscriptionTarget({ source: "appstoreconnect:sh.xmatrix.app" });
  assert.equal(asc.ok, true);
  assert.deepEqual(asc.candidates[0], {
    providerId: "appstoreconnect",
    kind: undefined,
    source: "appstoreconnect:sh.xmatrix.app",
  });

  const providerBare = parseChannelSubscriptionTarget({
    providerId: "appstoreconnect",
    source: "sh.xmatrix.app",
  });
  assert.equal(providerBare.ok, true);
  assert.equal(providerBare.candidates[0]?.source, "appstoreconnect:sh.xmatrix.app");

  assert.equal(parseChannelSubscriptionTarget({}).ok, false);
  assert.equal(parseChannelSubscriptionTarget({ source: "a:b", kind: "bogus" }).ok, false);
});

test("strict PR and workflow run unsubscribe URL parsers validate and normalize", () => {
  assert.deepEqual(
    parsePullRequestUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/pull/3434"),
    {
      repository: "LambdaLabsHQ/xmatrix",
      number: 3434,
      sourceRef: "github:issue:lambdalabshq/xmatrix#3434",
    },
  );
  assert.throws(() => parsePullRequestUnsubscribeTarget("https://example.com/not-a-pr"));

  assert.deepEqual(
    parseWorkflowRunUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/actions/runs/555"),
    {
      repository: "LambdaLabsHQ/xmatrix",
      runId: 555,
      sourceRef: "github:run:lambdalabshq/xmatrix#555",
    },
  );
  assert.throws(() => parseWorkflowRunUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/pull/1"));
});

test("listChannelSubscriptions projects relation id, provider metadata, kind, and source", async () => {
  const listed = await listChannelSubscriptions(
    {},
    { channelId: "ch-1", actorUserId: "user-1" },
    { listRelations: async () => FIXTURE_RELATIONS },
  );
  assert.equal(listed.length, 2);
  assert.equal(listed[0]?.id, "rel-pr");
  assert.equal(listed[0]?.providerId, "github");
  assert.equal(listed[0]?.kind, "issue");
  assert.equal(listed[1]?.id, "rel-asc");
  assert.equal(listed[1]?.providerId, "appstoreconnect");
  assert.equal(listed[1]?.source, "appstoreconnect:sh.xmatrix.app");
});

test("unsubscribeChannelSubscription removes PR relation and syncs provider cleanup on last Space route", async () => {
  const commands = [];
  const syncCalls = [];
  const recordSync = async (arg) => {
    syncCalls.push(arg);
    return undefined;
  };

  // 1. Remove PR by URL
  const prTarget = parseChannelSubscriptionTarget({
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3434",
  });
  assert.equal(prTarget.ok, true);
  const prResult = await runUnsubscribe(prTarget, { commandId: "cmd-1", commands });
  assert.deepEqual(prResult, {
    removed: true,
    subscription: "unsubscribed",
    relationId: "rel-pr",
    providerId: "github",
    kind: "issue",
    source: "github:issue:lambdalabshq/xmatrix#3434",
  });
  assert.equal(commands.length, 1);
  assert.equal(commands[0]?.kind, "remove-relation");
  assert.equal(commands[0]?.input.relationId, "rel-pr");

  // 2. Last route in Space -> calls sync(false)
  const ascResult = await runUnsubscribe(
    { ok: true, relationId: "rel-asc" },
    { commandId: "cmd-2", requireExisting: true, commands, remainingRoutes: 0, sync: recordSync },
  );
  assert.equal(ascResult.removed, true);
  assert.equal(syncCalls.length, 1);
  assert.equal(syncCalls[0]?.source, "sh.xmatrix.app");
  assert.equal(syncCalls[0]?.subscribed, false);

  // 3. Another channel still subscribes -> skips sync(false)
  syncCalls.length = 0;
  await runUnsubscribe(
    { ok: true, relationId: "rel-asc" },
    { commandId: "cmd-3", remainingRoutes: 1, sync: recordSync },
  );
  assert.equal(syncCalls.length, 0);

  // 4. Remote cleanup error surfaces as warning while keeping removed: true
  const warnResult = await runUnsubscribe(
    { ok: true, relationId: "rel-asc" },
    {
      commandId: "cmd-4",
      remainingRoutes: 0,
      sync: async () => {
        throw new ProviderRequestError(502, "Apple unavailable");
      },
    },
  );
  assert.equal(warnResult.removed, true);
  assert.match(warnResult.warning ?? "", /Apple unavailable/u);

  // 5. Missing target: idempotent false without requireExisting, throws 404 with requireExisting
  const missingTarget = parseChannelSubscriptionTarget({
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/9999",
  });
  assert.deepEqual(
    await runUnsubscribe(missingTarget, { commandId: "cmd-5" }),
    { removed: false, subscription: "unsubscribed" },
  );
  await assert.rejects(
    () => runUnsubscribe({ ok: true, relationId: "rel-missing" }, { commandId: "cmd-6", requireExisting: true }),
    ChannelSubscriptionNotFoundError,
  );
});

test("@github:unsubscribe for PR/issue parses features and executes without GitHub snapshot fetch", async () => {
  assert.deepEqual(
    githubIssueUnsubscribeFeaturesFromCommand("@github:unsubscribe:lambdalabshq/xmatrix:#3434 reviews"),
    ["reviews"],
  );
  assert.deepEqual(
    githubIssueUnsubscribeFeaturesFromCommand("@github:unsubscribe:lambdalabshq/xmatrix:#3434"),
    [...GITHUB_REPOSITORY_FEATURES],
  );
  assert.deepEqual(
    githubIssueUnsubscribeFeaturesFromCommand("@github:unsubscribe:lambdalabshq/xmatrix:#3434 all"),
    [...GITHUB_REPOSITORY_FEATURES],
  );

  const actionResult = await executeAppConnectorProviderAction({
    env: {},
    mention: { appId: "github", actionId: "unsubscribe", raw: "@github:unsubscribe:lambdalabshq/xmatrix:#3434" },
    message: {
      messageId: "m-1",
      channelId: "ch-1",
      body: "@github:unsubscribe:lambdalabshq/xmatrix:#3434",
    },
    connection: {
      id: "sp-1:github",
      spaceId: "sp-1",
      providerId: "github",
      providerName: "GitHub",
      status: "configured",
      authMode: "oauth",
      scopes: [],
      secretRefs: [],
      capabilities: [],
      channelIds: [],
      createdBy: "u-1",
      createdAt: "2026-12-18T00:00:00Z",
      updatedAt: "2026-12-18T00:00:00Z",
    },
  });
  assert.equal(actionResult.type, "github_unsubscribe_issue");
  assert.equal(actionResult.issue.ref.owner, "lambdalabshq");
  assert.equal(actionResult.issue.ref.repo, "xmatrix");
  assert.equal(actionResult.issue.ref.issueNumber, 3434);
});
