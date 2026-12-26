import assert from "node:assert/strict";
import test from "node:test";

import { agentHarnessSpec, digestCanonicalCloneCborV1, parseSpaceAgentConfiguration } from "@xmatrix/protocol";
import { PostgresAgentChannelAccessRepository, requireAgentChannelAccess } from "../dist/index.js";
import { RegistrationAccessError, registrationRouteRefusal } from "../dist/agent-registration-errors.js";
import {
  PostgresRegistrationLaunchRepository,
  registrationLaunchSpawnFields,
  routableRegistrationLaunch,
} from "../dist/agent-registration-launch.js";
import { readRegistrationQuotaProbeTargets, registrationLiveQuota } from "../dist/agent-registration-quota-probe.js";
import { requireRunRegistrationAccess } from "../dist/agent-registration-run.js";
import { connectedAppsSpawnFields } from "../dist/connected-apps-spawn.js";
import { registrationInstructionsSpawnFields } from "../dist/registration-instructions-spawn.js";
import { PostgresRegistrationRebornRepository, autoHandoffSuccessorOrder } from "../dist/registration-reborn.js";
import { registrationResourcesWithinOwnerScope, summonRepositoryCatalog } from "../dist/registration-repository-authority.js";
import { spaceRulesSpawnFields } from "../dist/space-rules-spawn.js";
import {
  assertCleanupDatabaseIdentity,
  cleanLifecycleData,
  cleanStoredLifecycles,
} from "../scripts/agent-lifecycle-cleanup.mjs";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import { activePlacementRow, placedChannel, recordingDatabase } from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { sourceFiles, sourceText } from "./source-file.fixture.mjs";
import { placedSingleReadRow, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

// --- Agent Channel Access & Run Registration Access ---

test("agent channel access enforces registration admission, Run fences, lock-free single_read, and 08006 replay (HUB-F0/EN/J2)", async () => {
  const reached = new Error("reached registration admission");
  const fakeTx = (rows) => {
    const calls = [];
    return { calls, query: async (q) => { calls.push(q); if (q.name === "run_registration_access_binding_check_v1") throw reached; return rows[q.name] ?? []; } };
  };
  const input = { spaceId: "space", channelId: "channel", agentId: "instance", capability: "content_history_read",
    runProof: { runId: "run", instanceId: "instance", executionKey: "execution" } };
  const liveRun = { owner_user_id: "owner", channel_id: "channel", instance_channel_id: "channel", status: "running",
    metadata_json: { executionKey: "execution", identityKind: "instance" } };

  const okTx = fakeTx({ agent_channel_registered_run_access_v2: [liveRun] });
  await assert.rejects(() => requireAgentChannelAccess(okTx, input), (e) => e === reached);
  assert.deepEqual(okTx.calls.find((c) => c.name === "agent_channel_registered_run_access_v2").values, ["run", "instance", "space", "instance"]);

  await assert.rejects(() => requireAgentChannelAccess(fakeTx({}), input), (e) => e.code === "agent_run_forbidden" && e.reason === "run_missing");
  for (const [row, expected] of [
    [{ ...liveRun, status: "stopped" }, "run_not_live"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, instanceDeletion: { at: "2026-12-01T00:00:00Z" } } }, "instance_deleted"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, instanceHandoff: { to: "instance-2" } } }, "instance_handed_off"],
    [{ ...liveRun, metadata_json: { ...liveRun.metadata_json, executionCancellation: { at: "2026-12-01T00:00:00Z" } } }, "execution_cancelled"],
    [{ ...liveRun, metadata_json: { executionKey: "other" } }, "execution_key_mismatch"],
  ]) {
    await assert.rejects(() => requireAgentChannelAccess(fakeTx({ agent_channel_registered_run_access_v2: [row] }), input),
      (e) => e.code === "agent_run_forbidden" && e.reason === expected, expected);
  }

  // Lock-free placed single_read on one session
  const db = makeRoutedDb({
    agent_channel_registered_run_access_v2: [{ ...liveRun, channel_id: "channel-1", instance_channel_id: "channel-1" }],
  }, (q) => placedChannel(q) ?? []);
  await assertControlError(() => new PostgresAgentChannelAccessRepository(db).check({
    requestId: "req-1", channelId: "channel-1", agentId: "instance", runProof: input.runProof,
  }), { code: "registration_run_admission_missing" });
  const contexts = db.calls.filter((e) => e.context).map((e) => e.context);
  assert.ok(contexts.length >= 4 && contexts.every((c) => c.statement === "single_read"));
  const placed = contexts.filter((c) => c.placement);
  assert.ok(placed.length >= 2 && placed.every((c) => c.operation === "agent.channel.access" && c.placement.shardId === "shard-0"));
  assert.deepEqual([db.sessionOpens, db.sessionCloses], [1, 1]);

  // 08006 replay on single_read without BEGIN/COMMIT
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const emptyRes = { workspaces: [], models: [], capabilities: [] };
  const { database, pools } = wireRecoveryDatabase("run_access", [lost], {
    shardId: "shard-0",
    phaseForQuery: (t) => (t.includes("FROM data.runs r JOIN data.instances i") ? "run_access" : "other"),
    rowsForQuery: (t) => (t.includes("FROM control.channel_space_routes")
      ? [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 4 }]
      : t.includes("FROM control.space_placement WHERE space_id = $1") ? [activePlacementRow()]
      : t.includes("FROM data.runs r JOIN data.instances i") ? placedSingleReadRow({ ...liveRun, channel_id: "channel-1", instance_channel_id: "channel-1" })
      : t.includes("FROM data.run_agent_registrations b JOIN data.runs r") ? placedSingleReadRow({
        space_id: "space-1", owner_user_id: "owner", machine_id: "machine-1", harness: "codex", actor_user_id: "owner",
        requested_json: emptyRes, grant_revision: 1, grant_execution_revision: 1, policy_revision: 1, policy_execution_revision: 1,
        allocation_id: "alloc-1", authorization_digest: "digest-1",
      })
      : t.includes("FROM data.channels c") ? placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 })
      : t.includes("FROM data.space_members") ? placedSingleReadRow({ user_id: "owner", role: "owner" })
      : t.includes("FROM data.space_agent_registration_access") ? placedSingleReadRow({
        grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: emptyRes,
        policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: emptyRes,
      }) : []),
  });
  await new PostgresAgentChannelAccessRepository(database).check({ requestId: "req-2", channelId: "channel-1", agentId: "instance", runProof: input.runProof });
  assert.equal(pools.length, 1);
  assert.equal(pools[0].ended, true);
  assert.deepEqual(pools[0].releases, [true, false]);
  assert.ok(pools[0].queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s)));
  assert.equal(pools[0].queries.filter((s) => s.includes("FROM data.runs r JOIN data.instances i")).length, 2);

  // Direct requireRunRegistrationAccess checks
  const access = (respond, queries = []) => requireRunRegistrationAccess(
    { query: async (q) => { queries.push(q.name); return respond(q) ?? []; } },
    { runId: "run-1", channelId: "channel-1", phase: "continuation", error: (code, status) => Object.assign(new Error(code), { code, status }) },
  );
  await assertControlError(() => access(() => undefined), { code: "registration_run_admission_missing", status: 403 });
  const qs = [];
  assert.deepEqual((await access((q) => registeredRunRows(q), qs)).key, { spaceId: "space-1", ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" });
  assert.equal(qs[0], "run_registration_access_binding_v3");
  assert.ok(qs.includes("registration_admission_access_v1"));
  await assertControlError(() => access((q) => (q.name === "registration_admission_access_v1"
    ? registeredRunRows(q).map((r) => ({ ...r, grant_state: "revoked", grant_revision: 2, grant_execution_revision: 2 }))
    : registeredRunRows(q))), { status: 403 });
});

