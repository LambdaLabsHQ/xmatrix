const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { canShowLiveOverviewControl, overviewAttentionKey, overviewBriefingDiscussion, overviewChanges, overviewDigestSignals, overviewKept, overviewLists, overviewNeeds, overviewNeedsByAge,
  overviewPhoneSummary, overviewSeenThrough, overviewSuggestedActions, overviewSystemCellAttention,
  overviewSystemHarnessShortName, overviewSystemStatus, overviewSystemVisibleHarnesses,
  overviewSystemVisibleMachines, overviewTreeKey, overviewWaits, overviewWindows,
  rankLiveOverviewFlowCandidates, resultAgent, resultKey } = require("./page-overview-model.ts");

const now = new Date(2026, 10, 28, 22, 0, 0);
const at = (hoursAgo) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
const result = (pageId, revision, kind, hoursAgo) => ({ pageId, title: pageId, revision, kind, text: `${kind} ${revision}`,
  block: null, createdAt: at(hoursAgo), authors: [], conversationIds: [] });

test("the pages that changed are those whose head moved within the week, the newest first", () => {
  const page = (pageId, hoursAgo) => ({ pageId, updatedAt: at(hoursAgo) });
  const pages = [page("old", 24 * 8), page("yesterday", 30), page("today", 1), page("late-yesterday", 23), page("edge", 24 * 7 - 1)];
  const changes = overviewChanges(pages, { seenAt: at(25) }, now);
  assert.deepEqual(changes.map((change) => change.page.pageId), ["today", "late-yesterday", "yesterday", "edge"],
    "a page that last changed more than a week ago is not counted");
  assert.deepEqual(changes.map((change) => change.fresh), [true, true, false, false], "fresh is after the reader last looked");
  assert.equal(changes[0].at, at(1));
  assert.deepEqual(overviewChanges(pages, { seenAt: null }, now).map((change) => change.fresh), [true, true, true, true],
    "before their first look everything is");
  assert.deepEqual(overviewChanges([], { seenAt: null }, now), []);
});

test("the Overview's stretches are a pyramid: the last 24 hours, 7 days, 30 days and year, each ending with the hour", () => {
  const moment = new Date(Date.UTC(2026, 10, 28, 21, 56, 34));
  const windows = overviewWindows(moment);
  assert.deepEqual(windows.map((window) => window.key), ["day", "week", "month", "year"]);
  assert.deepEqual(windows.map((window) => (Date.parse(window.to) - Date.parse(window.from)) / 3_600_000), [24, 168, 720, 8760]);
  for (const window of windows) assert.equal(window.to, "2026-11-28T22:00:00.000Z");
  assert.equal(windows[0].from, "2026-11-27T22:00:00.000Z", "each is whole: none is what is left of another");
  // The same all that hour, so what is written for it is found again; the next hour, the next ones.
  assert.deepEqual(overviewWindows(new Date(Date.UTC(2026, 10, 28, 21, 0, 0))), windows);
  assert.equal(overviewWindows(new Date(Date.UTC(2026, 10, 28, 22, 0, 0)))[0].to, "2026-11-28T23:00:00.000Z");
});

test("a problem waits until it is handled, whenever in the week it came", () => {
  const overview = { seenAt: at(5),
    results: [result("a", 9, "shipped", 1), result("b", 4, "problem", 2), result("a", 8, "problem", 30),
      result("c", 2, "decided", 40), result("c", 1, "problem", 50), result("d", 3, "problem", 60)],
    handled: [{ pageId: "c", revision: 1, conversationId: null, at: at(1) },
      { pageId: "d", revision: 3, conversationId: "conversation-1", at: at(1) }] };
  const lists = overviewLists(overview);
  assert.deepEqual(lists.problems.map(resultKey), ["b:4", "a:8"], "one checked off is not listed");
  assert.deepEqual(lists.moving.map((item) => [resultKey(item.result), item.conversationId]), [["d:3", "conversation-1"]],
    "one they answered is in motion, with where they answered");
});

