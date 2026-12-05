// PostgreSQL-backed lifecycle launch fixture.
//
// After the :new/:once retirement, a lifecycle mention must use the tagged
// `@auto` grammar, which routes through the PostgreSQL routing/launch
// authorities. This fixture starts the scoped test worker with those
// authorities on PostgreSQL with the same legacy fact-materialization fences
// production uses, plus a controlled local Jev decision
// model, so lifecycle tests cross the real authorized launch path instead of
// the removed suffix grammar.
//
// There is no non-PostgreSQL fallback: without XMATRIX_TEST_POSTGRES_URL the
// fixture throws instead of skipping, so a missing database can never look
// like a pass.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  MOCK_TOKEN,
  connectAgent,
  json,
  postChannelMessage,
  randomUUID,
  runAgentConnection,
  startHubWorker,
} from "./agent-mention-spawn.fixture.mjs";

import { Client } from "pg";
import {
  REGISTERED_DAEMON_CAPABILITIES,
  admitRegisteredSpawn,
  authenticatedUserId,
  inPostgresTransaction,
  isSpawnOf,
  registerTestAgent,
} from "./registration-launch.fixture.mjs";
import { registerFileScopedWorkerStop, registerWorkerMockUsers } from "./e2e-utils.mjs";
import { startInProcessPgHubWorker } from "./support/in-process-hub.mjs";

export { REGISTERED_DAEMON_CAPABILITIES, admitRegisteredSpawn, isSpawnOf, registerTestAgent };

/** The authenticated Human's id, as the Hub knows it. */
export function testUserId(worker, token = MOCK_TOKEN) {
  return authenticatedUserId(worker, token);
}

const hubDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function sharedTestPostgresUrl() {
  const url = process.env.XMATRIX_TEST_POSTGRES_URL?.trim();
  if (!url) {
    throw new Error(
      "agent-launch-postgres fixture requires XMATRIX_TEST_POSTGRES_URL; the tagged launch authority is PostgreSQL-only and must not be skipped",
    );
  }
  return url;
}

/** The running PostgreSQL worker's own database (test files start one worker at a time). */
let workerDatabaseUrl;

/** The database the running PostgreSQL worker, and every helper beside it, reads and writes. */
export function testPostgresUrl() {
  return workerDatabaseUrl ?? sharedTestPostgresUrl();
}

function databaseIdentifier(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/u.test(name)) throw new Error(`Unsupported test database name: ${name}`);
  return `"${name}"`;
}

async function onMaintenanceDatabase(body) {
  const url = new URL(sharedTestPostgresUrl());
  url.pathname = "/postgres";
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try { return await body(client); } finally { await client.end(); }
}

/**
 * Each worker gets a private database cloned from the migrated test template.
 *
 * The Agent Launch coordinator (like every PostgreSQL sweep) is a singleton
 * that owns every eligible row in its database. Workers sharing one database
 * therefore claim each other's fresh Launches; the claimant cannot reach the
 * owner's daemon socket, settles the Launch daemon-offline and defers it 30s,
 * and the owning test times out waiting for its spawn.
 */
const WORKER_TEMPLATE_CLONE_LOCK_KEY = 0x786d6175;

export async function createTestWorkerDatabase() {
  const shared = new URL(sharedTestPostgresUrl());
  const template = process.env.XMATRIX_TEST_POSTGRES_TEMPLATE?.trim() ||
    decodeURIComponent(shared.pathname.slice(1));
  const name = `xmatrix_hub_worker_${randomUUID().replaceAll("-", "")}`;
  await onMaintenanceDatabase(async (client) => {
    await client.query("SELECT pg_advisory_lock($1)", [WORKER_TEMPLATE_CLONE_LOCK_KEY]);
    try {
      await client.query(`CREATE DATABASE ${databaseIdentifier(name)} TEMPLATE ${databaseIdentifier(template)}`);
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [WORKER_TEMPLATE_CLONE_LOCK_KEY]);
    }
  });
  const url = new URL(shared);
  url.pathname = `/${name}`;
  return {
    url: url.toString(),
    drop: () => onMaintenanceDatabase(client => client.query(
      `DROP DATABASE IF EXISTS ${databaseIdentifier(name)} WITH (FORCE)`)),
  };
}

