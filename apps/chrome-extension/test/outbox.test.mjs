import assert from "node:assert/strict";
import test from "node:test";

import { HubError } from "../src/hub-client.js";
import {
  DEFAULT_FALLBACK_DELAY_MS,
  OUTBOX_ALARM_NAME,
  OUTBOX_FAILURES_STORAGE_KEY,
  OUTBOX_STORAGE_KEY,
  createOutbox,
} from "../src/outbox.js";

function memoryStorage() {
  const data = new Map();
  return {
    async get(key) {
      return { [key]: data.has(key) ? structuredClone(data.get(key)) : undefined };
    },
    async set(patch) {
      for (const [k, v] of Object.entries(patch)) data.set(k, structuredClone(v));
    },
    async remove(key) {
      data.delete(key);
    },
    peek(key = OUTBOX_STORAGE_KEY) {
      return data.get(key);
    },
  };
}

function fakeAlarms() {
  const active = new Map();
  return {
    active,
    async create(name, info) {
      active.set(name, info);
    },
    async clear(name) {
      active.delete(name);
    },
  };
}

function fakeClock(start = 1_700_000_000_000) {
  let current = start;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => current,
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: current + ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    async advance(ms) {
      current += ms;
      for (const [id, timer] of Array.from(timers.entries())) {
        if (timer.at <= current) {
          timers.delete(id);
          await timer.fn();
        }
      }
    },
  };
}

function makeTestOutbox({ storage = memoryStorage(), alarms = fakeAlarms(), start = 1_700_000_000_000, deliver, ...rest } = {}) {
  const clock = fakeClock(start);
  const delivered = [];
  const outbox = createOutbox({
    storage,
    alarms,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    deliver: deliver ?? (async (entry) => { delivered.push(entry); }),
    ...rest,
  });
  return { storage, alarms, clock, delivered, outbox };
}

test("normal send acked before fallback delay never triggers background Hub calls and clears alarm", async () => {
  const { alarms, clock, delivered, outbox } = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await outbox.register({
    clientMessageId: "cm-normal-1",
    userId: "u1",
    tabId: 12,
    source: "inline",
    channelCreate: { requestKey: "rk-normal-1", spaceId: "sp-1", name: "Article", mode: "open", memberName: "Daniel" },
    body: "Hello?",
  });
  assert.equal((await outbox.list()).length, 1);
  assert.equal(alarms.active.has(OUTBOX_ALARM_NAME), true);

  await outbox.ack("cm-normal-1");
  assert.equal((await outbox.list()).length, 0);
  assert.equal(alarms.active.has(OUTBOX_ALARM_NAME), false);

  await clock.advance(20_000);
  assert.equal(delivered.length, 0);
});

test("closing or navigating the tab immediately flushes pending initial and follow-up sends", async () => {
  const { clock, delivered, outbox } = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await outbox.register({
    clientMessageId: "cm-nav-1",
    userId: "u1",
    tabId: 5,
    source: "inline",
    channelCreate: {
      requestKey: "rk-nav-1",
      spaceId: "sp-1",
      name: "Page A",
      mode: "open",
      memberName: "Daniel",
      metadata: { autoName: true, createdBy: "chrome-extension" },
    },
    body: "Question before navigating",
    metadata: { browserPage: { title: "Page A", href: "https://a.test" } },
  });
  await outbox.register({
    clientMessageId: "cm-panel-1",
    userId: "u1",
    tabId: 5,
    source: "sidepanel",
    channelId: "ch-existing",
    spaceId: "sp-1",
    body: "Side panel message",
  });

  await clock.advance(400);
  await outbox.flushForTab(5, { source: "inline" });
  assert.deepEqual(delivered.map((item) => item.clientMessageId), ["cm-nav-1"]);
  assert.equal(delivered[0].channelCreate.requestKey, "rk-nav-1");
  assert.deepEqual((await outbox.list()).map((item) => item.clientMessageId), ["cm-panel-1"]);

  await outbox.flushForTab(5, { tabRemoved: true });
  assert.deepEqual(delivered.map((item) => item.clientMessageId), ["cm-nav-1", "cm-panel-1"]);
  assert.equal((await outbox.list()).length, 0);
});

