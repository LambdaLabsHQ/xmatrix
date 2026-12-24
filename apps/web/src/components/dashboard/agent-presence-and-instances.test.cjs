"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient } = require("@tanstack/react-query");
const {
  ChannelPresenceConflict,
  MACHINE_STANDBY_SLOT_TTL_MS,
  channelPresenceInstances,
  decodeChannelAgentPresence,
  decodeChannelCatalogPage,
} = require("@xmatrix/protocol");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();
const {
  pemChooseIncomingAuthority,
  pemIsPeerChannelSnapshotStale,
  pemParseChannelRevision,
} = require("#mbt/page_editor_models");

const {
  FIXTURE_AGENT_REGISTRATION,
  channelInstances,
  decodeChannelSnapshot,
  firstChannelInstance,
  legacyChannelMembers,
} = require("./channel-presence-test-fixture.cjs");
const { liveFrame } = require("./instance-live-test-frame.cjs");
const { readDashboardSource } = require("./source-scan-fixture.cjs");
const {
  evaluateExtractedSource,
  extractFunctionSource,
  loadShellFunctions,
  loadWorkspaceShellModuleMap,
} = require("./workspace-shell-source-fixture.cjs");

const { createRealtimeCollection } = require("./realtime-collection.ts");
const { withChannelReadState } = require("./channel-read-state.ts");
const { createViewerReads, readAskedNow } = require("./channel-message-summary.ts");
const { leasedResolveQuery } = require("./channel-catalog-refresh.ts");
const { previewTime } = require("./flow-preview.ts");
const { createRealtimeChannels } = require("./instance-store.ts");
const { patchChannelsRegistrationQuota } = require("./registration-quota-patch.ts");
const { buildAgentWorkItems } = require("./workspace-shell-recovered.tsx");
const { placeChannel } = require("./workspace-admin-views.tsx");
const {
  NO_INSTANCE_LIVE,
  applyInstanceLive,
  clearLiveWork,
  formatInstanceLiveProgress,
  instanceLiveLabel,
  instanceLiveProgress,
  isInstanceLiveFrame,
  keepLiveInstances,
  resolveLivePhaseSince,
} = require("./instance-live-state.ts");
const { createInstanceLiveStore } = require("./instance-live-store.ts");
const {
  DraftStandbyCollaboratorBar,
  DraftStandbyCollaboratorSection,
} = require("./draft-standby-collaborator.tsx");
const {
  applyOptimisticCollaboratorSwitch,
  buildStandbyQuerySnapshot,
  decodeStandbyCommit,
  downgradeExpiredReadySnapshot,
  parseStandbyCollaboratorResponse,
  projectCollaboratorHint,
  projectScopedStandbyView,
  resolveCommittedRollback,
  resolveDraftStandbyPanelState,
  summarizeSpaceAgentRegistrations,
} = require("./draft-standby-state.ts");
const {
  buildMobileCollaboratorSummary,
  buildRailHumanCollaborators,
  partitionRailHumanCollaborators,
} = require("./channel-collaborators-model.ts");
const { createChannelPresenceRepair } = require("./channel-presence-repair.ts");
const {
  agentInstanceDisplayStatus,
  agentInstancePresenceLabel,
  memberPresence,
  presenceStatusLabel,
} = require("./workspace-shell-presence.ts");
const {
  agentInstancePendingModelSummary,
  agentInstancePendingTagValue,
  agentInstanceTagEdits,
  agentInstanceTagOptionSelected,
  buildCollaboratorAttributeUpdateDeclaration,
} = require("./agent-instance-tag-edits.ts");
const {
  NO_BUSY_INSTANCES,
  channelAgentAttentionCount,
  withBusyInstance,
} = require("./agent-work-view.ts");
const {
  agentWorkAnchorMessageId,
  humanWorkAnchorMessageId,
} = require("./agent-rail-helpers.ts");
const { buildRailAgentQuietMeta } = require("./rail-agent-quiet-meta.ts");
const {
  mergePersistedAndLiveSteps,
  summarizeWorkSteps,
  workTallyLine,
} = require("./work-activity-summary.ts");

const shellModules = loadWorkspaceShellModuleMap(__dirname, [
  "use-channel-catalog-paging.ts",
  "channel-viewer-state.ts",
  "channel-links.ts",
  "../../lib/same-value.ts",
  "../../lib/relay-v2/channel-content-revision.ts",
]);

const SHELL_FN_NAMES = [
  "aheadOfRead",
  "mergeChannels",
  "commitCatalogChannels",
  "mergeChannelViewerState",
  "mergeChannelMemberReadSequences",
  "parseChannelContentRevision",
  "mergeMonotonicChannelAuthority",
  "mergeMonotonicSequence",
  "mergeChannelListHydratedFields",
  "timestampMs",
  "channelSortTimes",
  "channelSortTimestamps",
  "compareChannelAgentAvatarBirthOrder",
  "isPlainObject",
  "sameValue",
  "instanceLifecycleReportApplies",
  "mergeAgentInstancePresence",
  "mergeAccountLevelLlmUsage",
  "accountQuotaUsageFromCandidates",
  "usageWithoutQuota",
  "mergeUsageAttributes",
  "agentMemberUsage",
  "busiestAgentInstance",
  "preferredQuotaUsage",
  "hasQuotaMeterUsage",
  "providerQuotaUsages",
  "normalizeQuotaUsageList",
  "quotaPercent",
  "quotaResetHasPassed",
  "parseQuotaResetAt",
  "isCodexQuotaUsage",
  "quotaLabel",
  "dedupeQuotaUsagesByLabel",
  "compareQuotaUsageForDisplay",
  "patchChannelAgentPresenceFromAgent",
  "mergeLlmUsagePreferringQuotas",
  "mergeChannelPresence",
  "removeChannelAgentInstancePresence",
  "channelsAfterAgentInstanceOffline",
  "channelsWithAgentPresence",
  "agentPresenceEndsWaits",
  "patchChannelAgentPresenceFromMessage",
  "createChannelPresenceBatch",
  "sameChannelCatalogState",
  "compareChannelsForSidebar",
  "channelIsPinned",
  "channelPinnedAtMs",
  "compareChannelsByRecentActivity",
  "channelRecentActivityMs",
  "channelTitle",
  "sortChannels",
];

const shellFns = loadShellFunctions(
  shellModules,
  SHELL_FN_NAMES,
  "exports.mergeChannels = mergeChannels; exports.commitCatalogChannels = commitCatalogChannels;",
  {
    previewTime,
    QUOTA_DISPLAY_ORDER: ["5h", "1w", "2h", "1mo"],
    pemChooseIncomingAuthority,
    pemIsPeerChannelSnapshotStale,
    pemParseChannelRevision,
  },
);

const {
  agentMemberUsage,
  agentPresenceEndsWaits,
  channelsAfterAgentInstanceOffline,
  channelsWithAgentPresence,
  commitCatalogChannels,
  compareChannelAgentAvatarBirthOrder,
  createChannelPresenceBatch,
  mergeAccountLevelLlmUsage,
  mergeAgentInstancePresence,
  mergeChannelPresence,
  mergeChannels,
  mergeLlmUsagePreferringQuotas,
  patchChannelAgentPresenceFromAgent,
  patchChannelAgentPresenceFromMessage,
  removeChannelAgentInstancePresence,
  sameChannelCatalogState,
} = shellFns;

const pickSrc = (file, names) =>
  names.map((n) => extractFunctionSource(readDashboardSource(file), n, { fileName: file })).join("\n");

const statusViewFns = evaluateExtractedSource(
  [
    pickSrc("identity-avatar.tsx", ["identityStatusDotClass", "identityRestStatus"]),
    pickSrc("agent-work-intent.tsx", ["agentWaitingPhrase", "agentWaitingSubject", "elapsedLabel"]),
    pickSrc("agent-runtime-notice.tsx", ["agentRuntimeIssuePhrase", "agentRuntimeNoticePhrase"]),
  ].join("\n"),
  { Layers: "Layers", SquareTerminal: "SquareTerminal" },
);

