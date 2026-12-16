const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  editableMarkdownOf,
  proseMirrorPosOfMarkdownOffset,
} = require("./live-block-editor-helpers.ts");
const { liveBlockCommandState } = require("./live-block-command-state.ts");
const {
  buildMentionReadMessageScope,
  buildMessageInteractionRecords,
} = require("./mention-invocation-scope.ts");
const {
  adjacentInvocationSpanForDelete,
  collectLiveBlockInvocationSegments,
  computeInvocationSpanRemovalRange,
  computeLiveBlockInvocationSpans,
  invocationSpanTargetSummary,
  liveBlockInvocationSpanSignature,
  removeDeclarationFromMarkdown,
  selectionEntersInvocationSpan,
  stepIntoInvocationSpan,
} = require("./live-block-invocation-spans.ts");

function makeLaunch(overrides = {}) {
  return {
    launchId: "launch:1",
    runId: "run:1",
    channelId: "ch:1",
    sourceMessageId: "msg:1",
    sourceMention: "@antigravity",
    targetName: "antigravity",
    state: "dispatched",
    attempt: 0,
    retryable: false,
    createdAt: "2026-12-10T19:40:00.000Z",
    updatedAt: "2026-12-10T19:40:01.000Z",
    activity: {
      runStatus: "starting",
      phase: "spawning",
      updatedAt: "2026-12-10T19:40:01.000Z",
      hostName: "build-box",
    },
    ...overrides,
  };
}

test("the editor preserves only the literal launch and its receipt when Markdown entities decode", () => {
  const rawBody = "😀 @clau&#100;e\n\n**@claude**？\n\n@claude&#63;\n\n&amp; @claude review";
  const text = editableMarkdownOf(markdownToPageDoc(rawBody));
  const launch = makeLaunch({ sourceMention: "@claude", targetName: "claude" });
  const scope = buildMentionReadMessageScope({ rawBody, displayBody: text, launches: [launch] });
  const spans = collectLiveBlockInvocationSegments(text, scope);
  assert.deepEqual(spans.map(({ start, segment }) => [start, segment.text, segment.launch?.launchId]), [
    [text.lastIndexOf("@claude"), "@claude", launch.launchId],
  ]);
});

test("unlanded @agent stays editable dashed command; landed @agent renders live invocation span even with caret at span.to", () => {
  const md = "帮我查一下 @antigravity";
  const doc = markdownToPageDoc(md);
  const text = editableMarkdownOf(doc);
  const posOf = (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text);

  // Before Enter: landed="" -> @antigravity is still in commands.inline (unlanded)
  const unlandedCmds = liveBlockCommandState("", text);
  assert.equal(unlandedCmds.inline.length, 1);
  const beforeScope = buildMentionReadMessageScope({
    displayBody: text,
    localLandedAt: "2026-12-10T19:40:00.000Z",
  });
  const beforeSpans = computeLiveBlockInvocationSpans({
    doc,
    text,
    posOf,
    scope: beforeScope,
    editingCommands: unlandedCmds.inline,
    selection: { from: posOf(text.length), to: posOf(text.length) },
    editable: true,
  });
  assert.equal(beforeSpans.length, 0, "unlanded command must keep editing outline instead of mounting invocation chip");

  // After Enter: landed=text -> commands.inline is empty; caret still rests at span.to!
  const landedCmds = liveBlockCommandState(text, text);
  assert.equal(landedCmds.inline.length, 0);
  const caretAtEnd = posOf(text.length);
  const afterSpans = computeLiveBlockInvocationSpans({
    doc,
    text,
    posOf,
    scope: beforeScope,
    editingCommands: landedCmds.inline,
    selection: { from: caretAtEnd, to: caretAtEnd },
    editable: true,
  });
  assert.equal(afterSpans.length, 1, "landed @agent must show invocation status immediately with caret at right edge");
  assert.equal(afterSpans[0].segment.presentationRef, "launch.v1");
  assert.equal(afterSpans[0].segment.text, "@antigravity");
  assert.equal(afterSpans[0].to, caretAtEnd);

  // ArrowLeft into (from, to) reveals raw text for editing
  const insidePos = afterSpans[0].to - 1;
  assert.equal(selectionEntersInvocationSpan({ from: insidePos, to: insidePos }, afterSpans[0].from, afterSpans[0].to), true);
  const insideSpans = computeLiveBlockInvocationSpans({
    doc,
    text,
    posOf,
    scope: beforeScope,
    editingCommands: landedCmds.inline,
    selection: { from: insidePos, to: insidePos },
    editable: true,
  });
  assert.equal(insideSpans.length, 0, "stepping caret strictly inside @agent reveals editable raw text");

  // Caret on left edge `from` keeps chip visible; stepIntoInvocationSpan steps 1 char inside on ArrowLeft/ArrowRight
  assert.equal(selectionEntersInvocationSpan({ from: afterSpans[0].from, to: afterSpans[0].from }, afterSpans[0].from, afterSpans[0].to), false);
  assert.equal(stepIntoInvocationSpan(afterSpans, afterSpans[0].to, "left"), afterSpans[0].to - 1);
  assert.equal(stepIntoInvocationSpan(afterSpans, afterSpans[0].from, "right"), afterSpans[0].from + 1);
  assert.equal(stepIntoInvocationSpan(afterSpans, afterSpans[0].from, "left"), null);
  assert.equal(selectionEntersInvocationSpan({ from: 1, to: afterSpans[0].from + 3 }, afterSpans[0].from, afterSpans[0].to), true);
});

