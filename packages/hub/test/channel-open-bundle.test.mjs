import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { MAX_FOLD_EXPANDED_HISTORY_LIMIT, sha256Hex } from "@xmatrix/protocol";
import {
  editsMatchOpeningHistory,
  extractBundleWindowTargets,
  finishChannelOpenBundle,
  readBatchTailPageSummaries,
  startChannelOpenParallelReads,
} from "../src/channel-open-bundle.ts";
import { createChannelOpenPhaseMetrics } from "../src/channel-open-observability.ts";
import { readConnectorPrivateResults } from "../src/connectors/private-result-content.ts";
import { registerDirectReadCors } from "../src/direct-read-cors.ts";
import { committedChannelWithLiveHumanPresence } from "../src/channel-response-human-presence.ts";
import { postgresBatchChannelHistoryTails, postgresMessageHistory } from "../src/postgres-message-authority.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { prepareRelayV2MessageRecord, RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION } from "../src/relay-v2-message-record.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";
import { makeDirectoryRow, SHARD_ENV } from "./support/message-authority-harness.mjs";

const ACTIVE_PLACEMENT = {
  spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1,
  state: "active", planClass: "standard", fencingToken: "f1",
  targetShardId: null, updatedAt: "2026-12-15T00:00:00.000Z",
};

function makeFocusHarness({ openBundleAtomicTimeoutMs, readHistory, readOpenBundle }) {
  const extraFrames = [];
  const sampleMsg = { channelId: "ch-1", messageId: "msg-1", body: "Hello", sentAt: "2026-12-07T00:00:00.000Z", from: { kind: "user", identityId: "user:u1", userId: "u1", label: "Ada" } };
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    ...(openBundleAtomicTimeoutMs !== undefined ? { openBundleAtomicTimeoutMs } : {}),
    readHistory: readHistory ?? (async () => ({
      channelId: "ch-1", messages: [sampleMsg], hasMore: false, historyHeadSequence: 1,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    })),
    readOpenBundle,
  });
  const focus = (requestId, overrides = {}) => port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId, channelId: "ch-1", historyLimit: 10, order: "position", includeOpenBundle: true, ...overrides },
    (frame) => extraFrames.push(frame),
  );
  return { focus, extraFrames };
}

async function encodeSqlMessageRow({ channelId, messageId, seq, body, metadata }) {
  const sender = {
    identityId: "agent:antigravity", kind: "agent", agentId: "agent:antigravity",
    label: "antigravity:8", name: "antigravity", instanceId: "ins-8", channelInstanceId: "8", instanceLabel: "antigravity:8", userId: "u1",
  };
  const sentAt = new Date(Date.parse("2026-12-14T14:00:00.000Z") + seq * 1000).toISOString();
  const prepared = await prepareRelayV2MessageRecord({
    messageId, channelId, timelineSequence: seq, senderKind: "agent", senderId: "agent:antigravity",
    messageKind: "text", payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1, sentAt, body, senderSnapshot: sender,
    ...(metadata ? { residual: { appMetadata: metadata } } : {}),
  });
  const { codecId, payloadSchemaVersion, fieldPresenceBytes, payloadBundleBytes, bodyHash, senderSnapshotDigest, recordDigest, recordEncodedBytes } = prepared;
  return {
    message_id: messageId, channel_id: channelId, timeline_sequence: seq, position: String(seq).padStart(19, "0"),
    entity_version: 1, author_kind: "agent", author_id: "agent:antigravity", message_kind: "text",
    content_hash: bodyHash, payload_kind: "inline", payload_ref: "inline:1",
    reactions_json: [], annotations_json: [], attachments_json: [],
    sent_at: sentAt, edited_at: null, recalled_at: null, deleted_at: null, updated_at: sentAt,
    search_rank_sequence: seq, codec_id: codecId, payload_schema_version: payloadSchemaVersion,
    field_presence_base64: base64UrlEncodeBytes(fieldPresenceBytes),
    payload_bundle_base64: base64UrlEncodeBytes(payloadBundleBytes),
    body_hash: bodyHash, sender_snapshot_digest: senderSnapshotDigest,
    record_digest: recordDigest, record_encoded_bytes: recordEncodedBytes,
    preview_json: { bodyPreview: body.slice(0, 200), senderSnapshot: { label: "Assistant" } },
    history_authorized: true, acknowledged_sequence: 0, content_revision: 1, history_head_sequence: seq,
    thread_channel_id: null, thread_updated_at: null, reply_count: null, reply_rows: null,
  };
}

function isFoldableSqlRow(r) {
  const preview = r.preview_json?.bodyPreview ?? "";
  return !["xmatrix.message.text", "text", "message"].includes(r.message_kind)
    || r.author_kind === "app"
    || r.preview_json == null
    || /^@[a-zA-Z][a-zA-Z0-9_-]*:[a-zA-Z]/u.test(String(preview).trimStart());
}

