const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { rejoinDesktopMachine } = require("./rejoin-machine.ts");

// Cross the two independent identity observations with every kind of Hub reply.
// Count effects on the real helper, including on rejected promises.
test("only the same current owner and computer before AND after an accepted rejoin can restart", async (t) => {
  const local = { machineId: "mac" };
  const observations = {
    local,
    swapped: { machineId: "other" },
    missing: {},
    busy: { ...local, sessionHandoff: { userId: "me", daemon: "owner-busy", activeRuns: 2 } },
    differentOwner: { ...local, sessionHandoff: { userId: "someone", daemon: "reloaded" } },
    signedOut: local,
  };
  const replies = {
    accepted: { ...local, rejoined: true },
    unchanged: { ...local, rejoined: false },
    wrongMachine: { machineId: "other", rejoined: true },
    malformed: { ...local, rejoined: "true" },
    denied: { error: "forbidden" },
  };
  let reply, requests;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([url, init.method]);
    return Response.json(replies[reply], { status: reply === "denied" ? 403 : 200 });
  });
  let count = 0;
  for (const before of Object.keys(observations)) {
    for (const after of Object.keys(observations)) {
      for (reply of Object.keys(replies)) {
        const label = [before, reply, after].join("/");
        requests = [];
        let reads = 0;
        let restarts = 0;
        const bridge = {
          getContext: async () => observations[reads++ === 0 ? before : after],
          restartDaemon: async () => { restarts++; return { state: "running" }; },
        };
        const pending = rejoinDesktopMachine(bridge, "fixture", "me", "mac",
          () => (reads === 1 ? before : after) !== "signedOut");
        const admitted = before === "local" && reply === "accepted" && after === "local";
        if (admitted) assert.equal(await pending, true, label);
        else if (before === "local" && reply === "unchanged") assert.equal(await pending, false, label);
        else await assert.rejects(pending, undefined, label);
        assert.equal(restarts, Number(admitted), label);
        assert.deepEqual(requests, before === "local" ? [["/api/xmatrix/machines/mac/rejoin", "POST"]] : [], label);
        count++;
      }
    }
  }
  assert.equal(count, 180);
});