test("widget signature stays stable across Starting -> Dispatching -> Spawning -> Connecting -> Started", () => {
  const md = "排查状态同步 @antigravity";
  const doc = markdownToPageDoc(md);
  const text = editableMarkdownOf(doc);
  const posOf = (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text);
  const caretAtEnd = posOf(text.length);

  const pendingScope = buildMentionReadMessageScope({
    displayBody: text,
    localLandedAt: "2026-12-10T19:40:00.000Z",
  });
  const dispatchingScope = buildMentionReadMessageScope({
    displayBody: text,
    sentAt: "2026-12-10T19:40:00.000Z",
    launches: [makeLaunch({ state: "dispatched", activity: { runStatus: "starting", phase: "dispatched", updatedAt: "2026-12-10T19:40:01.000Z" } })],
  });
  const connectingScope = buildMentionReadMessageScope({
    displayBody: text,
    sentAt: "2026-12-10T19:40:00.000Z",
    launches: [makeLaunch({ state: "spawned", activity: { runStatus: "starting", phase: "connecting", updatedAt: "2026-12-10T19:40:02.000Z" } })],
  });
  const startedScope = buildMentionReadMessageScope({
    displayBody: text,
    sentAt: "2026-12-10T19:40:00.000Z",
    launches: [makeLaunch({ state: "spawned", activity: { runStatus: "running", phase: "turn_running", updatedAt: "2026-12-10T19:40:04.000Z" } })],
  });

  const sigs = [pendingScope, dispatchingScope, connectingScope, startedScope].map((scope) => {
    const spans = computeLiveBlockInvocationSpans({
      doc,
      text,
      posOf,
      scope,
      editingCommands: [],
      selection: { from: caretAtEnd, to: caretAtEnd },
      editable: true,
    });
    assert.equal(spans.length, 1);
    return liveBlockInvocationSpanSignature(spans);
  });
  assert.equal(new Set(sigs).size, 1, "widget key/signature must stay identical across live launch state transitions");
});

