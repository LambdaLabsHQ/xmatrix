"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const {
  agentFailureEvidence,
  mergeCommandResult,
  notionMigrationSpaceId,
  parseAgentControlInvocations,
  parseAgentInterruptInvocation,
} = require("@xmatrix/protocol");
const { CHANNEL_LIVE_WATCH_MS } = require("@xmatrix/protocol/connections/human");

const {
  githubFeatureCommand,
  githubSubscriptionFeatures,
  githubSubscriptionRepository,
  githubToggledFeatures,
  githubUnsubscribeCommand,
} = require("./channel-connector-commands.ts");
const {
  absoluteChannelDocumentUrl,
  absoluteChannelUrl,
  channelAppPath,
  exactChannelIdFromRouteKey,
  parseInternalChannelLink,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
  spaceAppPath,
  spaceRouteKey,
  syncChannelShareSnapshot,
} = require("./channel-links.ts");
const { createChannelLiveWatch } = require("./channel-live-watch.ts");
const { createChannelLive } = require("./channel-live.ts");
const { createChannelReferenceResolver } = require("./channel-reference-resolver.ts");
const { foldCommandNotices } = require("./command-notices.ts");
const { commandResultHistoryMessage } = require("./channel-history.ts");
const {
  controlNextStep,
  controlView,
  segmentMessageInteraction,
  stopView,
  turnInterruptView,
} = require("./mention-invocation-state.ts");
const { ReconnectingSocket } = require("../../lib/connectivity/reconnecting-socket.ts");
const { createWorkerSocketOpener } = require("../../lib/connectivity/worker-socket-transport.ts");
const {
  RefusedHumanTokenError,
  createHumanSocketTokenGuard,
} = require("./human-relay-token-guard.ts");
const { matchClaimableOutgoing } = require("./outgoing-message-claim.ts");
const { createRealtimeCollection, realtimeCollectionAny } = require("./realtime-collection.ts");
const { createRealtimeFrameBatcher, humanFrameBatchKey } = require("./realtime-frame-batcher.ts");
const {
  commitReconciledOutgoing,
  createUnconfirmedSendReconciler,
  reconcileAuthorityIsCurrent,
  reconnectableUnconfirmedSends,
  runUnconfirmedSendReconcile,
} = require("./reconcile-unconfirmed-send.ts");
const { recoverReply } = require("./reply-recovery-client.ts");
const {
  cleanProviderFailureSummary,
  isUpstreamTurnProblem,
  resolveUsageLimitHandoffLiveState,
  stalledTurnNoticeInfoOf,
  turnFailureEvidenceOf,
  turnFailureHandoffSuccessorReplies,
  turnFailuresContinuedByLaterSpeech,
  turnProblem,
} = require("./turn-failure.ts");

const flushImmediate = () => new Promise((r) => setImmediate(r));