test("what was asked before the week is kept apart from what was asked within it", () => {
  const need = (key, hoursAgo) => ({ key, at: hoursAgo === null ? "" : at(hoursAgo) });
  const { recent, older } = overviewNeedsByAge([need("now", 1), need("six-days", 24 * 6), need("eight-days", 24 * 8),
    need("weeks", 24 * 30), need("undated", null)], now);
  assert.deepEqual(recent.map((item) => item.key), ["now", "six-days", "undated"]);
  assert.deepEqual(older.map((item) => item.key), ["eight-days", "weeks"]);
  assert.deepEqual(overviewNeedsByAge([], now), { recent: [], older: [] });
});

test("leaving moves what the reader has seen to the newest result they were shown, never back", () => {
  assert.equal(overviewSeenThrough(at(5), [result("a", 1, "shipped", 3), result("a", 2, "fixed", 1)]), at(1));
  assert.equal(overviewSeenThrough(at(1), [result("a", 1, "shipped", 3)]), null);
  assert.equal(overviewSeenThrough(null, [result("a", 1, "shipped", 3)]), at(3));
  assert.equal(overviewSeenThrough(at(5), []), null);
});

test("a conversation that waits on the reader is listed once: a request's card is that conversation's wait", () => {
  const channel = (id, count, lastMessageId) => ({ id, attention: { unreadAttentionCount: count, lastMessageId } });
  const channels = [channel("quiet", 0), channel("declared", 1, "m-1"), channel("card", 1, "norn:r1:1"),
    channel("both", 2, "norn:r2:1"), channel("card-then-wait", 1, "m-9"), { id: "none" }];
  const requests = [{ channelId: "card", messageId: "norn:r1:1" }, { channelId: "both", messageId: "norn:r2:1" },
    { channelId: "card-then-wait", messageId: "norn:r3:1" }];
  assert.deepEqual(overviewWaits(channels, requests).map((item) => item.id), ["declared", "both", "card-then-wait"]);
  assert.deepEqual(overviewWaits(channels, []).map((item) => item.id), ["declared", "card", "both", "card-then-wait"]);
  assert.equal(overviewAttentionKey(channels), "declared:1:m-1|card:1:norn:r1:1|both:2:norn:r2:1|card-then-wait:1:m-9");
  assert.notEqual(overviewAttentionKey(channels), overviewAttentionKey([...channels, channel("new", 1, "m-2")]));
  assert.equal(overviewAttentionKey([channel("quiet", 0), { id: "none" }]), "");
});

test("what waits on the reader is one list, the newest first, each with when it was asked", () => {
  const request = (ref, hoursAgo) => ({ deliveredAt: at(hoursAgo), card: { ref } });
  const wait = (id, hoursAgo, shape = "message") => ({ id, attention: shape === "message"
    ? { unreadAttentionCount: 1, lastMessage: { sentAt: at(hoursAgo) } } : { unreadAttentionCount: 1, lastAttentionAt: at(hoursAgo) } });
  const needs = overviewNeeds([request("r-old", 24 * 14), request("r-new", 1), request("r-mid", 30)],
    [wait("c-newest", 0.5), wait("c-old", 24 * 3, "attention"), { id: "c-undated", attention: { unreadAttentionCount: 1 } }]);
  assert.deepEqual(needs.map((need) => need.key),
    ["wait:c-newest", "request:r-new", "request:r-mid", "wait:c-old", "request:r-old", "wait:c-undated"]);
  assert.deepEqual(needs.map((need) => need.kind), ["wait", "request", "request", "wait", "request", "wait"]);
  assert.equal(needs[1].at, at(1));
  assert.equal(needs[3].at, at(24 * 3), "a wait without its message is dated by when it began to wait");
  assert.deepEqual(overviewNeeds([], []), []);
});

test("what the reader handled here keeps its place after the list lets it go", () => {
  const keyOf = (item) => item.id;
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => ({ id }));
  const handled = (...entries) => new Map(entries.map(([item, after]) => [item.id, { item, after }]));
  const ids = (items) => items.map(keyOf).join("");
  assert.equal(ids(overviewKept([a, b, c], keyOf, new Map())), "abc");
  assert.equal(ids(overviewKept([a, b, c], keyOf, handled([b, "a"]))), "abc", "still listed: it stands once");
  assert.equal(ids(overviewKept([a, c], keyOf, handled([b, "a"]))), "abc");
  assert.equal(ids(overviewKept([b, c], keyOf, handled([a, null]))), "abc", "the first stays first");
  assert.equal(ids(overviewKept([c], keyOf, handled([b, "a"], [a, null]))), "abc", "handled in any order");
  assert.equal(ids(overviewKept([c], keyOf, handled([a, null], [b, "a"]))), "abc");
  assert.equal(ids(overviewKept([d, a, c], keyOf, handled([b, "a"]))), "dabc", "what arrives meanwhile takes its own place");
  assert.equal(ids(overviewKept([], keyOf, handled([a, null], [b, "a"], [c, "b"]))), "abc", "a list worked to its end");
});

