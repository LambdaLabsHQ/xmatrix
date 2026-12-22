"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { forAll, int } = require("../dashboard/test-pbt.cjs");
const { createMemoryStorage } = require("../../lib/test-fixtures.cjs");

const { agentFaceUrl, staticFace, XMATRIX_FACE_URL } = require("@xmatrix/protocol");
const {
  carryPageDocKnown,
  markdownToPageDoc,
  pageBlameFirst,
  pageBlameStep,
} = require("@xmatrix/protocol/page-document");
const { pagePath, pathLabel } = require("../../lib/pages/page-path.ts");

const { blameDoc, blameOf } = require("./page-blame-model.ts");
const {
  AGENT_LIVE_AWARENESS_FRESH_MS,
  buildPageCollaborators,
  extractPageSummaryExcerpt,
  resolvePageCursorPresence,
} = require("./page-details-model.ts");
const { pageFindFirstFrom, pageFindMatches, pageFindStep } = require("./page-find-model.ts");
const { buildPageBreadcrumbs } = require("./page-header.tsx");
const { instanceCall, instanceMention, pageInstances } = require("./page-instances.ts");
const {
  DEFAULT_MEMORY_LIST_MODE,
  MEMORY_LIST_MODE_STORAGE_KEY,
  canPrefetchPageTree,
  describePageRowMeta,
  duplicatePageTitleSet,
  orderRecentPages,
  pageActivityAt,
  readMemoryListMode,
  writeMemoryListMode,
} = require("./page-list-model.ts");
const { listedMessage, marginConversations } = require("./page-margin-model.ts");
const { shouldOpenPageInRecentChanges } = require("./page-open-source.ts");
const {
  canShowLiveOverviewControl,
  overviewAttentionKey,
  overviewBriefingDiscussion,
  overviewChanges,
  overviewDigestSignals,
  overviewKept,
  overviewLists,
  overviewNeeds,
  overviewNeedsByAge,
  overviewPhoneSummary,
  overviewSeenThrough,
  overviewSuggestedActions,
  overviewSystemCellAttention,
  overviewSystemHarnessShortName,
  overviewSystemStatus,
  overviewSystemVisibleHarnesses,
  overviewSystemVisibleMachines,
  overviewTreeKey,
  overviewWaits,
  overviewWindows,
  rankLiveOverviewFlowCandidates,
  resultAgent,
  resultKey,
} = require("./page-overview-model.ts");
const {
  computeRecentDiffHunks,
  resolveRecentDiffBaselineRevision,
  stepRecentDiffIndex,
} = require("./page-recent-changes-model.ts");
const { pageDropAt, pageTreeAfterDrop } = require("./page-tree-move.ts");

function makePage(overrides = {}) {
  return {
    pageId: "p-1",
    parentPageId: null,
    title: "Page",
    position: "V",
    accessMode: "open",
    headRevision: 3,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: "2026-12-10T11:30:00.000Z",
    publishedAt: null,
    governance: false,
    readRevision: 3,
    ...overrides,
  };
}