// --- Lifecycle Cleanup, Source Ownership & Spawn Fields ---

test("lifecycle cleanup preserves authority, protects opaque fields, checks DB identity, and bounds blocked diagnostics", async () => {
  const before = {
    runId: "r", executionKey: "e", resumeSessionKey: "session", exitAfterInitialMessage: true,
    repoPool: { slotId: "slot", canonicalRepoIdentity: "repo", oneShot: true },
    routingDecision: { source: "jev", rows: [], parameters: { inputDigest: "digest", selections: { oneshot: "on" }, choices: [] } },
    prompt: "@auto oneshot:on historical source", privateToken: "untouched", oneshot: "off",
  };
  const next = cleanLifecycleData(before);
  assert.deepEqual(next, { runId: "r", executionKey: "e", resumeSessionKey: "session",
    repoPool: { slotId: "slot", canonicalRepoIdentity: "repo" }, routingDecision: { source: "jev", rows: [] },
    prompt: before.prompt, privateToken: "untouched" });
  assert.equal(before.exitAfterInitialMessage, true);
  assert.deepEqual(cleanLifecycleData(next), next);

  const opaque = { oneshot: "user-value", oneShot: true, exitAfterInitialMessage: "task-data" };
  const nested = { oneshot: "on", runMetadata: { exitAfterInitialMessage: true, privateData: opaque },
    context: { initialMessageSource: opaque }, input: { datum: { text: "@auto oneshot:on work", appMentions: [{ arguments: opaque }] } } };
  const cleaned = cleanLifecycleData(nested);
  assert.deepEqual(cleaned, { runMetadata: { privateData: opaque }, context: nested.context, input: nested.input });
  assert.deepEqual(cleanLifecycleData(cleaned), cleaned);

  const client = (rows) => ({ query: async () => ({ rows }) });
  await assertCleanupDatabaseIdentity(client([{ database: "xmatrix_prod", shard_id: "shard-0" }]), "primary");
  await assertCleanupDatabaseIdentity(client([{ database: "xmatrix_prod_shard_1", shard_id: "shard-1" }]), "shard-1");
  for (const rows of [[], [{ database: "test", shard_id: "shard-0" }], [{ database: "xmatrix_prod", shard_id: "shard-1" }],
    [{ database: "xmatrix_prod", shard_id: "shard-0" }, { database: "xmatrix_prod", shard_id: "shard-0" }]]) {
    await assert.rejects(assertCleanupDatabaseIdentity(client(rows), "primary"), /identity differs/);
  }
  for (const target of ["custom", "__proto__", "constructor"]) {
    await assert.rejects(assertCleanupDatabaseIdentity({ query: async () => assert.fail() }, target), /Unknown/);
  }

  const uuid = "11111111-1111-4111-8111-111111111111";
  const safe = { run_id: `run:${uuid}`, channel_id: uuid, source_message_id: `scheduled-message:${uuid}`,
    created_at: new Date("2026-01-01T00:00:00Z"), has_run: false, launch_request_json: { privateToken: "never-log" } };
  let calls = 0;
  const blockedDb = { query: async () => ({ rows: ++calls === 1
    ? [{ preparing_launches: "11", daemon_commands: "0" }]
    : [safe, { ...safe, run_id: "private-token", channel_id: "private-token", source_message_id: "private-token", created_at: "private-token", has_run: "private-token" }, ...Array(10).fill(safe)] }) };
  await assert.rejects(cleanStoredLifecycles(blockedDb), (err) => {
    assert.match(err.message, /Drain retired preparing launches \(11\)/);
    assert.equal(err.diagnostics.status, "blocked");
    assert.equal(err.diagnostics.preparations.length, 10);
    assert.equal(err.diagnostics.preparationsTruncated, true);
    assert.deepEqual(err.diagnostics.preparations[0], { runId: `run:${uuid}`, channelId: uuid, sourceMessageId: `scheduled-message:${uuid}`, createdAt: "2026-01-01T00:00:00.000Z", hasRun: false });
    assert.deepEqual(err.diagnostics.preparations[1], { runId: null, channelId: null, sourceMessageId: null, createdAt: null, hasRun: null });
    assert.doesNotMatch(JSON.stringify(err.diagnostics), /never-log|private-token|privateToken|launch_request_json/);
    return true;
  });
  assert.equal(calls, 2);
});

