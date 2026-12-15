const { FIXTURE_AGENT_REGISTRATION, decodeChannelSnapshot, firstChannelInstance, legacyChannelMembers } = require("./channel-presence-test-fixture.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  appCompletionCacheKey,
  channelInteractionTargets,
  channelMentionCandidates,
  completeMention,
  connectorCompletionErrorMessage,
  connectorCompletionRecovery,
  DEFAULT_OPEN_MENTION_KINDS,
  DEFAULT_OPEN_MENTION_ROWS,
  filterMentionCandidates,
  findActiveMention,
  groupedMentionCandidates,
  localMentionContextFromDaemon,
  parseAppMentions,
  resolveMentionCompletion,
} = require("./mention-complete.ts");

const STAMP = "2026-05-07T00:00:00Z";

/** An open Channel in `space-1`; `overrides` carry what the test is about. */
function openChannel(overrides = {}) {
  return decodeChannelSnapshot({
    id: "channel-1", spaceId: "space-1", mode: "open", memberPresence: {},
    createdBy: "user-1", createdAt: STAMP, updatedAt: STAMP, ...overrides,
  });
}

function instanceRecord(overrides = {}) {
  return { id: "instance-one", channelInstanceId: "1", status: "online", connectedAt: STAMP, lastSeenAt: STAMP, ...overrides };
}

/** A Channel where Agent `name` has one live instance, `name:1`, carrying `instance`. */
function agentPresenceChannel(name, status, instances) {
  return openChannel({ memberPresence: { [`agent:${name}`]: { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status, label: name, instances } } });
}

function liveInstanceChannel(name, status, instance = {}) {
  return agentPresenceChannel(name, status, [instanceRecord({ label: `${name}:1`, status, ...instance })]);
}

function registeredMember(id, label, { harness = "codex", machineId = "machine", status = "online", instance = {} } = {}) {
  return {
    kind: "agent", label,
    registration: { ownerUserId: "owner", machineId, harness },
    instances: [{ id, channelInstanceId: id.slice(-1), label: `${label}:${id.slice(-1)}`, status, ...instance }],
  };
}

function daemonRecord(id, { name, status = "online", hostId = "local-host", hostName, machineId, connectedAt = STAMP } = {}) {
  return {
    id, userId: "user:1", name, email: "daemon@example.com", status, connectedAt, lastSeenAt: connectedAt,
    metadata: { kind: "daemon", ...(machineId ? { machineId } : {}), hostId, ...(hostName ? { hostName } : {}) },
    ...(machineId ? { machineId } : {}), hostId, ...(hostName ? { hostName } : {}),
  };
}

function offlineAgent(name, overrides = {}) {
  return { id: `agent:${name}`, userId: "user-1", name, kind: "agent", status: "offline", ...overrides };
}

const completeEnd = (draft, candidate) => completeMention(draft, draft.length, candidate);
const resolveEnd = (draft, ...rest) => resolveMentionCompletion(draft, draft.length, ...rest);
const mentionsOf = (result) => result.candidates.map((candidate) => candidate.mention);

/** An instance catalog running GPT-5.4 at medium effort, offering `efforts`. */
function gpt54AtMediumEffort(efforts) {
  return {
    model: "gpt-5.4", effort: "medium",
    models: [{ id: "gpt-5.4", model: "gpt-5.4", displayName: "GPT-5.4", defaultReasoningEffort: "medium", supportedReasoningEfforts: efforts }],
  };
}

/** The Agent behind a {@link liveInstanceChannel}. */
function liveAgent(name, type, status) {
  return { id: `agent:${name}`, name, type, kind: "agent", status, email: "agent@example.com" };
}

/** Completion with the caret at the end of `text`. */
function codexCommandFixture(channel) {
  const agents = [liveAgent("codex", "codex", "idle")];
  const commands = resolveAtEnd("@codex:1 /", channel, agents);
  assert.equal(commands.stage, "agent-command");
  return { agents, commands };
}

function resolveAtEnd(text, channel, agents) {
  return resolveEnd(text, members(channel, agents));
}

/**
 * The Channel as its Agent members see it: each described Agent that is present
 * becomes a registration member (label + owner/machine/harness). An Agent with
 * no presence here is not a member and contributes nothing.
 */
function members(channel, agents) {
  if (!channel) return channel;
  const memberPresence = { ...legacyChannelMembers(channel) };
  for (const agent of agents || []) {
    const presence = memberPresence[agent.id];
    if (!presence || presence.kind !== "agent") continue;
    memberPresence[agent.id] = {
      ...presence,
      label: presence.label || agent.name,
      ...(agent.email && !presence.email ? { email: agent.email } : {}),
      ...(agent.avatarUrl && !presence.avatarUrl ? { avatarUrl: agent.avatarUrl } : {}),
      registration: presence.registration || {
        ownerUserId: agent.userId || "owner",
        machineId: agent.metadata?.machineId || "machine",
        harness: agent.type || agent.name,
      },
    };
  }
  return decodeChannelSnapshot({ ...channel, memberPresence });
}

test("same-name Agent members collapse without retired launch targets", () => {
  const channel = decodeChannelSnapshot({ id: "channel", spaceId: "space", mode: "open", memberPresence: {
    "channel:1": registeredMember("channel:1", "codex", { machineId: "macbook" }),
    "channel:2": registeredMember("channel:2", "codex", { machineId: "server" }),
    "channel:3": registeredMember("channel:3", "grok", { harness: "grok", machineId: "workstation" }),
  } });
  const choices = channelMentionCandidates(channel).filter(item => item.kind === "agent");
  assert.deepEqual(choices.map(item => item.mention), ["codex", "grok"]);
  const actions = resolveEnd("@codex:", channel);
  assert.equal(actions.candidates.some(item => item.action === "create-instance"), false);
  assert.equal(actions.launchTargetsRequest, undefined);
  const targets = resolveEnd("@codex:new:", channel);
  assert.notEqual(targets.stage, "agent-launch-target");
  assert.equal(targets.launchTargetsRequest, undefined);
});

test("same-name Instances are addressed by their Channel slot for reply and commands without retired suffixes", () => {
  const channel = decodeChannelSnapshot({ id: "channel", spaceId: "space", mode: "open", memberPresence: Object.fromEntries(
    [2, 3].map((slot) => [`channel:${slot}`, registeredMember(`channel:${slot}`, "codex",
      { machineId: `machine-${slot}`, instance: { capabilities: ["goal"] } })])) });
  const references = resolveEnd("@codex:3", channel);
  assert.ok(references.candidates.some(candidate => candidate.mention === "codex:3"));
  assert.equal(references.candidates.some(candidate => candidate.mention === "codex:3:reborn"), false);
  assert.equal(references.candidates.some(candidate => candidate.mention === "codex:3:handoff"), false);
  assert.equal(references.candidates.some(candidate => candidate.mention === "codex:2"), false);
  const commands = resolveEnd("@codex:3 /", channel);
  assert.equal(commands.stage, "agent-command");
  assert.ok(commands.candidates.length > 0);
  assert.ok(commands.candidates.every(candidate => candidate.mention?.startsWith("codex:3 /")));
  // An Instance id is not an address.
  assert.equal(resolveEnd("@channel:3:3 /", channel).candidates.length, 0);
});

