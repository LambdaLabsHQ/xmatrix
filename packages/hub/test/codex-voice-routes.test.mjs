import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { MACHINE_CODEX_VOICE_CAPABILITY } from "@xmatrix/protocol";

import {
  registerCodexVoiceRoutes,
  selectOwnerCodexVoiceAvailability,
} from "../src/index-routes-codex-voice.ts";

const spaceId = "space-1";
const sessionId = "00000000-0000-4000-8000-000000000002";
const controlId = "voice:00000000-0000-4000-8000-000000000001";

function codexDaemon(overrides = {}) {
  return {
    id: "daemon:laptop",
    email: "owner@example.test",
    name: "Laptop",
    machineName: "Laptop",
    machineId: "machine:laptop",
    hostId: "laptop.local",
    status: "online",
    lastSeenAt: "2026-12-02T19:30:00.000Z",
    capabilities: [MACHINE_CODEX_VOICE_CAPABILITY],
    metadata: {
      harnesses: {
        schemaVersion: 1,
        capturedAt: "2026-12-02T19:29:00.000Z",
        items: [{ id: "codex", installed: true, version: "0.173.0", probeStatus: "ok", login: "signed_in" }],
      },
    },
    ...overrides,
  };
}

function createApp(user, { daemons = [codexDaemon()], member = true, initialVoice = null, accountExists = true } = {}) {
  const calls = [];
  let storedVoice = initialVoice;
  const app = new Hono();
  registerCodexVoiceRoutes(app, {
    authenticate: async () => user,
    isSpaceMember: async () => member,
    daemons: async () => {
      calls.push({ name: "daemons" });
      return daemons;
    },
    issue: async (_env, input) => {
      calls.push({ name: "issue", input });
      return { ok: true };
    },
    status: async (_env, ownerUserId, id) => {
      calls.push({ name: "status", input: { ownerUserId, controlId: id } });
      return ownerUserId === "owner"
        ? { controlId: id, status: "ready", sessionId, action: "start", sdpAnswer: "v=0\r\n" }
        : { status: "missing" };
    },
    readPreference: async (_env, userId) => {
      calls.push({ name: "readPreference", input: { userId } });
      return accountExists ? { voice: storedVoice } : null;
    },
    writePreference: async (_env, userId, voice) => {
      calls.push({ name: "writePreference", input: { userId, voice } });
      if (!accountExists) return false;
      storedVoice = voice;
      return true;
    },
  });
  return {
    calls,
    status: () => app.request(`/api/spaces/${spaceId}/voice/codex/status`, {}, {}),
    post: (body) => app.request(`/api/spaces/${spaceId}/voice/codex/actions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }, {}),
    get: (id) => app.request(`/api/spaces/${spaceId}/voice/codex/actions/${encodeURIComponent(id)}`, {}, {}),
    getPreference: () => app.request("/api/me/codex-voice", {}, {}),
    putPreference: (body) => app.request("/api/me/codex-voice", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }, {}),
  };
}

test("availability picks the caller's own online signed-in Codex machine and explains unavailable states", () => {
  assert.deepEqual(selectOwnerCodexVoiceAvailability([codexDaemon()]), {
    available: true,
    machineId: "machine:laptop",
    machineName: "Laptop",
    daemonId: "daemon:laptop",
  });

  assert.equal(selectOwnerCodexVoiceAvailability([]).reason, "no_codex_machine");
  assert.equal(
    selectOwnerCodexVoiceAvailability([codexDaemon({ status: "offline" })]).reason,
    "codex_machine_offline",
  );
  assert.equal(
    selectOwnerCodexVoiceAvailability([codexDaemon({ capabilities: [] })]).reason,
    "daemon_upgrade_required",
  );
  assert.equal(
    selectOwnerCodexVoiceAvailability([
      codexDaemon({
        metadata: {
          harnesses: {
            schemaVersion: 1,
            capturedAt: "2026-12-02T19:29:00.000Z",
            items: [{ id: "codex", installed: true, version: "0.173.0", probeStatus: "ok", login: "signed_out" }],
          },
        },
      }),
    ]).reason,
    "codex_not_signed_in",
  );
});

test("availability prefers reachable low-latency Codex machines over unreachable or unanswered ones and returns failover candidates", () => {
  const now = Date.parse("2026-12-09T21:00:00.000Z");
  const observedAt = "2026-12-09T20:55:00.000Z";
  const networkWithCodex = (codex) => ({
    observedAt,
    target: "cloudflare-speed",
    protocol: "https",
    attempts: 10,
    failures: 0,
    latencyMedianMs: 40,
    latencyP95Ms: 80,
    harnesses: { codex: { observedAt, protocol: "https", ...codex } },
  });

  const unreachableWorkstation = codexDaemon({
    id: "daemon:workstation",
    name: "Workstation",
    machineName: "Workstation",
    machineId: "machine:workstation",
    lastSeenAt: "2026-12-09T20:59:59.000Z",
    metadata: {
      ...codexDaemon().metadata,
      machineResources: { network: networkWithCodex({ attempts: 6, failures: 6 }) },
    },
  });
  const healthyServer = codexDaemon({
    id: "daemon:studio-server",
    name: "Studio Server",
    machineName: "Studio Server",
    machineId: "machine:studio-server",
    lastSeenAt: "2026-12-09T20:59:00.000Z",
    metadata: {
      ...codexDaemon().metadata,
      machineResources: {
        network: networkWithCodex({ attempts: 6, failures: 0, latencyMedianMs: 11, latencyP95Ms: 45 }),
      },
    },
  });
  const healthyLaptop = codexDaemon({
    id: "daemon:laptop",
    name: "Laptop",
    machineName: "Laptop",
    machineId: "machine:laptop",
    lastSeenAt: "2026-12-09T20:59:50.000Z",
    metadata: {
      ...codexDaemon().metadata,
      machineResources: {
        network: networkWithCodex({ attempts: 6, failures: 0, latencyMedianMs: 240, latencyP95Ms: 255 }),
      },
    },
  });
  const unmeasuredBox = codexDaemon({
    id: "daemon:box",
    name: "Box",
    machineName: "Box",
    machineId: "machine:box",
    lastSeenAt: "2026-12-09T20:59:55.000Z",
  });
  const silentBox = codexDaemon({
    id: "daemon:silent",
    name: "Silent",
    machineName: "Silent",
    machineId: "machine:silent",
    lastSeenAt: "2026-12-09T20:59:58.000Z",
    unansweredSince: "2026-12-09T20:58:00.000Z",
    metadata: {
      ...codexDaemon().metadata,
      machineResources: {
        network: networkWithCodex({ attempts: 6, failures: 0, latencyMedianMs: 5, latencyP95Ms: 10 }),
      },
    },
  });

  const recentlyFailedVoiceBox = codexDaemon({
    id: "daemon:flaky-voice",
    name: "Flaky Voice",
    machineName: "Flaky Voice",
    machineId: "machine:flaky-voice",
    lastSeenAt: "2026-12-09T20:59:59.500Z",
    codexVoiceFailedAt: "2026-12-09T20:59:00.000Z",
    metadata: {
      ...codexDaemon().metadata,
      machineResources: {
        network: networkWithCodex({ attempts: 6, failures: 0, latencyMedianMs: 4, latencyP95Ms: 8 }),
      },
    },
  });

  const result = selectOwnerCodexVoiceAvailability(
    [unreachableWorkstation, silentBox, recentlyFailedVoiceBox, unmeasuredBox, healthyLaptop, healthyServer],
    undefined,
    now,
  );
  assert.equal(result.available, true);
  assert.equal(result.machineId, "machine:studio-server");
  assert.deepEqual(
    result.candidates?.map((c) => c.machineId),
    ["machine:studio-server", "machine:laptop", "machine:box", "machine:flaky-voice", "machine:workstation", "machine:silent"],
  );
});

test("a Space member with their own online Codex machine starts voice and polls status; non-members and Agent Runs are refused", async () => {
  const owner = createApp({ id: "owner" });
  const statusRes = await owner.status();
  assert.equal(statusRes.status, 200);
  assert.equal((await statusRes.json()).available, true);

  const postRes = await owner.post({
    sessionId,
    action: "start",
    sdpOffer: "v=0\r\n",
  });
  assert.equal(postRes.status, 202);
  // One status call + one action post = 2 daemon list reads total (never double-queried on POST).
  assert.equal(owner.calls.filter((c) => c.name === "daemons").length, 2);
  const posted = await postRes.json();
  assert.match(posted.controlId, /^voice:[0-9a-f-]{36}$/u);
  const issued = owner.calls.find((c) => c.name === "issue").input;
  assert.equal(issued.commandType, "codex_voice");
  assert.equal(issued.ownerUserId, "owner");
  assert.equal(issued.machineId, "machine:laptop");
  assert.equal(issued.payload.type, "machine_codex_voice");

  const pollRes = await owner.get(controlId);
  assert.equal(pollRes.status, 200);
  assert.equal((await pollRes.json()).sdpAnswer, "v=0\r\n");

  const agent = createApp({ id: "agent-run:1", agentRun: { ownerUserId: "owner", runId: "r1" } });
  assert.equal((await agent.status()).status, 403);
  assert.equal((await agent.post({ sessionId, action: "stop" })).status, 403);

  const outsider = createApp({ id: "outsider" }, { member: false });
  assert.equal((await outsider.status()).status, 403);
  assert.equal((await outsider.post({ sessionId, action: "stop" })).status, 403);

  const noCodex = createApp({ id: "owner" }, { daemons: [] });
  assert.equal((await noCodex.post({ sessionId, action: "start", sdpOffer: "v=0\r\n" })).status, 409);
  assert.equal((await owner.get("logs:00000000-0000-4000-8000-000000000001")).status, 404);
});

test("signed-in humans can read, save, and clear their Codex voice preference; Agent Runs and invalid names are refused", async () => {
  const owner = createApp({ id: "owner" });
  const initialRes = await owner.getPreference();
  assert.equal(initialRes.status, 200);
  assert.deepEqual(await initialRes.json(), { voice: null });

  const saveRes = await owner.putPreference({ voice: "juniper" });
  assert.equal(saveRes.status, 200);
  assert.deepEqual(await saveRes.json(), { voice: "juniper" });
  assert.deepEqual(await (await owner.getPreference()).json(), { voice: "juniper" });

  const clearRes = await owner.putPreference({ voice: null });
  assert.equal(clearRes.status, 200);
  assert.deepEqual(await clearRes.json(), { voice: null });

  assert.equal((await owner.putPreference({ voice: "Not Valid" })).status, 400);
  assert.equal((await owner.putPreference({})).status, 400);

  const listRes = await owner.post({ sessionId, action: "list_voices" });
  assert.equal(listRes.status, 202);
  assert.equal(owner.calls.at(-1).input.payload.action, "list_voices");

  const agent = createApp({ id: "agent-run:1", agentRun: { ownerUserId: "owner", runId: "r1" } });
  assert.equal((await agent.getPreference()).status, 403);
  assert.equal((await agent.putPreference({ voice: "cove" })).status, 403);

  const missing = createApp({ id: "missing" }, { accountExists: false });
  assert.equal((await missing.getPreference()).status, 404);
  assert.equal((await missing.putPreference({ voice: "cove" })).status, 404);
});
