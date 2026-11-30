const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { createSentLaunchDecision } = require("./sent-launch-decision.ts");

const intent = {
  mode: "new-conversation",
  body: "Fix the OAuth redirect loop",
  askToStart: true,
  writtenTags: {},
};

const registrations = [{
  key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine:m1", harness: "claude" },
  machineName: "MacBook",
  state: "enabled",
  routingReady: true,
  models: [],
  nativeModels: true,
  parameterModel: "claude-opus-4-6",
  modelCatalog: [],
  live: { machine: { online: true } },
}];

const summonPreview = {
  spaceId: "space-1",
  decision: "summon",
  selection: { harness: "claude", machineId: "machine:m1", machineName: "MacBook", source: "jev" },
};

function makeDecision(request, abort = () => {}) {
  return createSentLaunchDecision({
    intent,
    registrations,
    targets: undefined,
    initialOverrides: {},
    request,
    abort,
  });
}

test("SentLaunchDecision settles immediately when in-flight Jev returns summon or conversation", async () => {
  let resolveReq;
  const decision = makeDecision(new Promise((resolve) => { resolveReq = resolve; }));
  assert.equal(decision.state().status, "deciding");
  const states = [];
  const unsub = decision.subscribe(() => states.push(decision.state().status));

  resolveReq(summonPreview);
  const outcome = await decision.result();
  unsub();
  assert.deepEqual(outcome, { preview: summonPreview, overrides: {} });
  assert.equal(decision.state().status, "ready");
  assert.deepEqual(states, ["ready"]);

  const convDecision = makeDecision(Promise.resolve({ spaceId: "space-1", decision: "conversation" }));
  const convOutcome = await convDecision.result();
  assert.equal(convOutcome.preview?.decision, "conversation");
  assert.equal(convDecision.state().status, "declined");
});

test("SentLaunchDecision supports hold while picker is open, author override, decline, and failure fallback", async () => {
  let resolveReq;
  let aborted = 0;
  const onAbort = () => { aborted += 1; };
  const decision = makeDecision(new Promise((resolve) => { resolveReq = resolve; }), onAbort);

  // Holding while the menu is open pauses auto-commit even after Jev finishes.
  decision.hold();
  resolveReq(summonPreview);
  await Promise.resolve();
  assert.equal(decision.state().status, "deciding");
  assert.equal(decision.state().preview?.decision, "summon");

  // Releasing the hold commits the arrived Jev reading immediately.
  decision.releaseHold();
  assert.equal(decision.state().status, "ready");
  assert.equal((await decision.result()).preview?.decision, "summon");
  assert.equal(aborted, 0);

  // Author override ("Don't start") aborts in-flight Jev and settles immediately.
  const declined = makeDecision(new Promise(() => {}), onAbort);
  declined.override({ disabled: true });
  const declinedOutcome = await declined.result();
  assert.equal(aborted, 1);
  assert.equal(declined.state().status, "declined");
  assert.deepEqual(declinedOutcome.overrides, { disabled: true });

  // Network failure never rejects; falls back cleanly with null preview.
  const failed = makeDecision(Promise.reject(new Error("timeout")));
  const failedOutcome = await failed.result();
  assert.equal(failed.state().status, "failed");
  assert.equal(failedOutcome.preview, null);
});