test("connectorCompletionErrorMessage explains connector completion failures", () => {
  assert.equal(
    connectorCompletionErrorMessage("github_api_403"),
    "GitHub did not return the installation repositories. Check GitHub access and retry."
  );
  assert.equal(
    connectorCompletionErrorMessage("network error"),
    "Could not load GitHub completion options. Retry or check the connector configuration."
  );
});

test("connectorCompletionRecovery selects an actionable recovery", () => {
  for (const [input, expected] of [
    ["App connection not found", "configure"],
    ["github_installation_missing", "configure"],
    ["Channel not found", null],
    ["github_api_403", "retry"],
  ]) {
    assert.equal(connectorCompletionRecovery(input), expected, input);
  }
});

test("appCompletionCacheKey isolates dynamic connector values by channel", () => {
  assert.notEqual(
    appCompletionCacheKey("space-1", "channel-1", "github", "github-organizations"),
    appCompletionCacheKey("space-1", "channel-2", "github", "github-organizations")
  );
});

test("channelMentionCandidates does not rank Agent identities by aggregate presence status", () => {
  const channel = openChannel({
    memberPresence: {
      "user:1": { kind: "user", status: "online" },
      "agent:offline": { kind: "agent", status: "offline", label: "codex-offline",
        registration: { ownerUserId: "owner", machineId: "machine", harness: "codex" },
        instances: [instanceRecord({ id: "instance-offline", channelInstanceId: "2", status: "offline" })] },
      "agent:online": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "online", label: "codex-online",
        instances: [instanceRecord({ id: "instance-online-1234", channelInstanceId: undefined, label: "codex-online" })] },
    },
  });

  assert.deepEqual(
    channelMentionCandidates(members(channel, []), null, [], { id: "space-1", members: [{ userId: "1", name: "Yiming Hu" }] })
      .map((candidate) => `${candidate.name}:${candidate.action || "mention"}`),
    ["Yiming Hu:mention", "codex-offline:mention", "codex-online:mention"]
  );
});

test("segmented completion does not offer unparseable member names", () => {
  const channel = openChannel({
    memberPresence: {
      "channel-1:1": registeredMember("channel-1:1", "Claude Code (VSCode)", { harness: "claude", status: "offline" }),
      "channel-1:2": registeredMember("channel-1:2", "claude-vscode", { harness: "claude", status: "offline" }),
    },
  });

  assert.deepEqual(
    channelMentionCandidates(channel).map((candidate) => candidate.mention || candidate.name),
    ["claude-vscode"]
  );
});

test("channelMentionCandidates ranks members on this machine first and labels them", () => {
  const channel = openChannel({
    memberPresence: {
      "user:1": { kind: "user", status: "online", label: "Yiming Hu", email: "yiming@example.com" },
      "channel-1:1": registeredMember("channel-1:1", "remote-codex", { machineId: "remote-machine" }),
      "channel-1:2": registeredMember("channel-1:2", "local-codex", { machineId: "local-machine" }),
    },
  });

  const candidates = channelMentionCandidates(channel, { machineId: "local-machine" }, [], {
    id: "space-1",
    members: [{ userId: "1", name: "Yiming Hu", email: "yiming@example.com" }],
  });

  // Agent identities are status-neutral; the member on this machine leads.
  assert.deepEqual(
    candidates.map((candidate) => `${candidate.name}:${candidate.local ? "local" : "remote"}`),
    ["local-codex:local", "Yiming Hu:remote", "remote-codex:remote"]
  );
});

test("segmented completion labels local live agent instances by Machine id", () => {
  const channel = agentPresenceChannel("codex", "online", [
    instanceRecord({ id: "instance-local-1234", channelInstanceId: undefined, label: "codex:1", hostId: "local-host", machineId: "local-machine" }),
  ]);

  const agents = [{ id: "agent:codex", name: "codex", kind: "agent", status: "online" }];
  const result = resolveEnd("@codex:", members(channel, agents), { machineId: "local-machine" });

  assert.equal(result.candidates.find((candidate) => candidate.mention === "codex:1").local, true);
});

test("a member is local only by its registration machine, never by a name or host alias", () => {
  const channel = openChannel({
    memberPresence: {
      "channel-1:1": registeredMember("channel-1:1", "codex-xmatrix-devs-macbook-air",
        { machineId: "machine-a", instance: { label: "codex:1" } }),
    },
  });

  for (const context of [{ hostId: "devs-macbook-air" }, { hostName: "Devs-MacBook-Air.local" }]) {
    assert.equal(channelMentionCandidates(channel, context)[0].local, false);
  }
  assert.equal(channelMentionCandidates(channel, { machineId: "machine-a" })[0].local, true);
});

test("localMentionContextFromDaemon refuses hostname matching without a desktop Machine id", () => {
  const context = localMentionContextFromDaemon([
    daemonRecord("agent:daemon-remote", { name: "xmatrix-daemon-remote-host", hostId: "remote-host", hostName: "remote-host" }),
    daemonRecord("agent:daemon-local", { name: "xmatrix-daemon-local-host", hostId: "local-host", hostName: "local-host" }),
  ], { hostId: "local-host", hostName: "local-host" });

  assert.equal(context, null);
});

test("localMentionContextFromDaemon requires a matching daemon", () => {
  assert.equal(localMentionContextFromDaemon([], { machineId: "machine-1", hostId: "local-host", hostName: "Local Host" }), null);
});

test("localMentionContextFromDaemon prefers an online local daemon over a stale record", () => {
  const context = localMentionContextFromDaemon([
    daemonRecord("agent:daemon-stale", { name: "xmatrix-daemon-local-host-stale", status: "offline", machineId: "machine:local" }),
    daemonRecord("agent:daemon-online", { name: "xmatrix-daemon-local-host", status: "online", machineId: "machine:local", hostName: "Local Host", connectedAt: "2026-05-07T00:01:00Z" }),
  ], { machineId: "machine:local", hostId: "local-host" });

  assert.equal(context.hostName, "Local Host");
});

test("segmented completion uses channel-local instance labels for live references", () => {
  const channel = agentPresenceChannel("codex", "online", [
    instanceRecord({ id: "instance-two", channelInstanceId: "2", label: "codex:2" }),
    instanceRecord({ id: "instance-one", channelInstanceId: "1", label: "codex", connectedAt: "2026-05-07T00:01:00Z", lastSeenAt: "2026-05-07T00:01:00Z" }),
  ]);

  const agents = [{ id: "agent:codex", name: "codex", kind: "agent", status: "online" }];
  const root = resolveAtEnd("@cod", channel, agents);
  const references = resolveAtEnd("@codex:", channel, agents);

  assert.equal(root.stage, "target");
  assert.deepEqual(mentionsOf(root), ["codex:2", "codex:1", "codex"]);
  assert.deepEqual(completeEnd("@cod", root.candidates[0]), { value: "@codex:2 ", cursor: 9 });
  assert.deepEqual(mentionsOf(resolveEnd("@", channel, null, [], null, {}, "none")), ["codex"]);
  assert.equal(references.stage, "agent-reference");
  assert.deepEqual(mentionsOf(references), ["codex:2", "codex:1"]);
});

