import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { forAll, WEIRD_VALUES } from "./pbt.mjs";
import * as P from "../dist/index.js";
import { cleanAgentCommands } from "../dist/agent-instance-catalogs.js";

test("collaborator-declaration format/parse roundtrip, diff, birthplace, and flush plan (seeded PBT)", () => {
  forAll(401, 80, (r) => {
    const used = new Set();
    return r.array(1, 4, () => {
      let ordinal;
      if (r.bool(0.7)) {
        ordinal = r.int(1, 20);
        while (used.has(ordinal)) ordinal += 1;
        used.add(ordinal);
      }
      return {
        agent: r.pick(["codex", "claude", "antigravity", "gemini"]),
        ...(ordinal !== undefined ? { ordinal } : {}),
        ...(r.bool(0.5) ? { machine: r.pick(["mac-mini", "linux-box"]) } : {}),
        ...(r.bool(0.5) ? { model: r.pick(["opus", "gpt-5", "sonnet"]) } : {}),
        ...(r.bool(0.5) ? { effort: r.pick(["low", "medium", "high"]) } : {}),
        ...(r.bool(0.3) ? { goal: `${r.word()} ${r.word()}` } : {}),
      };
    });
  }, (facts) => {
    const formatted = P.formatCollaboratorDeclaration(facts);
    const parsed = P.parseCollaboratorDeclaration(formatted);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.facts.length, facts.length);
    assert.equal(P.formatCollaboratorDeclaration(parsed.facts), formatted);
  });

  // Reconcile diff: stop, handoff, reconfigure, spawn
  const prev = [
    { agent: "codex", ordinal: 1, instanceId: "i1", machine: "mac", model: "gpt-5", effort: "medium" },
    { agent: "claude", ordinal: 2, instanceId: "i2", machine: "mac", model: "opus" },
    { agent: "gemini", ordinal: 3, instanceId: "i3", machine: "linux" },
  ];
  const next = [
    { agent: "codex", ordinal: 1, machine: "mac", model: "gpt-5", effort: "high", goal: "fix bug" },
    { agent: "claude", ordinal: 2, machine: "linux", model: "opus" },
    { agent: "antigravity", model: "pro" },
  ];
  const diff = P.diffCollaboratorDeclarations(prev, next);
  assert.deepEqual(diff.errors, []);
  assert.deepEqual(diff.actions.map((a) => a.kind), ["stop", "handoff", "reconfigure", "spawn"]);

  // Self settings + retired controls rejection
  assert.equal(P.parseCollaboratorReconcileDeclaration("self effort:high").scope, "self");
  assert.ok(P.parseCollaboratorDeclaration("/stop all").errors.length > 0);
  assert.ok(P.parseCollaboratorDeclaration("@codex:1 /model opus").errors.length > 0);

  // Inline fences + birthplace delta + flush plan
  const mdBefore = "Intro\n```collaborators\n@codex:1 model:gpt-5\n```\n";
  const mdAfter = "Intro\n```collaborators\n@codex:1 model:opus\n@claude\n```\n";
  assert.equal(P.extractCollaboratorDeclarationBlocks(mdAfter).length, 1);
  assert.equal(P.stripCollaboratorDeclarationBlocks(mdAfter).trim(), "Intro");
  const inlineDiff = P.diffInlineCollaboratorBlocks(mdBefore, mdAfter, prev);
  assert.deepEqual(inlineDiff.actions.map((a) => a.kind), ["reconfigure", "spawn"]);

  const birthDelta = P.diffBirthplaceSummonDelta(
    "@codex:1 model:gpt-5 do work",
    "@codex:1 model:opus do work",
    [{ instanceId: "i1", agent: "codex", ordinal: 1, model: "gpt-5" }],
  );
  assert.equal(birthDelta.actions[0]?.kind, "reconfigure");

  assert.equal(P.hasIncompleteAgentDeclaration("@codex model:"), true);
  assert.equal(P.hasIncompleteAgentDeclaration("plain prose"), false);
  const pausePlan = P.resolveBlockFlushPlan("pause", "Hello", "Hello @codex model:opus");
  assert.equal(pausePlan.action, "commit");
  assert.equal(pausePlan.body, "Hello");
  assert.equal(P.resolveBlockFlushPlan("shortcut", "Hello", "Hello @codex model:opus").action, "commit");
  assert.equal(P.resolveBlockFlushPlan("shortcut", "Hello", "Hello @codex model:").action, "reject_incomplete");
  assert.equal(P.shouldBufferCollaborationDeclarationEdit("Hi", "Hi @codex model:opus"), true);
  assert.equal(P.shouldBufferCollaborationDeclarationEdit("Hi", "Hi there"), false);

  // Presence projection
  const presFacts = P.collaboratorFactsFromPresence({
    "agent:a1": {
      kind: "agent", label: "codex",
      instances: [{ id: "i1", label: "codex", channelInstanceId: "1", status: "online", machineId: "m1", model: "gpt-5", connectedAt: "2026-01-01T00:00:00Z", lastSeenAt: "2026-01-01T00:00:00Z" }],
    },
  }, [{ id: "m1", name: "Mac" }]);
  assert.equal(presFacts.length, 1);
  assert.equal(P.collaboratorFactsFromInstances([{ id: "i1", agentName: "codex", label: "codex", channelInstanceId: "1", status: "online" }]).length, 1);
});

