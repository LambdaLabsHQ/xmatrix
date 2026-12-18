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

test("bundled page edits must match the independently read history, including an empty answer", () => {
  const authority = (contentRevision) => ({ protocolVersion: 1, contentRevision });
  assert.equal(editsMatchOpeningHistory(0, authority(0)), true);
  assert.equal(editsMatchOpeningHistory(4, authority(4)), true);
  for (const edits of [undefined, null, authority(3), authority(5), authority("4"), { protocolVersion: 2, contentRevision: 4 }]) {
    assert.equal(editsMatchOpeningHistory(4, edits), false);
  }
  assert.equal(editsMatchOpeningHistory(null, authority(0)), false);
  assert.equal(editsMatchOpeningHistory(null, undefined), false);
});

function makeFocusHarness({ openBundleAtomicTimeoutMs, readOpenBundle }) {
  const extraFrames = [];
  const sampleMessage = {
    channelId: "ch-1",
    messageId: "msg-1",
    body: "Hello",
    sentAt: "2026-12-07T00:00:00.000Z",
    from: { kind: "user", identityId: "user:u1", userId: "u1", label: "Ada" },
  };
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    ...(openBundleAtomicTimeoutMs !== undefined ? { openBundleAtomicTimeoutMs } : {}),
    readHistory: async () => ({
      channelId: "ch-1",
      messages: [sampleMessage],
      hasMore: false,
      historyHeadSequence: 1,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    }),
    readOpenBundle,
  });
  const focus = (requestId) => port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId, channelId: "ch-1", historyLimit: 10, order: "position", includeOpenBundle: true },
    (frame) => extraFrames.push(frame),
  );
  return { focus, extraFrames };
}

test("PostgresHumanPort.focusChannel embeds openBundle atomically in channel_history when ready within budget", async () => {
  let seenWindow;
  const { focus, extraFrames } = makeFocusHarness({
    readOpenBundle: async ({ historyPromise }) => {
      seenWindow = await historyPromise;
      return {
        channelId: "ch-1",
        spaceId: "sp-1",
        evaluationTraces: [],
        pendingCrossSpaceReads: [],
        connectorActionRequests: [],
      };
    },
  });

  const historyFrame = await focus("req-1");

  assert.equal(historyFrame.type, "channel_history");
  assert.equal(historyFrame.channelId, "ch-1");
  assert.equal(seenWindow.messages.length, 1);
  assert.equal(seenWindow.contentRevision, 1);
  assert.equal(historyFrame.openBundle?.spaceId, "sp-1");
  assert.equal(extraFrames.length, 0);
});

test("PostgresHumanPort.focusChannel degrades gracefully to streaming channel_open_bundle when bundle exceeds atomic timeout", async () => {
  let resolveBundle;
  const bundlePromise = new Promise((resolve) => { resolveBundle = resolve; });
  const { focus, extraFrames } = makeFocusHarness({
    openBundleAtomicTimeoutMs: 15,
    readOpenBundle: async ({ historyPromise }) => {
      await historyPromise;
      return bundlePromise;
    },
  });

  const historyFrame = await focus("req-slow");

  assert.equal(historyFrame.type, "channel_history");
  assert.equal(historyFrame.openBundle, undefined);
  assert.equal(extraFrames.length, 0);

  resolveBundle({
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [],
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(extraFrames.length, 1);
  assert.equal(extraFrames[0].type, "channel_open_bundle");
  assert.equal(extraFrames[0].requestId, "req-slow");
  assert.deepEqual(extraFrames[0].contentAuthority, historyFrame.contentAuthority);
});

test("PostgresHumanPort.focusChannel fails closed and emits no channel_open_bundle when readHistory rejects", async () => {
  const extraFrames = [];
  let bundleSawNull = false;
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: async () => { throw new Error("Channel not found"); },
    readOpenBundle: async ({ historyPromise }) => {
      const msgs = await historyPromise;
      bundleSawNull = msgs === null;
      return msgs === null ? null : { channelId: "ch-denied", spaceId: "sp-1" };
    },
  });

  await assert.rejects(() => port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId: "req-2", channelId: "ch-denied", historyLimit: 10, includeOpenBundle: true },
    (frame) => extraFrames.push(frame),
  ), /Channel not found/);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(bundleSawNull, true);
  assert.equal(extraFrames.length, 0);
});

test("PostgresHumanPort.focusChannel enables fold-aware position expansion and accepts up to 100 fold-expanded rows", async () => {
  const seenReads = [];
  const expandedMessages = Array.from({ length: 65 }, (_, idx) => ({
    channelId: "ch-health",
    messageId: `msg-${idx + 1}`,
    body: idx < 10 ? `Summary ${idx + 1}` : "@cloudflare:query_database:123 SELECT 1",
    sentAt: "2026-12-14T14:00:00.000Z",
    from: { kind: "agent", identityId: "agent:antigravity", instanceId: "ins-8", label: "antigravity" },
  }));
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: async (read) => {
      seenReads.push(read);
      return {
        channelId: "ch-health",
        messages: expandedMessages,
        hasMore: true,
        historyHeadSequence: 343,
        contentAuthority: { protocolVersion: 1, contentRevision: 9 },
      };
    },
  });

  const frame = await port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId: "req-fold", channelId: "ch-health", historyLimit: 10, order: "position" },
  );

  assert.equal(seenReads.length, 1);
  assert.equal(seenReads[0].limit, 10);
  assert.equal(seenReads[0].order, "position");
  assert.equal(seenReads[0].expandFoldedTo, 100);
  assert.equal(frame.type, "channel_history");
  assert.equal(frame.messages.length, 65);
  assert.equal(frame.hasMore, true);
});