test("agent reference stage keeps offline instances without offering a bare mention or retired control suffixes", () => {
  const channel = liveInstanceChannel("codex", "offline");
  assert.deepEqual(mentionsOf(resolveEnd("@", channel)), ["codex"]);
  const agents = [{ id: "agent:codex", name: "codex", kind: "agent", status: "offline" }];
  assert.deepEqual(mentionsOf(resolveAtEnd("@codex:", channel, agents)), ["codex:1"]);
});

function instancePresenceEntry(ordinal, label, status, rest) {
  const id = `channel-1:${ordinal}`;
  return [id, {
    registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", label,
    instances: [instanceRecord({ id, channelInstanceId: String(ordinal), label: `${label}:${ordinal}`, status, ...(rest ? { rest } : {}) })],
  }];
}

function inConversationSection(entries) {
  const channel = openChannel({ memberPresence: Object.fromEntries(entries) });
  return groupedMentionCandidates(resolveEnd("@", channel).candidates, { limitPerKind: 10 })
    .find((section) => section.kind === "instance");
}

test("in-conversation @ completion includes sleeping and interrupted instances while excluding wake_failed and stopped", () => {
  const inConversation = inConversationSection([
    instancePresenceEntry(1, "codex", "offline", "sleeping"),
    instancePresenceEntry(2, "cursor", "offline", "interrupted"),
    instancePresenceEntry(3, "claude", "offline", "wake_failed"),
    instancePresenceEntry(4, "gemini", "offline"),
  ]);
  assert.ok(inConversation, "expected In this conversation section");
  assert.deepEqual(mentionsOf(inConversation), ["codex:1", "cursor:2"]);
  assert.equal(inConversation.candidates[0].description, undefined, "resting instances do not advertise an interrupt");
});

test("busy in-conversation @ completion advertises that mentioning it interrupts its current turn", () => {
  const inConversation = inConversationSection([
    instancePresenceEntry(1, "codex", "busy"),
    instancePresenceEntry(2, "claude", "idle"),
  ]);
  assert.ok(inConversation);
  assert.equal(inConversation.candidates.find((c) => c.mention === "codex:1")?.description, "Interrupts current turn");
  assert.equal(inConversation.candidates.find((c) => c.mention === "claude:2")?.description, undefined);
});

test("retired imperative :handoff: suffix never opens a handoff-successor completion stage", () => {
  const channel = openChannel({
    memberPresence: {
      "channel-1:1": registeredMember("channel-1:1", "codex",
        { machineId: "machine-a", status: "offline", instance: { machineId: "machine-a", connectedAt: STAMP, lastSeenAt: STAMP } }),
    },
  });

  for (const draft of ["@codex:1:handoff:", "@codex:1:handoff:@", "@codex:1:handoff:@gr"]) {
    const result = resolveEnd(draft, channel, null, [], null, {}, "channel", ["codex", "grok", "codex", "xmatrix"]);
    assert.notEqual(result.stage, "handoff-successor");
    assert.deepEqual(mentionsOf(result), []);
  }
});

test("retired start actions and launch suffixes never offer candidates or launch target requests", () => {
  const space = { id: "space-1", members: [] };
  const cases = [
    { name: "retired start actions", agents: [offlineAgent("codex", { metadata: { machineId: "machine-1" } })],
      drafts: ["@codex:", "@codex:onc", "@codex:unrelated"], space: null },
    { name: "retired launch suffixes", agents: [offlineAgent("codex")],
      drafts: ["@codex:new:", "@codex:once!:", "Restore this draft: @codex:new:LambdaLabsHQ/xmatrix"], space },
    { name: "retired reference picker", channel: openChannel({ createdAt: "2026-08-06T00:00:00.000Z", updatedAt: "2026-08-06T00:00:00.000Z" }),
      agents: [offlineAgent("daniel-codex-mba", { metadata: { machineId: "machine-mba" } })], drafts: ["@daniel-codex-mba:"], space },
    { name: "typed and restored launch suffixes", channel: openChannel({ createdAt: "2026-08-06T00:00:00.000Z", updatedAt: "2026-08-06T00:00:00.000Z" }),
      agents: [offlineAgent("codex", { metadata: { machineId: "machine-1" } })],
      drafts: ["@codex:new:", "@codex:once:LambdaLabsHQ/xmatrix", "@codex:once!:repo"], space: null, extra: [[]] },
    { name: "another member's directories", channel: openChannel({ createdAt: "2026-08-03T00:00:00.000Z", updatedAt: "2026-08-03T00:00:00.000Z" }),
      agents: [offlineAgent("remote-codex", { userId: "user-2", metadata: { machineId: "machine-2" } })], drafts: ["@remote-codex:"], space: null },
  ];
  for (const scenario of cases) {
    const channel = members(scenario.channel ?? openChannel(), scenario.agents);
    for (const draft of scenario.drafts) {
      const completion = resolveEnd(draft, channel, null, [], scenario.space, {}, ...(scenario.extra ?? []));
      assert.notEqual(completion.stage, "agent-launch-target", `${scenario.name}: ${draft}`);
      assert.equal(completion.agentLaunchTarget, undefined, `${scenario.name}: ${draft}`);
      assert.equal(completion.launchTargetsRequest, undefined, `${scenario.name}: ${draft}`);
      assert.equal(completion.dynamicRequest, undefined, `${scenario.name}: ${draft}`);
      assert.deepEqual(mentionsOf(completion), [], `${scenario.name}: ${draft}`);
    }
  }
});

const commandSummary = (candidates) => candidates.map(({ action, mention, description }) => ({ action, mention, description }));

test("segmented completion resolves static goal commands for live Codex instances", () => {
  const channel = liveInstanceChannel("codex", "online");
  const agents = [liveAgent("codex", "codex", "online")];
  const commands = resolveAtEnd("@codex:1 /", channel, agents);
  const goalCommands = resolveAtEnd("@codex:1 /goal ", channel, agents);

  assert.deepEqual(
    commands.candidates.map((c) => `${c.name}:${c.mention}:${c.action}`),
    ["Goal:codex:1 /goal:agent-goal-set"]
  );
  assert.equal(goalCommands.stage, "agent-goal");
  assert.equal(goalCommands.stageLabel, "Type a new goal, or choose an action below");
  assert.deepEqual(
    goalCommands.candidates.map((c) => `${c.name}:${c.mention}:${c.action}`),
    ["Resume goal:codex:1 /goal resume:agent-goal-resume", "Goal status:codex:1 /goal status:agent-goal-status", "Clear goal:codex:1 /goal clear:agent-goal-clear"]
  );
});

test("segmented completion resolves models from the live instance catalog", () => {
  const channel = liveInstanceChannel("codex", "idle", {
    model: "gpt-5.4",
    models: [
      { id: "gpt-5.4", model: "gpt-5.4", displayName: "GPT-5.4" },
      { id: "gpt-5.5", model: "gpt-5.5", displayName: "GPT-5.5" },
    ],
  });

  const { agents, commands } = codexCommandFixture(channel);
  const modelResult = resolveAtEnd("@codex:1 /model ", channel, agents);

  assert.deepEqual(mentionsOf(commands), ["codex:1 /model", "codex:1 /goal"]);
  assert.equal(modelResult.stage, "agent-model");
  assert.deepEqual(commandSummary(modelResult.candidates), [
    { action: "agent-model-switch", mention: "codex:1 /model gpt-5.4", description: "Current model" },
    { action: "agent-model-switch", mention: "codex:1 /model gpt-5.5", description: "Switch to gpt-5.5" },
  ]);
  assert.deepEqual(mentionsOf(resolveAtEnd("@codex:1 /model gpt-5.5", channel, agents)), ["codex:1 /model gpt-5.5"]);
  assert.deepEqual(completeEnd("@codex:1 /model gpt-5", modelResult.candidates[1]), {
    value: "@codex:1 /model gpt-5.5 ", cursor: "@codex:1 /model gpt-5.5 ".length,
  });
});

