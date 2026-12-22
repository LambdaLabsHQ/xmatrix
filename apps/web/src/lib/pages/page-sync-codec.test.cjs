const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const Y = require("yjs");
const awarenessProtocol = require("y-protocols/awareness");
const {
  checkCrdtReconnectEpoch,
  clearRemoteAwareness,
  drainMergedYjsUpdates,
  publishLocalAwarenessUser,
  resolveHubWebSocketUrl,
} = require("./page-sync-codec.ts");

test("checkCrdtReconnectEpoch enforces Z3 lineage reset on reconnect mismatch or missing server epoch", () => {
  assert.deepEqual(
    checkCrdtReconnectEpoch({ hasSyncedOnce: false, currentEpoch: null, serverEpoch: "epoch-1" }),
    { action: "continue", nextEpoch: "epoch-1" },
  );
  assert.deepEqual(
    checkCrdtReconnectEpoch({ hasSyncedOnce: true, currentEpoch: "epoch-1", serverEpoch: "epoch-1" }),
    { action: "continue", nextEpoch: "epoch-1" },
  );
  assert.deepEqual(
    checkCrdtReconnectEpoch({ hasSyncedOnce: true, currentEpoch: "epoch-1", serverEpoch: "epoch-2" }),
    { action: "reset_epoch", nextEpoch: "epoch-2" },
  );
  assert.deepEqual(
    checkCrdtReconnectEpoch({ hasSyncedOnce: true, currentEpoch: "epoch-1", serverEpoch: undefined }),
    { action: "reset_epoch", nextEpoch: null },
  );
});

test("publishLocalAwarenessUser revives null parked awareness and clearRemoteAwareness preserves local client", () => {
  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const awarenessA = new awarenessProtocol.Awareness(docA);
  const awarenessB = new awarenessProtocol.Awareness(docB);
  awarenessA.setLocalState(null);
  publishLocalAwarenessUser(awarenessA, { id: "u1", name: "Alice", color: "#3b82f6" });
  assert.deepEqual(awarenessA.getLocalState()?.user, { id: "u1", name: "Alice", color: "#3b82f6", kind: "user" });

  publishLocalAwarenessUser(awarenessB, { id: "u2", name: "Bob", color: "#10b981" });
  const remoteBytes = awarenessProtocol.encodeAwarenessUpdate(awarenessB, [docB.clientID]);
  awarenessProtocol.applyAwarenessUpdate(awarenessA, remoteBytes, "remote");
  assert.equal(awarenessA.getStates().size, 2);

  clearRemoteAwareness(awarenessA, docA, "disconnect");
  assert.deepEqual(Array.from(awarenessA.getStates().keys()), [docA.clientID]);
  awarenessA.destroy();
  awarenessB.destroy();
  docA.destroy();
  docB.destroy();
});

test("drainMergedYjsUpdates merges queued updates and resolveHubWebSocketUrl normalizes ws/wss", () => {
  const doc = new Y.Doc();
  const updates = [];
  doc.on("update", (u) => updates.push(u));
  doc.getText("t").insert(0, "hello ");
  doc.getText("t").insert(6, "world");
  assert.equal(updates.length, 2);

  const merged = drainMergedYjsUpdates(updates);
  assert.ok(merged instanceof Uint8Array);
  assert.equal(updates.length, 0);
  assert.equal(drainMergedYjsUpdates(updates), null);

  const replica = new Y.Doc();
  Y.applyUpdate(replica, merged);
  assert.equal(replica.getText("t").toString(), "hello world");

  const wsUrl = resolveHubWebSocketUrl("/ws/test-session?ticket=1");
  assert.match(wsUrl, /^wss?:\/\/.+\/ws\/test-session\?ticket=1$/u);
  doc.destroy();
  replica.destroy();
});