test("register arriving milliseconds after tabs.onRemoved still flushes immediately", async () => {
  const { delivered, outbox } = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await outbox.flushForTab(77, { tabRemoved: true });
  await outbox.register({
    clientMessageId: "cm-race-1",
    userId: "u1",
    tabId: 77,
    source: "inline",
    channelId: "ch-77",
    body: "Follow-up right before close",
  });
  assert.deepEqual(delivered.map((item) => item.clientMessageId), ["cm-race-1"]);
  assert.equal((await outbox.list()).length, 0);
});

test("persisted entries survive service worker restart and recover() delivers them", async () => {
  const first = makeTestOutbox({
    fallbackDelayMs: 8_000,
    deliver: async () => {
      throw new Error("sw1 should not deliver before hibernation");
    },
  });
  await first.outbox.register({
    clientMessageId: "cm-hibernated-1",
    userId: "u1",
    tabId: 9,
    source: "inline",
    channelCreate: { requestKey: "rk-hibernated-1", spaceId: "sp-1", name: "Sleepy Tab", mode: "open", memberName: "Daniel" },
    body: "Survives SW sleep",
  });
  assert.equal(first.storage.peek().length, 1);

  const second = makeTestOutbox({
    storage: first.storage,
    alarms: first.alarms,
    start: 1_700_000_010_000,
    fallbackDelayMs: 8_000,
  });
  await second.outbox.recover();
  assert.deepEqual(second.delivered.map((item) => item.clientMessageId), ["cm-hibernated-1"]);
  assert.equal(first.storage.peek(), undefined);
});

test("transient delivery failure retries with backoff and remembers channelCreated progress", async () => {
  const calls = [];
  let attempt = 0;
  const { clock, outbox } = makeTestOutbox({
    fallbackDelayMs: 8_000,
    deliver: async (entry, { onChannelCreated }) => {
      attempt += 1;
      calls.push({ attempt, channelCreated: entry.channelCreated === true, channelId: entry.channelId ?? null });
      if (attempt === 1) {
        await onChannelCreated({ channelId: "ch-created-1", spaceId: "sp-1" });
        throw new HubError(503, "Temporary outage", "unavailable", { retryable: true });
      }
    },
  });

  await outbox.register({
    clientMessageId: "cm-retry-1",
    userId: "u1",
    tabId: 10,
    source: "inline",
    channelCreate: { requestKey: "rk-retry-1", spaceId: "sp-1", name: "Flaky", mode: "open", memberName: "Daniel" },
    body: "Retry me",
  });

  await outbox.flushForTab(10, { tabRemoved: true });
  assert.equal(attempt, 1);
  const stored = await outbox.list();
  assert.equal(stored.length, 1);
  assert.equal(stored[0].channelCreated, true);
  assert.equal(stored[0].channelId, "ch-created-1");
  assert.equal(stored[0].attempts, 1);

  await clock.advance(3_000);
  assert.equal(attempt, 2);
  assert.deepEqual(calls, [
    { attempt: 1, channelCreated: false, channelId: null },
    { attempt: 2, channelCreated: true, channelId: "ch-created-1" },
  ]);
  assert.equal((await outbox.list()).length, 0);
});

