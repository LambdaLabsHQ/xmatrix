const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { decodeChannelSnapshot, channelPresenceInstances } = require("@xmatrix/protocol");
const { createRealtimeChannels } = require("./instance-store.ts");
const { patchChannelsRegistrationQuota } = require("./registration-quota-patch.ts");
const { buildAgentWorkItems } = require("./workspace-shell-recovered.tsx");
const registration = { ownerUserId: "owner", machineId: "machine", harness: "codex" };
const record = (version, sequence, extra = {}) => ({ id: "channel:1", channelId: "channel", channelInstanceId: "1",
  label: "codex:1", agentName: "codex", registration, status: "busy", connectedAt: "2026-11-06T18:00:00Z",
  lastSeenAt: "2026-11-06T18:00:01Z", revision: { version, sequence }, ...extra });
const window = (records = []) => decodeChannelSnapshot({ id: "channel", name: "Channel", instanceRecords: records,
  memberPresence: {} });

// The original incident's owner boundary: a report must be self-sufficient,
// and a late catalog window cannot remove it. The old Channel-only store has
// neither contract and needed a connect snapshot followed by a repair read.
test("one record places a new Instance, surviving late and empty catalog windows without catalog promotion", () => {
  const store = createRealtimeChannels([window()]);
  const catalog = store.getCatalogSnapshot();
  let own = 0, other = 0;
  store.subscribeKey("channel", () => own++);
  store.subscribeKey("other", () => other++);
  store.instances.receive([record(2, 7)]);
  assert.equal(channelPresenceInstances(store.get("channel").presence).length, 1);
  assert.equal(store.getCatalogSnapshot(), catalog, "streaming state does not rewrite message/list metadata");
  store.receive([window([record(2, 0, { status: "idle" })])]);
  store.set([window()]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").status, "busy");
  assert.equal(other, 0);
  assert.ok(own > 0);
});

test("explicit terminal records leave the dock but stay available to exact sender lookup and fence old reports", () => {
  const store = createRealtimeChannels([window([record(2, 7)])]);
  store.instances.receive([record(3, 0, { status: "offline" })]);
  store.instances.receive([record(2, 999, { status: "busy", lastSeenAt: "2099-01-01T00:00:00Z" })]);
  const channel = store.get("channel");
  assert.deepEqual(buildAgentWorkItems(channel, []), []);
  assert.equal(channel.presence.instances.get("channel:1").status, "offline");
  store.instances.receive([record(4, 1, { status: "idle" })]);
  assert.equal(channelPresenceInstances(store.get("channel").presence)[0].status, "idle");
});

test("only exact misses delete held facts, fenced against a newer report during the read; access removal clears its facts", () => {
  const store = createRealtimeChannels([window([record(2, 7)])]);
  const asked = new Map([["channel:1", store.instances.get("channel:1")]]);
  store.instances.receive([record(2, 8)]);
  store.instances.reconcileMissing(["channel:1"], asked);
  assert.equal(store.instances.get("channel:1").revision.sequence, 8);
  store.instances.reconcileMissing(["channel:1"], new Map([["channel:1", store.instances.get("channel:1")]]));
  assert.equal(store.instances.get("channel:1"), undefined);
  store.instances.receive([record(3, 0)]);
  store.set([]);
  assert.equal(store.instances.get("channel:1"), undefined);
});

test("temporary activity never establishes residency, cannot change status and ends with its lifecycle", () => {
  const store = createRealtimeChannels([window()]);
  const activity = (version, sequence, intent) => ({ instanceId: "channel:1", channelId: "channel",
    revision: { version, sequence }, intent });
  store.instances.receiveActivity([activity(2, 1, "Unknown work")]);
  assert.deepEqual(channelPresenceInstances(store.get("channel").presence), []);
  store.instances.receive([record(2, 4)]);
  store.instances.receiveActivity([activity(2, 6, "Current work")]);
  store.instances.receiveActivity([activity(2, 5, "Old work")]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, "Current work");
  assert.equal(store.get("channel").presence.instances.get("channel:1").status, "busy");
  store.instances.receive([record(2, 7, { status: "idle" })]);
  store.instances.receiveActivity([activity(2, 6, "Late previous turn")]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, undefined,
    "a newer durable checkpoint fences older work even within the same connection");
  store.instances.receive([record(3, 0, { status: "offline" })]);
  store.instances.receiveActivity([activity(2, 999, "Late old work")]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, undefined);
  store.instances.receive([record(4, 1, { status: "idle" })]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, undefined);
});

test("registration quota updates the modern view independently of Instance revisions and keeps local counters", () => {
  const store = createRealtimeChannels([window([record(2, 7, { usage: { totalTokens: 17 } })])]);
  const fact = store.instances.get("channel:1");
  const reading = (percent, at = "2026-11-06T19:00:00Z") => ({ quotaState: "observed",
    quotaSource: "provider_api", quotaObservedAt: at, quotaUsages: [{ label: "5h", percent }] });
  // Exercise the pre-refactor frame path too: its view patch used to be lost
  // when Channel ingestion stripped the now-derived Instance roster.
  store.set(current => patchChannelsRegistrationQuota(current, registration, reading(40)));
  assert.equal(store.get("channel").presence.instances.get("channel:1").usage.quotaUsages[0].percent, 40);
  assert.equal(store.instances.get("channel:1"), fact, "account updates never rewrite Instance facts");
  store.instances.receive([record(2, 8, { status: "idle", usage: { totalTokens: 18 } })]);
  store.instances.receiveQuota(registration, reading(10, "2026-11-06T18:00:00Z"));
  let view = store.get("channel").presence.instances.get("channel:1");
  assert.equal(view.status, "idle");
  assert.equal(view.usage.totalTokens, 18);
  assert.equal(view.usage.quotaUsages[0].percent, 40, "older account observations cannot overwrite the pool");
  store.instances.receiveQuota(registration, { quotaState: "unknown", quotaObservedAt: "2026-11-06T19:00:00Z" });
  view = store.get("channel").presence.instances.get("channel:1");
  assert.equal(view.usage.quotaUsages, undefined);
  assert.equal(view.usage.totalTokens, 18);
});

test("a cold Channel read seeds account quota before its Instance facts arrive", () => {
  const usage = { totalTokens: 17, quotaState: "observed", quotaSource: "provider_api",
    quotaObservedAt: "2026-11-06T19:00:00Z", quotaUsages: [{ label: "5h", percent: 40 }] };
  const store = createRealtimeChannels([decodeChannelSnapshot({ id: "channel", instanceRecords: [record(2, 7)],
    memberPresence: { agent: { kind: "agent", label: "codex", registration,
      usage, instances: [record(2, 7, { usage })] } } })]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").usage.quotaUsages[0].percent, 40);
  assert.equal(store.instances.get("channel:1").usage, undefined);
});

test("a registration rename has its own Space-scoped version, including on an unchanged terminal Instance", () => {
  const metadata = (version, displayName, spaceId = "space") => ({ key: { ...registration, spaceId }, version, displayName });
  const store = createRealtimeChannels([window([record(3, 0, { status: "offline",
    registrationPresentation: metadata(1, "Before") })])]);
  const fact = store.instances.get("channel:1");
  store.instances.receive([record(3, 0, { status: "offline", registrationPresentation: metadata(2, "After") })]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").label, "After:1");
  assert.equal(store.instances.get("channel:1"), fact);
  store.instances.receive([record(2, 999, { registrationPresentation: metadata(1, "Old cache") })]);
  store.instances.receive([record(3, 0, { registrationPresentation: metadata(99, "Other Space", "elsewhere") })]);
  const shown = store.get("channel").presence.instances.get("channel:1");
  assert.equal(shown.agentName, "After");
  assert.equal(shown.status, "offline");
  store.set([]);
  store.set([window([record(4, 1)])]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").label, "codex:1",
    "withdrawing access clears registration projections no longer referenced by an authorized Channel");
});

function populatedChannel(id, spaceId = "space", key = registration) {
  return decodeChannelSnapshot({ id, spaceId, memberPresence: {}, instanceRecords: [
    record(1, 1, { id: id + ":1", channelId: id, registration: key,
      registrationPresentation: { key: { ...key, spaceId }, displayName: "First", version: 1 } }),
  ] });
}

test("one catalog page publishes its roster together and never wakes live readers once per row", () => {
  const store = createRealtimeChannels();
  const pages = Array.from({ length: 50 }, (_, index) => populatedChannel("channel-" + index));
  const publications = [];
  store.subscribe(() => publications.push(store.getSnapshot()));
  store.set(pages);
  assert.ok(publications.length <= 2, "one Instance publication and one metadata publication at most");
  assert.equal(publications.at(-1).length, 50);
  assert.ok(publications.at(-1).every(channel => channel.presence.instances.get(channel.id + ":1").label === "First:1"));
  assert.throws(() => store.set([{ ...pages[0], instanceRecords: pages[1].instanceRecords }]), /escaped/);
});

test("a Channel listener observes the entire activity batch, even when it reads the snapshot first", () => {
  const store = createRealtimeChannels([populatedChannel("a"), populatedChannel("b"), populatedChannel("other")]);
  const before = store.getSnapshot();
  const snapshots = [];
  store.subscribeKey("a", () => snapshots.push(store.getSnapshot()));
  store.instances.receiveActivity(["a", "b"].map(channelId => ({ channelId, instanceId: channelId + ":1",
    revision: { version: 1, sequence: 2 }, activity: "working " + channelId })));
  const after = store.getSnapshot();
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0], after);
  assert.equal(after[1].presence.instances.get("b:1").activity, "working b");
  assert.equal(before[1].presence.instances.get("b:1").activity, undefined);
  assert.equal(before[2], after[2]);
  store.set(current => [current[2], current[1]]);
  store.instances.receiveActivity([{ channelId: "b", instanceId: "b:1",
    revision: { version: 1, sequence: 3 }, activity: "next" }]);
  assert.deepEqual(store.getSnapshot().map(channel => channel.id), ["other", "b"]);
  assert.equal(store.getSnapshot()[1].presence.instances.get("b:1").activity, "next");
});

test("a rename and its record arrive together, with account quota shared across Spaces but names scoped", () => {
  const a = populatedChannel("a");
  const store = createRealtimeChannels([a, populatedChannel("b"), populatedChannel("c", "elsewhere"),
    populatedChannel("d", "space", { ...registration, machineId: "different" })]);
  const seen = [];
  store.subscribeChanges(ids => seen.push(ids));
  const first = a.instanceRecords[0];
  store.instances.receive([{ ...first, revision: { version: 2, sequence: 0 },
    registrationPresentation: { ...first.registrationPresentation, version: 2, displayName: "Next" } }]);
  assert.equal(seen.length, 1);
  assert.deepEqual(new Set(seen[0]), new Set(["a", "b"]));
  const views = () => store.getSnapshot().map(channel => channel.presence.instances.get(channel.id + ":1"));
  assert.deepEqual(views().map(view => view.agentName), ["Next", "Next", "First", "First"]);
  store.instances.receiveQuota(registration, { quotaState: "observed", quotaSource: "provider_api",
    quotaObservedAt: "2026-11-06T19:00:00Z", quotaUsages: [{ label: "5h", percent: 40 }] });
  assert.deepEqual(views().map(view => view.usage?.quotaUsages[0].percent), [40, 40, 40, undefined]);
  const b = store.instances.get("b:1");
  store.instances.reconcileMissing(["b:1"], new Map([["b:1", b]]));
  store.instances.receiveQuota(registration, { quotaState: "unknown", quotaObservedAt: "2026-11-06T20:00:00Z" });
  assert.deepEqual(new Set(seen.at(-1)), new Set(["a", "c"]));
  assert.equal(views()[1], undefined);
});

test("quota frames reach mixed legacy and record rosters without re-publishing modern Channels", () => {
  const legacy = decodeChannelSnapshot({ id: "legacy", memberPresence: {
    agent: { kind: "agent", label: "codex", registration,
      instances: [record(1, 1, { id: "legacy:1", channelId: "legacy" })] },
  } });
  const store = createRealtimeChannels([populatedChannel("a")]);
  const quota = { quotaState: "observed", quotaSource: "provider_api",
    quotaObservedAt: "2026-11-06T19:00:00Z", quotaUsages: [{ label: "5h", percent: 20 }] };
  const catalog = store.getCatalogSnapshot();
  store.receiveQuota(registration, quota);
  assert.equal(store.getCatalogSnapshot(), catalog);
  const earlier = store.get("a");
  store.receive([legacy]);
  const next = { ...quota, quotaObservedAt: "2026-11-06T20:00:00Z", quotaUsages: [{ label: "5h", percent: 50 }] };
  let calls = 0;
  store.subscribeKey("a", () => calls++);
  store.receiveQuota(registration, next);
  assert.equal(calls, 1);
  assert.equal(earlier.presence.instances.get("a:1").usage.quotaUsages[0].percent, 20);
  for (const id of ["a", "legacy"]) {
    assert.equal(store.get(id).presence.instances.get(id + ":1").usage.quotaUsages[0].percent, 50);
  }
  store.instances.receive([], "legacy");
  assert.equal(store.getSnapshot()[1].presence.instances.size, 0, "empty modern roster supersedes legacy presence");
});

test("a live Channel batch projects only the changed rows, including for a synchronous reader", () => {
  const legacy = id => decodeChannelSnapshot({ id, name: id, memberPresence: {} });
  let reads = 0;
  const distant = legacy("distant");
  const untouched = { ...distant, get presence() { reads++; return distant.presence; } };
  const store = createRealtimeChannels([legacy("a"), untouched, legacy("b")]);
  const before = store.getSnapshot();
  const catalog = store.getCatalogSnapshot();
  const batches = [];
  const observed = [];
  store.subscribeKey("a", () => observed.push(store.getSnapshot()));
  reads = 0;
  for (let i = 1; i <= 3; i++) {
    const previous = store.getSnapshot();
    store.receive([{ ...legacy("b"), name: "B" + i }, { ...legacy("a"), name: "A" + i }], (next, basis) => {
      assert.equal(basis, previous);
      assert.equal(next[1], untouched);
      assert.deepEqual(next.map(row => row.name), ["A" + i, "distant", "B" + i]);
      batches.push(next);
    });
    assert.equal(observed.at(-1), batches.at(-1));
  }
  assert.equal(reads, 0, "an unchanged Channel's roster must not be read again");
  assert.equal(before[0].name, "a");
  assert.equal(batches[0][0].name, "A1");
  assert.equal(store.getCatalogSnapshot(), catalog);
});

test("live snapshots follow inserted and reordered IDs and keep unpublished Instance changes", () => {
  const store = createRealtimeChannels([populatedChannel("a"), populatedChannel("b")]);
  store.receive([populatedChannel("c")]);
  store.set(current => [current[2], current[0], current[1]]);
  store.receive([{ ...populatedChannel("a"), name: "new A" }]);
  const before = store.getSnapshot();
  const nextB = populatedChannel("b");
  const record = nextB.instanceRecords[0];
  nextB.instanceRecords = [{ ...record, registrationPresentation: {
    ...record.registrationPresentation, version: 2, displayName: "Changed",
  } }];
  store.receive([nextB, { ...nextB, name: "new B" }]);
  const after = store.getSnapshot();
  assert.deepEqual(after.map(row => row.id), ["c", "a", "b"]);
  assert.equal(after[1].name, "new A");
  assert.equal(after[2].name, "new B");
  assert.deepEqual(after.map(row => row.presence.instances.get(row.id + ":1").agentName), ["Changed", "Changed", "Changed"]);
  assert.equal(before[0].presence.instances.get("c:1").agentName, "First");
});
