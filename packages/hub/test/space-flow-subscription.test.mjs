import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import {
  pagePublishGateStatus,
  spaceAgentRunChannelCreateAllowed,
  spaceAgentRunChannelMoveAllowed,
  spaceGovernanceParticipationDecision,
  workspaceLaunchTargetAllowed,
} from "@xmatrix/core-mbt";
import {
  CrossSpaceReadError,
  isReplayedSpaceControlResult,
  markReplayedSpaceControlResult,
  PostgresSpaceControlRepository,
} from "@xmatrix/db";
import {
  blockFoldOf,
  isQuietMessage,
  mergeSpaceFlowFeedFact,
  parseConnectorInvocation,
  SPACE_CONNECTOR,
  SPACE_PAGE_SOURCE,
  spaceFlowFeedFactOf,
  spacePageFeedFactOf,
} from "@xmatrix/protocol";

import { connectorForCommand } from "../src/connectors/registry.ts";
import { nextSubscriptionFeatures, parseConnectorSubscription } from "../src/connectors/subscription-parse.ts";
import { crossSpaceRetryOwner } from "../src/cross-space-read.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { postgresControlErrorResponse } from "../src/postgres-authority-http.ts";
import {
  etagMatchesHeader,
  notifyPublicShareIndexNow,
  publicShareHeadResponse,
  publicShareHeaders,
} from "../src/public-share-http.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { SpaceDeletionClock } from "../src/space-deletion-clock.ts";
import { purgeDeletedSpace } from "../src/space-deletion-purge.ts";
import { readSpaceFanoutChannelCatalog } from "../src/space-fanout-channel-catalog.ts";
import {
  fanoutSpaceFlowCatalogEvent,
  fanoutSpacePageSummaryEvent,
  flushDueSpaceFeedWakes,
  notifySubscribedSpaceFlowSnapshot,
  notifySubscribedSpacePageSnapshot,
} from "../src/space-flow-subscription.ts";
import { spaceIdFromInviteToken, spaceInviteAuthorityScope } from "../src/space-invite-token.ts";
import {
  buildSpaceLiveOverviewPrompt,
  SPACE_LIVE_OVERVIEW_BASELINE_PROMPT,
  spaceLiveOverviewChannelId,
  spaceLiveOverviewConfigOf,
  withSpaceLiveOverviewConfig,
} from "../src/space-live-overview.ts";
import { configureChannel, createChannel } from "../src/spaces.ts";
import { isXmatrixOwnedDirectory } from "../src/workspace-path-policy.ts";
import { AGENT_RUN } from "./support/agent-run-routes.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";
import { forAll } from "./support/property.mjs";