const SHARED_TEST_ENV_VAR_KEYS = new Set([
  "XMATRIX_MOCK_AUTH_TOKEN",
  "XMATRIX_MOCK_AUTH_USER_ID",
  "XMATRIX_MOCK_AUTH_EMAIL",
  "XMATRIX_MOCK_AUTH_NAME",
  "XMATRIX_MOCK_AUTH_AVATAR_URL",
  "XMATRIX_MOCK_AUTH_USERS",
  "BETTER_AUTH_JWKS_URL",
  "PLATFORM_ADMIN_EMAILS",
  "PLATFORM_ADMIN_SPACE_ID",
  "SUPPORT_SPACE_ID",
  "XMATRIX_TEST_TURN_RETRY_DELAY_MS",
  "GITHUB_API_BASE_URL",
  "GITHUB_APP_ID",
  "GITHUB_APP_PRIVATE_KEY",
  "GITHUB_WEBHOOK_SECRET",
]);

function sharedWorkerPayloadFromVars(vars) {
  const entries = Object.entries(vars).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return null;
  const filtered = {};
  for (const [key, value] of entries) {
    if (!SHARED_TEST_ENV_VAR_KEYS.has(key) || typeof value !== "string") return null;
    filtered[key] = value;
  }
  const userMap = new Map();
  if (filtered.XMATRIX_MOCK_AUTH_USERS) {
    const parsed = JSON.parse(filtered.XMATRIX_MOCK_AUTH_USERS);
    for (const [token, user] of Object.entries(parsed)) {
      if (typeof user?.id === "string") userMap.set(token, user.id);
    }
  } else if (filtered.XMATRIX_MOCK_AUTH_TOKEN) {
    userMap.set(filtered.XMATRIX_MOCK_AUTH_TOKEN, filtered.XMATRIX_MOCK_AUTH_USER_ID || "mock-user");
  }
  return { body: { vars: filtered }, userMap };
}

/**
 * Start the scoped test worker with PostgreSQL launch authorities and the
 * controlled local Jev decision model (candidate_0).
 */
export async function startPgHubWorker({ vars = {}, _bypassShared = false, _forceInProcess = false } = {}) {
  if (_forceInProcess || (!_bypassShared && process.env.XMATRIX_HUB_IN_PROCESS_HTTP_E2E === "1")) {
    const database = await createTestWorkerDatabase();
    const worker = await startInProcessPgHubWorker({ vars, database });
    const url = database.url;
    workerDatabaseUrl = url;
    const stop = worker.stop.bind(worker);
    Object.defineProperty(worker, "stop", {
      configurable: true,
      value: async (...args) => {
        try { return await stop(...args); } finally {
          if (workerDatabaseUrl === url) workerDatabaseUrl = undefined;
        }
      },
    });
    return worker;
  }
  if (!_bypassShared && process.env.XMATRIX_HUB_SHARED_E2E_WORKER === "1") {
    const sharedPayload = sharedWorkerPayloadFromVars(vars);
    if (sharedPayload) return borrowSharedMockUserWorker(sharedPayload);
  }
  const database = await createTestWorkerDatabase();
  const url = database.url;
  const prebundledEntry = process.env.XMATRIX_HUB_PREBUNDLED_PG_ENTRY;
  const prebundledConfig = process.env.XMATRIX_HUB_PREBUNDLED_PG_CONFIG;
  let configPath;
  let entrypoint;
  let bundle;
  if (prebundledEntry && prebundledConfig) {
    configPath = prebundledConfig;
    entrypoint = prebundledEntry;
    bundle = false;
  } else {
    const directory = mkdtempSync(join(tmpdir(), "xmatrix-hub-pg-fixture-"));
    configPath = join(directory, "wrangler.toml");
    const decisionModel = resolve(hubDir, "test/fixtures/local-routing-decision.mjs");
    writeFileSync(
      configPath,
      `${readFileSync(join(hubDir, "wrangler.test.toml"), "utf8")}\n[alias]\n` +
        `"@xmatrix/decision-model" = ${JSON.stringify(decisionModel)}\n`,
    );
    entrypoint = resolve(hubDir, "src/index-scoped-authority-test.ts");
  }
  let worker;
  try {
    worker = await startHubWorker({
      config: configPath,
      entrypoint,
      ...(bundle !== undefined ? { bundle } : {}),
      vars: {
        AUTH_AUTHORITY: "postgres",
        SCOPED_CONTROL_FACT_MATERIALIZATION: "suppressed",
        CHANNEL_FAMILY_FACT_MATERIALIZATION: "suppressed",
        RELAY_POSTGRES: { connectionString: url },
        RELAY_POSTGRES_SHARD_ID: "shard-0",
        JEV_AI_GATEWAY_API_KEY: "local-fixture-not-a-provider-credential",
        ...vars,
      },
    });
  } catch (error) {
    await database.drop().catch(() => undefined);
    throw error;
  }
  workerDatabaseUrl = url;
  worker.postgresUrl = url;
  const stop = worker.stop.bind(worker);
  Object.defineProperty(worker, "stop", {
    configurable: true,
    value: async (...args) => {
      try { return await stop(...args); } finally {
        if (workerDatabaseUrl === url) workerDatabaseUrl = undefined;
        await database.drop();
      }
    },
  });
  return worker;
}

