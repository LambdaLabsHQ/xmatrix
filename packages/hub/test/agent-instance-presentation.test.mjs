import assert from "node:assert/strict";
import { test } from "node:test";
import v8 from "node:v8";
import {
  channelPresenceInstances,
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  decodeChannelSnapshot,
  routingModelCatalogObservation,
} from "@xmatrix/protocol";
import { readChannelInstances } from "../../db/src/channel-agent-presence.ts";
import {
  parseAgentInstanceHibernationAttachment,
  serializeAgentInstanceHibernationAttachment,
} from "../src/runtime-transport/agent-instance-hibernation.ts";
import {
  overlayAgentPresenceOnChannel,
  serializeAgentFromSession,
} from "../src/runtime-transport/agent-instance-live-presentation.ts";
import {
  agentMessagePresentation,
  agentRuntimePresentation,
  compactAgentInstancePresentationForHibernation,
  mergeAgentInstancePresentation,
} from "../src/runtime-transport/agent-instance-presentation.ts";
import {
  agentMessagePresentationForLiveSnapshot,
  loadLiveAgentPresenceFromRuntime,
} from "../src/runtime-transport/agent-presence-snapshot.ts";
import { channelForSharedPresenceFanout } from "../src/runtime-transport/human-live-presence.ts";
import * as machine from "../src/runtime-transport/machine-daemon-port.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import * as adapter from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { runtimeVersionedCommandId } from "../src/runtime-transport/runtime-messages.ts";
import { recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { overlayLiveInstances } from "./support/live-agent-overlay.mjs";
import {
  agentInstanceAttachment,
  AttachedSocket,
  FakeSocket,
  productionAgentInstanceTransport,
  socketFrame,
} from "./support/runtime-transport.mjs";

const ROUTE = Object.freeze({ ownerUserId: "owner-1", machineId: "machine-1", hostId: "host-1" });
const PRINCIPAL = Object.freeze({ ...ROUTE, ownerEmail: "owner@example.test" });

function runtimeSession(presentation, overrides = {}) {
  return {
    principal: {
      ownerUserId: "user-1", agentId: "agent-1", agentName: "Codex", spaceId: "space-1",
      runId: "run-1", executionKey: "execution-1", channelId: "channel-1", machineId: "machine-1", hostId: "host-1",
      ...overrides.principal,
    },
    run: {
      runId: "run-1", agentId: "agent-1", instanceId: "instance-1", executionKey: "execution-1",
      channelId: "channel-1", channelInstanceId: "7", machineId: "machine-1", hostId: "host-1",
      cwd: "C:\\repo", status: "running", instanceStatus: "busy",
      ...overrides.run,
    },
    connectedAt: overrides.connectedAt ?? "2026-07-30T08:00:00.000Z",
    lastSeenAt: overrides.lastSeenAt ?? "2026-07-30T08:01:00.000Z",
    ...(presentation ? { presentation } : {}),
  };
}

function fullPresentation() {
  return mergeAgentInstancePresentation(undefined, {
    type: "presence_update", status: "busy", activity: "Implementing migration parity",
    files: ["packages/hub/src/scoped-control-authority-base.ts"],
    intent: "Restore labels", gitBranch: "fix/restore-agent-migration-labels",
    capabilities: ["chat", "tools"],
    runtimeState: { status: "running", activeChannelId: "channel-1", activeMessageId: "message-1" },
    goal: { active: true, objective: "Restore Agent presentation", status: "active", tokensUsed: 120 },
    model: "gpt-5", effort: "high",
    models: [{ id: "gpt-5", model: "gpt-5", displayName: "GPT-5", supportedReasoningEfforts: [{ reasoningEffort: "high" }] }],
    commands: [{ token: "/model", label: "Model", mode: "typed", argumentSource: "agent-models" }],
    statusChips: [{ id: "model", label: "Model", value: "gpt-5", source: "codex" }],
    usage: {
      inputTokens: 100, outputTokens: 20, totalTokens: 120, quotaSource: "provider_api",
      quotaUsages: [{ label: "5h", window: "5h", used: 30, limit: 100, remaining: 70, percent: 30 }],
    },
  });
}

const presentationChannel = (name, memberPresence) => ({
  id: "channel-1", spaceId: "space-1", name, mode: "open", memberPresence,
  createdBy: "user-1", createdAt: "2026-07-30T07:00:00.000Z", updatedAt: "2026-07-30T07:00:00.000Z",
});
const catalogInstance = (session) => ({
  id: session.run.instanceId, channelId: session.run.channelId, channelInstanceId: session.run.channelInstanceId,
  connectedAt: session.connectedAt, lastSeenAt: session.lastSeenAt, status: session.run.instanceStatus,
});
const codexMember = (instances, extra = {}) => ({
  kind: "agent", label: "Codex",
  registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" },
  instances, ...extra,
});

test("runtime presentation sanitizes issues, notices, waits, placeholder models, synthetic models, and parameter chips", () => {
  assert.deepEqual(
    agentRuntimePresentation({
      status: "running", activeMessageId: "message",
      execution: { executionId: "task", sources: [{ bodyHash: "PRIVATE" }] },
      recentExecutions: [{ sources: [{ messageId: "PRIVATE" }] }],
    }),
    { status: "running", activeMessageId: "message" },
  );

  for (const kind of ["retrying", "failed", "stalled"]) {
    assert.deepEqual(agentRuntimePresentation({ status: "running", issue: { kind, sinceMillis: 123, message: "PRIVATE" } }), { status: "running", issue: { kind, sinceMillis: 123 } });
  }
  for (const severity of ["info", "warning", "error", "unknown"]) {
    assert.deepEqual(agentRuntimePresentation({ status: "idle", notice: { severity, sinceMillis: 123, title: "PRIVATE" } }), { status: "idle", notice: { severity, sinceMillis: 123 } });
  }
  for (const issue of [{ kind: "network", sinceMillis: 1 }, { kind: "failed" }, { kind: "retrying", sinceMillis: -1 }, { kind: "failed", sinceMillis: 1.2 }, "failed"]) {
    assert.deepEqual(agentRuntimePresentation({ status: "running", issue }), { status: "running" });
  }
  for (const notice of [{ severity: "custom", sinceMillis: 1 }, { severity: "warning" }, { severity: "error", sinceMillis: -1 }, "error"]) {
    assert.deepEqual(agentRuntimePresentation({ status: "running", notice }), { status: "running" });
  }
  const withIssue = mergeAgentInstancePresentation(undefined, { type: "presence_update", status: "busy", intent: "keep", runtimeState: { status: "running", issue: { kind: "retrying", sinceMillis: 123 } } });
  const recovered = mergeAgentInstancePresentation(withIssue, { type: "presence_update", runtimeState: { status: "running" } });
  assert.deepEqual([recovered.intent, recovered.runtimeState.issue], ["keep", undefined]);

  // Waiting bounds, details, and clearing on idle without runtimeState.
  assert.deepEqual(
    agentRuntimePresentation({ status: "running", waiting: { kind: "tool", label: "C".repeat(200), sinceMillis: 1_700_000_000_000, command: "gh" } }),
    { status: "running", waiting: { kind: "tool", label: "C".repeat(160), sinceMillis: 1_700_000_000_000 } },
  );
  assert.deepEqual(
    agentRuntimePresentation({ status: "idle", waiting: { kind: "background", count: 2, sinceMillis: 5, details: [" Watch CI ", "", 7, "D".repeat(400), "c", "d", "e"] } }),
    { status: "idle", waiting: { kind: "background", count: 2, sinceMillis: 5, details: ["Watch CI", "D".repeat(300)] } },
  );
  assert.equal(agentRuntimePresentation({ status: "idle", waiting: { kind: "background", count: -1, sinceMillis: 5 } }).waiting.count, undefined);
  for (const waiting of [{ kind: "human", sinceMillis: 5 }, { kind: "tool" }, { kind: "tool", sinceMillis: -1 }, "tool"]) {
    assert.deepEqual(agentRuntimePresentation({ status: "running", waiting }), { status: "running" });
  }
  const waitingPres = mergeAgentInstancePresentation(undefined, { type: "presence_update", status: "busy", runtimeState: { status: "running", waiting: { kind: "tool", label: "CI", sinceMillis: 5 } } });
  assert.equal(mergeAgentInstancePresentation(waitingPres, { type: "presence_update", status: "idle" })?.runtimeState, undefined);

  // Cursor placeholder & default mode dropped; non-default Plan kept; <synthetic> model ignored.
  const placeholder = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "default[]", statusChips: [{ id: "model", label: "Model", value: "default[]" }, { id: "mode", label: "Mode", value: "Agent" }] });
  assert.deepEqual([placeholder?.model, placeholder?.statusChips], [undefined, undefined]);
  const planMode = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "Composer 2.5", statusChips: [{ id: "model", label: "Model", value: "Composer 2.5" }, { id: "mode", label: "Mode", value: "Plan" }] });
  assert.deepEqual(new Set(planMode.statusChips.map((c) => `${c.id}:${c.value}`)), new Set(["model:Composer 2.5", "mode:Plan"]));
  const synthBase = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "claude-opus-5-5" });
  assert.equal(mergeAgentInstancePresentation(synthBase, { type: "presence_update", model: "<synthetic>" }).model, "claude-opus-5-5");
  assert.equal(mergeAgentInstancePresentation(synthBase, { type: "presence_update", model: "claude-sonnet-5-5" }).model, "claude-sonnet-5-5");

  // Model display names, compact hibernation retention, catalog-omitting updates, and withdrawal.
  const models = [
    { id: "claude-fable-5-2", model: "claude-fable-5-2", displayName: "Fable 5.2" },
    { id: "claude-sonnet-5-5", model: "claude-sonnet-5-5", displayName: "Sonnet 5.5" },
  ];
  const dynamicChips = Array.from({ length: 8 }, (_, i) => ({ id: `custom-${i}`, label: `C${i}`, value: `v${i}` }));
  const full = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "claude-fable-5-2", effort: "high", models, statusChips: [...dynamicChips, { id: "model", label: "Model", value: "claude-fable-5-2" }] });
  assert.equal(full.statusChips.find((c) => c.id === "model").value, "Fable 5.2");
  const compacted = compactAgentInstancePresentationForHibernation(full);
  assert.deepEqual([compacted.models, compacted.statusChips.length, compacted.statusChips.find((c) => c.id === "model").value], [undefined, 8, "Fable 5.2"]);
  assert.equal(agentMessagePresentation(compacted).statusChips.find((c) => c.id === "model").value, "Fable 5.2");
  const afterBusy = mergeAgentInstancePresentation(compacted, { type: "presence_update", status: "busy", effort: "medium" });
  assert.equal(afterBusy.statusChips.find((c) => c.id === "model").value, "Fable 5.2");
  assert.equal(mergeAgentInstancePresentation(afterBusy, { type: "presence_update", model: "claude-sonnet-5-5" }).statusChips.find((c) => c.id === "model").value, "claude-sonnet-5-5");
  assert.equal(mergeAgentInstancePresentation(afterBusy, { type: "presence_update", models: [] }).statusChips.find((c) => c.id === "model").value, "claude-fable-5-2");

  // Registry-listed parameter chips, notices, aliases, enum display labels, withdrawal on model switch/malformed.
  const params = [
    { id: "fast", label: "Fast mode", options: ["on", "off"], currentValue: "on" },
    { id: "outputStyle", label: "Output style", kind: "enum", options: ["default", "Concise"], currentValue: "default" },
    { id: "future-switch", label: "Future", options: ["true", "false"], currentValue: "true" },
  ];
  const pPres = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "m1", parameters: params });
  assert.deepEqual(pPres.statusChips.filter((c) => c.id.startsWith("parameter:")), [{ id: "parameter:fast", label: "Fast", value: "Fast", parameterKind: "boolean" }]);
  assert.ok(mergeAgentInstancePresentation(pPres, { type: "presence_update", statusChips: [] }).statusChips.some((c) => c.id === "parameter:fast"));
  assert.ok(!mergeAgentInstancePresentation(pPres, { type: "presence_update", parameters: [{ ...params[0], currentValue: "off" }] }).statusChips?.some((c) => c.id === "parameter:fast"));
  assert.deepEqual(mergeAgentInstancePresentation(pPres, { type: "presence_update", model: "m2" }).parameters, []);
  assert.deepEqual(mergeAgentInstancePresentation(pPres, { type: "presence_update", parameters: [{ ...params[0], command: "sh" }] }).parameters, []);
  const aliasParams = [
    { id: "serviceTier", label: "Service tier", kind: "enum", options: ["priority", "default"], choices: [{ value: "priority", label: "Fast" }, { value: "default", label: "Standard" }], currentValue: "priority" },
    { id: "fast", label: "Fast mode", kind: "boolean", options: ["on", "off"], currentValue: "on", notice: "cooldown", aliasOf: "serviceTier" },
  ];
  assert.deepEqual(mergeAgentInstancePresentation(undefined, { type: "presence_update", parameters: aliasParams }).statusChips, [{ id: "parameter:fast", label: "Fast", value: "Fast · cooldown", parameterKind: "boolean" }]);
  assert.equal(mergeAgentInstancePresentation(undefined, { type: "presence_update", parameters: [aliasParams[0], { ...aliasParams[1], currentValue: "off" }] }).statusChips, undefined);
  const legacyCarried = mergeAgentInstancePresentation({ statusChips: [{ id: "parameter:outputStyle", label: "O", value: "d", parameterKind: "enum" }, { id: "parameter:fast", label: "Fast", value: "Fast", parameterKind: "boolean" }] }, { type: "presence_update", activity: "w" });
  assert.deepEqual(legacyCarried.statusChips.map((c) => c.id), ["parameter:fast"]);
  const enumChoice = { id: "fast", label: "Speed", kind: "enum", options: ["default", "priority"], choices: [{ value: "default", label: "Standard" }, { value: "priority", label: "Priority" }] };
  assert.deepEqual(mergeAgentInstancePresentation(undefined, { type: "presence_update", parameters: [{ ...enumChoice, currentValue: "default" }] }).statusChips, [{ id: "parameter:fast", label: "Fast", value: "Standard", parameterKind: "enum" }]);
  assert.equal(mergeAgentInstancePresentation(undefined, { type: "presence_update", parameters: [enumChoice] }).statusChips, undefined);
});

