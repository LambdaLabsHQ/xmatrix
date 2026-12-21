const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  MAX_REDUCTION_QUOTE_CHARS,
  blockCommentDraft,
  collectInlineCommentThreads,
  commentBodyForPreview,
  commentItemIdentity,
  commentThreadMountKey,
  compareCommentReplyOrder,
  computeSelectionPopoverPlacement,
  editorQuoteRange,
  findAnchorQuoteRange,
  formatPromotedCommentOpeningMessage,
  isHostedCommentItem,
  parseReductionRequestBlock,
  selectedAnchorQuoteRange,
  tableCellCommentAnchor,
} = require("./reduction-request.ts");

const { formatInlineCommentBlock: formatReductionRequestBlock, withInlineCommentStatus } = require("@xmatrix/protocol");
const markReductionRequestResolved = body => withInlineCommentStatus(body, "resolved");
const markReductionRequestResolving = body => withInlineCommentStatus(body, "resolving");
const { applySavedComment, projectDocumentComments } = require("../document/document-comments.ts");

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

  // Marking resolving keeps target, quote, and content while flipping status to resolving.
  const resolvingBody = markReductionRequestResolving(openBody);
  assert.match(resolvingBody, /\nstatus: resolving\n```/u);
  const parsedResolving = parseReductionRequestBlock(resolvingBody);
  assert.equal(parsedResolving.status, "resolving");
  assert.equal(parsedResolving.targetMessageId, "msg-99");
  assert.equal(parsedResolving.content, "这里改成暖琥珀底 + 左侧色条的批注卡？");

  // Marking resolved keeps target, quote, and content while flipping status.
  const resolvedBody = markReductionRequestResolved(resolvingBody);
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

test("a literal trailing star or ellipsis belongs to the full cell even when it looks like quote markup", () => {
  for (const value of ["x*", "…"]) {
    const body = `| A | B |\n| --- | --- |\n| ${value} | ${value} |`;
    const start = body.lastIndexOf(value);
    const cell = { start, end: start + value.length };
    const anchor = tableCellCommentAnchor(body, value, cell);
    assert.deepEqual(anchor, { quote: value, range: cell });
    assert.deepEqual(findAnchorQuoteRange(body, anchor.quote, anchor.range), cell);
  }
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
  const resolvingComment = {
    messageId: "c-resolving",
    parentMessageId: "m1",
    author: "Daniel",
    body: markReductionRequestResolving(
      formatReductionRequestBlock({ targetMessageId: "m1", quote: "第一段正文", content: "等 AI 总结结晶" }),
    ),
  };
  const resolvedComment = {
    messageId: "c2",
    parentMessageId: "m1",
    author: "Daniel",
    body: markReductionRequestResolved(
      formatReductionRequestBlock({ targetMessageId: "m1", quote: "第一段正文", content: "旧问题" }),
    ),
  };
  const editedQuoteComment = {
    messageId: "c3",
    parentMessageId: "m1",
    author: "Daniel",
    body: formatReductionRequestBlock({ targetMessageId: "m1", quote: "已删除的句子", content: "原文改过但目标块仍在窗口内" }),
  };
  const outsideWindowComment = {
    messageId: "c4",
    parentMessageId: "m-outside-window",
    author: "Daniel",
    body: formatReductionRequestBlock({ targetMessageId: "m-outside-window", quote: "窗口外旧消息", content: "目标不在当前窗口" }),
  };
  const outsideWindowReply = {
    messageId: "r4",
    parentMessageId: "c4",
    author: "agent",
    body: "回复也会收进同一张卡片",
  };

  const result = collectInlineCommentThreads([
    target,
    openComment,
    reply1,
    reply2,
    resolvingComment,
    resolvedComment,
    editedQuoteComment,
    outsideWindowComment,
    outsideWindowReply,
  ]);
  // Target present in window -> even edited-quote comments stay hosted inline on m1 (no ugly quoted fallback card).
  assert.equal(result.threadsByTarget.get("m1")?.length, 3);
  assert.deepEqual(result.threadsByTarget.get("m1")?.[0].replies.map((r) => r.messageId), ["r1", "r2"]);
  assert.equal(result.threadsByTarget.get("m1")?.[1].parsed.status, "resolving");
  assert.equal(result.threadsByTarget.get("m1")?.[2].id, "c3");
  assert.equal(result.hostedMessageIds.has("c1"), true);
  assert.equal(result.hostedMessageIds.has("r1"), true);
  assert.equal(result.hostedMessageIds.has("r2"), true);
  assert.equal(result.hostedMessageIds.has("c-resolving"), true);
  assert.equal(result.hostedMessageIds.has("c2"), true);
  assert.equal(result.hostedMessageIds.has("c3"), true);
  // Target outside loaded window -> root stays in timeline via unified threadById card while its reply is hosted inside it.
  assert.equal(result.hostedMessageIds.has("c4"), false);
  assert.equal(result.hostedMessageIds.has("r4"), true);
  assert.deepEqual(result.threadById.get("c4")?.replies.map((r) => r.messageId), ["r4"]);
});

test("Flow comments preserve the original Markdown and UTF-16 endpoints for duplicate rendered text", () => {
  const body = "😀 A B, **A** B";
  const draft = blockCommentDraft("row", body, { range: { start: 8, end: 15 }, quote: "A B" });
  assert.deepEqual(draft.documentRange, {
    anchor: { blockId: "row", charOffset: 8 }, focus: { blockId: "row", charOffset: 15 }, quote: "**A** B",
  });
});

test("a late save receipt cannot undo replies already delivered by a live refresh", () => {
  const saved = { id: "thread", version: 2, replies: [{ id: "mine" }] };
  const live = { ...saved, version: 3, replies: [...saved.replies, { id: "theirs" }] };
  const other = { id: "other", version: 1, replies: [] };
  assert.deepEqual(applySavedComment([live, other], saved), [live, other]);
  assert.deepEqual(applySavedComment([saved, other], live), [live, other]);
});

test("the authorized view preserves entry IDs, versions and media independently of history", () => {
  const target = { messageId: "m1", body: "这是一段支持字符区间批注的正文。" };
  const base = collectInlineCommentThreads([target]);
  const comment = {
    id: "ann-open", version: 3, startBlockId: "m1", startCharOffset: 6, endBlockId: "m1", endCharOffset: 12,
    quote: "字符区间批注", body: "这里改得更清晰一点", status: "resolving", authorKind: "user", authorLabel: "Daniel",
    authorUserId: "user-1", createdAt: "2026-12-05T22:10:00.000Z", attachments: [{ id: "a" }],
    replies: [{ id: "rep-1", body: "", authorLabel: "Reviewer", authorKind: "agent",
      authorInstanceId: "instance-7", createdAt: "2026-12-05T22:11:00.000Z", attachments: [{ id: "b" }] },
      { id: "rep-2", body: "Same name", authorLabel: "Daniel", authorKind: "user", authorUserId: "user-2" },
      { id: "rep-3", body: "Legacy", authorLabel: "Daniel", authorKind: "user" }],
  };
  const result = projectDocumentComments(base, new Map([["m1", target]]), [
    comment, { ...comment, id: "done", status: "resolved" }, { ...comment, id: "offscreen", startBlockId: "old" },
  ]);
  const [thread] = result.threadsByTarget.get("m1");
  assert.equal(result.threadById.size, 1);
  assert.equal(thread.annotationVersion, 3);
  assert.deepEqual(thread.parsed.range, { start: 6, end: 12 });
  assert.equal(thread.root.id, "ann-open");
  assert.deepEqual(thread.root.face, { kind: "user", id: "user-1", name: "Daniel" });
  assert.equal(thread.replies[0].face.id, "instance-7");
  assert.deepEqual(thread.replies[1].face, { kind: "user", id: "user-2", name: "Daniel" });
  assert.deepEqual(thread.replies[2].face, { kind: "external", name: "Daniel" });
  assert.equal(thread.root.attachments[0].id, "a");
  assert.equal(thread.replies[0].id, "rep-1");
  assert.equal(thread.replies[0].attachments[0].id, "b");
  assert.equal(result.hostedMessageIds.size, 0);
  assert.equal(base.threadById.size, 0);
});

test("a comment outside the tail attaches only to its original blocks as history loads", () => {
  const base = collectInlineCommentThreads([]);
  const comments = [{
    id: "old", version: 4, outsideWindow: true, docStart: 0, docEnd: 0,
    startBlockId: "first", startCharOffset: 5, endBlockId: "second", endCharOffset: 5,
    quote: "Alpha\n\nBravo", body: "Check both", replies: [], status: "open", authorKind: "user", authorLabel: "Reader",
  }];
  const blocks = new Map([["tail", { body: "Keep Alpha" }]]);
  assert.equal(projectDocumentComments(base, blocks, comments).threadById.size, 0);
  const loaded = new Map([["first", { body: "Keep Alpha" }], ["second", { body: "Bravo end" }], ...blocks]);
  const result = projectDocumentComments(base, loaded, comments);
  const thread = result.threadById.get("old");
  assert.deepEqual([...result.threadsByTarget.keys()], ["first"]);
  assert.equal(thread.quote, "Alpha\n\nBravo");
  assert.equal(thread.parsed.quote, "Alpha");
  assert.deepEqual(thread.parsed.range, { start: 5, end: 10 });
  assert.equal(thread.endBlockId, "second");
  assert.equal(thread.endCharOffset, 5);
});

test("a Memory-first comment uses its exact placement even if host prose matches the quote", () => {
  const pageId = "44444444-4444-4444-4444-444444444444";
  const token = "page:" + pageId + "#notes";
  const body = "Bravo " + token + " again " + token;
  const start = body.lastIndexOf(token);
  const comment = {
    id: "memory", version: 3, crossSource: true, status: "open", body: "Check", replies: [],
    authorKind: "user", authorLabel: "Reader", sourceSpans: [{
      source: { kind: "page", pageId, spaceId: "space" }, quote: "Bravo",
      placement: { blockId: "host", tokenStart: start }, startCharOffset: 0, endCharOffset: 5,
    }],
  };
  const project = text => projectDocumentComments(collectInlineCommentThreads([]),
    new Map([["host", { body: text }]]), [comment]).threadById.get("memory");
  assert.equal(project(body).quote, "Bravo");
  assert.equal(project(body).parsed.quote, token);
  assert.deepEqual(project(body).parsed.range, { start, end: start + token.length });
  assert.equal(project(body.slice(0, start)).parsed.quote, "");
});

test("persisted range disambiguates repeated quotes, survives resolving/resolved transitions, and relocates to nearest match after edits", () => {
  const body = "第一段：方案 A 适合读态。\n\n第二段：方案 A 适合编辑态。";
  const secondPassageStart = body.indexOf("第二段");
  const range = selectedAnchorQuoteRange(body, "方案 A", secondPassageStart, body.length, "第二段：");
  assert.deepEqual(range, {
    start: body.lastIndexOf("方案 A"),
    end: body.lastIndexOf("方案 A") + "方案 A".length,
  });

  const openBlock = formatReductionRequestBlock({
    targetMessageId: "m-dup",
    quote: "方案 A",
    range,
    content: "这里指编辑态那条",
  });
  assert.match(openBlock, new RegExp(`range: ${range.start}:${range.end}`, "u"));
  assert.equal(commentBodyForPreview(openBlock), "这里指编辑态那条");
  assert.deepEqual(parseReductionRequestBlock(markReductionRequestResolving(openBlock))?.range, range);
  assert.deepEqual(parseReductionRequestBlock(markReductionRequestResolved(openBlock))?.range, range);

  // Without range, repeated quotes fail closed as ambiguous; with range, exact second match is selected.
  assert.equal(findAnchorQuoteRange(body, "方案 A"), null);
  assert.deepEqual(findAnchorQuoteRange(body, "方案 A", range), range);

  // If earlier text is edited and shifts offsets by +6 chars, nearest-offset relocation still picks the second match.
  const shiftedBody = `新增前缀文字${body}`;
  const relocated = findAnchorQuoteRange(shiftedBody, "方案 A", range);
  assert.deepEqual(relocated, {
    start: shiftedBody.lastIndexOf("方案 A"),
    end: shiftedBody.lastIndexOf("方案 A") + "方案 A".length,
  });
});

test("formatPromotedCommentOpeningMessage carries quoted passage, source back-link, and thread entries", () => {
  const opening = formatPromotedCommentOpeningMessage({
    quote: "复用文档的划词与评论",
    sourceChannelId: "ch-src",
    sourceChannelName: "设计收敛",
    sourceMessageUrl: "https://xmatrix.sh/app/sp-1/channels/ch-src#message:m-1",
    entries: [
      { author: "Daniel", body: "这个值得单独开频道推进" },
      { author: "antigravity:1", body: "同意，按两个 PR 拆" },
    ],
  });
  assert.match(opening, /^> 复用文档的划词与评论\n\n/u);
  assert.match(opening, /出处：\[设计收敛（channel:ch-src）\]\(https:\/\/xmatrix\.sh\/app\/sp-1\/channels\/ch-src#message:m-1\)/u);
  assert.match(opening, /- \*\*Daniel\*\*：这个值得单独开频道推进/u);
  assert.match(opening, /- \*\*antigravity:1\*\*：同意，按两个 PR 拆/u);
});

test("findAnchorQuoteRange matches quotes spanning Markdown links `[label](url)` without jumping to timeline bottom", () => {
  const body = "See [API spec](https://xmatrix.sh/docs/api) and [PR #2798](https://github.com/LambdaLabsHQ/xmatrix/pull/2798) now.";
  const range = findAnchorQuoteRange(body, "See API spec and PR #2798 now.");
  assert.ok(range, "quote spanning multiple Markdown links must still anchor inline");
  assert.equal(body.slice(range.start, range.end), body);

  const singleLink = findAnchorQuoteRange(body, "API spec and");
  assert.ok(singleLink);
  assert.equal(body.slice(singleLink.start, singleLink.end), "API spec](https://xmatrix.sh/docs/api) and");
});

test("an open comment survives truncation of its host passage", () => {
  const host = { messageId: "m-target", body: "Short edited body" };
  const { threadsByTarget } = projectDocumentComments(collectInlineCommentThreads([host]), new Map([["m-target", host]]), [{
    id: "ann-1", startBlockId: "m-target", startCharOffset: 120, endBlockId: "m-target", endCharOffset: 150,
    quote: "", body: "Keep this comment visible even after the original paragraph was shortened.",
    status: "open", authorKind: "user", authorLabel: "Daniel", createdAt: "2026-12-06T22:00:00.000Z", replies: [],
  }]);
  const threads = threadsByTarget.get("m-target") ?? [];
  assert.equal(threads.length, 1);
  assert.equal(threads[0].id, "ann-1");
  assert.equal(threads[0].root.body, "Keep this comment visible even after the original paragraph was shortened.");
});

test("the first character of a new heading excludes its separator, prefix and formatting", () => {
  for (const heading of ["是", "**是**", "`是`", "[是](https://example.com)"]) {
    const body = "也是\n\n## " + heading;
    const start = body.lastIndexOf("是");
    assert.deepEqual(editorQuoteRange(body, "是", { start: 2, end: body.length }), { start, end: start + 1 });
  }
});

test("a fresh single-character selection has an occurrence, a stale quote alone cannot relocate", () => {
  const body = "前“甲”与**乙**“丙”…";
  const lastQuote = body.lastIndexOf("”");
  assert.deepEqual(selectedAnchorQuoteRange(body, "”", 0, -1, "前“甲”与乙“丙"),
    { start: lastQuote, end: lastQuote + 1 });
  assert.deepEqual(selectedAnchorQuoteRange(body, "…", 0, -1, "前“甲”与乙“丙”"),
    { start: body.length - 1, end: body.length });
  assert.equal(findAnchorQuoteRange(body, "乙"), null);
});

test("selectedAnchorQuoteRange falls back cleanly when passage bounds are omitted or repeated", () => {
  const body = "Alpha `check:formal-hygiene` 等 9 项检查 + `comment_ast_run_map_range`。\n\n第二段也有 `check:formal-hygiene`。";
  // Missing passage bounds (`passageStart = 0, passageEnd = -1`) still resolves the exact span across inline code.
  const crossCode = selectedAnchorQuoteRange(
    body,
    "ygiene 等 9 项检查 + comment_ast_run_map_range",
    0,
    -1,
    "Alpha check:formal-h",
  );
  assert.ok(crossCode);
  assert.equal(body.slice(crossCode.start, crossCode.end), "ygiene` 等 9 项检查 + `comment_ast_run_map_range");

  // Second occurrence disambiguation without passage bounds still lands on paragraph 2.
  const secondOcc = selectedAnchorQuoteRange(
    body,
    "check:formal-hygiene",
    0,
    -1,
    "Alpha check:formal-hygiene 等 9 项检查 + comment_ast_run_map_range。第二段也有 ",
  );
  assert.ok(secondOcc);
  assert.equal(secondOcc.start, body.lastIndexOf("check:formal-hygiene"));

  // Out-of-range passage bounds cleanly fall back to full body instead of returning null.
  const stalePassage = selectedAnchorQuoteRange(body, "comment_ast_run_map_range", 0, 10, "");
  assert.ok(stalePassage);
  assert.equal(body.slice(stalePassage.start, stalePassage.end), "comment_ast_run_map_range");
});

test("collectInlineCommentThreads preserves chronological reply order even when DB position keys are inverted (shared afterMessageId on child comment)", () => {
  const topQuestion = { messageId: "m3", sequence: 3, sentAt: "2026-12-07T08:33:11.317Z", body: "上次是怎么没执行好？" };
  const agentAnswer = {
    messageId: "m4",
    parentMessageId: "m3",
    sequence: 4,
    sentAt: "2026-12-07T08:35:15.372Z",
    body: "触发了 ACP 1800s 单轮超时直接中断，导致没推分支。",
  };
  const commentRoot = {
    messageId: "m5",
    parentMessageId: "m3",
    afterMessageId: "m4",
    sequence: 5,
    sentAt: "2026-12-07T08:53:26.201Z",
    author: "Daniel",
    body: formatReductionRequestBlock({
      targetMessageId: "m4",
      quote: "触发了 ACP 1800s 单轮超时直接中断",
      content: "这个问题当初有修好吗",
    }),
  };
  const agentReply = {
    messageId: "m6",
    parentMessageId: "m3",
    afterMessageId: "m5",
    sequence: 6,
    sentAt: "2026-12-07T08:53:57.412Z",
    author: "antigravity:1",
    body: "核心诱因已修，兜底行为保留。",
  };
  const humanFollowUp = {
    messageId: "m7",
    parentMessageId: "m3",
    afterMessageId: "m5",
    sequence: 7,
    sentAt: "2026-12-07T08:54:54.878Z",
    author: "Daniel",
    body: "这个要深度排查，深度思考设计架构，全部修复",
  };

  // Input order mimics PostgreSQL `order=position` where #7 was inserted between #5 and #6.
  const result = collectInlineCommentThreads([topQuestion, agentAnswer, commentRoot, humanFollowUp, agentReply]);
  const thread = result.threadById.get("m5");
  assert.ok(thread);
  assert.deepEqual(thread.replies.map((r) => r.messageId), ["m6", "m7"]);
  assert.equal(result.hostedMessageIds.has("m5"), true);
  assert.equal(result.hostedMessageIds.has("m6"), true);
  assert.equal(result.hostedMessageIds.has("m7"), true);
});

test("collectInlineCommentThreads handles out-of-order chains, recalled intermediates, optimistic pending replies, and streaming writing replies", () => {
  const target = { messageId: "m1", sequence: 1, sentAt: "2026-12-07T08:00:00.000Z", body: "Need deep audit here." };
  const root = {
    messageId: "c1",
    parentMessageId: "m1",
    sequence: 2,
    sentAt: "2026-12-07T08:01:00.000Z",
    body: formatReductionRequestBlock({ targetMessageId: "m1", quote: "deep audit", content: "Start thread" }),
  };
  const r1Recalled = {
    messageId: "r1",
    afterMessageId: "c1",
    sequence: 3,
    sentAt: "2026-12-07T08:02:00.000Z",
    recalledAt: "2026-12-07T08:02:30.000Z",
    body: "recalled",
  };
  const r2 = {
    messageId: "r2",
    afterMessageId: "r1",
    sequence: 4,
    sentAt: "2026-12-07T08:03:00.000Z",
    body: "chained after recalled r1",
  };
  const r3 = {
    messageId: "r3",
    afterMessageId: "r2",
    sequence: 5,
    sentAt: "2026-12-07T08:04:00.000Z",
    body: "chained after r2",
  };
  // Pending reply with local clock EARLIER than server clock (skew test): must STILL stay at the bottom.
  const pendingReply = {
    id: "client:opt-1",
    clientMessageId: "opt-1",
    afterMessageId: "r3",
    sentAt: "2026-12-07T08:00:05.000Z",
    sendStatus: "pending",
    body: "optimistic reply",
  };
  // Streaming Agent reply (`writing: true`, empty body, no sequence): must be hosted inline at the bottom.
  const writingReply = {
    id: "message:live-agent-1",
    messageId: "live-agent-1",
    afterMessageId: "r3",
    sentAt: "2026-12-07T08:04:05.000Z",
    writing: true,
    body: "",
  };

  // Deliberately scramble input order so r3 precedes r2 and pending precedes confirmed.
  const result = collectInlineCommentThreads([target, root, r3, pendingReply, writingReply, r2, r1Recalled]);
  const thread = result.threadById.get("c1");
  assert.ok(thread);
  assert.deepEqual(
    thread.replies.map((item) => commentItemIdentity(item)),
    ["r2", "r3", "client:opt-1", "live-agent-1"],
  );
  assert.equal(isHostedCommentItem(pendingReply, result.hostedMessageIds), true);
  assert.equal(isHostedCommentItem(writingReply, result.hostedMessageIds), true);
  assert.equal(compareCommentReplyOrder(r3, pendingReply), -1);
  assert.equal(compareCommentReplyOrder(r3, writingReply), -1);
});

test("collectInlineCommentThreads hosts optimistic pending comments and replies identically to persisted rows (zero escape)", () => {
  const target = {
    id: "message:m1",
    messageId: "m1",
    body: "第一段正文。\n\n第二段里单文件里塞了 4 套卡片变体，可以合并成一套。",
  };
  const pendingComment = {
    id: "client:tmp-c1",
    clientMessageId: "tmp-c1",
    // messageId is intentionally undefined while HTTP POST is in flight!
    parentMessageId: "m1",
    author: "Daniel",
    sendStatus: "pending",
    body: formatReductionRequestBlock({
      targetMessageId: "m1",
      quote: "单文件里塞了 4 套卡片变体",
      content: "都是些什么变体？",
    }),
  };

  // 1. While pending (no server messageId), the comment MUST be hosted inline and filtered from main timeline.
  const pendingResult = collectInlineCommentThreads([target, pendingComment]);
  const pendingThreads = pendingResult.threadsByTarget.get("m1") ?? [];
  assert.equal(pendingThreads.length, 1);
  assert.equal(pendingThreads[0].id, "client:tmp-c1");
  assert.equal(commentItemIdentity(pendingComment), "client:tmp-c1");
  assert.equal(isHostedCommentItem(pendingComment, pendingResult.hostedMessageIds), true);
  assert.equal(commentThreadMountKey(pendingComment), "client:tmp-c1");

  // 2. Once server confirms with messageId (keeping clientMessageId), mount key and hosting stay 100% identical.
  const confirmedComment = {
    ...pendingComment,
    messageId: "c-real-1",
    sendStatus: undefined,
  };
  const pendingReply = {
    id: "client:tmp-r1",
    clientMessageId: "tmp-r1",
    parentMessageId: "c-real-1",
    author: "Daniel",
    sendStatus: "pending",
    body: "正在发送的追问",
  };
  const replyResult = collectInlineCommentThreads([target, confirmedComment, pendingReply]);
  const replyThreads = replyResult.threadsByTarget.get("m1") ?? [];
  assert.equal(replyThreads.length, 1);
  assert.equal(replyThreads[0].id, "c-real-1");
  assert.equal(commentThreadMountKey(confirmedComment), "client:tmp-c1");
  assert.equal(replyThreads[0].replies.length, 1);
  assert.equal(replyThreads[0].replies[0].id, "client:tmp-r1");
  assert.equal(isHostedCommentItem(confirmedComment, replyResult.hostedMessageIds), true);
  assert.equal(isHostedCommentItem(pendingReply, replyResult.hostedMessageIds), true);
});

test("findAnchorQuoteRange & selectedAnchorQuoteRange match lists, tables, blockquotes, underscore emphasis, escapes, and backtick code", () => {
  const richCases = [
    {
      name: "underscore emphasis",
      body: "这里是 _重点内容_ 需要确认。\n\n第二段。",
      quote: "这里是 重点内容 需要确认",
    },
    {
      name: "underscore identifier in code",
      body: "调用 `__init__` 方法。\n\n第二段。",
      quote: "__init__",
    },
    {
      name: "cross-bullet selection",
      body: "- 第一条内容\n- 第二条内容\n- 第三条内容",
      quote: "第一条内容\n第二条内容",
    },
    {
      name: "cross-table-cell selection",
      body: "| 项目 | 状态 |\n| --- | --- |\n| 框选评论 | 错位 |\n\n后面的段落。",
      quote: "框选评论\t错位",
    },
    {
      name: "table header-to-body selection",
      body: "| 项目 | 状态 |\n| --- | --- |\n| 框选评论 | 错位 |\n\n后面的段落。",
      quote: "状态\n框选评论",
    },
    {
      name: "cross-blockquote selection",
      body: "> 引用第一行\n> 引用第二行\n\n后续正文。",
      quote: "引用第一行\n引用第二行",
    },
    {
      name: "backslash-escaped markdown punctuation",
      body: "路径 `a_b` 和 foo\\_bar 测试。\n\n第二段。",
      quote: "foo_bar 测试",
    },
    {
      name: "backtick inside fenced code round-trip",
      body: "```md\n使用 `code` 语法\n```\n\n第二段。",
      quote: "使用 `code` 语法",
    },
  ];

  for (const tc of richCases) {
    const selected = selectedAnchorQuoteRange(tc.body, tc.quote, 0, tc.body.length, "");
    assert.ok(selected, `${tc.name}: selectedAnchorQuoteRange should locate passage`);
    const formatted = formatReductionRequestBlock({
      targetMessageId: "m-rich",
      quote: tc.quote,
      range: selected,
      content: "批注",
    });
    const parsed = parseReductionRequestBlock(formatted);
    assert.ok(parsed, `${tc.name}: parseReductionRequestBlock should succeed`);
    const found = findAnchorQuoteRange(tc.body, parsed.quote, parsed.range);
    assert.deepEqual(found, selected, `${tc.name}: findAnchorQuoteRange should round-trip exact range`);
  }

  // Truncated quotes (> MAX_REDUCTION_QUOTE_CHARS) validate their persisted range cleanly.
  const longPara = "重复段落开头：" + "甲".repeat(MAX_REDUCTION_QUOTE_CHARS + 40);
  const longBody = `${longPara}\n\n${longPara}`;
  const secondStart = longBody.lastIndexOf(longPara);
  const fullRange = { start: secondStart, end: secondStart + longPara.length };
  const formattedLong = formatReductionRequestBlock({
    targetMessageId: "m-long",
    quote: longPara,
    range: fullRange,
    content: "长引用批注",
  });
  const parsedLong = parseReductionRequestBlock(formattedLong);
  assert.ok(parsedLong?.quote.endsWith("…"));
  assert.deepEqual(findAnchorQuoteRange(longBody, parsedLong.quote, parsedLong.range), fullRange);
});

test("commentThreadVisibleWindow defaults to showing only the last 2 entries and expands cleanly", () => {
  const { commentThreadVisibleWindow } = require("@xmatrix/core-mbt");
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 0, expanded: false }), {
    visibleStart: 0,
    visibleCount: 0,
    hiddenCount: 0,
  });
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 2, expanded: false }), {
    visibleStart: 0,
    visibleCount: 2,
    hiddenCount: 0,
  });
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 6, expanded: false }), {
    visibleStart: 4,
    visibleCount: 2,
    hiddenCount: 4,
  });
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 6, expanded: true }), {
    visibleStart: 0,
    visibleCount: 6,
    hiddenCount: 0,
  });
});

test("resolveLiveCommentAnchorRange re-anchors via previousBody across partial deletion, replacement, and degrades on full deletion", () => {
  const { resolveLiveCommentAnchorRange } = require("./reduction-request.ts");
  const before = "- **模型网关**：昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前";
  const after = "- **模型网关**：昨夜调 1 次 `claude-fable-5-2`，3h 前";
  const start = before.indexOf("夜调 1 次");
  const end = before.indexOf("，3h 前");

  const reanchored = resolveLiveCommentAnchorRange({
    body: after,
    quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
    range: { start, end },
    previousBody: before,
  });
  assert.ok(reanchored, "partial deletion must re-anchor onto surviving text");
  assert.equal(after.slice(reanchored.start, reanchored.end), "夜调 1 次 `claude-fable-5-2`");

  // 1-char verified persisted range matches cleanly
  assert.deepEqual(
    findAnchorQuoteRange("方案 X 已上线", "X", { start: 3, end: 4 }),
    { start: 3, end: 4 },
  );

  // Pure full deletion degrades to null
  assert.equal(
    resolveLiveCommentAnchorRange({
      body: "Keep head.\nKeep tail.",
      quote: "Removed paragraph.",
      range: { start: 11, end: 29 },
      previousBody: "Keep head.\nRemoved paragraph.\nKeep tail.",
    }),
    null,
  );
});

test("resolveLiveCommentAnchorRange and advanceTrackedCommentAnchorRange never jump to or resurrect onto a duplicate word after deletion or replacement", () => {
  const { advanceTrackedCommentAnchorRange, resolveLiveCommentAnchorRange } = require("./reduction-request.ts");
  const base = "alpha cat\n\nbeta cat";
  const secondCat = { start: base.lastIndexOf("cat"), end: base.lastIndexOf("cat") + 3 };

  // Deleting the 2nd `cat` leaves only the 1st `cat`: must detach (null), never jump to [6, 9).
  const deletedSecond = "alpha cat\n\nbeta ";
  assert.equal(
    resolveLiveCommentAnchorRange({ body: deletedSecond, quote: "cat", range: secondCat, previousBody: base }),
    null,
    "deleting the 2nd duplicate must not jump onto the 1st duplicate",
  );

  // Replacing the 2nd `cat` with `dog` must re-anchor onto `dog`, never jump onto the 1st `cat`.
  const replacedSecond = "alpha cat\n\nbeta dog";
  const movedToDog = resolveLiveCommentAnchorRange({ body: replacedSecond, quote: "cat", range: secondCat, previousBody: base });
  assert.ok(movedToDog, "replacing the 2nd duplicate should stay anchored on its replacement");
  assert.equal(replacedSecond.slice(movedToDog.start, movedToDog.end), "dog");

  // Deleting the 1st `cat` shifts the 2nd `cat` cleanly without losing it.
  const deletedFirst = "alpha \n\nbeta cat";
  const shiftedSecond = resolveLiveCommentAnchorRange({ body: deletedFirst, quote: "cat", range: secondCat, previousBody: base });
  assert.deepEqual(shiftedSecond, { start: deletedFirst.indexOf("cat"), end: deletedFirst.indexOf("cat") + 3 });

  // Tracked lifecycle: initial -> delete 2nd -> unrelated edit (must stay detached, not resurrect onto 1st) -> undo (restores 2nd).
  const tracker = new Map();
  assert.deepEqual(advanceTrackedCommentAnchorRange(tracker, { id: "c-dup", body: base, quote: "cat", range: secondCat }), secondCat);
  assert.equal(advanceTrackedCommentAnchorRange(tracker, { id: "c-dup", body: deletedSecond, quote: "cat", range: secondCat }), null);
  assert.equal(
    advanceTrackedCommentAnchorRange(tracker, { id: "c-dup", body: "alpha cat\n\ngamma", quote: "cat", range: secondCat }),
    null,
    "subsequent unrelated edits must not resurrect a deleted anchor onto another duplicate",
  );
  assert.deepEqual(
    advanceTrackedCommentAnchorRange(tracker, { id: "c-dup", body: base, quote: "cat", range: secondCat }),
    secondCat,
    "undo restoring the exact original range re-anchors cleanly",
  );
});