function makeFoldMockDb(rowsByChannel, pageEditsByChannel = new Map(), emptyMemory = new Map()) {
  const historyQueries = [];
  const batchQueries = [];
  const query = async (q) => {
    if (q.name === "channel_space_directory_resolve_placed_v1") {
      return [makeDirectoryRow({ channelId: q.values[0], spaceId: "sp-1", shardId: "shard-0" })];
    }
    if (q.name === "channel_space_directory_resolve_v2") {
      return [{ channel_id: q.values[0], space_id: "sp-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
    }
    if (q.name === "space_placement_resolve_v1") {
      return [{ space_id: "sp-1", shard_id: "shard-0", placement_epoch: 1, state: "active", plan_class: "standard", fencing_token: "fence-1", target_shard_id: null, updated_at: "2026-12-14T14:00:00.000Z" }];
    }
    if (q.name?.startsWith("message_history_position_")) {
      const [channelId, baseLimit, limitPlusOne] = [q.values[1], q.values[4], q.values[5]];
      const isFold = q.name.endsWith("_fold_v4");
      const expandCap = isFold ? q.values[q.values.length - 2] : baseLimit;
      historyQueries.push({ name: q.name, channelId, limit: baseLimit, ...(isFold ? { expandCap } : {}) });
      const all = rowsByChannel.get(channelId) ?? [];
      const filtered = q.name.startsWith("message_history_position_before_pair")
        ? all.filter((r) => r.position < q.values[7] || (r.position === q.values[7] && r.message_id < q.values[8]))
        : all;
      const headSeq = all.at(-1)?.timeline_sequence ?? 0;
      const baseDesc = filtered.slice().reverse().slice(0, limitPlusOne);
      const shouldExpand = isFold && baseDesc.length > baseLimit && baseDesc.some(isFoldableSqlRow);
      const desc = shouldExpand ? filtered.slice().reverse().slice(0, expandCap + 1) : baseDesc;
      return desc.map((r) => ({ ...r, history_head_sequence: headSeq, fold_expanded: shouldExpand }));
    }
    if (q.name === "message_history_batch_tails_v6") {
      const [requestedIds, perChannelLimit, expandLimit, perChannelMaxBytes, totalMaxBytes] = q.values.slice(3, 8);
      batchQueries.push({ channelIds: [...requestedIds], limit: perChannelLimit, expandLimit, perChannelMaxBytes, totalMaxBytes });
      return [{
        principal_authorized: true,
        tails: requestedIds.map((cid) => {
          const all = rowsByChannel.get(cid) ?? [];
          const base = all.slice(-(perChannelLimit + 1));
          const baseBytes = base.reduce((sum, r) => sum + Number(r.record_encoded_bytes || 1024), 0);
          const shouldExpand = expandLimit > perChannelLimit && base.length > perChannelLimit && baseBytes < perChannelMaxBytes && base.some(isFoldableSqlRow);
          const effLimit = shouldExpand ? expandLimit : perChannelLimit;
          const fetched = shouldExpand ? all.slice(-(expandLimit + 1)) : base;
          const kept = [];
          let chBytes = 0;
          for (const row of fetched.slice().reverse().slice(0, effLimit)) {
            const rowBytes = Math.max(Number(row.record_encoded_bytes || 1024), 512);
            if (kept.length > 0 && chBytes + rowBytes > perChannelMaxBytes) break;
            kept.push(row);
            chBytes += rowBytes;
          }
          kept.reverse();
          return {
            channel_id: cid, content_revision: 1, history_head_sequence: all.at(-1)?.timeline_sequence ?? 0,
            has_page_edits: pageEditsByChannel.get(cid), empty_memory_context: emptyMemory.get(cid),
            fold_expanded: shouldExpand, has_more: fetched.length > kept.length,
            byte_trimmed: kept.length < Math.min(fetched.length, effLimit), raw_rows: kept,
          };
        }),
      }];
    }
    return [];
  };
  const wrap = (qFn) => ({
    cacheMode: "disabled", query: qFn, transaction: async (_ctx, run) => run({ query: qFn }),
    openSession: () => ({ cacheMode: "disabled", query: qFn, transaction: async (_c, r) => r({ query: qFn }), close: async () => {} }),
  });
  return { database: wrap(query), wrap, historyQueries, batchQueries };
}

function createControlledClock() {
  let current = 0;
  const scheduled = [];
  const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setImmediate(r)); };
  const popNext = (limit) => {
    scheduled.sort((a, b) => a.at - b.at);
    if (scheduled.length === 0 || (limit !== undefined && scheduled[0].at > limit)) return null;
    const next = scheduled.shift();
    current = next.at;
    next.resolve();
    return next;
  };
  return {
    now: () => current,
    sleep: (delayMs) => new Promise((resolve) => { scheduled.push({ at: current + delayMs, resolve }); }),
    advanceBy: async (deltaMs) => {
      const target = current + deltaMs;
      while (true) { await flush(); if (!popNext(target)) break; }
      current = target;
      await flush();
    },
    runToCompletion: async (promise) => {
      let settled = false;
      promise.finally(() => { settled = true; });
      while (!settled) { await flush(); if (!settled) popNext(); }
      return promise;
    },
  };
}

test("editsMatchOpeningHistory, PostgresHumanPort.focusChannel openBundle/fold expansion, live human presence, and direct-read CORS", async () => {
  // editsMatchOpeningHistory
  const auth = (contentRevision) => ({ protocolVersion: 1, contentRevision });
  assert.equal(editsMatchOpeningHistory(0, auth(0)), true);
  assert.equal(editsMatchOpeningHistory(4, auth(4)), true);
  for (const edits of [undefined, null, auth(3), auth(5), auth("4"), { protocolVersion: 2, contentRevision: 4 }]) {
    assert.equal(editsMatchOpeningHistory(4, edits), false);
  }
  assert.equal(editsMatchOpeningHistory(null, auth(0)), false);
  assert.equal(editsMatchOpeningHistory(null, undefined), false);

  // Atomic openBundle within budget
  let seenWindow;
  const atomic = makeFocusHarness({
    readOpenBundle: async ({ historyPromise }) => {
      seenWindow = await historyPromise;
      return { channelId: "ch-1", spaceId: "sp-1", evaluationTraces: [], pendingCrossSpaceReads: [], connectorActionRequests: [] };
    },
  });
  const atomicFrame = await atomic.focus("req-1");
  assert.equal(atomicFrame.type, "channel_history");
  assert.equal(seenWindow.contentRevision, 1);
  assert.equal(atomicFrame.openBundle?.spaceId, "sp-1");
  assert.equal(atomic.extraFrames.length, 0);

  // Streaming fallback when bundle exceeds atomic timeout
  let resolveBundle;
  const bundlePromise = new Promise((r) => { resolveBundle = r; });
  const slow = makeFocusHarness({
    openBundleAtomicTimeoutMs: 15,
    readOpenBundle: async ({ historyPromise }) => { await historyPromise; return bundlePromise; },
  });
  const slowFrame = await slow.focus("req-slow");
  assert.equal(slowFrame.openBundle, undefined);
  resolveBundle({ channelId: "ch-1", spaceId: "sp-1", evaluationTraces: [] });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(slow.extraFrames.length, 1);
  assert.equal(slow.extraFrames[0].type, "channel_open_bundle");
  assert.deepEqual(slow.extraFrames[0].contentAuthority, slowFrame.contentAuthority);

  // Fail-closed when readHistory rejects
  let sawNull = false;
  const failing = makeFocusHarness({
    readHistory: async () => { throw new Error("Channel not found"); },
    readOpenBundle: async ({ historyPromise }) => { const m = await historyPromise; sawNull = m === null; return m === null ? null : { channelId: "ch-denied", spaceId: "sp-1" }; },
  });
  await assert.rejects(() => failing.focus("req-2", { channelId: "ch-denied" }), /Channel not found/);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sawNull, true);
  assert.equal(failing.extraFrames.length, 0);

  // Fold-aware position expansion (up to 100 rows)
  const seenReads = [];
  const foldHarness = makeFocusHarness({
    readHistory: async (read) => {
      seenReads.push(read);
      return {
        channelId: "ch-health", hasMore: true, historyHeadSequence: 343, contentAuthority: { protocolVersion: 1, contentRevision: 9 },
        messages: Array.from({ length: 65 }, (_, i) => ({
          channelId: "ch-health", messageId: `msg-${i + 1}`, body: i < 10 ? `Summary ${i + 1}` : "@cloudflare:query_database:123 SELECT 1",
          sentAt: "2026-12-14T14:00:00.000Z", from: { kind: "agent", identityId: "agent:antigravity", instanceId: "ins-8", label: "antigravity" },
        })),
      };
    },
  });
  const foldFrame = await foldHarness.focus("req-fold", { channelId: "ch-health", includeOpenBundle: false });
  assert.equal(seenReads[0].expandFoldedTo, 100);
  assert.equal(foldFrame.messages.length, 65);

  // committedChannelWithLiveHumanPresence skips re-read with 0 live sessions
  let getChannelCalls = 0;
  const committed = { id: "ch-new", spaceId: "sp-1", name: "New", mode: "open", version: 1 };
  assert.equal(await committedChannelWithLiveHumanPresence({
    env: {}, channelId: "ch-new", principal: { kind: "user", id: "u1" }, committed, sessions: Promise.resolve([]),
    boundary: { getRelayRuntime: () => { throw new Error("unused"); }, getChannel: async () => { getChannelCalls += 1; return { channel: committed }; } },
  }), committed);
  assert.equal(getChannelCalls, 0);

  // Direct-read CORS preflights & exposed headers
  const app = new Hono();
  registerDirectReadCors(app);
  app.post("/api/relay-v2/message-attachments/product-media", () => new Response("ok", { headers: { "x-xmatrix-attachment-size": "2" } }));
  const corsEnv = { APP_URL: "https://xmatrix.sh" };
  for (const [method, path] of [
    ["POST", "/api/channels/open"], ["POST", "/api/channels/tails"], ["POST", "/api/channels"],
    ["POST", "/api/channels/ch-1/messages"], ["POST", "/api/channels/ch-1/read"],
    ["GET", "/api/channels/ch-1/evaluation-traces"], ["GET", "/api/channels/ch-1/messages/msg-1/revisions"],
    ["GET", "/api/spaces/sp-1/app-connections"], ["GET", "/api/spaces/sp-1/norn-requests/ref-1"],
    ["GET", "/api/spaces/sp-1/norn-programs/prog-1"], ["GET", "/api/spaces/sp-1/pages/page-1/comments"],
    ["GET", "/api/spaces/sp-1/pages/page-1/programs"], ["POST", "/api/relay-v2/message-attachments/product-media"],
    ["POST", "/api/relay-v2/message-attachments/product-media/stream-ticket"],
    ["GET", "/api/relay-v2/message-attachments/product-media/stream"], ["HEAD", "/api/relay-v2/message-attachments/product-media/stream"],
  ]) {
    const res = await app.fetch(new Request(`https://xmatrix-hub.xmatrix.sh${path}`, {
      method: "OPTIONS", headers: { origin: "https://xmatrix.sh", "access-control-request-method": method },
    }), corsEnv);
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
    assert.match(res.headers.get("access-control-allow-headers") ?? "", /\brange\b/u);
  }
  const direct = await app.fetch(new Request("https://xmatrix-hub.xmatrix.sh/api/relay-v2/message-attachments/product-media", { method: "POST", headers: { origin: "https://xmatrix.sh" } }), corsEnv);
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /x-xmatrix-attachment-size/u);
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /content-range/u);
});

