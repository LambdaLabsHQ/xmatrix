"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { forAll, int, pick } = require("./test-pbt.cjs");
const {
  FIXTURE_AGENT_REGISTRATION,
  channelInstances,
  decodeChannelSnapshot,
  firstChannelInstance,
  legacyChannelMembers,
} = require("./channel-presence-test-fixture.cjs");

installTypeScriptRequire();

const {
  agentFaceUrl,
  formatAutoLaunchMention,
  markdownToPageJson,
  parseAutoLaunchMentions,
  staticFace,
} = require("@xmatrix/protocol");
const { sameValue } = require("../../lib/same-value.ts");
const {
  SINGLE_HORIZONTAL_SPACE_END_RE,
  autoLaunchCandidates,
  completeLaunchFragment,
  filterLaunchCandidates,
  findLaunchFieldCompletion,
  isSummonAlreadyLanded,
  launchFieldCandidates,
  summonAtCompletion,
  summonConditionCandidates,
  summonStartCandidates,
  trailingSummonFields,
} = require("./auto-launch-completion.ts");
const {
  DEFAULT_OPEN_MENTION_KINDS,
  DEFAULT_OPEN_MENTION_ROWS,
  appCompletionCacheKey,
  channelInteractionTargets,
  channelMentionCandidates,
  completeMention,
  connectorCompletionErrorMessage,
  connectorCompletionRecovery,
  filterMentionCandidates,
  findActiveMention,
  groupedMentionCandidates,
  localMentionContextFromDaemon,
  parseAppMentions,
  resolveMentionCompletion,
} = require("./mention-complete.ts");
const { buildMentionDirectory, createMentionAddressResolver } = require("./mention-directory.ts");
const { invocationSourceMessages, loadInvocationPages } = require("./mention-invocation-query.ts");
const {
  addressedAgentFace,
  continuationFaces,
  continuationView,
  handoffSuccessorLaunch,
  handoffView,
  instanceCallView,
  invocationStartupDuration,
  invocationVendorHarness,
  launchFace,
  operationFailureDescription,
  operationFailureStageLabel,
  segmentMessageInteraction,
  splitHandoffMentions,
  splitMentionContinuations,
  splitMentionRejections,
  summonView,
} = require("./mention-invocation-state.ts");
const {
  MarkdownSourceBaseOffsetProvider,
  MentionReadMessageScopeProvider,
  buildMentionReadMessageScope,
} = require("./mention-read-chip.tsx");
const {
  applyMemberReadEvent,
  buildMentionReadIndex,
  busyMentionInstances,
  composerMentionSpans,
  machineOfflineMentionSubjects,
  mentionChipLabel,
  mentionInterruptMatches,
  mentionReadResolution,
  splitMentionSegments,
  withInvocationMentionTargets,
  withMemberReadSequence,
  withWrittenInvocationTargets,
} = require("./mention-read-state.ts");
const { commentPassageAttribute, mentionSourceAbsoluteOffsets } = require("./mention-source-offsets.ts");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");
const {
  channelReferenceCandidates,
  completeReference,
  findActiveReference,
  pageReferenceCandidates,
  referenceInsertion,
  sectionReferenceCandidates,
} = require("./reference-complete.ts");
const {
  channelSlashCommands,
  completeSlashCommandTarget,
  completeSlashCommandToken,
  filterSlashCommands,
  findActiveSlashCommand,
  resolveSlashCompletion,
} = require("./slash-complete.ts");
const { splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");
const { presenceStatusLabel } = require("./workspace-shell-presence.ts");

const STAMP = "2026-05-07T00:00:00Z";
const AT = "2026-09-12T15:31:05.470Z";
const completeEnd = (draft, candidate) => completeMention(draft, draft.length, candidate);
const resolveEnd = (draft, ...rest) => resolveMentionCompletion(draft, draft.length, ...rest);
const mentionsOf = (res) => res.candidates.map((c) => c.mention);

function openChannel(overrides = {}) {
  return decodeChannelSnapshot({
    id: "channel-1",
    spaceId: "space-1",
    mode: "open",
    memberPresence: {},
    createdBy: "user-1",
    createdAt: STAMP,
    updatedAt: STAMP,
    ...overrides,
  });
}

function instRec(overrides = {}) {
  return { id: "inst-1", channelInstanceId: "1", status: "online", connectedAt: STAMP, lastSeenAt: STAMP, ...overrides };
}

function liveChan(name, status, instance = {}) {
  return openChannel({
    memberPresence: {
      [`agent:${name}`]: {
        registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status,
        label: name,
        instances: [instRec({ label: `${name}:1`, status, ...instance })],
      },
    },
  });
}

function regMember(id, label, { harness = "codex", machineId = "machine", status = "online", instance = {} } = {}) {
  return {
    kind: "agent",
    label,
    registration: { ownerUserId: "owner", machineId, harness },
    instances: [{ id, channelInstanceId: id.slice(-1), label: `${label}:${id.slice(-1)}`, status, ...instance }],
  };
}

function withAgents(channel, agents) {
  const mp = { ...legacyChannelMembers(channel) };
  for (const ag of agents || []) {
    const p = mp[ag.id];
    if (!p || p.kind !== "agent") continue;
    mp[ag.id] = {
      ...p,
      label: p.label || ag.name,
      registration: p.registration || {
        ownerUserId: ag.userId || "owner",
        machineId: ag.metadata?.machineId || "machine",
        harness: ag.type || ag.name,
      },
    };
  }
  return decodeChannelSnapshot({ ...channel, memberPresence: mp });
}

test("mention-complete handles candidates, locality, commands, grouping, connectors, thread scope, and CJK triggers", () => {
  // 1) Same-name collapse, slot addressing, retired suffix exclusion, unparseable filter, locality
  const multiCh = openChannel({
    memberPresence: {
      "channel-1:1": regMember("channel-1:1", "codex", { machineId: "macbook" }),
      "channel-1:2": regMember("channel-1:2", "codex", { machineId: "server" }),
      "channel-1:3": regMember("channel-1:3", "grok", { harness: "grok", machineId: "ws" }),
      "channel-1:4": regMember("channel-1:4", "Claude Code (VSCode)", { harness: "claude", status: "offline" }),
    },
  });
  assert.deepEqual(channelMentionCandidates(multiCh).map((c) => c.mention), ["codex", "grok"]);
  assert.equal(resolveEnd("@codex:", multiCh).candidates.some((c) => c.action === "create-instance"), false);
  assert.equal(resolveEnd("@codex:new:", multiCh).launchTargetsRequest, undefined);
  assert.deepEqual(mentionsOf(resolveEnd("@codex:2", multiCh)), ["codex:2"]);
  assert.ok(resolveEnd("@codex:2 /", multiCh).candidates.every((c) => c.mention?.startsWith("codex:2 /")));
  assert.equal(resolveEnd("@channel-1:2:2 /", multiCh).candidates.length, 0);

  // Locality only matches registration machineId, never hostname/alias
  assert.equal(channelMentionCandidates(multiCh, { hostId: "macbook" })[0].local, false);
  assert.equal(channelMentionCandidates(multiCh, { machineId: "macbook" })[0].local, true);
  const daemonOnline = {
    id: "agent:d2",
    userId: "u1",
    name: "d2",
    status: "online",
    connectedAt: "2026-05-07T00:01:00Z",
    lastSeenAt: "2026-05-07T00:01:00Z",
    machineId: "m:loc",
    hostId: "h",
    hostName: "Local Host",
    metadata: { kind: "daemon", machineId: "m:loc", hostId: "h", hostName: "Local Host" },
  };
  assert.equal(localMentionContextFromDaemon([daemonOnline], { hostId: "h", hostName: "Local Host" }), null);
  assert.equal(localMentionContextFromDaemon([daemonOnline], { machineId: "m:loc", hostId: "h" })?.hostName, "Local Host");
  assert.equal(localMentionContextFromDaemon([], { machineId: "m:loc" }), null);

  // 2) Connector error/recovery/cacheKey + multi-stage connector completion + parseAppMentions
  assert.match(connectorCompletionErrorMessage("github_api_403"), /GitHub did not return/u);
  assert.match(connectorCompletionErrorMessage("network error"), /Could not load GitHub/u);
  const recoveryCases = [
    ["App connection not found", "configure"],
    ["github_installation_missing", "configure"],
    ["Channel not found", null],
    ["github_api_403", "retry"],
  ];
  for (const [err, rec] of recoveryCases) {
    assert.equal(connectorCompletionRecovery(err), rec);
  }
  assert.notEqual(appCompletionCacheKey("s1", "c1", "github", "orgs"), appCompletionCacheKey("s1", "c2", "github", "orgs"));

  const connectors = [{
    id: "github",
    name: "GitHub",
    status: "available",
    actions: [{
      id: "subscribe",
      label: "Subscribe issue or PR",
      description: "Link issue or PR",
      completion: {
        trailingDelimiter: ":",
        arguments: {
          id: "org",
          label: "Org",
          source: "github-organizations",
          trailingDelimiter: "/",
          next: { id: "repo", label: "Repo", source: "github-repositories", trailingDelimiter: " " },
        },
      },
    }, { id: "Bad Action", label: "Broken" }],
  }];
  const space = { id: "space-1", members: [{ userId: "1", name: "Yiming Hu", handle: "old-h", email: "y@e.com" }] };
  const emptyCh = openChannel({ memberPresence: { "user:1": { kind: "user", status: "online", label: "Yiming Hu" } } });
  assert.deepEqual(completeEnd("@git", resolveEnd("@git", emptyCh, null, connectors).candidates[0]), { value: "@github:", cursor: 8 });
  const ghActs = resolveEnd("@github:", emptyCh, null, connectors, space);
  assert.equal(ghActs.stage, "app-action");
  assert.deepEqual(ghActs.candidates.map((c) => c.appActionId), ["subscribe"]);
  const orgs = resolveEnd("@github:subscribe:lam", emptyCh, null, connectors, space, {
    "space-1:channel-1:github:github-organizations:": [{ id: "l", value: "LambdaLabsHQ", label: "LambdaLabsHQ" }],
  });
  assert.deepEqual(completeEnd("@github:subscribe:lam", orgs.candidates[0]), { value: "@github:subscribe:LambdaLabsHQ/", cursor: 31 });
  const repos = resolveEnd("@github:subscribe:LambdaLabsHQ/xm", emptyCh, null, connectors, space, {
    "space-1:channel-1:github:github-repositories:lambdalabshq": [{ id: "r", value: "xmatrix", label: "xmatrix" }],
  });
  assert.equal(repos.dynamicRequest.parent, "LambdaLabsHQ");
  assert.deepEqual(mentionsOf(repos), ["github:subscribe:LambdaLabsHQ/xmatrix"]);
  assert.equal(parseAppMentions("@github:subscribe:octo/hello:#42", connectors)[0].actionId, "subscribe");

  // 3) In-conversation rest states + busy interrupt notice + retired :handoff:
  const restEntry = (ord, label, status, rest) => [`channel-1:${ord}`, {
    registration: FIXTURE_AGENT_REGISTRATION,
    kind: "agent",
    label,
    instances: [instRec({ id: `channel-1:${ord}`, channelInstanceId: String(ord), label: `${label}:${ord}`, status, ...(rest ? { rest } : {}) })],
  }];
  const restCh = openChannel({
    memberPresence: Object.fromEntries([
      restEntry(1, "codex", "offline", "sleeping"),
      restEntry(2, "cursor", "offline", "interrupted"),
      restEntry(3, "claude", "offline", "wake_failed"),
      restEntry(4, "gemini", "busy"),
    ]),
  });
  const instSec = groupedMentionCandidates(resolveEnd("@", restCh).candidates, { limitPerKind: 10 }).find((s) => s.kind === "instance");
  assert.deepEqual(mentionsOf(instSec), ["codex:1", "cursor:2", "gemini:4"]);
  assert.equal(instSec.candidates.find((c) => c.mention === "gemini:4")?.description, "Interrupts current turn");
  assert.deepEqual(mentionsOf(resolveEnd("@codex:1:handoff:@", restCh)), []);

  // 4) Model/effort/goal/ACP/config parameter completion + thread scope + interaction target cache
  const cmdCh = liveChan("codex", "idle", {
    model: "gpt-5.4",
    effort: "medium",
    models: [{
      id: "gpt-5.4",
      model: "gpt-5.4",
      displayName: "GPT-5.4",
      supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "high" }],
    }],
    capabilities: ["goal", "goal.set", "goal.clear", "goal.pause"],
    commands: [
      { token: "/model", label: "Model", mode: "typed", argumentSource: "agent-models" },
      { token: "/effort", label: "Effort", mode: "typed", argumentSource: "agent-efforts" },
      { token: "/goal", label: "Set goal", mode: "typed", freeform: true },
      { token: "/compact", label: "Compact", mode: "passthrough" },
    ],
    parameters: [{
      id: "serviceTier",
      label: "Service tier",
      description: "Speed",
      options: ["priority", "default"],
      choices: [{ value: "priority", label: "Fast", description: "1.5x" }, { value: "default" }],
      currentValue: "default",
      notice: "cooldown",
    }],
  });
  const codexAg = [{ id: "agent:codex", name: "codex", type: "codex", kind: "agent", status: "idle" }];
  assert.equal(resolveEnd("@codex:1 /model ", withAgents(cmdCh, codexAg)).stage, "agent-model");
  assert.equal(resolveEnd("@codex:1 /effort ", withAgents(cmdCh, codexAg)).stage, "agent-effort");
  assert.deepEqual(
    resolveEnd("@codex:1 /goal ", withAgents(cmdCh, codexAg)).candidates.map((c) => c.action),
    ["agent-goal-pause", "agent-goal-clear"],
  );
  assert.equal(resolveEnd("@codex:1 /config ", cmdCh).candidates[0].description, "default · cooldown · Speed");
  assert.equal(resolveEnd("@codex:1 /config serviceTier prio", cmdCh).candidates[0].mention, "codex:1 /config serviceTier priority");
  firstChannelInstance(cmdCh).parameters = [];
  assert.deepEqual(resolveEnd("@codex:1 /config serviceTier ", cmdCh).candidates, []);
  // Thread scope suppresses parent instances
  assert.deepEqual(mentionsOf(resolveEnd("@codex:", cmdCh, null, [], null, {}, "none")), []);
  assert.deepEqual(resolveEnd("@codex:1 /", cmdCh, null, [], null, {}, "none").candidates, []);

  // Interaction target cache stability across activity changes
  const w1 = channelInteractionTargets(liveChan("codex", "busy", { id: "i1", activity: "Reading" }));
  const w2 = channelInteractionTargets(liveChan("codex", "busy", { id: "i1", activity: "Writing" }));
  assert.equal(w1.registry, w2.registry);

  // 5) Grouping budgets + filtering + active mention/completion CJK & bold & newline contracts
  const mkCands = (kind, n) => Array.from({ length: n }, (_, i) => ({ id: `${kind}:${i}`, name: `${kind} ${i}`, kind, status: "online" }));
  const grouped = groupedMentionCandidates([...mkCands("service", 2), ...mkCands("agent", 8), ...mkCands("user", 2), ...mkCands("app", 1)], {
    openKinds: DEFAULT_OPEN_MENTION_KINDS,
    limitPerKind: DEFAULT_OPEN_MENTION_ROWS,
  });
  assert.deepEqual(grouped.map((s) => [s.kind, s.candidates.length, s.hiddenCount]), [["service", 0, 2], ["agent", 6, 2], ["user", 2, 0], ["app", 0, 1]]);
  assert.equal(filterMentionCandidates(mkCands("user", 8), "user", 5).length, 5);

  const ag = { id: "a1", name: "antigravity", kind: "agent", status: "online", mention: "antigravity" };
  for (const good of ["＠ant", "(@cod", "[@cod", "帮我看下@", "有时候，@", "**@ant", "（@ant"]) {
    assert.ok(findActiveMention(good, good.length), good);
  }
  for (const bad of ["user@example.com", "a.b@c", "foo_bar@", "scope/@pkg", "@@", "@codex:1\n/model", "**@ant**"]) {
    assert.equal(findActiveMention(bad, bad.length), null, bad);
  }
  assert.equal(completeMention("帮我看下@ant", 8, ag).value, "帮我看下 @antigravity ");
  assert.equal(completeMention("**@ant**", 6, ag).value, "**@antigravity **");
  assert.equal(completeMention("第一行 @antigravity\n\n第二行", 16, ag).value, "第一行 @antigravity \n\n第二行");

  // Seeded PBT: completeMention always advances cursor into bounds and closes active mention when space-terminated
  forAll(
    7701,
    25,
    (rng) => ({
      prefix: pick(rng, ["", "hi ", "看下", "（", "**"]),
      query: pick(rng, ["", "a", "ant", "anti"]),
      suffix: pick(rng, ["", " next", "\n\nline2"]),
    }),
    ({ prefix, query, suffix }) => {
      const draft = `${prefix}@${query}${suffix}`;
      const cursor = prefix.length + 1 + query.length;
      const out = completeMention(draft, cursor, ag);
      assert.ok(out.cursor >= 0 && out.cursor <= out.value.length);
      assert.equal(out.value.includes("@antigravity"), true);
    },
  );
});