test("quota merge ordering, Grok monthly credits, hibernation compaction, and durable quota/catalog/status persistence", async () => {
  // Provider timestamps survive heartbeats, drop on unmarked updates, and resist out-of-order frames.
  const t1 = "2026-09-21T18:30:00Z";
  const first = mergeAgentInstancePresentation(undefined, { type: "presence_update", usage: { quotaSource: "provider_api", quotaObservedAt: t1, quotaUsages: [{ label: "1w", percent: 100 }], totalTokens: 10 } });
  const hb = mergeAgentInstancePresentation(first, { type: "presence_update", usage: { inputTokens: 100 } });
  assert.equal(hb.usage.quotaObservedAt, t1);
  assert.equal(mergeAgentInstancePresentation(hb, { type: "presence_update", usage: { quotaSource: "provider_api", quotaUsages: [{ label: "1w", percent: 90 }] } }).usage.quotaObservedAt, undefined);
  const stale = mergeAgentInstancePresentation(first, { type: "presence_update", usage: { quotaSource: "provider_api", quotaObservedAt: "2026-09-21T18:00:00Z", quotaUsages: [{ label: "1w", percent: 20 }], totalTokens: 200 } });
  assert.deepEqual([stale.usage.quotaUsages[0].percent, stale.usage.totalTokens], [100, 200]);
  assert.equal(mergeAgentInstancePresentation(stale, { type: "presence_update", usage: { quotaSource: "provider_api", quotaObservedAt: "2026-09-22T02:31:00+08:00", quotaUsages: [{ label: "1w", percent: 10 }], totalTokens: 300 } }).usage.quotaUsages[0].percent, 10);

  // Token-only heartbeats preserve labels & Grok monthly quota; mirrored quota/ctx chips retire; unmarked quota stripped.
  const pres = fullPresentation();
  const afterHb = mergeAgentInstancePresentation(pres, { type: "presence_update", usage: { inputTokens: 150, outputTokens: 30, totalTokens: 180 } });
  assert.deepEqual([afterHb.gitBranch, afterHb.model, afterHb.effort, afterHb.usage.totalTokens, afterHb.usage.quotaUsages[0].remaining], ["fix/restore-agent-migration-labels", "gpt-5", "high", 180, 70]);
  const grok = mergeAgentInstancePresentation(undefined, { type: "presence_update", status: "idle", model: "grok-4", usage: { quotaSource: "provider_api", quotaUsages: [{ label: "1mo", window: "grok", used: 82434, limit: 150000, remaining: 67566, percent: 55 }] } });
  assert.equal(mergeAgentInstancePresentation(grok, { type: "presence_update", usage: { totalTokens: 16 } }).usage.quotaUsages[0].remaining, 67566);

  const chipInit = mergeAgentInstancePresentation(undefined, { type: "presence_update", model: "claude-opus-5", statusChips: [{ id: "quota:5h", label: "5h", percent: 2 }, { id: "ctx", label: "ctx", percent: 140 }, { id: "empty", label: "Empty" }, { id: "mode", label: "Mode", value: "full" }], usage: { quotaSource: "provider_api", quotaUsages: [{ label: "5h", percent: 100 }], contextUsagePercent: 100 } });
  assert.equal(chipInit.statusChips.some((c) => c.id === "quota:5h" || c.id === "empty"), false);
  assert.equal(chipInit.statusChips.find((c) => c.id === "ctx").percent, 100);
  const chipNext = mergeAgentInstancePresentation(chipInit, { type: "presence_update", usage: { quotaSource: "provider_api", quotaUsages: [{ label: "5h", percent: 2 }], contextUsagePercent: 2 } });
  assert.equal(chipNext.statusChips.some((c) => c.id === "ctx"), false);
  assert.equal(chipNext.statusChips.find((c) => c.id === "mode").value, "full");
  const legacyQuota = mergeAgentInstancePresentation(undefined, { type: "presence_update", usage: { inputTokens: 10, quotaUsages: [{ label: "5h", percent: 100 }] } });
  assert.deepEqual([legacyQuota.usage.inputTokens, legacyQuota.usage.quotaUsages], [10, undefined]);
  assert.equal(serializeAgentFromSession(runtimeSession({ usage: { quotaUsages: [{ label: "5h", percent: 100 }] }, statusChips: [{ id: "quota:5h", label: "5h", percent: 100 }] })).usage?.quotaUsages, undefined);

  // Large non-Latin1 catalogs stay intact in memory and compact under Cloudflare's 16 KiB V8 clone limit; about sessions rejected.
  const commands = Array.from({ length: 42 }, (_, i) => ({ token: `/skill-${i}`, label: `skill-${i}`, description: `Run workflow — ${"a".repeat(160)} #${i}`, mode: "passthrough", freeform: true }));
  const richPres = mergeAgentInstancePresentation(pres, { type: "presence_update", commands, capabilities: Array.from({ length: 100 }, (_, i) => `cap-${i}`) });
  assert.deepEqual([richPres.commands.length, richPres.capabilities.length], [42, 100]);
  const richSession = runtimeSession(richPres);
  richSession.run.repository = "LambdaLabsHQ/xmatrix";
  const serialized = serializeAgentInstanceHibernationAttachment(richSession);
  assert.ok(v8.serialize(serialized).byteLength <= 16_384);
  const restored = parseAgentInstanceHibernationAttachment(serialized);
  assert.deepEqual([restored.session.presentation.commands, restored.session.presentation.gitBranch, restored.session.run.repository], [undefined, "fix/restore-agent-migration-labels", "LambdaLabsHQ/xmatrix"]);
  const aboutAtt = serializeAgentInstanceHibernationAttachment(runtimeSession());
  Object.assign(aboutAtt.session.principal, { runKind: "channel-about-session", channelWriteAllowed: false });
  aboutAtt.session.run.kind = "channel-about-session";
  assert.equal(parseAgentInstanceHibernationAttachment(aboutAtt), undefined);

  // Durable port persistence: model catalogs, quota changes, observeQuota:false on non-quota writes, and status replay.
  const { port, commands: cmds } = recordingAgentInstancePort({ signals: { async publish() {}, async connected() {}, async disconnected() {} } });
  const s = { principal: { ownerUserId: "owner", spaceId: "space", channelId: "channel" }, run: { instanceId: "instance", instanceStatus: "online" }, presentation: { model: "actual-model" } };
  const models = [{ id: "actual-model", model: "actual-model", displayName: "Actual", supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Deep" }] }];
  await port.execute(s, { type: "presence_update", models });
  assert.equal(routingModelCatalogObservation(cmds[0].input.presentation.models, cmds[0].input.presentation.modelsObservedAt, Date.now()).value[0].efforts[0].value, "high");
  assert.equal(agentMessagePresentation(cmds[0].input.presentation).models, undefined);
  s.presentation = cmds[0].input.presentation;
  await port.execute(s, { type: "presence_update" });
  assert.equal(cmds.length, 1);
  await port.execute(s, { type: "presence_update", models: [] });
  assert.equal(cmds.at(-1).input.presentation.modelsObservedAt, undefined);

  const usage = { quotaSource: "provider_api", quotaObservedAt: t1, quotaUsages: [{ label: "1w", percent: 100 }] };
  await port.execute(s, { type: "presence_update", usage });
  assert.equal(cmds.at(-1).input.observeQuota, undefined);
  s.presentation = cmds.at(-1).input.presentation;
  await port.execute(s, { type: "presence_update", status: "busy" });
  assert.deepEqual([cmds.at(-1).input.status, cmds.at(-1).input.observeQuota], ["busy", false]);
  s.run.instanceStatus = "busy";
  await port.execute(s, { type: "presence_update", usage: { totalTokens: 1234 } });
  assert.equal(cmds.at(-1).input.observeQuota, false);
  let reachable = true;
  port.observeMachineReachability(() => reachable);
  reachable = false;
  await port.reproject(s);
  assert.deepEqual([cmds.at(-1).input.presentation.offlineReason, cmds.at(-1).input.observeQuota], ["machine_offline", false]);
  await port.connected(s, async () => {});
  await port.execute(s, { type: "presence_update", status: "idle" });
  assert.equal(cmds.at(-1).input.status, "idle");
  await port.execute(s, { type: "presence_update", status: "offline" });
  assert.equal(cmds.at(-1).input.status, "busy");
});

test("channel overlay, birth ordering, message snapshots, shared fanout, and runtime presence validation", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});

  const session = runtimeSession(fullPresentation());
  session.run.repository = "LambdaLabsHQ/xmatrix";
  const channel = presentationChannel("migration", { "agent-1": codexMember([catalogInstance(runtimeSession())], { usage: fullPresentation().usage }) });
  const overlaid = overlayAgentPresenceOnChannel(channel, { reason: "update", session, status: "busy" });
  const inst = overlaid.memberPresence["instance-1"].instances[0];
  assert.deepEqual([inst.channelId, inst.repository, inst.gitBranch, inst.model, inst.effort], ["channel-1", "LambdaLabsHQ/xmatrix", "fix/restore-agent-migration-labels", "gpt-5", "high"]);
  assert.equal(serializeAgentFromSession(session).instances[0].commands[0].token, "/model");

  // Shared fanout drops viewer-scoped fields and human presence; message snapshot keeps stable identity.
  assert.deepEqual(
    channelForSharedPresenceFanout({ id: "c1", attention: { unreadAttentionCount: 1 }, readSequence: 4, messageCount: 5, lastMessage: { bodyPreview: "secret" }, memberReadSequences: { "user:u1": 4 }, memberPresence: { "user:u1": { kind: "user" } } }),
    { id: "c1", memberReadSequences: { "user:u1": 4 }, memberPresence: {}, presenceCoverage: "agents" },
  );
  assert.equal(agentMessagePresentationForLiveSnapshot({ ...session.principal, ...session.run, status: "busy", connectedAt: session.connectedAt, lastSeenAt: session.lastSeenAt }).instanceLabel, "Codex:7");

  // Reborn keeps original birth connectedAt and birth ordering; disconnect drops last instance; live overlay never resurrects dropped instances.
  const birth = "2026-07-30T08:00:00.000Z";
  const older = runtimeSession({ activity: "older" }, { run: { instanceId: "instance-older", channelInstanceId: "1" }, connectedAt: birth, lastSeenAt: birth });
  const newer = runtimeSession({ activity: "newer" }, { run: { instanceId: "instance-newer", channelInstanceId: "2" }, connectedAt: "2026-07-30T09:00:00.000Z", lastSeenAt: "2026-07-30T13:00:00.000Z" });
  let ordered = presentationChannel("order", { "agent-1": codexMember([catalogInstance(older), catalogInstance(newer)]) });
  ordered = overlayAgentPresenceOnChannel(ordered, { reason: "connect", session: newer, status: "busy" });
  ordered = overlayAgentPresenceOnChannel(ordered, { reason: "connect", session: { ...older, connectedAt: "2026-07-30T10:00:00.000Z" }, status: "idle" });
  assert.equal(ordered.memberPresence["instance-older"].instances[0].connectedAt, birth);
  assert.deepEqual(channelPresenceInstances(decodeChannelSnapshot(ordered).presence).map((i) => i.id), ["instance-older", "instance-newer"]);
  ordered = overlayAgentPresenceOnChannel(ordered, { reason: "disconnect", session: older });
  assert.equal(ordered.memberPresence["instance-older"], undefined);
  assert.deepEqual(overlayLiveInstances([presentationChannel("empty", {})], [{ ...session.principal, ...session.run, status: "online", connectedAt: birth, lastSeenAt: birth }])[0].memberPresence, {});
  assert.deepEqual(overlayAgentPresenceOnChannel(presentationChannel("unbound", {}), { reason: "connect", session }).memberPresence, {});

  // Conflicting live session cannot block another session's overlay; registration catalog preserves repository across refreshes.
  const bad = runtimeSession({ activity: "bad" }, { run: { channelInstanceId: "9" } });
  const good = runtimeSession({ activity: "good" }, { run: { instanceId: "instance-2", channelInstanceId: "2" } });
  const isolated = overlayAgentPresenceOnChannel(
    overlayAgentPresenceOnChannel(presentationChannel("iso", { a: codexMember([catalogInstance(runtimeSession()), catalogInstance(good)]) }), { reason: "update", session: bad }),
    { reason: "update", session: good },
  );
  assert.deepEqual([isolated.memberPresence["instance-1"].instances[0].channelInstanceId, isolated.memberPresence["instance-2"].activity], ["7", "good"]);

  const rows = [3, 4].map((ord) => ({
    instance_id: `instance-${ord}`, channel_id: "channel-1", channel_instance_id: ord,
    status: "online", run_status: "running", instance_version: 1, created_at: "2026-09-24T09:00:00Z", updated_at: "2026-09-24T09:01:00Z",
    registration_owner: "owner-1", registration_machine: "machine-1", registration_harness: "claude",
    workspace_machine_id: "machine-1", workspace_canonical_cwd: "/workspace",
    run_metadata_json: { identityKind: "instance", remoteRepo: "LambdaLabsHQ/xmatrix" },
    profile_name: "Claude", profile_runtime: "claude", profile_metadata_json: {}, owner_email: null,
  }));
  const { memberPresence: cat } = await readChannelInstances({ async query() { return [{ live_rows: rows, resting_rows: [] }]; } }, "space-1", ["channel-1"]);
  const liveSnaps = rows.map((r) => ({ ownerUserId: "owner-1", agentId: "instance-3", agentName: "Claude", runId: `run-${r.channel_instance_id}`, instanceId: r.instance_id, channelId: "channel-1", channelInstanceId: String(r.channel_instance_id), machineId: "machine-1", hostId: "host-1", status: "idle", connectedAt: r.created_at, lastSeenAt: r.updated_at, presentation: { model: "claude" } }));
  const [refreshed] = overlayLiveInstances([{ id: "channel-1", memberPresence: cat.get("channel-1") }], liveSnaps);
  assert.ok(Object.values(refreshed.memberPresence).flatMap((p) => p.instances).every((i) => i.repository === "LambdaLabsHQ/xmatrix"));

  // Runtime presence accepts missing hostname but requires machineId/runId/instanceId/channelId.
  const snap = { ownerUserId: "o", agentId: "i", agentName: "A", runId: "r", instanceId: "i", channelId: "c", machineId: "m", status: "idle", repository: "LambdaLabsHQ/xmatrix", connectedAt: birth, lastSeenAt: birth };
  const rt = (v) => ({ fetch: async () => Response.json({ sessions: [v] }) });
  assert.equal((await loadLiveAgentPresenceFromRuntime(rt(snap), "https://rt.test"))[0].hostId, "");
  for (const field of ["machineId", "runId", "instanceId", "channelId"]) {
    assert.deepEqual(await loadLiveAgentPresenceFromRuntime(rt({ ...snap, [field]: undefined }), "https://rt.test"), []);
  }
});