test("the tree key moves with a page's head and with its summary, which a result is written with", () => {
  const pages = [{ headRevision: 3, summary: { revision: 3 } }, { headRevision: 7, summary: null }];
  const key = overviewTreeKey(pages);
  assert.equal(overviewTreeKey([...pages]), key);
  assert.notEqual(overviewTreeKey([pages[0], { headRevision: 8, summary: null }]), key);
  assert.notEqual(overviewTreeKey([pages[0], { headRevision: 7, summary: { revision: 7 } }]), key);
  assert.notEqual(overviewTreeKey([pages[0]]), key);
});

test("a result's Agent is the one that made the change, by its address", () => {
  assert.equal(resultAgent({ authors: [{ kind: "user", id: "u", label: "Daniel" }, { kind: "agent", id: "i", label: "codex:2" }] }), "codex:2");
  assert.equal(resultAgent({ authors: [{ kind: "user", id: "u", label: "Daniel" }] }), null);
});

test("phone digest fallback signals prioritize problems, then recent needs, then fresh changed pages", () => {
  const problems = [{ pageId: "p-1", revision: 4, text: "Import fails on files over 10 MB" }];
  const needs = [{ key: "request:r1", text: "Publish the changelog today?" }, { key: "wait:c1", text: "Which headline ships?" }];
  const changes = [
    { page: { pageId: "p-1", title: "Relay", summary: { text: "Search is on beta" } }, fresh: true },
    { page: { pageId: "p-2", title: "Old", summary: { text: "Already seen" } }, fresh: false },
  ];
  assert.deepEqual(overviewDigestSignals({ problems, needs, changes }), [
    { key: "problem:p-1:4", kind: "problem", text: "Import fails on files over 10 MB" },
    { key: "request:r1", kind: "need", text: "Publish the changelog today?" },
  ]);
  assert.deepEqual(overviewDigestSignals({ problems: [], needs: [], changes }), [
    { key: "change:p-1", kind: "change", text: "Relay — Search is on beta" },
  ]);
  assert.deepEqual(overviewDigestSignals({ problems: [], needs: [], changes: [{ page: { pageId: "p-3", title: "Notes", summary: null }, fresh: true }] }), [
    { key: "change:p-3", kind: "change", text: "Notes" },
  ]);
  assert.deepEqual(overviewDigestSignals({ problems: [], needs: [{ key: "empty", text: "   " }], changes: [] }), []);
});