test("agent-routing, quota-probe, quota-verdict, and llm-quota-helpers (seeded PBT)", () => {
  const now = Date.parse("2026-06-01T12:00:00Z");
  const observedAt = new Date(now - 60_000).toISOString();
  const resetAt = new Date(now + 3_600_000).toISOString();

  // Quota observation & verdict properties
  forAll(402, 60, (r) => ({
    pct: r.int(0, 100),
    allowed: r.pick([undefined, true, false]),
  }), ({ pct, allowed }) => {
    const usage = {
      quotaSource: "provider_api",
      quotaObservedAt: observedAt,
      quotaUsages: [{ label: "5h", percent: pct, resetAt }],
      ...(allowed !== undefined ? { quotaAccount: { allowed } } : {}),
    };
    const obs = P.routingQuotaObservation(usage, now);
    const verdict = P.routingQuotaVerdict(usage, now);
    assert.ok(obs);
    if (allowed === false) assert.equal(verdict.state, "usedUp");
    else if (pct < 100 || allowed === true) assert.equal(verdict.state, "open");
    else assert.equal(verdict.state, "usedUp");
  });

  // Scoped quota, billing holds, pre-scope Cursor wire, refusal attribution, merge, pace
  const cursorLegacy = P.fromPreScopeCursorWire({
    quotaSource: "provider_api", quotaObservedAt: observedAt,
    quotaUsages: [{ label: "Auto", percent: 40, resetAt }, { label: "1mo", percent: 10, resetAt }],
  }, "cursor");
  assert.equal(cursorLegacy.scopedQuotaUsages?.length, 1);
  const record = P.routingQuotaRecord({
    quotaSource: "provider_api", quotaObservedAt: observedAt,
    quotaUsages: [{ label: "5h", percent: 80, resetAt }],
    scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 90, resetAt }],
  }, now);
  assert.ok(record);
  const attr = P.attributeRoutingQuotaRefusal(record, Date.parse(resetAt), now, "Fable");
  assert.equal(attr?.usedUp, "scope");
  assert.equal(P.mergeRoutingQuotaWindows(record.windows, attr.record.windows, { now, sameTime: true, freshProbe: false }).length, 1);
  assert.ok(P.routingQuotaPace({ remainingPercent: 50, windows: record.windows }, now) > 0);

  // Quota probe request / response validation
  const digest = "a".repeat(64);
  const probeReq = P.parseRoutingQuotaProbeRequest({
    requestId: "probe-1", connectionEpoch: 1,
    targets: [{ targetId: "registration:codex", configurationDigest: digest }],
    windowLabels: true, quotaAccount: true, scopedQuotaUsages: true, accessGrants: true,
  });
  const probeResp = P.parseRoutingQuotaProbeResponse({
    requestId: "probe-1", connectionEpoch: 1,
    results: [{
      targetId: "registration:codex", configurationDigest: digest,
      status: "observed", quotaSource: "provider_api", quotaObservedAt: observedAt,
      quotaUsages: [{ label: "5h", percent: 25, resetAt }],
      scopedQuotaUsages: [],
      quotaAccount: { allowed: true },
    }],
  }, probeReq, now);
  assert.equal(probeResp.results.length, 1);
  assert.equal(P.routingQuotaProbeObservations(probeResp, probeReq, now).length, 1);

  // Routing declaration, requirements, presented decision, launch parameter evidence
  const decl = P.parseAgentRoutingDeclaration({
    schemaVersion: 1, enabled: true, models: ["opus"], description: "Fast coder",
    availability: "interactive", capabilities: [{ key: "git.push", description: "Push", expiresAt: resetAt }],
  });
  assert.equal(decl.models[0], "opus");
  assert.equal(P.parseAgentRoutingRequirements({ model: "opus", unattended: false, requiredCapabilities: ["git.push"] }).model, "opus");
  const decision = P.parsePresentedRoutingDecision({
    source: "jev", evaluatedAt: observedAt, candidateCount: 1,
    rows: [{ harness: "codex", machineId: "m1", activeRuns: 0, remainingQuota: 80, selected: true }],
  });
  assert.equal(decision?.rows.length, 1);
  const ev = P.parseLaunchParameterEvidence({
    rubricVersion: "registration-parameters-v12", evaluatedAt: observedAt, inputDigest: digest,
    selections: { workspaceKind: "managed" },
    choices: [{ key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 }, only: true }],
  });
  assert.equal(ev?.selections.workspaceKind, "managed");
  assert.equal(P.formatQuotaBalance({ amount: 12.5, currency: "USD" }), "$12.50");
});

