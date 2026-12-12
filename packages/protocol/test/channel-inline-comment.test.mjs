import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_CONTROL_CONTRACT,
  WORKSPACE_RESOURCE_KINDS,
  classifyCrystallizeTarget,
  commentCrystallizeTransition,
  formatChannelCommentResolveMessage,
  formatInlineCommentBlock,
  formatPageCommentResolveMessage,
  formatPageDiscussionResolveMessage,
  parseChannelInlineCommentCreateRequest,
  parseChannelInlineCommentCrystallizeRequest,
  parseChannelInlineCommentReplyRequest,
  parseChannelInlineCommentUpdateRequest,
  parseInlineCommentBlock,
  parsePageCommentCrystallizeRequest,
  parsePageDiscussionCrystallizeRequest,
  selectCommentResolverAgent,
  selectPageDiscussionResolver,
  withInlineCommentStatus,
} from "../dist/index.js";

test("parseInlineCommentBlock / formatInlineCommentBlock / withInlineCommentStatus round-trip cleanly", () => {
  const formatted = formatInlineCommentBlock({
    targetMessageId: "msg-1",
    quote: "live document\nwith   spaces",
    range: { start: 12, end: 36 },
    content: "Tighten this wording.",
  });
  const parsed = parseInlineCommentBlock(formatted);
  assert.deepEqual(parsed, {
    targetMessageId: "msg-1",
    quote: "live document with spaces",
    range: { start: 12, end: 36 },
    status: "open",
    content: "Tighten this wording.",
  });

  const resolved = withInlineCommentStatus(formatted, "resolved");
  const parsedResolved = parseInlineCommentBlock(resolved);
  assert.equal(parsedResolved?.status, "resolved");
  assert.equal(parsedResolved?.targetMessageId, "msg-1");
  assert.equal(parsedResolved?.quote, "live document with spaces");
  assert.deepEqual(parsedResolved?.range, { start: 12, end: 36 });
  assert.equal(parsedResolved?.content, "Tighten this wording.");

  const reopened = withInlineCommentStatus(resolved, "open");
  assert.equal(parseInlineCommentBlock(reopened)?.status, "open");
  assert.ok(!reopened.includes("status: open"));
});

test("inline comment request parsers accept valid payloads and fail closed on invalid inputs", () => {
  const validCreate = {
    targetMessageId: "m-1",
    quote: "exact text",
    contextBefore: "pre ",
    contextAfter: " post",
    body: "Review note",
    launch: true,
    wait: false,
    finalForExecutionId: "exec-1",
  };
  assert.deepEqual(parseChannelInlineCommentCreateRequest(validCreate), validCreate);
  assert.equal(parseChannelInlineCommentCreateRequest({ quote: "   ", body: "x" }), undefined);
  assert.equal(parseChannelInlineCommentCreateRequest({ quote: "x", body: "  " }), undefined);

  assert.deepEqual(
    parseChannelInlineCommentReplyRequest({ body: "Fixed", finalForExecutionId: "exec-2" }),
    { body: "Fixed", finalForExecutionId: "exec-2" },
  );
  assert.equal(parseChannelInlineCommentReplyRequest({ body: "" }), undefined);

  assert.deepEqual(
    parseChannelInlineCommentUpdateRequest({ status: "resolved", note: "Crystallized" }),
    { status: "resolved", note: "Crystallized" },
  );
  assert.equal(parseChannelInlineCommentUpdateRequest({ status: "invalid" }), undefined);
});

test("SSOT contract and workspace resource kinds include comment and page_comments", () => {
  assert.ok(CHANNEL_CONTROL_CONTRACT.markedDocControlVerbs.allowed.includes("comment"));
  assert.ok(WORKSPACE_RESOURCE_KINDS.includes("page_comments"));
});

