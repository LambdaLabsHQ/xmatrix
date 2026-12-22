import assert from "node:assert/strict";
import { test } from "node:test";
import { forAll, WEIRD_VALUES } from "./pbt.mjs";
import * as P from "../dist/index.js";
import * as PD from "../dist/page-document.js";

test("page-markdown structural, merge, diff, media/file, and GitHub ref properties (seeded PBT)", () => {
  forAll(201, 60, (r) => r.array(1, 5, (_, idx) => ({
    depth: r.int(1, 3),
    title: `${r.word()} ${r.word()} ${idx}`,
    body: r.array(1, 3, () => r.sentence(2, 6)).join("\n\n"),
  })), (sections) => {
    const md = sections.map((s) => `${"#".repeat(s.depth)} ${s.title}\n\n${s.body}`).join("\n\n");
    const blocks = P.pageBlocks(md);
    assert.equal(blocks.length, sections.length);
    assert.equal(P.pageOutline(md).length, blocks.length);
    for (const b of blocks) {
      assert.ok(P.pageSection(md, b.id));
      assert.equal(P.pageBlockAt(md, b.start), b.id);
    }
    const target = blocks[0];
    const replaced = P.replacePageSection(md, target.id, `# ${target.title}\n\nUpdated body.`);
    assert.ok(replaced && replaced.includes("Updated body."));
    assert.ok(P.pageChangedBlocks(md, replaced).includes(target.id));
    assert.ok(P.pageLineDiff(md, replaced).some((p) => p.kind === "added"));
    assert.ok(P.pageEditGlimpses(md, replaced).length > 0);
    assert.ok(P.pageChangeGist(md, replaced).gist !== null);
  });

  forAll(202, 80, (r) => {
    const baseLines = r.array(3, 6, () => r.sentence(3, 6));
    const ours = [...baseLines];
    const theirs = [...baseLines];
    ours[0] = `${ours[0]} ${r.word()}`;
    theirs[theirs.length - 1] = `${theirs[theirs.length - 1]} ${r.word()}`;
    return { base: baseLines.join("\n"), ours: ours.join("\n"), theirs: theirs.join("\n") };
  }, ({ base, ours, theirs }) => {
    assert.deepEqual(P.mergePageText(base, base, theirs), { ok: true, text: theirs });
    assert.deepEqual(P.mergePageText(base, ours, base), { ok: true, text: ours });
    assert.equal(P.mergePageText(base, ours, theirs).ok, true);
    assert.equal(P.mergePageWords(base, ours, theirs, "ours").ok, true);
    assert.ok(!P.mergePageConverging(base, ours, theirs, "ours").text.includes("<<<<<<<"));
  });

  assert.equal(P.mergePageWords("hello world", "hello brave world", "hello brave new world").ok, true);
  assert.equal(P.mergePageWords("alpha", "beta", "gamma").ok, false);
  assert.equal(P.mergePageConverging("```ts\na\n```", "```ts\nb\n```", "```ts\nc\n```", "ours").overlaps > 0, true);

  assert.equal(P.pageTitleLine("note\n# Hello World\nbody")?.title, "Hello World");
  assert.equal(P.sanitizePageTitle("![img.png](xmatrix:page-media/abc)  Title "), "Title");
  assert.equal(P.resolvePageBlockIdForHash("# Intro\n\n## Alpha\n\n## Alpha\n", "#section:alpha~2"), "alpha-1");
  const hash = "a".repeat(64);
  for (const [refFn, parseFn, refsFn, mime, name] of [
    [P.pageMediaReference, P.parsePageMedia, P.pageMediaReferences, "image/png", ""],
    [P.channelMediaReference, P.parseChannelMedia, P.channelMediaReferences, "video/mp4", ""],
    [(h, m) => P.pageFileReference(h, m, "doc.pdf"), P.parsePageFile, P.pageFileReferences, "application/pdf", "doc.pdf"],
    [(h, m) => P.channelFileReference(h, m, "data.json"), P.parseChannelFile, P.channelFileReferences, "application/json", "data.json"],
  ]) {
    const uri = refFn(hash, mime, name);
    assert.ok(uri);
    assert.equal(parseFn(uri)?.contentHash, hash);
    assert.deepEqual(refsFn(`see ![x](${uri})`), [parseFn(uri).file]);
  }
  const ghRef = { repository: "acme/app", path: "src/index.ts", ref: "main" };
  const ghHref = P.gitHubFileReferenceHref(ghRef);
  assert.deepEqual(P.parseGitHubFileReference(ghHref), ghRef);
  assert.deepEqual(P.gitHubFileReferenceFrom(P.gitHubFileUrl(ghRef)), ghRef);
  assert.deepEqual(P.gitHubFileReferences(`See [file](${ghHref})`), [ghHref]);

  const pid = "11111111-2222-4333-a444-555555555555";
  assert.deepEqual(P.pageReferencesIn(`Read ${P.pageReferenceToken(pid, "intro")}`), [pid]);
  assert.equal(P.pageReferenceSpans(`Check page:${pid}#intro (r3)`)[0]?.revision, 3);
  const bigBase = Array.from({ length: 40 }, (_, i) => `Line ${i}: ${"x".repeat(60)}`).join("\n");
  assert.equal(P.isDuplicatedFullPageCorruption(bigBase, `${bigBase}\n${bigBase}`), true);
  assert.equal(P.isDuplicatedFullPageCorruption(bigBase, bigBase), false);
});