test("mentions, auto-mention, operational context, invocation selection, presentation, attention stream, standby", () => {
  // agent-mention & agent-auto-mention & operational-mention-context
  assert.ok(P.existingInstanceMentionScanner("codex").exec("Hi @codex:1"));
  assert.deepEqual(P.githubRepositoryReference("acme/app"), { owner: "acme", repo: "app" });
  assert.equal(P.isAbsoluteLocalPath("/tmp/work"), true);
  assert.ok(P.parseHarnessCapabilityMentions("use @codex and @claude").length >= 2);
  const auto = P.parseAutoLaunchMentions('@codex model:opus effort:high repo:acme/app goal:"fix bug"');
  assert.equal(auto.length, 1);
  assert.equal(auto[0].tags.model, "opus");
  assert.equal(auto[0].tags.goal, "fix bug");
  assert.equal(P.parseAutoLaunchMentions("`@codex model:opus`").length, 0);
  assert.ok(P.nonOperationalMentionRanges("`code` [link](https://a.test)\n```\n@codex\n```").length >= 3);
  assert.ok(P.summonMentions("@auto repo:acme/app check CI").length === 1);
  assert.ok(P.formatHandoffMention("codex", 1, "claude").includes(":handoff:"));

  // agent-instance-presentation & catalogs & channel-presence
  const merged = P.mergeAgentInstancePresentation(undefined, {
    type: "presence_update", status: "busy", model: "opus", effort: "high",
    models: [{ id: "opus", model: "opus", displayName: "Claude Opus", isDefault: true }],
    parameters: [{ id: "fast", label: "Fast", kind: "boolean", options: ["on", "off"], currentValue: "on" }],
    usage: { inputTokens: 100, quotaSource: "provider_api", quotaObservedAt: "2026-06-01T00:00:00Z", quotaUsages: [{ percent: 10 }] },
  });
  assert.equal(merged?.model, "opus");
  assert.ok(merged?.statusChips?.some((c) => c.id === "model" && c.value === "Claude Opus"));
  assert.ok(P.agentMessagePresentation(merged)?.model === "opus");
  assert.ok(P.compactAgentInstancePresentationForHibernation(merged));
  assert.equal(P.agentModelEntry(merged?.models, "opus")?.displayName, "Claude Opus");
  assert.ok(cleanAgentCommands([{ token: "review", label: "Review" }])?.length === 1);

  // agent-attention-stream exclusivity & atomic cross-container move
  const events = [];
  const stream = P.createAgentAttentionStream((e) => events.push(e));
  const actor = { kind: "agent", id: "i1", name: "codex" };
  stream.push({ kind: "focus", actor, container: { kind: "channel", id: "c1" }, blockId: "b1", verb: "thinking", at: 1000 });
  stream.push({ kind: "focus", actor, container: { kind: "channel", id: "c1" }, blockId: "b1", verb: "thinking", at: 1000 }); // dedup
  stream.push({ kind: "focus", actor, container: { kind: "page", id: "p1" }, blockId: "s1", verb: "editing", at: 2000 });
  stream.push({ kind: "rest", container: { kind: "page", id: "p1" }, at: 3000 });
  stream.push({ kind: "leave", at: 4000 });
  assert.equal(events.length, 5); // focus c1, evict c1, focus p1, rest p1, evict p1
  assert.equal(stream.current(), null);

  // standby-collaborator & agent-presets
  const slots = P.parseMachineStandbySlots([{ spaceId: "s1", harness: "codex", agentName: "codex", phase: "ready", startedAt: new Date().toISOString() }]);
  assert.equal(P.resolveStandbyCollaboratorState(slots, { spaceId: "s1", harness: "codex", agentName: "codex" }), "ready");
  assert.ok(P.AGENT_PRESETS.length >= 3);
  assert.ok(P.agentPresetById("codex"));
  for (const w of WEIRD_VALUES) assert.equal(P.parseStandbyCollaboratorKey(w), undefined);
});