test("auto-launch-completion resolves summon targets, field/condition ranking, offline/model constraints, and landed checks", () => {
  const regs = [{
    key: { ownerUserId: "owner", machineId: "mac", harness: "codex" },
    machineName: "Mac",
    models: ["test-model"],
    state: "enabled",
    routingReady: true,
    modelCatalog: [{ model: "test-model", efforts: [{ value: "high" }] }],
  }];
  const targets = {
    repos: [{ value: "owner/project" }, { value: "owner/lapis" }],
    workspaces: [{ canonicalCwd: "/work/my project", ownerUserId: "owner", machineId: "mac", hostName: "cursor" }],
  };

  assert.equal(completeLaunchFragment("@cod", { start: 0, tokenEnd: 4 }, { harness: "codex" }).value, "@codex ");
  assert.equal(summonAtCompletion("@auto repo:a/b and @auto harness:codex ", 39).text, "@auto harness:codex");
  assert.equal(summonAtCompletion("@auto repo:a/b look at this ", 28), undefined);
  assert.equal(summonAtCompletion("@auto repo:a/b repo:c/d ", 24), undefined);
  assert.equal(summonAtCompletion("@antigravity\n", 13), undefined);
  assert.equal(summonAtCompletion("@claude:1:handoff:@codex ", 25), undefined);
  for (const sp of [" ", "\t", "\u3000"]) {
    assert.equal(SINGLE_HORIZONTAL_SPACE_END_RE.test(`@codex${sp}`), true);
    assert.equal(SINGLE_HORIZONTAL_SPACE_END_RE.test(`@codex${sp}${sp}`), false);
  }

  // Machine names use registration machineName, never workspace hostName; repo and pwd mutually exclude
  const dirRow = autoLaunchCandidates(targets, {}, regs).find((c) => c.launchTags.pwd === "/work/my project");
  assert.equal(dirRow.launchTags.machine, "Mac");
  assert.doesNotMatch(dirRow.name, /cursor/u);
  assert.deepEqual(autoLaunchCandidates(targets, { repo: "owner/project" }, regs).filter((c) => c.launchTags.repo || c.launchTags.pwd), []);
  assert.deepEqual(autoLaunchCandidates(targets, { pwd: "/work/my project" }, regs).filter((c) => c.launchTags.repo || c.launchTags.pwd), []);
  assert.equal(summonStartCandidates(autoLaunchCandidates(targets, {}, [])).some((c) => c.name === "auto"), false);
  assert.deepEqual(summonStartCandidates(autoLaunchCandidates(targets, {}, regs)).map((c) => c.name), ["auto", "@codex"]);

  // Field search, quoted spans, grammar serialization, reuse sugar, offline unavailability
  const all = autoLaunchCandidates(targets, {}, regs);
  assert.ok(filterLaunchCandidates(all, 'pwd:"/work/my').some((c) => c.launchTags.pwd === "/work/my project"));
  assert.deepEqual(filterLaunchCandidates(all, "mode:persistent"), []);
  const qBody = '@auto pwd:"/work/my project" task';
  const qAct = findLaunchFieldCompletion(qBody, qBody.indexOf("my") + 2);
  assert.equal(qBody.slice(qAct.start, qAct.tokenEnd), 'pwd:"/work/my project"');
  assert.equal(findLaunchFieldCompletion("@codex Fix Lap", 14), null);
  assert.equal(findLaunchFieldCompletion("@codex \n\nmodel:gpt", 18), null);

  const built = formatAutoLaunchMention({ harness: "codex", pwd: "/work/my project", machine: "Mac", effort: "high" });
  assert.deepEqual(parseAutoLaunchMentions(`${built} go`)[0].tags, { harness: "codex", pwd: "/work/my project", machine: "Mac", effort: "high" });
  assert.deepEqual(launchFieldCandidates(autoLaunchCandidates(targets, { harness: "codex" }, regs), "reuse").map((r) => r.name), ["reuse:idle", "reuse:any"]);
  assert.equal(autoLaunchCandidates(targets, { harness: "codex", reuse: "idle" }, regs).some((r) => r.launchField === "reuse"), false);

  const offlineReg = { ...regs[0], machineName: "Laptop", live: { machine: { online: false }, running: [] } };
  assert.equal(autoLaunchCandidates(undefined, {}, [offlineReg]).find((c) => c.launchTags.machine === "Laptop").unavailable, "Offline");

  // Native models with opaque selectors + multi-segment condition-first & post-param ranking + CJK space prepending + landed suppression
  const sel = (m) => JSON.stringify(["deepseek", m]);
  const nativeReg = {
    key: { machineId: "m1", harness: "antigravity" },
    machineName: "Laptop",
    models: [],
    nativeModels: true,
    state: "enabled",
    routingReady: true,
    parameterModel: "gemini-4-neon-high",
    modelCatalog: [
      { model: sel("flash"), names: ["DeepSeek-V4.1-Flash"], efforts: [{ value: "high" }] },
      { model: "gemini-4-neon-high", names: ["Gemini 4 Neon (High)"], efforts: [{ value: "medium" }] },
    ],
    parameters: [{ id: "thought_level", label: "Thought", options: ["low", "high"] }],
  };
  const nativeAll = autoLaunchCandidates(targets, {}, [nativeReg]);
  assert.deepEqual(summonConditionCandidates(nativeAll, "neon-high").map((c) => c.name), ["@model:gemini-4-neon-high"]);
  assert.deepEqual(summonConditionCandidates(nativeAll, "thought").map((c) => c.name), ["@param.thought_level:low", "@param.thought_level:high"]);
  assert.equal(completeLaunchFragment("帮我看下@", { start: 4, tokenEnd: 5 }, { harness: "antigravity" }).value, "帮我看下 @antigravity ");
  assert.equal(completeLaunchFragment("@antigravity @Lap", { start: 13, tokenEnd: 17 }, { machine: "Laptop" }).value, "@antigravity @machine:Laptop ");

  const midEdit = "@antigravity m model:gemini-4-neon-high effort:high";
  assert.deepEqual([...trailingSummonFields(midEdit, "@antigravity m".length)], ["model", "effort"]);
  const landedLine = "查看问题 @antigravity ";
  const landedSum = summonAtCompletion(landedLine, landedLine.length);
  assert.equal(isSummonAlreadyLanded(landedLine.trimEnd(), landedLine, landedSum), true);
  assert.equal(isSummonAlreadyLanded("", landedLine, landedSum), false);
});