test("permanent 4xx errors record a dismissible failure notice while silent drops and clearAll() do not leak", async () => {
  let calls = 0;
  const { storage, alarms, outbox } = makeTestOutbox({
    fallbackDelayMs: 20_000,
    deliver: async (entry) => {
      calls += 1;
      if (entry.clientMessageId === "cm-mismatch-1") {
        throw new HubError(403, "Outbox entry belongs to another account.", "account_mismatch");
      }
      throw new HubError(403, "Forbidden", "forbidden");
    },
  });

  await outbox.register({
    clientMessageId: "cm-perm-1",
    userId: "u1",
    tabId: 11,
    source: "inline",
    channelId: "ch-11",
    title: "Secret Page",
    body: "> Quoted text\n\nWhy did this fail?",
  });
  await outbox.flushForTab(11, { tabRemoved: true });
  assert.equal(calls, 1);
  assert.equal((await outbox.list()).length, 0);
  const failures = await outbox.listFailures();
  assert.equal(failures.length, 1);
  assert.equal(failures[0].clientMessageId, "cm-perm-1");
  assert.equal(failures[0].preview, "Why did this fail?");

  await outbox.clearFailures();
  assert.equal((await outbox.listFailures()).length, 0);
  assert.equal(storage.peek(OUTBOX_FAILURES_STORAGE_KEY), undefined);

  await outbox.register({
    clientMessageId: "cm-mismatch-1",
    userId: "u1",
    tabId: 12,
    source: "inline",
    channelId: "ch-12",
    body: "Other user's send",
  });
  await outbox.flushForTab(12, { tabRemoved: true });
  assert.equal((await outbox.listFailures()).length, 0);

  await outbox.register({
    clientMessageId: "cm-signout-1",
    userId: "u1",
    tabId: 13,
    source: "inline",
    channelId: "ch-13",
    body: "Cleared on sign out",
  });
  await outbox.clearAll();
  assert.equal((await outbox.list()).length, 0);
  assert.equal(alarms.active.has(OUTBOX_ALARM_NAME), false);
});

test("default fallback waits 20s to avoid racing slow live sends, and records failure after exhausting retries", async () => {
  assert.equal(DEFAULT_FALLBACK_DELAY_MS, 20_000);
  let calls = 0;
  const { clock, outbox } = makeTestOutbox({
    maxAttempts: 2,
    deliver: async () => {
      calls += 1;
      throw new TypeError("Failed to fetch");
    },
  });

  await outbox.register({
    clientMessageId: "cm-exhaust-1",
    userId: "u1",
    tabId: 20,
    source: "inline",
    channelId: "ch-20",
    body: "Offline question",
  });

  await clock.advance(8_000);
  assert.equal(calls, 0);

  await clock.advance(12_000);
  assert.equal(calls, 1);
  assert.equal((await outbox.listFailures()).length, 0);

  await clock.advance(3_000);
  assert.equal(calls, 2);
  assert.equal((await outbox.list()).length, 0);
  const failures = await outbox.listFailures();
  assert.equal(failures.length, 1);
  assert.equal(failures[0].clientMessageId, "cm-exhaust-1");
  assert.equal(failures[0].preview, "Offline question");
});

test("register keeps user-authored payload fields immutable on re-registration while enriching transport progress", async () => {
  const { outbox } = makeTestOutbox({ fallbackDelayMs: 20_000 });

  await outbox.register({
    clientMessageId: "cm-immut-1",
    userId: "u1",
    tabId: 30,
    source: "inline",
    channelCreate: { requestKey: "rk-immut-1", spaceId: "sp-1", name: "Original page" },
    body: "User authored original text",
    invocationSelections: { mode: "focused" },
    replyToMessageId: "msg-orig",
    title: "Original title",
    href: "https://example.com/orig",
  });

  // Re-registering with the same clientMessageId may enrich channelId/spaceId/channelCreated,
  // but must NEVER mutate user-authored body, invocationSelections, replyToMessageId, title, or href.
  await outbox.register({
    clientMessageId: "cm-immut-1",
    userId: "u2",
    tabId: 31,
    source: "sidepanel",
    channelId: "ch-created-99",
    spaceId: "sp-1",
    channelCreated: true,
    body: "Stale overwritten body",
    invocationSelections: { mode: "clobbered" },
    replyToMessageId: "msg-other",
    title: "Other title",
    href: "https://example.com/other",
    metadata: { route: "enriched" },
  });

  const [entry] = await outbox.list();
  assert.equal(entry.body, "User authored original text");
  assert.deepEqual(entry.invocationSelections, { mode: "focused" });
  assert.equal(entry.replyToMessageId, "msg-orig");
  assert.equal(entry.userId, "u1");
  assert.equal(entry.source, "inline");
  assert.equal(entry.title, "Original title");
  assert.equal(entry.href, "https://example.com/orig");
  assert.equal(entry.channelId, "ch-created-99");
  assert.equal(entry.channelCreated, true);
  assert.equal(entry.tabId, 31);
  assert.deepEqual(entry.metadata, { route: "enriched" });

  // Once channelId/spaceId is bound, a subsequent re-registration must NEVER retarget it to another Flow.
  await outbox.register({
    clientMessageId: "cm-immut-1",
    tabId: 32,
    channelId: "ch-other-hijack",
    spaceId: "sp-other",
    body: "Should not retarget",
    metadata: { route: "overwritten", extra: "kept" },
  });
  const [stillBound] = await outbox.list();
  assert.equal(stillBound.channelId, "ch-created-99", "bound channelId must be immutable on re-registration");
  assert.equal(stillBound.spaceId, "sp-1", "bound spaceId must be immutable on re-registration");
  assert.equal(stillBound.body, "User authored original text");
  assert.deepEqual(stillBound.metadata, { route: "enriched", extra: "kept" });
});