test("segmented completion resolves efforts from the live instance catalog", () => {
  const channel = liveInstanceChannel("codex", "idle", gpt54AtMediumEffort([
    { reasoningEffort: "low", description: "Lower latency" },
    { reasoningEffort: "medium", description: "Balanced" },
    { reasoningEffort: "high", description: "Higher quality" },
  ]));

  const { agents, commands } = codexCommandFixture(channel);
  assert.ok(commands.candidates.some((c) => c.mention === "codex:1 /model"), "model command available when models are present");
  assert.ok(commands.candidates.some((c) => c.mention === "codex:1 /effort" && c.action === "agent-effort-switch"),
    "effort command available when effort catalog is present");

  const effortResult = resolveAtEnd("@codex:1 /effort ", channel, agents);
  assert.equal(effortResult.stage, "agent-effort");
  assert.deepEqual(commandSummary(effortResult.candidates), [
    { action: "agent-effort-switch", mention: "codex:1 /effort low", description: "Lower latency" },
    { action: "agent-effort-switch", mention: "codex:1 /effort medium", description: "Current effort" },
    { action: "agent-effort-switch", mention: "codex:1 /effort high", description: "Higher quality" },
  ]);
  assert.deepEqual(completeEnd("@codex:1 /effort hi", effortResult.candidates[2]), {
    value: "@codex:1 /effort high ", cursor: "@codex:1 /effort high ".length,
  });
});

test("segmented completion prefers advertised instance commands over static schema", () => {
  const channel = liveInstanceChannel("codex", "idle", {
    ...gpt54AtMediumEffort([{ reasoningEffort: "low" }, { reasoningEffort: "medium" }]),
    commands: [
      { token: "/model", label: "Model", mode: "typed", argumentSource: "agent-models" },
      { token: "/effort", label: "Effort", mode: "typed", argumentSource: "agent-efforts" },
      { token: "/reasoning", label: "Reasoning effort", mode: "typed", argumentSource: "agent-efforts" },
      { token: "/goal", label: "Set goal", description: "Set a persistent goal for the session.", mode: "typed", freeform: true },
      { token: "/compact", label: "Compact", description: "Compact context", mode: "passthrough" },
      { token: "/diff", label: "Diff", description: "Show git diff", mode: "passthrough" },
    ],
  });

  const { agents, commands } = codexCommandFixture(channel);
  assert.deepEqual(commandSummary(commands.candidates), [
    { mention: "codex:1 /model", action: "agent-model-switch", description: undefined },
    { mention: "codex:1 /effort", action: "agent-effort-switch", description: undefined },
    { mention: "codex:1 /reasoning", action: "agent-effort-switch", description: undefined },
    { mention: "codex:1 /goal", action: "agent-goal-set", description: "Type a new goal or choose a goal control command." },
    { mention: "codex:1 /compact", action: undefined, description: "Compact context" },
    { mention: "codex:1 /diff", action: undefined, description: "Show git diff" },
  ]);

  assert.deepEqual(mentionsOf(resolveAtEnd("@codex:1 /compact", channel, agents)), ["codex:1 /compact"]);
  assert.equal(commands.candidates.find((c) => c.mention === "codex:1 /goal")?.name, "Goal",
    "the UI should not present the freeform-plus-controls entry as only a set action");
});

for (const { label, name, type } of [
  { label: "Claude", name: "claude", type: "claude_code" },
  { label: "Grok", name: "grok", type: "grok" },
]) {
  test(`segmented completion resolves goal commands for live ${label} instances`, () => {
    const channel = liveInstanceChannel(name, "online");
    const agents = [liveAgent(name, type, "online")];
    const slashRoot = resolveAtEnd(`@${name}:1 /`, channel, agents);
    const result = resolveAtEnd(`@${name}:1 /goal `, channel, agents);

    assert.ok(slashRoot.candidates.some((c) => c.mention === `${name}:1 /goal`), `${label} live instances should offer /goal`);
    assert.equal(result.stage, "agent-goal");
    assert.deepEqual(
      result.candidates.map((c) => `${c.name}:${c.action}`),
      ["Resume goal:agent-goal-resume", "Goal status:agent-goal-status", "Clear goal:agent-goal-clear"]
    );
  });
}

test("segmented completion exposes the exact advertised goal controls", () => {
  const channel = liveInstanceChannel("grok", "online", {
    capabilities: ["goal", "goal.set", "goal.replace", "goal.get", "goal.clear", "goal.pause", "goal.resume"],
  });
  const result = resolveAtEnd("@grok:1 /goal ", channel, [liveAgent("grok", "grok", "online")]);

  assert.deepEqual(
    result.candidates.map((c) => `${c.name}:${c.action}`),
    ["Replace goal:agent-goal-replace", "Resume goal:agent-goal-resume", "Pause goal:agent-goal-pause",
      "Goal status:agent-goal-status", "Clear goal:agent-goal-clear"]
  );
});

test("segmented completion gates /goal and sub-controls by live ACP advertisement", () => {
  const channel = openChannel({
    memberPresence: {
      "agent:antigravity": registeredMember("inst-agy:1", "antigravity", {
        harness: "antigravity", machineId: "machine-1",
        instance: { id: "inst-agy", capabilities: ["goal", "goal.set", "goal.clear"],
          commands: [{ token: "/goal", label: "goal", mode: "typed", freeform: true }, { token: "/compact", label: "compact", mode: "passthrough" }] },
      }),
      "agent:opencode": registeredMember("inst-oc:2", "opencode", {
        harness: "opencode", machineId: "machine-1",
        instance: { id: "inst-oc", capabilities: ["harness_parameters_v1"],
          commands: [{ token: "/init", label: "init", mode: "passthrough" }] },
      }),
    },
  });
  const agents = [liveAgent("antigravity", "antigravity", "online"), liveAgent("opencode", "opencode", "online")];

  const agyGoalEntry = resolveAtEnd("@antigravity:1 /", channel, agents).candidates.find((c) => c.mention === "antigravity:1 /goal");
  assert.equal(agyGoalEntry?.action, "agent-goal-set");
  assert.equal(agyGoalEntry?.name, "Goal");

  const agyControls = resolveAtEnd("@antigravity:1 /goal ", channel, agents);
  assert.equal(agyControls.stage, "agent-goal");
  assert.deepEqual(agyControls.candidates.map((c) => `${c.name}:${c.action}`), ["Clear goal:agent-goal-clear"]);

  const ocSlash = resolveAtEnd("@opencode:2 /", channel, agents);
  assert.ok(!ocSlash.candidates.some((c) => c.mention === "opencode:2 /goal"), "ACP harness without /goal must not offer /goal");
  assert.deepEqual(resolveAtEnd("@opencode:2 /goal ", channel, agents).candidates, []);
});