test("presence fanout concurrency, boundaries, unregister, stale peer handling, awaiting switch, and versioned commandId", async (t) => {
  const firstId = runtimeVersionedCommandId("agent-presence", "instance-1", 4);
  assert.equal(runtimeVersionedCommandId("agent-presence", "instance-1", 4), firstId);
  assert.equal(runtimeVersionedCommandId("agent-presence", "instance-1", 6), "agent-presence:instance-1:6");

  function fanoutFixture(separate = {}) {
    const persisted = [];
    const runtime = {
      async getRun() {
        if (!separate.unregister) throw Error("unexpected Run read");
        return { run: { metadata: {} } };
      },
      async transition(cmd) {
        if (separate.unregister && cmd.kind === "instance_transition" && cmd.status === "offline") return { instanceId: cmd.instanceId, recorded: true };
        if (cmd.kind !== "instance_presentation") throw Error("unexpected transition");
        persisted.push(cmd.instanceId);
        return { instanceId: cmd.instanceId, recorded: true };
      },
      async holdUsageLimit() { throw Error("unexpected hold"); },
    };
    const { transport } = productionAgentInstanceTransport(runtime);
    const sockets = ["a", "b"].map((id) => {
      const sock = new FakeSocket();
      assert.equal(transport.rehydrate(sock, agentInstanceAttachment({
        principal: { ownerUserId: separate.owner ? `owner-${id}` : "owner", agentId: `agent-${id}`, agentName: `Agent ${id}`, spaceId: "space", runId: `run-${id}`, executionKey: `exec-${id}`, channelId: separate.channel ? `ch-${id}` : "channel", machineId: "machine", hostId: "host" },
        run: { instanceId: `instance-${id}`, instanceStatus: "online", connectionVersion: 1 },
      })), true);
      return sock;
    });
    return { transport, sockets, persisted };
  }

  const presence = JSON.stringify({ type: "presence_update", status: "busy" });
  const conc = fanoutFixture();
  await Promise.all(conc.sockets.map((s) => conc.transport.handleFrame(s, presence)));
  assert.deepEqual(conc.persisted.sort(), ["instance-a", "instance-b"]);
  assert.deepEqual([conc.sockets[0].sent[0].agent.instanceId, conc.sockets[1].sent[0].agent.instanceId], ["instance-b", "instance-a"]);

  for (const sep of [{ owner: true }, { channel: true }]) {
    const f = fanoutFixture(sep);
    await Promise.all(f.sockets.map((s) => f.transport.handleFrame(s, presence)));
    assert.ok(f.sockets.every((s) => s.sent.length === 0));
  }

  // Unregister leaves fanout; closed/stale peer socket warns without failing sender.
  const unreg = fanoutFixture({ unregister: true });
  await unreg.transport.handleFrame(unreg.sockets[0], JSON.stringify({ type: "unregister", requestId: "bye" }));
  await unreg.transport.handleFrame(unreg.sockets[1], JSON.stringify({ type: "presence_update", status: "busy", requestId: "p" }));
  assert.equal(unreg.sockets[0].sent.length, 1);

  const stale = fanoutFixture();
  stale.sockets[0].send = () => { throw new TypeError("closed"); };
  const warned = t.mock.method(console, "warn", () => {});
  const errored = t.mock.method(console, "error", () => {});
  await stale.transport.handleFrame(stale.sockets[1], presence);
  stale.transport.sockets.remove(stale.sockets[0]);
  await stale.transport.handleFrame(stale.sockets[1], JSON.stringify({ type: "presence_update", status: "online" }));
  await stale.transport.handleFrame(stale.sockets[1], JSON.stringify({ type: "presence_update", status: "busy" }));
  assert.equal(errored.mock.calls.length, 0);
  assert.ok(warned.mock.calls.some((c) => c.arguments[1]?.code === "agent_delivery_binding_stale"));

  // awaitStarting switch answers once the Instance reports its catalog.
  const { transport } = productionAgentInstanceTransport(fanoutFixture().transport ? { async transition() { return { recorded: true }; } } : undefined);
  const addr = { channelId: "channel", target: "agent-a:1", kind: "model" };
  assert.deepEqual(await transport.switchInstanceControl({ ...addr, awaitStarting: true, startingWaitMs: 5 }), { status: "no_instance" });
  const waiting = transport.switchInstanceControl({ ...addr, awaitStarting: true, startingWaitMs: 5_000 });
  const sock = new FakeSocket();
  transport.rehydrate(sock, agentInstanceAttachment({ principal: { ownerUserId: "owner", agentId: "agent-a", channelId: "channel" }, run: { instanceId: "instance-a", channelInstanceId: "1", connectionVersion: 1 } }));
  await transport.handleFrame(sock, JSON.stringify({ type: "presence_update", status: "idle", model: "opus", models: [{ id: "opus", model: "opus" }] }));
  assert.deepEqual(await waiting, { status: "catalog", options: ["opus"], current: "opus" });
});

