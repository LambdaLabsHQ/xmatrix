import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { describe } from "node:test";
import { createHash } from "node:crypto";
import { HARNESS_RELEASE_TARGETS_SQL, PostgresMachineControlRepository, readHarnessReleaseTargets } from "../dist/index.js";

/** A daemon route for one Machine, enrolled by its owner. */
async function enrolledDaemon(controls, machineChar) {
  const ownerUserId = "owner", machineId = `machine:${machineChar.repeat(64)}`, hostId = "Workstation";
  const daemonId = `daemon:${createHash("sha256").update(`${ownerUserId}\0${machineId}`).digest("hex")}`;
  const route = { ownerUserId, ownerEmail: "owner@example.test", machineId, hostId, daemonId };
  const principal = { kind: "machine", id: `machine-daemon:${ownerUserId}:${machineId}:${hostId}`,
    ownerUserId, machineId, hostId };
  await controls.command({ ...route, commandId: "enroll", action: "enroll", metadata: {}, capabilities: [],
    payload: { source: "credential-issuance" }, principal: { kind: "user", id: ownerUserId } });
  return { route, principal };
}

describe("machine harness inventory postgres", { concurrency: 3 }, () => {
integration("snapshot inventories persist per connection, never regress and need the capability", async () => {
  const fixture = await isolatedPostgres("harness", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const { route, principal } = await enrolledDaemon(controls, "c");
    const { daemonId } = route;
    const base = Date.now() - 60_000;
    const at = offset => new Date(base + offset * 1_000).toISOString();
    const inventory = (capturedAt, version) => ({ schemaVersion: 1, capturedAt,
      items: [{ id: "claude", installed: true, version, probeStatus: "ok", stderr: "secret" }] });
    const stored = async () => (await client.query(
      "SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1", [daemonId])).rows[0].h;
    const connect = (commandId, capabilities, harnesses) => controls.command({ ...route, commandId, action: "connect",
      capabilities, metadata: { xmatrixDaemonVersion: "0.16.600", ...(harnesses ? { harnesses } : {}) },
      payload: {}, principal });
    const report = (commandId, connectionEpoch, harnessInventory) => controls.command({ ...route, commandId,
      action: "report", eventType: "machine_run_snapshot", connectionEpoch, metadata: {}, capabilities: [], principal,
      payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: connectionEpoch,
        registrySequence: Number(commandId.replace(/\D/gu, "")) || 1, harnessInventory, runs: [] } });

    // Without the capability nothing is written.
    const first = await connect("connect-1", ["machine_quota_probe_v2"]);
    await report("report-1", first.connectionEpoch, inventory(at(1), "1.0.0"));
    assert.equal(await stored(), null);

    // The cached inventory from connect is validated and stripped.
    const second = await connect("connect-2", ["machine_harness_inventory_v1"], inventory(at(2), "1.0.1"));
    assert.deepEqual((await stored()).items, [{ id: "claude", installed: true, version: "1.0.1", probeStatus: "ok" }]);

    await report("report-3", second.connectionEpoch, inventory(at(5), "2.0.0"));
    assert.equal((await stored()).items[0].version, "2.0.0");
    // An older or equal capture never replaces a fresher one.
    await report("report-4", second.connectionEpoch, inventory(at(4), "1.5.0"));
    await report("report-5", second.connectionEpoch, inventory(at(5), "1.6.0"));
    assert.equal((await stored()).items[0].version, "2.0.0");
    // An invalid inventory is dropped without failing the snapshot.
    await report("report-6", second.connectionEpoch, { schemaVersion: 2 });
    assert.equal((await stored()).items[0].version, "2.0.0");

    // A report from a superseded connection cannot write.
    const third = await connect("connect-7", ["machine_harness_inventory_v1"]);
    assert.ok(third.connectionEpoch > second.connectionEpoch);
    await report("report-8", second.connectionEpoch, inventory(at(30), "9.9.9")).catch(() => {});
    assert.notEqual((await stored())?.items?.[0]?.version, "9.9.9");
  } finally { await fixture.close(); }
});

integration("reachability transitions preserve stored harness inventory and resources when carrying stale session metadata", async () => {
  const fixture = await isolatedPostgres("harness_reach", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const { route, principal } = await enrolledDaemon(controls, "f");
    const { daemonId } = route;
    const base = Date.now() - 60_000;
    const at = offset => new Date(base + offset * 1_000).toISOString();
    const initialMetadata = { kind: "daemon", platform: "windows", xmatrixDaemonVersion: "5.1.29" };
    const capabilities = ["machine_harness_inventory_v1", "machine_harness_action_v1"];

    // Initial connect carries no harness inventory yet (first scan runs after connect).
    const connected = await controls.command({ ...route, commandId: "connect-1", action: "connect",
      capabilities, metadata: initialMetadata, payload: {}, principal });
    // Snapshot report records the scanned harness inventory and machine resources.
    const scannedInventory = { schemaVersion: 1, capturedAt: at(10),
      items: [{ id: "antigravity", installed: true, version: "1.6.1", probeStatus: "ok", login: "signed_in" }] };
    const resources = { observedAt: at(10), cpuUsagePercent: 12, cpuLogicalCount: 8, memoryAvailableBytes: 1024, memoryTotalBytes: 4096 };
    await controls.command({ ...route, commandId: "report-1", action: "report",
      eventType: "machine_run_snapshot", connectionEpoch: connected.connectionEpoch,
      metadata: initialMetadata, capabilities, principal,
      payload: { type: "machine_run_snapshot", snapshotComplete: false,
        registryConnectionEpoch: connected.connectionEpoch, registrySequence: 1,
        harnessInventory: scannedInventory, machineResources: resources, runs: [] } });

    const readRow = async () => (await client.query(
      "SELECT status, capabilities_json, metadata_json FROM data.machine_daemons WHERE daemon_id=$1", [daemonId])).rows[0];
    assert.equal((await readRow()).metadata_json.harnesses?.items?.[0]?.id, "antigravity");
    assert.equal((await readRow()).metadata_json.machineResources?.cpuLogicalCount, 8);

    // Disconnect (`unregister`) replays the session's initial handshake metadata under a lean lock:
    // it must transition status to offline without wiping harnesses, resources, or capabilities.
    await controls.command({ ...route, commandId: "unregister-1", action: "unregister",
      connectionEpoch: connected.connectionEpoch, capabilities, metadata: initialMetadata,
      payload: {}, principal });
    const afterUnregister = await readRow();
    assert.equal(afterUnregister.status, "offline");
    assert.deepEqual(afterUnregister.capabilities_json, capabilities);
    assert.equal(afterUnregister.metadata_json.harnesses?.items?.[0]?.id, "antigravity");
    assert.equal(afterUnregister.metadata_json.harnesses?.items?.[0]?.login, "signed_in");
    assert.equal(afterUnregister.metadata_json.machineResources?.cpuLogicalCount, 8);

    // Healing (`confirm-online`) with stale session metadata must also preserve stored metadata.
    await controls.command({ ...route, commandId: "confirm-online-1", action: "confirm-online",
      connectionEpoch: connected.connectionEpoch, capabilities, metadata: initialMetadata,
      payload: {}, principal });
    const afterConfirm = await readRow();
    assert.equal(afterConfirm.status, "online");
    assert.equal(afterConfirm.metadata_json.harnesses?.items?.[0]?.id, "antigravity");
    assert.equal(afterConfirm.metadata_json.machineResources?.cpuLogicalCount, 8);

    // Failed wake delivery (`failed-deliver`) with stale metadata must also preserve stored metadata.
    await controls.command({ ...route, commandId: "failed-deliver-1", action: "failed-deliver",
      connectionEpoch: connected.connectionEpoch, capabilities, metadata: initialMetadata,
      payload: {}, principal: { kind: "user", id: route.ownerUserId } });
    const afterFailedDeliver = await readRow();
    assert.equal(afterFailedDeliver.status, "offline");
    assert.equal(afterFailedDeliver.metadata_json.harnesses?.items?.[0]?.id, "antigravity");
    assert.equal(afterFailedDeliver.metadata_json.machineResources?.cpuLogicalCount, 8);
  } finally { await fixture.close(); }
});

integration("release targets are daemons whose switch is on and whose installed version is not the latest", async () => {
  const fixture = await isolatedPostgres("harness_release", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const { route, principal } = await enrolledDaemon(controls, "d");
    const { ownerUserId, machineId, daemonId } = route;
    await controls.command({ ...route, commandId: "connect", action: "connect", principal, payload: {},
      capabilities: ["machine_harness_inventory_v1", "machine_harness_release_v1"],
      metadata: { xmatrixDaemonVersion: "0.16.600", harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(),
        items: [
          // Seeing the latest version is not installing it: still a target.
          { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok", latestVersion: "2.0.0", autoUpdate: "enabled" },
          { id: "cursor", installed: true, version: "2026.10.01", probeStatus: "ok", autoUpdate: "enabled" },
          { id: "codex", installed: true, version: "0.1.0", probeStatus: "ok", autoUpdate: "disabled" },
        ] } } });
    const { hostname } = (await client.query(
      "SELECT hostname FROM data.machine_daemons WHERE daemon_id=$1", [daemonId])).rows[0];
    const read = (...releases) => readHarnessReleaseTargets(session, { requestId: `release:${releases.length}`, releases });
    const target = { presetId: "claude", ownerUserId, ownerEmail: "owner@example.test", machineId,
      hostId: hostname ?? "", daemonId };

    assert.deepEqual(await read({ presetId: "claude", version: "2.0.0" }), [target]);
    assert.deepEqual(await read({ presetId: "claude", version: "1.0.0" }), []);
    // A switch that is off is never a target, and a preset the daemon lacks names none.
    assert.deepEqual(await read({ presetId: "codex", version: "9.0.0" }, { presetId: "claude", version: "2.0.0" },
      { presetId: "gemini", version: "1.0.0" }), [target]);
    // A preset without a registry has no version to compare.
    assert.deepEqual(await read({ presetId: "cursor" }), [{ ...target, presetId: "cursor" }]);
    assert.deepEqual(await read(), []);
    // Every watched preset at once stays within the client's result bound.
    const many = Array.from({ length: 40 }, (_, index) => ({ presetId: `preset-${index}`, version: "1.0.0" }));
    assert.deepEqual(await read(...many, { presetId: "claude", version: "2.0.0" }), [target]);
  } finally { await fixture.close(); }
});

integration("release targets probe the release notices, not a Machine's command history", async () => {
  const fixture = await isolatedPostgres("harness_release_index", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const { route, principal } = await enrolledDaemon(controls, "e");
    const { ownerUserId, machineId } = route;
    await controls.command({ ...route, commandId: "connect", action: "connect", principal, payload: {},
      capabilities: ["machine_harness_inventory_v1", "machine_harness_release_v1"],
      metadata: { xmatrixDaemonVersion: "0.16.600", harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(),
        items: [{ id: "claude", installed: true, version: "1.0.0", probeStatus: "ok", autoUpdate: "enabled" }] } } });
    // Closed history dominates the table: a busy Machine has thousands of
    // older release notices, none of them inside the repeat interval.
    await client.query(`INSERT INTO data.machine_daemon_commands
        (command_id,owner_user_id,machine_id,command_type,payload_json,status,attempts,version,created_at,updated_at)
      SELECT 'history-'||n,$1,$2,'harness_action',
        jsonb_build_object('presetId','claude','action','release'),'completed',1,1,
        now()-interval '30 days',now()-interval '30 days'
      FROM generate_series(1,40000) n`, [ownerUserId, machineId]);
    await client.query("ANALYZE data.machine_daemon_commands");
    const plan = (await client.query(`EXPLAIN (FORMAT JSON) ${HARNESS_RELEASE_TARGETS_SQL}`,
      ["machine_harness_release_v1", ["claude", "cursor"], ["2.0.0", ""], "30 minutes", 500, "24 hours"]))
      .rows[0]["QUERY PLAN"][0].Plan;
    const nodes = function* (node) { yield node; for (const child of node.Plans ?? []) yield* nodes(child); };
    const commands = [...nodes(plan)].filter(node => node["Relation Name"] === "machine_daemon_commands");
    assert.deepEqual([...new Set(commands.map(node => node["Index Name"] ?? node["Node Type"]))],
      ["machine_daemon_commands_harness_release_idx"],
      "reading release targets must not scan a Machine's command history");
    // The repeat window bounds the probe itself: with it only a filter, every
    // probe read the Machine's whole release history (XMATRIX-HUB-BD).
    assert.ok(commands.every(node => /created_at/.test(node["Index Cond"] ?? "")),
      "the repeat window must be an index condition, not a filter over release history");
  } finally { await fixture.close(); }
});
});