/** The Space a Channel belongs to. */
export async function channelSpaceId(channelId) {
  return (await inTestTransaction(tx => tx.query({ text: "SELECT space_id FROM data.channels WHERE channel_id=$1",
    values: [channelId] })))[0].space_id;
}

/**
 * Create the daemon, directory, Channel and registration a tagged `@auto`
 * launch needs. The registration names the directory, so it is an eligible
 * candidate for a `harness:`+`machine:`+`pwd:` launch.
 */
export async function createPgSpawnableScenario(
  worker,
  { agentName, harness = "codex", unique = randomUUID(), spaceId } = {},
) {
  if (harness !== "codex") throw new Error("This lifecycle fixture currently supports only the Codex backend");
  const auth = { Authorization: `Bearer ${MOCK_TOKEN}` };
  const hostId = `pg-launch-host-${unique}`;
  const machineId = `machine:pg-launch-${unique}`;
  const canonicalCwd = `/tmp/xmatrix-pg-launch-${unique}`;

  const workspace = await createWorkspace(worker, { machineId, hostId, canonicalCwd,
    displayName: `pg-launch-${unique}`, runtime: harness });
  const channelId = (await createClosedChannel(worker, `pg-launch-${unique}`, MOCK_TOKEN, spaceId))?.id;
  if (typeof channelId !== "string") throw new Error("channel id missing");

  const daemon = await connectDaemon(worker, { machineId, hostId });
  const resolvedSpaceId = spaceId ?? await channelSpaceId(channelId);
  const registration = await registerTestAgent(worker, { token: MOCK_TOKEN, spaceId: resolvedSpaceId,
    ownerUserId: await testUserId(worker), machineId, hostId, harness, displayName: agentName,
    canonicalCwd });

  return { auth, workspace, channelId, daemon, registration, machineId, hostId, canonicalCwd };
}

/** One Hub-defined `xmatrix` command as the bearer of `token`: what the CLI would print. */
export async function runHubCommand(worker, token, argv) {
  const response = await worker.fetch("/api/cli/commands/run", { method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ argv }) });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

export async function answerNornRequest(worker, token, requestRef, text, outcome = "answered") {
  const response = await worker.fetch("/api/norn/requests/answer", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ requestRef, outcome, text }),
  });
  return { status: response.status, body: await response.json() };
}