const agentMember = (instances, extra = {}) => ({
  registration: FIXTURE_AGENT_REGISTRATION,
  kind: "agent",
  instances,
  ...extra,
});

const channelWithMember = (key, instances, { id = "channel-1", memberExtra = {}, extraPresence = {} } = {}) =>
  decodeChannelSnapshot({ id, memberPresence: { [key]: agentMember(instances, memberExtra), ...extraPresence } });

const instanceRec = (overrides = {}) => ({
  id: "instance-1",
  channelInstanceId: "1",
  connectedAt: "2026-08-01T10:00:00.000Z",
  lastSeenAt: "2026-08-01T10:00:00.000Z",
  status: "online",
  ...overrides,
});

const workingInst = (overrides = {}) => ({
  id: "instance-1",
  channelId: "channel-1",
  channelInstanceId: 1,
  status: "busy",
  runtimeState: "working",
  lastSeenAt: "2026-09-19T12:00:00.000Z",
  connectedAt: "2026-09-19T11:00:00.000Z",
  statusChips: [{ label: "chore/release", kind: "branch" }],
  model: "claude-fable-5-1",
  ...overrides,
});

const hbAgent = (overrides = {}, instOverrides = undefined) => ({
  id: "agent:claude",
  name: "Claude",
  lastSeenAt: "2026-09-19T12:00:00.000Z",
  instances: [workingInst(instOverrides)],
  ...overrides,
});

const quotaSample = (percent, at = "2026-09-19T12:01:00.000Z", extra = {}) => ({
  quotaSource: "provider_api",
  quotaObservedAt: at,
  quotaUsages: [{ label: "5h", percent }],
  ...extra,
});

const patchBatch = (channels, agents) => {
  const batch = createChannelPresenceBatch(channels);
  batch.applyPresence(agents);
  return batch.getSnapshot();
};

const patchOneAgent = (channels, agent) => patchBatch(channels, [agent]);

function countedChannelSpace(sameAgent = false) {
  let reads = 0;
  let idReads = 0;
  const channels = Array.from({ length: 1000 }, (_, i) =>
    decodeChannelSnapshot({
      get id() {
        idReads += 1;
        return `channel-${i}`;
      },
      name: `conversation-${i}`,
      get memberPresence() {
        reads += 1;
        return {
          [`agent:${sameAgent ? 0 : i}`]: agentMember([
            workingInst({ id: `instance-${i}`, channelId: `channel-${i}` }),
          ]),
        };
      },
    }),
  );
  return { channels, reads: () => reads, idReads: () => idReads };
}

test("catalog merge, viewer reads, cached replay, and leased queries preserve monotonic state", async () => {
  const cached = channelWithMember("agent-1", []);
  let channels = commitCatalogChannels([], [cached], new Set([cached]));
  const conn = instanceRec({ connectedAt: "2026-10-13T07:45:58Z", lastSeenAt: "2026-10-13T07:45:58Z" });
  channels = mergeChannels(channels, [channelWithMember("agent-1", [conn])]);
  channels = commitCatalogChannels(channels, [cached], new Set());
  assert.deepEqual(channelInstances(channels[0]).map((i) => i.id), ["instance-1"]);
  const fresh = channelWithMember("agent-1", []);
  assert.deepEqual(channelInstances(commitCatalogChannels(channels, [fresh], new Set([fresh]))[0]), []);
  assert.deepEqual(commitCatalogChannels([], [cached], new Set()).map((c) => c.id), ["channel-1"]);

  const attn = (seq) => ({
    channelId: "channel-1",
    unreadAttentionCount: 1,
    lastMessageId: `m${seq}`,
    lastMessageSequence: seq,
    updatedAt: "2026-10-13T08:00:00Z",
  });
  const chRead = (extra = {}) => ({
    id: "channel-1",
    messageCount: 42,
    historyHeadSequence: 42,
    readSequence: 42,
    updatedAt: "2026-10-13T08:00:42Z",
    ...extra,
  });

  const live = chRead({ readSequence: 40, lastMessage: { messageId: "m42", sentAt: "2026-10-13T08:00:42Z" } });
  const stale = chRead({
    messageCount: 41,
    historyHeadSequence: 41,
    readSequence: 41,
    updatedAt: "2026-10-13T08:00:41Z",
    lastMessage: { messageId: "m41", sentAt: "2026-10-13T08:00:41Z" },
  });
  const settled = [];
  const [merged] = mergeChannels([live], [stale], (c) => {
    settled.push(c.messageCount);
    return c;
  });
  assert.equal(merged.messageCount, 42);
  assert.equal(merged.readSequence, 41);
  assert.equal(merged.lastMessage.messageId, "m42");
  assert.deepEqual(settled, [41]);
  assert.equal(mergeChannels([live], [{ ...stale, messageCount: 44, historyHeadSequence: 44 }])[0].messageCount, 44);
  assert.deepEqual(mergeChannels([], [stale])[0], decodeChannelSnapshot(stale));

  let cursorCh = mergeChannels([], [chRead({ readSequence: 40, attention: attn(41) })]);
  cursorCh = cursorCh.map((c) => withChannelReadState(c, { readSequence: 42, attention: undefined }));
  const staleAttn = chRead({ messageCount: 41, historyHeadSequence: 41, readSequence: 40, attention: attn(41) });
  assert.equal(mergeChannels(cursorCh, [staleAttn])[0].attention, undefined);
  assert.equal(mergeChannels(cursorCh, [{ ...staleAttn, attention: attn(43) }])[0].attention.lastMessageSequence, 43);

  const reads = createViewerReads();
  let waitCh = mergeChannels([], [chRead({ attention: attn(41) })], reads.settle, reads.outdated);
  const askedBefore = chRead({ attention: attn(41) });
  readAskedNow()(askedBefore);
  reads.answered("channel-1");
  waitCh = waitCh.map((c) => withChannelReadState(c, { readSequence: 42, attention: undefined }));
  assert.equal(mergeChannels(waitCh, [askedBefore], reads.settle, reads.outdated)[0].attention, undefined);
  const askedAfter = chRead({ attention: attn(41) });
  readAskedNow()(askedAfter);
  assert.equal(mergeChannels(waitCh, [askedAfter], reads.settle, reads.outdated)[0].attention.lastMessageSequence, 41);

  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const hub = chRead({ messageCount: 41, historyHeadSequence: 41, readSequence: 40 });
  const doRead = (isFresh) =>
    client.fetchQuery(
      leasedResolveQuery({
        queryKey: ["xmatrix", "hub", "user", "channels", "space", "resolve", ["channel-1"], null, true],
        lease: { id: 1 },
        fresh: isFresh,
        asked: readAskedNow,
        read: async () => ({ protocolVersion: 1, pathsByChannelId: {}, channels: [{ ...hub }] }),
      }),
    );
  try {
    let qCh = mergeChannels([], (await doRead()).channels, reads.settle, reads.outdated);
    Object.assign(hub, chRead({ attention: attn(41) }));
    qCh = mergeChannels(qCh, (await doRead(true)).channels, reads.settle, reads.outdated);
    assert.equal(qCh[0].attention.lastMessageSequence, 41);
    reads.answered("channel-1");
    qCh = qCh.map((c) => withChannelReadState(c, { readSequence: 42, attention: undefined }));
    const cachedRes = (await doRead()).channels;
    assert.equal(reads.outdated(cachedRes[0]), true);
    assert.equal(mergeChannels(qCh, cachedRes, reads.settle, reads.outdated)[0].attention, undefined);
  } finally {
    client.clear();
  }
});