test("machine-offline projection, daemon reachability edges, and edge heartbeat silence eviction", async () => {
  const silentAuth = () => ({
    async authenticate() { throw new Error("unexpected"); },
    async refresh() { throw new Error("unexpected"); },
    async execute() {},
    async disconnected() {},
  });
  const daemonAtt = ({ lastSeenAt = new Date().toISOString(), capabilities = ["machine_liveness_ping_v1"] } = {}) => ({
    version: 1, domain: "machine_daemon", expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: { principal: PRINCIPAL, connectionEpoch: 3, displayName: "Workstation", clientVersion: "0.16.698", clientProtocolVersion: 2, capabilities, machineMetadata: {}, connectedAt: lastSeenAt, lastSeenAt },
  });
  const instAtt = () => agentInstanceAttachment({ principal: { ...ROUTE, agentName: "Claude" }, run: { channelInstanceId: "1", instanceStatus: "idle" } });

  function makeProduct(sockets, heartbeatAt) {
    const changes = [];
    const frames = [];
    const published = [];
    const { session: s0 } = instAtt();
    const catChan = {
      id: s0.run.channelId, spaceId: "space", name: "ch", mode: "open", createdAt: s0.connectedAt, updatedAt: s0.connectedAt,
      memberPresence: { [s0.run.instanceId]: { kind: "agent", label: "Claude", registration: { ownerUserId: ROUTE.ownerUserId, machineId: ROUTE.machineId, harness: "claude" }, instances: [catalogInstance(s0)] } },
    };
    const pub = createProductionRelayRuntimeProductPortFactory({}, {
      readChannel: async () => ({ channel: catChan, openChannelHumanMemberIdsBySpace: { space: ["user:owner-1", "user:viewer"] } }),
      readViewers: async () => ["owner-1", "viewer"],
      readOwnerQuota: async () => [],
      readQuota: async () => undefined,
      analytics: { writeDataPoint() {} },
      readHistory: async () => { throw Error("unexpected"); },
    });
    const rt = adapter.createRelayRuntimeProductAdapter({ getWebSockets: () => sockets, ...(heartbeatAt ? { getWebSocketAutoResponseTimestamp: heartbeatAt } : {}) }, {
      human: silentAuth, agentInstance: silentAuth, machineDaemon: silentAuth,
      onAgentPresenceChange: (input) => {
        changes.push({ reason: input.reason, reachable: input.machineReachable?.(input.session) });
        const p = pub.onAgentPresenceChange({
          ...input,
          deliver: (userId, frame) => frames.push({ userId, frame }),
          deliverAgentPresence: (userId, _c, card, ch) => { if (card) frames.push({ userId, frame: card }); if (ch) frames.push({ userId, frame: ch }); },
          deliverPresenceChannel: (userId, ch) => frames.push({ userId, frame: ch }),
        });
        published.push(p);
        return p;
      },
    });
    const report = (status) => rt.webSocketMessage(sockets[0], socketFrame("presence_update", { status }));
    const settled = async () => { await new Promise((r) => setImmediate(r)); return Promise.all(published); };
    const shown = (userId = "owner-1") => {
      const card = frames.filter((f) => f.userId === userId && f.frame.type === "enhanced_presence").at(-1);
      return { status: card?.frame.agent.status, offlineReason: card?.frame.agent.offlineReason };
    };
    return { rt, changes, frames, report, settled, shown };
  }

  // Connected daemon shows reported status; disconnect / error / missing daemon projects machine_offline in both cards and channel views.
  const dSock = new AttachedSocket(daemonAtt());
  const p = makeProduct([new AttachedSocket(instAtt()), dSock]);
  await p.report("idle");
  assert.deepEqual(p.shown("viewer"), { status: "idle", offlineReason: undefined });
  await p.rt.webSocketClose(dSock, 1006, "", false);
  await p.settled();
  assert.deepEqual(p.shown("viewer"), { status: "offline", offlineReason: "machine_offline" });

  const noDaemon = makeProduct([new AttachedSocket(instAtt())]);
  await noDaemon.report("idle");
  assert.deepEqual(noDaemon.shown(), { status: "offline", offlineReason: "machine_offline" });
  const chView = noDaemon.frames.find((f) => f.frame.type === "channel_updated");
  assert.equal(chView.frame.channel.memberPresence["instance-1"].instances[0].offlineReason, "machine_offline");

  const errSock = new AttachedSocket(daemonAtt());
  const pErr = makeProduct([new AttachedSocket(instAtt()), errSock]);
  await pErr.rt.webSocketError(errSock);
  await pErr.settled();
  assert.deepEqual(pErr.shown(), { status: "offline", offlineReason: "machine_offline" });

  // Edge heartbeat watch + eviction after 45s silence (15s cadence, 3 misses); non-edge or idle daemon never arms watch.
  assert.deepEqual([machine.MACHINE_DAEMON_EDGE_HEARTBEAT_MS, machine.MACHINE_DAEMON_EDGE_SILENCE_MS], [15_000, 45_000]);
  const edgeCap = [machine.MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY];
  const edgeSock = new AttachedSocket(daemonAtt({ lastSeenAt: new Date(Date.now() - 10 * 60_000).toISOString(), capabilities: edgeCap }));
  let answeredAt = new Date();
  const pEdge = makeProduct([new AttachedSocket(instAtt()), edgeSock], () => answeredAt);
  await pEdge.report("working");
  assert.deepEqual([pEdge.rt.machineDaemonRunNeedsWatch(), pEdge.rt.evictSilentMachineDaemons()], [true, 0]);
  answeredAt = new Date(Date.now() - machine.MACHINE_DAEMON_EDGE_SILENCE_MS - 1_000);
  assert.equal(pEdge.rt.evictSilentMachineDaemons(), 1);
  await pEdge.settled();
  assert.deepEqual(edgeSock.closed.map((c) => c.code), [machine.MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat.code]);
  assert.deepEqual([pEdge.shown().offlineReason, pEdge.rt.machineDaemonRunNeedsWatch()], ["machine_offline", false]);
  assert.equal(makeProduct([new AttachedSocket(daemonAtt({ capabilities: edgeCap }))], () => new Date()).rt.machineDaemonRunNeedsWatch(), false);
  assert.equal(makeProduct([new AttachedSocket(instAtt()), new AttachedSocket(daemonAtt())], () => null).rt.machineDaemonRunNeedsWatch(), false);

  // Direct MachineDaemonRuntimeTransport: reconnect edge, hostId ignored, closed/failed send eviction, fresh connect & except-socket silence checks.
  const edges = [];
  const disconnects = [];
  let claims = 0;
  const dt = new machine.MachineDaemonRuntimeTransport({
    ...silentAuth(),
    async authenticate() { return { principal: PRINCIPAL, connected: { type: "machine_daemon_connected", connectionEpoch: 4, daemon: { id: "d1", userId: ROUTE.ownerUserId, email: PRINCIPAL.ownerEmail, name: "W", machineId: ROUTE.machineId, hostId: ROUTE.hostId, status: "online", metadata: {}, connectedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString() } } }; },
    async claimPending(_s, deliver) { claims += 1; await deliver({ type: "pong", requestId: "c", ts: new Date().toISOString() }); return 1; },
    async disconnected(_s, d) { disconnects.push(d.code); },
  }, undefined, (id) => edges.push(dt.isRouteReachable(id)));
  const s1 = new AttachedSocket();
  dt.accept(s1);
  await dt.handleFrame(s1, JSON.stringify({ type: "machine_daemon_connect", requestId: "c1", token: "t", displayName: "W", machineId: ROUTE.machineId, hostId: ROUTE.hostId, clientVersion: "0.16.698", protocolVersion: 2 }));
  assert.deepEqual([edges, dt.isRouteReachable({ ...ROUTE, hostId: "other" }), dt.isRouteReachable({ ...ROUTE, machineId: "other" })], [[true], true, false]);
  s1.send = () => { throw new Error("send failed"); };
  assert.equal((await dt.claimPending(ROUTE)).owners, 0);
  assert.deepEqual([claims, dt.isRouteReachable(ROUTE), disconnects.at(-1)], [1, false, machine.MACHINE_DAEMON_ROUTE_CLOSE.failedDeliver.code]);

  const NOW = Date.parse("2026-11-06T08:00:00.000Z");
  const freshSock = new AttachedSocket();
  dt.rehydrate(freshSock, daemonAtt({ lastSeenAt: new Date(NOW - 5_000).toISOString(), capabilities: edgeCap }));
  assert.equal(dt.evictSilent(() => null, { now: NOW, except: freshSock }), 0);
  assert.equal(dt.evictSilent(() => new Date(NOW - 44_000), { now: NOW }), 0);
  assert.equal(dt.evictSilent(() => null, { now: NOW + 41_000 }), 1);

  for (const close of Object.values(machine.MACHINE_DAEMON_ROUTE_CLOSE)) {
    assert.notEqual(close.code, CLIENT_UPGRADE_REQUIRED_CLOSE_CODE);
  }
  assert.equal(machine.shouldPersistMachineDaemonOfflineAfterEvict(machine.MACHINE_DAEMON_ROUTE_CLOSE.silentHeartbeat, 0), true);
});