test("post-decode fold expansion, batch tails pageEdits/byte caps, and concurrent Phase-2 fallback re-read", async () => {
  const buildRows = async (channelId, count, fn) => Promise.all(Array.from({ length: count }, (_, i) => encodeSqlMessageRow({ channelId, ...fn(i + 1) })));
  const healthRows = [
    ...(await buildRows("ch-health", 25, (i) => ({ messageId: `prose-${i}`, seq: i, body: `Health update ${i}.` }))),
    ...(await buildRows("ch-health", 37, (i) => ({ messageId: `call-${i}`, seq: 25 + i, body: `@cloudflare:query_database:acct-123/demo-db SELECT ${i}` }))),
  ];
  const shortFoldRows = [
    ...(await buildRows("ch-short-fold", 13, (i) => ({ messageId: `sp-${i}`, seq: i, body: `Short note ${i}.` }))),
    ...(await buildRows("ch-short-fold", 37, (i) => ({ messageId: `sc-${i}`, seq: 13 + i, body: `@cloudflare:query_database:acct-123/demo-db SELECT ${i}` }))),
  ];
  const altRows = [];
  for (let i = 1; i <= 22; i += 1) {
    altRows.push(await encodeSqlMessageRow({ channelId: "ch-alt", messageId: `alt-p-${i}`, seq: i * 2 - 1, body: `Check ${i}.` }));
    altRows.push(await encodeSqlMessageRow({ channelId: "ch-alt", messageId: `alt-ro-${i}`, seq: i * 2, body: `@sentry:list_issues:acme/service limit=${i}`, metadata: { xmatrixConnectorResultVisibility: "public" } }));
  }
  const proseRows = await buildRows("ch-prose", 20, (i) => ({ messageId: `plain-${i}`, seq: i, body: `Ordinary paragraph ${i}.` }));

  const { database, historyQueries, batchQueries } = makeFoldMockDb(new Map([
    ["ch-health", healthRows], ["ch-short-fold", shortFoldRows], ["ch-alt", altRows], ["ch-prose", proseRows],
  ]));
  const principal = { kind: "user", id: "u1" };

  // Single-channel reads: folded, short-fold, alternating, prose.
  const q0 = historyQueries.length;
  const health = await postgresMessageHistory(SHARD_ENV, { channelId: "ch-health", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT }, { database });
  assert.deepEqual([health.messages.length, health.messages[0].messageId, health.messages.at(-1).messageId, health.hasMore, historyQueries.length - q0], [46, "prose-17", "call-37", true, 1]);

  const shortFold = await postgresMessageHistory(SHARD_ENV, { channelId: "ch-short-fold", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT }, { database });
  assert.deepEqual([shortFold.messages.length, shortFold.messages[0].messageId, shortFold.hasMore], [50, "sp-1", false]);

  const alt = await postgresMessageHistory(SHARD_ENV, { channelId: "ch-alt", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT }, { database });
  assert.deepEqual([alt.messages.length, alt.messages[0].messageId, alt.messages.at(-1).messageId, alt.hasMore], [20, "alt-p-13", "alt-ro-22", true]);

  const q1 = historyQueries.length;
  const plain = await postgresMessageHistory(SHARD_ENV, { channelId: "ch-prose", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT }, { database });
  assert.deepEqual([plain.messages.length, plain.messages[0].messageId, historyQueries.length - q1], [10, "plain-11", 1]);

  // Batch warmup tails + default limit parity.
  const batch = await postgresBatchChannelHistoryTails(SHARD_ENV, { spaceId: "sp-1", channelIds: ["ch-health", "ch-short-fold", "ch-prose"], limit: 10, principal }, { database });
  assert.equal(batchQueries.length, 1);
  assert.equal(batchQueries[0].perChannelMaxBytes, 256 * 1024);
  assert.equal(batchQueries[0].totalMaxBytes, 1024 * 1024);
  assert.equal(batch.tails.find((t) => t.channelId === "ch-health")?.messages.length, 46);
  assert.equal(batch.tails.find((t) => t.channelId === "ch-short-fold")?.hasMore, false);
  assert.equal(batch.tails.find((t) => t.channelId === "ch-prose")?.messages.length, 10);

  const defBatch = await postgresBatchChannelHistoryTails(SHARD_ENV, { spaceId: "sp-1", channelIds: ["ch-health"], principal }, { database });
  const exp25 = await postgresBatchChannelHistoryTails(SHARD_ENV, { spaceId: "sp-1", channelIds: ["ch-health"], limit: 25, principal }, { database });
  assert.equal(defBatch.tails[0]?.messages.length, 62);
  assert.deepEqual(defBatch.tails[0]?.messages.map((m) => m.messageId), exp25.tails[0]?.messages.map((m) => m.messageId));

  // Fallback Phase-2 atomic re-read across concurrent move + append.
  const liveRows = healthRows.map((row) => ({ ...row, preview_json: { bodyPreview: "neutral preview", senderSnapshot: { label: "Assistant" } } }));
  const appendedRow = { ...(await encodeSqlMessageRow({ channelId: "ch-live", messageId: "call-38", seq: 63, body: "@cloudflare:query_database:acct-123/demo-db SELECT 38" })), preview_json: { bodyPreview: "neutral preview", senderSnapshot: { label: "Assistant" } } };
  let liveReadCount = 0;
  const liveMock = makeFoldMockDb(new Map([["ch-live", liveRows]]));
  const origQuery = liveMock.database.query;
  const liveDb = liveMock.wrap(async (q) => {
    if (q.name === "message_history_position_tail_v3_fold_v4" || q.name === "message_history_position_tail_v3") {
      if (++liveReadCount === 2) {
        const moved = liveRows.splice(liveRows.length - 2, 1)[0];
        moved.position = "0000000000000000025.5";
        liveRows.splice(25, 0, moved);
        liveRows.push(appendedRow);
      }
    }
    return origQuery(q);
  });
  const concurrent = await postgresMessageHistory(SHARD_ENV, { channelId: "ch-live", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT }, { database: liveDb });
  assert.equal(new Set(concurrent.messages.map((m) => m.messageId)).size, concurrent.messages.length);
  assert.deepEqual([concurrent.messages.length, concurrent.messages.at(-1).messageId, concurrent.historyHeadSequence], [47, "call-38", 63]);

  // Empty pageEdits proof + per-channel byte caps without starving small channels.
  const noEditsRow = await encodeSqlMessageRow({ channelId: "ch-no-edits", messageId: "msg-agent-1", seq: 1, body: "Status report without memory edits" });
  const hasEditsRow = await encodeSqlMessageRow({ channelId: "ch-has-edits", messageId: "msg-agent-2", seq: 1, body: "Status report with memory edits" });
  const proofDb = makeFoldMockDb(
    new Map([["ch-no-edits", [noEditsRow]], ["ch-has-edits", [hasEditsRow]]]),
    new Map([["ch-no-edits", false], ["ch-has-edits", true]]),
    new Map([["ch-no-edits", true], ["ch-has-edits", false]]),
  ).database;
  const proofBatch = await postgresBatchChannelHistoryTails(SHARD_ENV, { spaceId: "sp-1", channelIds: ["ch-no-edits", "ch-has-edits"], limit: 25, principal }, { database: proofDb });
  assert.deepEqual(proofBatch.tails.find((t) => t.channelId === "ch-no-edits")?.pageEdits, { spaceId: "sp-1", messageIds: ["msg-agent-1"], edits: [] });
  assert.equal(proofBatch.tails.find((t) => t.channelId === "ch-no-edits")?.emptyMemoryContext, true);
  assert.equal(proofBatch.tails.find((t) => t.channelId === "ch-has-edits")?.pageEdits, undefined);

  const capMap = new Map([["ch-fat", await buildRows("ch-fat", 12, (i) => ({ messageId: `fat-${i}`, seq: i, body: `${i}:${"X".repeat(60_000)}` }))]]);
  const capIds = ["ch-fat"];
  for (let c = 1; c <= 12; c += 1) {
    const cid = `ch-small-${c}`;
    capIds.push(cid);
    capMap.set(cid, await buildRows(cid, 5, (i) => ({ messageId: `${cid}-m${i}`, seq: i, body: `Normal update ${i}` })));
  }
  const capMock = makeFoldMockDb(capMap);
  const capBatch = await postgresBatchChannelHistoryTails(SHARD_ENV, { spaceId: "sp-1", channelIds: capIds, limit: 25, principal }, { database: capMock.database });
  assert.equal(capMock.batchQueries.length, 1);
  assert.equal(capBatch.tails.length, 13);
  const fatTail = capBatch.tails.find((t) => t.channelId === "ch-fat");
  assert.ok(fatTail && fatTail.messages.length >= 1 && fatTail.messages.length < 12 && fatTail.messages.at(-1).messageId === "fat-12" && fatTail.hasMore);
  for (let c = 1; c <= 12; c += 1) assert.equal(capBatch.tails.find((t) => t.channelId === `ch-small-${c}`)?.messages.length, 5);
});

