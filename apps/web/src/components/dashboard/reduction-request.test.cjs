const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  MAX_REDUCTION_QUOTE_CHARS,
  collectInlineCommentThreads,
  computeSelectionPopoverPlacement,
  findAnchorQuoteRange,
  formatReductionRequestBlock,
  markReductionRequestResolved,
  parseReductionRequestBlock,
  placementForReductionRequest,
} = require("./reduction-request.ts");

test("formatReductionRequestBlock and parseReductionRequestBlock round-trip open and resolved annotations", () => {
  const openBody = formatReductionRequestBlock({
    targetMessageId: "msg-99",
    quote: "必须长得和正文不一样\n用户心智上还是要像是批注",
    content: "这里改成暖琥珀底 + 左侧色条的批注卡？",
  });
  assert.match(openBody, /^```comment\ntarget: msg-99\nquote: 必须长得和正文不一样 用户心智上还是要像是批注\n```\n/u);
  const parsed = parseReductionRequestBlock(openBody);
  assert.deepEqual(parsed, {
    targetMessageId: "msg-99",
    quote: "必须长得和正文不一样 用户心智上还是要像是批注",
    status: "open",
    content: "这里改成暖琥珀底 + 左侧色条的批注卡？",
  });

  // Marking resolved keeps target, quote, and content while flipping status.
  const resolvedBody = markReductionRequestResolved(openBody);
  const parsedResolved = parseReductionRequestBlock(resolvedBody);
  assert.equal(parsedResolved.status, "resolved");
  assert.equal(parsedResolved.targetMessageId, "msg-99");
  assert.equal(parsedResolved.content, "这里改成暖琥珀底 + 左侧色条的批注卡？");
});

test("parseReductionRequestBlock ignores ordinary prose and malformed fences", () => {
  assert.equal(parseReductionRequestBlock("普通正文段落"), null);
  assert.equal(parseReductionRequestBlock("```comment\nquote: missing target\n```\nhi"), null);
  assert.equal(parseReductionRequestBlock("```comment\ntarget: m1\nunclosed"), null);
});

test("formatReductionRequestBlock bounds very long quotes and neutralizes backticks", () => {
  const longQuote = "`code` " + "字".repeat(MAX_REDUCTION_QUOTE_CHARS + 50);
  const formatted = formatReductionRequestBlock({
    targetMessageId: "m1",
    quote: longQuote,
    content: "问一句",
  });
  const parsed = parseReductionRequestBlock(formatted);
  assert.ok(parsed);
  assert.ok(parsed.quote.length <= MAX_REDUCTION_QUOTE_CHARS);
  assert.equal(parsed.quote.includes("`"), false);
});

test("findAnchorQuoteRange matches exact quotes, Markdown-wrapped quotes, and detects changed text", () => {
  const body = "正文里包含 **必须长得和正文不一样**，以及 `beta.323` 的说明。";
  const exact = findAnchorQuoteRange(body, "必须长得和正文不一样");
  assert.ok(exact);
  assert.equal(body.slice(exact.start, exact.end), "必须长得和正文不一样");

  const crossFormat = findAnchorQuoteRange(body, "包含 必须长得和正文不一样，以及 beta.323");
  assert.ok(crossFormat);
  assert.equal(body.slice(crossFormat.start, crossFormat.end), "包含 **必须长得和正文不一样**，以及 `beta.323");

  // Changed target text returns null so the card displays an "原文已变" hint.
  assert.equal(findAnchorQuoteRange("这句话已经被完全重写了。", "必须长得和正文不一样"), null);
});

test("placementForReductionRequest places under top-level targets and after child targets", () => {
  assert.deepEqual(placementForReductionRequest({ messageId: "m-top" }), {
    anchorId: "m-top",
    placement: "under",
  });
  assert.deepEqual(placementForReductionRequest({ messageId: "m-child", parentMessageId: "m-top" }), {
    anchorId: "m-child",
    placement: "after",
  });
  assert.equal(placementForReductionRequest({}), null);
});