test("page-blame-model and page-details-model: attribution, excerpt, collaborators, and presence", () => {
  const daniel = { kind: "user", id: "u1", label: "Daniel" };
  const claude = { kind: "agent", id: "c:1", label: "claude", ownerUserId: "u1" };
  const rev = (revision, author, createdAt, conversationIds = []) => ({
    revision,
    kind: "edit",
    authors: [author],
    conversationIds,
    basedOnRevision: null,
    createdAt,
  });
  const one = "# Login\n\nNo setup links; keep sessions 30 days.\n";
  const two = "# Login\n\nNo setup links; set a passkey; keep sessions 30 days.\n";
  const blame = {
    pageId: "p",
    revision: 2,
    body: two,
    runs: pageBlameStep(one, pageBlameFirst(one, 1), two, 2),
    revisions: [rev(1, daniel, "2026-10-18T09:32:00.000Z"), rev(2, claude, "2026-10-21T14:05:00.000Z", ["chat"])],
    conversations: [{ conversationId: "chat", name: "Login flow" }],
  };
  const rangeOf = (doc, text) => {
    let found = null;
    doc.descendants((n, pos) => {
      if (found || !n.isText) return !found;
      const at = n.text.indexOf(text);
      if (at >= 0) found = { from: pos + at, to: pos + at + text.length };
      return false;
    });
    return found;
  };
  const base = blameDoc(blame);
  const nowDoc = markdownToPageDoc(two);
  const pass = rangeOf(nowDoc, "set a passkey");
  const single = blameOf(base, carryPageDocKnown(base.doc, base.known, nowDoc), nowDoc, pass.from, pass.to);
  assert.deepEqual(
    single.writers.map((w) => [w.author.label, w.revision, w.conversation]),
    [["claude", 2, { id: "chat", name: "Login flow" }]],
  );
  const whole = blameOf(
    base,
    carryPageDocKnown(base.doc, base.known, nowDoc),
    nowDoc,
    rangeOf(nowDoc, "No setup").from,
    rangeOf(nowDoc, "30 days.").to,
  );
  assert.deepEqual([whole.writers.map((w) => w.author.label), whole.stretches.length], [["claude", "Daniel"], 3]);

  const edited = markdownToPageDoc(two.replace("30 days", "90 days"));
  const edR = rangeOf(edited, "keep sessions 90 days");
  assert.equal(blameOf(base, carryPageDocKnown(base.doc, base.known, edited), edited, edR.from, edR.to).writing, true);

  const writeThird = (author) => {
    const three = two.replace("30 days", "30 days; sign out");
    const b3 = blameDoc({
      ...blame,
      revision: 3,
      body: three,
      runs: pageBlameStep(two, blame.runs, three, 3),
      revisions: [...blame.revisions, rev(3, author, "2026-10-22T08:00:00.000Z")],
    });
    const d3 = markdownToPageDoc(three);
    return blameOf(b3, carryPageDocKnown(b3.doc, b3.known, d3), d3, rangeOf(d3, "No setup").from, rangeOf(d3, "sign out").to);
  };
  assert.equal(writeThird({ ...claude, id: "c:2" }).writers.length, 2);
  assert.equal(writeThird({ ...claude, id: "c:2", ownerUserId: "u2" }).writers.length, 3);

  // Page details: summary excerpt, collaborators, faces, and presence
  assert.equal(extractPageSummaryExcerpt("# R\n\n```sh\nx\n```\n\nDeploy **Hub** for [2h](https://e.co).", 160), "Deploy Hub for 2h.");
  assert.equal(extractPageSummaryExcerpt("# Title Only\n\n## Empty", 120), null);

  const rows = buildPageCollaborators({
    present: [
      { state: { user: { id: "u-1", name: "Daniel", color: "#111", kind: "user" }, activity: "editing" } },
      {
        state: {
          user: { name: "antigravity", color: "#9333ea", kind: "agent", conversationId: "conv-42" },
          activity: "writing",
        },
      },
    ],
    presentFace: (s) => ({ kind: s.user?.kind === "agent" ? "agent" : "user", name: s.user?.name ?? "" }),
    awarenessUpdates: [
      {
        revision: 14,
        createdAt: "2026-12-09T07:00:00Z",
        authors: [
          { kind: "agent", id: "ag-1", label: "antigravity" },
          { kind: "agent", id: "a-2", label: "cursor:5" },
        ],
      },
      {
        revision: 12,
        createdAt: "2026-12-09T06:00:00Z",
        authors: [{ kind: "agent", id: "org:codex", label: "Organizer", harness: "codex", ownerUserId: "u-1" }],
      },
      {
        revision: 11,
        createdAt: "2026-12-09T05:00:00Z",
        authors: [{ kind: "user", id: "sys:norn", label: "Norn auto", ownerUserId: "u-1", system: true }],
      },
    ],
    members: [{ userId: "u-1", name: "Daniel", role: "owner" }, { userId: "u-2", name: "Alex", role: "member" }],
    currentUser: { id: "u-1", name: "Daniel" },
    currentUserActivity: "viewing",
    liveOnPage: [{ conversationId: "conv-42", instanceId: "inst-ag", name: "antigravity:1", status: "busy", activity: "editing" }],
  });
  assert.deepEqual(
    rows.map((r) => [r.name, r.status, r.active]),
    [
      ["Daniel", "Editing", true],
      ["antigravity", "Writing", true],
      ["cursor:5", "Edited r14", false],
      ["Organizer", "Edited r12", false],
      ["Norn auto", "Edited r11", false],
      ["Alex", "Member", false],
    ],
  );
  assert.equal(rows[1].instanceId, "inst-ag");
  assert.equal(staticFace(rows[3].face)?.imageUrl, agentFaceUrl("codex"));
  assert.equal(staticFace(rows[4].face)?.imageUrl, XMATRIX_FACE_URL);
  const viewerOnly = buildPageCollaborators({
    present: [],
    presentFace: () => ({ kind: "user", name: "" }),
    awarenessUpdates: [],
    members: [{ userId: "u-1", name: "Daniel", role: "owner" }],
    currentUser: { id: "u-1", name: "Daniel" },
    currentUserActivity: "viewing",
  });
  assert.equal(viewerOnly[0].status, "Online");

  const now = 1_700_000_000_000;
  const fresh = { user: { id: "a-1", name: "agy", kind: "agent", conversationId: "c-1" }, activity: "editing", updatedAt: now - 3e3 };
  const stale = { ...fresh, updatedAt: now - AGENT_LIVE_AWARENESS_FRESH_MS - 5e3 };
  const idleRun = [{ conversationId: "c-1", instanceId: "i-1", name: "agy:2", harness: "agy", status: "idle", activity: "viewing" }];
  assert.deepEqual(
    [
      resolvePageCursorPresence(fresh, [], now),
      resolvePageCursorPresence(stale, [], now),
      resolvePageCursorPresence(fresh, idleRun, now),
      resolvePageCursorPresence(stale, idleRun, now),
    ],
    ["active", null, "active", "idle"],
  );
});