test("extractBundleWindowTargets filtering/caps, finishChannelOpenBundle single-session read, parallel memoryContextWallMs, and private results", async () => {
  // Pure connector calls stay in coverage scopes (so Web `openingEditIds` / `readBundledAgentLaunches`
  // hit 100% without standalone round trips) while still skipping launch DB queries; folded receipts skip.
  const basic = extractBundleWindowTargets([
    { messageId: "norn:r1:0", from: { kind: "app", identityId: "system", label: "xMatrix" }, body: "@antigravity:2\n\n**Request** `request:r1`" },
    { messageId: "msg-user-call-1", from: { kind: "user", identityId: "user:u1", label: "Daniel" }, body: "@github:subscribe:LambdaLabsHQ/xmatrix" },
    { messageId: "msg-call-1", from: { kind: "agent", identityId: "agent:a1", label: "antigravity" }, body: "@cloudflare:query_database:acct/db SELECT 1" },
    { messageId: "msg-prose-1", from: { kind: "agent", identityId: "agent:a1", label: "antigravity" }, body: "See Page:11111111-1111-1111-1111-111111111111 and Page:22222222-2222-2222-2222-222222222222#sec" },
    { messageId: "msg-private-1", from: { kind: "app", identityId: "app:cloudflare", label: "Cloudflare" }, body: "masked", metadata: { xmatrixPrivateConnectorResultOwner: "u1" } },
  ], "u1");
  assert.deepEqual(basic.launchSourceMessageIds, ["norn:r1:0", "msg-user-call-1", "msg-call-1", "msg-prose-1", "msg-private-1"]);
  assert.deepEqual(basic.launchQueryMessageIds, ["norn:r1:0"]);
  assert.deepEqual(basic.agentMessageIds, ["norn:r1:0", "msg-call-1", "msg-prose-1"]);
  assert.deepEqual(basic.inlineEmbedPageIds, ["22222222-2222-2222-2222-222222222222"]);
  assert.deepEqual(basic.inlineChipOnlyPageIds, ["11111111-1111-1111-1111-111111111111"]);

  const cappedMsgs = [
    ...Array.from({ length: 120 }, (_, i) => ({ messageId: `msg-agent-${i}`, from: { kind: "agent", identityId: "agent:a1", label: "assistant" }, body: `Update page:11111111-1111-1111-1111-${String(i).padStart(12, "0")}#sec and page:22222222-2222-2222-2222-${String(i).padStart(12, "0")}` })),
    ...Array.from({ length: 110 }, (_, i) => ({ messageId: `msg-priv-${i}`, from: { kind: "app", identityId: "app:cloud", label: "Cloud" }, body: "masked", metadata: { xmatrixPrivateConnectorResultOwner: "u1" } })),
  ];
  const capped = extractBundleWindowTargets(cappedMsgs, "u1");
  assert.deepEqual([capped.agentMessageIds.length, capped.agentMessageIds[0], capped.agentMessageIds.at(-1)], [100, "msg-agent-20", "msg-agent-119"]);
  assert.deepEqual([capped.ownedPrivateResultMessageIds.length, capped.ownedPrivateResultMessageIds[0], capped.ownedPrivateResultMessageIds.at(-1)], [100, "msg-priv-10", "msg-priv-109"]);
  assert.equal(capped.inlineEmbedPageIds[0], "11111111-1111-1111-1111-000000000119");
  assert.equal(capped.inlineChipOnlyPageIds[0], "22222222-2222-2222-2222-000000000119");

  const receipt = (messageId, replyToMessageId) => ({ messageId, replyToMessageId, from: { kind: "app", identityId: "app:gmail" }, body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].", metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "u1" } });
  assert.deepEqual(extractBundleWindowTargets([
    receipt("orphan-receipt", "outside-window-cmd"),
    { messageId: "cmd-1", from: { kind: "agent", identityId: "agent:a1" }, body: "@gmail:read:1a22e067b22ece51", metadata: { xmatrixConnectorResultVisibility: "private" } },
    receipt("folded-receipt-1", "cmd-1"),
    { messageId: "top-level-mail-card", from: { kind: "app", identityId: "app:gmail" }, body: "A new Gmail message is available.", metadata: { xmatrixPrivateConnectorResultOwner: "u1" } },
  ], "u1").ownedPrivateResultMessageIds, ["orphan-receipt", "top-level-mail-card"]);

  // readBatchTailPageSummaries skips DB with no page refs
  assert.equal(await readBatchTailPageSummaries({}, { spaceId: "sp-1", actorUserId: "u1", tails: [{ messages: [{ messageId: "m1", body: "Plain status text" }] }] }), undefined);

  // finishChannelOpenBundle single-session read
  const chipPageId = "11111111-1111-1111-1111-111111111111";
  const combinedCalls = [];
  const bundle = await finishChannelOpenBundle({}, {
    channelId: "ch-release", actorUserId: "u1", historyContentRevision: 7,
    historyMessages: Array.from({ length: 16 }, (_, i) => ({
      messageId: i === 15 ? "ffff-newest-msg" : `${String(i).padStart(4, "0")}-older-msg`,
      from: { kind: "agent", identityId: "agent:a1", label: "assistant" },
      body: i === 15 ? `Patrol done, see page:${chipPageId}` : `Patrol ${i}`,
    })),
    parallelReads: {
      route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }),
      regionOnly: false, evaluationTraces: Promise.resolve([]), pendingCrossSpaceReads: Promise.resolve([]), connectorActionRequests: Promise.resolve([]),
      memoryContext: Promise.resolve({
        entries: [{ eventId: "ev-1", conversationId: "ch-release", pageId: "pg-trail", pageTitle: "Trail", headRevision: 2, blockId: "sec-1", actorKind: "agent", actorId: "agent:a1", actorName: "a1", verb: "editing", scope: "section", revision: 2, baseRevision: 1, charOffset: null, charEnd: null, focusText: null, createdAt: "2026-12-15T00:00:00.000Z" }],
        links: [{ linkId: "lnk-1", spaceId: "sp-1", pageId: "pg-linked", conversationId: "ch-release", source: "manual", firstSeenAt: "2026-12-15T00:00:00.000Z", lastSeenAt: "2026-12-15T00:00:00.000Z" }],
      }),
    },
  }, {
    pageRepo: {
      readOpenBundleEditsAndPages: async (args) => {
        combinedCalls.push(args);
        return {
          pageEdits: { spaceId: "sp-1", edits: [{ messageId: "ffff-newest-msg", pageId: "pg-handbook", title: "Release Handbook", revisions: [{ revision: 430, basedOnRevision: 429 }] }], contentAuthority: { protocolVersion: 1, contentRevision: 7 } },
          pageDocuments: { "pg-handbook": { pageId: "pg-handbook", spaceId: "sp-1", title: "Release Handbook", headRevision: 430, body: "# Release Handbook\n\n## Status\nGreen" } },
          pageRevisions: { "pg-handbook:429": { pageId: "pg-handbook", spaceId: "sp-1", title: "Release Handbook", headRevision: 430, body: "# Release Handbook\n\n## Status\nPending" } },
          summaries: [{ pageId: chipPageId, title: "Chip Page", headRevision: 3 }],
        };
      },
    },
  });
  assert.equal(combinedCalls.length, 1);
  assert.equal(combinedCalls[0].expectedContentRevision, 7);
  assert.deepEqual(combinedCalls[0].inlineChipOnlyPageIds, [chipPageId]);
  assert.deepEqual(combinedCalls[0].linkedCandidates, [{ pageId: "pg-linked", alwaysInclude: true }]);
  assert.equal(bundle?.pageDocuments?.["pg-handbook"]?.headRevision, 430);
  assert.equal(bundle?.pageSummaries?.["pg-handbook"]?.sections?.status, "Status");

  // Counterexample: a section-scoped edit page link outside the 40-message pageEdits tail
  // and outside memoryCursorTrail must still request head-1 in trailEditedPageIds so
  // MemoryLiveBlockWindow never stalls Frame 0 on a post-mount diff-baseline read.
  const editLinkCalls = [];
  const makeLink = (linkId, pageId, blockId, source) => ({
    linkId, spaceId: "sp-1", pageId, blockId, conversationId: "ch-older-edit-link", source,
    firstSeenAt: "2026-12-15T00:00:00.000Z", lastSeenAt: "2026-12-15T00:00:00.000Z",
  });
  await finishChannelOpenBundle({}, {
    channelId: "ch-older-edit-link", actorUserId: "u1", historyContentRevision: 4,
    historyMessages: [{ messageId: "m-user", from: { kind: "user", identityId: "user:u1", label: "Daniel" }, body: "Follow up" }],
    parallelReads: {
      route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }), regionOnly: false,
      evaluationTraces: Promise.resolve([]), pendingCrossSpaceReads: Promise.resolve([]), connectorActionRequests: Promise.resolve([]),
      memoryContext: Promise.resolve({
        entries: [],
        links: [
          makeLink("lnk-sec-edit", "pg-sec-edit", "status", "edit"),
          makeLink("lnk-whole-edit", "pg-whole-edit", "", "edit"),
          makeLink("lnk-sec-read", "pg-sec-read", "status", "read"),
        ],
      }),
    },
  }, {
    pageRepo: {
      readOpenBundleEditsAndPages: async (args) => {
        editLinkCalls.push(args);
        return { pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: undefined };
      },
    },
  });
  assert.equal(editLinkCalls.length, 1);
  assert.deepEqual(editLinkCalls[0].trailEditedPageIds, ["pg-sec-edit"]);

  // Parallel memoryContextWallMs across history overlap
  for (const [memoryMs, historyMs, expectedMs] of [[100, 180, 100], [180, 100, 180], [100, 100, 100]]) {
    const clock = createControlledClock();
    const metrics = createChannelOpenPhaseMetrics("initial");
    const pr = startChannelOpenParallelReads({}, { channelId: "ch-mem", actorUserId: "u1" }, {
      route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }),
      pageRepo: { readConversationMemoryContext: async () => { await clock.sleep(memoryMs); return { entries: [], links: [] }; } },
      metrics, now: clock.now,
    });
    await clock.advanceBy(historyMs);
    await clock.runToCompletion(finishChannelOpenBundle({}, { channelId: "ch-mem", actorUserId: "u1", historyMessages: [], historyContentRevision: 1, parallelReads: pr }, {
      pageRepo: { readOpenBundleEditsAndPages: async () => ({ pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: undefined }) },
      metrics, now: clock.now,
    }));
    assert.equal(metrics.memoryContextWallMs, expectedMs);
  }

  // Combined Wave-1 memoryContext + sidecar probes on primary shard avoid extra DB checkouts
  const combinedSidecarCalls = [];
  const runWave1NoEditsProbe = async ({ channelId, contentRevision, hasEvaluationTraces, messageId }) => {
    let wave2Calls = 0;
    const pr = startChannelOpenParallelReads(
      { RELAY_POSTGRES_SHARD_ID: "shard-0" },
      { channelId, actorUserId: "u1" },
      {
        route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }),
        pageRepo: {
          readConversationMemoryContext: async (args) => {
            combinedSidecarCalls.push(args);
            return {
              spaceId: "sp-1", entries: [], links: [], memberRole: "owner",
              hasEvaluationTraces, crossSpaceReadNotices: [], hasPendingActionRequests: false,
              contentRevision, hasPageEdits: false,
            };
          },
        },
      },
    );
    const sidecars = await Promise.all([pr.evaluationTraces, pr.pendingCrossSpaceReads, pr.connectorActionRequests]);
    const bundle = await finishChannelOpenBundle(
      { RELAY_POSTGRES_SHARD_ID: "shard-0" },
      {
        channelId, actorUserId: "u1", historyContentRevision: 7, parallelReads: pr,
        historyMessages: [{ messageId, from: { kind: "agent", identityId: "codex" }, body: "Done" }],
      },
      {
        pageRepo: {
          readOpenBundleEditsAndPages: async (args) => {
            wave2Calls += 1;
            assert.deepEqual(args.agentMessageIds, [messageId]);
            return { pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: undefined };
          },
        },
      },
    );
    return { sidecars, bundle, wave2Calls };
  };

  // Matching historyContentRevision + hasPageEdits=false skips Wave-2 editsAndPages completely
  const matched = await runWave1NoEditsProbe({ channelId: "ch-combined", contentRevision: 7, hasEvaluationTraces: false, messageId: "a1" });
  assert.equal(combinedSidecarCalls.length, 1);
  assert.equal(combinedSidecarCalls[0].includeChannelSidecars, true);
  assert.equal(combinedSidecarCalls[0].includePrimaryActionRequestProbe, true);
  assert.deepEqual(matched.sidecars, [[], [], []]);
  assert.equal(matched.wave2Calls, 0);
  assert.deepEqual(matched.bundle?.pageEdits, { messageIds: ["a1"], spaceId: "sp-1", edits: [] });

  // Lagging contentRevision fails closed to Wave-2; hasEvaluationTraces=true omits traces from /open
  const lagged = await runWave1NoEditsProbe({ channelId: "ch-lag", contentRevision: 6, hasEvaluationTraces: true, messageId: "a2" });
  assert.equal(lagged.sidecars[0], undefined);
  assert.equal(lagged.wave2Calls, 1);

  // Private results timings, partial corruption, all-corrupt skip, and reauth revocation
  const encodePayload = async (detail) => {
    const bytes = new TextEncoder().encode(JSON.stringify({ version: 1, detail }));
    return { bytes, checksum: await sha256Hex(bytes), encodedBytes: bytes.byteLength };
  };
  const [p1, p2] = [await encodePayload("Mail body 1"), await encodePayload("Mail body 2")];

  const c0 = createControlledClock();
  const timings = { firstRefsWallMs: 0, objectsWallMs: 0, reauthRefsWallMs: 0 };
  const directRes = await c0.runToCompletion(readConnectorPrivateResults(
    { RELAY_PAYLOAD_BUCKET: { get: async (k) => { await c0.sleep(k === "obj-1" ? 40 : 120); const s = k === "obj-1" ? p1 : p2; return { size: s.encodedBytes, arrayBuffer: async () => s.bytes.buffer.slice(s.bytes.byteOffset, s.bytes.byteOffset + s.bytes.byteLength) }; } } },
    { channelId: "ch-priv", messageIds: ["m1", "m2"], ownerUserId: "u1" },
    {
      timings, now: c0.now,
      content: { connectorResultRefs: async ({ messageIds }) => { await c0.sleep(80); return Object.fromEntries(messageIds.map((id) => [id, { objectKey: id === "m1" ? "obj-1" : "obj-2", encodedBytes: (id === "m1" ? p1 : p2).encodedBytes, checksum: (id === "m1" ? p1 : p2).checksum }])); } },
    },
  ));
  assert.deepEqual(directRes, { results: { m1: "Mail body 1", m2: "Mail body 2" } });
  assert.deepEqual(timings, { firstRefsWallMs: 80, objectsWallMs: 120, reauthRefsWallMs: 80 });

  for (const mode of ["one_corrupt", "all_corrupt", "reauth_revoked"]) {
    const clock = createControlledClock();
    const metrics = createChannelOpenPhaseMetrics("initial");
    let refCalls = 0;
    const privEnv = {
      RELAY_PAYLOAD_BUCKET: {
        get: async (key) => {
          await clock.sleep(160);
          const corrupt = mode === "all_corrupt" || (mode === "one_corrupt" && key === "obj-2");
          const src = key === "obj-1" ? p1 : p2;
          const bytes = corrupt ? new TextEncoder().encode("corrupt") : src.bytes;
          return { size: corrupt ? src.encodedBytes : bytes.byteLength, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
        },
      },
    };
    const contentRepo = {
      connectorResultRefs: async ({ messageIds }) => {
        refCalls += 1;
        await clock.sleep(15);
        const out = {};
        for (const id of messageIds) {
          if (mode === "reauth_revoked" && refCalls === 2 && id === "m2") continue;
          const src = id === "m1" ? p1 : p2;
          out[id] = { objectKey: id === "m1" ? "obj-1" : "obj-2", encodedBytes: src.encodedBytes, checksum: src.checksum };
        }
        return out;
      },
    };
    const pr = startChannelOpenParallelReads({}, { channelId: "ch-priv", actorUserId: "u1" }, {
      route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }),
      pageRepo: { readConversationMemoryContext: async () => ({ entries: [], links: [] }) },
      metrics, now: clock.now,
    });
    const bOut = await clock.runToCompletion(finishChannelOpenBundle(privEnv, {
      channelId: "ch-priv", actorUserId: "u1", historyContentRevision: 1, parallelReads: pr,
      historyMessages: ["m1", "m2"].map((messageId) => ({ messageId, from: { kind: "app", identityId: "app:gmail" }, body: "New mail", metadata: { xmatrixPrivateConnectorResultOwner: "u1" } })),
    }, { pageRepo: { readOpenBundleEditsAndPages: async () => ({ pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: undefined }) }, contentRepo, metrics, now: clock.now }));
    assert.equal(metrics.privateRefsFirstWallMs, 15);
    assert.equal(metrics.privateObjectsWallMs, 160);
    if (mode === "all_corrupt") {
      assert.deepEqual([refCalls, metrics.privateRefsReauthWallMs, metrics.privateResultsWallMs], [1, 0, 175]);
      assert.deepEqual(bOut?.privateConnectorResults, { m1: { status: "unavailable" }, m2: { status: "unavailable" } });
    } else {
      assert.deepEqual([refCalls, metrics.privateRefsReauthWallMs, metrics.privateResultsWallMs], [2, 15, 190]);
      assert.deepEqual(bOut?.privateConnectorResults, { m1: { status: "ok", detail: "Mail body 1" }, m2: { status: "unavailable" } });
    }
  }
});