const postgresEnv = {
  RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

test("Space flow/page subscriptions parse commands, fan out quiet folded blocks, coalesce cooldowns, and skip replays", async (t) => {
  // 1. Subscribe/unsubscribe parsing & Agent Run HTTP allowlist.
  const cmd = "@space:subscribe:flows";
  assert.equal(parseConnectorInvocation(cmd)?.provider, "space");
  assert.equal(connectorForCommand(cmd)?.id, "space");
  const stmt = parseConnectorSubscription(SPACE_CONNECTOR, cmd);
  assert.equal(stmt.sourceRef, "space:flows");
  assert.deepEqual(parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:*"), stmt);
  const feats = nextSubscriptionFeatures(SPACE_CONNECTOR, [], stmt);
  assert.deepEqual(feats, ["updates"]);
  assert.deepEqual(nextSubscriptionFeatures(SPACE_CONNECTOR, feats, parseConnectorSubscription(SPACE_CONNECTOR, "@space:unsubscribe:flows")), []);
  assert.equal(parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:pages").sourceRef, SPACE_PAGE_SOURCE);
  assert.equal(parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:private").ok, false);
  const principal = { runId: "r1", agentId: "a1", ownerUserId: "u1", spaceId: "s1", channelId: "ch-1" };
  assert.deepEqual(["POST", "DELETE"].map((m) => agentRunHttpRouteAllowed(new Request("https://hub.invalid/api/channels/ch-1/space-flows", { method: m }), principal)), [true, true]);

  // 2. Closed flows and subscriber cycles blocked; open flow persists folded quiet block.
  const upserts = [], cleanups = [];
  let queries = 0;
  const repo = {
    async connectorEventRoutes({ originChannelId }) {
      queries += 1;
      const r = { spaceId: "sp-1", channelId: "overview-1", features: ["updates"], authorityRootUserId: "user-1" };
      return originChannelId === "overview-2" ? [] : [r, { ...r, features: [] }, { ...r, spaceId: "elsewhere" }];
    },
  };
  const upsertFact = async (_e, input) => {
    const outcome = input.merge(undefined);
    upserts.push({ input, outcome });
    return { ok: true, mode: "edited", messageId: input.messageId, outcome, wokenLiveInstanceIds: ["overview-1:1"], wokenInstanceIds: ["overview-1:1"] };
  };
  const closed = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, { requestId: "r1", event: { spaceId: "sp-1", sourceChannelId: "sec", sourceChannelName: "S", sourceChannelMode: "closed", kind: "summary", summary: "x", at: "2026-12-15T21:00:00.000Z" } }, { upsertFact });
  assert.deepEqual([closed.notifiedChannelIds, queries], [[], 0]);
  const cyclic = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, { requestId: "r2", event: { spaceId: "sp-1", sourceChannelId: "overview-2", sourceChannelName: "O2", sourceChannelMode: "open", kind: "summary", summary: "x", at: "2026-12-15T21:01:00.000Z" } }, { upsertFact });
  assert.deepEqual([cyclic.notifiedChannelIds, queries], [[], 1]);
  const open = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, { requestId: "r3", event: { spaceId: "sp-1", sourceChannelId: "work-1", sourceChannelName: "Train", sourceChannelMode: "open", kind: "summary", summary: "Merged PR #3504", at: "2026-12-15T21:02:00.000Z" } },
    { upsertFact, cleanupLegacyBlock: async (_e, i) => (cleanups.push(i), true) });
  assert.deepEqual([open.notifiedChannelIds, open.wokenInstanceIds, cleanups.length], [["overview-1"], ["overview-1:1"], 1]);
  assert.equal(isQuietMessage(upserts[0].outcome.appMetadata), true);
  assert.equal(blockFoldOf(upserts[0].outcome.appMetadata)?.defaultCollapsed, true);
  assert.ok(spaceFlowFeedFactOf(upserts[0].outcome.appMetadata));

  // Snapshot seeding.
  const seed = await notifySubscribedSpaceFlowSnapshot(postgresEnv, { commandId: "c", spaceId: "sp-1", channelId: "overview-1", actorUserId: "user-1", at: "2026-12-16T08:00:00.000Z" },
    { listRecentFlows: async () => [{ channelId: "work-1", name: "Work", summary: "Shipped", updatedAt: "2026-12-16T07:55:00.000Z" }], upsertFact });
  assert.deepEqual(seed.wokenInstanceIds, ["overview-1:1"]);

  // 3. Transport delivers quiet live source update without DB window read or interrupting active turn.
  const sent = [];
  let docReads = 0;
  const transport = new AgentInstanceRuntimeTransport({ authenticate: async () => null, readDocumentWindows: async () => (docReads += 1, new Map()) });
  const now = new Date().toISOString();
  assert.equal(transport.rehydrate({ readyState: 1, send: (raw) => sent.push(JSON.parse(raw)), close() {} }, {
    version: 1, domain: "agent_instance", expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: {
      principal: { ownerUserId: "u1", agentId: "a", agentName: "antigravity", spaceId: "sp-1", runId: "overview-1:1#1", executionKey: "overview-1:1", channelId: "overview-1", machineId: "m1", hostId: "h1" },
      run: { runId: "overview-1:1#1", agentId: "a", instanceId: "overview-1:1", executionKey: "overview-1:1", channelId: "overview-1", channelInstanceId: "1", machineId: "m1", hostId: "h1", status: "running", instanceStatus: "idle" },
      connectedAt: now, lastSeenAt: now, clientVersion: "5.1.19", clientProtocolVersion: 2,
    },
  }), true);
  const fact = mergeSpaceFlowFeedFact(undefined, { spaceId: "sp-1", at: "2026-12-16T08:00:00.000Z", item: { channelId: "work-1", name: "Work", kind: "summary", summary: "Updated", at: "2026-12-16T08:00:00.000Z" } });
  const parsed = parseAgentChannelLiveDelivery({
    channelId: "overview-1", messageId: "app:xmatrix:source:space-flows:overview-1", sequence: 1, deliveryKind: "update", entityVersion: 2,
    sentAt: "2026-12-16T08:00:00.000Z", editedAt: "2026-12-16T08:00:00.000Z", body: fact.body,
    from: { kind: "system", id: "xmatrix-system", identityId: "xmatrix-system", label: "xMatrix", userId: "", email: "" },
    metadata: fact.appMetadata, wakeAllLiveAgents: true,
  });
  assert.deepEqual((await transport.deliverChannelMessage(parsed)).wokenInstanceIds, ["overview-1:1"]);
  assert.deepEqual([docReads, sent.map((s) => s.type), sent[1].interruptRequested], [0, ["channel_message_updated", "channel_message_received"], undefined]);

  // 4. Coalescing cooldown & page summary events + flushDueSpaceFeedWakes + urgent problem bypass.
  const store = createInMemoryGitHubFactStore({ wokenLiveInstanceIds: ["overview:1"] });
  const flowRepo = { connectorEventRoutes: async () => [{ spaceId: "sp", channelId: "overview", features: ["updates"], authorityRootUserId: "owner" }] };
  const pubFlow = (id, summary, at) => fanoutSpaceFlowCatalogEvent(postgresEnv, flowRepo, { requestId: id, event: { spaceId: "sp", sourceChannelId: "flow", sourceChannelName: "W", sourceChannelMode: "open", kind: "summary", summary, at } }, { upsertFact: store.upsertAppFact, cleanupLegacyBlock: async () => true });
  await pubFlow("1", "Changed", "2026-12-16T08:00:00.000Z");
  await pubFlow("2", "Drafting", "2026-12-16T08:00:30.000Z");
  await pubFlow("3", "Shipped", "2026-12-16T08:05:00.000Z");
  await pubFlow("4", "Shipped", "2026-12-16T08:05:10.000Z");
  assert.deepEqual(store.published.map((f) => Boolean(f.wakeAllLiveAgents)), [true, false, true]);
  assert.equal(store.woken.length, 2);

  const pageStore = createInMemoryGitHubFactStore();
  const pageRepo = { connectorEventRoutes: async () => [{ spaceId: "sp-1", channelId: "overview-1", features: ["updates"], authorityRootUserId: "user-1" }] };
  await notifySubscribedSpacePageSnapshot(postgresEnv, { commandId: "s", spaceId: "sp-1", channelId: "overview-1", actorUserId: "user-1", at: "2026-12-18T08:00:00.000Z" },
    { listRecentPages: async () => [{ spaceId: "sp-1", pageId: "pg-1", title: "Runbook", revision: 3, summary: "Healthy", at: "2026-12-18T07:50:00.000Z" }], upsertFact: pageStore.upsertAppFact });
  await fanoutSpacePageSummaryEvent(postgresEnv, pageRepo, { requestId: "r", event: { spaceId: "sp-1", pageId: "pg-2", title: "Growth", revision: 5, summary: "Metrics", resultKind: "number", resultText: "WAU 18", at: "2026-12-18T08:01:00.000Z" } }, { upsertFact: pageStore.upsertAppFact });
  const listRoutes = async () => [{ spaceId: "sp-1", channelId: "overview-1", sourceRef: SPACE_PAGE_SOURCE, authorityRootUserId: "user-1", features: ["updates"] }];
  assert.deepEqual((await flushDueSpaceFeedWakes(postgresEnv, { nowIso: () => "2026-12-18T08:02:00.000Z", listRoutes, upsertFact: pageStore.upsertAppFact })).flushedChannelIds, []);
  assert.deepEqual((await flushDueSpaceFeedWakes(postgresEnv, { nowIso: () => "2026-12-18T08:03:30.000Z", listRoutes, upsertFact: pageStore.upsertAppFact })).flushedChannelIds, ["overview-1"]);
  await fanoutSpacePageSummaryEvent(postgresEnv, pageRepo, { requestId: "p", event: { spaceId: "sp-1", pageId: "pg-3", title: "Stability", revision: 9, summary: "Exhausted", resultKind: "problem", resultText: "Shard-0 exhausted", at: "2026-12-18T08:04:00.000Z" } }, { upsertFact: pageStore.upsertAppFact });
  assert.equal(pageStore.woken.length, 3);
  assert.ok(spacePageFeedFactOf(pageStore.blocks.get("overview-1:app:xmatrix:source:space-pages:overview-1")?.appMetadata));

  // 5. createChannel / configureChannel piggyback fanout and skip idempotent replays.
  const catalogPublishes = [], flowEvents = [];
  let createCalls = 0, mutateCalls = 0;
  t.mock.method(PostgresSpaceControlRepository.prototype, "createChannel", async ({ channelId, spaceId, name, mode }) => {
    createCalls += 1;
    const res = { id: channelId, createdAt: "2026-12-16T09:19:44.000Z", channel: { id: channelId, spaceId, name, mode } };
    return createCalls === 2 ? markReplayedSpaceControlResult(res) : res;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async ({ spaceIds }) => spaceIds.map((spaceId) => ({ spaceId, revision: 9, recipientUserIds: ["human-1"] })));
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async ({ channelId }) => {
    mutateCalls += 1;
    const res = { entityId: channelId, entityVersion: 2 };
    return mutateCalls > 1 ? markReplayedSpaceControlResult(res) : res;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => ({ channel: { id: "work-1", spaceId: "space-1", name: "Work", mode: "open", summary: "Updated" } }));
  const deps = { database: { cacheMode: "disabled" }, publishCatalogChanges: async (c) => void catalogPublishes.push(c), fanoutSpaceFlowEvent: async (e) => void flowEvents.push(e) };
  const c1 = await createChannel(postgresEnv, { commandId: "c1", channelId: "work-1", spaceId: "space-1", name: "Work", mode: "open", principal: { kind: "user", id: "h1" } }, deps);
  const c2 = await createChannel(postgresEnv, { commandId: "c1", channelId: "work-1", spaceId: "space-1", name: "Work", mode: "open", principal: { kind: "user", id: "h1" } }, deps);
  await createChannel(postgresEnv, { commandId: "c2", channelId: "priv", spaceId: "space-1", name: "P", mode: "closed", principal: { kind: "user", id: "h1" } }, deps);
  await configureChannel(postgresEnv, { commandId: "a1", actorUserId: "h1", channelId: "work-1", summary: "Updated", at: "2026-12-16T09:20:00.000Z" }, deps);
  await configureChannel(postgresEnv, { commandId: "a1", actorUserId: "h1", channelId: "work-1", summary: "Updated", at: "2026-12-16T09:21:00.000Z" }, deps);
  assert.deepEqual([isReplayedSpaceControlResult(c1), isReplayedSpaceControlResult(c2), catalogPublishes.length, flowEvents.length], [false, true, 5, 2]);
});

test("SpaceDeletionClock and purgeDeletedSpace manage alarms, recovery, object/row steps, and time budgets", async () => {
  const clockFix = (purge, now = () => 1_000) => {
    let stored, alarm = null;
    const storage = { get: async () => stored, put: async (_k, v) => { stored = v; }, getAlarm: async () => alarm, setAlarm: async (a) => { alarm = a; }, deleteAlarm: async () => { alarm = null; } };
    return { clock: new SpaceDeletionClock(storage, purge, now), alarm: () => alarm };
  };
  const f = clockFix(async (s) => (assert.equal(s, "space"), 900_000));
  await f.clock.arm("space", 500_000);
  await assert.rejects(f.clock.arm("other", 1), /mismatch/u);
  await f.clock.arm("space", 700_000);
  assert.equal(f.alarm(), 500_000);
  await f.clock.alarm();
  assert.equal(f.alarm(), 900_000);

  const failC = clockFix(async () => { throw new Error("db down"); });
  await failC.clock.arm("space", 1_000);
  await assert.rejects(failC.clock.alarm());
  assert.equal(failC.alarm(), 301_000);

  let finish, started;
  const pending = new Promise((r) => { finish = r; }), entered = new Promise((r) => { started = r; });
  const raceC = clockFix(async () => (started(), await pending, null));
  await raceC.clock.arm("space", 1_000);
  const running = raceC.clock.alarm();
  await entered;
  await raceC.clock.arm("space", 604_801_000);
  finish();
  await running;
  assert.equal(raceC.alarm(), 604_801_000);

  const recorded = [], deleted = [];
  const steps = [
    { status: "objects", objectKeys: ["restricted/a/1"], cursor: "restricted/a/1", exhausted: false },
    { status: "objects", objectKeys: [], cursor: "restricted/z", exhausted: true },
    { status: "rows", purgedRows: 2_000 }, { status: "rows", purgedRows: 12 },
  ];
  const spaces = { purgeSpaceStep: async () => steps.shift() ?? { status: "completed", deletion: {} }, recordSpacePurgeObjects: async (i) => (recorded.push(i), true) };
  assert.deepEqual(await purgeDeletedSpace({ spaces, bucket: { delete: async (ks) => void deleted.push(...ks) }, spaceId: "space" }), { nextAt: null, rows: 2_012, objects: 1 });
  assert.deepEqual(deleted, ["restricted/a/1"]);

  assert.equal((await purgeDeletedSpace({ spaces: { purgeSpaceStep: async () => ({ status: "restorable", purgeAfter: "2026-10-03T00:00:00.000Z" }), recordSpacePurgeObjects: async () => true }, bucket: { delete: async () => {} }, spaceId: "s" })).nextAt, Date.parse("2026-10-03T00:00:00.000Z"));
  await assert.rejects(purgeDeletedSpace({ spaces: { purgeSpaceStep: async () => ({ status: "objects", objectKeys: ["k"], cursor: "k", exhausted: true }), recordSpacePurgeObjects: async () => assert.fail("no") }, bucket: { delete: async () => { throw new Error("R2"); } }, spaceId: "s" }), /R2/u);
  let t = 0;
  assert.deepEqual(await purgeDeletedSpace({ spaces: { purgeSpaceStep: async () => (t += 10, { status: "rows", purgedRows: 500 }), recordSpacePurgeObjects: async () => true }, bucket: { delete: async () => {} }, spaceId: "s", budgetMs: 25, now: () => t }), { nextAt: 1_030, rows: 1_500, objects: 0 });
});

test("readSpaceFanoutChannelCatalog merges all Spaces with concurrency bound 8, strict manifest consistency, and atomic failures", async () => {
  const NO_SPACES = Object.freeze({ ok: true, channels: [], openChannelHumanMemberIdsBySpace: {} });
  const scope = (scopeId, o = {}) => ({ scopeId, grantVersion: 1, snapshotEpoch: 2, historyFloor: 0, historyTail: 9, purgeEpoch: 0, redactionEpoch: 0, changeHead: 9, redactionHead: 0, ...o });
  const manifest = (scopes, authority = { authorizationEpoch: 4, entitlementDigest: "d" }) => ({ protocolVersion: 1, authority, scopes });
  const cat = (spaceId, ids, m, extra = {}) => ({ ok: true, channels: ids.map((id) => ({ id, spaceId })), openChannelHumanMemberIdsBySpace: { [spaceId]: [`u-${spaceId}`] }, ...(m ? { projectionCacheManifest: m } : {}), ...extra });

  const merged = await readSpaceFanoutChannelCatalog({
    noSpacesCatalog: NO_SPACES,
    listSpaceIds: async () => ({ ok: true, spaceIds: ["space-a", "space-b", "space-a"] }),
    readSpaceCatalog: async (id) => id === "space-a" ? cat(id, ["c-a1"], manifest([scope("channel:b"), scope("space:shared")]), { catalogRevision: 7 }) : cat(id, ["c-b1"], manifest([scope("channel:a"), scope("space:shared")]), { catalogRevision: 11 }),
  });
  assert.deepEqual(merged.channels.map((c) => c.id), ["c-a1", "c-b1"]);
  assert.equal(Object.getPrototypeOf(merged.openChannelHumanMemberIdsBySpace), null);
  assert.deepEqual({ ...merged.catalogRevisionsBySpace }, { "space-a": 7, "space-b": 11 });
  assert.deepEqual(merged.projectionCacheManifest.scopes.map((s) => s.scopeId), ["channel:a", "channel:b", "space:shared"]);

  assert.equal(await readSpaceFanoutChannelCatalog({ noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: true, spaceIds: [] }), readSpaceCatalog: async () => assert.fail("no") }), NO_SPACES);
  const err503 = new Response("nope", { status: 503 });
  assert.deepEqual(await readSpaceFanoutChannelCatalog({ noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: false, response: err503 }), readSpaceCatalog: async () => assert.fail("no") }), { ok: false, response: err503 });
  assert.equal((await readSpaceFanoutChannelCatalog({ noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: true, spaceIds: ["a", "b"] }), readSpaceCatalog: async (id) => id === "a" ? cat(id, ["1"]) : { ok: false, response: err503 } })).ok, false);

  // Concurrency bound = 8 across 21 Spaces.
  let inFlight = 0, peak = 0;
  const ids = Array.from({ length: 21 }, (_, i) => `s-${i}`);
  const wide = await readSpaceFanoutChannelCatalog({
    noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: true, spaceIds: ids }),
    readSpaceCatalog: async (id) => { inFlight += 1; peak = Math.max(peak, inFlight); await new Promise((r) => setImmediate(r)); inFlight -= 1; return cat(id, [`c-${id}`]); },
  });
  assert.deepEqual([peak, wide.channels.length], [8, 21]);

  // Manifest drift / missing / protocol mismatch voids merged manifest; empty Space leaves it intact.
  for (const second of [
    cat("b", ["c-b"], manifest([scope("channel:b")], { authorizationEpoch: 5, entitlementDigest: "d" })),
    cat("b", ["c-b"], manifest([scope("channel:a", { changeHead: 11 })])),
    cat("b", ["c-b"]),
    cat("b", ["c-b"], { ...manifest([scope("channel:b")]), protocolVersion: 2 }),
  ]) {
    const r = await readSpaceFanoutChannelCatalog({ noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: true, spaceIds: ["a", "b"] }), readSpaceCatalog: async (id) => id === "a" ? cat("a", ["c-a"], manifest([scope("channel:a")])) : second });
    assert.equal("projectionCacheManifest" in r, false);
  }
  const withEmpty = await readSpaceFanoutChannelCatalog({ noSpacesCatalog: NO_SPACES, listSpaceIds: async () => ({ ok: true, spaceIds: ["a", "b"] }), readSpaceCatalog: async (id) => id === "a" ? cat("a", ["c-a"], manifest([scope("channel:a")])) : cat("b", []) });
  assert.deepEqual(withEmpty.projectionCacheManifest.scopes.map((s) => s.scopeId), ["channel:a"]);
});

