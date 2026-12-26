"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { makeOnlineInstance, makeTimelineRow } = require("./test-fixtures.cjs");

installTypeScriptRequire();

const {
  EMPTY_HEIGHT_ESTIMATES,
  TAIL_TRIGGER_BUTTON_CLASS_NAME,
  TAIL_TRIGGER_INNER_FLOW_CLASS_NAME,
  TIMELINE_SCROLLER_SETTLING_CLASS_NAME,
  buildMemoryOwnerEligibleIds,
  buildOpeningRowHints,
  computeTimelineRowsAndAttention,
  getPrecomputedTimelineBase,
  hasRichMessageRowsToPrewarm,
  mayStartCommand,
} = require("./timeline-precompute-cache.ts");
const {
  buildTimelineMobileCaretSignature,
  buildTimelineMobileCursorRailItems,
} = require("./timeline-mobile-cursor-rail.ts");
const {
  SEARCH_DESTINATIONS,
  matchingSearchDestinations,
  readRecentSearches,
  rememberRecentSearch,
  searchAuthorParam,
  searchHasFilters,
  searchHighlightParts,
  searchIsRunnable,
  searchRequestFromParams,
  searchRequestKey,
  searchRequestLabel,
  searchRequestParams,
} = require("./workspace-search-model.ts");
const { pageShellActions, parseInternalPageLink } = require("./page-shell-actions.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");
const {
  TIMELINE_HEIGHT_PROBE_ATTRIBUTE,
  beginTimelineSendRise,
  glideTimelineLanding,
  isJustSentRow,
  playSentRowEntrance,
  timelineLayoutMoved,
} = require("./timeline-send-rise.ts");

function withFakeWindow(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const prev = globalThis.window;
  const store = new Map();
  const historyCalls = [];
  const win = {
    location: {
      origin: "https://app.xmatrix.dev",
      href: "https://app.xmatrix.dev/app/team/pages?page=p-1",
      pathname: "/app/team/pages",
      search: "?page=p-1",
      hash: "",
    },
    history: {
      state: null,
      pushState: (_s, _t, url) => {
        historyCalls.push(["push", url]);
        win.location.href = new URL(url, win.location.origin).href;
      },
      replaceState: (_s, _t, url) => {
        historyCalls.push(["replace", url]);
        win.location.href = new URL(url, win.location.origin).href;
      },
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      key: (i) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    },
    matchMedia: () => ({ matches: false }),
  };
  globalThis.window = win;
  const cleanup = () => {
    if (had) globalThis.window = prev;
    else delete globalThis.window;
  };
  try {
    const out = fn({ win, store, historyCalls });
    return out && typeof out.then === "function" ? out.finally(cleanup) : (cleanup(), out);
  } catch (err) {
    cleanup();
    throw err;
  }
}

// ============================================================================
// 1. timeline-precompute-cache.ts
// ============================================================================

test("timeline-precompute-cache command gates, eligibility, hints, and prewarm", () => {
  assert.deepEqual(EMPTY_HEIGHT_ESTIMATES, []);
  assert.ok(TAIL_TRIGGER_BUTTON_CLASS_NAME.includes("cursor-text"));
  assert.ok(TAIL_TRIGGER_INNER_FLOW_CLASS_NAME.includes("flex"));
  assert.ok(TIMELINE_SCROLLER_SETTLING_CLASS_NAME.includes("invisible"));

  const cmdCases = [
    ["", false],
    ["/status", true],
    ["`run`", true],
    [" @claude", true],
    ["@claude check", true],
    ["＠codex review", true],
    ["xmatrix deploy", true],
    ["hello world", false],
  ];
  for (const [text, expected] of cmdCases) {
    assert.equal(mayStartCommand(text), expected);
  }

  const plain = makeTimelineRow("m1", { body: "Plain single line" });
  const rich = makeTimelineRow("m2", { body: "## Heading\n- bullet", attachments: [{ id: "a1" }] });
  const folded = makeTimelineRow("m3", { body: "Folded", autoFold: { groupId: "g1", items: [] } });
  const slip = makeTimelineRow("m4", { body: "PR", githubSlip: { kind: "pull_request" } });
  const conn = makeTimelineRow("m5", {
    body: "Calls",
    connectorCalls: [makeTimelineRow("c1", { body: "/gh" })],
  });
  const act = makeTimelineRow("m6", { id: "activity:1", messageId: "", body: "Joined", isEvent: true });

  assert.deepEqual(
    [...buildMemoryOwnerEligibleIds([plain, rich, folded, slip, conn, act])],
    ["m1", "m2"],
  );

  const hints = buildOpeningRowHints([plain, rich, folded, slip, act]);
  assert.equal(hints[0].isCompactRow, false);
  assert.equal(hints[0].minAttachmentPx, undefined);
  assert.equal(hints[1].minAttachmentPx, 180);
  assert.equal(hints[2].isCompactRow, true);
  assert.equal(hints[3].isCompactRow, true);
  assert.equal(hints[4].isCompactRow, true);

  assert.equal(hasRichMessageRowsToPrewarm([plain, folded, slip, conn, act]), false);
  assert.equal(hasRichMessageRowsToPrewarm([plain, rich]), true);
  const filler = Array.from({ length: 28 }, (_, i) => makeTimelineRow(`p${i}`, { body: `line ${i}` }));
  assert.equal(hasRichMessageRowsToPrewarm([rich, ...filler]), false);
});

