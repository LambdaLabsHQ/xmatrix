import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import * as protocol from "@xmatrix/protocol";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const loadChannelAgentRoutes = await compileCommonJsSourceModule(
  new URL("../src/index-routes-channel-agent.ts", import.meta.url),
);
const loadAgentLaunchRoutes = await compileCommonJsSourceModule(
  new URL("../src/index-routes-agent-launch.ts", import.meta.url),
);

const AGENT_RUN = {
  runId: "run-alpha",
  instanceId: "instance-alpha",
  agentId: "agent-alpha",
  agentName: "codex",
  channelId: "channel-own",
  ownerUserId: "owner-1",
  spaceId: "space-own",
  executionKey: "exec-alpha",
  permissions: [],
};

function createDelegationStub(denyChannels) {
  const delegationChecks = [];
  const agentRunDelegationDenied = async (_env, run, channelIds) => {
    delegationChecks.push({ runId: run.runId, channelIds });
    if (channelIds.some((id) => denyChannels.has(id))) {
      return Response.json(
        { error: "Agent Run does not have access to this Channel", code: "forbidden" },
        { status: 403 },
      );
    }
    return null;
  };
  return { delegationChecks, agentRunDelegationDenied };
}

function createReconcileFixture({ denyChannels = new Set(["channel-other-space"]) } = {}) {
  const { delegationChecks, agentRunDelegationDenied } = createDelegationStub(denyChannels);
  const portCreations = [];
  const reconcileCalls = [];
  const actionCalls = [];
  const noop = () => {};

  const app = new Hono();
  const routeModule = loadChannelAgentRoutes((specifier) => {
    switch (specifier) {
      case "@xmatrix/protocol":
        return protocol;
      case "@xmatrix/core-mbt":
        return {
          spaceAgentRunChannelCreateAllowed: () => true,
          spaceAgentRunChannelMoveAllowed: () => true,
        };
      case "@xmatrix/db":
        return { ControlError: Error, PostgresAgentChannelAccessRepository: class {} };
      case "./index-routes-channel-metadata.js":
        return { registerChannelMetadataRoutes: noop };
      case "./index-routes-summon-decision":
        return { registerSummonDecisionRoutes: noop };
      case "./index-routes-agent-launch":
        return { registerAgentLaunchRoutes: noop };
      case "./index-routes-message-receipt":
        return { registerMessageReceiptRoutes: noop };
      case "./channel-catalog-paging-routes":
        return { registerChannelCatalogPagingRoutes: noop };
      case "./index-routes-relay-storage":
        return { registerRelayStorageRoutes: noop };
      case "./index-routes-channel-messages":
        return { registerChannelMessageRoutes: noop };
      case "./index-routes-channel-document":
        return { registerChannelDocumentRoutes: noop };
      case "./index-routes-observability-memory":
        return { registerObservabilityMemoryRoutes: noop };
      case "./runtime-transport/domain-socket-route":
        return { PUBLIC_DOMAIN_SOCKET_PATHS: [], routeDomainSocket: noop };
      case "./index-shared":
        return {
          requireAuth: async (req) =>
            req.headers.get("authorization") === "Bearer human"
              ? { id: "owner-1", email: "owner@example.test", name: "Owner" }
              : { id: "owner-1", email: "owner@example.test", name: "Owner", agentRun: AGENT_RUN },
          requireMachineDaemonAuth: async () => {
            throw new Error("unused");
          },
          actorUserId: (user) => user.agentRun?.ownerUserId || user.id,
          getRelayRuntime: () => ({}),
          productCommandId: () => "cmd-1",
          privateResponse: (res) => res,
          hasMeaningfulProductField: () => false,
          jsonErrors: (_c, fn) => fn(),
          requestErrorResponse: (c, error) => c.json({ error: String(error) }, 500),
        };
      case "./agent-run-channel-delegation":
        return {
          agentRunCreatedByMetadata: () => ({}),
          agentRunDelegationDenied,
        };
      case "./channel-collaborators-reconcile":
        return {
          createChannelCollaboratorReconcilePort: (input) => {
            portCreations.push(input);
            return { channelId: input.channelId, actorUserId: input.actorUserId };
          },
          reconcileChannelCollaborators: async (input) => {
            reconcileCalls.push(input);
            return { status: 200, body: { ok: true, applied: [] } };
          },
          reconcileChannelCollaboratorAction: async (input) => {
            actionCalls.push(input);
            return { status: 200, body: { ok: true, applied: [] } };
          },
        };
      default:
        return new Proxy({}, { get: () => noop });
    }
  });
  routeModule.registerIndexRoutesChannelAgent(app);

  return {
    delegationChecks,
    portCreations,
    reconcileCalls,
    actionCalls,
    reconcile: (channelId, body, token = "agent") =>
      app.request(
        `/api/channels/${channelId}/collaborators/reconcile`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        },
        {},
      ),
  };
}

