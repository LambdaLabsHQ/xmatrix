import assert from "node:assert/strict";
import test from "node:test";
import { formatInlineCommentBlock } from "@xmatrix/protocol";
import {
  crystallizeRejectionHttp,
  deriveInlineCommentMessageId,
  findIdempotentInlineMessageReplay,
  inlineCommentAuthorLike,
  locateQuoteInBlock,
  pickPageCommentCrystallizeChannel,
  resolveInlineCommentTarget,
  resolveInlineCommentThread,
  resolvePageCommentAnchor,
} from "../src/channel-inline-comments.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";

test("locateQuoteInBlock matches exact, whitespace-collapsed, and context-disambiguated spans and fails closed", () => {
  const body = "Alpha beta\ngamma delta. Repeat phrase and repeat phrase.";
  const exact = locateQuoteInBlock(body, "Alpha beta");
  assert.equal(exact.ok, true);
  assert.deepEqual(exact.range, { start: 0, end: 10 });

  const collapsed = locateQuoteInBlock(body, "beta gamma");
  assert.equal(collapsed.ok, true);
  assert.equal(body.slice(collapsed.range.start, collapsed.range.end), "beta\ngamma");

  const ambig = locateQuoteInBlock(body, "phrase");
  assert.equal(ambig.ok, false);
  assert.equal(ambig.code, "ambiguous_match");

  const disambig = locateQuoteInBlock(body, "phrase", "Repeat ");
  assert.equal(disambig.ok, true);
  assert.equal(body.slice(disambig.range.start, disambig.range.end), "phrase");

  const missing = locateQuoteInBlock(body, "nonexistent");
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "target_not_found");
});

test("resolveInlineCommentTarget resolves top-level under, child after, targetless unique quote, and rejects comment targets", () => {
  const commentBody = formatInlineCommentBlock({
    targetMessageId: "m-1",
    quote: "unique phrase",
    content: "Existing comment",
  });
  const rows = [
    { messageId: "m-1", sequence: 1, body: "First block with unique phrase here." },
    { messageId: "m-2", sequence: 2, parentMessageId: "m-1", body: "Child block with nested note." },
    { messageId: "m-3", sequence: 3, parentMessageId: "m-1", body: commentBody },
  ];

  const top = resolveInlineCommentTarget(rows, { targetMessageId: "m-1", quote: "unique phrase" });
  assert.equal(top.ok, true);
  assert.deepEqual(top.placement, { underMessageId: "m-1" });
  assert.deepEqual(top.range, { start: 17, end: 30 });

  const child = resolveInlineCommentTarget(rows, { targetMessageId: "m-2", quote: "nested note" });
  assert.equal(child.ok, true);
  assert.deepEqual(child.placement, { afterMessageId: "m-2" });

  const targetless = resolveInlineCommentTarget(rows, { quote: "nested note" });
  assert.equal(targetless.ok, true);
  assert.equal(targetless.targetMessageId, "m-2");

  const onComment = resolveInlineCommentTarget(rows, { targetMessageId: "m-3", quote: "Existing comment" });
  assert.equal(onComment.ok, false);
  assert.equal(onComment.code, "invalid_comment_target");
});

test("resolveInlineCommentThread resolves both root and reply IDs and computes chronological placement", () => {
  const rootBody = formatInlineCommentBlock({
    targetMessageId: "m-1",
    quote: "target words",
    content: "Initial review",
  });
  const rows = [
    { messageId: "m-1", sequence: 1, body: "Some target words." },
    { messageId: "c-1", sequence: 2, parentMessageId: "m-1", body: rootBody },
    { messageId: "r-1", sequence: 3, afterMessageId: "c-1", body: "First reply" },
    { messageId: "r-2", sequence: 4, afterMessageId: "r-1", body: "Second reply" },
  ];

  const fromRoot = resolveInlineCommentThread(rows, "c-1");
  assert.equal(fromRoot.ok, true);
  assert.equal(fromRoot.root.messageId, "c-1");
  assert.deepEqual(fromRoot.replyPlacement, { afterMessageId: "r-2" });

  const fromReply = resolveInlineCommentThread(rows, "r-1");
  assert.equal(fromReply.ok, true);
  assert.equal(fromReply.root.messageId, "c-1");
  assert.deepEqual(fromReply.replyPlacement, { afterMessageId: "r-2" });

  const emptyReplies = resolveInlineCommentThread(rows.slice(0, 2), "c-1");
  assert.equal(emptyReplies.ok, true);
  assert.deepEqual(emptyReplies.replyPlacement, { afterMessageId: "c-1" });
});

test("resolvePageCommentAnchor auto-resolves owning section slug and fails closed on ambiguity", () => {
  const md = "# Title\n\nIntro line.\n\n## Architecture\n\nSingle source of truth.\n\n## Notes\n\nRepeated line.\n\n## Extra\n\nRepeated line.\n";
  const resolved = resolvePageCommentAnchor(md, { quote: "Single source of truth" });
  assert.equal(resolved.ok, true);
  assert.equal(resolved.blockId, "architecture");

  const ambig = resolvePageCommentAnchor(md, { quote: "Repeated line" });
  assert.equal(ambig.ok, false);
  assert.equal(ambig.code, "ambiguous_match");

  const scoped = resolvePageCommentAnchor(md, { blockId: "notes", quote: "Repeated line" });
  assert.equal(scoped.ok, true);
  assert.equal(scoped.blockId, "notes");
});