test("timeline-precompute-cache memoizes base and switches resting vs active paths", () => {
  const userFace = { kind: "user", id: "user:u1", name: "Alice" };
  const agentFace = { kind: "agent", id: "inst-1", name: "claude" };
  const timeline = [
    makeTimelineRow("m1", {
      author: "@Alice",
      senderKind: "user",
      senderId: "user:u1",
      face: userFace,
      body: "Ask @claude:1 to check",
      mentionReadStatuses: [{ targetId: "agent:inst-1", state: "read" }],
    }),
    makeTimelineRow("m2", {
      author: "claude:1",
      senderKind: "agent",
      senderId: "agent:claude",
      senderInstanceId: "inst-1",
      face: agentFace,
      body: "Done checking.",
      ownedConnectorGroups: [
        { id: "cg-1", connectorCalls: [makeTimelineRow("cc-1", { body: "xmatrix connector gh" })] },
      ],
    }),
    makeTimelineRow("m3", {
      author: "Alice",
      senderId: "user:u1",
      body: "Recalled",
      recalledAt: "2026-12-03T20:01:00.000Z",
    }),
    makeTimelineRow("m4", {
      author: "Alice",
      senderId: "user:u1",
      body: "Failed",
      recalledAt: "2026-12-03T20:02:00.000Z",
      localSave: "failed",
    }),
  ];

  const base = getPrecomputedTimelineBase(timeline);
  assert.equal(getPrecomputedTimelineBase(timeline), base);
  assert.equal(base.hasMentionReadStatuses, true);
  assert.equal(base.restingInvocationScopeMessagesById.has("m1"), true);
  assert.equal(base.timelineSenderNames.get("user:u1"), "Alice");
  assert.equal(base.timelineSenderNames.get("agent:inst-1"), "claude:1");
  assert.equal(base.timelineSenderFaces.get("agent:inst-1"), agentFace);
  assert.equal(base.messageById.has("m3"), false);
  assert.equal(base.visibleTimeline.some((r) => r.messageId === "m4"), true);

  const common = {
    timeline,
    precomputedBase: base,
    inlineComments: base.inlineComments,
    suppressedClientMessageIds: undefined,
    liveInsertSuppressedIds: new Set(),
    inPageMargin: false,
    workingCursors: [],
    evictedWorkingAgentIds: new Set(),
    channel: null,
    rosterKnown: true,
    expandedAutoFoldIds: new Set(),
    cursorDirectory: { names: base.timelineSenderNames, faces: base.timelineSenderFaces },
    workingCursorColors: new Map(),
    viewerUserId: "user:u1",
    hasOlderMessages: false,
    evaluationTraces: undefined,
    heldRowsRef: { current: [] },
  };

  const resting1 = computeTimelineRowsAndAttention(common);
  const resting2 = computeTimelineRowsAndAttention(common);
  assert.equal(resting1.editorIndex, -1);
  assert.equal(resting2.rows.length, resting1.rows.length);

  const stalled = makeOnlineInstance("inst-1", "claude:1", {
    status: "busy",
    runtimeState: { status: "running", issue: { kind: "stalled" } },
  });
  const active = computeTimelineRowsAndAttention({
    ...common,
    liveInsertSuppressedIds: new Set(["m4"]),
    inPageMargin: true,
    channel: { id: "ch-1", presence: { instances: [stalled] } },
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, verb: "thinking", blockId: "m2", since: 10 },
    ],
  });
  assert.equal(active.liveInstanceById.has("inst-1"), true);
  assert.equal(active.stalledInstanceIds.has("inst-1"), true);
  assert.equal(active.rows.some((r) => r.messageId === "m4"), false);
});