function createAgentLaunchFixture({ denyChannels = new Set(["channel-other-space"]) } = {}) {
  const { delegationChecks, agentRunDelegationDenied } = createDelegationStub(denyChannels);
  const queryCalls = [];
  const retryCalls = [];
  const dispatchCalls = [];
  const noop = () => {};

  const app = new Hono();
  const routeModule = loadAgentLaunchRoutes((specifier) => {
    switch (specifier) {
      case "hono":
        return { Hono };
      case "./index-routes-quota-retry":
        return { registerQuotaRetryRoutes: noop };
      case "./index-routes-agent-reborn":
        return { registerAgentRebornRoutes: noop };
      case "./index-routes-agent-registration":
        return { registerAgentRegistrationRoutes: noop };
      case "./index-routes-agent-routing":
        return { registerAgentRoutingRoutes: noop };
      case "./index-shared":
        return {
          actorUserId: (user) => user.agentRun?.ownerUserId || user.id,
          requireAuth: async (req) =>
            req.headers.get("authorization") === "Bearer human"
              ? { id: "owner-1" }
              : { id: "owner-1", agentRun: AGENT_RUN },
          requireHumanAuth: (user) => user,
          jsonErrors: (_c, fn) => fn(),
        };
      case "./agent-run-channel-delegation":
        return { agentRunDelegationDenied };
      case "./runtime":
      case "./runtime-repository":
        return {
          runtimePlacement: () => ({}),
          runtimeRepository: () => ({
            queryAgentLaunches: async (input) => {
              queryCalls.push(input);
              return { launches: [] };
            },
            retryAgentLaunch: async (input) => {
              retryCalls.push(input);
              return { ok: true };
            },
          }),
        };
      case "./postgres-message-authority":
        return {
          postgresCachedMessageRoute: async (_env, channelId) => ({
            placement: { spaceId: "space-1", channelId },
            fromCache: false,
          }),
          evictCachedMessageRoute: noop,
        };
      case "./postgres-agent-launch-publish":
        return {
          dispatchPreparedAgentLaunches: async (input) => {
            dispatchCalls.push(input);
          },
        };
      default:
        return new Proxy({}, { get: () => noop });
    }
  });
  routeModule.registerAgentLaunchRoutes(app);

  return {
    delegationChecks,
    queryCalls,
    retryCalls,
    dispatchCalls,
    query: (channelId, token = "agent") =>
      app.request(
        `/api/channels/${channelId}/agent-launches/query`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ sourceMessageIds: ["msg-1"] }),
        },
        {},
      ),
    retry: (launchId, channelId, token = "agent") =>
      app.request(
        `/api/agent-launches/${launchId}/retry`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ channelId }),
        },
        {},
      ),
  };
}

test("POST /api/channels/:channelId/collaborators/reconcile refuses Agent Runs outside delegated Channel access", async () => {
  const f = createReconcileFixture();

  const declRes = await f.reconcile("channel-other-space", { declaration: "" }, "agent");
  assert.equal(declRes.status, 403);
  const actionRes = await f.reconcile(
    "channel-other-space",
    { action: { kind: "stop_all" } },
    "agent",
  );
  assert.equal(actionRes.status, 403);

  assert.deepEqual(f.delegationChecks, [
    { runId: "run-alpha", channelIds: ["channel-other-space"] },
    { runId: "run-alpha", channelIds: ["channel-other-space"] },
  ]);
  assert.equal(f.portCreations.length, 0);
  assert.equal(f.reconcileCalls.length, 0);
  assert.equal(f.actionCalls.length, 0);
});

test("POST /api/channels/:channelId/collaborators/reconcile permits delegated Agent Run declarations and keeps imperative actions Human-only", async () => {
  const f = createReconcileFixture();

  const declRes = await f.reconcile("channel-own", { declaration: "@codex:1" }, "agent");
  assert.equal(declRes.status, 200);
  assert.deepEqual(f.delegationChecks, [{ runId: "run-alpha", channelIds: ["channel-own"] }]);
  assert.equal(f.portCreations.length, 1);
  assert.equal(f.portCreations[0].actorUserId, "owner-1");
  assert.equal(f.reconcileCalls.length, 1);

  const imperativeRes = await f.reconcile("channel-own", { action: { kind: "stop_all" } }, "agent");
  assert.equal(imperativeRes.status, 403);
  assert.equal(
    (await imperativeRes.json()).code,
    protocol.CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
  );
  assert.equal(f.actionCalls.length, 0);
});

test("POST /api/channels/:channelId/collaborators/reconcile allows Human callers without Agent Run delegation", async () => {
  const f = createReconcileFixture();

  const declRes = await f.reconcile("channel-other-space", { declaration: "@codex:1" }, "human");
  assert.equal(declRes.status, 200);
  const actionRes = await f.reconcile("channel-other-space", { action: { kind: "stop_all" } }, "human");
  assert.equal(actionRes.status, 200);

  assert.equal(f.delegationChecks.length, 0);
  assert.equal(f.reconcileCalls.length, 1);
  assert.equal(f.actionCalls.length, 1);
});

test("self identity only comes from the active Run in its own Channel", async () => {
  const f = createReconcileFixture();
  const request = { declaration: "self effort:high", selfInstanceId: "someone-else" };
  await f.reconcile("channel-own", request, "agent");
  await f.reconcile("channel-own", request, "human");
  await f.reconcile("channel-elsewhere", request, "agent");
  assert.deepEqual(f.reconcileCalls.map(call => call.selfInstanceId), [AGENT_RUN.instanceId, undefined, undefined]);
});

test("agent-launch query and retry routes refuse Agent Runs outside delegated Channel access", async () => {
  const f = createAgentLaunchFixture();

  const deniedQuery = await f.query("channel-other-space", "agent");
  assert.equal(deniedQuery.status, 403);
  const deniedRetry = await f.retry("launch-1", "channel-other-space", "agent");
  assert.equal(deniedRetry.status, 403);
  assert.equal(f.queryCalls.length, 0);
  assert.equal(f.retryCalls.length, 0);
  assert.equal(f.dispatchCalls.length, 0);

  const humanQuery = await f.query("channel-other-space", "human");
  assert.equal(humanQuery.status, 200);
  const humanRetry = await f.retry("launch-1", "channel-other-space", "human");
  assert.equal(humanRetry.status, 200);
  assert.equal(f.queryCalls.length, 1);
  assert.equal(f.retryCalls.length, 1);
  assert.equal(f.dispatchCalls.length, 1);
});