test("onAgentPresenceChange update bypasses warm DO audience fast path when in-memory InstanceRecordCache is cold", async () => {
  const stored = new Map();
  const storage = {
    get: async (k) => stored.get(k),
    put: async (k, v) => { stored.set(k, v); },
    delete: async (k) => stored.delete(k),
    list: async () => new Map(stored),
  };
  const now = new Date().toISOString();
  const instanceId = "ch-1:1";
  const record = {
    id: instanceId, channelId: "ch-1", channelInstanceId: "1", agentName: "antigravity", label: "antigravity:1",
    status: "busy", connectedAt: now, lastSeenAt: now,
    registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "antigravity" },
    revision: { version: 2, sequence: 1 },
  };
  const catChan = {
    id: "ch-1", spaceId: "space-1", name: "Flow", mode: "open", createdAt: now, updatedAt: now,
    instanceRecords: [record],
    memberPresence: { [instanceId]: { kind: "agent", label: "antigravity", registration: record.registration, instances: [{ id: instanceId, channelInstanceId: "1", label: "antigravity:1", status: "busy", connectedAt: now, lastSeenAt: now }] } },
  };
  const session = {
    principal: { ownerUserId: "owner-1", spaceId: "space-1", channelId: "ch-1", agentId: "ag-1", agentName: "antigravity", runId: "ch-1:1#1", executionKey: "k1" },
    run: { instanceId, runId: "ch-1:1#1", channelId: "ch-1", channelInstanceId: "1", machineId: "machine-1", hostId: "host-1", instanceStatus: "busy", connectionVersion: 2, presenceSequence: 1 },
    connectedAt: now, lastSeenAt: now,
  };
  // Pre-seed persistent DO audience cache (simulating post-hibernation cold in-memory InstanceRecordCache).
  stored.set(`presence-audience:${instanceId}`, { channelId: "ch-1", spaceId: "space-1", readAt: Date.now(), registration: record.registration, quotaCheckedThrough: 0 });
  let reads = 0;
  const delivered = [];
  const factory = createProductionRelayRuntimeProductPortFactory({}, {
    storage,
    readChannel: async () => { reads += 1; return { channel: catChan, openChannelHumanMemberIdsBySpace: { "space-1": ["user:owner-1", "user:viewer-2"] } }; },
    readViewers: async () => ["owner-1", "viewer-2"],
    readOwnerQuota: async () => [],
    readQuota: async () => undefined,
    analytics: { writeDataPoint() {} },
    readHistory: async () => { throw Error("unexpected"); },
  });
  const runUpdate = async () => {
    delivered.length = 0;
    await factory.onAgentPresenceChange({
      reason: "update", session, status: "busy",
      deliver: (userId, frame) => { delivered.push({ userId, type: frame.type, records: frame.records }); return true; },
      deliverAgentPresence: () => true,
      deliverPresenceChannel: () => true,
    });
    return delivered.filter((d) => d.type === "instance_records").map((d) => [d.userId, d.records.map((r) => r.id)]);
  };
  assert.deepEqual(await runUpdate(), [["owner-1", [instanceId]], ["viewer-2", [instanceId]]]);
  assert.equal(reads, 1, "cold InstanceRecordCache must fall through to authoritative readChannel");
  // Second update now hits the warm cache fast path without re-reading Postgres and still emits instance_records.
  assert.deepEqual(await runUpdate(), [["owner-1", [instanceId]], ["viewer-2", [instanceId]]]);
  assert.equal(reads, 1, "warm InstanceRecordCache uses fast path without extra DB read");
});