test("birth order, presence merge, messages, wake/sleep, offline removal, and quota expiry contracts", () => {
  const older = { key: "a:old", member: "a", instance: instanceRec({ id: "old" }),
    connectedAt: "2026-08-01T10:00:00.000Z", instanceIndex: 0 };
  const newer = { key: "b:new", member: "b",
    instance: instanceRec({ id: "new", connectedAt: "2026-08-01T11:00:00.000Z" }),
      connectedAt: "2026-08-01T11:00:00.000Z", instanceIndex: 0 };
  assert.deepEqual([newer, older].sort(compareChannelAgentAvatarBirthOrder).map((x) => x.key), ["a:old", "b:new"]);

  const initial = instanceRec({ status: "idle", connectedAt: "2026-09-19T10:00:00Z",
    lastSeenAt: "2026-09-19T10:00:00Z" });
  const live = mergeAgentInstancePresence(initial, {
    ...initial,
    status: "busy",
    activity: "Working",
    lastSeenAt: "2026-09-19T10:00:10Z",
    model: "gpt-live",
    effort: "high",
    statusChips: [{ id: "model", label: "Model", value: "gpt-live" }],
    gitBranch: "fix/presence",
    runtimeState: { status: "running" },
  });
  assert.equal(live.connectedAt, initial.connectedAt);
  assert.equal(mergeAgentInstancePresence(live, { ...live, status: "idle", lastSeenAt: "2026-09-19T10:00:05Z" }), live);
  const offline = mergeAgentInstancePresence(live,
    { ...live, status: "offline", offlineReason: "machine_offline", lastSeenAt: "2026-09-19T10:00:01Z" });
  assert.equal(offline.offlineReason, "machine_offline");
  assert.equal(offline.lastSeenAt, live.lastSeenAt);
  const back = mergeAgentInstancePresence(offline, { ...initial, status: "idle", lastSeenAt: "2026-09-19T10:00:20Z" });
  assert.equal(back.offlineReason, undefined);
  assert.equal(back.activity, undefined);
  assert.equal(back.model, "gpt-live");

  const emptyCh = decodeChannelSnapshot({ id: "channel-1", memberPresence: {} });
  const noOrd = patchChannelAgentPresenceFromMessage(emptyCh, {
    channelId: "channel-1",
    sentAt: "2026-09-05T00:00:00Z",
    from: { kind: "agent", identityId: "agent:codex", instanceId: "inst-new" },
  });
  assert.equal(channelInstances(noOrd).length, 0);
  assert.equal(
    patchChannelAgentPresenceFromMessage(emptyCh, {
      channelId: "channel-1",
      sentAt: "2026-09-05T00:00:00Z",
      from: { kind: "agent", identityId: "agent:x", instanceId: "x", channelInstanceId: "1", originChannelId: "other" },
    }),
    emptyCh,
  );
  assert.throws(() => removeChannelAgentInstancePresence(emptyCh, { agentId: "x", channelInstanceId: "1" }), TypeError);

  const two = channelWithMember("agent:codex", [
    instanceRec({ id: "i-1", channelInstanceId: "1" }),
    instanceRec({ id: "i-2", channelInstanceId: "2", status: "busy" }),
  ], { memberExtra: { label: "Codex" } });
  const afterMsg = patchChannelAgentPresenceFromMessage(two, {
    channelId: "channel-1",
    sentAt: "2026-08-01T10:05:00Z",
    from: { kind: "agent", identityId: "agent:codex", instanceId: "i-1", label: "Codex" },
  });
  assert.equal(firstChannelInstance(afterMsg).status, "busy");
  const afterOff1 = channelsAfterAgentInstanceOffline([two],
    { channelId: "channel-1", agentId: "agent:codex", instanceId: "i-1" });
  assert.deepEqual(channelInstances(afterOff1[0]).map((i) => i.id), ["i-2"]);
  const afterOff2 = channelsAfterAgentInstanceOffline(afterOff1,
    { channelId: "channel-1", agentId: "agent:codex", instanceId: "i-2" });
  assert.deepEqual(legacyChannelMembers(afterOff2[0]), {});

  const asleep = instanceRec({ id: "ch:1", status: "offline", rest: "sleeping", lastSeenAt: "2026-10-02T07:50:00Z" });
  const woken = patchChannelAgentPresenceFromMessage(
    channelWithMember("ch:1", [asleep], { id: "ch", memberExtra: { label: "claude" } }),
    { channelId: "ch", sentAt: "2026-10-02T08:26:10Z",
      from: { kind: "agent", identityId: "ch:1", instanceId: "ch:1", channelInstanceId: "1" } },
  );
  assert.equal(firstChannelInstance(woken).status, "busy");
  assert.equal(firstChannelInstance(woken).rest, undefined);
  assert.equal(firstChannelInstance(mergeChannels([woken],
    [channelWithMember("ch:1", [asleep], { id: "ch" })])[0]).status,
    "busy");
  const pushedAsleep = decodeChannelAgentPresence("ch", { "ch:1": agentMember([asleep], { label: "claude" }) });
  assert.equal(firstChannelInstance(channelsWithAgentPresence([woken], "ch", pushedAsleep)[0]).status, "busy");
  assert.equal(channelsWithAgentPresence([woken], "other", pushedAsleep)[0], woken);
  assert.equal(decodeChannelAgentPresence("ch", undefined), undefined);

  const mkA = (rest) =>
    decodeChannelAgentPresence("ch", {
      "ch:1": agentMember([instanceRec({ id: "ch:1", status: rest ? "offline" : "busy", ...(rest ? { rest } : {}) })]),
    });
  for (const [b, a, exp] of [
    [mkA(), mkA("sleeping"), false],
    [mkA("sleeping"), mkA(), false],
    [mkA("sleeping"), decodeChannelAgentPresence("ch", {}), true],
    [mkA("sleeping"), mkA("wake_failed"), true],
    [undefined, mkA("wake_failed"), true],
    [undefined, mkA("sleeping"), false],
  ]) {
    assert.equal(agentPresenceEndsWaits(b, a), exp);
  }

  const oldQ = quotaSample(99, "2026-10-03T21:00:00Z", { totalTokens: 7 });
  const freshQ = quotaSample(12, "2026-10-03T21:01:00Z", { totalTokens: 9 });
  const acc = mergeAccountLevelLlmUsage(oldQ, freshQ);
  assert.equal(acc.quotaUsages[0].percent, 12);
  assert.equal(mergeAccountLevelLlmUsage(acc, oldQ).quotaUsages[0].percent, 12);
  const expQ = { quotaState: "unknown", quotaObservedAt: "2026-10-03T21:01:00Z" };
  const cleared = mergeAccountLevelLlmUsage(freshQ, expQ);
  assert.equal(cleared.quotaUsages, undefined);
  assert.equal(mergeLlmUsagePreferringQuotas(freshQ, expQ).quotaUsages, undefined);
  assert.equal(agentMemberUsage({ usage: expQ, instances: [{ id: "o", status: "busy", usage: freshQ }] }).quotaUsages,
    undefined);
  assert.equal(agentMemberUsage({ usage: { quotaState: "unknown" },
    instances: [{ id: "o", status: "busy", usage: freshQ }] }).quotaUsages[0].percent,
    12);
});

