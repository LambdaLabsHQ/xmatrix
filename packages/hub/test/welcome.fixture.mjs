import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { personalSpace } from "./owner-worker.mjs";
import { connectDaemon } from "./agent-launch-postgres.fixture.mjs";
import { registerTestAgent } from "./registration-launch.fixture.mjs";

export const personal = personalSpace;

export const welcome = (call, spaceId, options = {}) =>
  call(`/api/spaces/${encodeURIComponent(spaceId)}/welcome`, { method: "POST", ...options });

export async function steps(call, channelId) {
  const { status, body } = await call(`/api/channels/${encodeURIComponent(channelId)}/history?limit=20`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.messages.map((message) => ({ stage: message.metadata?.stage, kind: message.metadata?.kind,
    from: message.from?.label, body: message.body }));
}

export async function withWelcomeAgent(worker, token, spaceId, check) {
  const machineId = `machine:welcome-${randomUUID()}`;
  const hostId = machineId.replace(/^machine:/u, "");
  const daemon = await connectDaemon(worker, { machineId, hostId }, token);
  try {
    await registerTestAgent(worker, { token, spaceId, machineId, displayName: "codex" });
    await check();
  } finally {
    await daemon.close?.();
  }
}
