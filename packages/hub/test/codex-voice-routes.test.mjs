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

function createApp(user, { daemons = [codexDaemon()], member = true } = {}) {
  const calls = [];
  const app = new Hono();
  registerCodexVoiceRoutes(app, {
    authenticate: async () => user,
    isSpaceMember: async () => member,
    daemons: async () => daemons,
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