test("idempotent presence patches, routing batches, isolation, and startup presence coverage", () => {
  const baseChannels = [
    decodeChannelSnapshot({
      id: "channel-1",
      name: "general",
      memberPresence: { "agent:claude": agentMember([workingInst()],
        { label: "Claude", lastSeenAt: "2026-09-19T12:00:00.000Z" }) },
    }),
  ];
  const first = patchOneAgent(baseChannels, hbAgent());
  const second = patchOneAgent(first, hbAgent());
  assert.equal(second, first);
  assert.equal(firstChannelInstance(second[0]), firstChannelInstance(first[0]));

  const changed = patchOneAgent(first, hbAgent({}, { status: "idle", lastSeenAt: "2026-09-19T12:00:05.000Z" }));
  assert.notEqual(changed, first);
  assert.equal(firstChannelInstance(changed[0]).status, "idle");
  assert.equal(firstChannelInstance(changed[0]).statusChips[0].label, "chore/release");

  const offline = patchOneAgent(first, hbAgent({}, { status: "offline", offlineReason: "machine_offline" }));
  assert.equal(firstChannelInstance(offline[0]).offlineReason, "machine_offline");
  assert.equal(firstChannelInstance(patchOneAgent(offline, hbAgent({}, { status: "idle" }))[0]).offlineReason,
    undefined);

  const otherRun = hbAgent({ activity: "Elsewhere", usage: quotaSample(95) }, { id: "other", channelId: "other-ch" });
  assert.equal(patchChannelAgentPresenceFromAgent(baseChannels[0], otherRun), baseChannels[0]);

  for (const sameAgent of [false, true]) {
    const counted = countedChannelSpace(sameAgent);
    const reports = counted.channels.map((ch, i) =>
      hbAgent({ id: `agent:${sameAgent ? 0 : i}`, usage: quotaSample(95) },
        { id: `instance-${i}`, channelId: ch.id, activity: "New" }),
    );
    const updated = patchBatch(counted.channels, reports);
    assert.ok(counted.reads() < 20_000);
    assert.equal(firstChannelInstance(updated[999]).activity, "New");
  }

  const counted = countedChannelSpace();
  const store = createRealtimeCollection(counted.channels);
  let prev;
  for (let step = 0; step < 30; step += 1) {
    const basis = store.getSnapshot();
    const batch = createChannelPresenceBatch(basis, prev?.takeRouting(basis));
    const inst = workingInst({ id: `instance-${step}`, channelId: `channel-${step}`, activity: `Live ${step}` });
    batch.applyPresence([hbAgent({ id: `agent:${step}`, instances: [inst] })]);
    batch.applyChannel(decodeChannelSnapshot({ id: inst.channelId, name: `conversation-${step}`,
      memberPresence: { [`agent:${step}`]: agentMember([inst]) } }));
    store.receive(batch.getLiveUpdates(), batch.acceptLiveSnapshot);
    prev = batch;
  }
  assert.equal(firstChannelInstance(store.get("channel-29")).activity, "Live 29");
  assert.equal(store.getSnapshot()[999], counted.channels[999]);

  // Seal, reentrant write, conflict, rejection, and malformed snapshot isolation
  const s2 = createRealtimeCollection(baseChannels);
  const b2 = createChannelPresenceBatch(s2.getSnapshot());
  assert.throws(() => b2.acceptLiveSnapshot([]), /after sealing/);
  b2.applyPresence([hbAgent({}, { activity: "Staged" })]);
  const updates = b2.getLiveUpdates();
  assert.throws(() => b2.applyChannel({ id: "late", name: "Late" }), /published presence batch/);
  s2.receive(updates, b2.acceptLiveSnapshot);
  assert.throws(() => b2.acceptLiveSnapshot(s2.getSnapshot()), /accepted once/);

  const b3 = createChannelPresenceBatch(baseChannels);
  b3.applyPresence([hbAgent()]);
  const { previous, updated } = b3.applyChannel(
    decodeChannelSnapshot({ ...baseChannels[0],
      memberPresence: { "member:new": agentMember([workingInst({ id: "inst-new", channelInstanceId: "2" })]) } }),
  );
  assert.equal(sameChannelCatalogState(previous, updated), false);
  assert.throws(() => b3.applyPresence([hbAgent({}, { activity: "Old", lastSeenAt: "2026-09-19T12:00:02.000Z" })]),
    ChannelPresenceConflict);
  assert.throws(() => b3.applyChannel({ ...baseChannels[0], name: "x" }, () => { throw new Error("boom"); }), /boom/);
  b3.applyChannel({ id: "malformed", name: "Malformed", memberPresence: { m: agentMember({}) } });
  assert.equal(b3.getSnapshot().find((c) => c.id === "malformed").presence, undefined);

  // Startup presence coverage (unknown vs agents-only vs full)
  const unknown = memberPresence({ id: "channel" }, "user:viewer");
  assert.equal(unknown.status, undefined);
  assert.equal(presenceStatusLabel(unknown), "Status unknown");
  const full = decodeChannelSnapshot({ id: "ch",
    memberPresence: { "user:viewer": { kind: "user", status: "online" } } });
  const agentsOnly = decodeChannelSnapshot({ id: "ch", presenceCoverage: "agents",
    memberPresence: { "user:viewer": { kind: "user", status: "offline" } } });
  assert.equal(agentsOnly.presence.humans.size, 0);
  const kept = mergeChannelPresence(full.presence, agentsOnly.presence);
  assert.equal(memberPresence({ presence: kept }, "user:viewer").status, "online");
  assert.equal(mergeChannelPresence(full.presence, undefined), full.presence);
  const clearedHumans = mergeChannelPresence(kept, decodeChannelSnapshot({ id: "ch", memberPresence: {} }).presence);
  assert.equal(memberPresence({ presence: clearedHumans }, "user:viewer").status, "offline");
});