test("committedChannelWithLiveHumanPresence skips redundant getChannel re-read when there are no live human sessions", async () => {
  let getChannelCalls = 0;
  const committed = { id: "ch-new", spaceId: "sp-1", name: "New", mode: "open", version: 1 };
  const result = await committedChannelWithLiveHumanPresence({
    env: {},
    channelId: "ch-new",
    principal: { kind: "user", id: "u1" },
    committed,
    sessions: Promise.resolve([]),
    boundary: {
      getRelayRuntime: () => { throw new Error("unused"); },
      getChannel: async () => { getChannelCalls += 1; return { channel: committed }; },
    },
  });
  assert.equal(result, committed);
  assert.equal(getChannelCalls, 0);
});

test("registerDirectReadCors answers 204 preflights for static /api/channels/open and previously missing channel/page routes", async () => {
  const app = new Hono();
  registerDirectReadCors(app);
  app.post("/api/relay-v2/message-attachments/product-media", () => new Response("ok", {
    headers: { "x-xmatrix-attachment-size": "2" },
  }));
  const env = { APP_URL: "https://xmatrix.sh" };
  const cases = [
    ["POST", "/api/channels/open"],
    ["POST", "/api/channels/tails"],
    ["POST", "/api/channels"],
    ["POST", "/api/channels/ch-1/messages"],
    ["POST", "/api/channels/ch-1/read"],
    ["GET", "/api/channels/ch-1/evaluation-traces"],
    ["GET", "/api/channels/ch-1/messages/msg-1/revisions"],
    ["GET", "/api/spaces/sp-1/app-connections"],
    ["GET", "/api/spaces/sp-1/norn-requests/ref-1"],
    ["GET", "/api/spaces/sp-1/norn-programs/prog-1"],
    ["GET", "/api/spaces/sp-1/pages/page-1/comments"],
    ["GET", "/api/spaces/sp-1/pages/page-1/programs"],
    ["POST", "/api/relay-v2/message-attachments/product-media"],
    ["POST", "/api/relay-v2/message-attachments/product-media/stream-ticket"],
    ["GET", "/api/relay-v2/message-attachments/product-media/stream"],
    ["HEAD", "/api/relay-v2/message-attachments/product-media/stream"],
  ];
  for (const [method, path] of cases) {
    const response = await app.fetch(
      new Request(`https://xmatrix-hub.xmatrix.sh${path}`, {
        method: "OPTIONS",
        headers: {
          origin: "https://xmatrix.sh",
          "access-control-request-method": method,
        },
      }),
      env,
    );
    assert.equal(response.status, 204, `${method} ${path} must return 204 CORS preflight`);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /\brange\b/u);
  }
  const direct = await app.fetch(
    new Request("https://xmatrix-hub.xmatrix.sh/api/relay-v2/message-attachments/product-media", {
      method: "POST",
      headers: { origin: "https://xmatrix.sh" },
    }),
    env,
  );
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /x-xmatrix-attachment-size/u);
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /content-range/u);
});

async function encodeSqlMessageRow({ channelId, messageId, seq, body, metadata }) {
  const sender = {
    identityId: "agent:antigravity",
    kind: "agent",
    agentId: "agent:antigravity",
    label: "antigravity:8",
    name: "antigravity",
    instanceId: "ins-8",
    channelInstanceId: "8",
    instanceLabel: "antigravity:8",
    userId: "u1",
  };
  const sentAt = new Date(Date.parse("2026-12-14T14:00:00.000Z") + seq * 1000).toISOString();
  const prepared = await prepareRelayV2MessageRecord({
    messageId,
    channelId,
    timelineSequence: seq,
    senderKind: "agent",
    senderId: "agent:antigravity",
    messageKind: "text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt,
    body,
    senderSnapshot: sender,
    ...(metadata ? { residual: { appMetadata: metadata } } : {}),
  });
  return {
    message_id: messageId,
    channel_id: channelId,
    timeline_sequence: seq,
    position: String(seq).padStart(19, "0"),
    entity_version: 1,
    author_kind: "agent",
    author_id: "agent:antigravity",
    message_kind: "text",
    content_hash: prepared.bodyHash,
    payload_kind: "inline",
    payload_ref: "inline:1",
    reactions_json: [],
    annotations_json: [],
    attachments_json: [],
    sent_at: sentAt,
    edited_at: null,
    recalled_at: null,
    deleted_at: null,
    updated_at: sentAt,
    search_rank_sequence: seq,
    codec_id: prepared.codecId,
    payload_schema_version: prepared.payloadSchemaVersion,
    field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    body_hash: prepared.bodyHash,
    sender_snapshot_digest: prepared.senderSnapshotDigest,
    record_digest: prepared.recordDigest,
    record_encoded_bytes: prepared.recordEncodedBytes,
    preview_json: { bodyPreview: body.slice(0, 200), senderSnapshot: { label: "Assistant" } },
    history_authorized: true,
    acknowledged_sequence: 0,
    content_revision: 1,
    history_head_sequence: seq,
    thread_channel_id: null,
    thread_updated_at: null,
    reply_count: null,
    reply_rows: null,
  };
}