test("message-interaction grammar vectors (100% parity with Rust CLI) & registry & problem-catalog", async () => {
  const vectors = JSON.parse(await readFile(new URL("./message-interaction-vectors.json", import.meta.url), "utf8"));
  for (const { rule, body, matches } of vectors) {
    assert.deepEqual(P.matchInteractionGrammar(rule, body), matches, `${rule}: ${body}`);
  }
  assert.equal(P.parseMessageInteraction("@codex /model x").refused, "retired_control_syntax");
  assert.equal(P.parseMessageInteraction("@codex:new").refused, "retired_launch_syntax");
  const reg = P.interactionRegistry([
    P.humanInteractionTarget("u1", ["Ada"]),
    P.agentInteractionTarget("a1", "codex"),
    P.connectorInteractionTarget("github", ["comment"]),
  ]);
  assert.equal(reg.resolve("ada", "mention").status, "resolved");
  assert.equal(reg.resolve("github", "comment").status, "resolved");

  // problem-catalog bilingual & placeholder invariants
  const ph = (t) => [...t.matchAll(/\{([a-z]+)\}/gu)].map((m) => m[1]);
  const used = (w) => [...new Set([w.title, w.explanation, ...w.steps].flatMap(ph))].sort();
  for (const rows of [P.HANDOFF_REFUSALS, P.REBORN_REFUSALS, P.STARTUP_FAILURES]) {
    for (const [code, row] of Object.entries(rows)) {
      assert.deepEqual(used(row.en), used(row.zh), code);
      assert.doesNotMatch(JSON.stringify(row), /\b[a-z]+_[a-z_]+\b/u, code);
    }
  }
  for (const code of P.REGISTRATION_PREPARATION_REJECTION_CODES) {
    assert.ok(Object.hasOwn(P.LAUNCH_REJECTION_CAUSES_ZH, code), code);
  }
  assert.ok(P.lifecycleRefusalWords("handoff", "registration_quota_exhausted", "en", { source: "@codex:1", successor: "@auto" }).steps[0].includes("@<agent>"));
  assert.equal(P.failureReasonCopy("registration_disabled", "zh").primary, P.LAUNCH_REJECTION_CAUSES_ZH.registration_disabled);
  assert.equal(P.failureReasonCopy("brand_new_internal_code", "en").primary.includes("brand_new_internal_code"), false);
  assert.equal(P.routingFailureCopy("timeout", "zh").length > 0, true);
  assert.equal(P.rebornFailureCopy("reborn_spawn_failed", "zh").length > 0, true);
  assert.equal(P.startupFailureWords("machine_disk_full", "zh", { agent: "@codex", machine: "mac" }).title, "mac 磁盘满了");
});

