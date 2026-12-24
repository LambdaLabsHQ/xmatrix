"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { forAll, int, bool, pick } = require("./test-pbt.cjs");

installTypeScriptRequire();

const {
  PR_SLIP_DEFAULT_VISIBLE_TAIL,
  commentInlineAnchorAlignment,
  commentThreadVisibleWindow,
  commentVisualLineSlotPos,
  evalTraceAttachSlot,
  prSlipCollapsedPrefixCount,
  prSlipTailVisibleRowCount,
} = require("@xmatrix/core-mbt");
const { formatInlineCommentBlock, mapRawRangeToRendered } = require("@xmatrix/protocol");
const {
  filterTimelineForAttention,
  projectChannelAttention,
  resolveBlockCursorAssignment,
  selectProjectedRowCursors,
} = require("./channel-attention-projection.ts");
const {
  buildConversationRows,
  foldSummary,
  formatGitHubRunningElapsed,
  isFoldOnlyTimelineRow,
  pullRequestRunningCiStartedAt,
  rebuildGitHubSlipRow,
  timelineItemActivity,
  timelineItemGitHubFact,
  timelineItemPullRequest,
  timelineItemWorkflowRun,
  workflowRunEntryStartedAt,
} = require("./conversation-activity-rows.ts");
const { summarizeConnectorCalls } = require("./connector-calls-fold.ts");
const { applyAutoFoldToTimelineRows } = require("./timeline-auto-fold.ts");
const { createWorkingCursorStore } = require("./working-cursor-state.ts");
const {
  INLINE_COMMENT_SLOT_TAG,
  REDUCTION_ANCHOR_COLOR,
  applyCollaborativeSelectionsToHast,
  collaborativeSelectionBackground,
  collectVisibleHastText,
  commentAnchorStyle,
  extractReadingFocusRange,
  extractWorkingPresenceSelection,
  normalizeSelectionRange,
  resolveReadingSelectionPhase,
} = require("./collaborative-selection.ts");
const {
  extractCoEditInsertedRanges,
  isPendingHumanCoEdit,
  isSameHumanEditor,
  resolveCoEditBaselineBody,
} = require("./coedit-inline-trace.ts");
const {
  areReadCommentLayoutsEqual,
  compareVisualLineBoxes,
  computeInlineCommentAlignment,
  escapeAttributeValue,
  unionLastVisualLineBoxes,
} = require("./inline-comment-anchor-layout.ts");
const {
  advanceTrackedCommentAnchorRange,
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
  resolveLiveCommentAnchorRange,
  selectedAnchorQuoteRange,
  tableCellCommentAnchor,
} = require("./reduction-request.ts");
const {
  applySavedComment,
  hasLandedPendingCommentReply,
  hasLandedPendingCommentThread,
  projectDocumentComments,
} = require("../document/document-comments.ts");

const DIR = { names: new Map(), faces: new Map() };
const COLORS = new Map();

function row(id, extra = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    author: "Daniel",
    body: `Body ${id}`,
    sentAt: "2026-12-03T20:00:00.000Z",
    senderKind: "user",
    senderId: "user:daniel",
    ...extra,
  };
}

const { makeOnlineInstance } = require("./test-fixtures.cjs");

function agentInst(id, label = "claude:1", extra = {}) {
  return makeOnlineInstance(id, label, { registration: undefined, ...extra });
}

function cursorRec(actor, verb, extra = {}) {
  return { actor, verb, since: 1_700_000_000_000, ...extra };
}

function workRow(id, instanceId, inProgress, extra = {}) {
  return row(id, {
    author: "claude:1",
    senderKind: "agent",
    senderId: "agent:claude",
    senderInstanceId: instanceId,
    body: "",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-03T20:00:00.000Z",
        endedAt: "2026-12-03T20:01:00.000Z",
        ...(inProgress ? { inProgress: true } : {}),
        steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-03T20:00:01.000Z" }],
      },
      ...extra.metadata,
    },
    ...extra,
  });
}

function totalAgentPlacements(proj, instanceId) {
  let count = 0;
  for (const list of proj.agentCursorsByBlock.values()) {
    count += list.filter((p) => p.instanceId === instanceId).length;
  }
  for (const list of proj.commentCursorsByThread.values()) {
    count += list.filter((p) => p.actorKind === "agent" && p.actorId === instanceId).length;
  }
  count += proj.tailAgentCursors.filter((p) => p.instanceId === instanceId).length;
  count += proj.liveMemoryCursors.filter((p) => p.instanceId === instanceId).length;
  return count;
}

// ============================================================================
// 1. Channel Attention Projection (Exact-1 Permanence, routing, traces, PBT)
// ============================================================================

