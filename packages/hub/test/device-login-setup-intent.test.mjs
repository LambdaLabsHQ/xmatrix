import assert from "node:assert/strict";
import test from "node:test";
import {
  deviceApproveGateStatus,
  deviceWaitingRequestStatus,
  setupIntentAttachStatus,
  setupIntentPhase,
} from "@xmatrix/core-mbt";
import { DeviceAuthBroker } from "../src/device-auth.ts";
import { DeviceAuthRedemptionCoordinator } from "../src/device-auth-redemption.ts";

const OWNER_TOKEN = "device-login-unit-owner-token";
const OWNER_ID = "device-login-unit-owner";

function createInMemoryDeviceBroker(extraEnv = {}) {
  const store = new Map();
  const storage = {
    async get(key) {
      if (Array.isArray(key)) {
        const result = new Map();
        for (const item of key) {
          if (store.has(item)) result.set(item, structuredClone(store.get(item)));
        }
        return result;
      }
      return store.has(key) ? structuredClone(store.get(key)) : undefined;
    },
    async put(keyOrEntries, value) {
      if (typeof keyOrEntries === "string") {
        store.set(keyOrEntries, structuredClone(value));
      } else {
        for (const [k, v] of Object.entries(keyOrEntries)) {
          store.set(k, structuredClone(v));
        }
      }
    },
    async delete(key) {
      if (Array.isArray(key)) {
        for (const item of key) store.delete(item);
        return key.length;
      }
      return store.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const result = new Map();
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix)) result.set(k, structuredClone(v));
      }
      return result;
    },
  };
  const broker = Object.create(DeviceAuthBroker.prototype);
  broker.ctx = { storage };
  broker.env = {
    APP_URL: "https://app.example",
    XMATRIX_MOCK_AUTH_TOKEN: OWNER_TOKEN,
    XMATRIX_MOCK_AUTH_USER_ID: OWNER_ID,
    XMATRIX_MOCK_AUTH_EMAIL: "owner@example.test",
    XMATRIX_MOCK_AUTH_NAME: "Unit Owner",
    ...extraEnv,
  };
  broker.redemptionCoordinator = new DeviceAuthRedemptionCoordinator();
  broker.attemptPruneCursor = undefined;
  broker.lastPrunedAt = Date.now();

  const call = async (path, body = {}, { bearer } = {}) => {
    const response = await broker.fetch(new Request(`https://hub.example${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(body),
    }));
    const payload = await response.json().catch(() => null);
    return { status: response.status, body: payload };
  };
  return { broker, call };
}

test("device login waiting/decline/approve state machine matches Z3-proved gates with no code oracle", async () => {
  // Direct formal gate boundary checks.
  assert.equal(deviceWaitingRequestStatus({ exists: false, expired: false, codeMatches: true, isPending: true }), 404);
  assert.equal(deviceWaitingRequestStatus({ exists: true, expired: true, codeMatches: true, isPending: true }), 404);
  assert.equal(deviceWaitingRequestStatus({ exists: true, expired: false, codeMatches: false, isPending: true }), 404);
  assert.equal(deviceWaitingRequestStatus({ exists: true, expired: false, codeMatches: true, isPending: false }), 409);
  assert.equal(deviceWaitingRequestStatus({ exists: true, expired: false, codeMatches: true, isPending: true }), 200);
  assert.equal(deviceApproveGateStatus({ exists: true, expired: true, codeMatches: true, ownerMatches: true, otherUserApproved: false }), 410);
  assert.equal(deviceApproveGateStatus({ exists: true, expired: false, codeMatches: false, ownerMatches: true, otherUserApproved: false }), 403);
  assert.equal(deviceApproveGateStatus({ exists: true, expired: false, codeMatches: true, ownerMatches: false, otherUserApproved: false }), 404);
  assert.equal(deviceApproveGateStatus({ exists: true, expired: false, codeMatches: true, ownerMatches: true, otherUserApproved: true }), 409);

  // Full broker lifecycle: describe, decline, repeated expired polls, refused post-decline approve.
  const { call } = createInMemoryDeviceBroker();
  const started = await call("/internal/device-auth/start", { hostname: "studio-mac", platform: "darwin" });
  assert.equal(started.status, 200);
  const { deviceCode, userCode } = started.body;

  assert.equal((await call("/internal/device-auth/describe", { deviceCode, userCode: "AAAA-AAAA" })).status, 404);
  assert.equal((await call("/internal/device-auth/decline", { deviceCode, userCode: "AAAA-AAAA" })).status, 404);

  const described = await call("/internal/device-auth/describe", { deviceCode, userCode });
  assert.equal(described.status, 200);
  assert.equal(described.body.hostname, "studio-mac");
  assert.equal(described.body.platform, "darwin");
  assert.ok(Date.parse(described.body.createdAt) > 0);

  assert.equal((await call("/internal/device-auth/decline", { deviceCode, userCode })).status, 200);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const ended = await call("/internal/device-auth/token", { deviceCode });
    assert.equal(ended.body.status, "expired");
    assert.equal(ended.body.error, "This sign-in was declined in the browser.");
  }
  assert.equal((await call("/internal/device-auth/approve", { deviceCode, userCode }, { bearer: OWNER_TOKEN })).status, 410);
  assert.equal((await call("/internal/device-auth/describe", { deviceCode, userCode })).status, 404);

  // Approved sign-in can no longer be declined.
  const second = await call("/internal/device-auth/start", {});
  assert.equal((await call("/internal/device-auth/approve", {
    deviceCode: second.body.deviceCode, userCode: second.body.userCode,
  }, { bearer: OWNER_TOKEN })).status, 200);
  assert.equal((await call("/internal/device-auth/decline", {
    deviceCode: second.body.deviceCode, userCode: second.body.userCode,
  })).status, 409);
  assert.equal((await call("/internal/device-auth/token", { deviceCode: second.body.deviceCode })).body.status, "approved");
});

test("setup intent links one terminal at a time, enforces owner/code gates, and frees slot on decline", async () => {
  assert.equal(setupIntentAttachStatus({ intentExists: false, hasPendingTerminal: false }), 404);
  assert.equal(setupIntentAttachStatus({ intentExists: true, hasPendingTerminal: true }), 409);
  assert.equal(setupIntentAttachStatus({ intentExists: true, hasPendingTerminal: false }), 200);
  assert.equal(setupIntentPhase({ hasMachine: false, daemonFound: false, hasTerminal: false, terminalApproved: false }), "waiting");
  assert.equal(setupIntentPhase({ hasMachine: false, daemonFound: false, hasTerminal: true, terminalApproved: false }), "approval");
  assert.equal(setupIntentPhase({ hasMachine: false, daemonFound: false, hasTerminal: true, terminalApproved: true }), "connecting");
  assert.equal(setupIntentPhase({ hasMachine: true, daemonFound: false, hasTerminal: true, terminalApproved: true }), "connecting");
  assert.equal(setupIntentPhase({ hasMachine: true, daemonFound: true, hasTerminal: true, terminalApproved: true }), "connected");

  const { call } = createInMemoryDeviceBroker();
  const created = await call("/internal/setup-intent/create", { ownerUserId: OWNER_ID, spaceId: "space-1" });
  assert.equal(created.status, 200);
  const { intentId } = created.body.intent;
  assert.match(intentId, /^[a-f0-9]{32}$/u);

  const stale = await call("/internal/device-auth/start", { setupIntentId: "0".repeat(32) });
  assert.equal(stale.status, 404);
  assert.equal(stale.body.code, "setup_intent_expired");

  const started = await call("/internal/device-auth/start", {
    setupIntentId: intentId, hostname: "daniel-laptop\u0007", platform: "linux-x64",
  });
  assert.equal(started.status, 200);
  const waitingRead = await call("/internal/setup-intent/read", { ownerUserId: OWNER_ID, intentId });
  assert.equal(waitingRead.status, 200);
  assert.equal(waitingRead.body.terminal.hostname, "daniel-laptop");
  assert.equal(waitingRead.body.terminal.platform, "linux-x64");
  assert.equal(waitingRead.body.terminal.approved, false);

  // Single terminal mutual exclusion.
  const busy = await call("/internal/device-auth/start", { setupIntentId: intentId });
  assert.equal(busy.status, 409);
  assert.equal(busy.body.code, "setup_intent_busy");

  // Wrong code and foreign owner are refused.
  assert.equal((await call("/internal/setup-intent/approve", {
    ownerUserId: OWNER_ID, intentId, userCode: "AAAA-AAAA",
  }, { bearer: OWNER_TOKEN })).status, 403);
  assert.equal((await call("/internal/setup-intent/read", { ownerUserId: "foreign-user", intentId })).status, 404);

  // Approve -> terminal receives approved session -> machine attachment accepted.
  assert.equal((await call("/internal/setup-intent/approve", {
    ownerUserId: OWNER_ID, intentId, userCode: started.body.userCode,
  }, { bearer: OWNER_TOKEN })).status, 200);
  const afterApprove = await call("/internal/setup-intent/read", { ownerUserId: OWNER_ID, intentId });
  assert.equal(afterApprove.body.terminal.approved, true);
  assert.equal((await call("/internal/device-auth/token", { deviceCode: started.body.deviceCode })).body.status, "approved");
  const machine = await call("/internal/setup-intent/machine", {
    ownerUserId: OWNER_ID, intentId, machineId: "machine-unit-1",
  });
  assert.equal(machine.status, 200);
  assert.equal(machine.body.intent.machineId, "machine-unit-1");

  // Declining a waiting terminal frees the setup intent for a new terminal.
  const intent2 = (await call("/internal/setup-intent/create", { ownerUserId: OWNER_ID, spaceId: "space-1" })).body.intent;
  const first = await call("/internal/device-auth/start", { setupIntentId: intent2.intentId });
  assert.equal(first.status, 200);
  assert.equal((await call("/internal/setup-intent/decline", { ownerUserId: OWNER_ID, intentId: intent2.intentId })).status, 200);
  assert.equal((await call("/internal/device-auth/token", { deviceCode: first.body.deviceCode })).status, 404);
  const again = await call("/internal/device-auth/start", { setupIntentId: intent2.intentId });
  assert.equal(again.status, 200);
});