test("draftMutable entries update body while typing, seal immutable on commit, and flush on early tab close", async () => {
  const delivered = [];
  const { outbox } = makeTestOutbox({
    deliver: async (entry) => {
      delivered.push({ id: entry.clientMessageId, body: entry.body });
      return {};
    },
  });

  const destination = {
    clientMessageId: "cm-draft-1",
    userId: "u1",
    tabId: 40,
    source: "inline",
    channelId: "ch-40",
    spaceId: "sp-1",
  };
  await outbox.register({
    ...destination,
    body: "> Quote\n\n— [Doc](https://example.test)\n\n第一句",
    draftMutable: true,
  });
  await outbox.register({
    ...destination,
    body: "> Quote\n\n— [Doc](https://example.test)\n\n第一句补充",
    draftMutable: true,
  });
  let [entry] = await outbox.list();
  assert.equal(entry.body, "> Quote\n\n— [Doc](https://example.test)\n\n第一句补充");
  assert.equal(entry.draftMutable, true);

  // Sealing (without draftMutable) locks the final committed body against further mutation.
  await outbox.register({
    ...destination,
    body: "> Quote\n\n— [Doc](https://example.test)\n\n最终提交",
  });
  await outbox.register({
    ...destination,
    body: "Should not overwrite after seal",
    draftMutable: true,
  });
  [entry] = await outbox.list();
  assert.equal(entry.body, "> Quote\n\n— [Doc](https://example.test)\n\n最终提交");
  assert.equal(entry.draftMutable, undefined);

  // Closing the tab flushes the entry immediately via SW outbox.
  await outbox.flushForTab(40, { tabRemoved: true });
  assert.deepEqual(delivered, [{ id: "cm-draft-1", body: "> Quote\n\n— [Doc](https://example.test)\n\n最终提交" }]);
});

