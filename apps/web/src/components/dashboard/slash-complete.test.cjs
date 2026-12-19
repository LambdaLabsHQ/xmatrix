const { FIXTURE_AGENT_REGISTRATION, decodeChannelSnapshot, channelInstances } = require("./channel-presence-test-fixture.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  channelSlashCommands,
  completeSlashCommandTarget,
  completeSlashCommandToken,
  filterSlashCommands,
  findActiveSlashCommand,
  resolveSlashCompletion,
} = require("./slash-complete.ts");

// The slash path's output is the mention path's input: what it composes must be
// something the existing `@instance /command` stage still understands.
const { resolveMentionCompletion } = require("./mention-complete.ts");

const CLAUDE_MODELS = [
  {
    id: "opus",
    model: "claude-opus-5",
    displayName: "Opus 5",
    isDefault: true,
    supportedReasoningEfforts: [{ reasoningEffort: "high" }, { reasoningEffort: "low" }],
  },
];

function instance(overrides) {
  return {
    id: "instance-1",
    channelInstanceId: "1",
    channelId: "channel-1",
    label: "claude-code",
    status: "online",
    connectedAt: "2026-08-16T00:00:00Z",
    lastSeenAt: "2026-08-16T00:00:00Z",
    ...overrides,
  };
}

function agent(overrides) {
  return {
    id: "agent:1",
    userId: "user-1",
    name: "claude-code",
    type: "claude-code",
    email: "claude@example.com",
    metadata: {},
    connectedAt: "2026-08-16T00:00:00Z",
    lastSeenAt: "2026-08-16T00:00:00Z",
    status: "online",
    ...overrides,
  };
}

/** Two agents in one channel: one advertises commands, one predates that. */
function twoAgentChannel() {
  const claude = agent({});
  const codex = agent({ id: "agent:2", name: "codex", type: "codex", email: "codex@example.com" });
  const channel = decodeChannelSnapshot({
    id: "channel-1",
    spaceId: "space-1",
    mode: "open",
    createdBy: "user-1",
    createdAt: "2026-08-16T00:00:00Z",
    updatedAt: "2026-08-16T00:00:00Z",
    memberPresence: {
      "agent:1": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "online",
        label: "claude-code",
        instances: [
          instance({
            models: CLAUDE_MODELS,
            model: "claude-opus-5",
            commands: [
              { token: "/model", label: "Switch model", mode: "typed", argumentSource: "agent-models" },
              { token: "/effort", label: "Switch effort", mode: "typed", argumentSource: "agent-efforts" },
              { token: "/compact", label: "Compact context", mode: "passthrough" },
              { token: "no-slash", label: "Not a command" },
            ],
          }),
        ],
      },
      "agent:2": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "online",
        label: "codex",
        instances: [
          instance({
            id: "instance-2",
            channelInstanceId: "2",
            label: "codex",
            models: CLAUDE_MODELS,
            model: "claude-opus-5",
            capabilities: ["goal", "goal.set", "goal.get"],
            commands: [
              { token: "/compact", label: "Compact context", description: "Summarize thread", mode: "passthrough" },
              { token: "/plan", label: "Plan mode", description: "Draft execution plan", mode: "passthrough" },
            ],
          }),
        ],
      },
    },
  });
  return { channel, agents: [claude, codex] };
}

test("findActiveSlashCommand only claims a draft that starts with a slash", () => {
  assert.equal(findActiveSlashCommand("/mod", 4)?.stage, "command");
  assert.equal(findActiveSlashCommand("/mod", 4)?.query, "mod");
  assert.equal(findActiveSlashCommand("  /mod", 6)?.start, 2);
  // Mid-sentence slashes are slashes, not commands.
  assert.equal(findActiveSlashCommand("ship it /now", 12), null);
  assert.equal(findActiveSlashCommand("a/b", 3), null);
  // The mention stage still owns the command it already anchors.
  assert.equal(findActiveSlashCommand("@claude-code:1 /mod", 19), null);
});