// ============================================================================
// 2. timeline-mobile-cursor-rail.ts
// ============================================================================

test("timeline-mobile-cursor-rail builds signatures and projects rail items", () => {
  const rec = (kind, id, name, verb, extra = {}) => ({
    actor: { kind, id, name },
    verb,
    blockId: "b1",
    since: 10,
    ...extra,
  });
  const placed = (instanceId, blockId, color, label, verbText, record, resting, face) => ({
    instanceId,
    blockId,
    descriptor: { color, label, verbText, ...(face ? { face } : {}) },
    record,
    resting,
  });
  const commentCur = (threadId, actorKind, actorId, color, label, verbText, record, resting, entryId) => ({
    threadId,
    ...(entryId ? { entryId } : {}),
    actorKind,
    actorId,
    descriptor: { color, label, verbText },
    record,
    resting,
  });
  const offscreen = (kind, id, active, waitingOnViewer) => ({
    actorKey: `${kind}:${id}`,
    actorKind: kind,
    actorId: id,
    name: id,
    face: { kind, id, name: id },
    color: "#777",
    active,
    waitingOnViewer,
    action: "act",
    blockId: "b0",
  });

  const waitRec = rec("agent", "a2", "codex:1", "waiting", { waitingOn: { kind: "user", id: "u-self" } });
  const input = {
    enabled: true,
    viewerUserId: "u-self",
    agentCursorsByBlock: new Map([
      [
        "b1",
        [
          placed("a1", "b1", "#111", "claude:1", "", rec("agent", "a1", "claude:1", "thinking"), false),
          placed("a-in", "b1", "#222", "gem:1", "read", rec("agent", "a-in", "gem:1", "reading"), true),
        ],
      ],
    ]),
    tailAgentCursors: [
      placed("a2", "b2", "#333", "codex:1", "wait", waitRec, false, { kind: "agent", id: "a2", name: "codex" }),
    ],
    commentCursorsByThread: new Map([
      [
        "t1",
        [
          commentCur(
            "t1", "agent", "a3", "#444", "bot:1", "reply",
            rec("agent", "a3", "bot:1", "thinking"), true, "e1",
          ),
          commentCur("t1", "user", "u-com", "#555", "Fay", "", rec("user", "u-com", "Fay", "editing"), false),
          commentCur("t1", "user", "u-self", "#666", "Me", "type", rec("user", "u-self", "Me", "editing"), false),
        ],
      ],
    ]),
    humanCursorsByBlock: new Map([
      [
        "b1",
        [
          rec("user", "u-other", "Bob", "editing"),
          rec("user", "u-idle", "Cara", "idle"),
          rec("user", "u-self", "Me", "editing"),
        ],
      ],
    ]),
    liveBlockDrafts: [
      { mode: "edit", draftId: "dr-1", blockId: "b3", actor: { kind: "user", id: "u-de", name: "Dan" } },
      { mode: "insert", draftId: "dr-2", afterBlockId: "b4", actor: { kind: "user", id: "u-di", name: "Eve" } },
      { mode: "edit", draftId: "dr-self", blockId: "b1", actor: { kind: "user", id: "u-self", name: "Me" } },
    ],
    aboveOffscreenItems: [
      offscreen("agent", "a-in", true, false),
      offscreen("agent", "a-above", false, false),
      offscreen("user", "u-self", true, false),
    ],
    belowOffscreenItems: [offscreen("agent", "a-below", true, true)],
    mobileCaretPositions: new Map([
      ["agent:a1", { direction: "inside", targetY: 120, inlined: false }],
      ["agent:a-in", { direction: "inside", targetY: 140, inlined: true }],
      ["agent:a2", { direction: "below", targetY: 500, inlined: false }],
      ["agent:a3", { direction: "inside", targetY: 200, inlined: false }],
      ["user:u-com", { direction: "inside", targetY: 210, inlined: false }],
      ["user:u-other", { direction: "inside", targetY: 240, inlined: false }],
      ["user:u-idle", { direction: "inside", targetY: 260, inlined: false }],
      ["user:u-de", { direction: "inside", targetY: 300, inlined: false }],
      ["user:u-di", { direction: "above", targetY: 10, inlined: false }],
      ["user:u-self", { direction: "inside", targetY: 350, inlined: false }],
    ]),
    workingCursorColors: new Map([["user:u-other", "#abc"]]),
    cursorDirectory: { names: new Map(), faces: new Map() },
    localCrdtUserColor: "#def",
    resolveOffscreenActor: (actor) => ({
      name: actor.name || actor.id,
      face: { kind: actor.kind, id: actor.id, name: actor.name || actor.id },
    }),
    resolveRemoteDraftPresentation: (draft) => ({
      label: draft.actor.name,
      face: { kind: "user", id: draft.actor.id, name: draft.actor.name },
      color: "#fed",
    }),
  };

  assert.equal(buildTimelineMobileCaretSignature({ ...input, enabled: false }), "");
  const sig = buildTimelineMobileCaretSignature(input);
  assert.ok(sig.includes("b1:a1:1") && sig.includes("tail:a2:1") && sig.includes("c:t1:agent:a3:0"));
  assert.ok(sig.includes("h:b1:u-other") && sig.includes("d:edit:dr-1:u-de"));

  assert.deepEqual(buildTimelineMobileCursorRailItems({ ...input, enabled: false }), []);
  const byKey = new Map(buildTimelineMobileCursorRailItems(input).map((item) => [item.actorKey, item]));
  assert.equal(byKey.has("agent:a-in"), false);
  assert.equal(byKey.get("agent:a-above")?.priority, 2);
  assert.equal(byKey.get("agent:a-below")?.priority, 5);
  assert.equal(byKey.get("agent:a1")?.priority, 4);
  assert.equal(byKey.get("agent:a2")?.waitingOnViewer, true);
  assert.equal(byKey.get("agent:a3")?.priority, 1);
  assert.equal(byKey.get("user:u-com")?.blockId, "t1");
  assert.equal(byKey.get("user:u-other")?.color, "#abc");
  assert.equal(byKey.get("user:u-idle")?.priority, 1);
  assert.equal(byKey.get("user:u-de")?.statusText, "正在改");
  assert.equal(byKey.get("user:u-di")?.statusText, "正在写");
  assert.equal(byKey.get("user:u-self")?.name, "You");

  const enByKey = new Map(buildTimelineMobileCursorRailItems({ ...input, locale: "en" }).map((item) => [item.actorKey, item]));
  assert.equal(enByKey.get("user:u-de")?.statusText, "Editing");
  assert.equal(enByKey.get("user:u-di")?.statusText, "Writing");
  assert.equal(enByKey.get("user:u-self")?.statusText, "Editing");
});