test("unsealed draftMutable entries never auto-flush on idle timer or tab close, and committed entries flush strictly FIFO per channel", async () => {
  const delivered = [];
  const inFlightResolvers = [];
  const { outbox, clock } = makeTestOutbox({
    fallbackDelayMs: 20_000,
    deliver: async (entry) => {
      if (entry.clientMessageId === "cm-fifo-1") {
        await new Promise((resolve) => inFlightResolvers.push(resolve));
      }
      delivered.push({ id: entry.clientMessageId, body: entry.body });
      return {};
    },
  });

  // Unsealed L0 draft must NEVER auto-send after 20s idle or tab close.
  await outbox.register({
    clientMessageId: "cm-unsealed-1",
    userId: "u1",
    tabId: 50,
    source: "inline",
    channelId: "ch-50",
    spaceId: "sp-1",
    body: "half-typed secret draft",
    draftMutable: true,
  });
  await clock.advance(60_000);
  await outbox.flushForTab(50, { tabRemoved: true });
  assert.deepEqual(delivered, [], "unsealed draftMutable entry must never auto-deliver");

  // Two committed entries in the same channel must flush strictly FIFO (cm-fifo-1 completes before cm-fifo-2 starts).
  await outbox.register({
    clientMessageId: "cm-fifo-1",
    userId: "u1",
    tabId: 51,
    source: "inline",
    channelId: "ch-51",
    spaceId: "sp-1",
    body: "first",
  });
  await outbox.register({
    clientMessageId: "cm-fifo-2",
    userId: "u1",
    tabId: 51,
    source: "inline",
    channelId: "ch-51",
    spaceId: "sp-1",
    body: "second",
  });
  const flushPromise = outbox.flushForTab(51, { tabRemoved: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(delivered, [], "cm-fifo-2 must wait for cm-fifo-1 to finish");
  assert.equal(inFlightResolvers.length, 1);
  inFlightResolvers[0]();
  await flushPromise;
  assert.deepEqual(delivered, [
    { id: "cm-fifo-1", body: "first" },
    { id: "cm-fifo-2", body: "second" },
  ]);
});

test("Wave 7 F-15/F-18: ackedIds survive SW restart, draftMutable expires silently, FIFO breaks on head failure, and 426 triggers upgradeRequired", async () => {
  const storage = memoryStorage();
  const sessionStorage = memoryStorage();
  const alarms = fakeAlarms();
  const clock = fakeClock();
  const delivered = [];
  let upgradeCalls = 0;

  // 1. Ack persists in sessionStorage across simulated MV3 SW hibernation (fresh createOutbox instance).
  const firstOutbox = createOutbox({
    storage,
    sessionStorage,
    alarms,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    deliver: async (entry) => { delivered.push(entry.clientMessageId); },
  });
  await firstOutbox.register({
    clientMessageId: "cm-ack-persist",
    userId: "u1",
    tabId: 60,
    channelId: "ch-60",
    body: "once",
  });
  await firstOutbox.ack("cm-ack-persist");

  const restartedOutbox = createOutbox({
    storage,
    sessionStorage,
    alarms,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    onUpgradeRequired: () => { upgradeCalls += 1; },
    deliver: async (entry) => {
      if (entry.clientMessageId === "cm-head-fail") {
        throw new Error("transient network error");
      }
      if (entry.clientMessageId === "cm-426") {
        throw new HubError(426, "Upgrade required", "upgrade_required");
      }
      delivered.push(entry.clientMessageId);
    },
  });
  // Late re-register after SW restart must be ignored by persisted tombstone.
  await restartedOutbox.register({
    clientMessageId: "cm-ack-persist",
    userId: "u1",
    tabId: 60,
    channelId: "ch-60",
    body: "once",
  });
  assert.equal((await restartedOutbox.list()).length, 0);

  // 2. Expired draftMutable drops silently without polluting outboxFailures.
  await restartedOutbox.register({
    clientMessageId: "cm-draft-expire",
    userId: "u1",
    tabId: 61,
    channelId: "ch-61",
    body: "abandoned draft",
    draftMutable: true,
  });
  await clock.advance(11 * 60_000);
  assert.equal((await restartedOutbox.list()).length, 0);
  assert.equal((await restartedOutbox.listFailures()).length, 0);

  // 3. Head-of-line transient failure stops FIFO lane so second message never overtakes first.
  await restartedOutbox.register({
    clientMessageId: "cm-head-fail",
    userId: "u1",
    tabId: 62,
    channelId: "ch-62",
    body: "first",
  });
  await restartedOutbox.register({
    clientMessageId: "cm-second-wait",
    userId: "u1",
    tabId: 62,
    channelId: "ch-62",
    body: "second",
  });
  await restartedOutbox.flushForTab(62);
  assert.deepEqual(delivered, [], "second message must not overtake failed head message");

  // 4. HTTP 426 calls onUpgradeRequired and does not record a generic outbox failure.
  await restartedOutbox.register({
    clientMessageId: "cm-426",
    userId: "u1",
    tabId: 63,
    channelId: "ch-63",
    body: "old build",
  });
  await restartedOutbox.flushForTab(63);
  assert.equal(upgradeCalls, 1);
  assert.equal((await restartedOutbox.listFailures()).length, 0);
});