test("mixed landed + unlanded summons, non-operational code spans, and multi-paragraph offsets", () => {
  const md = "先看 `@ignored` 和第一段 @claude\n\n再加一个 @codex";
  const doc = markdownToPageDoc(md);
  const text = editableMarkdownOf(doc);
  const posOf = (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text);

  // @claude already landed; @codex is newly typed and still editing
  const landed = "先看 `@ignored` 和第一段 @claude\n\n再加一个";
  const cmds = liveBlockCommandState(landed, text);
  assert.equal(cmds.inline.length, 1);
  assert.equal(text.slice(cmds.inline[0].start, cmds.inline[0].end), "@codex");

  const scope = buildMentionReadMessageScope({
    displayBody: text,
    sentAt: "2026-12-10T19:40:00.000Z",
    launches: [makeLaunch({ sourceMention: "@claude", targetName: "claude" })],
  });
  const spans = computeLiveBlockInvocationSpans({
    doc,
    text,
    posOf,
    scope,
    editingCommands: cmds.inline,
    selection: { from: posOf(text.length), to: posOf(text.length) },
    editable: true,
  });
  assert.equal(spans.length, 1);
  assert.equal(spans[0].segment.text, "@claude");
  assert.equal(spans[0].segment.launch?.targetName, "claude");
});

test("buildMentionReadMessageScope preserves editedAt guards while supplying summonSentAt for edited/landed summons", () => {
  const editedScope = buildMentionReadMessageScope({
    displayBody: "先写完文字再加 @antigravity",
    sentAt: "2026-12-10T19:00:00.000Z",
    editedAt: "2026-12-10T19:40:00.000Z",
    stops: [{ stopId: "stop:1" }],
    stopReceiptsLoaded: true,
  });
  assert.equal(editedScope.sentAt, undefined, "edited message keeps legacy sentAt guard for stops/controls");
  assert.equal(editedScope.stops, undefined, "edited message keeps legacy stops guard");
  assert.equal(editedScope.summonSentAt, "2026-12-10T19:40:00.000Z", "edited message supplies summonSentAt from editedAt");

  const localLandedScope = buildMentionReadMessageScope({
    displayBody: "先写完文字再加 @antigravity",
    sentAt: "2026-12-10T19:00:00.000Z",
    editedAt: "2026-12-10T19:35:00.000Z",
    localLandedAt: "2026-12-10T19:40:05.000Z",
  });
  assert.equal(localLandedScope.summonSentAt, "2026-12-10T19:40:05.000Z", "localLandedAt takes precedence for instant Starting feedback");

  const records = buildMessageInteractionRecords(localLandedScope);
  assert.deepEqual(records.launches, []);
});

test("adjacentInvocationSpanForDelete arms Backspace at right edge and Delete at left edge without corrupting hidden text", () => {
  const span = { key: "s1", from: 4, to: 16 };
  assert.equal(adjacentInvocationSpanForDelete([span], 16, "backward"), span);
  assert.equal(adjacentInvocationSpanForDelete([span], 15, "backward"), null);
  assert.equal(adjacentInvocationSpanForDelete([span], 4, "forward"), span);
  assert.equal(adjacentInvocationSpanForDelete([span], 5, "forward"), null);
});

test("computeInvocationSpanRemovalRange and removeDeclarationFromMarkdown clean up standalone lines and inline spacing", () => {
  const multiDoc = markdownToPageDoc("第一段正文\n\n@antigravity:2 machine:build-box");
  const multiText = editableMarkdownOf(multiDoc);
  const start = multiText.indexOf("@antigravity:2");
  const end = multiText.length;
  const from = proseMirrorPosOfMarkdownOffset(multiDoc, start, multiText);
  const to = proseMirrorPosOfMarkdownOffset(multiDoc, end, multiText);
  const range = computeInvocationSpanRemovalRange(multiDoc, from, to);
  const afterRemove = editableMarkdownOf(multiDoc.cut(0, range.from));
  assert.equal(afterRemove, "第一段正文");

  assert.equal(
    removeDeclarationFromMarkdown("第一段正文\n@antigravity:2 machine:build-box", "@antigravity:2 machine:build-box"),
    "第一段正文",
  );
  assert.equal(
    removeDeclarationFromMarkdown("请看 @antigravity:2 machine:build-box 谢谢", "@antigravity:2 machine:build-box"),
    "请看 谢谢",
  );
});