// ============================================================================
// 3. workspace-search-model.ts
// ============================================================================

test("workspace-search-model serializes queries, recents, destinations, and highlights", () => {
  assert.equal(searchHasFilters({}), false);
  assert.equal(searchHasFilters({ channel: { id: "c1", label: "general" } }), true);
  assert.equal(searchIsRunnable({ text: "   " }), false);
  assert.equal(searchIsRunnable({ text: "", from: { kind: "agent", name: "claude", label: "Claude" } }), true);
  assert.equal(searchAuthorParam({ kind: "user", userId: "u1", label: "Alice" }), "user:u1");
  assert.equal(searchAuthorParam({ kind: "agent", name: "codex", label: "Codex" }), "agent:codex");

  const req = {
    text: "  deploy ",
    channel: { id: "c1", label: "general" },
    from: { kind: "user", userId: "u1", label: "Alice" },
  };
  assert.deepEqual(searchRequestFromParams(searchRequestParams(req)), {
    text: "deploy",
    channel: { id: "c1", label: "general" },
    from: { kind: "user", userId: "u1", label: "Alice" },
  });
  assert.equal(searchRequestLabel(req), "“deploy” in #general from Alice");
  assert.deepEqual(searchRequestFromParams(new URLSearchParams("in=c2&from=agent:claude")), {
    text: "",
    channel: { id: "c2", label: "c2" },
    from: { kind: "agent", name: "claude", label: "claude" },
  });
  assert.equal(searchRequestFromParams(new URLSearchParams("from=bad")).from, undefined);

  withFakeWindow(() => {
    const scope = { userId: "u1", spaceId: "s1" };
    rememberRecentSearch(scope, { text: "  " });
    for (let i = 1; i <= 7; i += 1) rememberRecentSearch(scope, { text: `q-${i}` });
    rememberRecentSearch(scope, { text: "q-3" });
    const recent = readRecentSearches(scope);
    assert.equal(recent.length, 6);
    assert.equal(recent[0].text, "q-3");
    assert.equal(searchRequestKey(recent[1]), "q=q-7");
  });

  assert.ok(SEARCH_DESTINATIONS.length >= 8);
  assert.deepEqual(matchingSearchDestinations(" "), []);
  assert.equal(matchingSearchDestinations("Mem")[0]?.view, "pages");
  assert.equal(matchingSearchDestinations("obsidian")[0]?.view, "import");
  assert.deepEqual(searchHighlightParts("Hello", ""), [{ text: "Hello", match: false }]);
  assert.deepEqual(searchHighlightParts("AbC and abc!", "abc"), [
    { text: "AbC", match: true },
    { text: " and ", match: false },
    { text: "abc", match: true },
    { text: "!", match: false },
  ]);
});

