import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthorityDatabase, DatabaseCommitUnknownError } from "@xmatrix/db";
import { formatInlineCommentBlock, GITHUB_REPOSITORY_FEATURES } from "@xmatrix/protocol";
import { executeAppConnectorProviderAction } from "../src/app-connectors.ts";
import { maintainChannelDeletions } from "../src/channel-deletion-maintenance.ts";
import {
  crystallizeRejectionHttp, deriveInlineCommentMessageId, findIdempotentInlineMessageReplay,
  inlineCommentAuthorLike, locateQuoteInBlock, pickPageCommentCrystallizeChannel,
  resolveInlineCommentTarget, resolveInlineCommentThread, resolvePageCommentAnchor,
} from "../src/channel-inline-comments.ts";
import {
  ChannelSubscriptionNotFoundError, listChannelSubscriptions, parseChannelSubscriptionTarget,
  parsePullRequestUnsubscribeTarget, parseWorkflowRunUnsubscribeTarget, unsubscribeChannelSubscription,
} from "../src/channel-subscriptions.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { githubIssueUnsubscribeFeaturesFromCommand } from "../src/github-subscription-domain.ts";
import { buildPublicChannelDocument } from "../src/index-routes-channel-sharing.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { projectMessageOutlineCandidates } from "../src/postgres-message-authority.ts";
import { makeStoredBlock } from "./support/message-authority-harness.mjs";

const FIXTURE_RELATIONS = [
  { id: "rel-pr", connectionId: "sp-1:github", spaceId: "sp-1", channelId: "ch-1", kind: "issue", source: "github:issue:lambdalabshq/xmatrix#3434", features: ["pulls", "comments", "reviews", "checks"], updatedAt: "2026-12-18T00:00:00Z" },
  { id: "rel-asc", connectionId: "sp-1:appstoreconnect", spaceId: "sp-1", channelId: "ch-1", kind: "repository", source: "appstoreconnect:sh.xmatrix.app", features: ["build_upload", "testflight_feedback"], updatedAt: "2026-12-18T00:00:00Z" },
];

function runUnsubscribe(target, { commandId = "cmd-1", requireExisting = false, commands = [], remainingRoutes = 0, sync } = {}) {
  return unsubscribeChannelSubscription(
    {}, { channelId: "ch-1", actorUserId: "user-1", commandId, target, requireExisting },
    {
      listRelations: async () => FIXTURE_RELATIONS,
      command: async (_e, kind, input) => { commands.push({ kind, input }); return { ok: true }; },
      providerFor: sync ? () => ({ id: "appstoreconnect", subscriptions: { sync } }) : () => undefined,
      remainingRoutes: async () => remainingRoutes,
      readCredentials: async () => ({ ingressKey: "k" }),
    },
  );
}