test("findActiveSlashCommand supports slash commands on subsequent lines outside fenced code blocks", () => {
  const multi = "Notes first\n/mod";
  const active = findActiveSlashCommand(multi, multi.length);
  assert.equal(active?.stage, "command");
  assert.equal(active?.start, "Notes first\n".length);
  assert.equal(active?.query, "mod");

  const targetDraft = "Notes first\n/model @cl";
  const rewritten = completeSlashCommandTarget(targetDraft, targetDraft.length, "/model", "claude-code:1");
  assert.equal(rewritten.value, "Notes first\n@claude-code:1 /model ");
  assert.equal(rewritten.cursor, rewritten.value.length);

  // Inside an open fenced code block, `/` must stay literal.
  const inFence = "```sh\n/mod";
  assert.equal(findActiveSlashCommand(inFence, inFence.length), null);

  // After the fence closes, line-start `/` works again.
  const afterFence = "```sh\necho hi\n```\n/mod";
  assert.equal(findActiveSlashCommand(afterFence, afterFence.length)?.stage, "command");
});

test("findActiveSlashCommand parses the target stage after a chosen command", () => {
  const active = findActiveSlashCommand("/model @cl", 10);
  assert.equal(active.stage, "target");
  assert.equal(active.token, "/model");
  assert.equal(active.query, "cl");
  assert.equal(active.start, 0);
});

test("findActiveSlashCommand closes once free-form text follows the command", () => {
  // `/goal ship the thing` is a goal body being typed, not a target query.
  assert.equal(findActiveSlashCommand("/goal ship the", 14), null);
});

test("channelSlashCommands unions non-retired passthrough commands and excludes retired imperative controls", () => {
  const { channel } = twoAgentChannel();
  const commands = channelSlashCommands(channel);

  assert.deepEqual(
    commands.map((command) => command.token),
    ["/compact", "/plan"]
  );

  // Both instances advertise `/compact`, so it is one row with two runners.
  const compact = commands.find((command) => command.token === "/compact");
  assert.deepEqual(
    compact.targets.map((target) => target.mention),
    ["claude-code:1", "codex:2"]
  );
  // A token without a leading slash is not a command and never becomes a row.
  assert.equal(
    commands.some((command) => command.token.includes("no-slash")),
    false
  );
  // Retired imperative commands (`/model`, `/effort`, `/goal`) are excluded.
  for (const retired of ["/model", "/effort", "/goal", "/stop", "/kill", "/interrupt", "/reborn"]) {
    assert.equal(commands.some((command) => command.token === retired), false, retired);
  }
  assert.deepEqual(
    commands.find((command) => command.token === "/plan").targets.map((t) => t.mention),
    ["codex:2"]
  );
});

test("mention and slash targets carry the start state without becoming online", () => {
  const { presenceStatusLabel } = require("./workspace-shell-presence.ts");
  const { channel } = twoAgentChannel();
  const instance = channelInstances(channel)[0];
  Object.assign(instance, { status: "offline", rest: "waking" });
  const slash = resolveSlashCompletion("/compact @", 10, channel);
  const draft = "@claude-code:";
  const mention = resolveMentionCompletion(draft, draft.length, channel);
  for (const targets of [slash.targets, mention.candidates]) {
    const target = targets.find((entry) => entry.mention === "claude-code:1");
    assert.equal(target?.status, "offline");
    assert.equal(presenceStatusLabel(target), "Starting");
  }
});

test("channelSlashCommands ranks the instance on this machine first", () => {
  const { channel } = twoAgentChannel();
  channelInstances(channel)[1].hostName = "Devs-MacBook-Pro.local";
  channelInstances(channel)[1].machineId = "machine:local";
  const commands = channelSlashCommands(channel, {
    machineId: "machine:local",
  });
  const compact = commands.find((command) => command.token === "/compact");
  assert.deepEqual(
    compact.targets.map((target) => `${target.mention}:${target.local}`),
    ["codex:2:true", "claude-code:1:false"]
  );
});

