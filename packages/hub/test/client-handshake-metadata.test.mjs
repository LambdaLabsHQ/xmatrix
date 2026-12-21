import test from "node:test";
import assert from "node:assert/strict";
import {
  CLIENT_COMPATIBILITY_POLICY,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
} from "@xmatrix/protocol";
import { HUMAN_CLIENT_WORKING_PRESENCE } from "@xmatrix/protocol/connections/human";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";
import {
  parseHumanHibernationAttachment,
} from "../src/runtime-transport/human-hibernation.ts";
import {
  parseAgentInstanceHibernationAttachment,
  serializeAgentInstanceHibernationAttachment,
} from "../src/runtime-transport/agent-instance-hibernation.ts";
import {
  HUMAN_HUB_CAPABILITIES,
  resolveHubHandshakeIdentity,
} from "../src/runtime-transport/hub-handshake-metadata.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";

function createFakeSocket() {
  const sent = [];
  let closed = null;
  let attachment = undefined;
  return {
    sent,
    get closed() { return closed; },
    send(data) { sent.push(JSON.parse(data)); },
    close(code, reason) { closed = { code, reason }; },
    serializeAttachment(value) { attachment = value; },
    deserializeAttachment() { return attachment; },
  };
}

test("resolveHubHandshakeIdentity derives canonical version and releaseChannel cleanly", () => {
  assert.deepEqual(
    resolveHubHandshakeIdentity({ XMATRIX_RELEASE_CHANNEL: "beta" }, "xmatrix-v4.16.1-beta.344"),
    { hubVersion: "4.16.1-beta.344", hubReleaseChannel: "beta" },
  );
  assert.deepEqual(
    resolveHubHandshakeIdentity(
      { XMATRIX_RELEASE_CHANNEL: "beta", XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421" },
      "xmatrix-v4.16.1-beta.344",
    ),
    { hubVersion: "4.16.1-beta.421", hubReleaseChannel: "beta" },
  );
  assert.deepEqual(
    resolveHubHandshakeIdentity({ XMATRIX_RELEASE_CHANNEL: "stable" }, "xmatrix-v4.16.1"),
    { hubVersion: "4.16.1", hubReleaseChannel: "stable" },
  );
  assert.deepEqual(
    resolveHubHandshakeIdentity({}, undefined),
    { hubReleaseChannel: "dev" },
  );
});

test("PostgresHumanPort returns bidirectional hubVersion, hubReleaseChannel, and hubCapabilities", async () => {
  const port = new PostgresHumanPort({
    authenticate: async () => ({ id: "u-1", email: "u@example.com", name: "User" }),
    readHistory: async () => ({ messages: [], hasMore: false }),
    hubIdentity: { hubVersion: "4.16.1-beta.344", hubReleaseChannel: "beta" },
  });
  const auth = await port.authenticate({ token: "valid-token", requestId: "req-1" });
  assert.equal(auth.connected.type, "human_connected");
  assert.equal(auth.connected.hubVersion, "4.16.1-beta.344");
  assert.equal(auth.connected.hubReleaseChannel, "beta");
  assert.deepEqual(auth.connected.hubCapabilities, [...HUMAN_HUB_CAPABILITIES]);
  assert.ok(auth.connected.hubCapabilities?.includes(HUB_CAPABILITY_CHANNEL_DOCUMENT_V1));
  assert.ok(auth.connected.hubCapabilities?.includes(HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1));
});

test("HumanRuntimeTransport normalizes coarse platform, drops raw device fingerprints, and preserves releaseChannel across hibernation", async () => {
  const user = { id: "u-1", email: "u@example.com", name: "User" };
  const transport = new HumanRuntimeTransport({
    authenticate: async (message) => ({
      user,
      connected: {
        type: "human_connected",
        requestId: message.requestId,
        user,
        hubVersion: "4.16.1-beta.344",
        hubReleaseChannel: "beta",
        hubCapabilities: [...HUMAN_HUB_CAPABILITIES],
      },
    }),
    focusChannel: async () => undefined,
  });

  const normalizedSocket = createFakeSocket();
  transport.accept(normalizedSocket);
  await transport.handleFrame(normalizedSocket, JSON.stringify({
    type: "human_connect",
    requestId: "r-1",
    token: "tok",
    device: {
      client: "web",
      label: "web",
      platform: "MacIntel",
      version: "5.1.4-beta.1",
      protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
      capabilities: [HUMAN_CLIENT_WORKING_PRESENCE, HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN],
    },
  }));
  const connectedFrame = normalizedSocket.sent.find((f) => f.type === "human_connected");
  assert.equal(connectedFrame?.hubVersion, "4.16.1-beta.344");
  assert.equal(connectedFrame?.hubReleaseChannel, "beta");

  const session = transport.session(normalizedSocket);
  assert.equal(session?.platform, "macos");
  assert.equal(session?.releaseChannel, "beta");
  assert.equal(session?.workingPresenceCharSpan, true);

  const attachment = transport.hibernationAttachment(normalizedSocket);
  const restored = parseHumanHibernationAttachment(attachment);
  assert.equal(restored?.session.platform, "macos");
  assert.equal(restored?.session.releaseChannel, "beta");
  assert.equal(restored?.session.workingPresenceCharSpan, true);

  // Raw device model / user-agent fingerprint must be dropped rather than kept.
  const fingerprintSocket = createFakeSocket();
  transport.accept(fingerprintSocket);
  await transport.handleFrame(fingerprintSocket, JSON.stringify({
    type: "human_connect",
    requestId: "r-2",
    token: "tok",
    device: {
      client: "web",
      platform: "Mozilla/5.0 (CustomHardware-Serial-9999)",
      version: "5.0.2",
      protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
    },
  }));
  const fpSession = transport.session(fingerprintSocket);
  assert.equal(fpSession?.platform, undefined);
  assert.equal(fpSession?.releaseChannel, "stable");
});

test("AgentInstance hibernation preserves normalized clientPlatform and clientReleaseChannel", () => {
  const now = new Date().toISOString();
  const attachment = serializeAgentInstanceHibernationAttachment({
    principal: {
      ownerUserId: "u-1",
      agentId: "a-1",
      agentName: "codex",
      spaceId: "s-1",
      runId: "r-1",
      executionKey: "exec-1",
      channelId: "ch-1",
      machineId: "m-1",
      hostId: "",
    },
    run: {
      runId: "r-1",
      agentId: "a-1",
      instanceId: "inst-1",
      executionKey: "exec-1",
      channelId: "ch-1",
      machineId: "m-1",
      hostId: "",
      status: "running",
      instanceStatus: "online",
    },
    connectedAt: now,
    lastSeenAt: now,
    clientVersion: "4.16.1-beta.339",
    clientPlatform: "linux",
    clientReleaseChannel: "beta",
    clientProtocolVersion: 1,
    clientCapabilities: [HUB_CAPABILITY_CHANNEL_DOCUMENT_V1],
  });
  const restored = parseAgentInstanceHibernationAttachment(attachment);
  assert.equal(restored?.session.clientPlatform, "linux");
  assert.equal(restored?.session.clientReleaseChannel, "beta");
});

test("agentRunHttpRouteAllowed admits blockless channel document read, patch, and cursor routes", () => {
  const run = {
    runId: "r-1",
    agentId: "a-1",
    agentName: "antigravity",
    ownerUserId: "u-1",
    spaceId: "s-1",
    channelId: "ch-1",
    executionKey: "exec-1",
    machineId: "m-1",
    hostId: "",
    instanceId: "inst-1",
    permissions: [],
  };
  const req = (method, path) => new Request(`https://hub.test${path}`, { method });
  assert.equal(agentRunHttpRouteAllowed(req("GET", "/api/channels/ch-1/document"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("GET", "/api/channels/ch-1/document/comments"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("GET", "/api/channels/ch-1/document/comments/thread/attachments/file"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/patch"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/cursor"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/comments"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/comments/cmt-1"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/transactions/undo"), run), true);
  assert.equal(agentRunHttpRouteAllowed(req("GET", "/api/channels/ch-1/document/transactions/undo"), run), false);
  assert.equal(agentRunHttpRouteAllowed(req("POST", "/api/channels/ch-1/document/transactions/undo/all"), run), false);
  assert.equal(agentRunHttpRouteAllowed(req("DELETE", "/api/channels/ch-1/document"), run), false);
});
