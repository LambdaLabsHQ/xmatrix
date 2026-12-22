import assert from "node:assert/strict";
import { RelayRuntimeLive } from "../../src/relay-runtime.ts";
import { AgentInstanceRuntimeTransport } from "../../src/runtime-transport/agent-instance-port.ts";
import { HumanRuntimeTransport } from "../../src/runtime-transport/human-port.ts";
import { MachineDaemonRuntimeTransport } from "../../src/runtime-transport/machine-daemon-port.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../../src/runtime-transport/production-product-port-factory.ts";
import {
  createRelayRuntimeProductAdapter,
  RelayRuntimeProductCallbackAdapter,
} from "../../src/runtime-transport/relay-runtime-product-adapter.ts";
import { recordingRuntimeNamespace } from "./runtime-namespace.mjs";
import { agentInstanceAttachment, AttachedSocket, FakeSocket } from "./runtime-transport.mjs";

export const silentAuthority = () => ({
  async authenticate() { throw new Error("unexpected authenticate"); },
  async refresh() { throw new Error("unexpected refresh"); },
  async execute() { throw new Error("unexpected execute"); },
  async disconnected() {},
});

export function humanAttachment(
  userId,
  { focusedChannelId = null, capable = false, workingPresence = false, liveBlockDraft = false, presenceCoverage = false } = {},
) {
  const at = new Date().toISOString();
  return {
    version: 1,
    domain: "human",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: {
      user: { id: userId, email: `${userId}@example.test` },
      connectedAt: at,
      lastSeenAt: at,
      focusedChannelId,
      deviceClient: "web",
      clientVersion: "5.0.2",
      clientProtocolVersion: 2,
      ...(capable ? { instanceLive: true } : {}),
      ...(workingPresence ? { workingPresence: true } : {}),
      ...(liveBlockDraft ? { liveBlockDraft: true } : {}),
      ...(presenceCoverage ? { presenceCoverage: true } : {}),
    },
  };
}

export function personSocket(userId, options = {}) {
  return new AttachedSocket(humanAttachment(userId, { focusedChannelId: "channel-1", capable: true, ...options }));
}

export function instanceSocket(ownerUserId, instanceId, { capable = true } = {}) {
  return new AttachedSocket(
    agentInstanceAttachment({
      principal: { ownerUserId, runId: `run-${instanceId}` },
      run: { instanceId },
      session: capable ? { clientCapabilities: ["live_output_v1"] } : {},
    }),
  );
}

export function daemonAttachment({ expiresAt, session = {}, principal = {} } = {}) {
  const now = new Date().toISOString();
  return {
    version: 1,
    domain: "machine_daemon",
    expiresAt: expiresAt ?? new Date(Date.now() + 60_000).toISOString(),
    session: {
      principal: { ownerUserId: "owner-1", ownerEmail: "owner-1@example.test", machineId: "machine-1", hostId: "host-1", ...principal },
      connectionEpoch: 1,
      displayName: "Workstation",
      clientVersion: "1.0.350",
      clientProtocolVersion: 2,
      capabilities: [],
      machineMetadata: {},
      connectedAt: now,
      lastSeenAt: now,
      ...session,
    },
  };
}

export function createCallbackCell(human, agent, daemon) {
  const cell = Object.create(RelayRuntimeLive.prototype);
  cell.productAdapter = new RelayRuntimeProductCallbackAdapter(
    { getWebSockets: () => [], acceptWebSocket() {} },
    human ?? new HumanRuntimeTransport({}),
    agent ?? new AgentInstanceRuntimeTransport({}),
    daemon ?? new MachineDaemonRuntimeTransport({}),
  );
  return cell;
}

export function createHumanCell(userId, options = {}) {
  const human = new HumanRuntimeTransport({});
  const socket = new FakeSocket();
  assert.equal(human.rehydrate(socket, humanAttachment(userId, options)), true);
  return { human, socket };
}

export function createRuntimeEnv(cells, calls = []) {
  return {
    calls,
    env: {
      RELAY_RUNTIME: recordingRuntimeNamespace(calls, (name, request) => (cells.get(name) ?? createCallbackCell()).fetch(request)),
    },
  };
}

export function createRuntimeCells({ owners = ["owner-1"], readers = ["viewer-1", "owner-1"], readOnlyReaders = [], resolveAgentWaiting } = {}) {
  const cells = new Map();
  const calls = [];
  const reads = [];
  const background = [];
  const env = {
    RELAY_RUNTIME: recordingRuntimeNamespace(calls, (name, request) => cells.get(name)?.fetch(request) ?? Response.json({ granted: false })),
  };
  return {
    reads,
    cell(ownerUserId, sockets) {
      const cell = Object.create(RelayRuntimeLive.prototype);
      const production = createProductionRelayRuntimeProductPortFactory(env, {
        readChannel: async (channelId, userId, purpose) => {
          reads.push([channelId, userId, purpose]);
          if (channelId !== "channel-1" || !readers.includes(userId)) return undefined;
          return {
            canWrite: !readOnlyReaders.includes(userId),
            openChannelHumanMemberIdsBySpace: {},
            channel: {
              id: channelId,
              spaceId: "space-1",
              name: "c",
              mode: "open",
              memberPresence: Object.fromEntries(
                owners.map((owner) => [
                  `agent-of-${owner}`,
                  {
                    kind: "agent",
                    label: "Agent",
                    registration: { ownerUserId: owner, machineId: "machine-1", harness: "codex" },
                    instances: [{ id: `instance-of-${owner}`, channelId, status: "idle" }],
                  },
                ]),
              ),
            },
          };
        },
        readHistory: async () => { throw new Error("unexpected history"); },
        readViewers: async (channelId) => (channelId === "channel-1" ? readers : []),
        analytics: { writeDataPoint() {} },
        scheduleBackground: (task) => background.push(task),
        runtimeSelf: { cellName: () => `user-${ownerUserId}`, fetch: () => { throw new Error("unexpected self request"); } },
        ...(resolveAgentWaiting ? { resolveAgentWaiting } : {}),
      });
      cell.productAdapter = createRelayRuntimeProductAdapter({ getWebSockets: () => sockets, acceptWebSocket() {} }, {
        ...production,
        human: silentAuthority,
        agentInstance: () => ({ ...silentAuthority(), async execute() { return { frames: [] }; } }),
        machineDaemon: silentAuthority,
      });
      cells.set(`user-${ownerUserId}`, cell);
      return {
        cell,
        send: (socket, type, fields) => cell.productAdapter.webSocketMessage(socket, JSON.stringify({ type, ...fields })),
        watch(socket, channelId = "channel-1") { return this.send(socket, "user_watch_channel_live", { requestId: "watch", channelId }); },
        write(socket, fields) {
          return this.send(socket, "live_output", { channelId: "channel-1", seq: 1, segmentId: "segment-1", state: "writing", ...fields });
        },
      };
    },
    async settled() { while (background.length) await background.shift(); },
    requests: (path) => calls.filter((call) => new URL(call.request.url).pathname === path),
    cellsAsked: () => calls.map((call) => call.cell),
  };
}

export function memoryLiveWatchStorage() {
  const store = new Map();
  return {
    async get(key) { return store.get(key); },
    async put(key, value) { store.set(key, structuredClone(value)); },
    async delete(key) { return store.delete(key); },
  };
}
