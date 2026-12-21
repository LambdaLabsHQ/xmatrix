import assert from "node:assert/strict";
import { AgentInstanceRuntimeTransport } from "../../src/runtime-transport/agent-instance-port.ts";
import { RelayRuntimeLive } from "../../src/relay-runtime.ts";
import { RelayRuntimeProductCallbackAdapter } from "../../src/runtime-transport/relay-runtime-product-adapter.ts";
import { HumanRuntimeTransport } from "../../src/runtime-transport/human-port.ts";
import { MachineDaemonRuntimeTransport } from "../../src/runtime-transport/machine-daemon-port.ts";
import { agentInstanceAttachment, FakeSocket } from "./runtime-transport.mjs";

export function cellWithAgents(ownerUserId, specs) {
  const agentTransport = new AgentInstanceRuntimeTransport({});
  const sockets = new Map();
  for (const spec of specs) {
    const socket = new FakeSocket();
    assert.equal(agentTransport.rehydrate(socket, agentInstanceAttachment({
      principal: {
        ownerUserId,
        agentId: spec.agentId,
        agentName: spec.agentName,
        spaceId: "sp-1",
        runId: `${spec.instanceId}#1`,
        executionKey: `exec-${spec.instanceId}`,
        channelId: "ch-1",
        machineId: `machine:${ownerUserId}`,
      },
      run: {
        instanceId: spec.instanceId,
        channelInstanceId: spec.channelInstanceId,
        status: "running",
        instanceStatus: spec.status ?? "idle",
      },
      ...(spec.lastSeenAt ? { lastSeenAt: spec.lastSeenAt } : {}),
      ...(spec.connectedAt ? { connectedAt: spec.connectedAt } : {}),
    })), true);
    sockets.set(spec.instanceId, socket);
  }
  const cell = Object.create(RelayRuntimeLive.prototype);
  cell.productAdapter = new RelayRuntimeProductCallbackAdapter(
    { getWebSockets: () => [], acceptWebSocket() {} },
    new HumanRuntimeTransport({}),
    agentTransport,
    new MachineDaemonRuntimeTransport({}),
  );
  return { cell, sockets };
}