test("crystallize target classification, request parsers, resolver selection, and Z3 transitions enforce fail-closed invariants", () => {
  assert.deepEqual(classifyCrystallizeTarget(undefined), {
    ok: true,
    mode: "auto_delegate",
    targetIsAutoOrUnaddressed: false,
  });
  assert.deepEqual(classifyCrystallizeTarget("self"), {
    ok: true,
    mode: "self_crystallize",
    targetIsAutoOrUnaddressed: false,
  });
  assert.deepEqual(classifyCrystallizeTarget("@claude:1"), {
    ok: true,
    mode: "explicit_target",
    resolverName: "claude:1",
    targetIsAutoOrUnaddressed: false,
  });
  assert.deepEqual(classifyCrystallizeTarget("@auto"), {
    ok: true,
    mode: "explicit_target",
    resolverName: "auto",
    targetIsAutoOrUnaddressed: true,
  });
  assert.deepEqual(classifyCrystallizeTarget("@claude"), {
    ok: true,
    mode: "explicit_target",
    resolverName: "claude",
    targetIsAutoOrUnaddressed: true,
  });
  assert.equal(classifyCrystallizeTarget("bad target with spaces").ok, false);

  assert.deepEqual(parseChannelInlineCommentCrystallizeRequest(undefined), {});
  assert.deepEqual(
    parseChannelInlineCommentCrystallizeRequest({ to: "@claude:1", note: "Focus on API", wait: true }),
    { to: "@claude:1", note: "Focus on API", wait: true },
  );
  assert.equal(parseChannelInlineCommentCrystallizeRequest({ to: "bad target" }), undefined);

  assert.deepEqual(
    parsePageCommentCrystallizeRequest({ to: "self", channelId: "ch-1", note: "Working on it" }),
    { to: "self", channelId: "ch-1", note: "Working on it" },
  );
  assert.equal(parsePageDiscussionCrystallizeRequest({ to: "self" }), undefined);
  assert.deepEqual(parsePageDiscussionCrystallizeRequest({ to: "@auto", launch: true }), {
    to: "@auto",
    launch: true,
  });

  // Resolver selection excludes calling Agent's own instanceId when delegating.
  const instances = [
    { id: "ch:1", label: "antigravity:1", agentName: "antigravity", status: "idle" },
    { id: "ch:2", label: "claude:1", agentName: "claude", status: "idle" },
  ];
  assert.equal(
    selectCommentResolverAgent({
      instances,
      threadMessages: [{ senderKind: "agent", senderInstanceId: "ch:1", author: "antigravity:1" }],
      excludeInstanceId: "ch:1",
    }),
    "claude:1",
  );
  assert.equal(
    selectCommentResolverAgent({
      instances: [instances[0]],
      excludeInstanceId: "ch:1",
    }),
    null,
  );
  assert.equal(
    selectPageDiscussionResolver({ instances, excludeInstanceId: "ch:1" }),
    "claude:1",
  );

  // Formatted messages append optional note cleanly without altering base format.
  assert.match(
    formatChannelCommentResolveMessage({
      commentMessageId: "c-1",
      targetMessageId: "m-1",
      quote: "core rule",
      resolverAgentName: "claude:1",
      note: "Record into architecture page",
    }),
    /^@claude:1 发起解决：.*`c-1` 标记为 `status: resolved`。\n\n补充说明：Record into architecture page$/u,
  );
  assert.match(
    formatPageCommentResolveMessage({
      pageId: "p-1",
      blockId: "arch",
      quote: "live doc",
      commentId: "cmt-1",
      body: "Align wording",
      resolverAgentName: null,
      note: "Keep concise",
    }),
    /^@auto 发起解决：.*page:p-1#arch.*comment: cmt-1.*\n\n补充说明：Keep concise$/u,
  );
  assert.match(
    formatPageDiscussionResolveMessage({
      pageId: "p-1",
      linkId: "lnk-1",
      resolverAgentName: "codex:1",
      note: "Drop obsolete note",
    }),
    /^@codex:1 发起解决：.*link: lnk-1.*\n\n补充说明：Drop obsolete note$/u,
  );

  // Z3-proved transition matrix
  assert.deepEqual(
    commentCrystallizeTransition({
      currentStatus: "resolving",
      callerIsAgent: true,
      mode: "auto_delegate",
      hasPeerResolver: true,
      targetIsAutoOrUnaddressed: false,
      hasTargetChannel: true,
    }),
    {
      allowed: false,
      rejectCode: "already_resolving",
      nextStatus: "resolving",
      postsTriggerMessage: false,
      needsLaunch: false,
      selectsPeerResolver: false,
    },
  );
  assert.deepEqual(
    commentCrystallizeTransition({
      currentStatus: "open",
      callerIsAgent: true,
      mode: "self_crystallize",
      hasPeerResolver: false,
      targetIsAutoOrUnaddressed: false,
      hasTargetChannel: false,
    }),
    {
      allowed: true,
      rejectCode: "ok",
      nextStatus: "resolving",
      postsTriggerMessage: false,
      needsLaunch: false,
      selectsPeerResolver: false,
    },
  );
  assert.deepEqual(
    commentCrystallizeTransition({
      currentStatus: "open",
      callerIsAgent: true,
      mode: "auto_delegate",
      hasPeerResolver: false,
      targetIsAutoOrUnaddressed: false,
      hasTargetChannel: true,
    }),
    {
      allowed: true,
      rejectCode: "ok",
      nextStatus: "resolving",
      postsTriggerMessage: true,
      needsLaunch: true,
      selectsPeerResolver: false,
    },
  );
});