test("projectChannelAttention enforces Exact-1 Permanence, empty tail slot, eviction, and roster drop", () => {
  const m1 = row("m1", { senderKind: "agent", senderId: "agent:claude", senderInstanceId: "inst-1" });
  const m2 = row("m2");
  const inst1 = agentInst("inst-1", "claude:1", { status: "idle", runtimeState: { activeMessageId: "m1" } });
  const inst2 = agentInst("inst-2", "codex:1", { status: "busy", runtimeState: { status: "running" } });

  // Cold-start online instances without working_presence get exactly 1 cursor each.
  const cold = projectChannelAttention({
    foldedRows: [m1, m2],
    workingCursors: [],
    onlineInstances: [inst1, inst2],
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(totalAgentPlacements(cold, "inst-1"), 1);
  assert.equal(totalAgentPlacements(cold, "inst-2"), 1);
  assert.equal(cold.agentCursorsByBlock.get("m1")?.[0]?.resting, true);
  assert.equal(cold.agentCursorsByBlock.get("m2")?.[0]?.resting, false);

  // Evicted agent is omitted; closing last collaborator drops agents while keeping remote humans.
  const evicted = projectChannelAttention({
    foldedRows: [m1, m2],
    workingCursors: [
      cursorRec({ kind: "agent", id: "inst-1", name: "claude:1" }, "thinking", { blockId: "m1" }),
      cursorRec({ kind: "user", id: "user-2", name: "Alice" }, "reading", { blockId: "m2" }),
      cursorRec({ kind: "user", id: "viewer-1", name: "Me" }, "editing", { blockId: "m2" }),
    ],
    onlineInstances: [],
    evictedAgentIds: ["inst-1"],
    rosterKnown: true,
    viewerUserId: "viewer-1",
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(totalAgentPlacements(evicted, "inst-1"), 0);
  assert.equal(evicted.humanCursorsByBlock.get("m2")?.length, 1);
  assert.equal(evicted.humanCursorsByBlock.get("m2")?.[0]?.actor.id, "user-2");

  // Empty channel places active/resting online agents in single tail slot.
  const empty = projectChannelAttention({
    foldedRows: [],
    workingCursors: [cursorRec({ kind: "agent", id: "inst-2", name: "codex:1" }, "writing")],
    onlineInstances: [inst2],
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(empty.tailAgentCursors.length, 1);
  assert.equal(empty.tailAgentCursors[0].descriptor.verbText, "正在写");
});

test("projectChannelAttention routes comment threads, live Memory edits, folded hosts, and evaluation traces", () => {
  const m1 = row("m1");
  const commentRoot = row("c1", { body: formatInlineCommentBlock({ targetMessageId: "m1", quote: "Body", content: "Fix" }) });
  const commentReply = row("r1", { parentMessageId: "c1", body: "On it" });
  const filtered = filterTimelineForAttention({
    timeline: [m1, commentRoot, commentReply, row("recalled", { recalledAt: "2026-12-03T20:01:00.000Z" })],
    hostedThreads: [{ id: "c1", blockId: "m1", root: commentRoot, replies: [commentReply] }],
    hostedMessageIds: new Set(["c1", "r1"]),
    isFilteredOut: (item) => item.messageId === "c1" || item.messageId === "r1" || Boolean(item.recalledAt),
  });
  assert.equal(filtered.visibleTimeline.length, 1);
  assert.equal(filtered.blockAliases.get("r1"), "m1");
  assert.equal(filtered.blockAliases.get("recalled"), "m1");

  const inst1 = agentInst("inst-1", "claude:1");
  const inst2 = agentInst("inst-2", "codex:1");
  const inst3 = agentInst("inst-3", "gemini:1");
  const proj = projectChannelAttention({
    foldedRows: [
      { ...m1, attachedWorkTraces: [workRow("w1", "inst-1", true)] },
      row("m2"),
    ],
    workingCursors: [
      cursorRec({ kind: "agent", id: "inst-1" }, "writing", { blockId: "r1", object: "评论" }),
      cursorRec({ kind: "user", id: "user-2", name: "Alice" }, "editing", { blockId: "c1", object: "评论" }),
      cursorRec({ kind: "agent", id: "inst-2" }, "editing", { targetPageId: "page-1", blockId: "sec-1" }),
      cursorRec({ kind: "agent", id: "inst-3" }, "reading", { targetPageId: "page-1", blockId: "sec-1" }),
      cursorRec({ kind: "user", id: "user-3", name: "Bob" }, "reading", { blockId: "unloaded-old", charOffset: 4 }),
    ],
    onlineInstances: [inst1, inst2, inst3],
    hasOlderMessages: true,
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
    blockAliases: filtered.blockAliases,
    commentTargetsByBlockId: filtered.commentTargetsByBlockId,
    loadedMessageIds: filtered.loadedMessageIds,
    evaluationTraces: [
      {
        evaluationId: "ev-running-new",
        status: "running",
        actorInstanceId: "inst-1",
        subjectBlockId: "m1",
        updatedAt: "2026-12-03T20:05:00.000Z",
        turns: [{ startedAt: "2026-12-03T20:04:00.000Z", inProgress: true, steps: [{ text: "Newer step", at: "2026-12-03T20:05:00.000Z" }] }],
      },
      {
        evaluationId: "ev-running-zombie",
        status: "running",
        actorInstanceId: "inst-2",
        subjectBlockId: "m2",
        updatedAt: "2026-12-03T20:01:00.000Z",
        turns: [{ startedAt: "2026-12-03T20:00:30.000Z", inProgress: true, steps: [] }],
      },
      {
        evaluationId: "ev-settled",
        status: "completed",
        actorInstanceId: "inst-2",
        subjectBlockId: "m2",
        updatedAt: "2026-12-03T20:03:00.000Z",
        turns: [{ startedAt: "2026-12-03T20:02:00.000Z", endedAt: "2026-12-03T20:03:00.000Z", inProgress: false, steps: [] }],
      },
    ],
  });

  // Comment thread holds both agent and human; neither leaks onto parent m1.
  assert.equal(proj.commentCursorsByThread.get("c1")?.length, 2);
  assert.equal(proj.commentPlacedUserIds.has("user-2"), true);
  assert.equal(proj.agentCursorsByBlock.get("m1"), undefined);
  // Memory edit opens liveMemoryCursors, while Memory read stays inline in Flow.
  assert.equal(proj.liveMemoryCursors.length, 1);
  assert.equal(proj.liveMemoryCursors[0].pageId, "page-1");
  assert.equal(proj.agentCursorsByBlock.get("m2")?.[0]?.instanceId, "inst-3");
  // Running trace feeds persistedWorkByInstance; zombie running trace behind newer settled trace is ignored.
  assert.equal(proj.persistedWorkByInstance.get("inst-1")?.messageId, "ev-running-new");
  assert.equal(proj.persistedWorkByInstance.has("inst-2"), false);
  // Settled ledger trace attaches to m2; online running attached work trace hidden from m1.
  assert.equal(proj.visibleRows[0].attachedWorkTraces, undefined);
  assert.equal(proj.visibleRows[1].ledgerEvaluationTraces?.[0]?.evaluationId, "ev-settled");
  // Unloaded older human block remains in effectiveWorkingCursors for off-screen edge pill.
  assert.equal(proj.effectiveWorkingCursors.some((c) => c.actor.id === "user-3" && c.blockId === "unloaded-old"), true);

  // selectProjectedRowCursors + resolveBlockCursorAssignment enforce rendered-tree Exact-1 ownership.
  const hostSel = selectProjectedRowCursors(proj, proj.visibleRows[1]);
  assert.equal(hostSel.agentCursors?.length, 1);
  assert.equal(selectProjectedRowCursors(proj, proj.visibleRows[1], { insideFold: true }).agentCursors, undefined);
  const baseAssignmentInput = {
    row: { ...proj.visibleRows[1], writing: true, senderInstanceId: "inst-3" },
    agentCursors: hostSel.agentCursors,
    humanRecords: [cursorRec({ kind: "user", id: "user-4", name: "Carol" }, "reading", { blockId: "m2" })],
    workingCursorColors: COLORS,
    cursorDirectory: DIR,
  };
  const assigned = resolveBlockCursorAssignment(baseAssignmentInput);
  assert.equal(assigned.hasWorkingCursor, true);
  assert.equal(assigned.primaryWorkingCursor?.actorId, "inst-3");
  assert.equal(assigned.extraActiveCursors?.length, 1);
  assert.equal(assigned.readingRecord?.actor.id, "inst-3");

  const assignedEn = resolveBlockCursorAssignment({ ...baseAssignmentInput, locale: "en" });
  assert.equal(assignedEn.extraActiveCursors?.[0]?.verbText, "Viewing");
});

test("projectChannelAttention handles split GitHub slips, sequential human store frames, and PBT Exact-1 invariant", () => {
  const store = createWorkingCursorStore({ now: () => 10_000 });
  store.focus("ch-1");
  store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: { actor: { kind: "user", id: "u2", name: "Bob" }, verb: "reading", blockId: "m1", since: 100 },
  });
  store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: { actor: { kind: "user", id: "u2", name: "Bob" }, verb: "editing", blockId: "m2", since: 200 },
  });
  const proj = projectChannelAttention({
    foldedRows: [row("m1"), row("m2")],
    workingCursors: store.records(),
    onlineInstances: [],
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(proj.humanCursorsByBlock.get("m1"), undefined);
  assert.equal(proj.humanCursorsByBlock.get("m2")?.length, 1);

  // Expanded consecutive connector calls share first.messageId with child; hostRowIdByBlockKey prevents duplication.
  const cmd1 = row("c-1", {
    senderKind: "agent",
    senderId: "agent:a",
    senderInstanceId: "i1",
    body: "@sentry:list_issues:* firstRelease:1",
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const cmd2 = row("c-2", {
    senderKind: "agent",
    senderId: "agent:a",
    senderInstanceId: "i1",
    body: "@sentry:list_issues:* firstRelease:2",
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const conv = buildConversationRows([cmd1, cmd2]);
  const pFold = projectChannelAttention({
    foldedRows: conv,
    workingCursors: [cursorRec({ kind: "agent", id: "i1" }, "thinking", { blockId: "c-2" })],
    onlineInstances: [agentInst("i1", "claude:1")],
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(selectProjectedRowCursors(pFold, conv[0]).agentCursors?.length, 1);
  assert.equal(selectProjectedRowCursors(pFold, cmd1).agentCursors, undefined);

  // Split GitHub slip via applyTimelineAutoFold keeps surviving PR cursors on the right host.
  const prRow = (id, num, ev) => row(id, {
    senderKind: "app",
    senderId: "app:github",
    author: "GitHub",
    body: `PR #${num} ${ev}`,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "org/repo",
        number: num,
        url: `https://github.com/org/repo/pull/${num}`,
        event: ev,
      },
    },
  });
  const slips = buildConversationRows([
    prRow("p1a", 1, "ci_passed"),
    prRow("p1b", 1, "merged"),
    prRow("p2a", 2, "ci_failed"),
    row("tail-1"),
  ]);
  const autoFolded = applyAutoFoldToTimelineRows(slips, { nowMs: Date.parse("2026-12-03T20:10:00Z") });
  const pSplit = projectChannelAttention({
    foldedRows: autoFolded,
    workingCursors: [cursorRec({ kind: "agent", id: "i1" }, "reading", { blockId: "p2a" })],
    onlineInstances: [agentInst("i1", "claude:1")],
    rosterKnown: true,
    cursorDirectory: DIR,
    workingCursorColors: COLORS,
  });
  assert.equal(totalAgentPlacements(pSplit, "i1"), 1);

  // Seeded PBT: every online non-evicted agent gets at most 1 placement across randomized blocks/verbs.
  const verbs = ["thinking", "writing", "editing", "reading", "waiting", "idle"];
  forAll(
    104729,
    40,
    (rng) => {
      const nRows = int(rng, 0, 5);
      const rows = Array.from({ length: nRows }, (_, i) => row(`b${i}`));
      const nAgents = int(rng, 1, 4);
      const instances = Array.from({ length: nAgents }, (_, i) =>
        agentInst(`a${i}`, `claude:${i + 1}`, { status: bool(rng) ? "busy" : "idle" }),
      );
      const cursors = [];
      for (const inst of instances) {
        if (bool(rng, 0.7)) {
          const blockId = nRows > 0 && bool(rng, 0.8) ? `b${int(rng, 0, nRows - 1)}` : undefined;
          cursors.push(cursorRec({ kind: "agent", id: inst.id }, pick(rng, verbs), blockId ? { blockId } : {}));
        }
      }
      return { rows, instances, cursors, hasOlder: bool(rng) };
    },
    ({ rows, instances, cursors, hasOlder }) => {
      const out = projectChannelAttention({
        foldedRows: rows,
        workingCursors: cursors,
        onlineInstances: instances,
        hasOlderMessages: hasOlder,
        rosterKnown: true,
        cursorDirectory: DIR,
        workingCursorColors: COLORS,
      });
      for (const inst of instances) {
        const count = totalAgentPlacements(out, inst.id);
        assert.ok(count <= 1, `agent ${inst.id} placed ${count} times`);
        if (rows.length > 0 || cursors.some((c) => c.actor.id === inst.id) || inst.status === "busy") {
          assert.equal(count, 1, `online agent ${inst.id} must have Exact-1 placement`);
        }
      }
    },
  );
});

// ============================================================================
// 2. Conversation Activity Rows & Connector Calls Fold
// ============================================================================

test("buildConversationRows folds GitHub slips, connector calls, Norn cards, stalled notices, and app releases", () => {
  const gh = { senderKind: "app", senderId: "app:github", author: "GitHub" };
  const ag = { senderKind: "agent", senderId: "agent:claude", senderInstanceId: "i1", author: "claude:1" };
  const prFact = (id, num, event, extra = {}) => row(id, {
    ...gh,
    sequence: Number(id.replace(/\D/gu, "")) || 1,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "org/repo",
        number: num,
        url: `https://github.com/org/repo/pull/${num}`,
        event,
        ...extra,
      },
    },
  });

  // Retired plan is omitted; PR facts coalesce into one slip with latest title; execution traces do not split slips.
  const retired = row("plan-1", {
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "plan", completed: ["lint"], steps: [{ text: "lint", status: "completed" }] },
    },
  });
  const trace = workRow("wk-1", "i1", false);
  const p1 = prFact("pr-1", 10, "ci_passed", { sha: "3ffa10b", title: "Initial title" });
  const p2 = prFact("pr-2", 10, "merged", { title: "Final title" });
  const review = prFact("pr-rev", 10, "reviewed", { actor: "Alice", verdict: "approved", words: "LGTM" });
  const rows = buildConversationRows([retired, p1, trace, p2, review]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].githubSlip?.length, 1);
  assert.equal(rows[0].githubSlip?.[0]?.title, "Final title");
  assert.equal(rows[0].attachedWorkTraces?.length, 1);
  assert.equal(rows[1].messageId, "pr-rev");
  assert.equal(isFoldOnlyTimelineRow(rows[0]), true);
  assert.equal(timelineItemPullRequest(review), undefined);
  assert.equal(timelineItemGitHubFact(review)?.event, "reviewed");
  assert.equal(timelineItemActivity(trace)?.kind, "work");
  assert.equal(rebuildGitHubSlipRow(rows[0], rows[0].githubSlip).githubSlip.length, 1);
  assert.equal(prSlipCollapsedPrefixCount(5), 5 - PR_SLIP_DEFAULT_VISIBLE_TAIL);
  assert.equal(prSlipTailVisibleRowCount(5, PR_SLIP_DEFAULT_VISIBLE_TAIL, false), PR_SLIP_DEFAULT_VISIBLE_TAIL + 1);
  assert.equal(prSlipTailVisibleRowCount(5, PR_SLIP_DEFAULT_VISIBLE_TAIL, true), 5);
  assert.deepEqual(
    foldSummary([
      row("a", {
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixActivity: { kind: "pull_request", repository: "o/r", number: 5, url: "https://github.com/o/r/pull/5" },
        },
      }),
    ]).segments,
    ["↗ o/r#5"],
  );

  // Contiguous same-author prose sets continuation; external app switches break continuation.
  const u1 = row("u1", { body: "First" });
  const u2 = row("u2", { body: "Second" });
  const u3 = row("u3", { body: "From slack", metadata: { xmatrixMcpApplication: { clientId: "slack", name: "Slack" } } });
  const continuationRows = buildConversationRows([u1, u2, u3]);
  assert.deepEqual(
    continuationRows.map((entry) => Boolean(entry.continuation)),
    [false, true, false],
  );

  // Connector calls fold with receipts absorbed; summarizeConnectorCalls reports outcomes cleanly.
  const c1 = row("c1", { ...ag, sequence: 10, body: "@sentry:list_issues:*" });
  const c2 = row("c2", { ...ag, sequence: 11, body: "@sentry:list_issues:*" });
  const r1 = row("r1", {
    senderKind: "app",
    author: "Sentry",
    provenance: "system_fact",
    replyToMessageId: "c1",
    body: "App connector command status:\n- List issues: completed; OK.",
    metadata: { xmatrixProvenance: "system_fact" },
  });
  const r2 = row("r2", {
    senderKind: "app",
    author: "Sentry",
    provenance: "system_fact",
    replyToMessageId: "c2",
    body: "App connector command status:\n- List issues: failed; Rate limit.",
    metadata: { xmatrixProvenance: "system_fact" },
  });
  const cRows = buildConversationRows([c1, r1, c2, r2]);
  assert.equal(cRows.length, 1);
  assert.equal(cRows[0].connectorCalls?.length, 2);
  const summary = summarizeConnectorCalls(cRows[0].connectorCalls);
  assert.equal(summary.completed, 1);
  assert.equal(summary.failed, 1);
  assert.equal(summary.statusKind, "alert");
  assert.equal(summary.statusLabel, "1 failed");

  // Owned Norn cards attach to norn run program; standalone norn-ask cards stay top-level.
  const nornMeta = (ref) => ({
    nornRequest: { ref, verb: "confirm", holder: "@Daniel", holderUserId: "user-daniel", text: "Ship?", options: ["Yes", "No"] },
  });
  const prog = row("prog-1", { body: "```norn 1 run demo\nconfirm(@Daniel, \"Ship?\") -> wait?\n```" });
  const owned = row("norn:r1:0", { replyToMessageId: "prog-1", metadata: nornMeta("r1") });
  const standalone = row("norn:r2:0", { replyToMessageId: "norn-ask:s1", metadata: nornMeta("r2") });
  const nRows = buildConversationRows([prog, owned, standalone]);
  assert.equal(nRows.length, 2);
  assert.equal(nRows[0].ownedNornCards?.length, 1);

  // Read-only connector queries following an agent-held Norn task card attach to the Norn card
  // instead of being dumped onto a later GitHub PR slip.
  const nornTaskCard = row("norn:run-1:0", {
    senderKind: "app",
    senderId: "system",
    author: "xMatrix",
    metadata: {
      nornRequest: { ref: "run-1", verb: "run", holder: "@antigravity", holderKind: "agent", holderInstanceId: "ch-1:2", text: "Run report", options: [] },
    },
    commandNotices: [{
      id: "n1",
      at: "2026-12-22T18:09:00Z",
      body: "@antigravity answered: Done",
      nornResolution: { status: "answered", actorKind: "agent", actorLabel: "@antigravity", actorId: "ch-1:2", text: "Done" },
    }],
  });
  const readCall = row("c-read-1", {
    senderKind: "agent",
    senderId: "agent:antigravity",
    senderInstanceId: "ch-1:2",
    author: "antigravity:2",
    body: "@googleanalytics:report:properties/524979795 by=channel days=28",
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const readReceipt = row("c-read-1-res", {
    senderKind: "app",
    provenance: "system_fact",
    replyToMessageId: "c-read-1",
    body: "App connector command status:\n- Report: completed; 120 sessions.",
    metadata: { xmatrixProvenance: "system_fact" },
  });
  const laterPr = row("gh-pr-556", {
    senderKind: "app",
    senderId: "app:github",
    author: "GitHub",
    provenance: "system_fact",
    body: "PR #556",
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixGitHubPullRequest: { event: "merged", repository: "LambdaLabsHQ/NomadCafe", number: 556, url: "https://github.com/LambdaLabsHQ/NomadCafe/pull/556", title: "feat" },
    },
  });
  const nornTraceRows = buildConversationRows([nornTaskCard, readCall, readReceipt, laterPr]);
  assert.equal(nornTraceRows.length, 2);
  assert.equal(nornTraceRows[0].messageId, "norn:run-1:0");
  assert.equal(nornTraceRows[0].attachedConnectorTraces?.length, 1);
  assert.equal(nornTraceRows[0].attachedConnectorTraces?.[0]?.connectorResults?.length, 1);
  assert.equal(nornTraceRows[1].attachedConnectorTraces, undefined);

  // Consecutive stalled turn notices fold per instance.
  const stalled = (id, instId) => row(id, {
    provenance: "system_fact",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, source: "turn_stalled", instanceId: instId },
  });
  const stRows = buildConversationRows([stalled("s1", "i1"), stalled("s2", "i1"), stalled("s3", "i2")]);
  assert.equal(stRows.length, 2);
  assert.equal(stRows[0].foldedStalledNotices?.length, 2);
});

test("buildConversationRows absorbs prose-cited facts, coalesces app releases, folds failures, and reconciles GitHub alerts", () => {
  const gh = { senderKind: "app", senderId: "app:github", author: "GitHub" };
  const ag = { senderKind: "agent", senderId: "agent:claude", senderInstanceId: "i1", author: "claude:1" };
  const runUrl = "https://github.com/org/repo/actions/runs/901";

  // Prose-cited GitHub workflow run is absorbed into the citing prose block.
  const prose = row("p1", { ...ag, body: `Check [CI #1](${runUrl})` });
  const runFact = row("app:github:run:901:ch-1", {
    ...gh,
    provenance: "system_fact",
    body: `[CI #1](${runUrl}) · passed`,
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixGitHubWorkflowRun: {
        kind: "completed",
        repository: "org/repo",
        run: { name: "CI", number: 1, url: runUrl },
        verdict: "passed",
      },
    },
  });
  assert.equal(timelineItemWorkflowRun(runFact)?.kind, "completed");
  const absorbed = buildConversationRows([prose, runFact]);
  assert.equal(absorbed.length, 1);
  assert.equal(absorbed[0].ownedGitHubSlips?.length, 1);

  // Contiguous duplicate release events keep highest monotonic rank (published > prereleased/created).
  const rel = (id, seq, state) => row(id, {
    ...gh,
    sequence: seq,
    body: `GitHub release v1.0 in [org/repo](https://github.com/org/repo): ${state} ([details](https://github.com/org/repo/releases/tag/v1.0)).`,
  });
  const relRows = buildConversationRows([rel("r1", 1, "created"), rel("r2", 2, "published"), rel("r3", 3, "prereleased")]);
  assert.equal(relRows.length, 1);
  assert.equal(relRows[0].messageId, "r2");
  assert.equal(relRows[0].sequence, 3);

  // Repeated model failures fold across unrelated speech; recovery starts a new problem.
  const fail = (id, ref) => row(id, {
    ...ag,
    provenance: "system_fact",
    body: `Request refused\nFailure reference: ${ref}`,
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixSystemNotice: true,
      xmatrixTurnFailure: true,
      xmatrixFailureEvidence: { version: 1, category: "provider" },
    },
  });
  const probRows = buildConversationRows([fail("f1", 1), row("u1", { body: "Hi" }), fail("f2", 2), row("ok", { ...ag, body: "Done" }), fail("f3", 3)]);
  assert.equal(probRows.length, 4);
  assert.equal(probRows[0].problem?.count, 2);

  // Historical GitHub failure alerts: absorbed when PR block exists; orphan alerts dedupe into slip.
  const alertMeta = { xmatrixEventCard: { version: 1, providerId: "github", providerLabel: "GitHub", title: "CI failed", tone: "bad" } };
  const prBlock = row("app:github:pr:org/repo#12:ch-1", {
    ...gh,
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "org/repo",
        number: 12,
        url: "https://github.com/org/repo/pull/12",
        event: "status",
        state: "merged",
      },
    },
  });
  const redundantAlert = row("app:github:alert:ci:abc1234:12:ch-1", {
    ...gh,
    replyToMessageId: prBlock.messageId,
    body: "CI failed on [org/repo#12](https://github.com/org/repo/pull/12) at abc1234: ci.",
    metadata: alertMeta,
  });
  const orphanAlert = row("app:github:alert:ci:def5678:99:ch-1", {
    ...gh,
    body: "CI failed on [org/repo#99](https://github.com/org/repo/pull/99) at def5678: [ci](https://github.com/org/repo/runs/1), and 1 more.",
    metadata: alertMeta,
  });
  const alertRows = buildConversationRows([prBlock, redundantAlert, orphanAlert]);
  assert.equal(alertRows.length, 1);
  assert.equal(alertRows[0].githubSlip?.length, 2);

  // Running GitHub elapsed helpers + evalTraceAttachSlot bridge.
  const itemTs = { sentAt: "2026-12-12T20:50:00Z", editedAt: "2026-12-12T20:58:00Z" };
  assert.equal(workflowRunEntryStartedAt({ startedAt: "2026-12-12T20:59:10Z" }, itemTs, 2), "2026-12-12T20:59:10Z");
  assert.equal(workflowRunEntryStartedAt({}, itemTs, 1), "2026-12-12T20:50:00Z");
  assert.equal(workflowRunEntryStartedAt({}, itemTs, 2), "2026-12-12T20:58:00Z");
  assert.equal(pullRequestRunningCiStartedAt({}, itemTs), "2026-12-12T20:58:00Z");
  assert.equal(formatGitHubRunningElapsed("2026-12-12T20:59:10Z", Date.parse("2026-12-12T21:03:25Z")), "4m 15s");
  assert.equal(formatGitHubRunningElapsed("bad", 0), undefined);
  assert.equal(
    evalTraceAttachSlot({
      hasExplicitSubject: true,
      hasNextSameActor: false,
      hasNextFact: false,
      hasPrevSameActor: false,
      hasPrevFact: false,
    }),
    "attach_explicit_subject",
  );
});