test("page-find, page-header, page-instances, page-tree-move, and page-recent-changes", () => {
  assert.deepEqual(pageFindMatches("Pages hold the plan\nthe plan changes", "PLAN"), [[15, 19], [24, 28]]);
  assert.deepEqual(pageFindMatches("keep  sessions (or 7)", "keep sessions"), [[0, 14]]);
  assert.deepEqual(pageFindMatches("搜索本页面，在本页面搜索", "本页面"), [[2, 5], [7, 10]]);
  assert.deepEqual([pageFindFirstFrom([-200, -10, 40], 0), pageFindFirstFrom([-200, -10], 0), pageFindStep(0, 0, 1)], [2, 0, 0]);
  forAll(3001, 25, (rng) => ({ len: int(rng, 1, 20), idx: int(rng, 0, 19) }), ({ len, idx }) => {
    const i = idx % len;
    assert.equal(pageFindStep(pageFindStep(i, len, 1), len, -1), i);
  });

  const tree = [
    makePage({ pageId: "r", title: "xMatrix" }),
    makePage({ pageId: "m", parentPageId: "r", title: "Design" }),
    makePage({ pageId: "l", parentPageId: "m", title: "Relay" }),
  ];
  assert.deepEqual(buildPageBreadcrumbs("l", tree).map((e) => e.title), ["xMatrix", "Design"]);
  const cyclic = [
    makePage({ pageId: "a", parentPageId: "b" }),
    makePage({ pageId: "b", parentPageId: "a" }),
  ];
  assert.deepEqual(buildPageBreadcrumbs("a", cyclic).map((e) => e.pageId), ["b"]);
  const deep = Array.from({ length: 17 }, (_, i) =>
    makePage({ pageId: String(i), parentPageId: i ? String(i - 1) : "hidden" }),
  );
  assert.equal(buildPageBreadcrumbs("16", deep).length, 16);

  const claude = { instanceId: "i-c", name: "claude:2", harness: "claude", conversationId: "co", status: "busy" };
  const codex = { instanceId: "i-x", name: "codex:1", conversationId: "rev", status: "idle" };
  assert.deepEqual(pageInstances([claude, codex, claude], (id) => (id === "co" ? null : "Rev")).map((x) => x.name), ["codex:1"]);
  assert.equal(instanceCall(claude, "page:p1#plan"), "@claude:2 page:p1#plan");
  assert.equal(instanceMention({ name: "grok:1", conversationId: "D373342D" }), "@grok:1 channel:d373342d");

  const order = (ps) => ps.filter((x) => x.parentPageId === null).sort((a, b) => (a.position < b.position ? -1 : 1)).map((x) => x.pageId);
  const flat = [
    { pageId: "a", parentPageId: null, position: "V", canEdit: true },
    { pageId: "b", parentPageId: null, position: "W", canEdit: true },
    { pageId: "c", parentPageId: null, position: "X", canEdit: true },
    { pageId: "child", parentPageId: "a", position: "V", canEdit: true },
  ];
  assert.deepEqual(order(pageTreeAfterDrop(flat, "c", pageDropAt(flat, "c", "a", "below"))), ["a", "c", "b"]);
  assert.deepEqual(order(pageTreeAfterDrop(flat, "c", pageDropAt(flat, "c", "a", "above"))), ["c", "a", "b"]);
  assert.deepEqual([pageDropAt(flat, "b", "a", "below"), pageDropAt(flat, "a", "child", "below")], [null, null]);

  assert.deepEqual(
    [
      shouldOpenPageInRecentChanges("recent", 2),
      shouldOpenPageInRecentChanges("recent", 1),
      shouldOpenPageInRecentChanges("tree", 12),
    ],
    [true, false, false],
  );
  assert.deepEqual(resolveRecentDiffBaselineRevision({ headRevision: 10, visitSince: 7 }), { baselineRevision: 7, unread: true });
  assert.deepEqual(resolveRecentDiffBaselineRevision({ headRevision: 10, visitSince: 10 }), { baselineRevision: 9, unread: false });
  assert.deepEqual([stepRecentDiffIndex(2, 1, 3), stepRecentDiffIndex(0, -1, 3), stepRecentDiffIndex(0, 1, 0)], [0, 2, 0]);
  const baseMd = "# Guide\n\nSame.\n\n## Lists\n\nMemory defaults to Tree view.\n\nOld rule.";
  const liveMd = "# Guide\n\nSame.\n\n## Lists\n\nMemory defaults to Recent view.\n\nNew paragraph.";
  const baseDoc = markdownToPageDoc(baseMd);
  const liveDoc = markdownToPageDoc(liveMd);
  assert.deepEqual(computeRecentDiffHunks(markdownToPageDoc(""), baseDoc, baseMd), { hunks: [], ready: false });
  const diff = computeRecentDiffHunks(liveDoc, baseDoc, baseMd);
  assert.deepEqual([diff.ready, diff.hunks.length, computeRecentDiffHunks(liveDoc, baseDoc, baseMd).hunks === diff.hunks], [true, 2, true]);
});