test("source ownership, spawn fields (rules, apps, instructions, workingMode), live quota, and repository authority", async () => {
  const offenders = sourceFiles().filter((n) => n.endsWith(".ts") && n !== "agent-registration-rows.ts").filter((n) => {
    const t = sourceText(n);
    return t.includes("grant_execution_revision ??") || t.includes("policy_execution_revision ??") ||
      t.includes("space_id=$1 AND owner_user_id=$2 AND machine_id=$3 AND harness=$4");
  });
  assert.deepEqual(offenders, []);

  // Space rules & connected apps spawn fields
  const tx = (rows) => { const calls = []; return { calls, query: async (q) => { calls.push(q); return rows; } }; };
  const rulesTx = tx([{ page_id: "page-rules" }]);
  assert.deepEqual(await spaceRulesSpawnFields(rulesTx, "space-1"), { spaceRulesPageId: "page-rules" });
  assert.deepEqual(rulesTx.calls[0].values, ["space-1"]);
  assert.match(rulesTx.calls[0].text, /JOIN data\.pages p ON p\.space_id=s\.space_id AND p\.page_id=s\.metadata_json->>'governancePageId'/);
  assert.deepEqual(await spaceRulesSpawnFields(tx([]), "space-1"), {});

  const appsTx = tx([{ provider_id: "gmail" }, { provider_id: "sentry" }, { provider_id: "webhook" }]);
  assert.deepEqual(await connectedAppsSpawnFields(appsTx, "space-1"), { connectedApps: ["Gmail", "Sentry"] });
  assert.deepEqual(appsTx.calls[0].values, ["space-1"]);
  assert.match(appsTx.calls[0].text, /status='configured'/);
  assert.deepEqual(await connectedAppsSpawnFields(tx([]), "space-1"), {});

  // Registration instructions & workingMode
  assert.deepEqual(registrationInstructionsSpawnFields({ instructions: "Be brief.", workspaceReferences: [], secretReferences: [] }), { roleInitialPrompt: "Be brief." });
  assert.deepEqual(registrationInstructionsSpawnFields({ workspaceReferences: [], secretReferences: [] }), {});
  const role = { roleId: "role-reviewer", roleVersion: "1.0.0", roleDigest: `sha256:${"c".repeat(64)}` };
  const retiredFields = registrationInstructionsSpawnFields(parseSpaceAgentConfiguration({ role, instructions: "Be brief.", workspaceReferences: [], secretReferences: [] }));
  assert.deepEqual(retiredFields, { roleInitialPrompt: "Be brief." });
  for (const k of ["roleReminder", "roleSkills", "roleAppRequirements", "agentAvatarUrl"]) assert.equal(Object.hasOwn(retiredFields, k), false);
  assert.deepEqual(registrationInstructionsSpawnFields(parseSpaceAgentConfiguration({ workingMode: "cautious", workspaceReferences: [] })), { workingMode: "cautious" });
  assert.deepEqual(registrationInstructionsSpawnFields({ instructions: "Be brief.", workingMode: "autonomous", workspaceReferences: [] }),
    { roleInitialPrompt: "Be brief.", workingMode: "autonomous" });

  // Live quota formatting & probe target single_read
  const reading = { remainingPercent: 100, observedAt: "2026-11-14T21:40:09.471Z", expiresAt: "2026-11-14T21:55:09.471Z" };
  const win = { label: "1mo", usedPercent: 33, resetAt: "2026-12-10T17:29:34.000Z" };
  const bal = registrationLiveQuota(reading, [], { allowed: true, credits: { balance: 6.57, currency: "CNY" } });
  assert.deepEqual(bal, { balance: { amount: 6.57, currency: "CNY", allowed: true, observedAt: reading.observedAt, expiresAt: reading.expiresAt } });
  assert.equal("quota" in bal, false);
  assert.deepEqual(registrationLiveQuota({ ...reading, remainingPercent: 0 }, [], { allowed: false, credits: { balance: 0, currency: "USD" } }).balance,
    { amount: 0, currency: "USD", allowed: false, observedAt: reading.observedAt, expiresAt: reading.expiresAt });
  const credits = { allowed: true, credits: { balance: 52445.47 } };
  assert.deepEqual(registrationLiveQuota({ ...reading, remainingPercent: 67 }, [win], credits),
    { quota: { remainingPercent: 67, observedAt: reading.observedAt, expiresAt: reading.expiresAt, windows: [win], account: credits } });
  assert.deepEqual(Object.keys(registrationLiveQuota(reading, [win], { credits: { balance: 3, currency: "USD" } })), ["quota"]);
  assert.deepEqual(registrationLiveQuota(reading, [], undefined), { quota: reading });
  assert.deepEqual(registrationLiveQuota(undefined, [], { credits: { balance: 3, currency: "USD" } }), {});

  const shard = makeRoutedDb({ registration_quota_probe_registrations_v1: [{ owner_user_id: "owner", machine_id: "machine", harness: "codex" }] });
  const directory = recordingDatabase(() => []);
  await readRegistrationQuotaProbeTargets({ database: shard, directory, requestId: "req-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } });
  assert.deepEqual([shard.calls[0].context.statement, directory.calls[0].context.statement], ["single_read", "single_read"]);

  // Repository authority
  const requested = { workspaces: ["repo:owner/repo"], models: ["model"], secrets: [], capabilities: [] };
  assert.deepEqual(registrationResourcesWithinOwnerScope(requested), { ...requested, workspaces: [] });
  assert.deepEqual(requested.workspaces, ["repo:owner/repo"]);
  assert.deepEqual(registrationResourcesWithinOwnerScope({ ...requested, workspaces: ["owner/repo"] }), { ...requested, workspaces: [] });
  const local = { ...requested, workspaces: ["workspace"] };
  assert.equal(registrationResourcesWithinOwnerScope(local), local);
  const mixed = { ...requested, workspaces: ["workspace", "repo:owner/repo"] };
  assert.equal(registrationResourcesWithinOwnerScope(mixed), mixed);
  const repos150 = Array.from({ length: 150 }, (_, i) => `owner/repo-${i}`);
  assert.deepEqual((await summonRepositoryCatalog(async () => ({ repositories: repos150 }), "human", undefined)).repositories, repos150.slice(0, 100));
  assert.equal(await summonRepositoryCatalog(async () => undefined, "human", undefined), undefined);
  const unread = () => assert.fail("a named repo reads no catalog");
  for (const ref of ["owner/repo", "repo:owner/repo", "https://github.com/owner/repo"]) {
    assert.deepEqual(await summonRepositoryCatalog(unread, "human", ref), { repositories: ["owner/repo"] });
  }
  assert.deepEqual(await summonRepositoryCatalog(async (a) => { assert.equal(a, "human"); return { repositories: ["owner/a"] }; }, "human", undefined), { repositories: ["owner/a"] });
  assert.equal(await summonRepositoryCatalog(async () => { throw new Error("GitHub down"); }, "human", undefined), undefined);
  assert.equal(summonRepositoryCatalog(undefined, "human", undefined), undefined);
});

// --- Launch Runtime Fields, Routing, Refusals & Session Reuse ---

test("registration launch spawn fields, routability, route refusal, access grants, prefetch, and session reuse", async () => {
  // Preset launcher & refused harnesses
  assert.equal(registrationLaunchSpawnFields(undefined, "claude_code").runtime, "claude");
  assert.equal(registrationLaunchSpawnFields({ runtime: "/opt/bin/claude", runtimeArgs: [] }, "claude_code").runtime, "/opt/bin/claude");
  assert.throws(() => registrationLaunchSpawnFields(undefined, "no-such-harness"), { code: "registration_runtime_unknown" });
  for (const [launch, harness] of [[undefined, "zcode"], [{ runtime: "/usr/local/bin/zcode", runtimeArgs: [] }, "custom"], [{ runtime: "/usr/local/bin/custom", runtimeArgs: [], backend: "zcode-app" }, "custom"]]) {
    assert.throws(() => registrationLaunchSpawnFields(launch, harness), { code: "registration_harness_refused" });
  }
  for (const [declared, executable] of [["claude_code", "claude"], ["claude", "claude"], ["cursor", "cursor-agent"], ["pi", "pi-acp"]]) {
    assert.equal(registrationLaunchSpawnFields({ runtime: declared, runtimeArgs: [] }, "claude").runtime, executable);
  }
  const custom = registrationLaunchSpawnFields({ runtime: "/Users/owner/.local/share/codex-wrapper", runtimeArgs: [] }, "codex");
  assert.equal(custom.agentPresetId, "codex");
  assert.equal(agentHarnessSpec(custom.agentPresetId, custom.runtime)?.id, "codex");
  assert.equal(agentHarnessSpec(undefined, custom.runtime), undefined);

  // Access grants
  const claude = registrationLaunchSpawnFields(undefined, "claude");
  assert.deepEqual(claude.access, { mode: "full", args: ["--dangerously-skip-permissions"], env: {}, session: {}, approvesRequests: true });
  assert.deepEqual(claude.runtimeArgs, ["--dangerously-skip-permissions"]);
  const bare = registrationLaunchSpawnFields({ runtime: "claude", runtimeArgs: ["--model", "opus"] }, "claude");
  assert.deepEqual([bare.runtimeArgs, bare.access.args], [["--model", "opus"], []]);
  assert.deepEqual(registrationLaunchSpawnFields({ runtime: "claude", runtimeArgs: ["--model", "opus"], access: "full" }, "claude").runtimeArgs, ["--model", "opus", "--dangerously-skip-permissions"]);
  assert.deepEqual(registrationLaunchSpawnFields({ runtime: "agy", runtimeArgs: ["acp", "--verbose"], backend: "acp" }, "antigravity").access.args, []);
  const saved = { runtime: "claude", runtimeArgs: ["--dangerously-skip-permissions", "--model", "opus"] };
  assert.deepEqual(registrationLaunchSpawnFields(saved, "claude").runtimeArgs, ["--dangerously-skip-permissions", "--model", "opus"]);
  const asked = registrationLaunchSpawnFields({ ...saved, access: "ask" }, "claude");
  assert.deepEqual([asked.runtimeArgs, asked.access], [["--model", "opus"], { mode: "ask", args: [], env: {}, session: {}, approvesRequests: false }]);
  const agy = registrationLaunchSpawnFields(undefined, "antigravity");
  assert.deepEqual([agy.agentAcpArgs, agy.runtimeArgs, agy.access.approvesRequests], [["acp", "--dangerously-skip-permissions"], undefined, true]);
  const agyAsk = registrationLaunchSpawnFields({ runtime: "agy", runtimeArgs: [], backend: "acp", access: "ask" }, "antigravity");
  assert.deepEqual([agyAsk.access.approvesRequests, agyAsk.agentAcpArgs], [false, ["acp"]]);
  assert.deepEqual(registrationLaunchSpawnFields(undefined, "opencode").access, { mode: "full", args: [], env: {}, session: {}, approvesRequests: true });
  const grok = registrationLaunchSpawnFields(undefined, "grok");
  assert.deepEqual([grok.access.args, grok.runtimeArgs], [["--always-approve"], undefined]);
  assert.deepEqual(registrationLaunchSpawnFields(undefined, "codex").access, { mode: "full", args: [], env: {}, session: { sandbox: "danger-full-access", approvalPolicy: "never" }, approvesRequests: true });
  assert.deepEqual(registrationLaunchSpawnFields({ runtime: "codex", runtimeArgs: [], backend: "codex-app", access: "ask" }, "codex").access, { mode: "ask", args: [], env: {}, session: {}, approvesRequests: false });
  assert.deepEqual(registrationLaunchSpawnFields(undefined, "deepseek").access.env, { DSH_PERMISSION_MODE: "danger-full-access" });

  // Routability & route refusal
  const d = (host, ...caps) => ({ hostname: host, capabilities_json: ["registration_launch_v3", ...caps] });
  const repo = { workspaceReferences: ["repo:o/r"], registeredWorkspaceIds: new Set(), managedWorkspace: false };
  assert.equal(routableRegistrationLaunch([], { ...repo, runtimeDefaultOnly: false }), undefined);
  assert.equal(routableRegistrationLaunch([d("h")], { ...repo, runtimeDefaultOnly: true }), undefined);
  assert.deepEqual(routableRegistrationLaunch([d("h", "registration_optional_model_v1")], { ...repo, runtimeDefaultOnly: true })?.workspaceReferences, ["repo:o/r"]);
  const both = { workspaceReferences: ["repo:o/r", "ws-a", "ws-b"], managedWorkspace: false, runtimeDefaultOnly: false, registeredWorkspaceIds: new Set(["ws-a", "ws-b"]) };
  assert.equal(routableRegistrationLaunch([d("h1"), d("h2")], both), undefined);
  assert.deepEqual(routableRegistrationLaunch([d("h1")], both)?.workspaceReferences, ["repo:o/r", "ws-a", "ws-b"]);
  const managed = { workspaceReferences: [], registeredWorkspaceIds: new Set(), managedWorkspace: true, runtimeDefaultOnly: false };
  assert.equal(routableRegistrationLaunch([d("h")], managed), undefined);
  assert.ok(routableRegistrationLaunch([d("h", "registration_managed_v1")], managed));

  const fallback = "registration_workspace_or_daemon_unavailable";
  const refusal = async (workspace, daemons, input = { ownerUserId: "owner", machineId: "machine", hostId: "host" }) =>
    (await registrationRouteRefusal({ query: async ({ name, values }) => {
      if (name === "registration_route_refusal_workspace_v2") return workspace ? [workspace] : [];
      assert.deepEqual(values, ["owner", "machine"]);
      return [daemons];
    } }, fallback, input)).code;
  assert.equal(await refusal(undefined, { online: "0", known: "1" }), "registration_daemon_offline");
  assert.equal(await refusal(undefined, { online: "1", known: "1" }), fallback);
  assert.equal(await refusal(undefined, { online: "0", known: "0" }), fallback);
  const wsRoute = { ownerUserId: "owner", machineId: "machine", workspaceId: "workspace" };
  assert.equal(await refusal({ hostname: "host" }, { online: "0", known: "1" }, wsRoute), "registration_daemon_offline");
  assert.equal(await refusal(undefined, { online: "0", known: "1" }, wsRoute), fallback);

  // Normalized launchConditions.machine prefetch before stage transaction
  for (const [label, machineId, condition, expectPrefetch] of [
    ["display name", "machine-1", "build-box", true],
    ["bare UUID", "11111111-1111-4111-8111-111111111111", "11111111-1111-4111-8111-111111111111", true],
    ["uppercase UUID", "machine:11111111-1111-4111-8111-11111111AAAA", "machine:11111111-1111-4111-8111-11111111AAAA", true],
    ["canonical", "machine:11111111-1111-4111-8111-111111111111", "machine:11111111-1111-4111-8111-111111111111", false],
  ]) {
    const events = [], stopped = new Error("stage reached");
    let openSpaceTx = 0;
    const spaceDb = { cacheMode: "disabled", async transaction(ctx, work) {
      events.push(`space:${ctx.operation}`); openSpaceTx++;
      try { return await work({ async query(q) { if (q.name === "registration_launch_command_lock_v1") throw stopped; return []; } }); }
      finally { openSpaceTx--; }
    } };
    const dirDb = { cacheMode: "disabled", async transaction(ctx, work) {
      assert.equal(openSpaceTx, 0, label); events.push(`directory:${ctx.operation}`);
      return work({ async query() { return [{ name: "build-box" }]; } });
    } };
    const run = new PostgresRegistrationLaunchRepository(spaceDb, dirDb, { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 }).prepare({
      commandId: "handoff-cmd-1", actorUserId: "user-1", channelId: "channel-1", selectionIndex: 0,
      body: "Continue without machine tag.", launchConditions: { machine: condition },
      key: { spaceId: "space-1", ownerUserId: "user-1", machineId, harness: "claude" },
      requirements: { harness: "claude", model: "claude-sonnet-5", unattended: false, requiredCapabilities: [] },
    });
    if (label === "display name" || label === "canonical") await assert.rejects(() => run, (e) => e === stopped);
    else await assertControlError(() => run, { code: "invalid_registration_launch" });
    assert.deepEqual(events, expectPrefetch ? ["directory:registration.launch.machine-name", "space:registration.launch.stage"] : ["space:registration.launch.stage"]);
  }

  // Session reuse across launchSettings/workspace + pwd check inside commit + ask capability check
  const makePrepMocks = async ({ key, body, models = [], launch, onDir }) => {
    const bodyHash = await digestCanonicalCloneCborV1(body);
    const staged = { run_id: "channel-1:i1:r1", instance_id: "channel-1:i1", launch_id: "launch-1",
      execution_key: "exec-1", control_id: "ctrl-1", authorization_digest: "a".repeat(64), request_digest: "req", state: "preparing", display_name: key.harness };
    const resources = { workspaces: ["ws-1"], models, capabilities: [] };
    const db = makeRoutedDb({
      registration_admission_access_v1: [{ space_id: key.spaceId, owner_user_id: key.ownerUserId, machine_id: key.machineId, harness: key.harness,
        grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
        policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources }],
      registration_admission_access_check_v1: [{ space_id: key.spaceId, owner_user_id: key.ownerUserId, machine_id: key.machineId, harness: key.harness,
        grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
        policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources }],
      message_invocation_selections_source_v1: [{ author_kind: "user", author_id: "user-1", timeline_sequence: 1, body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: { launch: true } }],
      registration_launch_configuration_v1: [{ display_name: key.harness, configuration_json: { workspaceReferences: ["ws-1"] } }],
      natural_key_counter_bump_instance_v1: [{ last_value: 1 }],
      registration_launch_stage_v2: (q) => [{ ...staged, request_digest: q.values[2] }],
      registration_launch_abort_v1: [{ run_id: staged.run_id }],
    }, (q) => registeredRunRows(q, { runId: staged.run_id, spaceId: key.spaceId, channelId: "channel-1", ownerUserId: key.ownerUserId, actorUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness }) ?? []);
    const envRow = [{ version: 7, declaration_json: { schemaVersion: 1, enabled: true, description: "", availability: "unattended", models, capabilities: [], launch } }];
    const dir = makeRoutedDb({
      registration_allocation_clock_v1: [{ authority_now: new Date().toISOString() }],
      registration_allocation_environment_v1: envRow,
      registration_launch_settings_v1: envRow,
      registration_allocation_reserve_v1: [{ allocation_id: "alloc-1", run_id: staged.run_id, generation: 1, state: "reserved", runtime_model: models[0] ?? null, environment_version: 7 }],
      registration_allocation_abort_fence_v1: [{ run_id: staged.run_id }],
    }, onDir);
    return { db, dir, launches: new PostgresRegistrationLaunchRepository(db, dir, { spaceId: key.spaceId, shardId: "shard-0", placementEpoch: 1 }) };
  };

  const pwdKey = { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-1", harness: "claude" };
  const pwdM = await makePrepMocks({
    key: pwdKey, body: "@claude pwd:/wrong/dir", models: ["claude-sonnet-5"],
    launch: { runtime: "claude", runtimeArgs: [], access: "full" },
    onDir: (q) => (q.name === "registration_launch_workspace_v9" ? [{ canonical_cwd: "/actual/workspace", metadata_json: { displayName: "Repo" }, hostname: "workstation", reconnect_wait_until: null }] : []),
  });
  await assertControlError(() => pwdM.launches.prepare({
    commandId: "cmd-pwd-check", actorUserId: "user-1", channelId: "channel-1", sourceMessageId: "msg-1", selectionIndex: 0,
    body: "@claude pwd:/wrong/dir", key: pwdKey, workspaceReference: "ws-1",
    requirements: { harness: "claude", model: "claude-sonnet-5", unattended: false, requiredCapabilities: [] },
  }), { code: "registration_workspace_constraint_mismatch", status: 403 });
  assert.deepEqual([pwdM.db.sessionOpens, pwdM.db.sessionCloses, pwdM.dir.sessionOpens, pwdM.dir.sessionCloses], [1, 1, 1, 1]);
  assert.deepEqual(pwdM.db.calls.filter((c) => c.context).map((c) => c.context.operation), ["registration.launch.stage", "registration.launch.commit", "registration.launch.abort"]);
  assert.deepEqual(pwdM.dir.calls.filter((c) => c.context).map((c) => c.context.operation), ["registration.execution.reserve", "registration.launch.settings", "registration.launch.workspace", "registration.execution.abort-preparation"]);
  assert.equal(pwdM.db.calls.some((c) => c.name === "registration_launch_commit_lock_v1"), false);
  assert.equal(pwdM.dir.calls.some((c) => c.name === "registration_launch_settings_v1"), true);

  for (const [harness, runtime, backend, access, expectedCap] of [
    ["codex", "codex", "codex-app", "ask", "registration_access_ask_codex_v1"],
    ["claude", "claude", "claude-print", "ask", "registration_access_ask_v1"],
    ["codex", "codex", "codex-app", "full", null],
  ]) {
    let captured = "UNSET";
    const key = { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-1", harness };
    const { launches } = await makePrepMocks({
      key, body: `@${harness} run`, launch: { runtime, runtimeArgs: [], backend, access },
      onDir: (q) => (q.name === "registration_launch_workspace_v9" ? (captured = q.values[8], [])
        : q.name === "registration_route_refusal_workspace_v2" ? [{ hostname: "workstation" }]
        : q.name === "registration_route_refusal_daemon_v1" ? [{ online: "1", known: "1" }] : []),
    });
    await assertControlError(() => launches.prepare({
      commandId: `cmd-${harness}-${access}`, actorUserId: "user-1", channelId: "channel-1", sourceMessageId: "msg-1",
      selectionIndex: 0, body: `@${harness} run`, key, workspaceReference: "ws-1", useRuntimeDefaultModel: true,
      requirements: { harness, unattended: false, requiredCapabilities: [] },
    }), { code: "registration_workspace_or_daemon_unavailable" });
    assert.equal(captured, expectedCap);
  }

  // dispatchFromMessage skips recoverFromMessage unless prior intents exist
  const body = "@claude hello", bodyHash = await digestCanonicalCloneCborV1(body);
  let hasPrior = false;
  const dispDb = recordingDatabase((q) => (q.name?.startsWith("channel_capability_runtime_")
    ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1, archived_at: null }]
    : q.name === "message_invocation_selections_source_check_v1"
      ? [{ author_kind: "user", author_id: "user-1", timeline_sequence: 1, body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: { launch: false } }]
    : q.name === "registration_launch_prior_intents_v1" && hasPrior ? [{ "?column?": 1 }] : []));
  const dispRepo = new PostgresRegistrationLaunchRepository(dispDb, recordingDatabase(() => []), { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 });
  const d1 = await dispRepo.dispatchFromMessage({ commandId: "dispatch-fresh", actorUserId: "user-1", channelId: "channel-1", sourceMessageId: "msg-1", body });
  assert.deepEqual(d1.rejected, [{ selectionIndex: 0, code: "launch_not_requested", sourceMention: "@claude" }]);
  assert.deepEqual([...new Set(dispDb.calls.filter((c) => c.context).map((c) => c.context.operation))], ["registration.launch.read-source"]);
  assert.ok(dispDb.calls.filter((c) => c.context).every((c) => c.context.statement === "single_read"));
  hasPrior = true; dispDb.calls.length = 0;
  await dispRepo.dispatchFromMessage({ commandId: "dispatch-retry", actorUserId: "user-1", channelId: "channel-1", sourceMessageId: "msg-1", body });
  assert.deepEqual([...new Set(dispDb.calls.filter((c) => c.context).map((c) => c.context.operation))], ["registration.launch.read-source", "registration.launch.recover"]);
  assert.ok(dispDb.calls.filter((c) => c.context).every((c) => c.context.statement === "single_read"));
});

// --- Handoff Source Exclusion, Startup Fallback, & Usage Limit Handoff ---

test("handoff source exclusion blocks same registration & legacy aliases unless parameter overrides are explicit", async () => {
  const source = { spaceId: "space", ownerUserId: "owner", machineId: "machine-a", harness: "codex" };
  const input = { commandId: "handoff", actorUserId: "owner", channelId: "channel", body: "continue", excludeSourceInstanceId: "source-instance" };
  const makeFixture = ({ missing = false, prior, bindingHarness = source.harness, keys = [source, { ...source, harness: "claude_code" }, { ...source, machineId: "machine-b" }], extraCand = {} } = {}) => {
    const db = { cacheMode: "disabled", async transaction(_c, cb) {
      return cb({ async query(s) {
        if (s.name === "registration_launch_excluded_source_v1") {
          assert.deepEqual(s.values, ["source-instance", "channel", "space", "owner"]);
          return missing ? [] : [{ space_id: source.spaceId, owner_user_id: source.ownerUserId, machine_id: source.machineId, harness: bindingHarness }];
        }
        assert.equal(s.name, "registration_launch_input_existing_v1");
        return prior ? [{ state: "prepared", launch_request_json: prior }] : [];
      } });
    } };
    const r = new PostgresRegistrationLaunchRepository(db, db, { spaceId: "space", shardId: "test", placementEpoch: 1 });
    r.candidatesFor = async () => ({ offered: keys.map((key) => ({ key, models: ["model"], workspaces: [], workspaceReferences: [], ...extraCand })), blocked: [], offlineOnly: false });
    r.prepare = async (req) => req;
    r.withHost = async (_id, p) => p;
    return r;
  };

  for (const idx of [0, 1]) {
    const res = await makeFixture().dispatchInput(input, async ({ candidates }) => {
      assert.deepEqual(candidates.map((c) => c.key), [{ ...source, harness: "claude_code" }, { ...source, machineId: "machine-b" }]);
      return { key: candidates[idx].key, model: "model" };
    });
    assert.notDeepEqual(res.key, source);
  }
  await assertControlError(() => makeFixture().dispatchInput(input, async () => ({ key: source, model: "model" })), { code: "registration_selection_invalid" });
  await assertControlError(() => makeFixture({ keys: [source] }).dispatchInput(input, async () => assert.fail()), { code: "registration_not_found" });

  const canonical = { ...source, harness: "claude" }, other = { ...canonical, machineId: "machine-b" };
  await makeFixture({ bindingHarness: "claude_code", keys: [canonical, other] }).dispatchInput(input, async ({ candidates }) => {
    assert.deepEqual(candidates.map((c) => c.key), [other]);
    return { key: other, model: "model" };
  });
  await assertControlError(() => makeFixture({ bindingHarness: "claude_code", prior: { key: canonical } }).dispatchInput(input, async () => assert.fail()), { code: "handoff_same_agent" });
  await assertControlError(() => makeFixture({ missing: true }).dispatchInput(input, async () => assert.fail()), { code: "instance_not_found" });
  await assertControlError(() => makeFixture({ prior: { key: source } }).dispatchInput(input, async () => assert.fail()), { code: "handoff_same_agent" });
  assert.deepEqual((await makeFixture({ prior: { key: { ...source, machineId: "machine-b" } } }).dispatchInput(input, async () => assert.fail())).key, { ...source, machineId: "machine-b" });

  for (const [tags, extra] of [[{ model: "model" }, {}], [{ effort: "high" }, { effort: "high" }], [{ parameters: JSON.stringify({ fast: "on" }) }, { parameters: { fast: "on" } }]]) {
    const r = makeFixture({ keys: [source], extraCand: { supportsRequestedParameters: true, parameters: [{ id: "fast", label: "Fast", options: ["on", "off"] }] } });
    const res = await r.dispatchInput({ ...input, tags }, async ({ candidates }) => {
      assert.deepEqual(candidates.map((c) => c.key), [source]);
      return { key: source, model: "model", ...extra };
    });
    assert.deepEqual(res.key, source);
  }
  await assertControlError(() => makeFixture({ keys: [source] }).dispatchInput({ ...input, tags: { machine: source.machineId } }, async () => assert.fail()), { code: "registration_not_found" });
});

test("startup fallback retries @auto/xmatrix summons and handoff successors while excluding failed environments", async () => {
  const placement = { spaceId: "space", shardId: "test", placementEpoch: 1 };
  const failed = { spaceId: "space", ownerUserId: "member", machineId: "mac", harness: "grok" };
  const fallbackFixture = async ({ body, messageId = "message-1", author = { kind: "user", id: "actor" }, origin = true }) => {
    const bodyHash = await digestCanonicalCloneCborV1(body), reads = [];
    const db = makeRoutedDb({
      registration_launch_fallback_origin_v1: (s) => {
        assert.deepEqual(s.values, ["run-1", "channel", "space"]);
        assert.match(s.text, /command_id LIKE 'registration-launch%'/u);
        return origin ? [{ actor_user_id: "actor", source_message_id: messageId, selection_index: 0, owner_user_id: failed.ownerUserId, machine_id: failed.machineId, harness: failed.harness, timeline_sequence: "7" }] : [];
      },
      channel_capability_runtime_check_v3: [{ channel_id: "channel", space_id: "space", mode: "conversation", metadata_json: {}, version: 1 }],
      message_invocation_selections_source_check_v1: [{ author_kind: author.kind, author_id: author.id, timeline_sequence: 7, body_hash: bodyHash, input_version: 1, agent_invocation_targets_json: null }],
      message_invocation_first_message_summon_v3: [{ present: 1 }],
    }, (s) => { throw new Error(`Unexpected query ${s.name}`); });
    const repo = new PostgresRegistrationLaunchRepository(db, db, placement);
    return { reads, origin: () => repo.startupFallbackOrigin({ commandId: "startup-fallback:run-1", channelId: "channel", runId: "run-1", readBody: async (a, seq) => { reads.push([a, seq]); return body; } }) };
  };

  const body = "@auto repo:acme/app launch:force fix the login page";
  const f1 = await fallbackFixture({ body });
  assert.deepEqual(await f1.origin(), { actorUserId: "actor", sourceMessageId: "message-1", body, sourceMention: "@auto repo:acme/app launch:force", tags: { repo: "acme/app" }, failed });
  assert.deepEqual(f1.reads, [["actor", 7]]);
  const f2 = await fallbackFixture({ body: "@grok launch:force", messageId: "xmatrix-summon:first", author: { kind: "system", id: "xmatrix" } });
  const found2 = await f2.origin();
  assert.deepEqual([found2.sourceMessageId, found2.tags], ["xmatrix-summon:first", {}]);
  assert.equal(await (await fallbackFixture({ body: "@grok fix the login page" })).origin(), undefined);
  assert.equal(await (await fallbackFixture({ body: "@auto fix it", origin: false })).origin(), undefined);

  // Exclude failed registration
  const other = { ...failed, harness: "claude" };
  const exDb = makeRoutedDb({ registration_launch_input_existing_v1: [] });
  const exRepo = new PostgresRegistrationLaunchRepository(exDb, exDb, placement);
  exRepo.candidatesFor = async () => ({ offered: [failed, other].map((key) => ({ key, models: ["model"], workspaces: [], workspaceReferences: [] })), blocked: [], offlineOnly: false });
  exRepo.prepare = async (r) => r; exRepo.withHost = async (_id, p) => p;
  const exIn = { commandId: "startup-fallback:run-1", actorUserId: "actor", channelId: "channel", body: "@auto fix it", excludeRegistrations: [failed] };
  assert.deepEqual((await exRepo.dispatchInput(exIn, async ({ candidates }) => { assert.deepEqual(candidates.map((c) => c.key), [other]); return { key: other, model: "model" }; })).key, other);
  exRepo.candidatesFor = async () => ({ offered: [{ key: failed, models: ["model"], workspaces: [], workspaceReferences: [] }], blocked: [], offlineOnly: false });
  await assertControlError(() => exRepo.dispatchInput(exIn, async () => assert.fail()), { code: "registration_not_found" });

  // Handoff fallback origin
  const req = { launchConditions: { machine: "mac", launch: "force" }, presentationMessageId: "handoff-message",
    runMetadata: { handoffSourceInstanceId: "channel:1", sourceMention: "@claude:1:handoff:@auto", handoffFallbackFailed: [{ ...failed, harness: "codex" }] } };
  const rows = [];
  const hfDb = makeRoutedDb({ registration_launch_handoff_fallback_origin_v2: (s) => { assert.deepEqual(s.values, ["run-1", "channel", "space"]); return rows; } });
  const hfRepo = new PostgresRegistrationLaunchRepository(hfDb, hfDb, placement);
  const hfOrigin = () => hfRepo.handoffFallbackOrigin({ commandId: "startup-fallback:run-1", channelId: "channel", runId: "run-1" });
  assert.equal(await hfOrigin(), undefined);
  const row = { actor_user_id: "actor", owner_user_id: failed.ownerUserId, machine_id: failed.machineId, harness: failed.harness,
    launch_request_json: req, prompt: "You were started by an xMatrix handoff", handoff_context: { session: "s" }, handoff_package: { transferId: "xfer-1" } };
  rows.push(row);
  assert.deepEqual(await hfOrigin(), { actorUserId: "actor", body: row.prompt, tags: { machine: "mac" },
    failed: [{ ...failed, harness: "codex" }, failed], sourceInstanceId: "channel:1", presentationMessageId: "handoff-message",
    sourceMention: "@claude:1:handoff:@auto", handoffContext: { session: "s" }, handoffPackage: { transferId: "xfer-1" } });
  req.launchConditions.harness = "codex"; assert.equal(await hfOrigin(), undefined);
  delete req.launchConditions.harness;
  req.runMetadata.handoffFallbackFailed = ["codex", "cursor", "opencode"].map((harness) => ({ ...failed, harness }));
  assert.equal(await hfOrigin(), undefined);
});

test("usage-limit handoff orders successors, holds account/scoped billing limits, and preserves replay/repo invariants", async () => {
  assert.deepEqual(autoHandoffSuccessorOrder([
    { harness: "kimi", sharesSourcePool: false, quotaPace: 0.2 }, { harness: "grok", sharesSourcePool: false },
    { harness: "codex", sharesSourcePool: false, quotaPace: 2.5 }, { harness: "claude-work", sharesSourcePool: true, quotaPace: 3 },
    { harness: "zai", sharesSourcePool: false, quotaPace: 0 }, { harness: "aider", sharesSourcePool: false, quotaPace: 2.5 },
  ]), ["aider", "codex", "grok", "kimi"]);

  const makeRepo = ({ located = {}, successors = ["codex", "grok"], handoff = async () => ({ intentId: "intent-1", state: "waiting" }),
    held = { quotaPoolId: "registration:m1:claude", limitedUntil: "2026-10-01T13:00:00.000Z" }, ownHandoff } = {}) => {
    const calls = { limits: [], handoffs: [] };
    const dir = { cacheMode: "disabled", async transaction(_c, cb) {
      return cb({ async query(s) { calls.limits.push(s.values); return held ? [{ quota_pool_id: held.quotaPoolId, expires_at: held.limitedUntil }] : []; } });
    } };
    const repo = new PostgresRegistrationRebornRepository({ cacheMode: "disabled" }, dir, { spaceId: "space", shardId: "s", placementEpoch: 1 });
    repo.locate = async () => ({ key: { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: "claude" }, handedOff: false, ...located });
    repo.autoHandoffSuccessors = async () => successors;
    repo.messageHandoff = async () => ownHandoff;
    repo.prepareHandoff = async (i) => { calls.handoffs.push(i); return handoff(i); };
    return { repo, calls };
  };
  const input = { commandId: "usage-limit-handoff:n1", actorUserId: "owner", channelId: "channel",
    sourceMessageId: "turn-failure:n1", sourceInstanceId: "instance-1", resetsAt: "2026-10-01T13:00:00Z", prompt: "go" };

  // Alias rejection
  for (const [src, succ] of [["claude", "claude_code"], ["claude_code", "claude"]]) {
    const { repo } = makeRepo({ located: { key: { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: src } } });
    repo.physical = async () => assert.fail();
    await assertControlError(() => PostgresRegistrationRebornRepository.prototype.prepareHandoff.call(repo, { ...input, successorHarness: succ }), { code: "handoff_same_agent" });
  }

  // Usage limit hold & owner-only guard
  const h = makeRepo();
  assert.deepEqual(await h.repo.holdUsageLimit(input), { limitedUntil: "2026-10-01T13:00:00.000Z", quotaPoolId: "registration:m1:claude", usedUp: "account" });
  assert.deepEqual(h.calls.limits, [["owner", "m1", "claude"], [JSON.stringify([{ owner: "owner", pool: "registration:m1:claude" }])], ["owner", "registration:m1:claude", "2026-10-01T13:00:00.000Z"], ["owner", "registration:m1:claude"]]);
  assert.deepEqual(h.calls.handoffs, []);
  assert.equal(await makeRepo({ held: null }).repo.holdUsageLimit(input), undefined);
  const f = makeRepo();
  await assertControlError(() => f.repo.holdUsageLimit({ ...input, actorUserId: "someone-else" }), { code: "forbidden" });
  assert.deepEqual(f.calls.limits, []);

  // Auto handoff search, non-transferable sources, pending, unexpected errors, repo naming
  const autoH = makeRepo({ handoff: async ({ successorHarness }) => {
    if (successorHarness === "codex") throw new RegistrationAccessError("registration_environment_missing", 409);
    return { intentId: "intent-2", state: "waiting" };
  } });
  assert.deepEqual(await autoH.repo.prepareAutoHandoff(input), {
    outcome: "handed_off", successorHarness: "grok", intentId: "intent-2", state: "waiting",
    refusals: [{ harness: "codex", code: "registration_environment_missing" }],
  });
  assert.deepEqual(autoH.calls.limits, []);
  assert.deepEqual(autoH.calls.handoffs.map((c) => [c.successorHarness, c.sourceMessageId, c.commandId]),
    [["codex", "turn-failure:n1", "usage-limit-handoff:n1:codex"], ["grok", "turn-failure:n1", "usage-limit-handoff:n1:grok"]]);

  for (const [located, outcome] of [[{ handedOff: true }, "source_transferred"], [{ routedAs: "management_space" }, "not_transferable"], [{ routedAs: "direct_conversation" }, "not_transferable"]]) {
    const r = makeRepo({ located });
    assert.equal((await r.repo.prepareAutoHandoff(input)).outcome, outcome);
    assert.deepEqual(r.calls.handoffs, []);
  }
  const pending = makeRepo({ handoff: async () => { throw new RegistrationAccessError("reborn_pending", 409); } });
  assert.deepEqual(await pending.repo.prepareAutoHandoff(input), { outcome: "refused", code: "reborn_pending", refusals: [] });
  assert.equal(pending.calls.handoffs.length, 1);
  assert.deepEqual(await makeRepo({ successors: [] }).repo.prepareAutoHandoff(input), { outcome: "no_successor", refusals: [] });
  await assert.rejects(makeRepo({ handoff: async () => { throw new Error("connection reset"); } }).repo.prepareAutoHandoff(input), /connection reset/);
  assert.deepEqual(await makeRepo({ successors: [], located: { remoteRepo: "acme/app" } }).repo.prepareAutoHandoff(input), { outcome: "no_successor", refusals: [], repository: "acme/app" });
  assert.equal((await makeRepo({ located: { remoteRepo: "acme/app" } }).repo.prepareAutoHandoff(input)).repository, undefined);

  // Own message replay vs other message refusal
  const own = { entityId: "instance-2", intentId: "intent-1", state: "spawned", reused: true };
  const done = makeRepo({ located: { handedOff: true }, ownHandoff: own });
  assert.deepEqual(await done.repo.prepareAutoHandoff(input), { outcome: "handed_off", intentId: "intent-1", state: "spawned", refusals: [] });
  assert.deepEqual(done.calls.handoffs, []);
  assert.deepEqual(await makeRepo({ ownHandoff: { ...own, state: "waiting" }, handoff: async () => { throw new RegistrationAccessError("reborn_pending", 409); } }).repo.prepareAutoHandoff(input),
    { outcome: "handed_off", intentId: "intent-1", state: "waiting", refusals: [] });
  assert.deepEqual(await PostgresRegistrationRebornRepository.prototype.prepareHandoff.call(makeRepo({ located: { handedOff: true }, ownHandoff: own }).repo, { ...input, successorHarness: "codex" }), own);
  const other = makeRepo({ located: { handedOff: true } });
  assert.equal((await other.repo.prepareAutoHandoff(input)).outcome, "source_transferred");
  await assertControlError(() => PostgresRegistrationRebornRepository.prototype.prepareHandoff.call(other.repo, { ...input, successorHarness: "codex" }), { code: "handoff_source_transferred" });

  // Repo instance locate ignores GitHub connector authorization version
  for (const connectorRepositoryAuthorization of [{ connectionId: "space:github", connectionVersion: 3, repository: "LambdaLabsHQ/xmatrix" }, null, { stale: true }]) {
    const stmts = [];
    const db = { cacheMode: "disabled", async transaction(_c, cb) {
      return cb({ async query(s) {
        stmts.push(s.name);
        return [{ run_id: "run-1", channel_instance_id: 2, owner_user_id: "owner", workspace_canonical_cwd: ".xmatrix-management/k",
          b_space: "space", b_owner: "owner", b_machine: "m1", b_harness: "claude",
          metadata_json: { remoteRepo: "LambdaLabsHQ/xmatrix", managedWorkspaceKey: "k", connectorRepositoryAuthorization } }];
      } });
    } };
    const r = new PostgresRegistrationRebornRepository(db, { cacheMode: "disabled" }, { spaceId: "space", shardId: "s", placementEpoch: 1 }, async () => assert.fail());
    for (const op of ["reborn", "handoff"]) {
      const loc = await PostgresRegistrationRebornRepository.prototype.locate.call(r, input, op);
      assert.equal(loc.remoteRepo, "LambdaLabsHQ/xmatrix");
      assert.equal(Object.hasOwn(loc, "repositoryAuthorization"), false);
    }
    assert.deepEqual(stmts, ["registration_reborn_predecessor_v3", "registration_reborn_predecessor_v3"]);
  }

  // Billing refusal: account vs scoped
  const b1 = makeRepo();
  assert.equal((await b1.repo.holdUsageLimit({ ...input, resetsAt: undefined, billingRefusal: true })).usedUp, "account");
  assert.deepEqual(b1.calls.limits.slice(1), [[JSON.stringify([{ owner: "owner", pool: "registration:m1:claude" }])], ["owner", "registration:m1:claude"], ["owner", "registration:m1:claude"]]);
  const b2 = makeRepo({ located: {
    key: { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: "cursor" }, preferredRuntimeModel: "gemini-4-neon",
    instanceModels: [{ id: "default", model: "default", displayName: "Auto", isDefault: true, quotaScopes: ["Auto"] },
      { id: "gemini-4-neon", model: "gemini-4-neon", displayName: "Gemini 4 Neon", quotaScopes: ["API"] }],
  } });
  const scopedRes = await b2.repo.holdUsageLimit({ ...input, resetsAt: undefined, billingRefusal: true, scopedBillingRefusal: true });
  assert.deepEqual([scopedRes.usedUp, scopedRes.scope], ["scope", "API"]);
  assert.deepEqual(b2.calls.limits[2], ["owner", "registration:m1:claude", "API"]);
});
