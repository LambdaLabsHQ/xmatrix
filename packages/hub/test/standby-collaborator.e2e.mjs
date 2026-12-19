import assert from "node:assert/strict";
import test from "node:test";
import { HUB_ROUTES, MACHINE_WARM_STANDBY_CAPABILITY } from "@xmatrix/protocol";
import {
  MOCK_TOKEN, REGISTERED_DAEMON_CAPABILITIES, connectDaemon, createSpace, json,
  randomUUID, registerTestAgent, startMockUserHubWorker, testMachine,
} from "./agent-launch-postgres.fixture.mjs";

// The UI cannot tell whether the Hub asked a daemon for a model turn.
// Check the actual socket command and how the draft consumes its live report.
test("Space entry warms only the process and a new draft sees the daemon's ready slot", async () => {
  const worker = await startMockUserHubWorker({ id: randomUUID(), name: "Owner", email: "owner@example.com" });
  let daemon;
  try {
    const { id: spaceId } = await createSpace(worker, "Standby");
    const machine = testMachine("standby");
    daemon = await connectDaemon(worker, { ...machine,
      capabilities: [...REGISTERED_DAEMON_CAPABILITIES, MACHINE_WARM_STANDBY_CAPABILITY] });
    await registerTestAgent(worker, { token: MOCK_TOKEN, spaceId, machineId: machine.machineId });
    const post = (url, body) => worker.fetch(url, {
      method: "POST", headers: { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const prep = await post(HUB_ROUTES.space_standby_prepare(spaceId), { warm: true, prewarmInference: true });
    assert.equal(prep.status, 204, await prep.text());
    const hint = await daemon.inbox.waitFor(message => message.type === "machine_warm_standby", "prepare slot");
    assert.equal(hint.prewarmInference, false);
    assert.equal(hint.spaceId, spaceId);
    assert.equal(hint.machineId, machine.machineId);
    assert.equal(hint.agentName, "codex");
    daemon.ws.send(JSON.stringify({ type: "machine_standby_status", slots: [{
      spaceId, harness: "codex", agentName: hint.agentName, phase: "ready", startedAt: new Date().toISOString(),
    }] }));
    await daemon.request({ type: "ping" });
    const draft = await json(await post(HUB_ROUTES.space_standby_collaborator(spaceId), { warm: true }));
    assert.equal(draft.collaborator.machineId, machine.machineId);
    assert.equal(draft.collaborator.standbyState, "ready");
    assert.equal(draft.warmRequested, undefined);
  } finally {
    daemon?.ws.close();
    await worker.stop();
  }
});