test("instance-store realtime records, activity fencing, quotas, renames, and patchOne parity", () => {
  const reg = { ownerUserId: "owner", machineId: "machine", harness: "codex" };
  const rec = (version, sequence, extra = {}) => ({
    id: "channel:1",
    channelId: "channel",
    channelInstanceId: "1",
    label: "codex:1",
    agentName: "codex",
    registration: reg,
    status: "busy",
    connectedAt: "2026-11-06T18:00:00Z",
    lastSeenAt: "2026-11-06T18:00:01Z",
    revision: { version, sequence },
    ...extra,
  });
  const win = (records = []) => decodeChannelSnapshot({ id: "channel", name: "Channel", instanceRecords: records,
    memberPresence: {} });

  const store = createRealtimeChannels([win()]);
  const cat0 = store.getCatalogSnapshot();
  let own = 0;
  let other = 0;
  store.subscribeKey("channel", () => { own += 1; });
  store.subscribeKey("other", () => { other += 1; });
  store.instances.receive([rec(2, 7)]);
  assert.equal(channelPresenceInstances(store.get("channel").presence).length, 1);
  assert.equal(store.getCatalogSnapshot(), cat0);
  store.receive([win([rec(2, 0, { status: "idle" })])]);
  store.set([win()]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").status, "busy");
  assert.equal(other, 0);
  assert.ok(own > 0);

  // Terminal fencing & reconcileMissing
  store.instances.receive([rec(3, 0, { status: "offline" })]);
  store.instances.receive([rec(2, 999, { status: "busy" })]);
  assert.deepEqual(buildAgentWorkItems(store.get("channel"), []), []);
  store.instances.receive([rec(4, 1, { status: "idle" })]);
  const asked = new Map([["channel:1", store.instances.get("channel:1")]]);
  store.instances.receive([rec(4, 2, { status: "busy" })]);
  store.instances.reconcileMissing(["channel:1"], asked);
  assert.equal(store.instances.get("channel:1").revision.sequence, 2);
  store.instances.reconcileMissing(["channel:1"], new Map([["channel:1", store.instances.get("channel:1")]]));
  assert.equal(store.instances.get("channel:1"), undefined);

  // Activity fencing
  store.instances.receiveActivity([{ instanceId: "channel:1", channelId: "channel",
    revision: { version: 5, sequence: 1 }, intent: "No" }]);
  assert.equal(channelPresenceInstances(store.get("channel").presence).length, 0);
  store.instances.receive([rec(5, 4)]);
  store.instances.receiveActivity([
    { instanceId: "channel:1", channelId: "channel", revision: { version: 5, sequence: 6 }, intent: "Cur" },
    { instanceId: "channel:1", channelId: "channel", revision: { version: 5, sequence: 5 }, intent: "Old" },
  ]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, "Cur");
  store.instances.receive([rec(5, 7, { status: "idle" })]);
  assert.equal(store.get("channel").presence.instances.get("channel:1").intent, undefined);

  // Registration quota + Space-scoped rename across channels
  const pop = (id, spaceId = "space", key = reg) =>
    decodeChannelSnapshot({
      id,
      spaceId,
      memberPresence: {},
      instanceRecords: [
        rec(1, 1, {
          id: `${id}:1`,
          channelId: id,
          registration: key,
          registrationPresentation: { key: { ...key, spaceId }, displayName: "First", version: 1 },
        }),
      ],
    });
  const chA = pop("a");
  const s2 = createRealtimeChannels([chA, pop("b"), pop("c", "elsewhere"),
    pop("d", "space", { ...reg, machineId: "other" })]);
  const firstRec = chA.instanceRecords[0];
  s2.instances.receive([{ ...firstRec, revision: { version: 2, sequence: 0 },
    registrationPresentation: { ...firstRec.registrationPresentation, version: 2, displayName: "Next" } }]);
  assert.deepEqual(
    s2.getSnapshot().map((c) => c.presence.instances.get(`${c.id}:1`).agentName),
    ["Next", "Next", "First", "First"],
  );
  s2.set((cur) => patchChannelsRegistrationQuota(cur, reg,
    { quotaState: "observed", quotaSource: "provider_api", quotaObservedAt: "2026-11-06T19:00:00Z",
      quotaUsages: [{ label: "5h", percent: 40 }] }));
  assert.deepEqual(
    s2.getSnapshot().map((c) => c.presence.instances.get(`${c.id}:1`).usage?.quotaUsages[0].percent),
    [40, 40, 40, undefined],
  );
  s2.receiveQuota(reg, { quotaState: "unknown", quotaObservedAt: "2026-11-06T20:00:00Z" });
  assert.equal(s2.get("a").presence.instances.get("a:1").usage?.quotaUsages, undefined);
  const legacyCh = decodeChannelSnapshot({
    id: "legacy",
    memberPresence: { agent: { kind: "agent", label: "codex", registration: reg,
      instances: [rec(1, 1, { id: "legacy:1", channelId: "legacy" })] } },
  });
  s2.receive([legacyCh]);
  s2.instances.receive([], "legacy");
  assert.equal(s2.get("legacy").presence.instances.size, 0);

  // patchOne parity with set(placeChannel)
  const initial = Array.from({ length: 200 }, (_, i) => ({
    id: `ch-${i}`,
    spaceId: "space-1",
    name: `flow-${i}`,
    mode: "open",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: new Date(Date.UTC(2026, 11, 12, 0, 0, 200 - i)).toISOString(),
    messageCount: 40,
    historyHeadSequence: 40,
    lastMessageSequence: 40,
  }));
  const legacyStore = createRealtimeChannels(initial);
  const fastStore = createRealtimeChannels(initial);
  const legNotif = [];
  const fastNotif = [];
  legacyStore.subscribeKey("ch-100", () => legNotif.push("ch-100"));
  fastStore.subscribeKey("ch-100", () => fastNotif.push("ch-100"));
  let catFires = 0;
  fastStore.subscribeCatalog(() => { catFires += 1; });
  for (let step = 0; step < 30; step += 1) {
    const kind = step % 6 === 0 ? "catalog" : "live";
    const id = kind === "catalog" ? "ch-0" : `ch-${100 + (step % 20)}`;
    const updatedAt = new Date(Date.UTC(2026, 11, 12, 23, 0, step)).toISOString();
    const seq = 41 + step;
    legacyStore.set((cur) => {
      const idx = cur.findIndex((c) => c.id === id);
      return idx < 0 ? cur : placeChannel(cur, idx,
        { ...cur[idx], updatedAt, messageCount: seq, historyHeadSequence: seq });
    }, kind);
    fastStore.patchOne(id, (c) => ({ ...c, updatedAt, messageCount: seq, historyHeadSequence: seq }), placeChannel,
      kind);
  }
  assert.deepEqual(legNotif, fastNotif);
  assert.equal(catFires, 5);
  assert.deepEqual(fastStore.getSnapshot().map((c) => [c.id, c.messageCount]),
    legacyStore.getSnapshot().map((c) => [c.id, c.messageCount]));
  legacyStore.promote();
  fastStore.promote();
  assert.deepEqual(fastStore.getCatalogSnapshot().map((c) => [c.id, c.messageCount]),
    legacyStore.getCatalogSnapshot().map((c) => [c.id, c.messageCount]));
});

test("instance-live-state and instance-live-store frame batching, steps, diffs, phaseSince, and focus lifecycle",
  () => {
  const after = (frames, state = NO_INSTANCE_LIVE, at = 1_000) =>
    frames.reduce((held, next, i) => applyInstanceLive(held, liveFrame(next), at + i), state);

  assert.equal(isInstanceLiveFrame(liveFrame({ state: "tool", toolName: "Edit", toolDetail: "a.ts", toolDiff: "-a\n+b",
    workMessageId: "w", anchorMessageId: "m" })),
    true);
  for (const bad of [
    null, "x", { type: "instance_live" }, liveFrame({ type: "other" }), liveFrame({ instanceId: "" }),
    liveFrame({ seq: 1.5 }), liveFrame({ state: "sleeping" }), liveFrame({ append: "x".repeat(4_001) }),
    liveFrame({ toolDetail: 3 }), liveFrame({ toolDiff: 42 }), liveFrame({ workMessageId: {} }),
      liveFrame({ anchorMessageId: 1 }),
  ]) {
    assert.equal(isInstanceLiveFrame(bad), false);
  }

  let st = after([
    { seq: 1, state: "thinking", workMessageId: "w1", anchorMessageId: "b7" },
    { seq: 2, state: "tool", toolName: "Edit", workMessageId: "w1" },
    { seq: 3, state: "tool", toolName: "Edit", toolDetail: "src/app.tsx", toolDiff: "-old\n+new", workMessageId: "w1" },
    { seq: 4, state: "tool", toolName: "Bash", toolDetail: `  ${"x".repeat(250)}  `, workMessageId: "w1" },
  ]);
  const active = st.instances.get("instance-1");
  assert.equal(active.actions, 2);
  assert.equal(active.toolDetail.length, 160);
  assert.equal(active.steps[0].diff, "-old\n+new");
  assert.equal(instanceLiveProgress(active).anchorMessageId, "b7");
  assert.equal(instanceLiveLabel(active), "Bash");
  assert.equal(instanceLiveLabel(after([{ state: "tool" }]).instances.get("instance-1")), "Using a tool");
  assert.equal(instanceLiveLabel(after([{ state: "writing" }]).instances.get("instance-1")), "Writing");
  assert.equal(instanceLiveLabel(undefined), undefined);

  assert.equal(formatInstanceLiveProgress({ label: "status", detail: "  Waiting  " }), "Waiting");
  assert.equal(formatInstanceLiveProgress({ label: "status" }), "status");
  assert.equal(formatInstanceLiveProgress({ label: "Bash", detail: "pnpm test" }), "Bash · pnpm test");
  assert.equal(formatInstanceLiveProgress(undefined), undefined);

  // phaseSince transitions & authoritative Hub timestamp
  st = applyInstanceLive(st, liveFrame({ seq: 5, state: "thinking", workMessageId: "w1", phaseSince: 900 }), 5_000);
  const authProg = instanceLiveProgress(st.instances.get("instance-1"));
  assert.equal(authProg.phaseSince, 900);
  assert.equal(authProg.authoritativePhaseSince, true);
  assert.equal(resolveLivePhaseSince(authProg, { verb: "thinking", since: 100 }), 900);
  assert.equal(resolveLivePhaseSince({ state: "thinking", phaseSince: 200, authoritativePhaseSince: false },
    { verb: "thinking", since: 150 }),
    150);
  assert.equal(resolveLivePhaseSince({ state: "thinking", phaseSince: 200, authoritativePhaseSince: false },
    { verb: "tool", since: 100 }),
    200);
  assert.equal(resolveLivePhaseSince(undefined, { verb: "idle", since: 100 }), undefined);

  // clearLiveWork, idle, keepLiveInstances
  st = clearLiveWork(st, "w1", 6_000);
  assert.equal(st.instances.get("instance-1").actions, 0);
  st = applyInstanceLive(st, liveFrame({ seq: 6, state: "writing", workMessageId: "w1" }), 6_100);
  assert.equal(st.instances.get("instance-1").workMessageId, undefined);
  assert.equal(clearLiveWork(after([{ state: "writing" }]), "other", 1_500).instances.get("instance-1").state,
    "writing");
  assert.equal(after([{ state: "thinking" }, { seq: 2, state: "idle" }]).instances.size, 0);
  const two = after([{ state: "thinking" }, { instanceId: "i2", state: "tool", toolName: "Read" }]);
  assert.deepEqual([...keepLiveInstances(two, new Set(["instance-1"])).instances.keys()], ["instance-1"]);

  // Store batching, focus switching, rosterKnown=false, committedWork, unsubscribe
  let scheduled = null;
  let commits = 0;
  const store = createInstanceLiveStore({
    schedule: (fn) => { scheduled = fn; return () => { scheduled = null; }; },
    now: () => 1_000,
  });
  const unsub = store.subscribe(() => { commits += 1; });
  store.focus("channel-1");
  store.instances("channel-1", new Set(["instance-1"]));
  for (let seq = 1; seq <= 5; seq += 1) store.receive(liveFrame({ seq, state: "tool", toolName: "Read",
    workMessageId: "w1" }));
  assert.equal(commits, 0);
  scheduled();
  assert.equal(commits, 1);
  const p1 = store.progress("instance-1");
  store.receive(liveFrame({ seq: 6, state: "tool", toolName: "Read", workMessageId: "w1" }));
  scheduled();
  assert.equal(store.progress("instance-1"), p1);
  store.committedWork("w1");
  assert.equal(store.progress("instance-1").actions, 0);
  store.focus("channel-2");
  assert.equal(store.label("instance-1"), undefined);
  store.instances("channel-2", new Set(), false);
  store.receive(liveFrame({ channelId: "channel-2", state: "tool", toolName: "status" }));
  scheduled();
  assert.equal(store.label("instance-1"), "status");
  store.instances("channel-2", new Set(), true);
  assert.equal(store.label("instance-1"), undefined);
  unsub();
  store.clear();
});

test("draft standby state machine, TTL rollback, and SSR section/bar rendering", () => {
  const CODEX = { ownerUserId: "u1", machineId: "m1", machineName: "Workstation", harness: "codex", agentName: "codex",
    standbyState: "ready", warmCapable: true };
  const CLAUDE = { ownerUserId: "u1", machineId: "m2", machineName: "Laptop", harness: "claude", agentName: "claude",
    standbyState: "warming", warmCapable: true };
  const EMPTY = { kind: "loaded", registeredCount: 0, enabledCount: 0, onlineEnabledCount: 0,
    manualOnlyOnlineCount: 0 };
  const MANUAL = { kind: "loaded", registeredCount: 3, enabledCount: 3, onlineEnabledCount: 1,
    manualOnlyOnlineCount: 1 };
  const OFFLINE = { kind: "loaded", registeredCount: 3, enabledCount: 3, onlineEnabledCount: 0,
    manualOnlyOnlineCount: 0 };

  for (const bad of [null, {}, { collaborator: null }, { collaborator: null, candidates: [CODEX] },
    { collaborator: { ...CODEX, model: 42 }, candidates: [CODEX] }]) {
    assert.deepEqual(parseStandbyCollaboratorResponse(bad), { ok: false });
  }
  assert.deepEqual(parseStandbyCollaboratorResponse({ collaborator: null, candidates: [] }),
    { ok: true, kind: "empty" });
  assert.equal(parseStandbyCollaboratorResponse({ collaborator: CODEX, candidates: [CODEX, CLAUDE] }).kind, "active");
  assert.deepEqual(buildStandbyQuerySnapshot({ collaborator: null, candidates: [CODEX], loading: false, error: false,
    loaded: true }),
    { kind: "error" });

  // Exhaustive invariant sweep across standby x catalog x allowSwitch
  const standbyCases = [{ kind: "idle" }, { kind: "loading" }, { kind: "error" }, { kind: "loaded_empty" },
    { kind: "loaded_active", collaborator: CODEX, candidates: [CODEX, CLAUDE] }];
  const catalogCases = [{ kind: "loading" }, { kind: "error" }, EMPTY, OFFLINE, MANUAL];
  for (const standby of standbyCases) {
    for (const catalog of catalogCases) {
      for (const allowSwitch of [false, true]) {
        const res = resolveDraftStandbyPanelState({ standby, catalog, allowSwitch });
        assert.equal(res.kind === "unconnected",
          standby.kind === "loaded_empty" && catalog.kind === "loaded" && catalog.registeredCount === 0);
        if (standby.kind === "loaded_active") assert.equal(res.canSwitch, allowSwitch);
      }
    }
  }

  assert.deepEqual(summarizeSpaceAgentRegistrations({ isSuccess: false, isError: false }), { kind: "loading" });
  assert.deepEqual(summarizeSpaceAgentRegistrations({ isSuccess: false, isError: true }), { kind: "error" });
  assert.deepEqual(summarizeSpaceAgentRegistrations({ isSuccess: true, isError: false,
    registrations: [{ state: "revoked" }] }),
    EMPTY);
  assert.deepEqual(
    summarizeSpaceAgentRegistrations({
      isSuccess: true,
      isError: false,
      registrations: [
        { state: "enabled", live: { machine: { online: true, autoAssign: false }, running: [] } },
        { state: "enabled", live: { machine: { online: false }, running: [] } },
        { state: "enabled", live: { machine: { online: false }, running: [] } },
      ],
    }),
    MANUAL,
  );

  const t0 = 1_000_000;
  const readyClaude = { ...CLAUDE, standbyState: "ready" };
  const decoded = decodeStandbyCommit({ collaborator: { ...CODEX, standbyState: "online" },
    candidates: [{ ...CODEX, standbyState: "online" }, readyClaude, CLAUDE] },
    null, t0);
  assert.equal(decoded.committed.readyObservedAt, t0);
  assert.equal(projectCollaboratorHint(decoded.committed.collaborator).agentName, "codex");
  assert.equal(applyOptimisticCollaboratorSwitch(readyClaude, decoded.committed.candidates).nextKey.harness, "claude");
  assert.equal(resolveCommittedRollback(decoded.committed, t0 + 60_000).readyObservedAt, t0);
  const expired = resolveCommittedRollback(decoded.committed, t0 + MACHINE_STANDBY_SLOT_TTL_MS + 1_000);
  assert.equal(expired.readyObservedAt, null);
  assert.equal(expired.candidates[1].standbyState, "online");
  assert.equal(expired.candidates[2].standbyState, "warming");
  assert.equal(downgradeExpiredReadySnapshot(CODEX, [CODEX, readyClaude, CLAUDE]).collaborator.standbyState, "online");
  const scoped = projectScopedStandbyView({ scopeKey: "a", collaborator: CODEX, candidates: [CODEX], loading: false,
    switching: false, error: false, switchError: false, loaded: true },
    "b", true);
  assert.equal(scoped.collaborator, null);
  assert.equal(scoped.loading, true);

  const base = { locale: "zh", collaborator: null, candidates: [], loading: false, switching: false, catalog: EMPTY,
    onConnectAgent: () => {}, onRetry: () => {} };
  for (const [props, re] of [
    [{ ...base, error: true, loaded: false }, /draft-standby-error/],
    [{ ...base, loaded: true, catalog: MANUAL }, /已有 1 位在线 AI/],
    [{ ...base, loaded: true, catalog: OFFLINE }, /draft-standby-registered-unavailable/],
    [{ ...base, loaded: true, catalog: EMPTY }, /draft-standby-empty/],
    [{ ...base, collaborator: CODEX, candidates: [CODEX, CLAUDE], loaded: true, switchError: true,
      onSelectCollaborator: () => {} },
      /draft-standby-switch-error/],
  ]) {
    const sHtml = renderToStaticMarkup(React.createElement(DraftStandbyCollaboratorSection, props));
    const bHtml = renderToStaticMarkup(React.createElement(DraftStandbyCollaboratorBar, props));
    assert.match(sHtml, re);
    assert.match(bHtml, re);
    assert.doesNotMatch(sHtml, /\bshadow-/);
  }
});

test("collaborators model, presence repair, agent status, tag edits, work view, rail helpers, quiet meta, and work summary",
  (t) => {
  // Collaborators model
  const space = {
    id: "s1",
    name: "Lab",
    ownerId: "u-daniel",
    members: [
      { userId: "u-daniel", name: "Daniel", email: "d@e.com", role: "owner" },
      { userId: "u-alice", name: "Alice", email: "a@e.com", role: "member" },
      { userId: "u-cara", name: "Cara", email: "c@e.com", role: "member" },
      { userId: "u-bob", name: null, email: "bob@e.com", role: "member" },
    ],
  };
  const chAgents = decodeChannelSnapshot({ id: "ch-1", spaceId: "s1", name: "d", mode: "open",
    presenceCoverage: "agents", memberPresence: {} });
  const h1 = buildRailHumanCollaborators({ channel: chAgents, space, currentUserId: "u-daniel" });
  assert.equal(h1[0].avatarStatus, "online");
  assert.equal(h1[1].avatarStatus, undefined);
  assert.equal(h1.find((h) => h.userId === "u-bob").displayName, "bob@e.com");

  const chFull = decodeChannelSnapshot({
    id: "ch-2",
    spaceId: "s1",
    name: "t",
    mode: "open",
    memberPresence: {
      "user:u-daniel": { kind: "user", label: "Daniel", status: "online", focused: true },
      "user:u-alice": { kind: "user", label: "Alice", status: "online" },
      "user:u-cara": { kind: "user", label: "Cara", status: "offline" },
      "user:u-bob": { kind: "user", label: "Bob", status: "offline" },
      "agent:ag": { kind: "agent", label: "ag", status: "busy",
        registration: { ownerUserId: "u-daniel", machineId: "m1", harness: "antigravity" },
          instances: [{ id: "ch-2:1", status: "busy", channelInstanceId: "1" }] },
    },
  });
  const part = partitionRailHumanCollaborators(
    buildRailHumanCollaborators({
      channel: chFull,
      space,
      currentUserId: "u-daniel",
      workingCursors: [{ channelId: "ch-2", actor: { kind: "user", id: "u-cara", name: "Cara" }, verb: "editing",
        blockId: "m9", since: 1 }],
    }),
  );
  assert.deepEqual(part.activeHumans.map((h) => h.displayName), ["Daniel", "Alice", "Cara"]);
  assert.deepEqual(part.inactiveHumans.map((h) => h.displayName), ["Bob"]);
  assert.equal(buildMobileCollaboratorSummary(chFull, space, "u-daniel").total, 5);

  // Presence repair throttling and eviction
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const reqs = [];
  const repair = createChannelPresenceRepair((id) => {
    reqs.push(id);
    const page = decodeChannelCatalogPage({ rows: [{ channel: { id,
      memberPresence: { bad: { kind: "agent", instances: [{ id: "a" }] } } } }] });
    assert.equal(page.rows[0].channel.presence, undefined);
  });
  const missing = new ChannelPresenceConflict("ch", "i1");
  repair(missing);
  repair(missing);
  now = 1_001;
  repair(missing);
  for (let i = 0; i < 10; i += 1) { now += 1_001; repair(missing); }
  assert.equal(reqs.length, 3);
  for (let i = 0; i < 600; i += 1) repair(new ChannelPresenceConflict("ch", `n-${i}`));
  now += 300_001;
  repair(missing);
  assert.equal(reqs.length, 604);

  // Agent status, dots, waiting phrases, runtime notices
  for (const [inst, expSt, expLbl] of [
    [{ id: "c:1", status: "offline", rest: "waking" }, "waking", "Starting"],
    [{ id: "c:1", status: "offline", rest: "waking", offlineReason: "machine_offline" }, "machine offline",
      "Machine offline"],
    [{ id: "c:1", status: "offline", rest: "wake_failed" }, "wake_failed", "Wake failed"],
    [{ id: "c:1", status: "offline", rest: "interrupted" }, "interrupted", "Interrupted"],
    [{ id: "c:1", status: "offline", rest: "sleeping" }, "sleeping", "Sleeping"],
    [{ id: "c:1", status: "busy", runtimeState: { status: "running", waiting: { kind: "tool", sinceMillis: 1 } } },
      "waiting", "Busy"],
    [{ id: "c:1", status: "busy", runtimeState: { status: "running", issue: { kind: "retrying", sinceMillis: 1 } } },
      "waiting", "Busy"],
  ]) {
    assert.equal(agentInstanceDisplayStatus({ agentId: "c:1", events: [], instance: inst, name: "claude" }), expSt);
    assert.equal(agentInstancePresenceLabel(inst), expLbl);
  }
  assert.match(statusViewFns.identityStatusDotClass("waiting"), /\bbg-amber-500\b.*\bapp-status-dot-ring\b/);
  assert.equal(statusViewFns.identityStatusDotClass("online"), statusViewFns.identityStatusDotClass("idle"));
  assert.equal(statusViewFns.identityRestStatus("wake_failed"), "wake_failed");
  assert.equal(statusViewFns.identityRestStatus("offline"), undefined);
  assert.equal(statusViewFns.agentWaitingPhrase({ kind: "tool", label: "CI", sinceMillis: 1_000 }, 241_000),
    "waiting: CI · 4m");
  assert.equal(statusViewFns.agentWaitingPhrase({ kind: "background", sinceMillis: 1_000 }, 5_701_000),
    "waiting: tasks · 1h 35m");
  assert.deepEqual(statusViewFns.agentWaitingSubject({ kind: "background", count: 1, sinceMillis: 1 }),
    { word: "1 task", icon: "Layers" });
  assert.equal(statusViewFns.agentRuntimeIssuePhrase({ kind: "stalled", sinceMillis: 1_000 }, 301_000),
    "No runtime progress · 5m");
  assert.equal(statusViewFns.agentRuntimeNoticePhrase({ severity: "error", sinceMillis: 1 }), "Agent error notice");

  // Agent instance tag edits & collaborator attribute declaration
  const OPUS = { id: "claude-opus-5", model: "claude-opus-5", displayName: "Opus 5", defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "high" }] };
  const SONNET = { id: "claude-sonnet-5", model: "claude-sonnet-5", displayName: "Sonnet 5" };
  const tagInst = {
    id: "i1",
    label: "claude",
    model: "claude-sonnet-5",
    pendingModel: "claude-opus-5",
    effort: "medium",
    pendingEffort: "high",
    models: [SONNET, OPUS],
    commands: [
      { token: "/model", label: "Model", mode: "typed", argumentSource: "agent-models" },
      { token: "/effort", label: "Effort", mode: "typed", argumentSource: "agent-efforts" },
    ],
  };
  assert.deepEqual(agentInstanceTagEdits({ ...tagInst, model: "claude-opus-5" }).map((e) => e.chipId),
    ["model", "effort"]);
  assert.deepEqual(agentInstanceTagEdits({ ...tagInst, models: [] }), []);
  const fastEdits = agentInstanceTagEdits({
    ...tagInst,
    model: "grok-4.7-fast",
    models: [
      { id: "grok-4.7-build-fast", model: "grok-4.7-build-fast", displayName: "Grok 4.7 Fast",
        description: "Fast variant. 2x the price.", aliases: ["grok-4.7-fast"] },
    ],
  });
  const fastOption = fastEdits.find((edit) => edit.chipId === "model").options[0];
  assert.equal(fastOption.value, "grok-4.7-build-fast");
  assert.equal(agentInstanceTagOptionSelected(fastOption, "grok-4.7-fast"), true);
  assert.equal(agentInstanceTagOptionSelected(fastOption, "grok-4.7"), false);
  assert.equal(agentInstancePendingTagValue(tagInst, "model").label, "Opus 5");
  assert.equal(agentInstancePendingTagValue(tagInst, "effort").label, "high");
  assert.equal(agentInstancePendingModelSummary(tagInst).label, "Sonnet 5 → Opus 5");
  const decl = buildCollaboratorAttributeUpdateDeclaration({
    channel: {
      id: "ch-1",
      presence: {
        channelId: "ch-1",
        humans: new Map(),
        instances: new Map([
          ["ch-1:6", { id: "ch-1:6", agentName: "ag", channelInstanceId: "6", machineId: "m1", model: "m-a",
            effort: "high", status: "idle" }],
        ]),
      },
    },
    instance: { id: "ch-1:6", channelInstanceId: "6" },
    chipId: "effort",
    value: "xhigh",
    machines: [{ id: "m1", name: "work-box" }],
  });
  assert.equal(decl, "@ag:6  machine:work-box  model:m-a  effort:xhigh");

  // Work view, rail helpers, quiet meta, work activity summary
  assert.equal(channelAgentAttentionCount(null), 0);
  const wCh = {
    id: "c1",
    presence: {
      humans: new Map(),
      instances: new Map([
        ["i1", { id: "i1", channelInstanceId: "1", agentName: "claude", status: "online" }],
        ["i2", { id: "i2", channelInstanceId: "2", agentName: "codex", status: "busy",
          runtimeState: { status: "running", waiting: { kind: "background", sinceMillis: 1 } } }],
        ["i3", { id: "i3", channelInstanceId: "3", agentName: "gemini", status: "offline", rest: "wake_failed" }],
      ]),
    },
  };
  assert.equal(channelAgentAttentionCount(wCh), 2);
  const b1 = withBusyInstance(NO_BUSY_INSTANCES, "i1", true);
  assert.equal(withBusyInstance(b1, "i1", false), NO_BUSY_INSTANCES);

  const tl = [
    { messageId: "m1", senderInstanceId: "i1", senderKind: "user", senderId: "user:u1" },
    { messageId: "m2", senderInstanceId: "i1" },
    { messageId: "m3", senderKind: "user", senderId: "user:u1" },
  ];
  assert.equal(agentWorkAnchorMessageId(tl, "i1"), "m2");
  assert.equal(humanWorkAnchorMessageId(tl, "u1"), "m3");

  const meta = buildRailAgentQuietMeta({
    instance: {
      id: "i1",
      label: "ag:1",
      statusChips: [
        { id: "model", label: "Model", value: "Opus" },
        { id: "ctx", label: "ctx", percent: 84 },
        { id: "quota:1w", label: "1w", percent: 94 },
      ],
    },
    machineLabel: "box-a",
    workspaceTag: { id: "repo", label: "Repository", value: "Org/repo" },
  });
  assert.equal(meta.exceptionChip.id, "quota:1w");
  assert.equal(meta.items.find((x) => x.kind === "repo").text, "repo");
  const mBusy = buildRailAgentQuietMeta({
    instance: { id: "i1", label: "ag:1", statusChips: [{ id: "model", value: "Opus" }] },
    machineLabel: "box-a",
    machineBusy: { percent: 88, glance: [{ key: "mem", label: "Mem", percent: 88 }] },
  });
  assert.equal(mBusy.exceptionChip.id, "machine");
  assert.deepEqual(buildRailAgentQuietMeta({ instance: { id: "i" }, machineLabel: "Unnamed machine" }).items, []);

  assert.equal(workTallyLine("5s", 0), "working 5s");
  assert.equal(workTallyLine("12s", 2), "working 12s · 2 actions");
  assert.equal(summarizeWorkSteps([{ tool: "Bash" }, { tool: "Read" }, { tool: "Read" }]), "Read ×2 · Bash");
  const s1 = { tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" };
  const s2 = { tool: "Edit", detail: "a.ts", at: "2026-12-01T18:00:03Z" };
  const s2d = { tool: "Edit", detail: "a.ts", diff: "-a\n+b", at: "2026-12-01T18:00:04Z" };
  const s3 = { tool: "Bash", detail: "test", at: "2026-12-01T18:00:06Z" };
  assert.deepEqual(mergePersistedAndLiveSteps([s1, s2], [s2d, s3]), [s1, { ...s2, diff: "-a\n+b" }, s3]);
});