test("mention-invocation-state covers vendor faces, 4-word vocabulary sweep, handoff/reborn, segmenter, and instanceCallView", () => {
  const base = {
    launchId: "l1",
    sourceMessageId: "m1",
    channelId: "c1",
    targetName: "codex",
    launchKind: "agent_mention_spawn",
    sourceMention: "@codex:new:owner/repo",
    runId: "r1",
    instanceId: "i1",
    state: "connected",
    attempt: 0,
    retryable: false,
    createdAt: AT,
    updatedAt: AT,
    connectedAt: AT,
  };
  const step = (view, label) => view.steps.find((s) => s.label === label);

  assert.equal(agentFaceUrl(invocationVendorHarness({ sourceMention: "@grok machine:W" })), "/agent-vendors/grok.svg");
  assert.equal(agentFaceUrl(invocationVendorHarness({ sourceMention: "@auto harness:agent" })), "/agent-vendors/cursor.png");
  assert.equal(invocationVendorHarness({ sourceMention: "@auto review harness:codex" }), undefined);
  assert.deepEqual(addressedAgentFace({ name: "grok" }), { kind: "agent", name: "grok", harness: null, id: null });
  assert.equal(
    staticFace(launchFace({ ...base, sourceMention: "@auto", targetName: "Rev", targetHarness: "claude_code" })).imageUrl,
    "/agent-vendors/claude.svg",
  );

  const handoffRec = {
    schemaVersion: 1,
    kind: "handoff",
    sourceMessageId: "m1",
    sourceMessageVersion: 1,
    sourceMention: "@claude:3:handoff:@codex",
    sourceInstanceId: "c1:3",
    sourceRunId: "r-old",
    sourceName: "claude",
    sourceOrdinal: 3,
    targetInstanceId: "c1:4",
    runId: "r-new",
    channelId: "c1",
    targetName: "codex",
    createdAt: AT,
  };
  const faces = continuationFaces(handoffRec);
  assert.equal(faces.successor.harness, "codex");
  const rebornFaces = continuationFaces({ ...handoffRec, kind: "reborn", sourceMention: "@claude:3:reborn" });
  assert.deepEqual(rebornFaces.successor, rebornFaces.source);

  // Summon steps, failure diagnostics, stale evidence, startup duration, reborn states
  const queued = { ...base, state: "queued", connectedAt: undefined, commandDurableAt: AT };
  assert.equal(summonView({ ...queued, daemonOffline: true }).animate, false);
  assert.equal(summonView({ ...queued, daemonOffline: true, machineReconnecting: true }).animate, true);
  assert.equal(step(summonView({ ...base, firstReplyAt: AT, activity: { runStatus: "stopped", updatedAt: AT } }), "Reasoning started").state, "done");
  const opFailure = {
    code: "agent_run_binding_mismatch",
    stage: "relay.authenticate",
    originStage: "authority.request",
    diagnosticId: "diag_11111111-1111-4111-8111-111111111111",
    retryable: false,
    token: "SECRET",
  };
  const failView = summonView({
    ...base,
    activity: { runStatus: "exited", phase: "wrapper_startup_failed", operationFailure: opFailure },
  });
  assert.equal(failView.label, "Failed");
  assert.equal(operationFailureStageLabel("constructor"), "Runtime session");
  assert.equal(operationFailureDescription(opFailure).includes("SECRET"), false);
  assert.equal(
    invocationStartupDuration([
      { label: "Process started", at: "2026-12-10T06:26:06.000Z", state: "done" },
      { label: "Reasoning started", at: "2026-12-10T06:26:08.500Z", state: "done" },
    ]),
    "2.5s",
  );
  const rebFail = continuationView({ ...handoffRec, kind: "reborn", reborn: { state: "failed", errorCode: "reborn_spawn_failed" } }, false, "zh");
  assert.match(rebFail.detail, /^恢复原会话失败了。/u);
  assert.equal(splitMentionContinuations("@claude:3:handoff:@codex go", [handoffRec]).filter((p) => p.kind === "continuation").length, 1);
  assert.equal(splitMentionRejections("@rev:new check", [{ sourceMention: "@rev:new", targetRef: "rev" }]).filter((p) => p.kind === "rejection").length, 1);

  // 4-word vocabulary & tone invariant sweep over every phase in source
  const VOCAB = ["Starting", "Started", "Failed", "Stopped"];
  const TONE = { Starting: "active", Started: "success", Failed: "error", Stopped: "neutral" };
  const src = fs.readFileSync(path.join(__dirname, "mention-invocation-state.ts"), "utf8");
  const phases = [...new Set([...src.matchAll(/"((?:turn|run|wrapper|relay|runtime|channel)_[a-z_]+)"/g)].map((m) => m[1])), "runtime_ready", undefined];
  const seen = new Set();
  for (const phase of phases) {
    for (const runStatus of ["running", "completed", "exited", "failed", "stopped"]) {
      const v = summonView({ ...base, activity: { runStatus, phase, updatedAt: AT, observedAt: AT } });
      assert.ok(VOCAB.includes(v.label));
      assert.equal(v.tone, TONE[v.label]);
      if (v.animate) assert.equal(v.label, "Starting");
      seen.add(v.label);
    }
  }
  assert.deepEqual([...seen].sort(), [...VOCAB].sort());

  // Handoff parser + segmentMessageInteraction ordinal binding + reusedInstances + instanceCallView
  const hf = splitHandoffMentions("move @claude:1:handoff:@codex machine:Laptop model:gpt-5.4 now");
  assert.deepEqual(hf[1].tags, { machine: "Laptop", model: "gpt-5.4" });
  assert.equal(handoffView(undefined, { auto: true, fresh: true }).flowing, true);
  assert.equal(handoffView({ ...handoffRec, handoffFencedAt: AT }, { auto: false, fresh: false }).source.label, "Handed off");
  assert.equal(handoffSuccessorLaunch([base], "@codex:new:owner/repo"), base);

  const l2 = { ...base, launchId: "l2", instanceId: "ch:2", targetHarness: "antigravity", sourceMention: "@antigravity" };
  const l3 = { ...base, launchId: "l3", instanceId: "ch:3", targetHarness: "antigravity", sourceMention: "@antigravity" };
  const ordSegs = segmentMessageInteraction("@antigravity:2 machine:a 和 @antigravity:3 machine:b", { launches: [l2, l3] })
    .filter((s) => s.presentationRef === "launch.v1");
  assert.deepEqual(ordSegs.map((s) => [s.boundOrdinal, s.launch.launchId]), [[2, "l2"], [3, "l3"]]);

  const reused = {
    sourceMention: "@auto?",
    instanceId: "ch-1:1",
    agentName: "antigravity",
    harness: "antigravity",
    channelInstanceId: "1",
    mode: "live",
    at: AT,
  };
  const reusedSeg = segmentMessageInteraction("@auto? 检查", { reusedInstances: [reused] }).find((s) => s.presentationRef === "launch.v1");
  assert.deepEqual(reusedSeg?.reused, reused);

  const now = Date.parse(AT) + 45_000;
  const call = { name: "grok:1", busy: false, sent: true, failure: null, now };
  assert.equal(instanceCallView({ ...call, sent: false }).label, "Starting");
  assert.equal(instanceCallView({ ...call, busy: true }).label, "Queued");
  assert.equal(instanceCallView({ ...call, busy: true, execution: { startedAt: AT, updatedAt: AT, state: "running" } }).label, "Working");
  assert.equal(
    instanceCallView({
      ...call,
      execution: { startedAt: AT, updatedAt: AT, state: "completed", finalReply: { messageId: "r", committedAt: AT } },
    }).label,
    "Replied",
  );
  assert.equal(instanceCallView({ ...call, failure: "closed" }).label, "Failed");
});