test("realtime-collection live/catalog separation, indexed commits, ordering, failure rollback, promotion, and frame batcher",
  () => {
  const init = [{ id: "open", activity: "idle" }, { id: "other", activity: "idle" }];
  const store = createRealtimeCollection(init);
  const calls = [];
  store.subscribeCatalog(() => calls.push("catalog"));
  store.subscribeKey("open", () => calls.push("open"));
  store.subscribeKey("other", () => calls.push(store.get("other").activity));
  store.set((cur) => [cur[0], { ...cur[1], activity: "working" }], "live");
  assert.deepEqual(calls, ["working"]);
  assert.equal(store.getCatalogSnapshot(), init);
  store.set((cur) => cur);
  assert.equal(store.getCatalogSnapshot(), init);
  store.set((cur) => [...cur, { id: "new" }]);
  assert.equal(store.getCatalogSnapshot()[1].activity, "working");

  // realtimeCollectionAny tracks only changed items
  const big = createRealtimeCollection(Array.from({ length: 100 }, (_, i) => ({ id: String(i), busy: false })));
  const ind = realtimeCollectionAny(big, (item) => item.busy);
  const vals = [];
  const stopInd = ind.subscribe(() => vals.push(ind.getSnapshot()));
  big.set((items) => items.map((x) => (x.id === "50" ? { ...x, busy: true } : x)), "live");
  big.set((items) => items.filter((x) => x.id !== "50"));
  assert.deepEqual(vals, [true, false]);
  stopInd();

  // Indexed live commit, catalog promote, superseded basis rollback
  const a = { id: "a", activity: "A0" };
  const b = { id: "b", activity: "B0" };
  const s2 = createRealtimeCollection([a, b]);
  const a1 = { ...a, activity: "A1" };
  const next = [a1, b];
  const changes = [];
  s2.subscribeChanges((keys) => changes.push(keys));
  s2.commit({ items: next, byId: new Map([[a1.id, a1], [b.id, b]]), changedKeys: ["a", "a"] }, "live");
  assert.deepEqual(changes, [["a"]]);
  s2.promote();
  assert.equal(s2.getCatalog("a"), a1);
  const staged = { basis: [a, b], items: [a1, b], byId: new Map([["a", a1], ["b", b]]), changedKeys: ["a"] };
  s2.set([a, { ...b, activity: "B1" }, { id: "c" }]);
  const reverted = [];
  for (const id of ["a", "b", "c"]) s2.subscribeKey(id, () => reverted.push(id));
  s2.commit(staged);
  assert.deepEqual(reverted, ["a", "b", "c"]);
  assert.equal(s2.get("c"), undefined);

  // Ordered collection: renames, ties, error isolation, clearing
  let rejectSort = false;
  const ord = createRealtimeCollection([], (item) => {
    if (rejectSort && item.id === "a") throw new Error("sort failed");
    return item.name;
  });
  ord.receive([{ id: "z", name: "Zulu" }, { id: "a", name: "Alpha" }, { id: "b", name: "Beta" }]);
  assert.deepEqual(ord.getSnapshot().map((x) => x.id), ["a", "b", "z"]);
  ord.receive([{ id: "z", name: "Alpha" }]);
  assert.deepEqual(ord.getSnapshot().map((x) => x.id), ["a", "z", "b"]);
  rejectSort = true;
  assert.throws(() => ord.receive([{ id: "new", name: "Aardvark" }]), /sort failed/);
  rejectSort = false;
  assert.equal(ord.get("new"), undefined);
  assert.throws(() => ord.receive([{ id: "bad", name: undefined }]), /Invalid realtime ordering key/);
  ord.set([]);
  assert.deepEqual(ord.getSnapshot(), []);

  // Frame batcher coalescing and ordering
  const applied = [];
  const timers = [];
  const batcher = createRealtimeFrameBatcher({
    apply: (frames) => applied.push(frames.map((f) => f.name)),
    batchKey: (f) => f.key,
    setTimer: (cb) => { timers.push(cb); return timers.length; },
    clearTimer: () => {},
  });
  batcher.push({ name: "a1", key: "a" });
  batcher.push({ name: "b1", key: "b" });
  batcher.push({ name: "a2", key: "a" });
  timers.splice(0).forEach((cb) => cb());
  assert.deepEqual(applied, [["b1", "a2"]]);
  batcher.push({ name: "p", key: "a" });
  batcher.push({ name: "m", key: null });
  assert.deepEqual(applied.at(-1), ["p", "m"]);
  batcher.push({ name: "drop", key: "a" });
  batcher.dispose();
  timers.splice(0).forEach((cb) => cb());
  assert.equal(applied.length, 2);

  const mkAg = (ids) => ({ id: "agent:a", instances: ids.map((id) => ({ id })) });
  assert.equal(humanFrameBatchKey({ type: "enhanced_presence", agent: mkAg(["i2", "i1"]) }),
    humanFrameBatchKey({ type: "presence", online: true, agent: mkAg(["i1", "i2"]) }));
  assert.equal(humanFrameBatchKey({ type: "channel_message_received" }), null);
});