export async function askNornQuestion(worker, token, payload) {
  const response = await worker.fetch("/api/norn/requests/ask", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

/** Post a tagged `@auto` launch of a harness in a registered directory. */
export function postAutoLaunch(worker, { channelId, harness = "codex", machineId, canonicalCwd }, prompt, token = MOCK_TOKEN) {
  return postChannelMessage(worker, token, channelId,
    `@auto harness:${harness} machine:${machineId} pwd:"${canonicalCwd}" ${prompt}`);
}

/**
 * Launch one Run of the scenario's registration with a tagged `@auto`
 * mention and admit its spawn as the daemon does. Returns the spawn command,
 * the Run credential and the body an Agent Instance connects with.
 */
export async function launchScenarioRun(worker, scenario, prompt = "Start test Agent Run.") {
  const { daemon, channelId, registration, machineId, hostId, canonicalCwd } = scenario;
  const spawn = daemon.inbox.waitFor(message => message.channelId === channelId && isSpawnOf(message, registration),
    `registered spawn in ${channelId}`);
  await postAutoLaunch(worker, { channelId, harness: registration.harness, machineId, canonicalCwd }, prompt);
  const command = await spawn;
  const token = await admitRegisteredSpawn(worker, daemon, command);
  return { command, token, body: { identityId: command.identityId, name: command.agentName,
    agentType: command.runtime || registration.harness, metadata: { tool: command.runtime || registration.harness,
      machineId, hostId, workspaceMachineId: command.workspace?.machineId, workspaceCwd: command.workspace?.canonicalCwd,
      cwd: command.workspace?.canonicalCwd, canonicalCwd: command.workspace?.canonicalCwd, runId: command.runId,
      executionKey: command.executionKey, autoJoinChannelId: channelId, instanceId: command.instanceId } } };
}

/** One transaction on the test database, shaped like the authority's. */
export function inTestTransaction(body) {
  return inPostgresTransaction(testPostgresUrl(), body);
}

let sharedMockUserWorkerPromise = null;

async function borrowSharedMockUserWorker({ body, userMap }) {
  if (!sharedMockUserWorkerPromise) {
    sharedMockUserWorkerPromise = startPgHubWorker({
      _bypassShared: true,
      _forceInProcess: process.env.XMATRIX_HUB_IN_PROCESS_SHARED_E2E === "1",
      vars: {
        XMATRIX_MOCK_AUTH_TOKEN: MOCK_TOKEN,
        XMATRIX_MOCK_AUTH_USER_ID: "shared-e2e-bootstrap-user",
        XMATRIX_MOCK_AUTH_EMAIL: "shared-e2e-bootstrap@example.test",
        XMATRIX_MOCK_AUTH_NAME: "Shared E2E Bootstrap",
      },
    });
    registerFileScopedWorkerStop(async () => {
      const pending = sharedMockUserWorkerPromise;
      sharedMockUserWorkerPromise = null;
      if (pending) {
        const active = await pending.catch(() => null);
        if (active) await active.stop();
      }
    });
  }
  const real = await sharedMockUserWorkerPromise;
  const switchResponse = await real.fetch("/__test/mock-auth-identity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (switchResponse.status !== 200) {
    throw new Error(`Failed to switch shared mock user identity: ${switchResponse.status} ${await switchResponse.text()}`);
  }
  workerDatabaseUrl = real.postgresUrl;
  let borrowedStop = async () => {};
  const localProps = new Map();
  const borrowed = new Proxy(real, {
    get(target, prop) {
      if (prop === "stop") return borrowedStop;
      if (localProps.has(prop)) return localProps.get(prop);
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
    set(target, prop, value) {
      if (prop === "stop") {
        borrowedStop = value;
        return true;
      }
      localProps.set(prop, value);
      return true;
    },
    defineProperty(target, prop, descriptor) {
      if (prop === "stop") {
        if ("value" in descriptor && typeof descriptor.value === "function") {
          borrowedStop = descriptor.value;
          return true;
        }
      }
      if ("value" in descriptor) {
        localProps.set(prop, descriptor.value);
        return true;
      }
      return Reflect.defineProperty(target, prop, descriptor);
    },
  });
  registerWorkerMockUsers(borrowed, userMap);
  return borrowed;
}

/** PostgreSQL worker with one explicit mock Human identity. */
export function startMockUserHubWorker({ id, email, name, token = MOCK_TOKEN, vars = {} }) {
  return startPgHubWorker({ vars: {
    XMATRIX_MOCK_AUTH_TOKEN: token, XMATRIX_MOCK_AUTH_USER_ID: id,
    XMATRIX_MOCK_AUTH_EMAIL: email, XMATRIX_MOCK_AUTH_NAME: name,
    ...vars,
  } });
}

/** A Space the token's Human creates and owns. */
export async function createSpace(worker, name, token = MOCK_TOKEN) {
  return (await json(await worker.fetch("/api/spaces", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ name }),
  }))).space;
}