test("page-list-model, page-margin-model, and page-overview-model", () => {
  const storage = createMemoryStorage();
  assert.equal(DEFAULT_MEMORY_LIST_MODE, "recent");
  writeMemoryListMode("tree", storage);
  assert.equal(readMemoryListMode(storage), "tree");
  storage.setItem(MEMORY_LIST_MODE_STORAGE_KEY, "invalid");
  assert.equal(readMemoryListMode(storage), "recent");

  const NOW = Date.parse("2026-12-10T12:00:00.000Z");
  const minsAgo = (m) => new Date(NOW - m * 60_000).toISOString();
  const moved = makePage({ pageId: "p-moved", updatedAt: minsAgo(1), lastEditedAt: minsAgo(180) });
  const edited = makePage({ pageId: "p-edited", updatedAt: minsAgo(10), lastEditedAt: minsAgo(10) });
  const discInfo = { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Check", sentAt: minsAgo(5) } };
  const discussed = makePage({ pageId: "p-disc", updatedAt: minsAgo(60), lastEditedAt: minsAgo(60) });
  const ordered = orderRecentPages([moved, edited, discussed], { discussions: new Map([["p-disc", discInfo]]) });
  assert.deepEqual(ordered.map((p) => p.pageId), ["p-disc", "p-edited", "p-moved"]);
  assert.equal(pageActivityAt(discussed, discInfo), minsAgo(5));

  const rich = makePage({
    headRevision: 5,
    lastEditedAt: minsAgo(10),
    lastEditedBy: [{ kind: "agent", id: "codex:1", label: "codex" }],
    latestResult: { revision: 5, kind: "shipped", text: "Header unified", block: null, createdAt: minsAgo(10) },
    summary: { revision: 5, at: minsAgo(10), text: "AI summary" },
  });
  assert.equal(describePageRowMeta(rich, undefined, { now: NOW }).text, "AI summary");
  assert.equal(describePageRowMeta(rich, discInfo, { now: NOW }).kind, "discussion");
  assert.equal(describePageRowMeta({ ...rich, summary: null }, undefined, { now: NOW }).text, "Header unified");
  const noMeta = { ...rich, latestResult: null, summary: null };
  assert.equal(describePageRowMeta(noMeta, undefined, { parentTitle: "工程", now: NOW }).text, "工程 · Edited 10m ago");
  assert.equal(describePageRowMeta({ ...noMeta, lastEditedBy: [] }, undefined, { now: NOW }).text, "Edited 10m ago");

  const treePages = [
    makePage({ pageId: "r", title: "Lambda" }),
    makePage({ pageId: "e", parentPageId: "r", title: "工程" }),
    makePage({ pageId: "s1", parentPageId: "e", title: "现状" }),
    makePage({ pageId: "s2", parentPageId: "r", title: "现状" }),
  ];
  assert.equal(pathLabel(pagePath(new Map(treePages.map((p) => [p.pageId, p])), "s1")), "Lambda › 工程 › 现状");
  assert.equal(duplicatePageTitleSet(treePages).has("现状"), true);
  assert.deepEqual([canPrefetchPageTree("preview", ""), canPrefetchPageTree("sp-1", "tok")], [false, true]);

  // Margin conversations
  const hoursAgo = (h) => new Date(NOW - h * 3_600_000).toISOString();
  const anchor = { quote: "Shipped", from: {}, to: {} };
  const mkLink = (o) => ({
    linkId: `l-${o.conversationId}`,
    pageId: "p",
    blockId: "",
    source: "manual",
    createdAt: hoursAgo(100),
    lastSeenAt: hoursAgo(100),
    anchor: null,
    resolvedAt: null,
    ...o,
  });
  const mkConv = (o) => ({
    conversationId: "c",
    name: "Conv",
    activityAt: hoursAgo(100),
    headSequence: 3,
    readSequence: 3,
    lastMessage: null,
    agents: [],
    ...o,
  });
  const cards = marginConversations({
    now: NOW,
    links: [
      mkLink({ conversationId: "a", blockId: "status" }),
      mkLink({ conversationId: "a", linkId: "disc", blockId: "status", anchor }),
      mkLink({ conversationId: "page-only", blockId: "" }),
      mkLink({ conversationId: "agent", blockId: "status" }),
      mkLink({ conversationId: "unread", blockId: "status" }),
      mkLink({ conversationId: "recent", blockId: "status" }),
      mkLink({ conversationId: "quiet", blockId: "status" }),
      mkLink({ conversationId: "never-read", blockId: "status" }),
      mkLink({ conversationId: "resolved", blockId: "status", anchor, resolvedAt: hoursAgo(50) }),
      mkLink({ conversationId: "hidden" }),
    ],
    conversations: [
      mkConv({ conversationId: "a" }),
      mkConv({ conversationId: "page-only" }),
      mkConv({
        conversationId: "agent",
        agents: [
          { instanceId: "c:2", name: "claude:2", status: "busy", harness: "claude" },
          { instanceId: "c:3", name: "renamed:3", status: "online" },
        ],
      }),
      mkConv({ conversationId: "unread", headSequence: 9, readSequence: 4 }),
      mkConv({ conversationId: "recent", activityAt: hoursAgo(2) }),
      mkConv({ conversationId: "quiet" }),
      mkConv({ conversationId: "never-read", headSequence: 40, readSequence: 0 }),
      mkConv({ conversationId: "resolved" }),
    ],
    live: (id) => (id === "a" ? { name: "Live Name", headSequence: 5, readSequence: 4, agents: [] } : null),
  });
  const byId = new Map(cards.map((c) => [c.conversationId, c]));
  assert.deepEqual(
    [
      byId.has("hidden"),
      byId.get("a").anchor,
      byId.get("page-only").anchor,
      byId.get("unread").unread,
      byId.get("never-read").unread,
      byId.get("quiet").live,
      byId.get("recent").live,
      byId.get("agent").agents[1].face.harness,
      byId.get("resolved").anchor,
    ],
    [false, "text:disc", "page", 5, 0, false, true, null, "block:status"],
  );
  assert.equal(marginConversations({ now: NOW, links: [mkLink({ conversationId: "legacy" })] }).length, 1);
  assert.deepEqual(
    listedMessage({ from: { kind: "user", label: "Ann", userId: "" }, bodyPreview: "", sentAt: hoursAgo(1) }).face,
    { kind: "external", name: "Ann" },
  );
  assert.deepEqual(
    listedMessage({
      from: { kind: "agent", label: "claude:1", instanceId: "c:1", registration: { harness: "claude_code" } },
      bodyPreview: "",
      sentAt: hoursAgo(1),
    }).face,
    { kind: "agent", name: "claude:1", harness: "claude_code", id: "c:1" },
  );

  // Page overview model
  const now = new Date(2026, 10, 28, 22, 0, 0);
  const at = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const res = (pageId, revision, kind, h) => ({
    pageId,
    title: pageId,
    revision,
    kind,
    text: `${kind} ${revision}`,
    block: null,
    createdAt: at(h),
    authors: [],
    conversationIds: [],
  });
  const ovChanges = overviewChanges(
    [{ pageId: "old", updatedAt: at(200) }, { pageId: "today", updatedAt: at(1) }, { pageId: "y", updatedAt: at(30) }],
    { seenAt: at(25) },
    now,
  );
  assert.deepEqual(ovChanges.map((c) => [c.page.pageId, c.fresh]), [["today", true], ["y", false]]);
  assert.deepEqual(
    overviewWindows(new Date(Date.UTC(2026, 10, 28, 21, 56, 34))).map((w) => w.key),
    ["day", "week", "month", "year"],
  );
  const lists = overviewLists({
    seenAt: at(5),
    results: [res("b", 4, "problem", 2), res("c", 1, "problem", 50), res("d", 3, "problem", 60)],
    handled: [
      { pageId: "c", revision: 1, conversationId: null, at: at(1) },
      { pageId: "d", revision: 3, conversationId: "c-1", at: at(1) },
    ],
  });
  assert.deepEqual([lists.problems.map(resultKey), lists.moving.map((m) => resultKey(m.result))], [["b:4"], ["d:3"]]);
  assert.equal(overviewNeedsByAge([{ key: "now", at: at(1) }, { key: "old", at: at(200) }], now).older.length, 1);
  assert.equal(overviewSeenThrough(at(5), [res("a", 1, "shipped", 1)]), at(1));

  const chs = [
    { id: "d", attention: { unreadAttentionCount: 1, lastMessageId: "m-1" } },
    { id: "card", attention: { unreadAttentionCount: 1, lastMessageId: "norn:r1:1" } },
  ];
  assert.deepEqual(overviewWaits(chs, [{ channelId: "card", messageId: "norn:r1:1" }]).map((c) => c.id), ["d"]);
  assert.equal(overviewAttentionKey(chs), "d:1:m-1|card:1:norn:r1:1");
  const needs = overviewNeeds(
    [{ deliveredAt: at(2), card: { ref: "r1" } }],
    [{ id: "w1", attention: { unreadAttentionCount: 1, lastAttentionAt: at(1) } }],
  );
  assert.deepEqual(needs.map((n) => n.key), ["wait:w1", "request:r1"]);
  const [a, b, c] = ["a", "b", "c"].map((id) => ({ id }));
  assert.equal(overviewKept([a, c], (x) => x.id, new Map([["b", { item: b, after: "a" }]])).map((x) => x.id).join(""), "abc");
  assert.notEqual(overviewTreeKey([{ headRevision: 3, summary: null }]), overviewTreeKey([{ headRevision: 4, summary: null }]));
  assert.equal(resultAgent({ authors: [{ kind: "agent", id: "i", label: "codex:2" }] }), "codex:2");
  assert.equal(overviewDigestSignals({ problems: [{ pageId: "p", revision: 1, text: "Err" }], needs: [], changes: [] })[0].kind, "problem");
  assert.equal(
    overviewDigestSignals({
      problems: [],
      needs: [],
      changes: [
        { page: { pageId: "p-1", title: "Relay", summary: { text: "Beta" } }, fresh: true },
        { page: { pageId: "p-2", title: "Old", summary: null }, fresh: false },
      ],
    })[0].text,
    "Relay — Beta",
  );
  assert.deepEqual(overviewDigestSignals({ problems: [], needs: [{ key: "e", text: "  " }], changes: [] }), []);

  const disc = overviewBriefingDiscussion({
    quote: "Verify",
    windowLabel: "7d",
    partLabel: "Providers",
    pageIds: ["p-plan", "p-sec"],
    readablePageIds: new Set(["p-plan", "p-sec"]),
    restricted: (id) => id === "p-sec",
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.equal(disc.restricted, true);
  const leadDisc = overviewBriefingDiscussion({
    quote: "Flat",
    windowLabel: "24h",
    partLabel: null,
    pageIds: ["p1", "p2", "p3", "p4"],
    readablePageIds: new Set(["p1", "p2", "p3", "p4"]),
    restricted: () => false,
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.deepEqual(leadDisc.pageIds, []);
  const callB = { title: "Audit", text: "Check", urgency: "soon", pages: [] };
  assert.equal(
    overviewSuggestedActions([
      { key: "day", label: "24h", read: { state: "written", briefing: { calls: [] } } },
      { key: "week", label: "7d", read: { state: "written", briefing: { calls: [callB] } } },
    ])?.windowKey,
    "week",
  );
  assert.equal(overviewSuggestedActions([{ key: "day", label: "24h", read: { state: "none" } }]), null);

  assert.equal(overviewSystemStatus({ machines: [], workingOn: () => 0, workingAgents: 0, busyMachines: 0 }), null);
  const machineOnly = overviewSystemStatus({
    machines: [
      { id: "m-off", machineId: "off", name: "Studio", status: "offline", activeRuns: 1 },
      { id: "m-busy", machineId: "busy", name: "Server", status: "online", activeRuns: 1 },
    ],
    workingOn: (m) => (m.machineId === "busy" ? 2 : 0),
    workingAgents: 2,
    busyMachines: 1,
  });
  assert.equal(machineOnly.machines[0].name, "Server");
  const matrix = overviewSystemStatus({
    machines: [
      { id: "m1", machineId: "srv", name: "BuildBox", status: "online" },
      { id: "m2", machineId: "ws", name: "Workstation", status: "online" },
      { id: "m3", machineId: "mini", name: "mac-mini", status: "offline" },
    ],
    workingOn: (m) => (m.machineId === "srv" ? 2 : 0),
    workingAgents: 2,
    busyMachines: 1,
    loadAlertOf: (m) => (m.machineId === "srv" ? "CPU 84%" : undefined),
    registrations: [
      { id: "r1", harness: "codex", machineId: "srv", machineName: "BuildBox", online: true, state: "running", working: 2, usagePercent: 62 },
      { id: "r2", harness: "claude", machineId: "srv", machineName: "BuildBox", online: true, state: "attention", working: 0, attentionBrief: "Not signed in" },
      {
        id: "r3",
        harness: "codex",
        machineId: "ws",
        machineName: "Workstation",
        online: true,
        state: "attention",
        working: 0,
        attentionBrief: "5h limit reached",
        usagePercent: 100,
        usageHigh: true,
      },
      { id: "r4", harness: "claude", machineId: "mini", machineName: "mac-mini", online: false, state: "offline", working: 0 },
    ],
  });
  assert.deepEqual(
    [
      matrix.machines[0].cells.codex.label,
      matrix.machines[0].cells.claude.label,
      matrix.machines[0].loadAlert,
      matrix.machines[1].cells.codex.label,
      matrix.machines[2].pausedAgents,
    ],
    ["2 run", "Sign in", "CPU 84%", "Limit", 1],
  );
  assert.deepEqual(
    [
      overviewSystemHarnessShortName("antigravity"),
      overviewSystemCellAttention("Out of quota · window unavailable"),
      overviewSystemCellAttention("Too old for xMatrix: update it"),
    ],
    ["agy", "Limit", "Update"],
  );
  assert.equal(overviewSystemVisibleHarnesses(["a", "b", "c", "d", "e"], 4).hiddenCount, 1);
  const visM = overviewSystemVisibleMachines(
    [
      { id: "1", name: "I1", online: true, working: 0 },
      { id: "2", name: "I2", online: true, working: 0 },
      { id: "3", name: "Off", online: false, working: 0 },
    ],
    2,
  );
  assert.equal(visM.visible[1].name, "Off");

  const live = {
    enabled: true,
    digest: { lead: "Live", items: [], topCall: { title: "Renew", text: "Now" }, updatedAt: "2026-12-18T07:42:00Z" },
  };
  const brief = {
    label: "24h",
    briefing: {
      lead: "B",
      items: [],
      notes: [],
      calls: [{ title: "Approve", text: "Go", urgency: "now", pages: [] }],
      pages: [],
      writtenAt: "2026-12-18T07:00:00Z",
    },
    behind: "writing",
  };
  assert.deepEqual(
    [overviewPhoneSummary(live, brief)?.source, overviewPhoneSummary({ enabled: false, digest: live.digest }, brief)?.source],
    ["live", "briefing"],
  );
  const adminOff = { canManage: true, enabled: false, channelId: null };
  assert.deepEqual(
    [
      canShowLiveOverviewControl({ liveOverview: adminOff, hostname: "xmatrix.page" }),
      canShowLiveOverviewControl({ liveOverview: adminOff, hostname: "beta.xmatrix.page" }),
    ],
    [false, true],
  );
  assert.deepEqual(
    rankLiveOverviewFlowCandidates([
      { id: "closed", spaceId: "sp-1", mode: "closed", name: "Live Overview", updatedAt: "2026-12-18T09:00:00Z" },
      { id: "dream", spaceId: "sp-1", mode: "open", name: "Dream", metadata: { createdBy: "xmatrix-memory-dream" }, updatedAt: "2026-12-18T09:30:00Z" },
      { id: "other", spaceId: "sp-1", mode: "open", name: "Notes", updatedAt: "2026-12-18T09:20:00Z" },
      { id: "live", spaceId: "sp-1", mode: "open", name: "Live Overview（实验）", updatedAt: "2026-12-18T08:00:00Z" },
      { id: "bound", spaceId: "sp-1", mode: "open", name: "Ops", updatedAt: "2026-12-18T07:00:00Z" },
    ], "sp-1", "bound").map((x) => x.id),
    ["bound", "live", "other"],
  );
});