test("channelMentionCandidates does not add goal actions for unsupported runtimes", () => {
  const channel = liveInstanceChannel("aider", "online");
  assert.deepEqual(
    channelMentionCandidates(members(channel, [liveAgent("aider", "aider", "online")]))
      .map((c) => `${c.name}:${c.action || "mention"}`),
    ["aider:mention"]
  );
});

test("channelMentionCandidates shows each member by their account's face", () => {
  const channel = openChannel({
    memberPresence: {
      "user:1": { kind: "user", status: "online", label: "Yiming Hu", email: "yiming@example.com", avatarUrl: "https://example.com/yiming.png" },
    },
  });
  const space = {
    id: "space-1",
    members: [{ userId: "1", name: "Yiming Hu", email: "yiming@example.com", avatarUrl: "https://example.com/yiming.png" }],
  };

  const human = channelMentionCandidates(members(channel, []), null, [], space).find((c) => c.kind === "user");
  // The member's face is read by their account, never from the copy a presence or member row carries.
  assert.deepEqual(human.face, { kind: "user", id: "1", name: "Yiming Hu" });
  assert.equal(human.mention, "Yiming Hu");
  assert.equal(completeEnd("@Yi", human).value, "@Yiming Hu ");
  space.members[0].handle = "old-handle";
  assert.equal(channelMentionCandidates(members(channel, []), null, [], space).find((c) => c.kind === "user").mention, "Yiming Hu");
  space.members[0].name = "everyone";
  assert.equal(channelMentionCandidates(members(channel, []), null, [], space).find((c) => c.kind === "user").mention, "old-handle");
});

test("channelMentionCandidates joins visible Human ids with the Space member directory", () => {
  const channel = openChannel({
    mode: "closed",
    visibleHumanMemberIds: ["user:offline", "user:online"],
    memberPresence: {
      "user:online": { kind: "user", status: "online", label: "Stale live label" },
      "user:not-authorized": { kind: "user", status: "online", label: "Not Authorized" },
    },
    createdBy: "user-online", createdAt: "2026-08-03T00:00:00Z", updatedAt: "2026-08-03T00:00:00Z",
  });
  const space = {
    id: "space-1",
    members: [
      { userId: "offline", name: "Offline Person", email: "offline@example.com", avatarUrl: "https://example.com/offline.png" },
      { userId: "online", name: "Online Person", email: "online@example.com" },
      { userId: "not-authorized", name: "Not Authorized", email: "hidden@example.com" },
    ],
  };

  const humans = resolveEnd("@", members(channel, []), null, [], space).candidates.filter((c) => c.kind === "user");
  assert.deepEqual(humans.map(({ id, name, status, email, face }) => ({ id, name, status, email, face })), [
    { id: "user:online", name: "Online Person", status: "online", email: "online@example.com", face: { kind: "user", id: "online", name: "Online Person" } },
    { id: "user:offline", name: "Offline Person", status: "offline", email: "offline@example.com", face: { kind: "user", id: "offline", name: "Offline Person" } },
  ]);
});

test("filterMentionCandidates matches names, emails, create actions, and second-level goal commands", () => {
  const mixed = [
    { id: "agent:1", name: "codex-xmatrix-workstation", kind: "agent", status: "online" },
    { id: "user:1", name: "Yiming Hu", kind: "user", status: "online", email: "yiming@example.com" },
  ];
  assert.deepEqual(filterMentionCandidates(mixed, "xmat").map((item) => item.name), ["codex-xmatrix-workstation"]);
  assert.deepEqual(filterMentionCandidates(mixed, "example").map((item) => item.name), ["Yiming Hu"]);

  const eight = Array.from({ length: 8 }, (_, index) => ({ id: `user:${index}`, name: `Member ${index}`, kind: "user", status: "online" }));
  assert.equal(filterMentionCandidates(eight, "member").length, 8);
  assert.equal(filterMentionCandidates(eight, "member", 6).length, 6);

  assert.equal(filterMentionCandidates([{
    id: "agent:1:create-instance", name: "codex-xmatrix-workstation", kind: "agent", status: "online",
    mention: "codex-xmatrix-workstation:new", action: "create-instance",
  }], "new")[0].action, "create-instance");

  const goalCandidates = [
    { id: "agent:1", name: "codex", kind: "agent", status: "online", mention: "codex:1" },
    ...[
      ["goal-set", "Set goal", "codex:1 /goal", "agent-goal-set", "@codex:1 /goal <goal>"],
      ["goal-resume", "Resume goal", "codex:1 /goal resume", "agent-goal-resume", "@codex:1 /goal resume"],
      ["goal-status", "Goal status", "codex:1 /goal status", "agent-goal-status", "@codex:1 /goal status"],
      ["goal-clear", "Clear goal", "codex:1 /goal clear", "agent-goal-clear", "@codex:1 /goal clear"],
    ].map(([suffix, name, mention, action, description]) => ({ id: `agent:1:${suffix}`, name, kind: "agent", status: "online", mention, action, description })),
  ];
  for (const [query, expected] of [
    ["codex:1 /", ["agent-goal-set", "agent-goal-resume", "agent-goal-status", "agent-goal-clear"]],
    ["codex:1 /goal c", ["agent-goal-clear"]],
    ["codex:1 /goal r", ["agent-goal-resume"]],
    ["codex:1 /goal s", ["agent-goal-status"]],
  ]) {
    assert.deepEqual(filterMentionCandidates(goalCandidates, query).map((c) => c.action), expected, query);
  }
});

/** `count` online candidates of one kind: `kind:1` … `kind:count`. */
function onlineCandidates(kind, label, count = 4) {
  return Array.from({ length: count }, (_, i) => ({ id: `${kind}:${i + 1}`, name: `${label} ${i + 1}`, kind, status: "online" }));
}

function sectionSummary(sections) {
  return sections.map((section) => ({
    label: section.label, startIndex: section.startIndex, hiddenCount: section.hiddenCount,
    ids: section.candidates.map((candidate) => candidate.id),
  }));
}

test("groupedMentionCandidates separates agent, human, and app candidates with two per section", () => {
  const candidates = [...onlineCandidates("agent", "Agent"), ...onlineCandidates("user", "Human"), ...onlineCandidates("app", "App")];
  assert.deepEqual(sectionSummary(groupedMentionCandidates(candidates)), [
    { label: "Agent", startIndex: 0, hiddenCount: 2, ids: ["agent:1", "agent:2"] },
    { label: "Human", startIndex: 3, hiddenCount: 2, ids: ["user:1", "user:2"] },
    { label: "App", startIndex: 6, hiddenCount: 2, ids: ["app:1", "app:2"] },
  ]);
});

test("an open section never folds a single candidate: the row it would take shows that candidate", () => {
  assert.deepEqual(sectionSummary(groupedMentionCandidates(onlineCandidates("agent", "Agent", 3))),
    [{ label: "Agent", startIndex: 0, hiddenCount: 0, ids: ["agent:1", "agent:2", "agent:3"] }]);
});

test("launch conditions are one section after the Agents; Auto is listed with the Agents", () => {
  // A fresh `@Lap` offers who to summon first, then the conditions that may open one.
  const sections = groupedMentionCandidates([
    { id: "launch:repo:owner/app:", name: "@repo:owner/app", kind: "launch", status: "offline" },
    { id: "launch:auto", name: "Auto", kind: "agent", status: "offline" },
  ]);
  assert.deepEqual(sections.map((section) => section.label), ["Agent", "Condition"]);
});

