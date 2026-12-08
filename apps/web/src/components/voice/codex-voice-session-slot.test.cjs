const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createVoiceSessionSlot } = require("./codex-voice-session-slot.ts");

function makeFakeSession(id) {
  return {
    id,
    stopCalls: [],
    async stop(options) {
      this.stopCalls.push(options ?? {});
    },
  };
}

test("rejects concurrent double-click launches while startup context is in flight", () => {
  const slot = createVoiceSessionSlot();
  assert.equal(slot.isBusy(), false);

  const first = slot.tryBeginLaunch();
  assert.ok(first);
  assert.equal(slot.isBusy(), true);

  // Rapid second click before startup fetches complete must be rejected synchronously.
  const second = slot.tryBeginLaunch();
  assert.equal(second, null);
  assert.equal(slot.isCurrentEpoch(first.epoch), true);

  // Once the first session attaches, further launches remain blocked while live.
  const session = makeFakeSession("s1");
  assert.equal(slot.attachSession(first.epoch, session), true);
  slot.finishLaunch(first.epoch);
  assert.equal(slot.isBusy(), true);
  assert.equal(slot.current(), session);
  assert.equal(slot.tryBeginLaunch(), null);
});

test("stop during async startup aborts fetches and prevents late session attachment", async () => {
  const slot = createVoiceSessionSlot();
  const ticket = slot.tryBeginLaunch();
  assert.ok(ticket);
  assert.equal(ticket.signal.aborted, false);

  await slot.stop();
  assert.equal(ticket.signal.aborted, true);
  assert.equal(slot.isCurrentEpoch(ticket.epoch), false);
  assert.equal(slot.isBusy(), false);

  // A late session created by the aborted launch must not attach.
  const late = makeFakeSession("late");
  assert.equal(slot.attachSession(ticket.epoch, late), false);
  assert.equal(slot.current(), null);

  // Subsequent launch succeeds cleanly after stop.
  const next = slot.tryBeginLaunch();
  assert.ok(next);
  assert.notEqual(next.epoch, ticket.epoch);
});

test("detaches stale sessions on close/error and forwards keepalive stop options", async () => {
  const slot = createVoiceSessionSlot();
  const ticket = slot.tryBeginLaunch();
  const session1 = makeFakeSession("s1");
  assert.equal(slot.attachSession(ticket.epoch, session1), true);
  slot.finishLaunch(ticket.epoch);

  assert.equal(slot.isCurrentSession(session1), true);
  await slot.stop({ keepalive: true });
  assert.equal(slot.isCurrentSession(session1), false);
  assert.deepEqual(session1.stopCalls, [{ keepalive: true }]);

  // Error/close detachment unlocks retry without calling stop twice on stale sessions.
  const retryTicket = slot.tryBeginLaunch();
  const session2 = makeFakeSession("s2");
  assert.equal(slot.attachSession(retryTicket.epoch, session2), true);
  slot.finishLaunch(retryTicket.epoch);
  assert.equal(slot.detachSession(session1), false);
  assert.equal(slot.detachSession(session2), true);
  assert.equal(slot.isBusy(), false);
});