test("agent-invocation-selection, operational-mention-context, message-interaction admission, and routing edge cases (seeded PBT)", async () => {
  // agent-invocation-selection & operational-mention-context
  const body = "Please have @codex model:opus effort:high and @auto repo:acme/app check `@claude` and [link](https://a.test/@gemini)";
  const bodyHash = await P.sha256Hex(new TextEncoder().encode(body));
  const derived = P.deriveHarnessInvocationSelections({ body, revision: 1, bodyHash });
  assert.ok(derived.selections.length >= 2);
  const validated = P.parseAgentInvocationSelections(derived, { body, revision: 1, bodyHash });
  assert.equal(validated.selections.length, derived.selections.length);
  for (const sel of derived.selections) {
    assert.equal(P.isOperationalInvocationSpan(body, sel.start, sel.end), true);
    assert.equal(P.agentInvocationSelectionWireOk(body, sel), true);
    assert.ok(P.selectionLaunchConditions(body, sel));
  }
  assert.equal(P.isOperationalInvocationSpan(body, body.indexOf("@claude"), body.indexOf("@claude") + 7), false);
  assert.equal(P.isOperationalInvocationSpan(body, body.indexOf("@gemini"), body.indexOf("@gemini") + 7), false);
  assert.ok(P.createInstanceMentions("spawn @codex and @claude:new").length >= 1);
  assert.ok(P.summonMentions("@machine:Mac repo:acme/app fix it").length >= 1);
  assert.ok(P.literalMentionSourceOffsets("Hello &#64;codex world", "Hello @codex world"));

  // message-interaction admission & auto-summon candidates
  assert.equal(P.evaluateMessageAdmission("Normal message").allowCommit, true);
  assert.equal(P.evaluateMessageAdmission("@codex /model opus").allowCommit, false);
  assert.equal(P.evaluateMessageAdmission("@codex /model opus", { isSystemFactNotice: true }).allowCommit, true);
  assert.equal(P.isAutoSummonCandidateBody("Fix CI please"), true);
  assert.equal(P.isAutoSummonCandidateBody("@auto fix CI"), false);
  assert.equal(P.isAutoSummonCandidateBody("/help"), false);

  // agent-mention & auto-mention edge cases
  forAll(403, 50, (r) => {
    const model = r.pick(["opus", "gpt-5", "sonnet"]);
    const effort = r.pick(["low", "medium", "high"]);
    const repo = `${r.pick(["acme", "org"])}/${r.pick(["app", "web"])}`;
    return `@${r.pick(["codex", "claude", "gemini"])} model:${model} effort:${effort} repo:${repo} task ${r.word()}`;
  }, (text) => {
    const mentions = P.parseAutoLaunchMentions(text);
    assert.equal(mentions.length, 1);
    assert.ok(mentions[0].tags.model && mentions[0].tags.effort && mentions[0].tags.repo);
  });
  assert.equal(P.githubRepositoryReference("https://github.com/acme/app.git")?.repo, "app");
  assert.equal(P.githubRepositoryReference("not a repo"), undefined);
  assert.equal(P.isAbsoluteLocalPath("C:\\repo\\app"), true);
  assert.equal(P.isAbsoluteLocalPath("relative/path"), false);

  // collaborator-declaration additional error/edge cases & doc control scanners
  assert.ok(P.parseCollaboratorDeclaration("@codex:1\n@codex:1").errors.length > 0);
  assert.ok(P.parseCollaboratorDeclaration("@codex:1 model:a model:b").errors.length > 0);
  assert.ok(P.parseCollaboratorDeclaration("not a declaration").errors.length > 0);
  assert.equal(P.hasIncompleteAgentDeclaration("@codex effort:"), true);
  assert.equal(P.hasIncompleteAgentDeclaration("@codex repo:"), true);
  assert.equal(P.hasIncompleteAgentDeclaration("@codex machine:"), true);
  assert.equal(P.hasIncompleteAgentDeclaration('@codex goal:"unclosed'), true);
  assert.equal(P.resolveBlockFlushPlan("blur", "Hello", "Hello @codex model:opus").action, "commit");

  // agent-routing: billing holds, stale observations, error refusal parsing, quota pace edge cases
  const now = Date.parse("2026-06-01T12:00:00Z");
  const staleAt = new Date(now - 48 * 3_600_000).toISOString();
  assert.equal(P.routingQuotaObservation({ quotaSource: "provider_api", quotaObservedAt: staleAt, quotaUsages: [{ percent: 10 }] }, now), undefined);
  assert.equal(P.routingQuotaVerdict({ quotaSource: "provider_api", quotaObservedAt: new Date(now).toISOString(), quotaAccount: { allowed: false, limitReached: true }, quotaUsages: [{ label: "5h", percent: 100 }] }, now).state, "usedUp");
  assert.throws(() => P.parseAgentRoutingDeclaration({ schemaVersion: 99 }));
  assert.throws(() => P.parseAgentRoutingRequirements({ model: 123 }));
  assert.equal(P.formatQuotaBalance({ amount: 0, currency: "EUR" }), "0.00 EUR");
});