test("Space policies (with property tests), invites, live overview, cross-space read, workspace policy, and public share HTTP", async () => {
  // Space policy + deterministic property check across full role/participation/GitHub matrix.
  await forAll(0x5a0c0001, 40, (rng) => {
    const role = rng.pick([null, "owner", "admin", "member", "participant"]);
    const open = rng.bool(), gh = rng.bool();
    const decision = spaceGovernanceParticipationDecision({ existingRole: role, openParticipation: open, hasGitHub: gh });
    if (role !== null) assert.equal(decision, "keep_existing_role");
    else if (!open) assert.equal(decision, "deny_space_not_open");
    else if (!gh) assert.equal(decision, "deny_github_required");
    else assert.equal(decision, "grant_participant");

    const spaceA = `space-${rng.text(4)}`, spaceB = `space-${rng.text(4)}`;
    assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: "", runSpaceId: spaceA }), true);
    assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: spaceA, runSpaceId: spaceA }), true);
    assert.equal(spaceAgentRunChannelCreateAllowed({ requestedSpaceId: spaceB, runSpaceId: spaceA }), spaceA === spaceB);
  });
  assert.deepEqual([
    spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: true }),
    spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: false }),
    spaceAgentRunChannelMoveAllowed({ isAgentRun: false, hasSpacePatch: true }),
  ], [false, true, true]);

  // Invite token routing + property round-trip.
  const routed = (id) => `v1.${Buffer.from(id).toString("base64url")}.${"a".repeat(64)}`;
  assert.deepEqual(spaceInviteAuthorityScope("a".repeat(64)), { kind: "global" });
  assert.deepEqual(spaceInviteAuthorityScope(routed("space:team-1")), { kind: "space", spaceId: "space:team-1" });
  for (const bad of ["", "v1", "v1.Zm9v.short", "a".repeat(63), "A".repeat(64)]) {
    assert.equal(spaceIdFromInviteToken(bad), null);
    assert.equal(spaceInviteAuthorityScope(bad), null);
  }
  await forAll(0x14717e01, 25, (rng) => {
    const id = `space:${rng.text(8)}`;
    assert.equal(spaceIdFromInviteToken(routed(id)), id);
  });

  // Space live overview & update idempotency digest.
  assert.deepEqual(spaceLiveOverviewConfigOf(undefined), { enabled: false, channelId: null, rulesPageId: null });
  const bound = withSpaceLiveOverviewConfig({ language: "zh" }, { enabled: true, channelId: "ch-1", rulesPageId: "pg-1" });
  assert.deepEqual(spaceLiveOverviewConfigOf(bound), { enabled: true, channelId: "ch-1", rulesPageId: "pg-1" });
  assert.equal(spaceLiveOverviewConfigOf(withSpaceLiveOverviewConfig(bound, { channelId: null })).enabled, false);
  assert.equal(await spaceLiveOverviewChannelId("a", 0), await spaceLiveOverviewChannelId("a", 0));
  assert.notEqual(await spaceLiveOverviewChannelId("a", 0), await spaceLiveOverviewChannelId("a", 1));
  assert.ok(SPACE_LIVE_OVERVIEW_BASELINE_PROMPT.includes("Needs Your Decision / 需要你决定"));
  assert.match(buildSpaceLiveOverviewPrompt({ action: "initialize", language: "zh", rulesPage: { pageId: "pg-1", title: "总览" } }), /page:pg-1/u);
  assert.match(buildSpaceLiveOverviewPrompt({ action: "rotate", language: "en", rulesPage: null }), /context rotation or failover/u);

  const digestOf = async (meta) => Array.from(new Uint8Array(await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([null, null, meta]))))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  assert.notEqual(await digestOf({ joinPolicy: "approval" }), await digestOf({ joinPolicy: "approval", archived: true }));

  // Workspace paths, page publish gate, and cross-space read.
  for (const p of ["/Users/dev/.xmatrix/worktrees/run-1", "/home/dev/.config/xmatrix/repo-pools/c86b/slot-1", String.raw`C:\Users\Dev\.xmatrix\worktrees\run`]) {
    assert.deepEqual([isXmatrixOwnedDirectory(p), workspaceLaunchTargetAllowed(true)], [true, false]);
  }
  assert.deepEqual([isXmatrixOwnedDirectory("/home/dev/Projects/xmatrix"), workspaceLaunchTargetAllowed(false)], [false, true]);
  assert.deepEqual([
    pagePublishGateStatus({ isAdminOrOwner: false, pageExists: true, requestedPublish: true, openToEveryMember: true }),
    pagePublishGateStatus({ isAdminOrOwner: true, pageExists: false, requestedPublish: true, openToEveryMember: true }),
    pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: true, openToEveryMember: false }),
    pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: true, openToEveryMember: true }),
    pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: false, openToEveryMember: false }),
  ], [403, 404, 409, 200, 200]);

  const forbidden = new Response(null, { status: 403 });
  assert.equal(await crossSpaceRetryOwner({}, undefined, { channelId: "c2" }, forbidden), forbidden);
  assert.equal(await crossSpaceRetryOwner({}, AGENT_RUN, { channelId: "c2" }, forbidden), forbidden);
  await assert.rejects(crossSpaceRetryOwner({ RELAY_POSTGRES: { connectionString: "postgres://unreachable.invalid/none" }, RELAY_POSTGRES_SHARD_ID: "shard-0" }, { ...AGENT_RUN, instanceId: undefined }, { channelId: "c2" }, new Response(null, { status: 404 })), (e) => e.code === "agent_run_forbidden");
  const errRes = postgresControlErrorResponse(new CrossSpaceReadError("cross_space_read_grant_required", 403, "ask"));
  assert.equal(errRes.status, 403);
  assert.equal((await errRes.json()).code, "cross_space_read_grant_required");

  // Public share HTTP & IndexNow.
  const etag = '"p1-0123456789abcdef01234567"';
  assert.deepEqual([etagMatchesHeader(etag, etag), etagMatchesHeader(`W/${etag}`, etag), etagMatchesHeader(`"x", ${etag}`, etag), etagMatchesHeader("*", etag), etagMatchesHeader('"bad"', etag), etagMatchesHeader(null, etag)], [true, true, true, true, false, false]);
  assert.equal(publicShareHeadResponse(etag, { etag, canonicalSegment: "roadmap-1", startedAt: Date.now() }).status, 304);
  assert.equal(publicShareHeadResponse('"old"', { etag, canonicalSegment: "roadmap-1", startedAt: Date.now() }).status, 200);
  assert.equal("x-xmatrix-canonical-segment" in publicShareHeaders({ etag, canonicalSegment: "", stage: "hub-read", startedAt: Date.now() }), false);
  const app = new Hono();
  let getCalls = 0;
  app.get("/api/public/pages/:id", (c) => c.req.method === "HEAD" ? publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), { etag, canonicalSegment: "1", startedAt: Date.now() }) : (getCalls += 1, c.json({ ok: true })));
  assert.equal((await app.request("/api/public/pages/1", { method: "HEAD", headers: { "if-none-match": etag } })).status, 304);
  assert.equal(getCalls, 0);
  const pings = [];
  const pingFetch = async (u, i) => (pings.push({ u: String(u), b: JSON.parse(String(i?.body ?? "{}")) }), new Response(null, { status: 200 }));
  assert.equal(await notifyPublicShareIndexNow({ siteOrigin: "https://beta.xmatrix.page", canonicalPath: "/p/r-1", fetchImpl: pingFetch }), false);
  assert.equal(await notifyPublicShareIndexNow({ siteOrigin: "https://xmatrix.page", canonicalPath: "/p/r-1", fetchImpl: pingFetch }), true);
  assert.deepEqual(pings[0].b.urlList, ["https://xmatrix.page/p/r-1"]);
});