test("groupedMentionCandidates expands selected sections and removes their more row", () => {
  const candidates = [...onlineCandidates("agent", "Agent"), ...onlineCandidates("user", "Human")];
  assert.deepEqual(sectionSummary(groupedMentionCandidates(candidates, { expandedKinds: ["agent"] })), [
    { label: "Agent", startIndex: 0, hiddenCount: 0, ids: ["agent:1", "agent:2", "agent:3", "agent:4"] },
    { label: "Human", startIndex: 4, hiddenCount: 2, ids: ["user:1", "user:2"] },
  ]);
});

const defaultListingOptions = { openKinds: DEFAULT_OPEN_MENTION_KINDS, limitPerKind: DEFAULT_OPEN_MENTION_ROWS };

function listingCandidates() {
  return [
    ...onlineCandidates("service", "AI", 2),
    ...onlineCandidates("user", "Human", 2),
    ...onlineCandidates("app", "App", 1),
    ...onlineCandidates("agent", "Agent", 8),
  ];
}

test("the default listing opens Agent and Human and folds the other kinds to one row", () => {
  // A folded kind costs exactly one row no matter how many candidates it has,
  // and an open kind stops at its row budget instead of burying the kind below
  // it — with eight Agents, Human still has to be on screen.
  assert.deepEqual(sectionSummary(groupedMentionCandidates(listingCandidates(), defaultListingOptions)), [
    { label: "AI service", startIndex: 0, hiddenCount: 2, ids: [] },
    { label: "Agent", startIndex: 1, hiddenCount: 2, ids: ["agent:1", "agent:2", "agent:3", "agent:4", "agent:5", "agent:6"] },
    { label: "Human", startIndex: 8, hiddenCount: 0, ids: ["user:1", "user:2"] },
    { label: "App", startIndex: 10, hiddenCount: 1, ids: [] },
  ]);
});

test("a folded kind opens in full once the human picks its fold row", () => {
  assert.deepEqual(
    groupedMentionCandidates(listingCandidates(), { ...defaultListingOptions, expandedKinds: ["app", "agent"] })
      .filter((s) => s.kind === "agent" || s.kind === "app")
      .map((s) => ({ label: s.label, hiddenCount: s.hiddenCount, shown: s.candidates.length })),
    [{ label: "Agent", hiddenCount: 0, shown: 8 }, { label: "App", hiddenCount: 0, shown: 1 }]
  );
});

test("omitting openKinds leaves every kind open, which is what the typed query wants", () => {
  assert.deepEqual(
    groupedMentionCandidates(listingCandidates(), { limitPerKind: 100 })
      .map((s) => ({ label: s.label, hiddenCount: s.hiddenCount, shown: s.candidates.length })),
    [
      { label: "AI service", hiddenCount: 0, shown: 2 },
      { label: "Agent", hiddenCount: 0, shown: 8 },
      { label: "Human", hiddenCount: 0, shown: 2 },
      { label: "App", hiddenCount: 0, shown: 1 },
    ]
  );
});

test("segmented completion shows connector actions only after selecting the connector", () => {
  const channel = members(openChannel(), []);
  const space = { id: "space-1", members: [] };
  const connectors = [{
    id: "github", name: "GitHub", status: "available",
    actions: [{
      id: "subscribe", label: "Subscribe issue or PR", description: "Link the current channel or thread to an issue or PR",
      completion: {
        trailingDelimiter: ":",
        arguments: {
          id: "github-organization", label: "GitHub owner or organization", source: "github-organizations", trailingDelimiter: "/",
          next: { id: "github-repository", label: "GitHub repository", source: "github-repositories", trailingDelimiter: " " },
        },
      },
    }],
  }];
  const root = resolveEnd("@git", channel, null, connectors);
  const actions = resolveEnd("@github:", channel, null, connectors);

  assert.deepEqual(root.candidates.map((c) => `${c.kind}:${c.mention}:${c.action || "mention"}`), ["app:github:mention"]);
  assert.equal(actions.stage, "app-action");
  assert.deepEqual(actions.candidates.map((c) => `${c.kind}:${c.mention}:${c.action}`), ["app:github:subscribe:app-command"]);
  assert.deepEqual(completeEnd("@git", root.candidates[0]), { value: "@github:", cursor: 8 });
  assert.deepEqual(completeEnd("@github:sub", actions.candidates[0]), { value: "@github:subscribe:", cursor: 18 });

  const organizationRequest = resolveEnd("@github:subscribe:", channel, null, connectors, space);
  assert.equal(organizationRequest.stage, "app-argument");
  assert.equal(organizationRequest.dynamicRequest.source, "github-organizations");
  assert.deepEqual(organizationRequest.candidates, []);

  const organizations = resolveEnd("@github:subscribe:lam", channel, null, connectors, space, {
    "space-1:channel-1:github:github-organizations:": [
      { id: "lambdalabshq", value: "LambdaLabsHQ", label: "LambdaLabsHQ" },
      { id: "octo", value: "octo", label: "octo" },
    ],
  });
  assert.deepEqual(mentionsOf(organizations), ["github:subscribe:LambdaLabsHQ"]);
  assert.deepEqual(completeEnd("@github:subscribe:lam", organizations.candidates[0]), {
    value: "@github:subscribe:LambdaLabsHQ/", cursor: "@github:subscribe:LambdaLabsHQ/".length,
  });

  const repositories = resolveEnd("@github:subscribe:LambdaLabsHQ/xm", channel, null, connectors, space, {
    "space-1:channel-1:github:github-repositories:lambdalabshq": [
      { id: "repo-1", value: "xmatrix", label: "xmatrix", description: "Private repository" },
      { id: "repo-2", value: "website", label: "website" },
    ],
  });
  assert.equal(repositories.dynamicRequest.source, "github-repositories");
  assert.equal(repositories.dynamicRequest.parent, "LambdaLabsHQ");
  assert.deepEqual(mentionsOf(repositories), ["github:subscribe:LambdaLabsHQ/xmatrix"]);
  assert.deepEqual(completeEnd("@github:subscribe:LambdaLabsHQ/xm", repositories.candidates[0]), {
    value: "@github:subscribe:LambdaLabsHQ/xmatrix ", cursor: "@github:subscribe:LambdaLabsHQ/xmatrix ".length,
  });
});

test("filterMentionCandidates matches app connector action descriptions", () => {
  const candidates = [{
    id: "app:github:subscribe", name: "Subscribe issue or PR", kind: "app", status: "online",
    mention: "github:subscribe", action: "app-command", description: "Link the current channel or thread to an issue or PR",
  }];
  assert.equal(filterMentionCandidates(candidates, "issue")[0].mention, "github:subscribe");
  assert.equal(filterMentionCandidates(candidates, "connector")[0].kind, "app");
});