test("a briefing text selection seeds a discussion with its quote, readable cited pages, and restricted mode", () => {
  const readable = new Set(["p-relay", "p-plan", "p-secret"]);
  const restricted = (id) => id === "p-secret";
  const fromItem = overviewBriefingDiscussion({
    quote: "  Search went to beta\n  and nobody new came. ",
    windowLabel: "Last 24 hours",
    partLabel: "Relay",
    pageIds: ["p-relay", "p-gone", "p-relay"],
    readablePageIds: readable,
    restricted,
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.equal(fromItem.name, "“Search went to beta and nobody new came.”");
  assert.equal(fromItem.pageId, "p-relay");
  assert.deepEqual(fromItem.pageIds, ["p-relay"]);
  assert.equal(fromItem.restricted, false);
  assert.equal(fromItem.autoName, true);
  assert.deepEqual(fromItem.quote, {
    text: "Search went to beta\n  and nobody new came.",
    label: "Overview · Last 24 hours · Relay",
    href: "https://xmatrix.sh/app/s/pages?page=overview",
    anchored: false,
  });

  // Any restricted cited page marks the conversation closed.
  const secret = overviewBriefingDiscussion({
    quote: "Verify Gemini routing",
    windowLabel: "Last 7 days",
    partLabel: "Providers",
    pageIds: ["p-plan", "p-secret"],
    readablePageIds: readable,
    restricted,
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.equal(secret.restricted, true);
  assert.deepEqual(secret.pageIds, ["p-plan", "p-secret"]);

  // Selecting in lead (no cited pages) or spanning >3 pages leaves page linking to the conversation itself.
  const fromLead = overviewBriefingDiscussion({
    quote: "Sign-ups are flat.",
    windowLabel: "Last 24 hours",
    partLabel: null,
    pageIds: [],
    readablePageIds: readable,
    restricted,
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.equal(fromLead.pageId, undefined);
  assert.deepEqual(fromLead.pageIds, []);
  assert.equal(fromLead.quote.label, "Overview · Last 24 hours");

  const tooMany = overviewBriefingDiscussion({
    quote: "Whole week summary",
    windowLabel: "Last 7 days",
    pageIds: ["p-1", "p-2", "p-3", "p-4"],
    readablePageIds: new Set(["p-1", "p-2", "p-3", "p-4"]),
    restricted: () => false,
    overviewUrl: "https://xmatrix.sh/app/s/pages?page=overview",
  });
  assert.deepEqual(tooMany.pageIds, []);
});

test("suggested actions are lifted once from the freshest written stretch that has them", () => {
  const callA = { title: "Pick launch date", text: "Two weeks open.", urgency: "now", pages: ["p-plan"] };
  const callB = { title: "Audit routing", text: "Check billing.", urgency: "soon", pages: ["p-relay"] };
  const written = (calls) => ({ state: "written", briefing: { lead: null, items: [], notes: [], calls, pages: [], writtenAt: at(1) } });

  const fromDay = overviewSuggestedActions([
    { key: "day", label: "Last 24 hours", read: written([callA]) },
    { key: "week", label: "Last 7 days", read: written([callB]) },
  ]);
  assert.deepEqual(fromDay, { windowKey: "day", windowLabel: "Last 24 hours", calls: [callA] });

  const fallbackWeek = overviewSuggestedActions([
    { key: "day", label: "Last 24 hours", read: written([]) },
    { key: "week", label: "Last 7 days", read: written([callB]) },
  ]);
  assert.deepEqual(fallbackWeek, { windowKey: "week", windowLabel: "Last 7 days", calls: [callB] });

  assert.equal(overviewSuggestedActions([
    { key: "day", label: "Last 24 hours", read: { state: "none" } },
    { key: "week", label: "Last 7 days", read: undefined },
  ]), null);
});

test("overview system status builds a paper mini matrix with rich cell states and preserves offline/attention machines", () => {
  assert.equal(overviewSystemStatus({ machines: [], workingOn: () => 0, workingAgents: 0, busyMachines: 0 }), null);

  // Machine-only fallback (no registrations loaded yet).
  const machineOnly = overviewSystemStatus({
    machines: [
      { id: "m-off", machineId: "mac-off", name: "Studio", status: "offline", activeRuns: 2 },
      { id: "m-idle", machineId: "mac-idle", name: "Alpha", status: "online", activeRuns: 0 },
      { id: "m-busy", machineId: "mac-busy", name: "Server", status: "online", activeRuns: 1 },
    ],
    workingOn: (machine) => (machine.machineId === "mac-busy" ? 3 : 0),
    workingAgents: 3,
    busyMachines: 1,
  });
  assert.deepEqual(machineOnly, {
    onlineMachines: 2,
    totalMachines: 3,
    workingAgents: 3,
    busyMachines: 1,
    attentionCount: 0,
    harnesses: [],
    machines: [
      { id: "mac-busy", name: "Server", online: true, working: 3 },
      { id: "mac-idle", name: "Alpha", online: true, working: 0 },
      { id: "mac-off", name: "Studio", online: false, working: 0 },
    ],
  });

  // Full Agent × Machine mini matrix with usage bars, attention labels, load alerts, and offline paused count.
  const matrix = overviewSystemStatus({
    machines: [
      { id: "m-work", machineId: "ws", name: "Workstation", status: "online" },
      { id: "m-lap", machineId: "lap", name: "Laptop", status: "online" },
      { id: "m-srv", machineId: "srv", name: "srv2006562", status: "online" },
      { id: "m-off", machineId: "mini", name: "mac-mini", status: "offline" },
    ],
    workingOn: (machine) => (machine.machineId === "srv" ? 2 : 0),
    workingAgents: 2,
    busyMachines: 1,
    loadAlertOf: (machine) => (machine.machineId === "srv" ? "CPU 84%" : undefined),
    registrations: [
      { id: "r1", harness: "codex", machineId: "srv", machineName: "srv2006562", online: true, state: "running", working: 2, usagePercent: 62, detail: "2 working in #overview" },
      { id: "r2", harness: "claude", machineId: "srv", machineName: "srv2006562", online: true, state: "running", working: 0, usagePercent: 34, detail: "Ready" },
      { id: "r3", harness: "antigravity", machineId: "srv", machineName: "srv2006562", online: true, state: "running", working: 0, detail: "Ready" },
      { id: "r4", harness: "claude", machineId: "lap", machineName: "Laptop", online: true, state: "attention", working: 0, attentionBrief: "Not signed in", detail: "Not signed in" },
      { id: "r5", harness: "codex", machineId: "ws", machineName: "Workstation", online: true, state: "attention", working: 0, attentionBrief: "5h limit reached", usagePercent: 100, usageHigh: true, detail: "5h limit reached" },
      { id: "r6", harness: "claude", machineId: "mini", machineName: "mac-mini", online: false, state: "offline", working: 0, detail: "Offline" },
      { id: "r7", harness: "codex", machineId: "mini", machineName: "mac-mini", online: false, state: "offline", working: 0, detail: "Offline" },
    ],
  });
  assert.ok(matrix);
  assert.deepEqual(matrix.harnesses, ["codex", "claude", "antigravity"]);
  assert.equal(matrix.attentionCount, 2);
  assert.equal(matrix.onlineMachines, 3);
  assert.equal(matrix.totalMachines, 4);
  assert.deepEqual(matrix.machines.map((m) => m.name), ["srv2006562", "Laptop", "Workstation", "mac-mini"]);
  assert.equal(matrix.machines[0].loadAlert, "CPU 84%");
  assert.equal(matrix.machines[0].cells.codex.kind, "working");
  assert.equal(matrix.machines[0].cells.codex.label, "2 run");
  assert.equal(matrix.machines[0].cells.codex.usagePercent, 62);
  assert.equal(matrix.machines[0].cells.claude.usagePercent, 34);
  assert.equal(matrix.machines[0].cells.antigravity.label, "Ready");
  assert.equal(matrix.machines[1].cells.claude.kind, "attention");
  assert.equal(matrix.machines[1].cells.claude.label, "Sign in");
  assert.equal(matrix.machines[1].cells.codex.kind, "absent");
  assert.equal(matrix.machines[2].cells.codex.label, "Limit");
  assert.equal(matrix.machines[3].pausedAgents, 2);

  // Helpers: short harness labels, attention phrases, and overflow slicing never dropping offline/attention machines.
  assert.equal(overviewSystemHarnessShortName("antigravity"), "agy");
  assert.equal(overviewSystemHarnessShortName("codex"), "codex");
  assert.equal(overviewSystemCellAttention("Out of quota · window unavailable"), "Limit");
  assert.equal(overviewSystemCellAttention("Too old for xMatrix: update it"), "Update");
  assert.deepEqual(overviewSystemVisibleHarnesses(["a", "b", "c", "d", "e"], 4), {
    visible: ["a", "b", "c", "d"],
    hiddenCount: 1,
  });
  const sliced = overviewSystemVisibleMachines([
    { id: "1", name: "Idle1", online: true, working: 0 },
    { id: "2", name: "Idle2", online: true, working: 0 },
    { id: "3", name: "Idle3", online: true, working: 0 },
    { id: "4", name: "Idle4", online: true, working: 0 },
    { id: "5", name: "Offline1", online: false, working: 0 },
  ], 4);
  assert.deepEqual(sliced.visible.map((m) => m.name), ["Idle1", "Idle2", "Idle3", "Offline1"]);
  assert.equal(sliced.hiddenCount, 1);
});

test("overviewPhoneSummary prefers enabled Live Overview digest and falls back to briefing when disabled", () => {
  const briefing = {
    label: "Last 24 hours",
    briefing: {
      lead: "Briefing lead",
      items: [{ topic: "Topic", tone: "note", figures: [], body: "Detail", pages: [] }],
      notes: [],
      calls: [{ title: "Approve release", text: "Ready", urgency: "now", pages: [] }],
      pages: [],
      writtenAt: "2026-12-18T07:00:00.000Z",
    },
    behind: "writing",
  };
  const live = {
    enabled: true,
    digest: {
      lead: "Live decision lead",
      items: [{ topic: "X renewal", tone: "risk", figures: ["$46.73"], body: "Decide before 12-19", channelIds: [], pageIds: [] }],
      topCall: { title: "X renewal", text: "Decide before 12-19" },
      updatedAt: "2026-12-18T07:42:00.000Z",
    },
  };
  const liveSelected = overviewPhoneSummary(live, briefing);
  assert.equal(liveSelected?.source, "live");
  assert.equal(liveSelected?.label, "Live Overview");
  assert.equal(liveSelected?.topCallTitle, "X renewal");
  assert.equal(liveSelected?.writtenAt, "2026-12-18T07:42:00.000Z");

  const fallback = overviewPhoneSummary({ enabled: false, digest: live.digest }, briefing);
  assert.equal(fallback?.source, "briefing");
  assert.equal(fallback?.label, "Last 24 hours");
  assert.equal(fallback?.topCallTitle, "Approve release");
  assert.equal(fallback?.updating, true);

  assert.equal(overviewPhoneSummary(null, null), null);
});

test("canShowLiveOverviewControl gates unconfigured stable Spaces while exposing beta and configured Spaces to admins", () => {
  const adminOff = { canManage: true, enabled: false, channelId: null };
  const memberOff = { canManage: false, enabled: false, channelId: null };
  assert.equal(canShowLiveOverviewControl({ liveOverview: adminOff, hostname: "xmatrix.page" }), false);
  assert.equal(canShowLiveOverviewControl({ liveOverview: adminOff, hostname: "beta.xmatrix.page" }), true);
  assert.equal(canShowLiveOverviewControl({ liveOverview: adminOff, hostname: "localhost" }), true);
  assert.equal(canShowLiveOverviewControl({ liveOverview: memberOff, hostname: "beta.xmatrix.page" }), false);
  assert.equal(canShowLiveOverviewControl({ liveOverview: { canManage: true, enabled: true, channelId: "ch-1" }, hostname: "xmatrix.page" }), true);
});

test("rankLiveOverviewFlowCandidates prioritizes bound and Live Overview open Flows and excludes closed/Dream Flows", () => {
  const ranked = rankLiveOverviewFlowCandidates([
    { id: "closed-1", spaceId: "sp-1", mode: "closed", name: "Live Overview secret", updatedAt: "2026-12-18T09:00:00Z" },
    { id: "dream-1", spaceId: "sp-1", mode: "open", name: "Memory Dream", metadata: { createdBy: "xmatrix-memory-dream" }, updatedAt: "2026-12-18T09:30:00Z" },
    { id: "other-1", spaceId: "sp-1", mode: "open", name: "Release notes", updatedAt: "2026-12-18T09:20:00Z" },
    { id: "live-1", spaceId: "sp-1", mode: "open", name: "Live Overview（实验）", updatedAt: "2026-12-18T08:00:00Z" },
    { id: "bound-1", spaceId: "sp-1", mode: "open", name: "Ops board", updatedAt: "2026-12-18T07:00:00Z" },
  ], "sp-1", "bound-1");
  assert.deepEqual(ranked.map((ch) => ch.id), ["bound-1", "live-1", "other-1"]);
});

test("Live Overview Flow suppresses inline Memory diff cards and styles opening lead blockquotes", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const timelineSrc = fs.readFileSync(path.join(__dirname, "../dashboard/use-flow-document.tsx"), "utf8");
  assert.match(timelineSrc, /isLiveOverviewTimeline\(channel,\s*space\?\.metadata,\s*timeline\)/u);
  assert.match(timelineSrc, /useMessagePageEdits\(\s*isLiveOverviewFlow\s*\?\s*null\s*:\s*\(channel\?\.id\s*\?\?\s*null\)/u);
  assert.match(timelineSrc, /suppressMemoryEmbeds:\s*isLiveOverviewFlow/u);

  const livePanelSrc = fs.readFileSync(path.join(__dirname, "page-overview-live.tsx"), "utf8");
  assert.match(livePanelSrc, /\[&_blockquote\]:rounded-2xl/u);
});