/** An invite the Space's owner issues. */
export async function inviteToSpace(worker, spaceId, ownerToken, role = "member") {
  return (await json(await worker.fetch(`/api/spaces/${encodeURIComponent(spaceId)}/invites`, {
    method: "POST", headers: { Authorization: `Bearer ${ownerToken}`, "content-type": "application/json" },
    body: JSON.stringify({ role }),
  }))).invite;
}

/** The invited Human accepts the invite and joins its Space. */
export async function acceptSpaceInvite(worker, invite, token) {
  return json(await worker.fetch(`/api/space-invites/${encodeURIComponent(invite.token)}/accept`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` },
  }));
}

/** A fresh machine: its id and the host its daemon reports. */
export function testMachine(slug) {
  const unique = randomUUID();
  return { hostId: `${slug}-host-${unique}`, machineId: `machine:${slug}-${unique}` };
}

/** The connection a Machine Daemon of a CLI that runs registered launches opens. */
export function daemonIdentity({ machineId, hostId, capabilities = REGISTERED_DAEMON_CAPABILITIES }) {
  return { name: `xmatrix-daemon-${hostId}`, agentType: "xmatrix_daemon",
    metadata: { kind: "daemon", machineId, hostId, hostName: hostId, capabilities } };
}

/** Connect the Machine Daemon of a machine as the token's Human. */
export function connectDaemon(worker, machine, token = MOCK_TOKEN) {
  return connectAgent(worker, daemonIdentity(machine), token);
}

const homeSpaces = new WeakMap();

/** The Space a token's Human keeps its test Channels in, created on first use. */
export function homeSpaceId(worker, token = MOCK_TOKEN) {
  const byToken = homeSpaces.get(worker) ?? new Map();
  homeSpaces.set(worker, byToken);
  if (!byToken.has(token)) byToken.set(token, createSpace(worker, "Home", token).then((space) => space.id));
  return byToken.get(token);
}

/** A closed Channel the token's Human creates. */
export async function createClosedChannel(worker, name, token = MOCK_TOKEN, spaceId) {
  return (await json(await worker.fetch("/api/channels", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ spaceId: spaceId ?? await homeSpaceId(worker, token), mode: "closed", name, access: [] }),
  }))).channel;
}

/** A directory the token's Human registers on a machine. */
export async function createWorkspace(worker, { machineId, hostId, canonicalCwd, displayName, runtime = "codex" },
  token = MOCK_TOKEN) {
  return (await json(await worker.fetch("/api/workspaces", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ machineId, hostId, hostName: hostId, canonicalCwd, displayName, runtime }),
  }))).workspace;
}

/** Answer a spawn command over the daemon socket the way the daemon does. */
export function sendSpawnResult(daemon, command, result) {
  daemon.ws.send(JSON.stringify({
    type: "machine_spawn_result",
    requestId: command.requestId,
    launchId: command.launchId,
    instanceId: command.instanceId,
    runId: command.runId,
    executionKey: command.executionKey,
    machineId: command.workspace.machineId,
    canonicalCwd: command.workspace.canonicalCwd,
    channelId: command.channelId,
    agentName: command.agentName,
    identityId: command.identityId,
    relayLease: command.relayLease,
    ...result,
  }));
}

/** A daemon's answer to a stop command, echoing the exact retain/session target it was issued. */
export function stopResultFor(command, result) {
  return {
    type: "machine_stop_result",
    requestId: command.requestId,
    ...(command.resumeSessionKey ? { resumeSessionKey: command.resumeSessionKey } : {}),
    ...(command.worktreeDisposition ? { worktreeDisposition: command.worktreeDisposition } : {}),
    runId: command.runId,
    executionKey: command.executionKey,
    agentId: command.agentId,
    instanceId: command.instanceId,
    relayLease: command.relayLease,
    ...result,
  };
}

/** Answer a stop command over the daemon socket the way the daemon does. */
export function sendStopResult(daemon, command, result) {
  daemon.ws.send(JSON.stringify(stopResultFor(command, result)));
}

/**
 * The owner's Codex harness registered in a Space on a fresh machine whose
 * daemon is connected, with a directory of its own.
 */
export async function registerCodexOnFreshMachine(worker, { ownerUserId, spaceId, slug, displayName,
  launch = { runtime: "codex", backend: "codex-app", runtimeArgs: [] } }) {
  const { hostId, machineId } = testMachine(slug);
  const canonicalCwd = `/tmp/xmatrix-${slug}-${randomUUID()}`;
  const daemon = await connectDaemon(worker, { machineId, hostId });
  await createWorkspace(worker, { machineId, hostId, canonicalCwd, displayName: slug });
  await registerTestAgent(worker, { token: MOCK_TOKEN, spaceId, ownerUserId, machineId, harness: "codex", displayName,
    canonicalCwd, launch });
  return { daemon, machineId, hostId, canonicalCwd };
}

/**
 * A Run of the owner's registered Codex harness, launched by a mention in a
 * fresh closed Channel, admitted, connected and joined to that Channel.
 */
export async function launchMentionedCodexRun(worker, { ownerUserId, slug, displayName, mention, launch }) {
  const channel = await createClosedChannel(worker, `${slug}-${randomUUID()}`);
  const spaceId = await channelSpaceId(channel.id);
  const machine = await registerCodexOnFreshMachine(worker, { ownerUserId, spaceId, slug, displayName, launch });
  const spawn = machine.daemon.inbox.waitFor(message => message.type === "machine_spawn_agent"
    && message.channelId === channel.id, `${displayName} spawn`);
  await postChannelMessage(worker, MOCK_TOKEN, channel.id, mention);
  const command = await spawn;
  const runToken = await admitRegisteredSpawn(worker, machine.daemon, command);
  const agent = await connectAgent(worker, runAgentConnection(command, channel.id, machine), runToken);
  const joined = await agent.request({ type: "join_channel", channelId: channel.id, historyLimit: 0 });
  assert.equal(joined.type, "channel_joined", JSON.stringify(joined));
  return { ...machine, agent, channel, spaceId, command, runToken };
}

/** A registered harness with its own directory on the given machine. */
export async function createRoutableAgent(worker, { token = MOCK_TOKEN, spaceId, ownerUserId, name, machineId, hostId,
  harness = "codex", capabilities = [] }) {
  const canonicalCwd = `/tmp/xmatrix-registered-${randomUUID()}`;
  const workspace = await createWorkspace(worker, { machineId, hostId, canonicalCwd, displayName: name, runtime: harness },
    token);
  const key = await registerTestAgent(worker, { token, spaceId, ownerUserId: ownerUserId ?? await testUserId(worker, token),
    machineId, hostId, harness, displayName: name, canonicalCwd, capabilities });
  return { key, workspace, canonicalCwd };
}

export {
  MOCK_TOKEN,
  connectAgent,
  json,
  postChannelMessage,
  randomUUID,
  startHubWorker,
};