// ============================================================================
// 3. Collaborative Selection, HAST Comment Slots, Co-Edit Traces & Layout
// ============================================================================

test("collaborative selection helpers normalize ranges, colors, reading phases, and co-edit diffs", () => {
  assert.equal(collaborativeSelectionBackground("#f0a", 0.2), "rgba(255, 0, 170, 0.2)");
  assert.equal(collaborativeSelectionBackground("#102030", 0.5), "rgba(16, 32, 48, 0.5)");
  assert.match(collaborativeSelectionBackground("var(--accent)", 0.25), /color-mix/);
  assert.match(commentAnchorStyle(REDUCTION_ANCHOR_COLOR, true), /border-bottom/);
  assert.deepEqual(normalizeSelectionRange(2, 5, 10), { start: 2, end: 5 });
  assert.equal(normalizeSelectionRange(5, 5, 10), null);
  assert.equal(resolveReadingSelectionPhase(100), "visible");
  assert.equal(resolveReadingSelectionPhase(5500), "fading");
  assert.equal(resolveReadingSelectionPhase(7000), "expired");
  assert.deepEqual(extractWorkingPresenceSelection({ selectionStart: 1, selectionEnd: 4 }), { selectionStart: 1, selectionEnd: 4 });
  assert.equal(extractWorkingPresenceSelection({ selectionStart: 4, selectionEnd: 4 }), undefined);

  // Reading focus prefers explicit range -> @actor mention line -> first prose line (skipping fences).
  const body = "```ts\ncode\n```\nHello @claude:1 please check this.";
  const focus = extractReadingFocusRange(body, { actorName: "claude:1" });
  assert.ok(focus && body.slice(focus.start, focus.end).includes("@claude:1"));
  const fallbackFocus = extractReadingFocusRange("```ts\ncode\n```\n# Heading line here.");
  assert.equal(body.slice(0, 0), "");
  assert.ok(fallbackFocus && fallbackFocus.start > 14);

  // Co-edit detection, diff extraction, and revision baseline walk.
  const daniel = { kind: "user", userId: "user:u1", label: "Daniel" };
  const alice = { kind: "user", userId: "u2", label: "Alice" };
  assert.equal(isSameHumanEditor(daniel, { kind: "user", identityId: "u1" }), true);
  assert.equal(isSameHumanEditor(daniel, alice), false);
  assert.equal(isPendingHumanCoEdit({ senderKind: "agent", editedAt: "2026-12-05T00:00:00Z", editedBy: daniel }), true);
  assert.equal(isPendingHumanCoEdit({ senderKind: "user", senderId: "u1", editedAt: "2026-12-05T00:00:00Z", editedBy: daniel }), false);
  assert.equal(isPendingHumanCoEdit({ senderKind: "user", senderId: "u1", editedAt: "2026-12-05T00:00:00Z", editedBy: alice }), true);

  const inserted = extractCoEditInsertedRanges("Line one.\nLine two.", "Line one.\n\nInserted question?\nLine two.");
  assert.equal(inserted.length, 1);
  assert.equal("Line one.\n\nInserted question?\nLine two.".slice(inserted[0].start, inserted[0].end), "Inserted question?");

  const rev = (revision, kind, basedOnRevision, authors, bodyText) => ({
    revision,
    kind,
    basedOnRevision,
    authors,
    body: bodyText,
    createdAt: "",
    updatedAt: "",
  });
  const baseline = resolveCoEditBaselineBody(
    {
      revisions: [
        rev(3, "edit", 2, [{ kind: "user", id: "u1", label: "Daniel" }], "Base Q1 Q2"),
        rev(2, "edit", 1, [{ kind: "user", id: "u1", label: "Daniel" }], "Base Q1"),
        rev(1, "create", null, [{ kind: "agent", id: "a1", label: "claude:1" }], "Base"),
      ],
    },
    "Base Q1 Q2",
    daniel,
  );
  assert.equal(baseline, "Base");
});

