import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import {
  CHANNEL_CATALOG_OPERATION_TIMEOUT_MS, CHANNEL_CATALOG_TOTAL_TIMEOUT_MS,
  channelCatalogTimeoutResponse, createChannelCatalogDeadline, isChannelCatalogTimeoutError,
} from "../src/channel-catalog-deadline.ts";
import {
  CHANNEL_CATALOG_OBSERVABILITY_SCHEMA, createChannelCatalogReadMetrics, recordChannelCatalogObservation,
} from "../src/channel-catalog-observability.ts";
import { registerChannelCatalogPagingRoutes } from "../src/channel-catalog-paging-routes.ts";
import { createChannelCatalogReader } from "../src/channel-catalog-read.ts";
import { decodeChannelCatalogSyncToken, encodeChannelCatalogSyncToken, planChannelCatalogDelta } from "../src/channel-catalog-sync-token.ts";
import { channelHeadPreview, withChannelHeadPreview } from "../src/channel-head-preview.ts";
import {
  beginLiveHumanPresenceRead, channelReadsWithLiveHumanPresence,
  channelWithLiveHumanPresence, committedChannelWithLiveHumanPresence,
} from "../src/channel-response-human-presence.ts";
import { compactMessageBodyPreview } from "../src/message-body-preview.ts";
import { pageConversation } from "../src/page-conversations.ts";
import { catalogWriterPresence } from "./support/catalog-writer-presence.mjs";
import * as boundary from "./support/channel-catalog-paging-dependencies.mjs";
import { state } from "./support/channel-catalog-paging-dependencies.mjs";
import * as presenceBoundary from "./support/channel-response-human-presence-dependencies.mjs";
import { state as presenceState } from "./support/channel-response-human-presence-dependencies.mjs";
import { observabilitySink } from "./support/observability.mjs";
import { forAll } from "./support/property.mjs";

const app = new Hono();
registerChannelCatalogPagingRoutes(app, boundary);
const { readChannelForPrincipal } = createChannelCatalogReader(boundary);

const OPEN_CHANNEL = {
  id: "channel-1", spaceId: "space-1", name: "General", mode: "open", version: 1,
  memberPresence: catalogWriterPresence(), createdBy: "owner",
  createdAt: "2026-09-01T00:00:00.000Z", updatedAt: "2026-09-01T00:00:00.000Z",
};
const LIVE_SESSION = { userId: "online", name: "Online Person", email: "online@example.com", lastSeenAt: "2026-09-17T00:00:00.000Z", focusedChannelId: "channel-1" };

function reset(payload) {
  state.requests.length = 0;
  state.runtimeSessions = [LIVE_SESSION];
  state.payload = payload;
  state.runtimeFetch = null;
  state.authorityResult = null;
}

async function resolveChannelOne(body = { spaceId: "space-1", channelIds: ["channel-1"] }) {
  const res = await app.request("https://hub.test/api/channels/resolve", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }, {});
  return { status: res.status, json: res.status === 200 ? await res.json() : null };
}