test("page-document canonical markdown idempotence, diff, hunks, blame, passages (seeded PBT)", async () => {
  forAll(203, 70, (r) => r.markdown(), (md) => {
    const c1 = PD.canonicalPageMarkdown(md);
    const c2 = PD.canonicalPageMarkdown(c1);
    assert.equal(c2, c1);
    const doc = PD.markdownToPageDoc(c1);
    assert.equal(PD.pageDocToMarkdown(doc), c1);
    const { doc: srcDoc, sources, ends } = PD.markdownToPageDocSources(c1);
    assert.equal(srcDoc.eq(doc), true);
    assert.equal(sources.length, ends.length);
  });

  const richDocs = [
    "# Title\n\n- [x] Done\n- [ ] Todo\n\n| A | B |\n| :--- | ---: |\n| **bold** | `code` |\n",
    "1. First\n   - nested\n2. Second\n\n> Quote with [link](https://example.com \"t\") and ![alt](https://example.com/a.png)\n",
    "Inline $x^2 + y^2 = z^2$ and display:\n\n$$\n\\frac{a}{b}\n$$\n",
    "Escapes: \\*not italic\\* and `\\*literal\\*` and <span>html</span>\n",
  ];
  for (const md of richDocs) {
    const c1 = PD.canonicalPageMarkdown(md);
    assert.equal(PD.canonicalPageMarkdown(c1), c1);
  }

  const beforeMd = "# Spec\n\nAlpha beta gamma.\n\n- item one\n- item two\n\n## Details\n\nOriginal paragraph text here.\n";
  const afterMd = "# Spec\n\nAlpha delta gamma.\n\n- item one\n- item two updated\n- item three\n\n## Details\n\nCompletely rewritten details with new structure and wording.\n";
  const beforeDoc = PD.markdownToPageDoc(beforeMd);
  const afterDoc = PD.markdownToPageDoc(afterMd);
  assert.ok(PD.pageDocBlocks(afterDoc).length >= 2);
  assert.equal(PD.pageDocBlockAt(afterDoc, 1), "spec");
  assert.ok(PD.pageDocChanges(beforeDoc, afterDoc).length > 0);
  assert.ok(PD.pageDocHunks(beforeDoc, afterDoc).length > 0);
  assert.ok(PD.pageDocDiff(beforeDoc, afterDoc).sections.length >= 1);
  const jsonDiff = P.pageJsonDiff(P.markdownToPageJson(beforeMd), P.markdownToPageJson(afterMd));
  assert.ok(jsonDiff.sections.length >= 1);
  assert.ok(P.pageDiffNodePlainText(jsonDiff.doc).includes("Alpha"));
  assert.ok(P.pageRichDiffBlocks(beforeMd, afterMd).length >= 2);

  const known = new Int32Array(beforeDoc.content.size + 1).fill(1);
  assert.equal(PD.carryPageDocKnown(beforeDoc, known, afterDoc).length, afterDoc.content.size + 1);
  assert.equal((await PD.pageChangedDocBlocksAsync(beforeMd, afterMd, async (m) => PD.canonicalPageMarkdown(m))).length >= 1, true);

  const blame0 = PD.pageBlameFirst(beforeMd, 1);
  const blame1 = PD.pageBlameStep(beforeMd, blame0, afterMd, 2);
  assert.ok(PD.pageBlameRuns(blame1).length >= 2);
  assert.ok(PD.pageBlameOrigins(blame1, afterMd.length).length === afterMd.length);

  const withEmpty = PD.pageSchema.topNodeType.create(null, [
    PD.pageSchema.nodes.paragraph.create(null, PD.pageSchema.text("One")),
    PD.pageSchema.nodes.paragraph.create(),
  ]);
  assert.equal(PD.preserveLiveEmptyParagraphs(withEmpty, PD.markdownToPageDoc("One")).childCount, 2);

  const srcBefore = PD.markdownToPageDocSources(beforeMd);
  const passage = PD.passageOfSourceRange(srcBefore, { start: 8, end: 18 });
  assert.ok(passage);
  assert.ok(PD.sourceRangeOfPassage(srcBefore, passage.from, passage.to));
  assert.ok(await PD.passageBasis(srcBefore.doc));
  assert.ok(P.extractParagraphExcerptAtOffset(beforeMd, 10));
});