test("human-socket-reconnect packet flush ordering and refused-token guard", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const win = new EventTarget();
  const prior = new Map();
  const repl = {
    window: win,
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: { onLine: true },
    WebSocket: { CONNECTING: 0, OPEN: 1 },
    CloseEvent: class extends Event {
      constructor(type, opts) { super(type); Object.assign(this, opts); }
    },
  };
  for (const [k, v] of Object.entries(repl)) {
    prior.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  const activeConns = [];
  t.after(() => {
    for (const c of activeConns) c.stop();
    for (const [k, d] of prior) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  });

  const makeOpener = (parseSent = (v) => v) => {
    const physical = [];
    const opener = createWorkerSocketOpener({
      createWorker() { throw new Error("blocked"); },
      openNative() {
        const s = Object.assign(new EventTarget(), {
          readyState: 0,
          sent: [],
          open() { this.readyState = 1; this.dispatchEvent(new Event("open")); },
          receive(v) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(v) })); },
          send(v) { this.sent.push(parseSent(v)); },
          close(code = 1000) { this.readyState = 3;
            this.dispatchEvent(new CloseEvent("close", { code, reason: "", wasClean: code === 1000 }));
            },
        });
        physical.push(s);
        return s;
      },
    });
    return { physical, opener };
  };

  // Packet flush before close policy
  const p1 = makeOpener();
  const calls = [];
  let allowRetry;
  const c1 = new ReconnectingSocket({
    open: async () => p1.opener("wss://hub.example/ws/humans"),
    onPacket: (_s, frames) => calls.push(frames.map((f) => f.value.step)),
    onDown: () => calls.push("down"),
    onClose: (e) => { calls.push(e.code); return new Promise((r) => { allowRetry = r; }); },
    backoff: { baseMs: 1, maxMs: 1 },
    random: () => 1,
  });
  activeConns.push(c1);
  c1.start();
  await flushImmediate();
  t.mock.timers.tick(0);
  p1.physical[0].open();
  p1.physical[0].receive({ type: "channel_updated", step: 42 });
  p1.physical[0].close(4401);
  assert.deepEqual(calls, [[42], "down", 4401]);
  allowRetry("reconnect");
  await flushImmediate();
  t.mock.timers.tick(1);
  await flushImmediate();
  t.mock.timers.tick(0);
  assert.equal(p1.physical.length, 2);
  c1.stop();

  // Token guard refuses redial with rejected token until renewed
  const p2 = makeOpener(JSON.parse);
  let curToken = "jwt-expired-1";
  let nextToken = null;
  let renews = 0;
  const guard = createHumanSocketTokenGuard({
    getCurrentToken: () => curToken,
    renewToken: async () => { renews += 1; if (nextToken) curToken = nextToken; return nextToken; },
  });
  const c2 = new ReconnectingSocket({
    open: async () => { await guard.prepareDialToken(); return p2.opener("wss://hub.example/ws/humans"); },
    onOpenError: (err) => (err instanceof RefusedHumanTokenError ? "stop" : "reconnect"),
    onOpen: (live) => live.send(JSON.stringify({ type: "human_connect", token: guard.consumeDialToken() })),
    onClose: async (e) => (e.code === 4401 ? guard.handleRefusal() : "reconnect"),
    backoff: { baseMs: 100, maxMs: 100 },
    random: () => 1,
  });
  activeConns.push(c2);
  c2.start();
  await flushImmediate();
  t.mock.timers.tick(0);
  p2.physical[0].open();
  assert.deepEqual(p2.physical[0].sent, [{ type: "human_connect", token: "jwt-expired-1" }]);
  p2.physical[0].close(4401);
  await flushImmediate();
  await flushImmediate();
  t.mock.timers.tick(60_000);
  await flushImmediate();
  assert.equal(p2.physical.length, 1);
  assert.equal(renews, 1);
  curToken = "jwt-fresh-2";
  c2.replace();
  await flushImmediate();
  t.mock.timers.tick(0);
  p2.physical[1].open();
  assert.deepEqual(p2.physical[1].sent, [{ type: "human_connect", token: "jwt-fresh-2" }]);
  nextToken = "jwt-fresh-3";
  p2.physical[1].close(4401);
  await flushImmediate();
  await flushImmediate();
  t.mock.timers.tick(100);
  await flushImmediate();
  t.mock.timers.tick(0);
  p2.physical[2].open();
  assert.deepEqual(p2.physical[2].sent, [{ type: "human_connect", token: "jwt-fresh-3" }]);
});