test("channelSlashCommands never ranks a matching hostname as local without identity", () => {
  const { channel } = twoAgentChannel();
  channelInstances(channel)[1].hostName = "Devs-MacBook-Pro.local";
  const compact = channelSlashCommands(channel, { hostName: "Devs-MacBook-Pro.local" })
    .find(command => command.token === "/compact");
  assert.ok(compact.targets.every(target => target.local === false));
});

test("channelSlashCommands is empty without a channel", () => {
  assert.deepEqual(channelSlashCommands(null), []);
});

test("filterSlashCommands narrows by token, label, and description", () => {
  const { channel } = twoAgentChannel();
  const commands = channelSlashCommands(channel);
  assert.deepEqual(
    filterSlashCommands(commands, "comp").map((command) => command.token),
    ["/compact"]
  );
  assert.deepEqual(
    filterSlashCommands(commands, "execution").map((command) => command.token),
    ["/plan"]
  );
  assert.equal(filterSlashCommands(commands, "").length, commands.length);
});

test("resolveSlashCompletion opens the command stage, then the target stage", () => {
  const { channel } = twoAgentChannel();

  const commandStage = resolveSlashCompletion("/co", 3, channel);
  assert.equal(commandStage.stage, "command");
  assert.deepEqual(
    commandStage.commands.map((command) => command.token),
    ["/compact"]
  );
  assert.deepEqual(commandStage.targets, []);

  const targetStage = resolveSlashCompletion("/compact @", 10, channel);
  assert.equal(targetStage.stage, "target");
  assert.equal(targetStage.command.token, "/compact");
  assert.deepEqual(
    targetStage.targets.map((target) => target.mention),
    ["claude-code:1", "codex:2"]
  );

  const narrowed = resolveSlashCompletion("/compact @codex", 15, channel);
  assert.deepEqual(
    narrowed.targets.map((target) => target.mention),
    ["codex:2"]
  );
});

test("resolveSlashCompletion offers nothing for a token no instance accepts", () => {
  const { channel } = twoAgentChannel();
  const result = resolveSlashCompletion("/deploy @", 9, channel);
  assert.equal(result.command, null);
  assert.deepEqual(result.targets, []);
});

test("completeSlashCommandToken opens the target stage without damaging the draft", () => {
  const next = completeSlashCommandToken("/mo", 3, "/model");
  assert.equal(next.value, "/model @");
  assert.equal(next.cursor, next.value.length);

  // Typing `@` in front of text that was already there replaces the whole
  // expression rather than leaving an orphan tail.
  const overTail = completeSlashCommandToken("/moX", 3, "/model");
  assert.equal(overTail.value, "/model @");
});

test("completeSlashCommandTarget composes the mention grammar the Hub parses", () => {
  const { channel } = twoAgentChannel();
  const next = completeSlashCommandTarget("/model @cl", 10, "/model", "claude-code:1");
  assert.equal(next.value, "@claude-code:1 /model ");
  assert.equal(next.cursor, next.value.length);

  // And the mention path picks the composed text straight up: the argument
  // stage for `/model` opens with this instance's reported models.
  const handoff = resolveMentionCompletion(next.value, next.cursor, channel);
  assert.equal(handoff.stage, "agent-model");
  assert.deepEqual(
    handoff.candidates.map((candidate) => candidate.mention),
    ["claude-code:1 /model claude-opus-5"]
  );
});

test("completeSlashCommandTarget keeps trailing text and adds no double space", () => {
  const next = completeSlashCommandTarget("/model @cl then ship", 10, "/model", "claude-code:1");
  assert.equal(next.value, "@claude-code:1 /model then ship");
  assert.equal(next.cursor, "@claude-code:1 /model ".length - 1);
});