test("markdown-math, page-blockizer, page-co-writing, page-schedules, and pages norn blocks (seeded PBT)", () => {
  forAll(204, 50, (r) => `${r.pick(["x", "a", "\\alpha", "\\sum_{i=1}^n"])} + ${r.int(1, 99)}`, (expr) => {
    const treeInline = P.parseMarkdown(`Value is $${expr}$`);
    assert.ok(treeInline.children.length >= 1);
    assert.equal(P.parseMathMarkdownSource(`$${expr}$`, false)?.tex, expr);
    assert.equal(P.parseMathMarkdownSource(`$$\n${expr}\n$$`, true)?.displayMode, true);
  });
  assert.equal(JSON.stringify(P.parseMarkdown("Costs $5 to $10 today.")).includes("inlineMath"), false);
  assert.equal(P.parseMarkdown("$$\na + b\n$$\n").children[0]?.type, "math");
  assert.equal(P.parseMathMarkdownSource("<span>raw</span>", false), null);
  assert.equal(P.parseMathMarkdownSource("$$$bad$$$", true), null);

  assert.equal(P.nornRunBlock("norn 1 run daily")?.name, "daily");
  assert.equal(P.nornRunBlock("norn run")?.name, "main");
  assert.ok(P.nornRunBlock("norn 99 run daily")?.problem);
  assert.equal(P.nornLibBlock("norn 1 lib Review")?.name, "Review");
  assert.equal(P.nornFactsBlock("norn 1 facts Products.Site")?.typeName, "Products.Site");
  assert.deepEqual(P.parseNornMessageProgramId(P.nornMessageProgramId("m1", 2)), { messageId: "m1", blockIndex: 2 });
  assert.deepEqual(P.parseNornMessageProgramId(P.nornMessageProgramId("m1", 0)), { messageId: "m1", blockIndex: 0 });
  assert.ok(P.pageAuthorColor({ kind: "user", id: "u1" }).startsWith("#"));
  assert.ok(P.pageBriefingWindow(Date.parse("2026-06-01T12:30:00Z"), "week").from < P.pageBriefingWindow(Date.parse("2026-06-01T12:30:00Z"), "week").to);

  const mdSample = "# Intro\n\nPara 1\n\n## Section\n\n- a\n- b\n\n```norn 1 run job\nreturn 1\n```\n";
  const blocks = P.splitPageMarkdownToBlocks(mdSample);
  assert.ok(blocks.length >= 2);
  assert.ok(P.reassemblePageMarkdownFromBlocks(blocks).includes("# Intro"));
  assert.ok(P.measurePageWriteBudget(mdSample, `${mdSample}\nMore prose here.`).afterPageChars > 0);
  assert.deepEqual(P.listPageNornRunNames(mdSample), ["job"]);
  assert.equal(P.removePageNornRunBlocks(mdSample, new Set(["job"])).includes("norn 1 run"), false);

  const cw = P.parsePageCoWriteReply({ type: "write", turn: 1, markdown: "# Updated" });
  assert.equal(cw?.type, "write");
  const scheds = P.pageSchedules("- [ ] review metrics 🔁 every day at 09:00 UTC\n- [ ] ship 🔁 every monday at 10:00 UTC\n");
  assert.equal(scheds.length, 2);
});