test("mention-read-state, mention-directory, slash-complete, reference-complete, source offsets, and invocation query", async () => {
  // 1) mention-read-state: offline subjects, segmentation, ambiguity, interrupts, chip labels, read cursors, sameValue
  const candidates = [
    { id: "user:u-y", name: "Yiming Hu", handle: "yiming-hu", kind: "user", status: "online", face: { kind: "user", id: "u-y", name: "Yiming Hu" } },
    { id: "user:u-l", name: "Yiming", handle: "legend", kind: "user", status: "online" },
    { id: "p-codex", name: "codex", kind: "agent", status: "offline", mention: "codex" },
  ];
  const idx = buildMentionReadIndex(candidates);
  assert.deepEqual(
    splitMentionSegments("@yiming-hu 和 @codex的输出", idx).filter((s) => s.kind === "mention").map((s) => s.target.subjectId),
    ["user:u-y", "agent:p-codex"],
  );
  assert.equal(mentionChipLabel("@yiming-hu", "Yiming Hu", "yiming-hu"), "Yiming Hu");
  assert.equal(mentionChipLabel("@codex:3:reborn", "codex", "codex"), "codex:3:reborn");

  const offlineCh = openChannel({
    memberPresence: {
      "agent:claude": {
        registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        instances: [instRec({ id: "i-1", status: "offline", offlineReason: "machine_offline" })],
      },
    },
  });
  assert.equal(machineOfflineMentionSubjects(offlineCh).has("agent:i-1"), true);

  const busy = [{ id: "ch:1", agentName: "codex", channelInstanceId: "1" }];
  assert.equal(composerMentionSpans("@codex:1 pause", idx, undefined, busy)[0]?.interrupt, true);
  assert.equal(composerMentionSpans("@codex:1 /model gpt-5", idx, undefined, busy)[0]?.interrupt, undefined);
  assert.equal(composerMentionSpans("@all stop", idx, undefined, busy)[0]?.interrupt, true);
  assert.equal(composerMentionSpans("@auto repo:a/b pwd:/tmp", idx)[0]?.invalid, true);
  assert.equal(busyMentionInstances(liveChan("codex", "busy", { id: "ch:1", channelInstanceId: "1", label: "codex:1" })).length, 1);
  const intList = [{ instanceId: "ch:1", agentName: "codex", channelInstanceId: "1", at: AT }];
  assert.equal(mentionInterruptMatches("@codex:1", { subjectId: "agent:ch:1", kind: "agent" }, intList).length, 1);

  const target = { subjectId: "user:u-y", kind: "user", label: "Yiming Hu" };
  forAll(
    9102,
    20,
    (rng) => ({ msgSeq: int(rng, 1, 50), readSeq: int(rng, 0, 60) }),
    ({ msgSeq, readSeq }) => {
      const state = mentionReadResolution({ target, messageSequence: msgSeq, memberReadSequences: { "user:u-y": readSeq } }).state;
      assert.equal(state, readSeq >= msgSeq ? "read" : "unread");
    },
  );
  const chRead = { id: "c-1", memberReadSequences: { "user:u-y": 10 } };
  assert.equal(withMemberReadSequence(chRead, "user:u-y", 5), chRead);
  const readEvt = { channelId: "c-1", metadata: { subjectId: "user:u-y", readSequence: 12 } };
  assert.equal(applyMemberReadEvent([chRead], readEvt)[0].memberReadSequences["user:u-y"], 12);

  const written = withWrittenInvocationTargets(idx, "@claude check");
  const launched = withInvocationMentionTargets(idx, [{ instanceId: "written:claude", targetName: "claude", sourceMention: "@claude" }]);
  assert.equal(sameValue(written, launched), false);
  assert.equal(sameValue(idx, buildMentionReadIndex(candidates.map((c) => ({ ...c })))), true);

  // 2) mention-directory exact ordinal vs bare capability vs non-operational
  const dir = buildMentionDirectory(
    [
      { name: "antigravity", ordinal: 1, target: { subjectId: "ch:1", label: "antigravity" } },
      { name: "antigravity", ordinal: 2, target: { subjectId: "ch:2", label: "antigravity" } },
      { name: "Daniel", aliases: ["daniel"], target: { subjectId: "user:u1", label: "Daniel" } },
    ],
    (t) => t.subjectId,
  );
  const resDir = createMentionAddressResolver(dir);
  assert.equal(resDir({ name: "antigravity", ordinal: 2, isOperational: true }).target.subjectId, "ch:2");
  const bareCap = resDir({
    name: "antigravity",
    isOperational: true,
    isBareCapability: true,
    createBareCapabilityTarget: () => ({ subjectId: "w", label: "a" }),
  });
  assert.equal(bareCap.borrowReadCursor, false);
  assert.equal(resDir({ name: "daniel", isOperational: true }).kind, "unique_name");
  assert.equal(resDir({ name: "antigravity", ordinal: 2, isOperational: false }).kind, "plain_text");

  // 3) slash-complete: active parsing, fenced guard, retired command exclusion, handoff to mention-complete, waking status
  const slashCh = openChannel({
    memberPresence: {
      "agent:1": {
        registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "online",
        label: "claude-code",
        instances: [instRec({
          label: "claude-code",
          models: [{ id: "opus", model: "claude-opus-5", displayName: "Opus 5" }],
          model: "claude-opus-5",
          commands: [
            { token: "/model", label: "Switch model", mode: "typed", argumentSource: "agent-models" },
            { token: "/compact", label: "Compact", description: "Summarize", mode: "passthrough" },
          ],
        })],
      },
    },
  });
  assert.equal(findActiveSlashCommand("Notes\n/mod", 10)?.stage, "command");
  assert.equal(findActiveSlashCommand("```sh\n/mod", 10), null);
  assert.equal(findActiveSlashCommand("/goal ship it", 13), null);
  assert.deepEqual(channelSlashCommands(slashCh).map((c) => c.token), ["/compact"]);
  assert.deepEqual(filterSlashCommands(channelSlashCommands(slashCh), "summ").map((c) => c.token), ["/compact"]);
  assert.equal(completeSlashCommandToken("/moX", 3, "/model").value, "/model @");
  const composed = completeSlashCommandTarget("/model @cl", 10, "/model", "claude-code:1");
  assert.equal(composed.value, "@claude-code:1 /model ");
  assert.equal(resolveMentionCompletion(composed.value, composed.cursor, slashCh).stage, "agent-model");
  Object.assign(channelInstances(slashCh)[0], { status: "offline", rest: "waking" });
  assert.equal(presenceStatusLabel(resolveSlashCompletion("/compact @", 10, slashCh).targets[0]), "Starting");

  // 4) reference-complete: # channel, [[ page, #section, ranking, completion
  assert.deepEqual(findActiveReference("see #rel", 8), { kind: "channel", start: 4, end: 8, query: "rel" });
  assert.equal(findActiveReference("fixed in #3484")?.kind, undefined);
  assert.deepEqual(findActiveReference("[[Roadmap#go", 12), { kind: "page", start: 0, end: 12, query: "Roadmap", section: "go" });
  const refChannels = [
    { id: "11111111-1111-4111-8111-111111111111", spaceId: "s", name: "release-train", topic: "Ships", mode: "open" },
    { id: "22222222-2222-4222-8222-222222222222", spaceId: "s", name: "general", mode: "open" },
  ];
  assert.deepEqual(channelReferenceCandidates(refChannels, "", "s", refChannels[0].id).map((c) => c.label), ["general", "release-train"]);
  const pA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const pB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const refPages = [
    { pageId: pA, parentPageId: null, title: "Roadmap", updatedAt: "2026-01-01T00:00:00Z" },
    { pageId: pB, parentPageId: pA, title: "Release roadmap", updatedAt: "2026-02-01T00:00:00Z" },
  ];
  assert.deepEqual(pageReferenceCandidates(refPages, "road").map((p) => p.label), ["Release roadmap", "Roadmap"]);
  assert.equal(pageReferenceCandidates(refPages, "roadmap")[0].label, "Roadmap");
  const secs = sectionReferenceCandidates(refPages[0], [{ id: "", title: "", depth: 0 }, { id: "goals", title: "Goals", depth: 2 }], "");
  assert.equal(referenceInsertion(secs[1], "Roadmap").token, "page:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa#goals");
  assert.equal(completeReference("see [[Road]] now", findActiveReference("see [[Road]] now", 10), "[[Roadmap]]").value, "see [[Roadmap]] now");

  // 5) mention-source-offsets + chunk-safe entity SSR rendering
  const bodySrc = "Intro\r\n\r\nMiddle @codex repo:a/b\r\n\r\n@antigravity:1 machine:dev";
  const split = splitStreamingMarkdownBlocks(bodySrc);
  const tailMap = mentionSourceAbsoluteOffsets(bodySrc, { start: 0, end: split.activeTail.length }, split.activeTail, split.stableOffset);
  assert.equal(tailMap.get(0), bodySrc.indexOf("@antigravity:1"));
  assert.equal(commentPassageAttribute({ start: { offset: 0 }, end: { offset: 5 } }, 10)["data-comment-passage"], "10:15");
  const renderChunk = (body, s = 0, e = body.length, receipts = {}) => {
    const scope = buildMentionReadMessageScope({ displayBody: body, ...receipts });
    const doc = markdownToPageJson(body.slice(s, e), { includeSourceSpans: true });
    return renderToStaticMarkup(
      React.createElement(
        MentionReadMessageScopeProvider,
        { scope },
        React.createElement(MarkdownSourceBaseOffsetProvider, { offset: s }, renderPageHastToReact(pageJsonToHast(doc))),
      ),
    );
  };
  assert.doesNotMatch(renderChunk("@clau&#100;e"), /app-mention-chip/u);
  const mixed = "😀 @clau&#100;e\n\n&amp; @claude review";
  const validHtml = renderChunk(mixed, "😀 @clau&#100;e\n\n".length, mixed.length, {
    reusedInstances: [{ sourceMention: "@claude", instanceId: "ch:1", agentName: "claude", channelInstanceId: "1", mode: "live" }],
  });
  assert.match(validHtml, /data-reused-instance="ch:1"/u);

  // 6) mention-invocation-query: visibility filtering, pagination, batching, abort, and scope guards
  const msgs = [
    { id: "m0", body: "＠Alpha:1:ReBoRn go", sentAt: "2026-09-13" },
    { id: "m1", body: "Continue", senderKind: "user", sentAt: "2026-09-13" },
    { id: "m2", body: "Waiting for CI", senderKind: "agent", sentAt: "2026-09-13" },
    { id: "m3", body: "@grok:3:stop done", senderKind: "agent", sentAt: "2026-09-13" },
  ];
  assert.deepEqual(invocationSourceMessages(msgs).map((m) => m.id), ["m0", "m1", "m3"]);
  assert.deepEqual(invocationSourceMessages(msgs, ["m2"]), []);

  const item = (id, sourceMessageId = "message") => ({ launchId: id, channelId: "channel", sourceMessageId });
  const reqPage = (fetchPage) => loadInvocationPages({ channelId: "channel", sourceMessageIds: ["message"], signal: new AbortController().signal, fetchPage });
  const paged = await reqPage(async ({ cursor }) =>
    cursor === null
      ? { launches: Array.from({ length: 100 }, (_, i) => item(`a${i}`)), nextCursor: "p2" }
      : { launches: [item("a100")], rejections: [{ invocationId: "r1", channelId: "channel", sourceMessageId: "message" }], nextCursor: null },
  );
  assert.deepEqual([paged.launches.length, paged.rejections.length], [101, 1]);
  await assert.rejects(reqPage(async () => ({ launches: [{ ...item("a"), channelId: "foreign" }] })), /scope/);
  await assert.rejects(reqPage(async () => ({ launches: [item("a")], nextCursor: "dup" })), /scope|ordering/);

  const ctrl = new AbortController();
  ctrl.abort(new Error("changed"));
  await assert.rejects(
    loadInvocationPages({ channelId: "channel", sourceMessageIds: ["message"], signal: ctrl.signal, fetchPage: async () => ({ launches: [] }) }),
    /changed/,
  );
});
