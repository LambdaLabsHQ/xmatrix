import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeControlError } from "@xmatrix/db";
import { finalizeMachineRunTerminalReportsWith } from "../src/machine-run-terminal-finalizer.ts";

function report(runId, eventType = "machine_run_exited") {
  return { runId, eventType, ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "machine",
    hostId: "host", channelId: "channel", connectionEpoch: 7, requestId: `request-${runId}`,
    payload: { runId, executionKey: `execution-${runId}` }, attempts: 1, leaseOwner: "worker" };
}

function fixture(claimed, port = {}) {
  const events = [], settlements = [];
  const repository = {
    pruneFinalized: async () => { events.push("prune"); return 0; },
    claim: async () => claimed,
    settle: async (input) => { settlements.push({ runId: input.report.runId, finalized: input.finalized,
      ...(input.errorCode ? { errorCode: input.errorCode } : {}) }); },
  };
  const effects = {
    commitLifecycle: async (value) => { events.push(`lifecycle:${value.runId}`); return {}; },
    terminateInstance: async (instanceId) => { events.push(`terminate:${instanceId}`); },
    ...port,
  };
  return { events, settlements, run: () => finalizeMachineRunTerminalReportsWith(repository, effects, "channel-1") };
}

test("a report is finalized only after its lifecycle commits and its ended Instances close", async () => {
  const f = fixture([report("run-1", "machine_stop_result")], {
    commitLifecycle: async (value) => {
      f.events.push(`lifecycle:${value.runId}`);
      return { terminalInstanceIds: ["instance-1"] };
    },
  });
  assert.equal(await f.run(), 1);
  assert.deepEqual(f.events, ["prune", "lifecycle:run-1", "terminate:instance-1"]);
  assert.deepEqual(f.settlements, [{ runId: "run-1", finalized: true }]);
});

test("one failing report retries alone and never blocks the others", async () => {
  const f = fixture([report("run-1"), report("run-2")], {
    commitLifecycle: async (value) => {
      if (value.runId === "run-1") throw new Error("Lifecycle unavailable");
      f.events.push(`lifecycle:${value.runId}`);
      return {};
    },
  });
  assert.equal(await f.run(), 1);
  assert.deepEqual(f.settlements.sort((a, b) => a.runId.localeCompare(b.runId)), [
    { runId: "run-1", finalized: false, errorCode: "Lifecycle unavailable" },
    { runId: "run-2", finalized: true },
  ]);
});

test("only a valid committed Instance list closes sockets", async () => {
  const f = fixture([report("run-1")], {
    commitLifecycle: async () => ({ terminalInstanceIds: ["valid", null] }),
  });
  assert.equal(await f.run(), 0);
  assert.ok(!f.events.some((event) => event.startsWith("terminate:")), "validate the whole list before any close");
  assert.match(f.settlements[0].errorCode, /Invalid authoritative terminal Instance list/);
});

test("permanent lifecycle authority rejections settle finalized instead of retrying forever", async () => {
  const rejections = [
    ["run-not-owned", new RuntimeControlError("not_found", 404, "Machine lifecycle Run is not owned by this principal")],
    ["channel-gone", new RuntimeControlError("not_found", 404, "Lifecycle Channel not found")],
    ["wrong-machine", new RuntimeControlError("forbidden", 403, "Machine lifecycle Machine does not match the Run")],
    ["invalid-report", new RuntimeControlError("invalid_runtime_request", 400, "payload is invalid")],
    ["wrong-execution", new RuntimeControlError("conflict", 409, "Machine lifecycle execution key does not match the Run")],
  ];
  const f = fixture(
    [...rejections.map(([id]) => report(id, "machine_stop_result")), report("run-ok")],
    {
      commitLifecycle: async (value) => {
        const match = rejections.find(([id]) => id === value.runId);
        if (match) throw match[1];
        f.events.push(`lifecycle:${value.runId}`);
        return {};
      },
    },
  );
  assert.equal(await f.run(), 1);
  assert.deepEqual(f.events, ["prune", "lifecycle:run-ok"]);
  const settled = new Map(f.settlements.map((entry) => [entry.runId, entry]));
  for (const [id, error] of rejections) {
    assert.deepEqual(settled.get(id), { runId: id, finalized: true, errorCode: error.message });
  }
  assert.deepEqual(settled.get("run-ok"), { runId: "run-ok", finalized: true });
});

test("transient lifecycle errors and placement conflicts still defer with backoff", async () => {
  const transient = [
    ["run-placement-unavailable", new RuntimeControlError("space_placement_unavailable", 503, "Space placement is unavailable", true)],
    ["run-placement-changed", new RuntimeControlError("conflict", 409, "Lifecycle Channel Space placement changed")],
    ["run-server-error", new RuntimeControlError("cached_authority_forbidden", 500, "Machine lifecycle authority requires uncached PostgreSQL")],
  ];
  const f = fixture(transient.map(([id]) => report(id)), {
    commitLifecycle: async (value) => {
      throw transient.find(([id]) => id === value.runId)[1];
    },
  });
  assert.equal(await f.run(), 0);
  const settled = new Map(f.settlements.map((entry) => [entry.runId, entry]));
  for (const [id, error] of transient) {
    assert.deepEqual(settled.get(id), { runId: id, finalized: false, errorCode: error.message });
  }
});