test("parseAppMentions parses connector mentions and app actions", () => {
  const connectors = [
    { id: "github", name: "GitHub", status: "available", actions: [{ id: "subscribe", label: "Subscribe issue or PR" }] },
    { id: "notion", name: "Notion", status: "planned", actions: [{ id: "page_to_context", label: "Page to context" }] },
  ];
  const ghSub = { token: "@github:subscribe", appId: "github", appName: "GitHub", status: "available", actionId: "subscribe", actionLabel: "Subscribe issue or PR" };
  assert.deepEqual(parseAppMentions("@github please triage", connectors), [
    { token: "@github", appId: "github", appName: "GitHub", status: "available", actionId: undefined, actionLabel: undefined },
  ]);
  assert.deepEqual(parseAppMentions("@github:subscribe:octo/hello:#42 and @notion:page_to_context", connectors), [
    ghSub,
    { token: "@notion:page_to_context", appId: "notion", appName: "Notion", status: "planned", actionId: "page_to_context", actionLabel: "Page to context" },
  ]);
  assert.deepEqual(parseAppMentions("@github:subscribe:xmatrix:#118", connectors), [ghSub]);
});

test("completeMention replaces the active @ token for agents, actions, commands, and human names", () => {
  const cases = [
    { draft: "please ask @cod", active: { start: 11, end: 15, tokenEnd: 15, query: "cod" },
      candidate: { id: "agent:1", name: "codex-xmatrix-workstation", kind: "agent", status: "online" },
      expected: { value: "please ask @codex-xmatrix-workstation ", cursor: 38 } },
    { draft: "please ask @codex-x", active: { start: 11, end: 19, tokenEnd: 19, query: "codex-x" },
      candidate: { id: "agent:1:create-instance", name: "codex-xmatrix-workstation", kind: "agent", status: "online", mention: "codex-xmatrix-workstation:new", action: "create-instance" },
      expected: { value: "please ask @codex-xmatrix-workstation:new ", cursor: 42 } },
    { draft: "@codex:1 /g", active: { start: 0, end: 11, tokenEnd: 11, query: "codex:1 /g" },
      candidate: { id: "agent:1:goal-set", name: "Set goal", kind: "agent", status: "online", mention: "codex:1 /goal", action: "agent-goal-set" },
      expected: { value: "@codex:1 /goal ", cursor: 15 } },
    { draft: "please ask @Yi", candidate: { id: "user:1", name: "Yiming Hu", kind: "user", status: "online" },
      expected: { value: "please ask @Yiming Hu ", cursor: 22 } },
  ];
  for (const { draft, active, candidate, expected } of cases) {
    if (active) assert.deepEqual(findActiveMention(draft, draft.length), active, draft);
    assert.deepEqual(completeEnd(draft, candidate), expected, draft);
  }
});

test("findActiveMention handles inline paths, dismissed cursors, and mid-token replacement", () => {
  const winPath = "@codex:new:C:\\Users\\dev\\Projects\\xmatrix";
  assert.deepEqual(findActiveMention(winPath, winPath.length), {
    start: 0, end: winPath.length, tokenEnd: winPath.length, query: winPath.slice(1),
  });
  assert.equal(findActiveMention("@codex:new:nosuchrepo", -1), null);
  // `@` typed in front of text that was already there leaves the caret in the
  // middle of the token. Replacing only the typed part stranded the tail.
  const draft = "please ask @codex";
  const cursor = draft.indexOf("codex");
  assert.deepEqual(findActiveMention(draft, cursor), { start: 11, end: 12, tokenEnd: draft.length, query: "" });
  assert.deepEqual(
    completeMention(draft, cursor, { id: "agent:1", name: "codex-xmatrix-workstation", kind: "agent", status: "online", completionSuffix: ":" }),
    { value: "please ask @codex-xmatrix-workstation:", cursor: 38 }
  );
});

test("a start action never inherits the locality of the Agent identity", () => {
  const channel = openChannel();
  const agents = [offlineAgent("codex", { id: "agent:local", email: "agent@example.com", metadata: { hostId: "host-win" } })];
  const actions = resolveEnd("@codex:", members(channel, agents),
    // The viewer sits on the machine this Agent identity is registered to,
    // which is exactly the case that used to stamp every row "local".
    { hostId: "host-win", agentIds: ["agent:local"] }, [], { id: "space-1", members: [] }, {})
    .candidates.filter((candidate) => candidate.action === "create-instance");

  assert.deepEqual(actions.map((candidate) => candidate.startToken), []);
  /* Where the Agent is registered is a fact about the identity, not about how
     the instance starts, and the identity row above already carries it. */
  assert.deepEqual([...new Set(actions.map((candidate) => Boolean(candidate.local)))], []);
});

/* The inline Reply-in-thread draft renders against the parent Channel until the
   first reply materializes the thread, so without an explicit scope its picker
   offered the parent's live instances as targets of a message that lands in a
   different Channel. An instance belongs to exactly one Channel: the thread can
   only ever start its own. */
const THREAD_DRAFT_AGENTS = [{ id: "agent:codex", name: "codex", kind: "agent", status: "online" }];
function threadDraftParentChannel() {
  return members(openChannel({
    id: "channel-parent", createdAt: "2026-08-16T00:00:00Z", updatedAt: "2026-08-16T00:00:00Z",
    memberPresence: {
      "agent:codex": {
        registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "online", label: "codex",
        instances: [instanceRecord({
          label: "codex", connectedAt: "2026-08-16T00:00:00Z", lastSeenAt: "2026-08-16T00:00:00Z",
          commands: [{ token: "/stop", label: "Stop", mode: "static" }],
        })],
      },
    },
  }), THREAD_DRAFT_AGENTS);
}

test("a pending thread draft offers no parent instances, instance commands, or channel-instance descriptions", () => {
  const channel = threadDraftParentChannel();

  // Same Channel, same presence: only the scope differs.
  assert.deepEqual(mentionsOf(resolveEnd("@codex:", channel)), ["codex:1"]);
  assert.deepEqual(mentionsOf(resolveEnd("@codex:", channel, null, [], null, {}, "none")), []);

  const inChannelCmds = resolveEnd("@codex:1 /", channel);
  const inThreadCmds = resolveEnd("@codex:1 /", channel, null, [], null, {}, "none");
  assert.equal(inChannelCmds.stage, "agent-command");
  assert.ok(inChannelCmds.candidates.length > 0);
  // Typing the parent's ordinal by hand must not open its command menu either:
  // the ordinal addresses nothing in the thread the reply will create.
  assert.equal(inThreadCmds.stage, "agent-command");
  assert.deepEqual(inThreadCmds.candidates, []);

  assert.equal(channelMentionCandidates(channel).find((c) => c.mention === "codex").description, "Choose a channel instance");
  assert.equal(channelMentionCandidates(channel, null, [], null, "none").find((c) => c.mention === "codex").description, "Agent reference");
});

test("live future controls complete from parameter snapshots and disappear on withdrawal", () => {
  const channel = members(liveInstanceChannel("kimi", "online", {
    parameters: [{ id: "future-speed", label: "Speed", options: ["turbo", "steady"] }],
  }), [{ id: "agent:kimi", name: "kimi" }]);
  const options = resolveEnd("@kimi:1 /config future-speed ", channel);
  assert.deepEqual(options.candidates.map(c => c.name), ["turbo", "steady"]);
  assert.equal(options.candidates[0].mention, "kimi:1 /config future-speed turbo");
  firstChannelInstance(channel).parameters = [];
  assert.deepEqual(resolveEnd("@kimi:1 /config future-speed ", channel).candidates, []);
});