test("channel-document, address, inline-comments, history-fold, load-plan, message-position, preview, fresh-ink (seeded PBT)", () => {
  const docMd = "# Overview\n\nFirst para\n\n## Details\n\nMore text\n\n## Details\n\nSecond\n";
  const outline = P.extractChannelDocumentOutline(docMd);
  assert.equal(outline.length, 3);
  const hash = P.formatChannelDocumentHash({ kind: "section", slug: "details", occurrence: 2 });
  const parsedHash = P.parseChannelDocumentHash(hash);
  assert.equal(parsedHash?.kind, "section");
  assert.equal(P.resolveChannelSectionAddress(outline, parsedHash)?.title, "Details");
  assert.equal(P.parseChannelDocumentHash("#doc:msg-1")?.kind, "block");
  assert.equal(P.parseChannelDocumentHash("#section:intro")?.kind, "section");

  assert.ok(P.parseChannelDocumentPatchRequest({ mode: "patch", expectedEntityVersion: 1, oldText: "Hello", newText: "Updated" }));
  assert.ok(P.parseChannelDocumentPatchRequest({ mode: "append", expectedEntityVersion: 1, text: "More" }));
  assert.ok(P.parseChannelDocumentCursorRequest({ quote: "Hello", verb: "reading" }));
  assert.ok(P.parseChannelDocumentCursorRequest({ docOffset: 0, docEnd: 5, verb: "writing" }));
  assert.ok(P.parseDocumentWindowToken({ contentRevision: 1, firstBlockId: "m1", lastBlockId: "m5", totalChars: 120 }));

  const commentReq = P.parseChannelInlineCommentCreateRequest({
    targetMessageId: "m1", quote: "Hello", body: "Nice wording",
  });
  assert.equal(commentReq?.quote, "Hello");
  const formattedComment = P.formatInlineCommentBlock({ targetMessageId: "m1", quote: "Hello", status: "open", content: "Nice wording" });
  assert.equal(P.parseInlineCommentBlock(formattedComment)?.targetMessageId, "m1");
  const reanchored = P.locateQuoteRangeForReanchor("Say Hello World", "Hello", 0);
  assert.deepEqual(reanchored, { start: 4, end: 9 });
  const span = P.reanchorCommentSpan({ previousBody: "Hello World", nextBody: "Say Hello World", range: { start: 0, end: 5 }, quote: "Hello" });
  assert.equal(span.status, "preserved");

  const foldMsgs = [
    { messageId: "m1", body: "Intro prose", from: { kind: "user", identityId: "u1" } },
    { messageId: "m2", body: "@github:read_issue:acme/app#1", from: { kind: "agent", identityId: "a1", instanceId: "i1" }, metadata: { xmatrixConnectorResultVisibility: "public" } },
    { messageId: "m3", body: "Done!", from: { kind: "agent", identityId: "a1", instanceId: "i1" } },
  ];
  assert.ok(P.selectFoldAwareHistoryWindow(foldMsgs, { targetVisibleBlocks: 2 }).messages.length >= 2);
  assert.ok(Array.isArray(P.visibleOwnedPrivateConnectorResultIds(foldMsgs, "u1")));

  for (const plan of ["switch_hit", "switch_miss_network", "startup_warm_list", "startup_warm_visible", "hub_channel_open"]) {
    const bound = P.evaluateChannelLoadPlanDag(plan, { workload: { startupSnapshot: "complete", preload: { state: "ready" } } });
    assert.ok(bound.upperUs >= bound.lowerUs);
  }
  assert.equal(P.verifyChannelLoadPlanBudget("switch_hit", "switchP95").verdict, "verified");
  assert.equal(P.verifyOpenBundleBatchRowCap(), true);
  assert.ok(P.evaluateHubOpenObservedDag({ totalWallMs: 80, historyWallMs: 20, memoryContextWallMs: 10, editsAndPagesWallMs: 15, launchesWallMs: 10, privateResultsWallMs: 5 }).modeledWallMs > 0);

  forAll(205, 80, (r) => r.int(2, 12), (n) => {
    const keys = [];
    for (let i = 0; i < n; i += 1) keys.push(P.defaultMessagePosition(i + 1));
    for (let i = 1; i < keys.length; i += 1) {
      assert.ok(keys[i - 1] < keys[i]);
      const mid = P.messagePositionBetween(keys[i - 1], keys[i]);
      assert.equal(mid.saturated, false);
      assert.ok(keys[i - 1] < mid.position && mid.position < keys[i]);
    }
  });

  forAll(206, 60, (r) => r.markdown(), (md) => {
    const preview = P.compactMessageBodyPreview(md);
    assert.ok(preview.length <= 240);
    assert.ok(Array.isArray(P.inlinePreviewSegments(preview)));
    assert.equal(typeof P.plainPreviewText(md), "string");
    assert.equal(typeof P.deriveDefaultBlockFoldSummary(md), "string");
  });
  assert.ok(P.blockFoldOf({ [P.BLOCK_FOLD_METADATA_KEY]: { defaultCollapsed: true, kind: "source", summary: "Summary" } }));

  forAll(207, 80, (r) => {
    const mk = () => ({
      seenAt: r.chance(0.7, () => r.iso()),
      readAt: r.chance(0.7, () => r.iso()),
      seenBlocks: Object.fromEntries(r.array(0, 3, () => [r.id("b"), r.iso()])),
    });
    return [mk(), mk(), mk()];
  }, ([a, b, c]) => {
    assert.equal(P.sameChannelFreshInkReadState(P.mergeChannelFreshInkReadState(a, b), P.mergeChannelFreshInkReadState(b, a)), true);
    assert.equal(P.sameChannelFreshInkReadState(P.mergeChannelFreshInkReadState(a, a), a), true);
    assert.equal(
      P.sameChannelFreshInkReadState(
        P.mergeChannelFreshInkReadState(P.mergeChannelFreshInkReadState(a, b), c),
        P.mergeChannelFreshInkReadState(a, P.mergeChannelFreshInkReadState(b, c)),
      ),
      true,
    );
  });
  for (const w of WEIRD_VALUES) {
    assert.equal(P.normalizeChannelFreshInkReadState(w), undefined);
  }
});

