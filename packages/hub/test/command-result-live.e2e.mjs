import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { RETIRED_AGENT_CONTROL_NOTICE } from "@xmatrix/protocol";

import { bearerJsonRequest } from "./support/bearer-json-request.mjs";
import { startPgHubWorker } from "./agent-launch-postgres.fixture.mjs";

const OWNER = { token: "command-result-owner-token", id: "command-result-owner", email: "command-result-owner@example.com" };

/* Imperative chat control commands (`/effort`, `/model`, `/stop`, etc.) are
   retired and answered with a declarative-control notice; declarative
   reconfigure runs via `POST /api/channels/:id/collaborators/reconcile`. */
test("retired imperative /effort message emits notice and declarative reconcile reports structured outcome", async () => {
  const worker = await startPgHubWorker({ vars: {
    XMATRIX_MOCK_AUTH_USERS: JSON.stringify({ [OWNER.token]: { id: OWNER.id, email: OWNER.email, name: "Owner" } }),
  } });
  try {
    const request = (path, init) => bearerJsonRequest(worker, OWNER.token, path, init);
    const space = await request("/api/spaces", { method: "POST", body: JSON.stringify({ name: `command-result-${randomUUID()}` }) });
    assert.equal(space.response.status, 200, JSON.stringify(space.payload));
    const channel = await request("/api/channels", { method: "POST",
      body: JSON.stringify({ spaceId: space.payload.space.id, name: "command-result", mode: "open" }) });
    assert.equal(channel.response.status, 200, JSON.stringify(channel.payload));
    const channelId = channel.payload.channel.id;

    const sent = await request(`/api/channels/${encodeURIComponent(channelId)}/messages`, {
      method: "POST", body: JSON.stringify({ body: "@claude:1 /effort", clientMessageId: randomUUID() }) });
    assert.equal(sent.response.status, 200, JSON.stringify(sent.payload));
    assert.deepEqual(sent.payload.commandRefusals, [RETIRED_AGENT_CONTROL_NOTICE]);

    const history = await request(`/api/channels/${encodeURIComponent(channelId)}/history?limit=20`);
    assert.ok(
      history.payload.messages.some((message) => message.body === RETIRED_AGENT_CONTROL_NOTICE),
      "retired imperative command receives a declarative guidance notice",
    );

    const reconciled = await request(`/api/channels/${encodeURIComponent(channelId)}/collaborators/reconcile`, {
      method: "POST",
      body: JSON.stringify({
        action: { kind: "reconfigure", target: "claude:1", effort: "high" },
        requestId: randomUUID(),
      }),
    });
    assert.equal(reconciled.response.status, 200, JSON.stringify(reconciled.payload));
    assert.equal(reconciled.payload.ok, false);
    assert.equal(reconciled.payload.applied[0]?.status, "error");
  } finally {
    await worker.stop();
  }
});