test("catalog page, resolve, presence degradation, family reads, selector bounds, waitUntil, and revocation overlap", async () => {
  // 1) Page + live Human overlay, countsOnly skip, invalid cursor 400.
  reset({
    protocolVersion: 1, catalogRevision: 9, nextCursor: null, counts: null,
    openChannelHumanMemberIdsBySpace: { "space-1": ["user:online", "user:offline"] },
    rows: [{ channel: OPEN_CHANNEL, ownActivityAt: "2026-09-01T00:01:00.000Z", hasChildren: false, subtreeActivityAt: "2026-09-01T00:01:00.000Z" }],
  });
  const p1 = await (await app.request("https://hub.test/api/channels/page?spaceId=space-1&view=flat&filter=all")).json();
  assert.deepEqual([p1.rows[0].channel.memberPresence["user:online"].focused, p1.rows[0].channel.memberPresence["writer-instance"].kind, p1.rows[0].channel.memberPresence["user:offline"], p1.openChannelHumanMemberIdsBySpace], [true, "agent", undefined, undefined]);

  reset({ protocolVersion: 1, catalogRevision: 9, nextCursor: null, rows: [], counts: { active: 1, archive: 0, direct: 0, unread: 0, mentions: 0 } });
  const cRes = await app.request("https://hub.test/api/channels/page?spaceId=space-1&view=flat&filter=all&countsOnly=true");
  assert.deepEqual([(await cRes.json()).counts.active, state.requests.some((r) => r.kind === "runtime")], [1, false]);
  reset({});
  assert.equal((await app.request("https://hub.test/api/channels/page?spaceId=space-1&cursor=invalid!")).status, 400);
  assert.deepEqual(state.requests, []);

  // 2) Resolve open/closed/unavailable/metadata-only/knownInstanceIds.
  reset({ protocolVersion: 1, channels: [OPEN_CHANNEL], openChannelHumanMemberIdsBySpace: { "space-1": ["user:online"] }, pathsByChannelId: { "channel-1": ["channel-1"] } });
  const r1 = await resolveChannelOne();
  assert.deepEqual([r1.json.channels[0].memberPresence["user:online"].status, r1.json.openChannelHumanMemberIdsBySpace], ["online", undefined]);
  reset({ protocolVersion: 1, channels: [{ ...OPEN_CHANNEL, mode: "closed", visibleHumanMemberIds: ["user:online"] }], pathsByChannelId: { "channel-1": ["channel-1"] } });
  assert.equal((await resolveChannelOne()).json.channels[0].memberPresence["user:online"].status, "online");
  state.runtimeSessions = [];
  assert.equal((await resolveChannelOne()).json.channels[0].memberPresence["user:online"], undefined);
  const { memberPresence: _mp, ...metaOnly } = OPEN_CHANNEL;
  reset({ protocolVersion: 1, channels: [metaOnly], pathsByChannelId: { "channel-1": ["channel-1"] } });
  const rMeta = await resolveChannelOne({ spaceId: "space-1", channelIds: ["channel-1"], includeAncestors: true, includeParticipants: false });
  assert.deepEqual([rMeta.json.channels, state.requests.some((r) => r.kind === "runtime")], [[metaOnly], false]);

  reset({ protocolVersion: 1, channels: [OPEN_CHANNEL], openChannelHumanMemberIdsBySpace: { "space-1": ["user:online"] }, pathsByChannelId: { "channel-1": ["channel-1"] } });
  assert.equal((await resolveChannelOne({ spaceId: "space-1", channelIds: ["channel-1"], knownInstanceIds: ["channel-1:1", "channel-1:1", "channel-1:99"] })).status, 200);
  assert.deepEqual(state.requests.find((r) => r.kind === "resolve-channel-catalog").input.knownInstanceIds, ["channel-1:1", "channel-1:99"]);
  for (const bad of ["channel-1:1", [null], [""], ["x".repeat(301)], Array(1_025).fill("channel-1:1")]) {
    reset({});
    assert.equal((await resolveChannelOne({ spaceId: "space-1", channelIds: ["channel-1"], knownInstanceIds: bad })).status, 400);
    assert.deepEqual(state.requests, []);
  }

  // 3) Runtime failure modes omit memberPresence without dropping rows, abort signals, cancel streams, and keep 403 denied.
  for (const failure of ["timeout", "error", "invalid-body", "body-timeout", "fetch-rejection", "body-rejection", "invalid-json"]) {
    reset({ protocolVersion: 1, rows: [{ channel: OPEN_CHANNEL, hasChildren: false }], nextCursor: null });
    let signal, bodyCancelled = false;
    state.runtimeFetch = (req) => {
      signal = req.signal;
      if (failure === "error") return new Response(null, { status: 503 });
      if (failure === "invalid-body") return Response.json({ broken: true });
      if (failure === "fetch-rejection") throw new Error("down");
      if (failure === "body-rejection") return new Response(new ReadableStream({ start(c) { c.error(new Error("cut")); } }));
      if (failure === "invalid-json") return new Response("{truncated");
      if (failure === "body-timeout") return new Response(new ReadableStream({ cancel() { bodyCancelled = true; } }));
      return new Promise(() => {});
    };
    const res = await app.request("https://hub.test/api/channels/page?spaceId=space-1");
    assert.equal(res.status, 200);
    assert.equal(Object.hasOwn((await res.json()).rows[0].channel, "memberPresence"), false);
    if (failure.includes("timeout")) assert.equal(signal.aborted, true);
    if (failure === "body-timeout") assert.equal(bodyCancelled, true);
  }
  reset({});
  state.runtimeFetch = () => new Promise(() => {});
  state.authorityResult = { ok: false, response: new Response("Forbidden", { status: 403 }) };
  assert.equal((await app.request("https://hub.test/api/channels/page?spaceId=private")).status, 403);

  // Late response + waitUntil cleanup + resolve timeout.
  reset({ protocolVersion: 1, rows: [{ channel: OPEN_CHANNEL, hasChildren: false }], nextCursor: null });
  let finishFetch, cancelled = false;
  const waited = [];
  state.runtimeFetch = () => new Promise((r) => { finishFetch = r; });
  const execCtx = { waitUntil: (t) => waited.push(t), passThroughOnException() {} };
  assert.equal((await app.fetch(new Request("https://hub.test/api/channels/page?spaceId=space-1&view=flat&filter=all&includeCounts=false"), {}, execCtx)).status, 200);
  finishFetch(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
  await Promise.all(waited);
  assert.equal(cancelled, true);

  // 4) Family reads for User & Agent Run (fail closed without spaceId or unreadable root).
  const family = [{ ...OPEN_CHANNEL, id: "root" }, { ...OPEN_CHANNEL, id: "thread", parentChannelId: "root" }];
  reset({ channels: family });
  const fUser = await readChannelForPrincipal({}, { kind: "user", id: "viewer" }, "root");
  assert.deepEqual([fUser.ok, fUser.channels.map((c) => c.id), fUser.attentionSnapshot], [true, ["root", "thread"], undefined]);
  reset({ channels: family });
  assert.equal((await readChannelForPrincipal({}, { kind: "agent", id: "a-1", spaceId: "space-1" }, "root")).ok, true);
  reset({ channels: family });
  assert.equal((await readChannelForPrincipal({}, { kind: "agent", id: "a-1" }, "root")).response.status, 403);
  reset({ channels: [family[1]] });
  assert.equal((await readChannelForPrincipal({}, { kind: "user", id: "viewer" }, "root")).response.status, 404);

  // 5) Revocation overlaps DB read and fails closed on 401.
  const order = [];
  let releaseRev, revErr = null;
  const ovApp = new Hono();
  registerChannelCatalogPagingRoutes(ovApp, {
    ...boundary,
    requireSignedAuthWithRevocation: async () => ({ user: { id: "v" }, assertNotRevoked: () => new Promise((res, rej) => { order.push("rev"); releaseRev = () => (revErr ? rej(revErr) : res()); }) }),
    channelCatalogPage: async () => { order.push("db"); return { protocolVersion: 1, catalogRevision: 1, nextCursor: null, counts: null, openChannelHumanMemberIdsBySpace: {}, rows: [{ channel: OPEN_CHANNEL, ownActivityAt: "2026-12-16T00:00:00.000Z" }] }; },
    requestErrorResponse: (c, e) => c.json({ error: e.message }, e.status || 401),
  });
  const pOk = ovApp.request("https://hub.test/api/channels/page?spaceId=space-1&view=flat&filter=all&includeCounts=false");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(order, ["db", "rev"]);
  releaseRev();
  assert.equal((await pOk).status, 200);
  revErr = Object.assign(new Error("Revoked"), { status: 401 });
  const pRev = ovApp.request("https://hub.test/api/channels/page?spaceId=space-1&view=flat&filter=all&includeCounts=false");
  await new Promise((r) => setTimeout(r, 10));
  releaseRev();
  assert.equal((await pRev).status, 401);
});

test("catalog attention projection, deadline budgets, observability slots, sync token round-trip, and human presence helpers", async () => {
  // 1) Attention snapshot: single space query across 450 channels + /api/channels/attention endpoint.
  const ch450 = Array.from({ length: 450 }, (_, i) => ({ id: `channel-${i}`, spaceId: "space-1", name: `C${i}`, mode: "open", version: 1 }));
  const sum = (id) => ({ channelId: id, unreadAttentionCount: 1, lastAttentionAt: "2026-11-23T00:00:00.000Z", updatedAt: "2026-11-23T00:00:00.000Z" });
  const calls = { list: [], att: [] };
  const reader = createChannelCatalogReader({
    listChannels: async (_e, input) => {
      calls.list.push(input);
      const off = Number(input.cursor ?? 0);
      return { catalogRevision: 7, channels: ch450.slice(off, off + input.limit), openChannelHumanMemberIdsBySpace: {}, cursor: off + input.limit < ch450.length ? String(off + input.limit) : null };
    },
    listSpaces: async () => [{ id: "space-1" }, { id: "space-quiet" }, { id: "space-down" }],
    readSpaceAttentionProjection: async (_e, spaceId, subjectId) => {
      calls.att.push({ spaceId, subjectId });
      if (spaceId === "space-down") throw new Error("down");
      return spaceId === "space-1" ? ["channel-3", "channel-401", "not-listed"].map((channelId) => ({ channelId, subjectId, summary: sum(channelId) })) : [];
    },
  });
  const full = await reader.readChannelCatalogForPrincipal({}, { kind: "user", id: "viewer" }, "space-1");
  assert.deepEqual([full.channels.length, calls.list.length, calls.att.length, full.channels[3].attention, full.channels[4].attention], [450, 3, 1, sum("channel-3"), undefined]);
  const attApp = new Hono();
  registerChannelCatalogPagingRoutes(attApp, { requireAuth: async () => ({ id: "viewer" }), requestErrorResponse: (c, e) => c.json({ error: e.message }, e.status || 500), readAttentionSnapshotForUser: reader.readAttentionSnapshotForUser });
  const attRes = await attApp.request("https://hub.test/api/channels/attention");
  assert.deepEqual([attRes.status, attRes.headers.get("cache-control"), (await attRes.json()).attentionSnapshot.spaces.map((s) => [s.spaceId, s.complete, s.summaries.length])], [200, "private, no-store", [["space-1", true, 3], ["space-quiet", true, 0], ["space-down", false, 0]]]);

  // 2) Deadline budget & already-settled result (XMATRIX-HUB-D5).
  assert.ok(CHANNEL_CATALOG_OPERATION_TIMEOUT_MS === 4_000 && CHANNEL_CATALOG_TOTAL_TIMEOUT_MS === 12_000);
  const obs = [];
  const d1 = createChannelCatalogDeadline({ totalTimeoutMs: 100, operationTimeoutMs: 10, onTimeout: (b) => obs.push(b) });
  const err = await d1.wait("authority_page", new Promise(() => {})).catch((e) => e);
  assert.deepEqual([isChannelCatalogTimeoutError(err), err.boundary, obs], [true, "authority_page", ["authority_page"]]);
  const tRes = channelCatalogTimeoutResponse(err);
  assert.deepEqual([tRes.status, tRes.headers.get("retry-after"), (await tRes.json()).code], [503, "2", "channel_catalog_timeout"]);
  let nowMs = 0;
  const d2 = createChannelCatalogDeadline({ totalTimeoutMs: 12, operationTimeoutMs: 10, now: () => nowMs });
  assert.equal(await d2.wait("dir", Promise.resolve("ok")), "ok");
  nowMs = 20;
  assert.deepEqual(await d2.wait("runtime_presence", Promise.resolve(["session"])), ["session"]);
  await assert.rejects(d2.wait("proj", new Promise(() => {})), isChannelCatalogTimeoutError);

  // 3) Observability fixed slots, invalid neutralization, and gating.
  const s1 = observabilitySink({ CF_VERSION_METADATA: { id: "v1" } });
  const m = Object.assign(createChannelCatalogReadMetrics(), { catalogSyncMode: "incremental", timeoutBoundary: "authority_page", directoryWallMs: 11, revisionProbeWallMs: 9, authorityCatalogWallMs: 120, projectionWallMs: 80, runtimePresenceWallMs: 17, spaceCatalogReads: 9, authorityCatalogPages: 12, projectionReads: 10, revisionProbes: 9, replacedSpaces: 2, removedSpaces: 1 });
  recordChannelCatalogObservation(s1.env, { outcome: "ok", totalWallMs: 240, channelCount: 951, metrics: m });
  assert.deepEqual(s1.written, [{ indexes: [CHANNEL_CATALOG_OBSERVABILITY_SCHEMA], blobs: ["ok", "v1", "incremental", "authority_page"], doubles: [240, 11, 9, 120, 80, 17, 9, 12, 10, 9, 2, 1, 951] }]);
  const s2 = observabilitySink({ CF_VERSION_METADATA: undefined });
  const mBad = Object.assign(createChannelCatalogReadMetrics(), { directoryWallMs: Infinity, spaceCatalogReads: -1 });
  recordChannelCatalogObservation(s2.env, { outcome: "bad", totalWallMs: NaN, channelCount: 1.5, metrics: mBad });
  assert.deepEqual(s2.written[0].blobs, ["server_error", "unknown", "complete", "none"]);
  const sOff = observabilitySink({ RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "false" });
  recordChannelCatalogObservation(sOff.env, { outcome: "ok", totalWallMs: 1, channelCount: 1, metrics: createChannelCatalogReadMetrics() });
  assert.equal(sOff.written.length, 0);

  // 4) Sync token deterministic property round-trip & delta planning.
  await forAll(0xca7a1090, 15, (rng) => {
    const count = rng.int(1, 12);
    const map = new Map();
    for (let i = 0; i < count; i += 1) map.set(`sp-${rng.text(4)}`, rng.int(0, 500));
    const enc = encodeChannelCatalogSyncToken(map);
    assert.ok(typeof enc === "string" && ![...map.keys()].some((k) => enc.includes(k)));
    assert.deepEqual([...decodeChannelCatalogSyncToken(enc)], [...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
  });
  assert.equal(decodeChannelCatalogSyncToken("not-json"), undefined);
  assert.equal(decodeChannelCatalogSyncToken(Buffer.from(JSON.stringify({ v: 1, spaces: [["b", 1], ["a", 2]] })).toString("base64url")), undefined);
  assert.equal(encodeChannelCatalogSyncToken(new Map(Array.from({ length: 97 }, (_, i) => [`s-${i}`, i]))), undefined);
  assert.deepEqual(planChannelCatalogDelta(new Map([["r", 1], ["s", 2], ["c", 3]]), new Map([["s", 2], ["c", 4], ["n", 1]])), { replacedSpaceIds: ["c", "n"], removedSpaceIds: ["r"] });

  // 5) channel-response-human-presence helpers.
  const url = "https://hub.test/api/channels/channel-1";
  const hint = { "space-1": ["user:online", "user:offline"] };
  presenceState.reads.length = 0; presenceState.requests.length = 0; presenceState.runtimeSessions = [LIVE_SESSION]; presenceState.runtimeFails = false; presenceState.readFails = false;
  const ch1 = await channelWithLiveHumanPresence({ channel: OPEN_CHANNEL, openChannelHumanMemberIdsBySpace: hint }, beginLiveHumanPresenceRead({}, url, presenceBoundary));
  assert.deepEqual([ch1.memberPresence["user:online"].focused, ch1.memberPresence["user:offline"], ch1.openChannelHumanMemberIdsBySpace], [true, undefined, undefined]);
  const tree = await channelReadsWithLiveHumanPresence([{ channel: OPEN_CHANNEL, openChannelHumanMemberIdsBySpace: hint }, { channel: { ...OPEN_CHANNEL, id: "child" }, openChannelHumanMemberIdsBySpace: hint }], beginLiveHumanPresenceRead({}, url, presenceBoundary));
  assert.deepEqual([tree[0].memberPresence["user:online"].focused, tree[1].memberPresence["user:online"].focused], [true, false]);
  presenceState.runtimeFails = true;
  assert.deepEqual(Object.keys((await channelWithLiveHumanPresence({ channel: OPEN_CHANNEL, openChannelHumanMemberIdsBySpace: hint }, beginLiveHumanPresenceRead({}, url, presenceBoundary))).memberPresence), ["writer-instance"]);
  presenceState.runtimeFails = false; presenceState.reads.push({ channel: OPEN_CHANNEL, openChannelHumanMemberIdsBySpace: hint });
  const committed = await committedChannelWithLiveHumanPresence({ boundary: presenceBoundary, env: {}, channelId: "channel-1", principal: { kind: "user", id: "creator" }, committed: { ...OPEN_CHANNEL, memberPresence: {} }, sessions: beginLiveHumanPresenceRead({}, url, presenceBoundary) });
  assert.equal(committed.memberPresence["user:online"].status, "online");
  presenceState.readFails = true;
  const degraded = await committedChannelWithLiveHumanPresence({ boundary: presenceBoundary, env: {}, channelId: "channel-1", principal: { kind: "user", id: "creator" }, committed: OPEN_CHANNEL, sessions: beginLiveHumanPresenceRead({}, url, presenceBoundary) });
  assert.deepEqual(Object.keys(degraded.memberPresence), ["writer-instance"]);
});

test("channelHeadPreview, pageConversation previews, and compactMessageBodyPreview UTF-16 safety", () => {
  const head = { messageId: "m-1", sequence: 7, authorKind: "agent", authorId: "agent-1", sentAt: "2026-10-05T00:00:00.000Z", recalledAt: null };
  const p1 = channelHeadPreview({ ...head, payloadBundleBase64: null, legacyBody: null, preview: { bodyPreview: "Done", senderSnapshot: { label: "Codex", agentName: "Codex" } } });
  assert.deepEqual([p1.bodyPreview, p1.from.label, p1.from.identityId], ["Done", "Codex", "agent:agent-1"]);
  assert.equal(channelHeadPreview({ ...head, preview: null, payloadBundleBase64: null, legacyBody: "  an   older\n message " }).bodyPreview, "an older message");
  assert.equal(channelHeadPreview({ ...head, recalledAt: "2026-10-05T00:01:00.000Z", preview: null, payloadBundleBase64: null, legacyBody: null }).bodyPreview, "");
  assert.equal(withChannelHeadPreview({ id: "c-1", headMessage: { ...head, recalledAt: "2026-10-05T00:01:00.000Z", preview: null, payloadBundleBase64: null, legacyBody: null } }).lastMessage, undefined);
  assert.equal(channelHeadPreview({ ...head, preview: null, payloadBundleBase64: null, legacyBody: "> In progress\n\n— [Relay](https://xmatrix.sh/app/s/pages?page=p#s)\n\nIs this still\n accurate?" }).bodyPreview, "Is this still accurate?");

  const conv = { conversationId: "c-1", name: "Upkeep", activityAt: head.sentAt, headSequence: 7, readSequence: 7, agents: [] };
  const reg = { ownerUserId: "owner-1", machineId: "m-1", harness: "grok" };
  assert.deepEqual(pageConversation({ ...conv, head: { ...head, payloadBundleBase64: null, legacyBody: null, preview: { bodyPreview: "Done", senderSnapshot: { label: "grok:1", agentName: "grok", instanceId: "c-1:1", registration: reg, avatarUrl: "/grok.svg" } } } }).lastMessage.from, { kind: "agent", label: "grok:1", userId: "", identityId: "agent:agent-1", instanceId: "c-1:1", registration: reg, avatarUrl: "/grok.svg" });
  assert.equal(pageConversation({ ...conv, head: { ...head, authorKind: "user", authorId: "u-1", payloadBundleBase64: null, legacyBody: "hi", preview: null } }).lastMessage.from.identityId, "user:u-1");

  const cut = compactMessageBodyPreview(`${"a".repeat(236)}🚀after`);
  assert.ok(cut === `${"a".repeat(236)}...` && !/\\u[dD][89a-fA-F][0-9a-fA-F]{2}|\\u0000/u.test(JSON.stringify(cut)));
  assert.equal(compactMessageBodyPreview("hi\u0000\ud83d 🚀"), "hi\uFFFD 🚀");
});