test("a one-runner command still composes the same text without a target stage", () => {
  const { channel } = twoAgentChannel();
  const plan = channelSlashCommands(channel).find(
    (command) => command.token === "/plan"
  );
  assert.equal(plan.targets.length, 1);

  const next = completeSlashCommandTarget("/plan", 5, plan.token, plan.targets[0].mention);
  assert.equal(next.value, "@codex:2 /plan ");

  // The composed text is a mention the existing stage recognizes as a command.
  const handoff = resolveMentionCompletion(next.value, next.value.length - 1, channel);
  assert.equal(handoff.stage, "agent-command");
  assert.equal(
    handoff.candidates.some((candidate) => candidate.mention === "codex:2 /plan"),
    true
  );
});

test("the slash palette leaves an existing mention's command stage alone", () => {
  const { channel } = twoAgentChannel();
  const draft = "@claude-code:1 /compa";
  assert.equal(findActiveSlashCommand(draft, draft.length), null);

  const mention = resolveMentionCompletion(draft, draft.length, channel);
  assert.equal(mention.stage, "agent-command");
  assert.deepEqual(
    mention.candidates.map((candidate) => candidate.mention),
    ["claude-code:1 /compact"]
  );
});

/**
 * A registration-launched Run has no Space Agent Profile: the Channel keys its
 * member by the Instance, and the completion agent list does not contain it.
 */
function registrationChannel() {
  const commands = [
    { token: "/model", label: "Switch model", mode: "typed", argumentSource: "agent-models" },
    { token: "/compact", label: "Compact context", mode: "passthrough" },
  ];
  return decodeChannelSnapshot({
    id: "channel-r",
    spaceId: "space-1",
    mode: "open",
    createdBy: "user-1",
    createdAt: "2026-08-16T00:00:00Z",
    updatedAt: "2026-08-16T00:00:00Z",
    memberPresence: {
      "channel-r:1": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        label: "claude",
        instances: [instance({ id: "channel-r:1", channelId: "channel-r", label: "claude:1", models: CLAUDE_MODELS, commands })],
      },
      "channel-r:2": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        label: "claude",
        instances: [instance({
          id: "channel-r:2", channelInstanceId: "2", channelId: "channel-r", label: "claude:2", commands,
        })],
      },
    },
  });
}

test("a registration Run with no Profile still offers its non-retired slash commands", () => {
  const channel = registrationChannel();
  const commands = channelSlashCommands(channel, null);
  assert.deepEqual(commands.map((command) => command.token), ["/compact"]);
  const compact = commands.find((command) => command.token === "/compact");
  assert.deepEqual(compact.targets.map((target) => target.mention).sort(), ["claude:1", "claude:2"]);
});

test("a registration Run's `@instance /` stage lists its commands", () => {
  const channel = registrationChannel();
  const draft = "@claude:2 /";
  const result = resolveMentionCompletion(draft, draft.length, channel, null);
  assert.equal(result.stage, "agent-command");
  assert.deepEqual(
    result.candidates.map((candidate) => candidate.mention),
    ["claude:2 /model", "claude:2 /compact"]
  );
});

test("partial runtime command lists retain custom passthrough commands while excluding retired controls", () => {
  const channel = registrationChannel();
  const [withCatalog, withoutCatalog] = channelInstances(channel);
  const custom = { token: "/best-of-n", label: "Best of N", mode: "passthrough" };
  withCatalog.commands = [custom];
  withoutCatalog.commands = [custom];

  assert.deepEqual(resolveSlashCompletion("/model", 6, channel).commands, []);
  assert.deepEqual(channelSlashCommands(channel).map(command => command.token), ["/best-of-n"]);

  // Withdrawing the catalogs keeps custom commands.
  withCatalog.models = [];
  assert.deepEqual(channelSlashCommands(channel).map(command => command.token), ["/best-of-n"]);
});