test("channel subscription target parsing, listing, unsubscribe cleanup, and @github:unsubscribe action", async () => {
  for (const [input, expected] of [
    [{ relationId: "rel-1" }, { ok: true, relationId: "rel-1" }],
    [{ url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3434" }, { ok: true, candidates: [{ providerId: "github", kind: "issue", source: "github:issue:lambdalabshq/xmatrix#3434" }] }],
    [{ url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/987654" }, { ok: true, candidates: [{ providerId: "github", kind: "workflow_run", source: "github:run:lambdalabshq/xmatrix#987654" }] }],
    [{ url: "https://github.com/LambdaLabsHQ/xmatrix" }, { ok: true, candidates: [{ providerId: "github", kind: "repository", source: "github:repo:lambdalabshq/xmatrix" }] }],
    [{ source: "space:flows" }, { ok: true, candidates: [{ providerId: "space", kind: "repository", source: "space:flows" }] }],
    [{ source: "space:pages" }, { ok: true, candidates: [{ providerId: "space", kind: "repository", source: "space:pages" }] }],
  ]) assert.deepEqual(parseChannelSubscriptionTarget(input), expected);
  assert.equal(parseChannelSubscriptionTarget({ source: "LambdaLabsHQ/xmatrix#3434" }).candidates[0]?.source, "github:issue:lambdalabshq/xmatrix#3434");
  assert.deepEqual(parseChannelSubscriptionTarget({ source: "appstoreconnect:sh.xmatrix.app" }).candidates[0], { providerId: "appstoreconnect", kind: undefined, source: "appstoreconnect:sh.xmatrix.app" });
  assert.equal(parseChannelSubscriptionTarget({ providerId: "appstoreconnect", source: "sh.xmatrix.app" }).candidates[0]?.source, "appstoreconnect:sh.xmatrix.app");
  assert.deepEqual([parseChannelSubscriptionTarget({}).ok, parseChannelSubscriptionTarget({ source: "a:b", kind: "bogus" }).ok], [false, false]);

  assert.deepEqual(parsePullRequestUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/pull/3434"), { repository: "LambdaLabsHQ/xmatrix", number: 3434, sourceRef: "github:issue:lambdalabshq/xmatrix#3434" });
  assert.throws(() => parsePullRequestUnsubscribeTarget("https://example.com/not-a-pr"));
  assert.deepEqual(parseWorkflowRunUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/actions/runs/555"), { repository: "LambdaLabsHQ/xmatrix", runId: 555, sourceRef: "github:run:lambdalabshq/xmatrix#555" });
  assert.throws(() => parseWorkflowRunUnsubscribeTarget("https://github.com/LambdaLabsHQ/xmatrix/pull/1"));

  const listed = await listChannelSubscriptions({}, { channelId: "ch-1", actorUserId: "u1" }, { listRelations: async () => FIXTURE_RELATIONS });
  assert.deepEqual(listed.map((r) => [r.id, r.providerId, r.kind]), [["rel-pr", "github", "issue"], ["rel-asc", "appstoreconnect", "repository"]]);

  const commands = [], syncCalls = [];
  const prRes = await runUnsubscribe(parseChannelSubscriptionTarget({ url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3434" }), { commands });
  assert.deepEqual([prRes.removed, prRes.relationId, commands[0]?.kind], [true, "rel-pr", "remove-relation"]);
  assert.equal((await runUnsubscribe({ ok: true, relationId: "rel-asc" }, { requireExisting: true, remainingRoutes: 0, sync: async (a) => { syncCalls.push(a); } })).removed, true);
  assert.deepEqual([syncCalls.length, syncCalls[0]?.source, syncCalls[0]?.subscribed], [1, "sh.xmatrix.app", false]);
  syncCalls.length = 0;
  await runUnsubscribe({ ok: true, relationId: "rel-asc" }, { remainingRoutes: 1, sync: async (a) => { syncCalls.push(a); } });
  assert.equal(syncCalls.length, 0);
  const warnRes = await runUnsubscribe({ ok: true, relationId: "rel-asc" }, { remainingRoutes: 0, sync: async () => { throw new ProviderRequestError(502, "Apple unavailable"); } });
  assert.match(warnRes.warning ?? "", /Apple unavailable/u);
  assert.deepEqual(await runUnsubscribe(parseChannelSubscriptionTarget({ url: "https://github.com/LambdaLabsHQ/xmatrix/pull/9999" })), { removed: false, subscription: "unsubscribed" });
  await assert.rejects(() => runUnsubscribe({ ok: true, relationId: "rel-missing" }, { requireExisting: true }), ChannelSubscriptionNotFoundError);

  assert.deepEqual(githubIssueUnsubscribeFeaturesFromCommand("@github:unsubscribe:lambdalabshq/xmatrix:#3434 reviews"), ["reviews"]);
  assert.deepEqual(githubIssueUnsubscribeFeaturesFromCommand("@github:unsubscribe:lambdalabshq/xmatrix:#3434"), [...GITHUB_REPOSITORY_FEATURES]);
  const act = await executeAppConnectorProviderAction({
    env: {}, mention: { appId: "github", actionId: "unsubscribe", raw: "@github:unsubscribe:lambdalabshq/xmatrix:#3434" },
    message: { messageId: "m-1", channelId: "ch-1", body: "@github:unsubscribe:lambdalabshq/xmatrix:#3434" },
    connection: { id: "sp-1:github", spaceId: "sp-1", providerId: "github", providerName: "GitHub", status: "configured", authMode: "oauth", scopes: [], secretRefs: [], capabilities: [], channelIds: [], createdBy: "u1", createdAt: "2026-12-18T00:00:00Z", updatedAt: "2026-12-18T00:00:00Z" },
  });
  assert.deepEqual([act.type, act.issue.ref.owner, act.issue.ref.repo, act.issue.ref.issueNumber], ["github_unsubscribe_issue", "lambdalabshq", "xmatrix", 3434]);
});

test("inline comments: quote anchoring, target/thread/page resolution, crystallize prioritization, routes, and idempotent replay", async () => {
  const body = "Alpha beta\ngamma delta. Repeat phrase and repeat phrase.";
  assert.deepEqual(locateQuoteInBlock(body, "Alpha beta").range, { start: 0, end: 10 });
  const col = locateQuoteInBlock(body, "beta gamma");
  assert.equal(body.slice(col.range.start, col.range.end), "beta\ngamma");
  assert.equal(locateQuoteInBlock(body, "phrase").code, "ambiguous_match");
  assert.equal(locateQuoteInBlock(body, "phrase", "Repeat ").ok, true);
  assert.equal(locateQuoteInBlock(body, "nonexistent").code, "target_not_found");

  const commentBody = formatInlineCommentBlock({ targetMessageId: "m-1", quote: "unique phrase", content: "Existing" });
  const rows = [
    { messageId: "m-1", sequence: 1, body: "First block with unique phrase here." },
    { messageId: "m-2", sequence: 2, parentMessageId: "m-1", body: "Child block with nested note." },
    { messageId: "m-3", sequence: 3, parentMessageId: "m-1", body: commentBody },
  ];
  assert.deepEqual(resolveInlineCommentTarget(rows, { targetMessageId: "m-1", quote: "unique phrase" }).placement, { underMessageId: "m-1" });
  assert.deepEqual(resolveInlineCommentTarget(rows, { targetMessageId: "m-2", quote: "nested note" }).placement, { afterMessageId: "m-2" });
  assert.equal(resolveInlineCommentTarget(rows, { quote: "nested note" }).targetMessageId, "m-2");
  assert.equal(resolveInlineCommentTarget(rows, { targetMessageId: "m-3", quote: "Existing" }).code, "invalid_comment_target");

  const tRows = [
    { messageId: "m-1", sequence: 1, body: "Some target words." },
    { messageId: "c-1", sequence: 2, parentMessageId: "m-1", body: formatInlineCommentBlock({ targetMessageId: "m-1", quote: "target words", content: "Init" }) },
    { messageId: "r-1", sequence: 3, afterMessageId: "c-1", body: "R1" },
    { messageId: "r-2", sequence: 4, afterMessageId: "r-1", body: "R2" },
  ];
  assert.deepEqual(resolveInlineCommentThread(tRows, "c-1").replyPlacement, { afterMessageId: "r-2" });
  assert.deepEqual(resolveInlineCommentThread(tRows, "r-1").replyPlacement, { afterMessageId: "r-2" });
  assert.deepEqual(resolveInlineCommentThread(tRows.slice(0, 2), "c-1").replyPlacement, { afterMessageId: "c-1" });

  const md = "# Title\n\n## Decisions\n\nShip beta 26.\n\n## Notes\n\nRepeated.\n\n## Extra\n\nRepeated.\n";
  const pRes = resolvePageCommentAnchor(md, { quote: "Ship beta 26" });
  assert.ok(pRes.ok && pRes.blockId === "decisions" && md.slice(pRes.range.start, pRes.range.end) === "Ship beta 26");
  assert.equal(resolvePageCommentAnchor(md, { quote: "Repeated" }).code, "ambiguous_match");
  assert.equal(resolvePageCommentAnchor(md, { blockId: "notes", quote: "Repeated" }).blockId, "notes");

  const run = { agentId: "a1", agentName: "ag", runId: "r1", instanceId: "ch-1:1", channelId: "ch-1", spaceId: "sp-1", ownerUserId: "u1", executionKey: "k1", permissions: [] };
  for (const [m, p] of [
    ["POST", "/api/channels/ch-1/inline-comments"], ["POST", "/api/channels/ch-1/inline-comments/c-1/replies"],
    ["POST", "/api/channels/ch-1/inline-comments/c-1/crystallize"], ["PATCH", "/api/channels/ch-1/inline-comments/c-1"],
    ["POST", "/api/spaces/sp-1/pages/p-1/comments/cmt-1/crystallize"], ["POST", "/api/spaces/sp-1/page-links/lnk-1/crystallize"],
  ]) assert.equal(agentRunHttpRouteAllowed(new Request(`https://hub.example${p}`, { method: m }), run), true, p);

  assert.deepEqual(["already_resolving", "already_resolved", "self_mode_requires_agent", "missing_target_channel"].map((c) => crystallizeRejectionHttp(c).status), [409, 409, 400, 400]);
  assert.deepEqual(inlineCommentAuthorLike({ messageId: "m1", body: "hi", from: { kind: "agent", label: "c:1", instanceId: "ch:2" } }), { senderKind: "agent", senderInstanceId: "ch:2", author: "c:1" });
  assert.equal(pickPageCommentCrystallizeChannel({ explicitChannelId: "e", promotedConversationId: "p", callerChannelId: "c" }), "e");
  assert.equal(pickPageCommentCrystallizeChannel({ promotedConversationId: "p", callerChannelId: "c" }), "p");
  assert.equal(pickPageCommentCrystallizeChannel({ blockId: "arch", pageLinks: [{ conversationId: "r", blockId: "arch", resolvedAt: "2026-12-01T00:00:00Z" }, { conversationId: "a", blockId: "arch", resolvedAt: null }] }), "a");
  assert.equal(pickPageCommentCrystallizeChannel({ blockId: "arch", pageLinks: [{ conversationId: "r", blockId: "arch", resolvedAt: "2026-12-01T00:00:00Z" }] }), null);

  assert.equal(await deriveInlineCommentMessageId({ channelId: "ch-1", commandPrefix: "inline-comment-reply", idempotencyKey: "   " }), null);
  const idA = await deriveInlineCommentMessageId({ channelId: "ch-1", commandPrefix: "inline-comment-reply", idempotencyKey: "key-1" });
  const idB = await deriveInlineCommentMessageId({ channelId: "ch-1", commandPrefix: "inline-comment-reply", idempotencyKey: " key-1 " });
  const idNote = await deriveInlineCommentMessageId({ channelId: "ch-1", commandPrefix: "inline-comment-note", idempotencyKey: "key-1" });
  assert.ok(idA && idA === idB && idA !== idNote);
  const replayRows = [{ messageId: idA, sequence: 124, body: "Plan B" }, { messageId: "rec-1", sequence: 125, body: "Plan B", recalledAt: "2026-12-18T19:21:00Z" }];
  assert.deepEqual(findIdempotentInlineMessageReplay(replayRows, idA, "Plan B"), { kind: "match", messageId: idA, sequence: 124 });
  assert.deepEqual(findIdempotentInlineMessageReplay(replayRows, idA, "Other"), { kind: "conflict" });
  assert.equal(findIdempotentInlineMessageReplay(replayRows, "rec-1", "Plan B"), null);
});

test("outline projection, public channel sharing document, and channel-purge admission/retry boundaries", async () => {
  const mkCand = async (opts) => {
    const r = await makeStoredBlock({ channelId: "ch-outline", messageKind: "message", ...opts });
    return { messageId: r.message_id, timelineSequence: r.timeline_sequence, position: opts.position ?? null, authorKind: r.author_kind, messageKind: r.message_kind, payloadBundleBase64: r.payload_bundle_base64, legacyBody: null };
  };
  const entries = projectMessageOutlineCandidates([
    await mkCand({ messageId: "m-100", timelineSequence: 100, position: "0000100", body: "## **标题**\n\n```bash\n# ignore\n```\n\n### 子标题\n#### h4\n### `目录`" }),
    await mkCand({ messageId: "m-sys", timelineSequence: 101, authorKind: "system", body: "## Sys" }),
    await mkCand({ messageId: "m-act", timelineSequence: 102, appMetadata: { channelActivity: { kind: "work", status: "running" } }, body: "## Act" }),
    await mkCand({ messageId: "m-cmt", timelineSequence: 104, body: "```comment\ntarget: m-100\nquote: x\nstatus: open\n```\n## Cmt" }),
    { messageId: "m-leg", timelineSequence: 105, position: null, authorKind: "user", messageKind: "message", payloadBundleBase64: null, legacyBody: "# Legacy\n\n## Next" },
  ]);
  assert.deepEqual(entries.map((e) => [e.level, e.title, e.messageId]), [[2, "标题", "m-100"], [3, "子标题", "m-100"], [3, "目录", "m-100"], [1, "Legacy", "m-leg"], [2, "Next", "m-leg"]]);

  const mkShare = async (id, pos, seq, body, name, kind) => {
    const r = await makeStoredBlock({ messageId: id, timelineSequence: seq, authorKind: kind, authorId: kind === "agent" ? "a1" : "u1", body, senderSnapshot: { name } });
    return { messageId: id, position: pos, sequence: seq, payloadBundleBase64: r.payload_bundle_base64, authorKind: kind, authorId: r.author_id, sentAt: r.sent_at };
  };
  const sharedDoc = buildPublicChannelDocument({
    spaceId: "sp-1", channelId: "ch-1", spaceName: "Lambda", title: "Spec", updatedAt: "2026-12-09T12:00:00.000Z", publishedAt: "2026-12-09T12:00:00.000Z", role: "public",
    blocks: [await mkShare("m1", "a0", 1, "# Spec\n\nP1.", "Daniel", "user"), await mkShare("m2", "a1", 2, "   ", "Daniel", "user"), await mkShare("m3", "a2", 3, "<details><summary>D</summary>K</details>", "ag", "agent")],
  });
  assert.equal(sharedDoc.body, "# Spec\n\nP1.\n\n<details><summary>D</summary>K</details>");
  assert.deepEqual(sharedDoc.authors, [{ kind: "user", label: "Daniel" }, { kind: "agent", label: "ag" }]);

  // Channel purge admission & step retries.
  const stallingPool = (failures) => {
    const clients = [];
    let current = null;
    return {
      clients,
      factory: () => ({
        async connect() {
          if (current) return current;
          const idx = clients.length;
          const c = {
            queries: [], releases: [],
            async query(input) { const t = typeof input === "string" ? input : input.text; c.queries.push(t); if (failures[idx] && t.includes("channel_deletions")) throw failures[idx]; return { rows: [], rowCount: 0 }; },
            release(destroy) { c.releases.push(Boolean(destroy)); if (destroy) current = null; },
          };
          clients.push(c); current = c; return c;
        },
        async end() {},
      }),
    };
  };
  const envBase = { RELAY_PAYLOAD_BUCKET: { async delete() { throw new Error("unused"); } }, RELAY_POSTGRES: { connectionString: "postgres://example.invalid/xmatrix" }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const p1 = stallingPool([new Error("Query read timeout")]);
  await maintainChannelDeletions(envBase, { createDatabase: (o) => createAuthorityDatabase({ ...o, poolFactory: p1.factory }) });
  assert.deepEqual([p1.clients.length, p1.clients[0].releases], [2, [true]]);

  const err2 = new Error("Query read timeout");
  const p2 = stallingPool([new Error("Query read timeout"), err2]);
  await assert.rejects(maintainChannelDeletions(envBase, { createDatabase: (o) => createAuthorityDatabase({ ...o, poolFactory: p2.factory }) }), (e) => e instanceof AggregateError && e.errors[0] === err2);

  const purgeDb = (failures) => {
    const ops = [];
    const tx = { async query(i) { return i.name === "channel_purge_object_job_v1" ? [{ state: "purging", objects_done: true }] : i.name === "channel_purge_lock_v1" ? [{ state: "completed", objects_done: true }] : []; } };
    const db = {
      cacheMode: "disabled",
      openSession() {
        return {
          cacheMode: "disabled", openSession: () => db.openSession(), async close() {}, async health() { return { ok: true, latencyMs: 0, shardId: "shard-0" }; },
          async transaction(ctx, run) {
            ops.push(ctx.operation);
            if (ctx.operation === "channel-purge.pending") return [{ space_id: "sp", channel_id: "ch", placement_epoch: 1 }];
            if (ctx.operation === "channel-purge.advance") { const f = failures.shift(); if (f) throw f; }
            return run(tx);
          },
        };
      },
      async transaction(ctx, run) { const s = db.openSession(); try { return await s.transaction(ctx, run); } finally { await s.close(); } },
      async health() { return { ok: true, latencyMs: 0, shardId: "shard-0" }; },
    };
    return { db, ops };
  };
  const okPurge = purgeDb([new Error("Query read timeout")]);
  await maintainChannelDeletions(envBase, { createDatabase: () => okPurge.db });
  assert.equal(okPurge.ops.includes("channel-purge.retry"), false);

  for (const [fails, wantAdvances] of [
    [[new Error("Query read timeout"), new Error("Query read timeout")], 2],
    [[Object.assign(new Error("timeout"), { code: "57014" })], 1],
    [[new DatabaseCommitUnknownError("QUERY_READ_TIMEOUT")], 1],
  ]) {
    const fPurge = purgeDb([...fails]);
    await assert.rejects(maintainChannelDeletions(envBase, { createDatabase: () => fPurge.db }), (e) => e instanceof AggregateError && e.errors[0] === fails.at(-1));
    assert.deepEqual([fPurge.ops.filter((o) => o === "channel-purge.advance").length, fPurge.ops.filter((o) => o === "channel-purge.retry").length], [wantAdvances, 1]);
  }
});