test("channel-document requests, inline-comment flows, page-co-writing parser, document-passage, and rich diff/fold branches", async () => {
  // channel-document parsers
  assert.ok(P.parseUnifiedDocumentRef({ kind: "flow", channelId: "c1" }));
  assert.ok(P.parseUnifiedDocumentRef({ kind: "page", spaceId: "s1", pageId: "p1", sectionSlug: "intro" }));
  assert.equal(P.parseUnifiedDocumentRef({ kind: "bad", id: "x" }), undefined);
  assert.ok(P.parseDocumentEndpoint({ blockId: "m1", charOffset: 3 }));
  assert.ok(P.parseDocumentEndpoint({ docOffset: 10, affinity: "after" }));
  assert.ok(P.parseDirectedDocumentRange({
    anchor: { blockId: "m1", charOffset: 0 },
    focus: { blockId: "m1", charOffset: 5 },
    quote: "Hello",
  }));
  assert.ok(P.parseChannelDocumentPatchRequest({ mode: "insert_after", expectedEntityVersion: 1, anchorText: "Hello", text: " World", contextBefore: "Say ", contextAfter: "!" }));
  assert.ok(P.parseChannelDocumentPatchRequest({
    mode: "replace_range", expectedEntityVersion: 2, text: "Hi",
    range: { anchor: { blockId: "m1", charOffset: 0 }, focus: { blockId: "m1", charOffset: 5 } },
  }));
  assert.equal(P.parseChannelDocumentPatchRequest({ mode: "invalid", expectedEntityVersion: 1 }), undefined);
  assert.ok(P.parseCrossSourceCommentSpan({
    source: { kind: "flow", channelId: "c1" }, expectedRevision: 1,
    startBlockId: "m1", startCharOffset: 0, endBlockId: "m2", endCharOffset: 4, quote: "Hello",
  }));
  assert.ok(P.parseChannelDocumentCommentPayload({
    charStart: 0, charEnd: 5, quote: "Hello", body: "Note", authorLabel: "Ada",
    createdAt: "2026-01-01T00:00:00Z", status: "open",
  }));
  assert.ok(P.parseChannelDocumentCommentCreateRequest({
    charStart: 0, charEnd: 5, quote: "Hello", body: "Note", chunkId: "m1", expectedEntityVersion: 1,
  }));
  assert.ok(P.parseChannelDocumentCommentUpdateRequest({ action: "resolve" }));
  assert.ok(P.parseChannelDocumentCommentUpdateRequest({ action: "reopen" }));
  const txSpan = { source: { kind: "flow", channelId: "c1" }, expectedRevision: 1, from: 0, to: 3, expectedText: "Old" };
  assert.ok(P.parseDocumentTransactionRequest({ opId: "op1", insertText: "Hi", spans: [txSpan] }));
  assert.ok(P.parseDocumentTransactionUndoRequest({
    opId: "op2",
    undo: { transactionGroupId: "tx1", inverseSpans: [{ ...txSpan, restoreText: "Old" }] },
  }));
  const fenceState = { activeFenceChar: null, activeFenceLen: 0 };
  assert.equal(P.scanMarkdownHeadingLine("## **Bold** `code` Title", fenceState)?.title, "**Bold** `code` Title");
  assert.equal(P.plainOutlineHeadingText("[Link](https://a.test) *em*"), "Link em");
  assert.equal(P.isOutlineEligibleChannelBody("# Heading\nBody", {}), true);
  assert.equal(P.isOutlineEligibleChannelBody("```comment\ntarget: m1\n```\nhi", {}), false);

  // channel-inline-comment full flows
  const commentMd = P.formatInlineCommentBlock({ targetMessageId: "m1", quote: "Alpha", range: { start: 0, end: 5 }, status: "open", content: "Check this" });
  const resolving = P.withInlineCommentStatus(commentMd, "resolving");
  assert.equal(P.parseInlineCommentBlock(resolving)?.status, "resolving");
  const resolved = P.withInlineCommentStatus(resolving, "resolved");
  assert.equal(P.parseInlineCommentBlock(resolved)?.status, "resolved");
  const reanchored = P.withInlineCommentAnchor(commentMd, { quote: "Beta", range: { start: 10, end: 14 } });
  assert.equal(P.parseInlineCommentBlock(reanchored)?.quote, "Beta");
  assert.ok(P.compareInlineCommentReplyEntries({ createdAt: "2026-01-01T00:00:00Z", id: "a" }, { createdAt: "2026-01-01T00:00:01Z", id: "b" }) < 0);
  assert.ok(P.parseChannelInlineCommentReplyRequest({ body: "Fixed it" }));
  assert.ok(P.parseChannelInlineCommentUpdateRequest({ body: "Edited", status: "open" }));
  const resolver = P.selectCommentResolverAgent({
    instances: [{ id: "i1", label: "codex", status: "online" }, { id: "i2", label: "claude", status: "online" }],
    threadMessages: [{ from: { kind: "agent", identityId: "claude", instanceId: "i2" } }],
  });
  assert.equal(typeof resolver, "string");
  assert.ok(P.selectPageDiscussionResolver({ instances: [{ id: "i1", label: "codex", status: "online" }] }));
  assert.ok(P.formatChannelCommentResolveMessage({ targetMessageId: "m1", commentMessageId: "cm1", resolverAgentName: "codex", quote: "Alpha" }).includes("Alpha"));
  assert.ok(P.formatPageCommentResolveMessage({ pageId: "11111111-2222-4333-a444-555555555555", commentId: "c1", body: "Fix wording", resolverAgentName: "codex", quote: "Alpha", replies: [{ authorLabel: "Ada", body: "Yes" }] }).includes("Alpha"));
  assert.ok(P.formatPageDiscussionResolveMessage({ pageId: "11111111-2222-4333-a444-555555555555", linkId: "l1", resolverAgentName: "codex", quote: "Alpha" }).includes("Alpha"));
  assert.equal(P.classifyCrystallizeTarget("").mode, "auto_delegate");
  assert.equal(P.classifyCrystallizeTarget("self").mode, "self_crystallize");
  assert.equal(P.classifyCrystallizeTarget("@codex").mode, "explicit_target");
  assert.ok(P.parseChannelInlineCommentCrystallizeRequest({ to: "@codex", summary: "Save" }));
  assert.ok(P.parsePageCommentCrystallizeRequest({ to: "self", summary: "Merge" }));
  assert.ok(P.parsePageDiscussionCrystallizeRequest({ to: "@codex", summary: "Merge" }));
  assert.equal(P.reanchorCommentSpan({ previousBody: "Alpha beta", nextBody: "Completely different", range: { start: 0, end: 5 }, quote: "Alpha" }).status, "updated");
  assert.equal(P.reanchorCommentSpan({ previousBody: "Alpha beta", nextBody: "", range: { start: 0, end: 5 }, quote: "Alpha" }).status, "deleted");

  // page-co-writing streaming parser & replies
  const parser = new P.PageCoWriteParser();
  const ev1 = parser.push("⟦write⟧\n# Title\n");
  const ev2 = parser.push("Hello world\n⟦/write⟧\n⟦pass⟧\n");
  assert.ok([...ev1, ...ev2].length >= 1);
  for (const r of [
    { type: "write", turn: 1, atOnce: true },
    { type: "started", turn: 1 },
    { type: "delta", turn: 1, text: "abc", paced: { at: 0 } },
    { type: "done", turn: 1 },
    { type: "failed", turn: 1, reason: "boom" },
  ]) {
    assert.ok(P.parsePageCoWriteReply(r));
  }
  assert.equal(P.parsePageCoWriteReply({ type: "write", turn: "bad" }), null);

  // document-passage transform & editorOperationTransform
  const docA = PD.markdownToPageDocSources("# Title\n\nAlpha beta gamma.\n\nSecond paragraph here.\n");
  const docB = PD.markdownToPageDocSources("# Title\n\nPrefix Alpha beta gamma.\n\nSecond paragraph updated.\n");
  const xform = PD.documentPassageTransform(docA, docB);
  const moved = xform({ start: 9, end: 14 });
  assert.ok(moved);
  assert.equal(xform({ start: 9, end: 14 }, { kind: "detached" }), null);
  const edOp = PD.editorOperationTransform(docA, docB, [{ from: 7, to: 7, insert: "Prefix " }]);
  assert.ok(edOp === undefined || typeof edOp === "function");

  // rich page-markdown + page-json-diff + markdown-math + message-preview + channel-history-fold branches
  const richBefore = "# Guide\n\nIntro with **bold**, *em*, `code`, [link](https://a.test), and $a+b$.\n\n## Table\n\n| K | V |\n| --- | --- |\n| x | 1 |\n| y | 2 |\n\n## Steps\n\n1. First\n2. Second\n\n> Quote line\n\n```ts\nconst n = 1;\n```\n";
  const richAfter = "# Guide\n\nIntro with **bold**, ~~del~~, `code2`, [link](https://b.test), and $a+c$.\n\n## Table\n\n| K | V |\n| --- | --- |\n| x | 10 |\n| z | 3 |\n\n## Steps\n\n1. First\n2. Second updated\n3. Third\n\n> Quote updated\n\n```ts\nconst n = 2;\n```\n\n## Extra\n\nBrand new section.\n";
  const richDiff = P.pageJsonDiff(P.markdownToPageJson(richBefore), P.markdownToPageJson(richAfter));
  assert.ok(richDiff.sections.length >= 3);
  assert.ok(P.pageRichDiffBlocks(richBefore, richAfter).length >= 3);
  assert.ok(P.pageEditGlimpses(richBefore, richAfter).length >= 1);
  assert.ok(P.pageLineDiff(richBefore, richAfter).some((l) => l.kind === "removed"));
  assert.ok(P.parseMarkdown("> $$\n> x + y\n> $$\n\n- item with $\\alpha$ and \\$5\n").children.length >= 1);

  for (const body of [
    richBefore,
    "```norn 1 run job\nask @ada \"ok?\"\n```",
    "> Quoted\n\n— [Spec](page:11111111-2222-4333-a444-555555555555#intro)\n\nActual reply text",
    "Long text ".repeat(60),
    "![img](xmatrix:channel-media/abc.png) [file.pdf](xmatrix:channel-file/def.pdf)",
  ]) {
    assert.equal(typeof P.compactMessageBodyPreview(body), "string");
    assert.ok(Array.isArray(P.inlinePreviewSegments(body)));
    assert.equal(typeof P.plainPreviewText(body), "string");
  }

  // channel-history-fold trace turns & foldable row classification
  const traceRows = [
    { messageId: "m1", sequence: 1, body: "Prompt", from: { kind: "user", identityId: "u1" }, metadata: {} },
    { messageId: "m2", sequence: 2, body: "Working", from: { kind: "agent", identityId: "a1", instanceId: "i1" }, metadata: { xmatrixProvenance: P.CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: { kind: "work", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:03Z", steps: [{ tool: "bash", detail: "ls", at: "2026-01-01T00:00:01Z" }], evaluationId: "ev1", turnId: "t1" } } },
    { messageId: "m3", sequence: 3, body: "Result", from: { kind: "agent", identityId: "a1", instanceId: "i1" }, metadata: { xmatrixFold: { defaultCollapsed: true, kind: "source", summary: "Feed" } } },
    { messageId: "m4", sequence: 4, body: "Private", from: { kind: "app", identityId: "app:github" }, metadata: { xmatrixPrivateConnectorResultOwner: "u1" } },
  ];
  for (const row of traceRows) P.classifyFoldableHistoryRow(row);
  assert.ok(P.foldBlockEvaluationTraceTurns([{ durationMs: 3000, steps: [{ tool: "bash", detail: "ls", diff: "+added\n-removed\n" }] }]));
  assert.ok(P.selectFoldAwareHistoryWindow(traceRows, { targetVisibleBlocks: 1 }).messages.length >= 1);
  assert.deepEqual(P.visibleOwnedPrivateConnectorResultIds(traceRows, "u1"), ["m4"]);

  // page-position seeded PBT, markdown CJK autolinks, message-references, block-revision-command
  forAll(208, 60, (r) => r.int(2, 10), (count) => {
    const keys = P.allocateBalancedPagePositions(count);
    assert.equal(keys.length, count);
    for (let i = 1; i < keys.length; i += 1) {
      assert.ok(keys[i - 1] < keys[i]);
      const mid = P.pagePositionBetween(keys[i - 1], keys[i]);
      assert.ok(keys[i - 1] < mid && mid < keys[i]);
    }
    assert.ok(P.pagePositionBetween(null, keys[0]) < keys[0]);
    assert.ok(P.pagePositionBetween(keys.at(-1), null) > keys.at(-1));
  });
  assert.throws(() => P.pagePositionBetween("z", "a"), P.PagePositionError);

  const cjkMd = P.parseMarkdown("看这个https://example.com/a中文后面继续");
  assert.ok(cjkMd.children.length >= 1);

  const cid = "11111111-2222-4333-a444-555555555555";
  const chTok = P.channelReferenceToken(cid);
  const reqTok = P.requestReferenceToken("r12345678");
  const refText = `Check ${chTok} and ${reqTok}`;
  assert.equal(P.channelReferenceSpans(refText).length, 1);
  assert.equal(P.requestReferenceSpans(refText).length, 1);
  assert.equal(P.messageReferenceSpans(refText).length, 2);
  assert.ok(P.loneMessageReference(chTok));
  assert.equal(P.loneMessageReference(refText), null);
  assert.ok(P.messageReferenceLabels(refText, { channel: () => "Release", request: () => "Approval" }).includes("Release"));

  assert.ok(P.parseBlockRevisionCommand("@revise:m1 clarify intro") || P.parseBlockRevisionCommand("plain") === undefined);
});