test("applyCollaborativeSelectionsToHast places comment slots on inline code, fenced pre, visual lines, nested lists, and CRLF", () => {
  const pos = (start, end) => ({ start: { offset: start }, end: { offset: end } });
  const el = (tagName, children, position) => ({ type: "element", tagName, properties: {}, ...(position ? { position } : {}), children });
  const txt = (value, position) => ({ type: "text", value, ...(position ? { position } : {}) });

  // 1. Mid-paragraph visual line split + final line unsplit.
  const full = "First visual line ends here and continues onto the next line.";
  const splitTree = { type: "root", children: [el("p", [txt(full, pos(0, full.length))], pos(0, full.length))] };
  assert.equal(
    applyCollaborativeSelectionsToHast(
      splitTree,
      [{ start: 6, end: 12, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-mid", active: true }],
      { visualLineBreaks: new Map([["c-mid", 27]]) },
    ),
    true,
  );
  assert.equal(splitTree.children.length, 3);
  assert.equal(splitTree.children[0].properties.dataCommentSplitPart, "first");
  assert.equal(splitTree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(splitTree.children[2].properties.dataCommentSplitPart, "cont");
  assert.equal(collectVisibleHastText(splitTree), full);

  // 2. Nested <ul><li><ol><li> never lets outer <li> steal nested comment slot; handles inline <code>.
  const outer = "Outer item";
  const innerA = "Inner quote ";
  const code = "Discuss";
  const innerB = " tail text.";
  const raw = `- ${outer}\n  1. ${innerA}\`${code}\`${innerB}`;
  const cStart = raw.indexOf("`" + code + "`");
  const cEnd = cStart + code.length + 2;
  const nested = {
    type: "root",
    children: [
      el("ul", [
        el("li", [
          txt(outer, pos(2, 2 + outer.length)),
          el("ol", [
            el("li", [
              txt(innerA, pos(raw.indexOf(innerA), cStart)),
              el("code", [txt(code)], pos(cStart, cEnd)),
              txt(innerB, pos(cEnd, raw.length)),
            ], pos(raw.indexOf("1. "), raw.length)),
          ], pos(raw.indexOf("1. "), raw.length)),
        ], pos(0, raw.length)),
      ], pos(0, raw.length)),
    ],
  };
  applyCollaborativeSelectionsToHast(
    nested,
    [{ start: raw.indexOf(innerA), end: cEnd - 1, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-nested" }],
    { rawSource: raw, mapRawRange: mapRawRangeToRendered },
  );
  const outerLi = nested.children[0].children[0];
  assert.equal(outerLi.children.some((n) => n.tagName === INLINE_COMMENT_SLOT_TAG), false);
  const innerLi = outerLi.children[1].children[0];
  assert.equal(innerLi.children.at(-1)?.tagName, INLINE_COMMENT_SLOT_TAG);

  // 3. Fenced <pre> + CRLF rawSource + table row colSpan slot.
  const crlfRaw = "Alpha.\r\n\r\n```ts\nconst x = 1;\n```\r\n\r\nBeta target.";
  const lfRaw = crlfRaw.replace(/\r\n?/gu, "\n");
  const fStart = lfRaw.indexOf("```ts");
  const fEnd = lfRaw.indexOf("\n\nBeta");
  const crlfTree = {
    type: "root",
    children: [
      el("p", [txt("Alpha.", pos(0, 6))], pos(0, 6)),
      el("pre", [el("code", [txt("const x = 1;\n")])], pos(fStart, fEnd)),
      el("p", [txt("Beta target.", pos(fEnd + 2, lfRaw.length))], pos(fEnd + 2, lfRaw.length)),
    ],
  };
  applyCollaborativeSelectionsToHast(
    crlfTree,
    [
      { start: crlfRaw.indexOf("const x"), end: crlfRaw.indexOf("1;") + 2, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-pre" },
      { start: crlfRaw.indexOf("target"), end: crlfRaw.indexOf("target") + 6, color: "#2563eb", kind: "coedit", label: "Alice" },
      { start: 0, end: 5, color: "#10b981", kind: "reading", fading: true },
    ],
    { rawSource: crlfRaw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(crlfTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(crlfTree.children[2].properties.dataCommentIds, "c-pre");

  // 4. Inline comment anchor layout helpers + Core MBT alignment bridge.
  assert.deepEqual(
    unionLastVisualLineBoxes([
      { left: 400, right: 600, top: 100, bottom: 118 },
      { left: 40, right: 180, top: 124, bottom: 142 },
      { left: 184, right: 260, top: 125, bottom: 141 },
    ]),
    { left: 40, right: 260, top: 124, bottom: 142 },
  );
  assert.equal(compareVisualLineBoxes({ left: 0, right: 10, top: 10, bottom: 28 }, { left: 0, right: 10, top: 32, bottom: 50 }), 1);
  const aligned = computeInlineCommentAlignment({ hasAnchor: true, anchorLeft: 325, anchorRight: 400, containerWidth: 760 });
  assert.deepEqual(
    aligned,
    commentInlineAnchorAlignment({
      hasAnchor: true,
      anchorLeft: 325,
      anchorRight: 400,
      containerWidth: 760,
      cardWidth: 448,
      pointerInset: 18,
    }),
  );
  assert.equal(commentVisualLineSlotPos({ canSplitBlock: true, anchorEndPos: 10, lineEndPos: 20, blockEndPos: 40, blockAfterPos: 41 }).splitInline, true);
  assert.equal(escapeAttributeValue('a"b'), 'a\\"b');
  const mA = { lineBreaks: new Map([["c1", 10]]), alignments: new Map([["c1", aligned]]) };
  assert.equal(areReadCommentLayoutsEqual(mA, { lineBreaks: new Map([["c1", 10]]), alignments: new Map([["c1", aligned]]) }), true);
  assert.equal(areReadCommentLayoutsEqual(mA, { lineBreaks: new Map([["c1", 11]]), alignments: new Map([["c1", aligned]]) }), false);
});

// ============================================================================
// 4. Reduction Request, Comment Hosting, Re-Anchoring & Document Comments
// ============================================================================

test("reduction-request round-trips annotations, computes placement, hosts threads, and re-anchors without jumping duplicates", () => {
  const formatted = formatInlineCommentBlock({ targetMessageId: "m1", quote: "Target text", range: { start: 0, end: 11 }, content: "Clarify" });
  const parsed = parseReductionRequestBlock(formatted);
  assert.equal(parsed?.targetMessageId, "m1");
  assert.equal(parsed?.status, "open");
  assert.equal(commentBodyForPreview(formatted), "Clarify");
  assert.equal(parseReductionRequestBlock("Plain prose"), null);

  // Block draft, table cell anchor, editor quote range, and promoted opening message.
  const draft = blockCommentDraft("m1", "😀 A B, **A** B", { range: { start: 8, end: 15 }, quote: "A B" });
  assert.equal(draft.documentRange.quote, "**A** B");
  assert.deepEqual(editorQuoteRange("foo `bar` baz", "bar", { start: 4, end: 9 }), { start: 5, end: 8 });
  assert.equal(tableCellCommentAnchor("| a* |", "a*", { start: 2, end: 4 }).quote, "a*");
  const promoted = formatPromotedCommentOpeningMessage({
    quote: "Quoted passage",
    sourceChannelId: "ch-1",
    sourceChannelName: "Design",
    sourceMessageUrl: "https://xmatrix.dev/c/ch-1#m1",
    entries: [{ author: "Daniel", body: "Let's refine this." }],
  });
  assert.match(promoted, /> Quoted passage/);
  assert.match(promoted, /\*\*Daniel\*\*：Let's refine this\./);

  // Popover placement: touch/narrow docks at bottom; desktop floats above or below near top edge.
  const mobileDock = computeSelectionPopoverPlacement({
    rect: { left: 10, top: 100, bottom: 120, width: 80 },
    viewportWidth: 390,
    viewportHeight: 844,
    coarsePointer: true,
    visualViewportHeight: 600,
  });
  assert.equal(mobileDock.mode, "mobile-dock");
  const topDesktop = computeSelectionPopoverPlacement({
    rect: { left: 100, top: 20, bottom: 40, width: 80 },
    viewportWidth: 1280,
    viewportHeight: 800,
    coarsePointer: false,
  });
  assert.equal(topDesktop.mode, "floating");
  assert.equal(topDesktop.placeBelow, true);

  // Thread hosting: open anchored comments host root + chronologically ordered replies; resolved hides all; unanchored keeps root.
  const openBody = formatInlineCommentBlock({ targetMessageId: "m1", quote: "Alpha", content: "Open" });
  const resolvedBody = formatInlineCommentBlock({ targetMessageId: "m1", quote: "Alpha", status: "resolved", content: "Done" });
  const orphanBody = formatInlineCommentBlock({ targetMessageId: "m-old", quote: "Old", content: "Orphan" });
  const hosted = collectInlineCommentThreads([
    { messageId: "m1", body: "Alpha beta", sequence: 1 },
    { messageId: "c-open", body: openBody, sequence: 2 },
    { messageId: "r-late", parentMessageId: "c-open", body: "Second", sequence: 4, sentAt: "2026-12-03T20:02:00Z" },
    { messageId: "r-early", parentMessageId: "c-open", body: "First", sequence: 3, sentAt: "2026-12-03T20:01:00Z" },
    { clientMessageId: "tmp-1", id: "client:tmp-1", parentMessageId: "c-open", body: "Streaming", writing: true },
    { messageId: "c-res", body: resolvedBody, sequence: 5 },
    { messageId: "c-orph", body: orphanBody, sequence: 6 },
    { messageId: "r-orph", parentMessageId: "c-orph", body: "Orphan reply", sequence: 7 },
  ]);
  assert.equal(hosted.threadsByTarget.get("m1")?.length, 1);
  assert.deepEqual(
    hosted.threadById.get("c-open")?.replies.map((r) => commentItemIdentity(r)),
    ["r-early", "r-late", "client:tmp-1"],
  );
  assert.equal(isHostedCommentItem({ messageId: "c-open" }, hosted.hostedMessageIds), true);
  assert.equal(isHostedCommentItem({ messageId: "c-res" }, hosted.hostedMessageIds), true);
  assert.equal(isHostedCommentItem({ messageId: "c-orph" }, hosted.hostedMessageIds), false);
  assert.equal(isHostedCommentItem({ messageId: "r-orph" }, hosted.hostedMessageIds), true);
  assert.equal(commentThreadMountKey({ clientMessageId: "tmp-1", messageId: "m9" }), "client:tmp-1");
  assert.ok(compareCommentReplyOrder({ messageId: "a", sequence: 1 }, { messageId: "b", sequence: 2 }) < 0);

  // Re-anchoring and duplicate non-resurrection across edits + undo.
  const base = "alpha cat\n\nbeta cat";
  const secondCat = selectedAnchorQuoteRange(base, "cat", base.indexOf("beta"), base.length, "beta ");
  assert.deepEqual(secondCat, { start: 16, end: 19 });
  assert.equal(resolveLiveCommentAnchorRange({ body: "alpha cat\n\nbeta ", quote: "cat", range: secondCat, previousBody: base }), null);
  const replaced = resolveLiveCommentAnchorRange({ body: "alpha cat\n\nbeta dog", quote: "cat", range: secondCat, previousBody: base });
  assert.equal("alpha cat\n\nbeta dog".slice(replaced.start, replaced.end), "dog");
  const tracker = new Map();
  assert.deepEqual(advanceTrackedCommentAnchorRange(tracker, { id: "t1", body: base, quote: "cat", range: secondCat }), secondCat);
  assert.equal(advanceTrackedCommentAnchorRange(tracker, { id: "t1", body: "alpha cat\n\nbeta ", quote: "cat", range: secondCat }), null);
  assert.equal(advanceTrackedCommentAnchorRange(tracker, { id: "t1", body: "alpha cat\n\ngamma", quote: "cat", range: secondCat }), null);
  assert.deepEqual(advanceTrackedCommentAnchorRange(tracker, { id: "t1", body: base, quote: "cat", range: secondCat }), secondCat);
  assert.ok(findAnchorQuoteRange("See [docs](https://example.com) now", "See docs now"));

  // Authorized document comments projection, late save receipt guard, and thread window.
  const saved = { id: "t1", version: 2, replies: [{ id: "mine" }] };
  const live = { ...saved, version: 3, replies: [{ id: "mine" }, { id: "theirs" }] };
  assert.deepEqual(applySavedComment([live], saved), [live]);
  assert.deepEqual(applySavedComment([saved], live), [live]);

  const projected = projectDocumentComments(
    collectInlineCommentThreads([]),
    new Map([["m1", { messageId: "m1", body: "Keep Alpha" }], ["m2", { messageId: "m2", body: "Bravo end" }]]),
    [{
      id: "ann-1",
      version: 3,
      outsideWindow: true,
      startBlockId: "m1",
      startCharOffset: 5,
      endBlockId: "m2",
      endCharOffset: 5,
      quote: "Alpha\n\nBravo",
      body: "Check both",
      status: "open",
      authorKind: "user",
      authorLabel: "Daniel",
      authorUserId: "u1",
      replies: [{ id: "rep-1", body: "Ack", authorLabel: "Claude", authorKind: "agent", authorInstanceId: "i1" }],
    }],
  );
  assert.equal(projected.threadById.get("ann-1")?.annotationVersion, 3);
  assert.equal(projected.threadById.get("ann-1")?.replies[0].face.id, "i1");
  const checkDraftLanded = (authorUserId, existingIds) => hasLandedPendingCommentThread(
    projected.threadById.values(),
    { blockId: "m1", body: "Check both", attachmentCount: 0, authorUserId, existingIds: new Set(existingIds) },
  );
  assert.equal(checkDraftLanded("u1", ["old-ann"]), true);
  assert.equal(checkDraftLanded("u1", ["ann-1"]), false);
  assert.equal(checkDraftLanded("other-user", []), false);
  const replyEntries = [
    { id: "root", body: "Root", senderKind: "user", senderId: "u1" },
    { id: "rep-agent", body: "@antigravity", senderKind: "agent", senderId: "i1" },
    { id: "rep-user", body: "@antigravity", senderKind: "user", senderId: "u1" },
  ];
  const checkReplyLanded = (entries, existingIds) => hasLandedPendingCommentReply(
    entries,
    { body: "@antigravity", attachmentCount: 0, authorUserId: "u1", existingIds: new Set(existingIds) },
  );
  assert.equal(checkReplyLanded(replyEntries, ["root", "rep-agent"]), true);
  assert.equal(checkReplyLanded(replyEntries, ["root", "rep-agent", "rep-user"]), false);
  assert.equal(checkReplyLanded(replyEntries.slice(0, 2), ["root"]), false);
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 6, expanded: false }), { visibleStart: 4, visibleCount: 2, hiddenCount: 4 });
  assert.deepEqual(commentThreadVisibleWindow({ totalEntries: 6, expanded: true }), { visibleStart: 0, visibleCount: 6, hiddenCount: 0 });

  const fallbackBlocks = new Map([["m1", { messageId: "m1", body: "Edited paragraph" }]]);
  const emptyQuoteAnn = [{
    id: "ann-empty-quote",
    version: 1,
    startBlockId: "m1",
    startCharOffset: 0,
    endBlockId: "m1",
    endCharOffset: 0,
    quote: "",
    body: "Detached note",
    status: "open",
    authorKind: "user",
    authorLabel: "Daniel",
    authorUserId: "u1",
    replies: [],
  }];
  const baseEmpty = { threadById: new Map(), threadsByTarget: new Map(), hiddenMessageIds: new Set() };
  assert.equal(projectDocumentComments(baseEmpty, fallbackBlocks, emptyQuoteAnn, "en").threadById.get("ann-empty-quote")?.quote, "(Original text edited)");
  assert.equal(projectDocumentComments(baseEmpty, fallbackBlocks, emptyQuoteAnn, "zh").threadById.get("ann-empty-quote")?.quote, "（原文已修改）");
});