test("agentRunHttpRouteAllowed permits Channel inline-comment routes", () => {
  const run = {
    agentId: "agent-1",
    agentName: "antigravity",
    runId: "run-1",
    instanceId: "ch-1:1",
    channelId: "ch-1",
    spaceId: "sp-1",
    ownerUserId: "u-1",
    executionKey: "k-1",
    permissions: [],
  };
  const req = (method, path) => new Request(`https://hub.example${path}`, { method });
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/inline-comments"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/inline-comments/c-1/replies"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/inline-comments/c-1/crystallize"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("PATCH", "/api/channels/ch-1/inline-comments/c-1"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/spaces/sp-1/pages/p-1/comments/cmt-1/crystallize"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/spaces/sp-1/page-links/lnk-1/crystallize"), run), true);
});

test("crystallize Hub helpers map Z3 rejections and prioritize Page target channels deterministically", () => {
  assert.equal(crystallizeRejectionHttp("already_resolving").status, 409);
  assert.equal(crystallizeRejectionHttp("already_resolved").status, 409);
  assert.equal(crystallizeRejectionHttp("self_mode_requires_agent").status, 400);
  assert.equal(crystallizeRejectionHttp("missing_target_channel").status, 400);

  assert.deepEqual(
    inlineCommentAuthorLike({
      messageId: "m-1",
      body: "hi",
      from: { kind: "agent", label: "claude:1", instanceId: "ch:2" },
    }),
    { senderKind: "agent", senderInstanceId: "ch:2", author: "claude:1" },
  );

  assert.equal(
    pickPageCommentCrystallizeChannel({
      explicitChannelId: "ch-explicit",
      promotedConversationId: "ch-promoted",
      callerChannelId: "ch-caller",
    }),
    "ch-explicit",
  );
  assert.equal(
    pickPageCommentCrystallizeChannel({
      promotedConversationId: "ch-promoted",
      callerChannelId: "ch-caller",
    }),
    "ch-promoted",
  );
  assert.equal(
    pickPageCommentCrystallizeChannel({
      callerChannelId: "ch-caller",
      pageLinks: [{ conversationId: "ch-link", blockId: "intro", resolvedAt: null }],
    }),
    "ch-caller",
  );
  assert.equal(
    pickPageCommentCrystallizeChannel({
      blockId: "arch",
      pageLinks: [
        { conversationId: "ch-resolved", blockId: "arch", resolvedAt: "2026-12-01T00:00:00Z" },
        { conversationId: "ch-other", blockId: "intro", resolvedAt: null },
        { conversationId: "ch-arch", blockId: "arch", resolvedAt: null },
      ],
    }),
    "ch-arch",
  );
  assert.equal(
    pickPageCommentCrystallizeChannel({
      blockId: "arch",
      pageLinks: [{ conversationId: "ch-resolved", blockId: "arch", resolvedAt: "2026-12-01T00:00:00Z" }],
    }),
    null,
  );
});

test("resolvePageCommentAnchor returns exact page-level UTF-16 range alongside blockId and quote", () => {
  const md = "# Title\n\n## Decisions\n\nShip beta 26 with re-anchored comments.\n\n## Notes\n\nDone.";
  const res = resolvePageCommentAnchor(md, { quote: "beta 26 with re-anchored comments" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.blockId, "decisions");
  assert.equal(md.slice(res.range.start, res.range.end), "beta 26 with re-anchored comments");
});

test("deriveInlineCommentMessageId and findIdempotentInlineMessageReplay deduplicate retries and fail closed on body mismatch", async () => {
  assert.equal(
    await deriveInlineCommentMessageId({
      channelId: "ch-1",
      commandPrefix: "inline-comment-reply",
      idempotencyKey: "   ",
    }),
    null,
  );
  const replyIdA = await deriveInlineCommentMessageId({
    channelId: "ch-1",
    commandPrefix: "inline-comment-reply",
    idempotencyKey: "key-123",
  });
  const replyIdB = await deriveInlineCommentMessageId({
    channelId: "ch-1",
    commandPrefix: "inline-comment-reply",
    idempotencyKey: " key-123 ",
  });
  const noteId = await deriveInlineCommentMessageId({
    channelId: "ch-1",
    commandPrefix: "inline-comment-note",
    idempotencyKey: "key-123",
  });
  const otherChannelId = await deriveInlineCommentMessageId({
    channelId: "ch-2",
    commandPrefix: "inline-comment-reply",
    idempotencyKey: "key-123",
  });
  assert.ok(replyIdA && /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(replyIdA));
  assert.equal(replyIdA, replyIdB);
  assert.notEqual(replyIdA, noteId);
  assert.notEqual(replyIdA, otherChannelId);

  const rows = [
    { messageId: replyIdA, sequence: 124, body: "Confirmed plan B" },
    { messageId: "recalled-1", sequence: 125, body: "Confirmed plan B", recalledAt: "2026-12-18T19:21:00Z" },
  ];
  assert.deepEqual(
    findIdempotentInlineMessageReplay(rows, replyIdA, "Confirmed plan B"),
    { kind: "match", messageId: replyIdA, sequence: 124 },
  );
  assert.deepEqual(
    findIdempotentInlineMessageReplay(rows, replyIdA, "Different reply body"),
    { kind: "conflict" },
  );
  assert.equal(findIdempotentInlineMessageReplay(rows, "recalled-1", "Confirmed plan B"), null);
  assert.equal(findIdempotentInlineMessageReplay(rows, "missing-id", "Confirmed plan B"), null);
});