test("planInstanceReconcileGroups and createMissingInstanceReconciler self-heal channels with zero cached instances", () => {
  const { planInstanceReconcileGroups, createMissingInstanceReconciler } = require("./use-channel-reconcile.ts");
  const spaces = new Map([["ch-1", "sp-1"], ["ch-2", "sp-1"], ["ch-3", "sp-2"]]);
  const lookup = (id) => spaces.get(id);

  // Explicit target channel with zero local records still schedules a space resolve.
  assert.deepEqual(planInstanceReconcileGroups([], lookup, "ch-1"), [
    { spaceId: "sp-1", channelIds: ["ch-1"], knownInstanceIds: [] },
  ]);
  // All-channel reconcile with zero records stays empty; targeted channel with records includes both.
  assert.deepEqual(planInstanceReconcileGroups([], lookup), []);
  assert.deepEqual(
    planInstanceReconcileGroups(
      [{ id: "ch-1:1", channelId: "ch-1" }, { id: "ch-3:1", channelId: "ch-3" }],
      lookup,
      "ch-1",
    ),
    [{ spaceId: "sp-1", channelIds: ["ch-1"], knownInstanceIds: ["ch-1:1"] }],
  );

  // Missing-instance reconciler only reconciles the selected channel and enforces a cooldown;
  // background channels with unknown instances never schedule extra catalog/resolve calls.
  const store = createRealtimeChannels([
    decodeChannelSnapshot({ id: "ch-1", spaceId: "sp-1", name: "Flow", mode: "open", instanceRecords: [] }),
    decodeChannelSnapshot({ id: "ch-2", spaceId: "sp-1", name: "Background", mode: "open", instanceRecords: [] }),
  ]);
  const scheduled = [];
  const reconciled = [];
  let selectedChannelId = "ch-1";
  let clock = 10_000;
  const reconciler = createMissingInstanceReconciler({
    realtimeChannels: store,
    reconcileInstances: (ch) => reconciled.push(ch),
    getSelectedChannelId: () => selectedChannelId,
    now: () => clock,
    setTimer: (fn) => { scheduled.push(fn); return scheduled.length; },
    clearTimer: () => {},
  });
  reconciler.observeAgentMessage("ch-2", "ch-2:1");
  reconciler.observeActivities([{ instanceId: "ch-2:1", channelId: "ch-2" }]);
  reconciler.observeInvocationsChanged("ch-2");
  assert.equal(scheduled.length, 0, "unselected background channels must not trigger missing-instance resolves");

  reconciler.observeAgentMessage("ch-1", "ch-1:1");
  reconciler.observeActivities([{ instanceId: "ch-1:1", channelId: "ch-1" }]);
  reconciler.observeInvocationsChanged("ch-1");
  assert.equal(scheduled.length, 1, "coalesces multiple missing-instance triggers per selected channel");
  scheduled.shift()();
  assert.deepEqual(reconciled, ["ch-1"]);

  // Cooldown suppresses repeated resolves while an instance remains absent, then allows retry after cooldownMs.
  reconciler.observeAgentMessage("ch-1", "ch-1:1");
  assert.equal(scheduled.length, 0, "cooldown suppresses immediate repeat resolve on same channel");
  clock += 5_000;
  reconciler.observeAgentMessage("ch-1", "ch-1:1");
  assert.equal(scheduled.length, 1);
  // Switching away before timer fires cancels the stale reconcile cleanly.
  selectedChannelId = "ch-2";
  scheduled.shift()();
  assert.deepEqual(reconciled, ["ch-1"]);
  selectedChannelId = "ch-1";

  // Once the authoritative InstanceRecord arrives, no further reconcile is scheduled.
  store.instances.receive([{
    id: "ch-1:1", channelId: "ch-1", channelInstanceId: "1", agentName: "antigravity", label: "antigravity:1",
    status: "busy", connectedAt: "2026-12-24T12:00:00Z", lastSeenAt: "2026-12-24T12:00:00Z",
    registration: { ownerUserId: "u1", machineId: "m1", harness: "antigravity" },
    revision: { version: 1, sequence: 0 },
  }], "ch-1");
  clock += 10_000;
  reconciler.observeAgentMessage("ch-1", "ch-1:1");
  reconciler.observeActivities([{ instanceId: "ch-1:1", channelId: "ch-1" }]);
  reconciler.observeInvocationsChanged("ch-1");
  assert.equal(scheduled.length, 0);
  reconciler.dispose();
});