test("invocationSpanTargetSummary distinguishes live instances from failed/rejected declarations", () => {
  const liveSeg = {
    presentationRef: "launch.v1",
    text: "@antigravity:2 machine:build-box",
    boundOrdinal: 2,
    launch: makeLaunch({ targetName: "antigravity", state: "connected" }),
  };
  assert.deepEqual(invocationSpanTargetSummary(liveSeg), { stopsInstance: true, targetLabel: "@antigravity:2" });

  const failedSeg = {
    presentationRef: "launch.v1",
    text: "@antigravity machine:build-box",
    launch: makeLaunch({ targetName: "antigravity", state: "failed" }),
  };
  assert.deepEqual(invocationSpanTargetSummary(failedSeg), { stopsInstance: false, targetLabel: "@antigravity" });
});

test("a declaration follows its own handoff and reborn, keeping the original edit span", () => {
  const original = "@codex machine:build-box model:before";
  const displayBody = `${original}\n\n@antigravity`;
  const launch = makeLaunch({ sourceMention: original, targetName: "codex", instanceId: "ch:1:1" });
  const peer = makeLaunch({ launchId: "peer", instanceId: "ch:1:3", runId: "peer:1" });
  const successor = makeLaunch({ launchId: "successor", runId: "successor:1", sourceMention: undefined,
    handoffSourceInstanceId: launch.instanceId, instanceId: "ch:1:2", createdAt: "2026-12-10T19:40:02.000Z" });
  const reborn = { kind: "reborn", channelId: launch.channelId, sourceMessageId: launch.sourceMessageId,
    sourceMention: "@antigravity:2", sourceInstanceId: successor.instanceId, targetInstanceId: successor.instanceId,
    targetName: "antigravity", sourceName: "antigravity", sourceOrdinal: 2, sourceRunId: successor.runId,
    runId: "successor:2", createdAt: "2026-12-10T19:40:04.000Z", targetModel: "after",
    reborn: { state: "waiting", stopRequired: true } };
  const spans = (continuations) => collectLiveBlockInvocationSegments(displayBody, buildMentionReadMessageScope({
    displayBody, editedAt: launch.createdAt, launches: [successor, peer, launch], continuations,
  }));
  const [first, second] = spans([]);
  assert.equal(first.segment.launch.launchId, successor.launchId);
  assert.equal(first.segment.mention.text, "@antigravity:2");
  assert.equal(second.segment.launch.launchId, peer.launchId);
  const [resumed, other] = spans([reborn]);
  assert.equal(resumed.segment.record.runId, reborn.runId);
  assert.equal(resumed.segment.mention.text, "@antigravity:2 model:after");
  assert.equal(invocationSpanTargetSummary(resumed.segment).targetLabel, "@antigravity:2");
  assert.equal(resumed.segment.text, original);
  assert.equal(resumed.end, original.length);
  assert.equal(other.segment.launch.launchId, peer.launchId);
  assert.equal(spans([{ ...reborn, sourceMessageId: "another" }])[0].segment.launch, successor);
});

test("a declarative reborn owns the whole bound or unbound summon even after another restart", () => {
  const launch = makeLaunch({ instanceId: "ch:1:4" });
  const record = { channelId: launch.channelId, sourceMessageId: launch.sourceMessageId, kind: "reborn",
    sourceName: "antigravity", sourceOrdinal: 4, sourceMention: "@antigravity:4",
    sourceInstanceId: launch.instanceId, targetInstanceId: launch.instanceId, targetName: "antigravity",
    sourceRunId: launch.runId, runId: "run:2", createdAt: "2026-12-10T19:40:02.000Z" };
  const again = { ...record, sourceRunId: record.runId, runId: "run:3", createdAt: "2026-12-10T19:40:05.000Z" };
  for (const address of ["@antigravity", "@antigravity:4"]) {
    const displayBody = `${address} machine:box model:alpha`;
    const [span] = collectLiveBlockInvocationSegments(displayBody, buildMentionReadMessageScope({
      displayBody, launches: [launch], continuations: [again, record],
    }));
    assert.equal(span.segment.record?.runId, again.runId);
    assert.equal(span.segment.mention.text, "@antigravity:4 machine:box model:alpha");
    assert.equal(span.end, displayBody.length);
  }
});