test("channel-live-watch renewals, visibility, focus transitions, rewatch, and channel-live composite", () => {
  const mkClock = () => {
    const pending = [];
    let now = 0;
    return {
      setTimer: (cb, ms) => {
        const tm = { cb, at: now + ms };
        pending.push(tm);
        return () => { const i = pending.indexOf(tm); if (i >= 0) pending.splice(i, 1); };
      },
      advance: (ms) => {
        const end = now + ms;
        for (;;) {
          const next = pending.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
          if (!next) break;
          pending.splice(pending.indexOf(next), 1);
          now = next.at;
          next.cb();
        }
        now = end;
      },
      count: () => pending.length,
    };
  };
  const mkWs = () => { const sent = []; return { readyState: 1, sent, send: (d) => sent.push(JSON.parse(d)) }; };

  const clock = mkClock();
  const watch = createChannelLiveWatch({ setTimer: clock.setTimer });
  const ws = mkWs();
  watch.instances("ch-1", new Set(["i1"]));
  watch.focused(ws, "ch-1");
  assert.deepEqual(ws.sent, [{ type: "user_watch_channel_live", channelId: "ch-1" }]);
  clock.advance(45_000);
  assert.equal(ws.sent.length, 2);
  watch.instances("ch-1", new Set(["i1", "i2"]));
  assert.equal(ws.sent.length, 3);
  watch.rewatch();
  assert.equal(ws.sent.length, 4);
  watch.visible(false);
  watch.rewatch();
  assert.equal(ws.sent.length, 4);
  watch.visible(true);
  assert.equal(ws.sent.length, 5);
  watch.instances("ch-1", new Set());
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 5);
  assert.equal(clock.count(), 0);
  watch.socketDown();

  const flushes = [];
  const cl = createChannelLive({ setTimer: clock.setTimer, schedule: (run) => { flushes.push(run);
    return () => {};
    }, now: () => 0 });
  const ws2 = mkWs();
  cl.instances("ch-1", new Set(["i1"]));
  cl.focused(ws2, "ch-1");
  cl.store.receive({ type: "instance_live", instanceId: "i1", channelId: "ch-1", seq: 1, segmentId: "s", state: "tool",
    toolName: "Bash" });
  cl.blockStream.receive({ type: "channel_block_state", channelId: "ch-1", blockId: "r1", entityVersion: 0, liveRev: 1,
    status: "streaming", body: "Hi" });
  while (flushes.length) flushes.shift()();
  assert.equal(cl.store.label("i1"), "Bash");
  assert.equal(cl.blockStream.entry("r1").body, "Hi");
  cl.socketDown();
  assert.equal(cl.store.label("i1"), undefined);
  assert.equal(cl.blockStream.entry("r1").body, "Hi");
});