function makeFoldMockDb(rowsByChannel, pageEditsByChannel = new Map(), emptyMemory = new Map()) {
  const historyQueries = [];
  const batchQueries = [];
  const query = async (q) => {
    if (q.name === "channel_space_directory_resolve_placed_v1") {
      return [{
        channel_id: q.values[0], space_id: "sp-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1,
        placement_space_id: "sp-1", placement_shard_id: "shard-0", placement_placement_epoch: 1,
        placement_state: "active", placement_target_shard_id: null, placement_plan_class: "standard",
        placement_fencing_token: "fence-1", placement_updated_at: "2026-12-14T14:00:00.000Z",
      }];
    }
    if (q.name === "channel_space_directory_resolve_v2") {
      return [{ channel_id: q.values[0], space_id: "sp-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
    }
    if (q.name === "space_placement_resolve_v1") {
      return [{
        space_id: "sp-1", shard_id: "shard-0", placement_epoch: 1, state: "active",
        plan_class: "standard", fencing_token: "fence-1", target_shard_id: null, updated_at: "2026-12-14T14:00:00.000Z",
      }];
    }
    if (
      q.name === "message_history_position_tail_v3"
      || q.name === "message_history_position_before_pair_v3"
      || q.name === "message_history_position_tail_v3_fold_v4"
      || q.name === "message_history_position_before_pair_v3_fold_v4"
    ) {
      const channelId = q.values[1];
      const baseLimit = q.values[4];
      const limitPlusOne = q.values[5];
      const isFoldQuery = q.name.endsWith("_fold_v4");
      const expandCap = isFoldQuery ? q.values[q.values.length - 2] : baseLimit;
      historyQueries.push({ name: q.name, channelId, limit: baseLimit, ...(isFoldQuery ? { expandCap } : {}) });
      const all = rowsByChannel.get(channelId) ?? [];
      const filtered = q.name.startsWith("message_history_position_before_pair")
        ? all.filter((r) => r.position < q.values[7] || (r.position === q.values[7] && r.message_id < q.values[8]))
        : all;
      const headSeq = all.at(-1)?.timeline_sequence ?? 0;
      const baseDesc = filtered.slice().reverse().slice(0, limitPlusOne);
      const foldableRow = (r) => {
        const preview = r.preview_json?.bodyPreview ?? "";
        return !["xmatrix.message.text", "text", "message"].includes(r.message_kind)
          || r.author_kind === "app"
          || r.preview_json === undefined
          || r.preview_json === null
          || /^@[a-zA-Z][a-zA-Z0-9_-]*:[a-zA-Z]/u.test(String(preview).trimStart());
      };
      const shouldExpand = isFoldQuery && baseDesc.length > baseLimit && baseDesc.some(foldableRow);
      const desc = shouldExpand ? filtered.slice().reverse().slice(0, expandCap + 1) : baseDesc;
      return desc.map((r) => ({ ...r, history_head_sequence: headSeq, fold_expanded: shouldExpand }));
    }
    if (q.name === "message_history_batch_tails_v5") {
      const requestedIds = q.values[3];
      const perChannelLimit = q.values[4];
      const expandLimit = q.values[5];
      const perChannelMaxBytes = q.values[6];
      batchQueries.push({
        channelIds: [...requestedIds],
        limit: perChannelLimit,
        expandLimit,
        perChannelMaxBytes,
        totalMaxBytes: q.values[7],
      });
      return [{
        principal_authorized: true,
        tails: requestedIds.map((cid) => {
          const all = rowsByChannel.get(cid) ?? [];
          const base = all.slice(-(perChannelLimit + 1));
          const baseBytes = base.reduce((sum, r) => sum + Number(r.record_encoded_bytes || 1024), 0);
          const hasFoldable = base.some((r) => {
            const preview = r.preview_json?.bodyPreview ?? "";
            return !["xmatrix.message.text", "text", "message"].includes(r.message_kind)
              || r.author_kind === "app"
              || r.preview_json === undefined
              || r.preview_json === null
              || /^@[a-zA-Z][a-zA-Z0-9_-]*:[a-zA-Z]/u.test(String(preview).trimStart());
          });
          const shouldExpand = expandLimit > perChannelLimit && base.length > perChannelLimit
            && baseBytes < perChannelMaxBytes && hasFoldable;
          const effLimit = shouldExpand ? expandLimit : perChannelLimit;
          const fetched = shouldExpand ? all.slice(-(expandLimit + 1)) : base;
          const newestFirst = fetched.slice().reverse().slice(0, effLimit);
          const kept = [];
          let chBytes = 0;
          for (const row of newestFirst) {
            const rowBytes = Math.max(Number(row.record_encoded_bytes || 1024), 512);
            if (kept.length > 0 && chBytes + rowBytes > perChannelMaxBytes) break;
            kept.push(row);
            chBytes += rowBytes;
          }
          kept.reverse();
          return {
            channel_id: cid,
            content_revision: 1,
            history_head_sequence: all.at(-1)?.timeline_sequence ?? 0,
            has_page_edits: pageEditsByChannel.get(cid),
            empty_memory_context: emptyMemory.get(cid),
            fold_expanded: shouldExpand,
            has_more: fetched.length > kept.length,
            byte_trimmed: kept.length < Math.min(fetched.length, effLimit),
            raw_rows: kept,
          };
        }),
      }];
    }
    return [];
  };
  const database = {
    cacheMode: "disabled",
    query,
    transaction: async (_ctx, run) => run({ query }),
    openSession: () => ({
      cacheMode: "disabled",
      query,
      transaction: async (_tctx, trun) => trun({ query }),
      close: async () => {},
    }),
  };
  return { database, historyQueries, batchQueries };
}

test("Hub post-decode fold expansion expands encoded connector tails in single-channel and batch-tail reads with zero extra SQL on prose channels", async () => {
  const healthRows = [];
  for (let i = 1; i <= 25; i += 1) {
    healthRows.push(await encodeSqlMessageRow({ channelId: "ch-health", messageId: `prose-${i}`, seq: i, body: `Health update ${i}.` }));
  }
  for (let i = 1; i <= 37; i += 1) {
    healthRows.push(await encodeSqlMessageRow({
      channelId: "ch-health", messageId: `call-${i}`, seq: 25 + i,
      body: `@cloudflare:query_database:acct-123/demo-db SELECT ${i}`,
    }));
  }
  const shortFoldRows = [];
  for (let i = 1; i <= 13; i += 1) {
    shortFoldRows.push(await encodeSqlMessageRow({ channelId: "ch-short-fold", messageId: `sp-${i}`, seq: i, body: `Short note ${i}.` }));
  }
  for (let i = 1; i <= 37; i += 1) {
    shortFoldRows.push(await encodeSqlMessageRow({
      channelId: "ch-short-fold", messageId: `sc-${i}`, seq: 13 + i,
      body: `@cloudflare:query_database:acct-123/demo-db SELECT ${i}`,
    }));
  }
  const alternatingRows = [];
  for (let i = 1; i <= 22; i += 1) {
    alternatingRows.push(await encodeSqlMessageRow({ channelId: "ch-alt", messageId: `alt-p-${i}`, seq: i * 2 - 1, body: `Check ${i}.` }));
    alternatingRows.push(await encodeSqlMessageRow({
      channelId: "ch-alt", messageId: `alt-ro-${i}`, seq: i * 2,
      body: `@sentry:list_issues:acme/service limit=${i}`,
      metadata: { xmatrixConnectorResultVisibility: "public" },
    }));
  }
  const proseRows = [];
  for (let i = 1; i <= 20; i += 1) {
    proseRows.push(await encodeSqlMessageRow({ channelId: "ch-prose", messageId: `plain-${i}`, seq: i, body: `Ordinary paragraph ${i}.` }));
  }

  const rowsByChannel = new Map([
    ["ch-health", healthRows],
    ["ch-short-fold", shortFoldRows],
    ["ch-alt", alternatingRows],
    ["ch-prose", proseRows],
  ]);
  const { database, historyQueries, batchQueries } = makeFoldMockDb(rowsByChannel);
  const env = { RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const principal = { kind: "user", id: "u1" };

  // 1. Single-channel read on 25 prose + 37 trailing connector calls -> 9 prose + 37 calls = 46 rows in 1 SQL query.
  const queriesBeforeHealth = historyQueries.length;
  const health = await postgresMessageHistory(env, {
    channelId: "ch-health", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  }, { database });
  assert.equal(health.messages.length, 46);
  assert.equal(health.messages[0].messageId, "prose-17");
  assert.equal(health.messages.at(-1).messageId, "call-37");
  assert.equal(health.hasMore, true);
  assert.equal(historyQueries.length - queriesBeforeHealth, 1, "folded open expands in 1 single SQL query");

  // 1b. Short folded channel (13 prose + 37 calls = 50 rows, reached start in Phase 2) ->
  //     returns all 50 rows with hasMore=false in one response so Frame 0 renders top-aligned.
  const shortFold = await postgresMessageHistory(env, {
    channelId: "ch-short-fold", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  }, { database });
  assert.equal(shortFold.messages.length, 50);
  assert.equal(shortFold.messages[0].messageId, "sp-1");
  assert.equal(shortFold.messages.at(-1).messageId, "sc-37");
  assert.equal(shortFold.hasMore, false);

  // 2. Single-channel read on alternating same-author prose + read-only calls -> 20 rows (10 visible blocks).
  const alt = await postgresMessageHistory(env, {
    channelId: "ch-alt", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  }, { database });
  assert.equal(alt.messages.length, 20);
  assert.equal(alt.messages[0].messageId, "alt-p-13");
  assert.equal(alt.messages.at(-1).messageId, "alt-ro-22");
  assert.equal(alt.hasMore, true);

  // 3. Ordinary prose channel -> exact 10 rows and exact 1 SQL query (zero Phase-2 overhead).
  const queriesBeforeProse = historyQueries.length;
  const plain = await postgresMessageHistory(env, {
    channelId: "ch-prose", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  }, { database });
  assert.equal(plain.messages.length, 10);
  assert.equal(plain.messages[0].messageId, "plain-11");
  assert.equal(plain.hasMore, true);
  assert.equal(historyQueries.length - queriesBeforeProse, 1);

  // 4. Batch warmup tails -> expands ch-health (46 rows) and ch-short-fold (all 50 rows, hasMore=false),
  //    never re-queries ch-prose (stays 10 rows), all in ONE single batch SQL query.
  const batch = await postgresBatchChannelHistoryTails(env, {
    spaceId: "sp-1", channelIds: ["ch-health", "ch-short-fold", "ch-prose"], limit: 10, principal,
  }, { database });
  const healthTail = batch.tails.find((t) => t.channelId === "ch-health");
  const shortFoldTail = batch.tails.find((t) => t.channelId === "ch-short-fold");
  const proseTail = batch.tails.find((t) => t.channelId === "ch-prose");
  assert.equal(healthTail?.messages.length, 46);
  assert.equal(healthTail?.messages[0].messageId, "prose-17");
  assert.equal(healthTail?.messages.at(-1).messageId, "call-37");
  assert.equal(healthTail?.hasMore, true);
  assert.equal(shortFoldTail?.messages.length, 50);
  assert.equal(shortFoldTail?.messages[0].messageId, "sp-1");
  assert.equal(shortFoldTail?.hasMore, false);
  assert.equal(proseTail?.messages.length, 10);
  assert.equal(proseTail?.messages[0].messageId, "plain-11");
  assert.equal(batchQueries.length, 1, "folded batch warmup completes in 1 single SQL query");
  assert.deepEqual(batchQueries[0].channelIds, ["ch-health", "ch-short-fold", "ch-prose"]);
  assert.equal(batchQueries[0].limit, 10);
  assert.equal(batchQueries[0].expandLimit, 100);
  assert.equal(batchQueries[0].perChannelMaxBytes, 256 * 1024);
  assert.equal(batchQueries[0].totalMaxBytes, 1024 * 1024);

  // 4b. Omitting `limit` in batch warmup uses the DB default (25 visible blocks), matching explicit `limit: 25`.
  const defaultBatch = await postgresBatchChannelHistoryTails(env, {
    spaceId: "sp-1", channelIds: ["ch-health"], principal,
  }, { database });
  const explicit25Batch = await postgresBatchChannelHistoryTails(env, {
    spaceId: "sp-1", channelIds: ["ch-health"], limit: 25, principal,
  }, { database });
  assert.equal(defaultBatch.tails[0]?.messages.length, 62);
  assert.equal(defaultBatch.tails[0]?.messages[0].messageId, "prose-1");
  assert.equal(defaultBatch.tails[0]?.hasMore, false);
  assert.deepEqual(
    defaultBatch.tails[0]?.messages.map((m) => m.messageId),
    explicit25Batch.tails[0]?.messages.map((m) => m.messageId),
  );
  assert.equal(defaultBatch.tails[0]?.hasMore, explicit25Batch.tails[0]?.hasMore);

  // 5. Fallback Phase-2 atomic re-read when a channel folds without matching SQL probe:
  //    concurrent move + append between Phase 1 and Phase 2 yields zero duplicate IDs and matching head.
  const liveRows = healthRows.map((row) => ({ ...row, preview_json: { bodyPreview: "neutral preview", senderSnapshot: { label: "Assistant" } } }));
  const appendedRow = {
    ...(await encodeSqlMessageRow({
      channelId: "ch-live", messageId: "call-38", seq: 63,
      body: "@cloudflare:query_database:acct-123/demo-db SELECT 38",
    })),
    preview_json: { bodyPreview: "neutral preview", senderSnapshot: { label: "Assistant" } },
  };
  let liveReadCount = 0;
  const liveMock = makeFoldMockDb(new Map([["ch-live", liveRows]]));
  const origQuery = liveMock.database.query;
  const wrappedQuery = async (q) => {
    if (q.name === "message_history_position_tail_v3_fold_v4" || q.name === "message_history_position_tail_v3") {
      liveReadCount += 1;
      if (liveReadCount === 2) {
        // Simulate moving a tail call earlier AND appending seq 63 between Phase 1 and Phase 2.
        const moved = liveRows.splice(liveRows.length - 2, 1)[0];
        moved.position = "0000000000000000025.5";
        liveRows.splice(25, 0, moved);
        liveRows.push(appendedRow);
      }
    }
    return origQuery(q);
  };
  const liveDb = {
    ...liveMock.database,
    query: wrappedQuery,
    transaction: async (_ctx, run) => run({ query: wrappedQuery }),
    openSession: () => ({ cacheMode: "disabled", query: wrappedQuery, transaction: async (_c, r) => r({ query: wrappedQuery }), close: async () => {} }),
  };
  const concurrent = await postgresMessageHistory(env, {
    channelId: "ch-live", principal, limit: 10, order: "position", expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  }, { database: liveDb });
  const uniqueIds = new Set(concurrent.messages.map((m) => m.messageId));
  assert.equal(uniqueIds.size, concurrent.messages.length);
  assert.equal(concurrent.messages.length, 47);
  assert.equal(concurrent.messages.at(-1).messageId, "call-38");
  assert.equal(concurrent.historyHeadSequence, 63);
});

test("extractBundleWindowTargets skips pure connector invocations from agent page-edit and launch queries", () => {
  const targets = extractBundleWindowTargets(
    [
      {
        messageId: "msg-call-1",
        from: { kind: "agent", identityId: "agent:a1", label: "antigravity" },
        body: "@cloudflare:query_database:acct/db SELECT 1",
      },
      {
        messageId: "msg-prose-1",
        from: { kind: "agent", identityId: "agent:a1", label: "antigravity" },
        body: "See page:11111111-1111-1111-1111-111111111111 and page:22222222-2222-2222-2222-222222222222#sec",
      },
      {
        messageId: "msg-private-1",
        from: { kind: "app", identityId: "app:cloudflare", label: "Cloudflare" },
        body: "masked",
        metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
      },
    ],
    "u1",
  );
  assert.deepEqual(targets.launchSourceMessageIds, ["msg-prose-1", "msg-private-1"]);
  assert.deepEqual(targets.agentMessageIds, ["msg-prose-1"]);
  assert.deepEqual(targets.ownedPrivateResultMessageIds, ["msg-private-1"]);
  assert.deepEqual(targets.inlineEmbedPageIds, ["22222222-2222-2222-2222-222222222222"]);
  assert.deepEqual(targets.inlineChipOnlyPageIds, ["11111111-1111-1111-1111-111111111111"]);
});

test("extractBundleWindowTargets prioritizes newest tail messages and inline Memory refs when window exceeds caps", () => {
  const messages = [];
  for (let i = 0; i < 120; i += 1) {
    const suffix = String(i).padStart(12, "0");
    messages.push({
      messageId: `msg-agent-${i}`,
      from: { kind: "agent", identityId: "agent:a1", label: "assistant" },
      body: `Update page:11111111-1111-1111-1111-${suffix}#sec and page:22222222-2222-2222-2222-${suffix}`,
    });
  }
  for (let i = 0; i < 110; i += 1) {
    messages.push({
      messageId: `msg-priv-${i}`,
      from: { kind: "app", identityId: "app:cloud", label: "Cloud" },
      body: "masked",
      metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
    });
  }

  const targets = extractBundleWindowTargets(messages, "u1");
  assert.equal(targets.agentMessageIds.length, 100);
  assert.equal(targets.agentMessageIds[0], "msg-agent-20");
  assert.equal(targets.agentMessageIds.at(-1), "msg-agent-119");

  assert.equal(targets.ownedPrivateResultMessageIds.length, 100);
  assert.equal(targets.ownedPrivateResultMessageIds[0], "msg-priv-10");
  assert.equal(targets.ownedPrivateResultMessageIds.at(-1), "msg-priv-109");

  assert.equal(targets.launchSourceMessageIds.length, 100);
  assert.equal(targets.launchSourceMessageIds[0], "msg-priv-10");
  assert.equal(targets.launchSourceMessageIds.at(-1), "msg-priv-109");

  // Newest tail inline Memory targets must come first so document/summary caps keep Frame-0 refs.
  assert.equal(targets.inlineEmbedPageIds[0], "11111111-1111-1111-1111-000000000119");
  assert.equal(targets.inlineChipOnlyPageIds[0], "22222222-2222-2222-2222-000000000119");
});

test("extractBundleWindowTargets skips folded command receipts while keeping cross-page orphan and fix receipts", () => {
  const makeReceipt = (messageId, replyToMessageId) => ({
    messageId,
    replyToMessageId,
    from: { kind: "app", identityId: "app:gmail" },
    body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].",
    metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "u1" },
  });
  const messages = [
    makeReceipt("orphan-receipt", "outside-window-cmd"),
    {
      messageId: "cmd-1",
      from: { kind: "agent", identityId: "agent:a1" },
      body: "@gmail:read:1a22e067b22ece51",
      metadata: { xmatrixConnectorResultVisibility: "private" },
    },
    makeReceipt("folded-receipt-1", "cmd-1"),
    {
      messageId: "top-level-mail-card",
      from: { kind: "app", identityId: "app:gmail" },
      body: "A new Gmail message is available in u1@example.com.",
      metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
    },
  ];
  const targets = extractBundleWindowTargets(messages, "u1");
  assert.deepEqual(targets.ownedPrivateResultMessageIds, ["orphan-receipt", "top-level-mail-card"]);
});

test("postgresBatchChannelHistoryTails emits empty pageEdits only when DB proves has_page_edits=false", async () => {
  const env = { RELAY_POSTGRES_SHARD_ID: "shard-1" };
  const principal = { kind: "user", id: "u1" };
  const agentRow = await encodeSqlMessageRow({
    channelId: "ch-no-edits", messageId: "msg-agent-1", seq: 1, body: "Status report without memory edits",
  });
  const agentRowEdited = await encodeSqlMessageRow({
    channelId: "ch-has-edits", messageId: "msg-agent-2", seq: 1, body: "Status report with memory edits",
  });
  const { database: mockDb } = makeFoldMockDb(
    new Map([["ch-no-edits", [agentRow]], ["ch-has-edits", [agentRowEdited]]]),
    new Map([["ch-no-edits", false], ["ch-has-edits", true]]),
    new Map([["ch-no-edits", true], ["ch-has-edits", false]]),
  );

  const batch = await postgresBatchChannelHistoryTails(env, {
    spaceId: "sp-1",
    channelIds: ["ch-no-edits", "ch-has-edits"],
    limit: 25,
    principal,
  }, { database: mockDb });

  const noEditsTail = batch.tails.find((t) => t.channelId === "ch-no-edits");
  const hasEditsTail = batch.tails.find((t) => t.channelId === "ch-has-edits");
  assert.deepEqual(noEditsTail?.pageEdits, {
    spaceId: "sp-1",
    messageIds: ["msg-agent-1"],
    edits: [],
  });
  assert.equal(hasEditsTail?.pageEdits, undefined);
  assert.equal(hasEditsTail?.emptyMemoryContext, undefined);
  assert.equal(noEditsTail?.emptyMemoryContext, true);
});

test("postgresBatchChannelHistoryTails enforces per-channel byte caps so large channels never starve remaining channels", async () => {
  const env = { RELAY_POSTGRES_SHARD_ID: "shard-1" };
  const principal = { kind: "user", id: "u1" };
  const rowsByChannel = new Map();
  const largeBody = "X".repeat(60_000);
  const fatRows = [];
  for (let i = 1; i <= 12; i += 1) {
    fatRows.push(await encodeSqlMessageRow({
      channelId: "ch-fat",
      messageId: `fat-${i}`,
      seq: i,
      body: `${i}:${largeBody}`,
    }));
  }
  rowsByChannel.set("ch-fat", fatRows);
  const channelIds = ["ch-fat"];
  for (let c = 1; c <= 12; c += 1) {
    const cid = `ch-small-${c}`;
    channelIds.push(cid);
    const rows = [];
    for (let i = 1; i <= 5; i += 1) {
      rows.push(await encodeSqlMessageRow({
        channelId: cid,
        messageId: `${cid}-m${i}`,
        seq: i,
        body: `Normal update ${i} for ${cid}`,
      }));
    }
    rowsByChannel.set(cid, rows);
  }
  const { database: mockDb, batchQueries } = makeFoldMockDb(rowsByChannel);
  const batch = await postgresBatchChannelHistoryTails(env, {
    spaceId: "sp-1",
    channelIds,
    limit: 25,
    principal,
  }, { database: mockDb });

  assert.equal(batchQueries.length, 1, "byte-trimmed fat channel must not trigger Phase-2 re-query");
  assert.equal(batch.tails.length, 13, "all 13 channels must be returned without starvation");
  const fatTail = batch.tails.find((t) => t.channelId === "ch-fat");
  assert.ok(fatTail && fatTail.messages.length >= 1 && fatTail.messages.length < 12, "fat channel bounded to newest rows");
  assert.equal(fatTail.messages.at(-1).messageId, "fat-12");
  assert.equal(fatTail.hasMore, true);
  for (let c = 1; c <= 12; c += 1) {
    const tail = batch.tails.find((t) => t.channelId === `ch-small-${c}`);
    assert.equal(tail?.messages.length, 5, `small channel ${c} must receive its full tail`);
  }
});

test("readBatchTailPageSummaries skips DB entirely when no tail message contains a page reference", async () => {
  const result = await readBatchTailPageSummaries({}, {
    spaceId: "sp-1",
    actorUserId: "u1",
    tails: [{ messages: [{ messageId: "m1", body: "Plain status text with no refs" }] }],
  });
  assert.equal(result, undefined);
});

test("finishChannelOpenBundle executes edits, page docs, revisions, and summaries in one single-session DB call", async () => {
  const chipPageId = "11111111-1111-1111-1111-111111111111";
  const messages = [];
  for (let i = 0; i < 16; i += 1) {
    const id = i === 15 ? "ffff-newest-msg" : `${String(i).padStart(4, "0")}-older-msg`;
    messages.push({
      messageId: id,
      from: { kind: "agent", identityId: "agent:a1", label: "assistant" },
      body: i === 15 ? `Patrol done, see page:${chipPageId}` : `Patrol ${i}`,
    });
  }

  const combinedCalls = [];
  const fakePageRepo = {
    readOpenBundleEditsAndPages: async (args) => {
      combinedCalls.push(args);
      return {
        pageEdits: {
          spaceId: "sp-1",
          edits: [{
            messageId: "ffff-newest-msg",
            pageId: "pg-handbook",
            title: "Release Handbook",
            revisions: [{ revision: 430, basedOnRevision: 429 }],
          }],
          contentAuthority: { protocolVersion: 1, contentRevision: 7 },
        },
        pageDocuments: {
          "pg-handbook": {
            pageId: "pg-handbook",
            spaceId: "sp-1",
            title: "Release Handbook",
            headRevision: 430,
            body: "# Release Handbook\n\n## Status\nGreen",
          },
        },
        pageRevisions: {
          "pg-handbook:429": {
            pageId: "pg-handbook",
            spaceId: "sp-1",
            title: "Release Handbook",
            headRevision: 430,
            body: "# Release Handbook\n\n## Status\nPending",
          },
        },
        summaries: [{ pageId: chipPageId, title: "Chip Page", headRevision: 3 }],
      };
    },
  };

  const bundle = await finishChannelOpenBundle({}, {
    channelId: "ch-release",
    actorUserId: "u1",
    historyMessages: messages,
    historyContentRevision: 7,
    parallelReads: {
      route: Promise.resolve({
        placement: {
          spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1,
          state: "active", planClass: "standard", fencingToken: "f1",
          targetShardId: null, updatedAt: "2026-12-15T00:00:00.000Z",
        },
        fromCache: true,
      }),
      regionOnly: false,
      evaluationTraces: Promise.resolve([]),
      pendingCrossSpaceReads: Promise.resolve([]),
      connectorActionRequests: Promise.resolve([]),
      memoryContext: Promise.resolve({
        entries: [{ eventId: "ev-1", conversationId: "ch-release", pageId: "pg-trail", pageTitle: "Trail", headRevision: 2, blockId: "sec-1", actorKind: "agent", actorId: "agent:a1", actorName: "a1", verb: "editing", scope: "section", revision: 2, baseRevision: 1, charOffset: null, charEnd: null, focusText: null, createdAt: "2026-12-15T00:00:00.000Z" }],
        links: [{ linkId: "lnk-1", spaceId: "sp-1", pageId: "pg-linked", conversationId: "ch-release", source: "manual", firstSeenAt: "2026-12-15T00:00:00.000Z", lastSeenAt: "2026-12-15T00:00:00.000Z" }],
      }),
    },
  }, { pageRepo: fakePageRepo });

  assert.equal(combinedCalls.length, 1);
  assert.equal(combinedCalls[0].resolvedPlacement?.spaceId, "sp-1");
  assert.equal(combinedCalls[0].resolvedPlacement?.shardId, "shard-0");
  assert.equal(combinedCalls[0].resolvedPlacement?.placementEpoch, 1);
  assert.equal(combinedCalls[0].expectedContentRevision, 7);
  assert.equal(combinedCalls[0].messageOrderIds.at(-1), "ffff-newest-msg");
  assert.deepEqual(combinedCalls[0].inlineChipOnlyPageIds, [chipPageId]);
  assert.deepEqual(combinedCalls[0].trailBlockPageIds, ["pg-trail"]);
  assert.deepEqual(combinedCalls[0].trailEditedPageIds, ["pg-trail"]);
  assert.deepEqual(combinedCalls[0].linkedCandidates, [{ pageId: "pg-linked", alwaysInclude: true }]);
  assert.equal(bundle?.pageEdits?.edits.length, 1);
  assert.equal(bundle?.pageDocuments?.["pg-handbook"]?.headRevision, 430);
  assert.equal(bundle?.pageRevisions?.["pg-handbook:429"]?.body.includes("Pending"), true);
  assert.equal(bundle?.pageSummaries?.[chipPageId]?.title, "Chip Page");
  assert.equal(bundle?.pageSummaries?.["pg-handbook"]?.sections?.status, "Status");
});

function createControlledClock() {
  let current = 0;
  const scheduled = [];
  const flush = async () => {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const advanceBy = async (deltaMs) => {
    const targetMs = current + deltaMs;
    while (true) {
      await flush();
      scheduled.sort((a, b) => a.at - b.at);
      if (scheduled.length === 0 || scheduled[0].at > targetMs) break;
      const next = scheduled.shift();
      current = next.at;
      next.resolve();
    }
    current = targetMs;
    await flush();
  };
  const runToCompletion = async (promise) => {
    let settled = false;
    promise.finally(() => { settled = true; });
    while (!settled) {
      await flush();
      if (settled) break;
      scheduled.sort((a, b) => a.at - b.at);
      if (scheduled.length === 0) continue;
      const next = scheduled.shift();
      current = next.at;
      next.resolve();
    }
    return promise;
  };
  const sleep = (delayMs) => new Promise((resolve) => {
    scheduled.push({ at: current + delayMs, resolve });
  });
  return { now: () => current, sleep, advanceBy, runToCompletion };
}

test("startChannelOpenParallelReads + finishChannelOpenBundle measure full parallel memoryContextWallMs across history overlap", async () => {
  const placement = {
    spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1,
    state: "active", planClass: "standard", fencingToken: "f1",
    targetShardId: null, updatedAt: "2026-12-15T00:00:00.000Z",
  };
  for (const [memoryMs, historyMs, expectedMemoryMs] of [
    [100, 180, 100],
    [180, 100, 180],
    [100, 100, 100],
  ]) {
    const clock = createControlledClock();
    const metrics = createChannelOpenPhaseMetrics("initial");
    const parallelReads = startChannelOpenParallelReads(
      {},
      { channelId: "ch-mem", actorUserId: "u1" },
      {
        route: Promise.resolve({ placement, fromCache: true }),
        pageRepo: {
          readConversationMemoryContext: async () => {
            await clock.sleep(memoryMs);
            return { entries: [], links: [] };
          },
        },
        metrics,
        now: clock.now,
      },
    );
    await clock.advanceBy(historyMs);
    const finishPromise = finishChannelOpenBundle(
      {},
      {
        channelId: "ch-mem",
        actorUserId: "u1",
        historyMessages: [],
        historyContentRevision: 1,
        parallelReads,
      },
      {
        pageRepo: {
          readOpenBundleEditsAndPages: async () => ({
            pageDocuments: {},
            pageRevisions: {},
            summaries: [],
            pageEdits: undefined,
          }),
        },
        metrics,
        now: clock.now,
      },
    );
    await clock.runToCompletion(finishPromise);
    assert.equal(
      metrics.memoryContextWallMs,
      expectedMemoryMs,
      `memory=${memoryMs}ms vs history=${historyMs}ms must record ${expectedMemoryMs}ms`,
    );
  }
});

test("readConnectorPrivateResults and finishChannelOpenBundle keep { results } shape while splitting ref vs parallel R2 object timings and reauthorization", async () => {
  const encodePayload = async (detail) => {
    const bytes = new TextEncoder().encode(JSON.stringify({ version: 1, detail }));
    const checksum = await sha256Hex(bytes);
    return { bytes, checksum, encodedBytes: bytes.byteLength };
  };
  const p1 = await encodePayload("Mail body 1");
  const p2 = await encodePayload("Mail body 2");

  // 1. Direct readConnectorPrivateResults: parallel object reads (40 ms & 120 ms -> 120 ms batch wall),
  //    two 80 ms ref queries, and return value preserves exact `{ results }` keys for `/connector-results/query`.
  {
    const clock = createControlledClock();
    const timings = { firstRefsWallMs: 0, objectsWallMs: 0, reauthRefsWallMs: 0 };
    const env = {
      RELAY_PAYLOAD_BUCKET: {
        get: async (key) => {
          await clock.sleep(key === "obj-1" ? 40 : 120);
          const src = key === "obj-1" ? p1 : p2;
          return { size: src.encodedBytes, arrayBuffer: async () => src.bytes.buffer.slice(src.bytes.byteOffset, src.bytes.byteOffset + src.bytes.byteLength) };
        },
      },
    };
    const content = {
      connectorResultRefs: async ({ messageIds }) => {
        await clock.sleep(80);
        const out = {};
        for (const id of messageIds) {
          if (id === "m1") out.m1 = { objectKey: "obj-1", encodedBytes: p1.encodedBytes, checksum: p1.checksum };
          if (id === "m2") out.m2 = { objectKey: "obj-2", encodedBytes: p2.encodedBytes, checksum: p2.checksum };
        }
        return out;
      },
    };
    const out = await clock.runToCompletion(readConnectorPrivateResults(
      env,
      { channelId: "ch-priv", messageIds: ["m1", "m2"], ownerUserId: "u1" },
      { timings, content, now: clock.now },
    ));
    assert.deepEqual(Object.keys(out), ["results"]);
    assert.deepEqual(out.results, { m1: "Mail body 1", m2: "Mail body 2" });
    assert.equal(timings.firstRefsWallMs, 80);
    assert.equal(timings.objectsWallMs, 120);
    assert.equal(timings.reauthRefsWallMs, 80);
  }

  // 2. Partial checksum failure + post-R2 reauthorization invalidation + all-fail skip of 2nd ref query.
  for (const mode of ["one_corrupt", "all_corrupt", "reauth_revoked"]) {
    const clock = createControlledClock();
    const metrics = createChannelOpenPhaseMetrics("initial");
    let refCalls = 0;
    const env = {
      RELAY_PAYLOAD_BUCKET: {
        get: async (key) => {
          await clock.sleep(160);
          const corrupt = mode === "all_corrupt" || (mode === "one_corrupt" && key === "obj-2");
          const src = key === "obj-1" ? p1 : p2;
          const bytes = corrupt ? new TextEncoder().encode("corrupt") : src.bytes;
          return {
            size: corrupt ? src.encodedBytes : bytes.byteLength,
            arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
          };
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
    const placement = {
      spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1,
      state: "active", planClass: "standard", fencingToken: "f1",
      targetShardId: null, updatedAt: "2026-12-15T00:00:00.000Z",
    };
    const parallelReads = startChannelOpenParallelReads(
      {},
      { channelId: "ch-priv", actorUserId: "u1" },
      {
        route: Promise.resolve({ placement, fromCache: true }),
        pageRepo: { readConversationMemoryContext: async () => ({ entries: [], links: [] }) },
        metrics,
        now: clock.now,
      },
    );
    const bundle = await clock.runToCompletion(finishChannelOpenBundle(
      env,
      {
        channelId: "ch-priv",
        actorUserId: "u1",
        historyMessages: ["m1", "m2"].map((messageId) => ({
          messageId,
          from: { kind: "app", identityId: "app:gmail" },
          body: "New mail",
          metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
        })),
        historyContentRevision: 1,
        parallelReads,
      },
      {
        pageRepo: {
          readOpenBundleEditsAndPages: async () => ({
            pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: undefined,
          }),
        },
        contentRepo,
        metrics,
        now: clock.now,
      },
    ));
    assert.equal(metrics.privateRefsFirstWallMs, 15);
    assert.equal(metrics.privateObjectsWallMs, 160);
    if (mode === "all_corrupt") {
      assert.equal(refCalls, 1);
      assert.equal(metrics.privateRefsReauthWallMs, 0);
      assert.equal(metrics.privateResultsWallMs, 175);
      assert.deepEqual(bundle?.privateConnectorResults, {
        m1: { status: "unavailable" },
        m2: { status: "unavailable" },
      });
    } else {
      assert.equal(refCalls, 2);
      assert.equal(metrics.privateRefsReauthWallMs, 15);
      assert.equal(metrics.privateResultsWallMs, 190);
      assert.deepEqual(bundle?.privateConnectorResults, {
        m1: { status: "ok", detail: "Mail body 1" },
        m2: { status: "unavailable" },
      });
    }
  }
});