test("parameter completion shows provider labels and descriptions but inserts the value id", () => {
  const channel = members(liveInstanceChannel("codex", "online", {
    parameters: [{ id: "serviceTier", label: "Service tier", description: "Speed and price", options: ["priority", "default"],
      choices: [{ value: "priority", label: "Fast", description: "1.5x speed" }, { value: "default" }], currentValue: "default", notice: "cooldown" }],
  }), [{ id: "agent:codex", name: "codex" }]);
  assert.equal(resolveEnd("@codex:1 /config ", channel).candidates[0].description, "default · cooldown · Speed and price");
  assert.deepEqual(resolveEnd("@codex:1 /config serviceTier ", channel).candidates.map(c => [c.name, c.description, c.mention]), [
    ["Fast", "1.5x speed", "codex:1 /config serviceTier priority"],
    ["default", "Current", "codex:1 /config serviceTier default"],
  ]);
  assert.deepEqual(resolveEnd("@codex:1 /config serviceTier prio", channel).candidates.map(c => c.name), ["Fast"]);
});

test("composer targets and operations come from interaction descriptors the registry accepts", () => {
  const channel = openChannel();
  const apps = [{ id: "github", name: "GitHub", status: "available", actions: [
    { id: "create_issue", label: "Create issue" }, { id: "Not An Operation", label: "Broken" }] }];
  const space = { id: "space-1", members: [] };
  const { registry, candidates } = channelInteractionTargets(channel, null, apps, space);
  assert.deepEqual(candidates.map((candidate) => candidate.id), ["app:github"]);
  assert.equal(registry.resolve("xMatrix", "launch").status, "unknown");
  assert.equal(registry.resolve("github", "create_issue").operation.presentationRef, "connector.v1");
  // An action the descriptor cannot declare is not offered as an operation.
  const actions = resolveEnd("@github:", channel, null, apps, space);
  assert.equal(actions.stage, "app-action");
  assert.deepEqual(actions.candidates.map((candidate) => candidate.appActionId), ["create_issue"]);
});

test("a conversation's targets are checked once while they stay the same, and anew when one changes", () => {
  const working = (activity) => liveInstanceChannel("codex", "busy", { id: "instance-1", activity });
  // A message changes the Channel object and its sender's presence, never who can be addressed.
  const first = channelInteractionTargets(working("Reading"));
  const next = channelInteractionTargets(working("Writing"));
  assert.equal(next.registry, first.registry);
  assert.deepEqual(next.candidates, first.candidates);
  // Someone new to address is checked and resolved.
  const joined = openChannel({ memberPresence: { ...legacyChannelMembers(working("Writing")),
    "agent:claude": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "busy", label: "claude", instances: [{ id: "instance-claude", channelInstanceId: "2", status: "busy" }] } } });
  const widened = channelInteractionTargets(joined);
  assert.notEqual(widened.registry, first.registry);
  assert.equal(widened.registry.resolve("claude", "launch").status, "resolved");
  assert.equal(first.registry.resolve("claude", "launch").status, "unknown");
});

test("findActiveMention matches full-width ＠ and opening brackets, stops before CJK punctuation, and never crosses newlines for commands", () => {
  assert.deepEqual(findActiveMention("＠ant", 4), { start: 0, end: 4, tokenEnd: 4, query: "ant" });
  assert.deepEqual(findActiveMention("(@cod", 5), { start: 1, end: 5, tokenEnd: 5, query: "cod" });
  assert.deepEqual(findActiveMention("[@cod", 5), { start: 1, end: 5, tokenEnd: 5, query: "cod" });
  assert.deepEqual(
    completeMention("@ant，帮我看看", 4, { id: "a1", name: "antigravity", kind: "agent", status: "offline", mention: "antigravity" }),
    { value: "@antigravity ，帮我看看", cursor: 13 },
  );
  // Agent `/command` completion stays on the same line as `@instance`.
  assert.equal(findActiveMention("@codex:1\n/model", 15), null);
  assert.equal(findActiveMention("@codex:1 /model", 15)?.query, "codex:1 /model");
});

test("completeMention appends a space before newlines and advances past an existing space so completion closes", () => {
  const agent = { id: "a1", name: "antigravity", kind: "agent", status: "online", mention: "antigravity" };
  const eol = completeMention("第一行 @antigravity\n\n第二行", "第一行 @antigravity".length, agent);
  assert.deepEqual(eol, { value: "第一行 @antigravity \n\n第二行", cursor: "第一行 @antigravity ".length });
  assert.equal(findActiveMention(eol.value, eol.cursor), null);

  const beforeSpace = completeMention("第一行 @ant 第二行", "第一行 @ant".length, agent);
  assert.deepEqual(beforeSpace, { value: "第一行 @antigravity 第二行", cursor: "第一行 @antigravity ".length });
  assert.equal(findActiveMention(beforeSpace.value, beforeSpace.cursor), null);
});

test("findActiveMention opens after CJK text and punctuation while excluding emails/paths, and completeMention inserts a leading space when grammar requires one", () => {
  const agent = { id: "a1", name: "antigravity", kind: "agent", status: "online", mention: "antigravity" };
  for (const draft of ["帮我看下@", "帮我看下＠ant", "有时候打完艾特他不出，@", "（@cod", "“@cod", "请看：@"]) {
    const active = findActiveMention(draft, draft.length);
    assert.ok(active, `expected active mention for ${JSON.stringify(draft)}`);
  }
  for (const draft of ["user@example.com", "a.b@c", "foo_bar@", "scope/@pkg", "@@"]) {
    assert.equal(findActiveMention(draft, draft.length), null, `must ignore ${JSON.stringify(draft)}`);
  }

  const afterCjk = completeMention("帮我看下@ant", "帮我看下@ant".length, agent);
  assert.deepEqual(afterCjk, {
    value: "帮我看下 @antigravity ",
    cursor: "帮我看下 @antigravity ".length,
    mentionStart: 5,
  });

  const afterComma = completeMention("有时候打完艾特他不出，@", "有时候打完艾特他不出，@".length, agent);
  assert.deepEqual(afterComma, {
    value: "有时候打完艾特他不出， @antigravity ",
    cursor: "有时候打完艾特他不出， @antigravity ".length,
    mentionStart: 12,
  });

  // ASCII opening bracket already satisfies grammar; no extra space is inserted.
  const afterParen = completeMention("(@ant", "(@ant".length, agent);
  assert.deepEqual(afterParen, { value: "(@antigravity ", cursor: "(@antigravity ".length });

  // Markdown bold and fullwidth parentheses open completion without inserting a space that would break bold.
  assert.ok(findActiveMention("**@ant", "**@ant".length));
  assert.equal(findActiveMention("**@ant**", "**@ant**".length), null);
  assert.equal(findActiveMention("foo_@ant", "foo_@ant".length), null);
  const afterBold = completeMention("**@ant", "**@ant".length, agent);
  assert.deepEqual(afterBold, { value: "**@antigravity ", cursor: "**@antigravity ".length });
  const insideBold = completeMention("**@ant**", "**@ant".length, agent);
  assert.deepEqual(insideBold, { value: "**@antigravity **", cursor: "**@antigravity ".length });
  const afterCjkParen = completeMention("（@ant", "（@ant".length, agent);
  assert.deepEqual(afterCjkParen, { value: "（@antigravity ", cursor: "（@antigravity ".length });
});