test("openBundle skips space live-source page refs, strips read-only section PageDocuments on the wire, and avoids full docs/edits on Live Overview", async () => {
  const feedPageId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const readOnlySecPageId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const editedPageId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const liveSourceMeta = {
    xmatrixSpacePageFeed: { version: 1, spaceId: "sp-1", scope: "open", updatedAt: "2026-12-23T12:00:00Z", items: [] },
  };
  const targets = extractBundleWindowTargets([
    { messageId: "app:xmatrix:source:space-pages:ch-ov", from: { kind: "app", identityId: "system" }, body: `Feed page:${feedPageId}#sec`, metadata: liveSourceMeta },
    { messageId: "m-summary", from: { kind: "agent", identityId: "agent:codex" }, body: `See page:${readOnlySecPageId}#status` },
  ], "u1");
  assert.deepEqual(targets.inlineEmbedPageIds, [readOnlySecPageId]);
  assert.deepEqual(targets.inlineChipOnlyPageIds, []);

  const route = Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true });
  const parallel = (extra = {}) => startChannelOpenParallelReads(
    { RELAY_POSTGRES_SHARD_ID: "shard-0" }, { channelId: "ch-ov", actorUserId: "u1" },
    { route, pageRepo: { readConversationMemoryContext: async () => ({
      entries: [], links: [], hasPendingActionRequests: false, crossSpaceReadNotices: [], ...extra,
    }) } },
  );
  const summary = { pageId: readOnlySecPageId, title: "Ref Doc", headRevision: 4, sections: { status: "Status" } };
  // A source may have fallen outside the window. A verified empty edit index
  // requires matching evidence even when layout doesn't use edit cards.
  for (const [liveOverview, hasPageEdits, contentRevision, expectEmpty] of [
    [false, undefined, undefined, false], [true, true, 7, false], [true, false, 6, false], [true, false, 7, true],
  ]) {
    const calls = [];
    const bundle = await finishChannelOpenBundle({}, {
      channelId: "ch-ov", actorUserId: "u1", historyContentRevision: 7,
      historyMessages: [
        ...(liveOverview ? [] : [{ messageId: "feed", from: { kind: "app" }, body: `page:${feedPageId}#sec`, metadata: liveSourceMeta }]),
        { messageId: "m-summary", from: { kind: "agent" }, body: `See page:${readOnlySecPageId}#status` },
      ],
      parallelReads: parallel({ liveOverview, contentRevision, hasPageEdits,
        links: hasPageEdits ? [{ pageId: editedPageId, source: "edit" }] : [] }),
    }, {
      pageRepo: { readOpenBundleEditsAndPages: async (args) => {
        calls.push(args);
        return { pageDocuments: {}, pageRevisions: {}, summaries: [summary] };
      } },
    });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].agentMessageIds, []);
    assert.deepEqual(calls[0].linkedCandidates, []);
    assert.deepEqual(calls[0].inlineEmbedPageIds, []);
    assert.deepEqual(calls[0].sectionSummaryPageIds, [readOnlySecPageId]);
    assert.equal(calls[0].maxRevisions, 0);
    assert.deepEqual(bundle.pageEdits, expectEmpty ? { messageIds: ["m-summary"], spaceId: "sp-1", edits: [] } : undefined);
    assert.equal(bundle.pageDocuments, undefined);
    assert.equal(bundle.pageRevisions, undefined);
    assert.equal(bundle.pageSummaries[readOnlySecPageId].sections.status, "Status");
  }

  // Regular Flow keeps full PageDocuments for edited pages while sending only section-enriched pageSummaries
  // for read-only page:<id>#<section> citations.
  const regularBundle = await finishChannelOpenBundle({}, {
    channelId: "ch-reg",
    actorUserId: "u1",
    historyContentRevision: 5,
    historyMessages: [
      { messageId: "m-1", from: { kind: "agent", identityId: "agent:codex" }, body: `Read page:${readOnlySecPageId}#status and edited page:${editedPageId}#notes` },
    ],
    parallelReads: parallel(),
  }, {
    pageRepo: {
      readOpenBundleEditsAndPages: async () => ({
        pageEdits: {
          spaceId: "sp-1",
          edits: [{ messageId: "m-1", pageId: editedPageId, title: "Edited", revisions: [{ revision: 2, basedOnRevision: 1 }] }],
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
        pageDocuments: {
          [editedPageId]: { pageId: editedPageId, spaceId: "sp-1", title: "Edited", headRevision: 2, body: "# Edited\n\n## Notes\nUpdated" },
        },
        pageRevisions: {},
        summaries: [summary],
      }),
    },
  });
  assert.deepEqual(Object.keys(regularBundle?.pageDocuments ?? {}), [editedPageId]);
  assert.equal(regularBundle?.pageSummaries?.[readOnlySecPageId]?.sections?.status, "Status");
  assert.equal(regularBundle?.pageSummaries?.[editedPageId]?.sections?.notes, "Notes");

  // Counterexample: a Flow whose tail has pure connector invocations (agent + human) and `hasPageEdits === false`
  // must still emit verified `pageEdits.messageIds` covering those agent calls (zero DB Wave-2 reads) so the
  // client never misses `openBundle.pageEdits` and blocks first paint on a standalone `page.conversation.edits` call.
  const pureConnectorCalls = [];
  const pureConnectorBundle = await finishChannelOpenBundle({}, {
    channelId: "ch-conn-only",
    actorUserId: "u1",
    historyContentRevision: 11,
    historyMessages: [
      { messageId: "m-user-conn", from: { kind: "user", identityId: "user:u1" }, body: "@cloudflare:list_dns:zone" },
      { messageId: "m-agent-conn", from: { kind: "agent", identityId: "agent:codex" }, body: "@cloudflare:query_database:acct/db SELECT 1" },
    ],
    parallelReads: parallel({ hasPageEdits: false, contentRevision: 11 }),
  }, {
    pageRepo: {
      readOpenBundleEditsAndPages: async (args) => {
        pureConnectorCalls.push(args);
        return { pageDocuments: {}, pageRevisions: {}, summaries: [] };
      },
    },
  });
  assert.equal(pureConnectorCalls.length, 0);
  assert.deepEqual(pureConnectorBundle?.pageEdits, {
    messageIds: ["m-agent-conn"],
    spaceId: "sp-1",
    edits: [],
  });
  assert.deepEqual(pureConnectorBundle?.agentLaunches?.sourceMessageIds, ["m-user-conn", "m-agent-conn"]);

  // Counterexample (SSOT parity with Web openingInlineLinkedPageIds):
  // When >12 links exist and read/reference/jev/resolved-quote links precede edit/manual links,
  // and a reading cursor-trail entry has a blockId, Hub must NOT let read-only trails or
  // non-inline links starve edit/manual/editing-trail pages out of `linkedCandidates`/`trailBlockPageIds`.
  const parityCalls = [];
  const baseTs = "2026-12-26T00:00:00.000Z";
  const noiseLinks = Array.from({ length: 12 }, (_, idx) => ({
    linkId: `lnk-noise-${idx}`,
    conversationId: "ch-parity",
    pageId: `pg-noise-${idx}`,
    blockId: idx % 2 === 0 ? "sec-1" : "",
    source: idx < 4 ? "read" : idx < 8 ? "reference" : idx < 10 ? "jev" : "read",
    createdAt: baseTs,
    lastSeenAt: baseTs,
    ...(idx >= 10 ? { anchor: { quote: "old quote", from: 0, to: 9 }, resolvedAt: baseTs } : {}),
  }));
  await finishChannelOpenBundle({}, {
    channelId: "ch-parity",
    actorUserId: "u1",
    historyContentRevision: 9,
    historyMessages: [{ messageId: "m-1", from: { kind: "user", identityId: "user:u1" }, body: "check parity" }],
    parallelReads: {
      route: Promise.resolve({ placement: ACTIVE_PLACEMENT, fromCache: true }),
      regionOnly: false,
      evaluationTraces: Promise.resolve([]),
      pendingCrossSpaceReads: Promise.resolve([]),
      connectorActionRequests: Promise.resolve([]),
      memoryContext: Promise.resolve({
        entries: [
          { eventId: "ev-r", conversationId: "ch-parity", pageId: "pg-read-trail", pageTitle: "ReadTrail", headRevision: 2, blockId: "sec-r", actorKind: "agent", actorId: "agent:a1", actorName: "a1", verb: "reading", scope: "section", revision: 2, baseRevision: null, charOffset: null, charEnd: null, focusText: null, createdAt: baseTs },
          { eventId: "ev-e", conversationId: "ch-parity", pageId: "pg-edit-trail", pageTitle: "EditTrail", headRevision: 3, blockId: "sec-e", actorKind: "agent", actorId: "agent:a1", actorName: "a1", verb: "editing", scope: "section", revision: 3, baseRevision: 2, charOffset: null, charEnd: null, focusText: null, createdAt: baseTs },
        ],
        links: [
          ...noiseLinks,
          { linkId: "lnk-edit", conversationId: "ch-parity", pageId: "pg-edit-link", blockId: "sec-edit", source: "edit", createdAt: baseTs, lastSeenAt: baseTs },
          { linkId: "lnk-manual", conversationId: "ch-parity", pageId: "pg-manual-link", blockId: "sec-manual", source: "manual", createdAt: baseTs, lastSeenAt: baseTs },
        ],
      }),
    },
  }, {
    pageRepo: {
      readOpenBundleEditsAndPages: async (args) => {
        parityCalls.push(args);
        return { pageDocuments: {}, pageRevisions: {}, summaries: [] };
      },
    },
  });
  assert.equal(parityCalls.length, 1);
  assert.deepEqual(parityCalls[0].linkedCandidates, [
    { pageId: "pg-edit-link", alwaysInclude: true },
    { pageId: "pg-manual-link", alwaysInclude: true },
  ]);
  assert.deepEqual(parityCalls[0].trailBlockPageIds, ["pg-edit-trail"]);
  assert.deepEqual(parityCalls[0].trailEditedPageIds.sort(), ["pg-edit-link", "pg-edit-trail"]);
});