test("computeSelectionPopoverPlacement docks at bottom on touch/narrow viewports and floats on desktop", () => {
  const mobileBase = {
    rect: { left: 24, top: 180, bottom: 204, width: 120 },
    viewportWidth: 390,
    viewportHeight: 844,
    coarsePointer: true,
  };
  assert.deepEqual(
    computeSelectionPopoverPlacement({ ...mobileBase, visualViewportHeight: 844, visualViewportOffsetTop: 0 }),
    { mode: "mobile-dock", bottomOffsetPx: 16 },
  );
  assert.deepEqual(
    computeSelectionPopoverPlacement({ ...mobileBase, visualViewportHeight: 500, visualViewportOffsetTop: 0 }),
    { mode: "mobile-dock", bottomOffsetPx: 360 },
  );
  assert.deepEqual(
    computeSelectionPopoverPlacement({ ...mobileBase, viewportWidth: 640, coarsePointer: false }),
    { mode: "mobile-dock", bottomOffsetPx: 16 },
  );
  assert.deepEqual(
    computeSelectionPopoverPlacement({
      rect: { left: 400, top: 220, bottom: 244, width: 120 },
      viewportWidth: 1280,
      viewportHeight: 800,
      coarsePointer: false,
      pointer: { x: 518, y: 232 },
    }),
    { mode: "floating", left: 532, top: 222, placeBelow: false },
  );
  assert.deepEqual(
    computeSelectionPopoverPlacement({
      rect: { left: 10, top: 36, bottom: 56, width: 140 },
      viewportWidth: 1280,
      viewportHeight: 800,
      coarsePointer: false,
      focusRect: { left: 150, right: 150, top: 36, bottom: 56 },
    }),
    { mode: "floating", left: 164, top: 68, placeBelow: true },
  );
});

test("collectInlineCommentThreads hosts anchored comments with replies and hides resolved threads", () => {
  const target = { messageId: "m1", body: "第一段正文。\n\n第二段里有一句需要讨论的话。" };
  const openComment = {
    messageId: "c1",
    parentMessageId: "m1",
    author: "Daniel",
    body: formatReductionRequestBlock({ targetMessageId: "m1", quote: "需要讨论的话", content: "这里怎么改？" }),
  };
  const reply1 = { messageId: "r1", parentMessageId: "c1", author: "agent", body: "建议精简。" };
  const reply2 = { messageId: "r2", afterMessageId: "r1", author: "Daniel", body: "好的。" };
  const resolvedComment = {
    messageId: "c2",
    parentMessageId: "m1",
    author: "Daniel",
    body: markReductionRequestResolved(
      formatReductionRequestBlock({ targetMessageId: "m1", quote: "第一段正文", content: "旧问题" }),
    ),
  };
  const orphanComment = {
    messageId: "c3",
    parentMessageId: "m1",
    author: "Daniel",
    body: formatReductionRequestBlock({ targetMessageId: "m1", quote: "已删除的句子", content: "找不到了" }),
  };

  const result = collectInlineCommentThreads([target, openComment, reply1, reply2, resolvedComment, orphanComment]);
  assert.equal(result.threadsByTarget.get("m1")?.length, 1);
  assert.deepEqual(result.threadsByTarget.get("m1")?.[0].replies.map((r) => r.messageId), ["r1", "r2"]);
  assert.equal(result.hostedMessageIds.has("c1"), true);
  assert.equal(result.hostedMessageIds.has("r1"), true);
  assert.equal(result.hostedMessageIds.has("r2"), true);
  assert.equal(result.hostedMessageIds.has("c2"), true);
  assert.equal(result.hostedMessageIds.has("c3"), false);
});

test("collectInlineCommentThreads projects Phase 2 character-range annotations without polluting hostedMessageIds", () => {
  const target = {
    messageId: "m1",
    body: "这是一段支持字符区间批注的正文。",
    annotations: [
      {
        id: "ann-open",
        namespace: "xmatrix.doc_comment.v1",
        payload: {
          charStart: 6,
          charEnd: 12,
          quote: "字符区间批注",
          body: "这里改得更清晰一点",
          status: "open",
          authorLabel: "Daniel",
          authorKind: "user",
          createdAt: "2026-12-05T22:10:00.000Z",
          replies: [
            {
              id: "rep-1",
              body: "已收到",
              authorLabel: "antigravity:1",
              authorKind: "agent",
              createdAt: "2026-12-05T22:11:00.000Z",
            },
          ],
        },
      },
      {
        id: "ann-resolved",
        namespace: "xmatrix.doc_comment.v1",
        payload: {
          charStart: 0,
          charEnd: 4,
          quote: "这是一段",
          body: "已解决旧批注",
          status: "resolved",
          authorLabel: "Daniel",
          authorKind: "user",
          createdAt: "2026-12-05T22:00:00.000Z",
          replies: [],
        },
      },
    ],
  };

  const result = collectInlineCommentThreads([target]);
  const threads = result.threadsByTarget.get("m1") ?? [];
  assert.equal(threads.length, 1);
  assert.equal(threads[0].id, "ann-open");
  assert.equal(threads[0].source, "annotation");
  assert.equal(threads[0].charStart, 6);
  assert.equal(threads[0].charEnd, 12);
  assert.equal(threads[0].replies.length, 1);
  assert.equal(result.hostedMessageIds.size, 0);
});