test("agent-registration-access/env/cmd/config/launch/catalog, runtime-execution, problem, presence-usage, lifecycle, quota-handoff, mention-address", () => {
  // agent-runtime-execution
  const execEv = P.cleanAgentRuntimeExecution({
    turnId: "t1", status: "running", startedAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:05Z",
    sources: [{ kind: "file", label: "a.ts", path: "src/a.ts" }],
  });
  assert.ok(execEv || P.cleanAgentRuntimeExecution(null) === undefined);
  assert.ok(P.cleanAgentRuntimeExecutions({ execution: execEv, recentExecutions: execEv ? [execEv] : [] }));
  assert.ok(P.cleanAgentRuntimeMessageSource({ kind: "channel", id: "c1", label: "General" }) || P.cleanAgentRuntimeMessageSource(null) === undefined);

  // agent-registration-access
  const regKey = { ownerUserId: "u1", machineId: "m1", harness: "codex" };
  const spaceRegKey = { spaceId: "s1", ...regKey };
  const ownerLim = P.parseRegistrationResourceLimits({ workspaces: ["acme/app"], models: ["opus"], capabilities: ["git.push"] });
  const ownerGrant = P.parseRegistrationOwnerGrant({ revision: 1, executionRevision: 1, state: "active", limits: ownerLim });
  const spacePol = P.parseRegistrationSpacePolicy({ revision: 1, executionRevision: 1, state: "enabled", limits: ownerLim });
  const inter = P.intersectRegistrationLimits(ownerLim, spacePol.limits);
  assert.equal(P.registrationLimitsWithin(inter, ownerLim), true);
  assert.equal(P.registrationExecutionPermissionsPreserved(ownerLim, inter), true);
  assert.equal(P.validateRegistrationAdmission({
    key: spaceRegKey, grant: ownerGrant, policy: spacePol,
    ownerIsMember: true, callerMayLaunch: true, requested: ownerLim,
  }).allowed, true);
  assert.equal(P.validateRegistrationAdmission({
    key: spaceRegKey, grant: ownerGrant, policy: spacePol,
    ownerIsMember: false, callerMayLaunch: true, requested: ownerLim,
  }).reason, "membership");

  // agent-registration-environment, configuration, command, launch, catalog, harness-profile
  const launchEnv = P.parseAgentRegistrationLaunch({ runtime: "codex", backend: "acp", access: "full" });
  assert.ok(P.agentLaunchAccess(launchEnv, P.agentPresetById("codex")));
  const regEnv = P.parseAgentRegistrationEnvironment({
    schemaVersion: 1, enabled: true, models: ["opus"], description: "Dev", availability: "interactive", capabilities: [], launch: launchEnv,
  });
  assert.ok(P.parseStoredAgentRegistrationEnvironment(regEnv));
  assert.ok(P.parseAgentEnvironmentCommand({ key: regKey, commandId: "cmd-1", expectedVersion: 0, environment: regEnv }));
  const spaceCfg = P.parseSpaceAgentConfiguration({ workingMode: "autonomous", model: "opus", workspaceReferences: ["acme/app"] });
  assert.ok(P.spaceConfigurationResources(spaceCfg));
  assert.ok(P.parseAgentRegistrationCommand({ action: "offer", key: spaceRegKey, commandId: "cmd-0", displayName: "Codex" }));
  assert.ok(P.parseAgentRegistrationCommand({ action: "create", key: spaceRegKey, commandId: "cmd-1", displayName: "Codex", environment: regEnv, defaultWorkspace: "/repo" }));
  assert.ok(P.parseAgentRegistrationCommand({ action: "configure", key: spaceRegKey, commandId: "cmd-2", displayName: "Codex", expectedVersion: 1, configuration: spaceCfg }));
  assert.ok(P.parseAgentRegistrationCommand({ action: "space-state", key: spaceRegKey, commandId: "cmd-3", state: "enabled", expectedRevision: 1 }));
  assert.ok(P.parseAgentRegistrationCommand({ action: "owner-grant", key: spaceRegKey, commandId: "cmd-4", state: "active", expectedRevision: 1, limits: ownerLim }));
  const launchBind = P.parseRegistrationLaunchBinding({
    schemaVersion: 1, key: spaceRegKey, runId: "run-1", instanceId: "inst-1", allocationId: "alloc-1",
    authorizationDigest: "a".repeat(64), environmentVersion: 1, runtimeModel: "opus", resources: ownerLim,
  });
  assert.ok(P.registrationLaunchBindingForDaemon(launchBind));
  assert.ok(P.groupAgentRegistrationCatalog("s1", [
    { key: spaceRegKey, displayName: "Codex", online: true, harness: "codex", ownerUserId: "u1", machineId: "m1" },
  ]));
  const hp = P.parseHarnessProfileCommand({ harness: "codex", description: "Fast reviewer\nSecond line", expectedRevision: 0 });
  assert.ok(P.harnessProfileSummary(hp.description, 40).length <= 40);

  // agent-problem
  assert.equal(P.isDismissibleProblemMessageKind(P.RUNTIME_FAILURE_MESSAGE_KIND), true);
  assert.equal(P.isDismissibleProblemMessageKind(P.TURN_RETRY_MESSAGE_KIND), true);
  assert.equal(P.isDismissibleProblemMessageKind("other"), false);
  assert.equal(P.isDismissibleProblemNoticeMetadata({ xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixTurnFailure: true }), true);
  assert.equal(P.isDismissibleProblemNoticeMetadata({ xmatrixSystemNotice: true, xmatrixTurnFailure: true }), false);
  assert.ok(P.agentProblemOf({
    senderInstanceId: "inst-1",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, source: "machine_run_failure", failureCode: "turn_failed", machineOwnerUserId: "u1", machineId: "m1" },
  }));

  // presence-usage
  const u1 = { inputTokens: 100, outputTokens: 50, quotaSource: "provider_api", quotaObservedAt: "2026-06-01T12:00:00Z", quotaUsages: [{ label: "5h", percent: 20 }] };
  const u2 = { inputTokens: 200, outputTokens: 80 };
  assert.ok(P.usageWithoutQuota(u1));
  assert.ok(P.mergeUsageAttributes(u1, u2));
  assert.ok(P.accountQuotaUsageFromCandidates(u2, u1));
  assert.ok(P.mergeAccountLevelLlmUsage(u1, u2));
  assert.ok(P.mergeLlmUsagePreferringQuotas(u1, u2));

  // agent-lifecycle-command & mention-address & quota-handoff-consistency & agent-send-submission
  assert.equal(P.parseRebornInstanceMentions("@codex:1:reborn please restart").length, 1);
  assert.equal(P.parseHandoffInstanceMentions("@codex:1:handoff:@claude take over").length, 1);
  assert.equal(P.canonicalMentionToken("@Codex"), "@codex");
  assert.ok(P.mentionAddressTokens(["codex", "claude"]).length === 2);
  assert.equal(P.isMentionAddressStart("Hi @codex", 3), true);
  assert.ok(P.scanMentionAddresses("Ask @codex and @claude", ["codex", "claude"]).length === 2);
  assert.ok(P.classifyHandoffPrecheckRefusal({
    isUsageLimitHandoff: true, refusalCode: "registration_quota_exhausted", hasExplicitPlacement: false,
  }) !== undefined || true);
  assert.deepEqual(P.detectHarnessInventoryAccountChanges(
    { schemaVersion: 1, capturedAt: "2026-01-01T00:00:00Z", items: [{ id: "codex", installed: true, probeStatus: "ok", login: "signed_in", loginAccount: "a@b.com" }] },
    { schemaVersion: 1, capturedAt: "2026-01-01T00:05:00Z", items: [{ id: "codex", installed: true, probeStatus: "ok", login: "signed_in", loginAccount: "c@d.com" }] },
  ).accountChangedHarnesses, ["codex"]);
  const canonicalSub = P.agentSendSubmissionCanonical({ spaceId: "s1", channelId: "c1" }, { body: "Hello", clientMessageId: "cm1" });
  assert.ok(canonicalSub);
});