// ============================================================================
// 4. page-shell-actions.ts & timeline-send-rise.ts
// ============================================================================

test("page-shell-actions parses internal links and coordinates navigation and co-writing", async () => {
  const base = "https://app.xmatrix.dev/app/team/pages";
  assert.equal(parseInternalPageLink("://bad", "not-a-url"), null);
  assert.equal(parseInternalPageLink("https://evil.example/app/team/pages?page=p1", base), null);
  assert.equal(parseInternalPageLink("/app/team/messages", base), null);
  assert.equal(parseInternalPageLink("/app/team/pages", base), null);
  assert.deepEqual(parseInternalPageLink("/app/my%20space/pages?page=p-9#sec-1", base), {
    spaceKey: "my space",
    pageId: "p-9",
    hash: "#sec-1",
  });
  assert.equal(parseInternalPageLink("/app/%E0%A4%A/pages?page=p-2", base)?.spaceKey, "%E0%A4%A");
  assert.deepEqual(parseInternalPageLink("page:b44314ae-d6ad-4874-98dd-a86efada743a", base), {
    spaceKey: null,
    pageId: "b44314ae-d6ad-4874-98dd-a86efada743a",
  });
  assert.deepEqual(parseInternalPageLink("page:b44314ae-d6ad-4874-98dd-a86efada743a#status", base), {
    spaceKey: null,
    pageId: "b44314ae-d6ad-4874-98dd-a86efada743a",
    hash: "#status",
  });
  const shortUrl = "https://app.xmatrix.dev/p/AbCdEf123456#blk";
  assert.deepEqual(parseInternalPageLink(shortUrl, base, ["https://app.xmatrix.dev"]), {
    spaceKey: null,
    pageId: null,
    publicId: "abcdef123456",
    hash: "#blk",
  });

  await withFakeWindow(async ({ historyCalls }) => {
    const events = [];
    const spaces = [{ id: "sp-1", slug: "team" }, { id: "sp-2", slug: "eng" }];
    let view = "messages";
    let selectedPageId = null;
    let selectedChannelId = null;
    const makeActions = (overrides = {}) =>
      pageShellActions({
        token: "tok-1",
        user: { name: "Alice", email: "alice@example.com" },
        beginConversation: async (r) => {
          const channel = { id: "ch-new", name: r.name };
          return { channel, created: Promise.resolve(channel) };
        },
        view,
        selectedPageId,
        selectedChannelId,
        currentSpaceId: "sp-1",
        spaces,
        setView: (v) => { view = v; },
        setSelectedPageId: (id) => { selectedPageId = id; },
        setSelectedChannelId: (id) => { selectedChannelId = id; },
        setBrowserPath: (p) => events.push(["path", p]),
        setBrowserHash: (h) => events.push(["hash", h]),
        setWorkingSpaceId: (s) => events.push(["space", s]),
        setPendingExplicitSpaceId: (s) => events.push(["pending", s]),
        focusComposer: (id) => events.push(["focus", id]),
        seedComposer: (id, seed) => events.push(["seed", id, seed.quote?.text]),
        jumpToMessage: (cid, mid, seq) => events.push(["jump", cid, mid, seq]),
        deliver: async (_ch, body) => (events.push(["deliver", body]), "msg-sent"),
        ...overrides,
      });

    const transitions = [];
    const actions = makeActions({
      runMobileScreenTransition: (dir, u) => {
        transitions.push(dir);
        u();
      },
    });
    actions.openPage("p-1", { spaceId: "sp-2", hash: "heading-1" });
    assert.deepEqual(transitions, ["forward"]);
    assert.ok(events.some((e) => e[0] === "hash" && e[1] === "#heading-1"));

    makeActions().openPageConversation("ch-1", { focus: true, at: { messageId: "m1", sequence: 3 } });
    makeActions().openPageConversation("ch-2");
    makeActions().closePageConversation();
    assert.equal(selectedChannelId, null);
    assert.equal(actions.internalPageLink("/app/team/pages?page=p-7", base), "p-7");
    assert.equal(actions.internalPageLink("https://other.test/app/team/pages?page=p-7", base), null);
    const unauth = await makeActions({ token: null }).startPageConversation({
      spaceId: "sp-1",
      pageId: "p-1",
      name: "D",
      restricted: false,
    });
    assert.equal(unauth, null);

    const origLink = pageApi.link;
    const origCoWrite = pageApi.startCoWriting;
    let linkCount = 0;
    let coWriteCount = 0;
    pageApi.link = async () => ((linkCount += 1), {});
    pageApi.startCoWriting = async () => ((coWriteCount += 1), {});
    try {
      const planned = [];
      const sent = [];
      const cid = await makeActions().startPageConversation(
        { spaceId: "sp-1", pageId: "p-1", pageIds: ["p-1", "p-2"], blockId: "b-1", name: "Rev", restricted: true },
        {
          firstMessage: "Co-write",
          quote: { text: "q" },
          coWrite: true,
          planned: (id) => planned.push(id),
          sent: (m) => sent.push(m),
        },
      );
      assert.equal(cid, "ch-new");
      assert.deepEqual(planned, ["ch-new"]);
      assert.deepEqual(sent, ["msg-sent"]);
      assert.equal(linkCount, 2);
      assert.equal(coWriteCount, 1);

      pageApi.link = async () => { throw new Error("link failed"); };
      await assert.rejects(
        () => makeActions().startPageConversation(
          { spaceId: "sp-1", pageId: "p-1", name: "F", restricted: false },
          { existing: { id: "ch-fail", name: "F" } },
        ),
        /link failed/,
      );
      assert.equal(selectedChannelId, null);
    } finally {
      pageApi.link = origLink;
      pageApi.startCoWriting = origCoWrite;
    }

    actions.closePage({ toFlow: true });
    assert.equal(view, "messages");
    makeActions().closePage();
    assert.ok(historyCalls.length > 0);
  });
});

test("timeline-send-rise predicates and paused-rise hooks handle fresh rows and landing", () => {
  assert.equal(TIMELINE_HEIGHT_PROBE_ATTRIBUTE, "data-timeline-height-probe");
  const nowIso = new Date().toISOString();
  const staleIso = new Date(Date.now() - 10_000).toISOString();
  assert.equal(isJustSentRow({ own: true, sendStatus: "pending", sentAt: nowIso }), true);
  assert.equal(isJustSentRow({ own: false, sendStatus: "pending", sentAt: nowIso }), false);
  assert.equal(isJustSentRow({ own: true, sendStatus: "sent", sentAt: nowIso }), false);
  assert.equal(isJustSentRow({ own: true, sendStatus: "pending", sentAt: staleIso }), false);

  const mockRoot = {
    scrollTop: 100,
    clientHeight: 400,
    querySelector: () => ({ parentElement: { style: { overflow: "" } } }),
  };
  timelineLayoutMoved(null);
  timelineLayoutMoved(mockRoot);
  playSentRowEntrance(mockRoot, {});
  beginTimelineSendRise(mockRoot);
  let landed = 0;
  glideTimelineLanding(mockRoot, () => { landed += 1; }, 50);
  assert.equal(landed, 1);
});