test("channel links, share overlays, Notion migration space keys, reference resolver, and connector commands",
  async () => {
  const spaces = [{ id: "space:Team Alpha", name: "Team Alpha", createdAt: "2026-06-18T00:00:00Z",
    updatedAt: "2026-06-18T00:00:00Z" }];
  const ch = { id: "channel:Design/Launch 387", spaceId: "space:Team Alpha", name: "#Design & Launch", mode: "closed",
    createdBy: "u1", createdAt: "2026-06-18T00:00:00Z", updatedAt: "2026-06-18T00:00:00Z" };
  const p = channelAppPath(ch, spaces);
  assert.equal(exactChannelIdFromRouteKey(p.split("/").at(-1)), ch.id);
  const pub = { ...ch, publicId: "a1b2c3d4e5f6", publicSlug: "launch", mode: "open", published: true };
  assert.equal(absoluteChannelUrl(pub, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/launch-a1b2c3d4e5f6");
  assert.equal(absoluteChannelDocumentUrl(pub, spaces, { kind: "section", slug: "rollout", occurrence: 1 },
    "https://xmatrix.page"),
    "https://xmatrix.page/f/launch-a1b2c3d4e5f6#section:rollout~2");
  assert.equal(absoluteChannelUrl({ ...pub, mode: "closed" }, spaces, "https://xmatrix.page"),
    "https://xmatrix.page/f/a1b2c3d4e5f6");

  assert.equal(parseInternalChannelLink(`${p}#doc:m%3A42:h2`,
    "https://xmatrix.example/app").documentAddress.headingIndex,
    2);
  assert.equal(parseInternalChannelLink("https://xmatrix.page/f/launch-a1b2c3d4e5f6#doc:m1",
    "https://beta.xmatrix.sh/app").publicId,
    "a1b2c3d4e5f6");
  assert.equal(parseInternalChannelLink("https://evil.example/f/a1b2c3d4e5f6", "https://xmatrix.sh/app"), null);
  assert.equal(parseInternalChannelLink("https://xmatrix.sh/app/s/channels/c--abc",
    "https://xmatrix.page/app").channelKey,
    "c--abc");
  assert.equal(parseInternalChannelLink("https://beta.xmatrix.sh/app?channel=c1", "https://xmatrix.page/app"), null);
  assert.deepEqual(parseInternalChannelLink("channel:9dfa3ba0-105f-9bee-ae48-8ee95640950b",
    "https://xmatrix.sh/app"), { spaceKey: null, channelKey: "9dfa3ba0-105f-9bee-ae48-8ee95640950b" });
  assert.deepEqual(parseInternalChannelLink("channel:2bbf5e81-a222-ecc7-7969-6fcd7696970d",
    "https://xmatrix.sh/app", ["https://xmatrix.page"]), { spaceKey: null, channelKey: "2bbf5e81-a222-ecc7-7969-6fcd7696970d" });
  assert.equal(parseInternalChannelLink("channel:not-a-uuid", "https://xmatrix.sh/app"), null);
  assert.deepEqual(routeChannelTarget("design-launch-c1a2b3c4d5"), { channelId: null, routeToken: "c1a2b3c4d5" });
  assert.equal(resolveChannelRouteKey([pub], "a1b2c3d4e5f6", null).id, ch.id);

  const ov = { ...ch, id: "channel:ov", version: 1, mode: "open", publicId: "abcd1234efgh", publicSlug: "a",
    published: true };
  syncChannelShareSnapshot(ov, { publicId: "abcd1234efgh", publicSlug: "b", published: true, mode: "open" });
  assert.equal(absoluteChannelUrl(ov, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/b-abcd1234efgh");
  assert.equal(absoluteChannelUrl({ ...ov, version: 2, published: false }, spaces, "https://xmatrix.page"),
    "https://xmatrix.page/f/abcd1234efgh");

  const idA = await notionMigrationSpaceId("u1", "kA");
  const idB = await notionMigrationSpaceId("u1", "kB");
  const mSpaces = [{ id: idA, name: "Notion", ownerId: "u1", members: [], createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z" },
    { id: idB, name: "Notion", ownerId: "u1", members: [], createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z" }];
  assert.notEqual(spaceAppPath(idA, mSpaces), spaceAppPath(idB, mSpaces));
  assert.equal(resolveSpaceRouteKey(mSpaces, spaceRouteKey(mSpaces[0], idA)), idA);

  // Reference resolver batching, retry reset, inert catalog, dispose
  const calls = [];
  let failOnce = true;
  let ready = false;
  const res = createChannelReferenceResolver({
    batchLimit: 2,
    resolveBatch: async (spaceId, ids) => {
      calls.push({ spaceId, ids, ready });
      if (!ready) return false;
      if (failOnce) { failOnce = false; throw new Error("down"); }
      return true;
    },
    onSettled: () => {},
  });
  res.request("s1", "c1");
  await flushImmediate();
  assert.equal(res.stateOf("s1", "c1"), "resolving");
  ready = true;
  res.request("s1", "c1");
  res.request("s1", "c2");
  res.request("s1", "c3");
  await flushImmediate();
  assert.equal(res.stateOf("s1", "c1"), "unavailable");
  res.resetFailed();
  assert.equal(res.stateOf("s1", "c1"), "resolving");
  res.dispose();

  // Connector commands
  assert.equal(githubSubscriptionRepository("github:issue:owner/repo#42"), "owner/repo#42");
  assert.deepEqual(githubSubscriptionFeatures(["releases", "issues", "bogus", "pulls"]),
    ["issues", "pulls", "releases"]);
  assert.deepEqual(githubToggledFeatures(["releases"], "issues"), ["issues", "releases"]);
  assert.deepEqual(githubFeatureCommand("Org/Repo", ["issues", "commits"], ["commits", "checks"]), {
    source: "github:repo:org/repo",
    body: "@github:subscribe:Org/Repo checks\n@github:unsubscribe:Org/Repo issues",
  });
  assert.deepEqual(githubUnsubscribeCommand(" o/r "),
    { source: "github:repo:o/r", body: "@github:unsubscribe:o/r all" });
});

test("command notices, outgoing claim, unconfirmed send reconcile, reply recovery, and turn failure", async () => {
  const sentAt = "2026-10-21T21:08:00Z";
  const human = (id, body,
    extra = {}) => ({ messageId: id, channelId: "c", body, sentAt, from: { kind: "user", label: "Daniel" }, ...extra });
  const notice = (id, src, body,
    meta = {}) => ({ messageId: id, channelId: "c", body, sentAt, from: { kind: "user", label: "xMatrix" },
      metadata: { xmatrixSystemNotice: true, sourceMessageId: src, ...meta } });

  const outcomes = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  const f1 = foldCommandNotices([
    human("m1", "@claude:1 /effort max"),
    notice("r1", "m1", "Switched", { controlOutcomes: outcomes }),
    notice("k1", "m1", "interrupted", { xmatrixSwitchContinuation: { version: 1 } }),
    notice("routine", undefined, "Stopped", { source: "machine_stop_result", stopOutcome: "completed", runId: "r1" }),
    { messageId: "norn-end:norn-ask:abc", channelId: "c", body: "@ag:1 The program finished: Answered(Yes)", sentAt,
      from: { kind: "user", label: "xMatrix" } },
    { messageId: "questionnaire-withdrawn:message:card-1", channelId: "c", body: "withdrew", sentAt,
      replyToMessageId: "message:card-1", from: { kind: "user", label: "xMatrix" },
        metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
          xmatrixQuestionnaireState: { messageId: "message:card-1", state: "cancelled", reason: "interrupted" } } },
  ]);
  assert.equal(f1.folded.has("r1"), true);
  assert.equal(f1.folded.has("routine"), true);
  assert.equal(f1.questionnaireStatesByCard.get("message:card-1").state, "cancelled");

  const ans = commandResultHistoryMessage([human("m1", "@claude:1 /effort max", { sequence: 1 })],
    { messageId: "m1", annotationId: "a1", payload: { controls: outcomes } });
  assert.deepEqual(ans.commandResult, { controls: outcomes });

  const [ctrl] = parseAgentControlInvocations("@claude:7 /model claude-opus-4-6");
  assert.equal(controlView(ctrl,
    { kind: "model", target: "claude:7", status: "switched", selected: "claude-opus-4-6", nextTurn: true,
      summary: "queued" },
      undefined, { fresh: false }).label,
    "Queued");
  assert.equal(controlView(ctrl,
    { kind: "model", target: "claude:7", status: "error", settlement: "superseded", message: "replaced",
      summary: "superseded" },
      undefined, { fresh: false }).tone,
    "neutral");
  assert.equal(controlNextStep(ctrl,
    { kind: "model", target: "claude:7", status: "error", message: "refused", starting: true }).label,
    "Send again");
  assert.equal(stopView([],
    { fresh: false, unavailable: false,
      notices: [{ messageId: "n", body: "Stopped", sentAt, stopOutcome: "stopped" }] }).tone,
    "success");

  const ti = parseAgentInterruptInvocation("@claude:7:interrupt");
  assert.equal(segmentMessageInteraction("@claude:7:interrupt", { turnInterrupt: ti })[0].presentationRef,
    "turn-interrupt.v1");
  const merged = mergeCommandResult(undefined, "xmatrix.command-result:m1:turn-interrupt",
    { note: { text: "ok", at: sentAt,
      outcomes: [{ status: "interrupted", instanceId: "i7", mentionTarget: "claude:7" }] } });
  const tiNotices = foldCommandNotices([human("m1", "@claude:7:interrupt",
    { commandResult: merged })]).noticesBySource.get("m1");
  assert.equal(turnInterruptView(tiNotices, { fresh: false }).tone, "success");
  assert.equal(turnInterruptView(undefined, { fresh: true }).label, "Interrupting");

  // Outgoing claim & unconfirmed send reconcile
  const row = (over) => ({ clientMessageId: "c1", channelId: "ch-1", body: "ok", attachments: [],
    sentAt: "2026-08-18T00:00:00Z", status: "pending", ...over });
  assert.equal(matchClaimableOutgoing({ messageId: "first", channelId: "ch-1", body: "ok",
    sentAt: "2026-08-18T00:00:11Z" },
    [row({ clientMessageId: "first", status: "unconfirmed" }),
      row({ clientMessageId: "second", status: "pending", sentAt: "2026-08-18T00:00:10Z" })]),
    "first");
  assert.equal(matchClaimableOutgoing({ messageId: "other", channelId: "ch-1", body: "ok",
    sentAt: "2026-08-18T00:00:01Z" },
    [row({ clientMessageId: "mine", status: "unconfirmed" })]),
    undefined);
  assert.equal(matchClaimableOutgoing({ messageId: "gone", channelId: "ch-1", body: "ok",
    sentAt: "2026-08-18T00:00:01Z" },
    [row({ clientMessageId: "gone", status: "failed" })]),
    undefined);

  assert.equal(reconcileAuthorityIsCurrent("t1", "t1"), true);
  assert.equal(reconcileAuthorityIsCurrent("t1", "t2"), false);
  assert.equal(reconcileAuthorityIsCurrent(null, null), false);
  const committed = [];
  assert.equal(await runUnconfirmedSendReconcile({
    clientMessageId: "mine", delaysMs: [0], wait: async () => {}, authorityIsCurrent: () => true,
      isStillOutstanding: () => true,
    fetchPage: async () => ({ messages: [{ messageId: "mine" }] }), commitCommitted: (e) => committed.push(e.messageId),
  }), "reconciled");
  assert.deepEqual(committed, ["mine"]);
  assert.equal(reconnectableUnconfirmedSends([{ clientMessageId: "r1", channelId: "c1", status: "unconfirmed" },
    { clientMessageId: "p1", channelId: "c1", status: "pending" }],
    [{ id: "c1" }]).length,
    1);
  const recCalls = [];
  assert.equal(commitReconciledOutgoing({ committed: { messageId: "m" }, outgoing: [{ clientMessageId: "m" }],
    claim: () => "m", merge: () => recCalls.push("merge"), remove: () => recCalls.push("remove") }),
    true);
  assert.deepEqual(recCalls, ["merge", "remove"]);
  const reconciler = createUnconfirmedSendReconciler({
    delaysMs: [0], probeDeadlineMs: 50, currentToken: () => "t1", isStillOutstanding: () => true,
    fetchPage: async () => ({ messages: [{ messageId: "mine" }] }), commitCommitted: () => {}, wait: async () => {},
  });
  assert.equal(await reconciler("ch-1", "mine"), "reconciled");

  // Reply recovery client
  const recIn = { channelId: "ch", bindingId: "b", token: "T", requestId: "req" };
  await assert.rejects(recoverReply(async () => Response.json({ code: "reply_recovery_forbidden" }, { status: 403 }),
    recIn, new AbortController().signal),
    /Run owner/);
  assert.deepEqual(
    await recoverReply(async () => Response.json({ requestId: "req", status: "completed",
      result: { status: "committed", messageId: "sel", body: "PRIVATE" } }),
      { ...recIn, messageId: "sel" }, new AbortController().signal),
    { status: "committed", messageId: "sel" },
  );

  // Turn failure classification & settlement
  assert.equal(turnProblem(agentFailureEvidence("unexpected status 429 Too Many Requests")), "rate_limited");
  assert.equal(turnProblem(agentFailureEvidence(
    "Google Antigravity ACP turn timed out after 1800s without agent events")),
    "turn_stalled");
  assert.equal(isUpstreamTurnProblem(agentFailureEvidence("request timed out after 120s")), true);
  assert.equal(turnProblem(turnFailureEvidenceOf({ xmatrixTurnFailure: true,
    xmatrixFailureEvidence: { ...agentFailureEvidence("unexpected status 429"), usageLimit: {} } })),
    "usage_limited");
  assert.equal(stalledTurnNoticeInfoOf({ source: "turn_stalled", instanceId: "c:1", address: "@ag:1", stalledMinutes: 6,
    stalledTurns: 1 }).stalledMinutes,
    6);
  const failRow = { id: "f1", messageId: "fact", senderKind: "agent", senderInstanceId: "i1", provenance: "system_fact",
    metadata: { xmatrixTurnFailure: true, xmatrixFailureEvidence: agentFailureEvidence("timed out") } };
  const offerRow = { id: "o1",
    metadata: { xmatrixSystemNotice: true, xmatrixProvenance: "system_fact", kind: "xmatrix.quota-retry-offer",
      xmatrixQuotaRetryId: "a".repeat(64), sourceMessageId: "fact" } };
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([failRow, offerRow,
    { id: "r1", senderKind: "agent", senderInstanceId: "i1" }])],
    ["f1", "o1"]);

  // Usage-limit handoff summary cleanup, successor reply detection, and live phase resolution
  assert.equal(
    cleanProviderFailureSummary("Google Antigravity refused the turn for its account: ⚠ Individual quota reached."),
    "Google Antigravity refused the turn for its account: Individual quota reached.",
  );
  assert.equal(cleanProviderFailureSummary("⚠ Individual quota reached."), "Individual quota reached.");
  const handedRow = {
    id: "q1",
    messageId: "m-q1",
    senderKind: "agent",
    senderInstanceId: "c:1",
    provenance: "system_fact",
    metadata: { xmatrixTurnFailure: true, xmatrixFailureEvidence: { ...agentFailureEvidence("quota"), usageLimit: {} } },
    problemUpdate: {
      count: 1,
      handoff: {
        status: "handed_off",
        mode: "auto",
        source: "@antigravity:1",
        successorName: "Codex",
        successorHarness: "codex",
        successorInstanceId: "c:2",
        at: "2026-12-24T16:00:00Z",
      },
    },
  };
  const successorReplies = turnFailureHandoffSuccessorReplies([
    handedRow,
    { id: "sys-1", messageId: "m-sys", senderKind: "agent", senderInstanceId: "c:2", provenance: "system_fact" },
    { id: "reply-1", messageId: "m-reply-1", senderKind: "agent", senderInstanceId: "c:2" },
  ]);
  assert.equal(successorReplies.get("q1"), "m-reply-1");
  // Handed-off failure is NOT hidden by turnFailuresContinuedByLaterSpeech (it stays visible as a settled trajectory fold).
  assert.equal(turnFailuresContinuedByLaterSpeech([handedRow, { id: "reply-1", senderKind: "agent", senderInstanceId: "c:2" }]).has("q1"), false);
  const baseHandoff = handedRow.problemUpdate.handoff;
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, { id: "c:2", status: "starting", agentName: "Codex" }, undefined)?.phase, "starting");
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, { id: "c:2", status: "busy", agentName: "Codex" }, undefined)?.phase, "working");
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, { id: "c:2", status: "idle", agentName: "Codex" }, undefined)?.phase, "idle");
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, { id: "c:2", status: "idle", agentName: "Codex" }, "m-reply-1")?.phase, "replied");
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, undefined, undefined, Date.parse("2026-12-24T16:00:20Z"))?.phase, "starting");
  assert.equal(resolveUsageLimitHandoffLiveState(baseHandoff, undefined, undefined, Date.parse("2026-12-24T16:10:00Z"))?.phase, "offline");
});
