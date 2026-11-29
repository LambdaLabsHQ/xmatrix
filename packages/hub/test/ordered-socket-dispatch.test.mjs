import assert from "node:assert/strict";
import test from "node:test";

import { OrderedSocketDispatch, RuntimeSocketState } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { runtimeFailureOrigin } from "../src/runtime-transport/runtime-operation-failure.ts";

const socket = () => ({});
const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("frames on one socket keep their order", async () => {
  const dispatch = new OrderedSocketDispatch("test", 1_000);
  const ws = socket();
  const seen = [];
  const first = dispatch.enqueue(ws, async () => { await tick(20); seen.push("first"); });
  const second = dispatch.enqueue(ws, async () => { seen.push("second"); });
  await Promise.all([first, second]);
  assert.deepEqual(seen, ["first", "second"]);
});

test("an operation that never settles stops holding the socket after its budget", async () => {
  const dispatch = new OrderedSocketDispatch("test", 30);
  const ws = socket();
  const other = socket();
  let hungStarts = 0;
  const logged = [];
  const originalError = console.error;
  console.error = (...args) => logged.push(args);
  try {
    const hung = dispatch.enqueue(ws, () => { hungStarts += 1; return new Promise(() => {}); });
    const seen = [];
    const next = dispatch.enqueue(ws, async () => { seen.push("next"); });
    // Another socket's queue never waited on the stall.
    await dispatch.enqueue(other, async () => { seen.push("other"); });
    assert.deepEqual(seen, ["other"]);
    await Promise.all([hung, next]);
    assert.deepEqual(seen, ["other", "next"]);
    assert.equal(hungStarts, 1, "the stalled operation is not repeated");
    assert.equal(logged.length, 1);
    assert.match(String(logged[0][0]), /exceeded its budget/);
    assert.deepEqual(logged[0][1], { domain: "test", budgetMs: 30 });
  } finally {
    console.error = originalError;
  }
});

test("a failing operation still releases the next frame", async () => {
  const dispatch = new OrderedSocketDispatch("test", 1_000);
  const ws = socket();
  const failed = dispatch.enqueue(ws, async () => { throw new Error("boom"); });
  await assert.rejects(failed, /boom/);
  let ran = false;
  await dispatch.enqueue(ws, async () => { ran = true; });
  assert.equal(ran, true);
});

// XMATRIX-HUB-AX: a peer socket closing while an async operation finishes
// must not turn reply delivery into an unclassified runtime.session_failed error.
test("RuntimeSocketState.sendOutput warns when the caller socket closed mid-operation (XMATRIX-HUB-AX)", async (t) => {
  const errors = [];
  const warnings = [];
  t.mock.method(console, "error", (...args) => { errors.push(args); });
  t.mock.method(console, "warn", (...args) => { warnings.push(args); });
  const sockets = new RuntimeSocketState("machine_daemon", (requestId, message, failure) => ({ requestId, message, failure }), () => {});

  // 1. Cloudflare workerd throws TypeError("Can't call WebSocket send() after close().") even before readyState flips.
  let attempts = 0;
  const closedOnSend = {
    readyState: 1,
    send() {
      attempts += 1;
      throw new TypeError("Can't call WebSocket send() after close().");
    },
  };
  let delivered = true;
  await sockets.answerOperation(closedOnSend, "req-1", "Report failed", async () => {
    delivered = sockets.sendOutput(closedOnSend, { ok: true });
  });
  assert.equal(delivered, false);
  assert.equal(attempts, 1, "sendFailure must not retry sending onto the closed socket");
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 1);

  // 2. A socket whose readyState is already CLOSED skips ws.send() completely.
  let closedCalls = 0;
  const alreadyClosed = { readyState: 3, send() { closedCalls += 1; } };
  await sockets.answerOperation(alreadyClosed, "req-2", "Report failed", async () => {
    delivered = sockets.sendOutput(alreadyClosed, { ok: true });
  });
  assert.equal(delivered, false);
  assert.equal(closedCalls, 0);
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 2);

  // 3. A failed operation whose socket also closed logs its real error once without throwing from sendFailure.
  await sockets.answerOperation(closedOnSend, "req-3", "Report failed", async () => {
    throw new Error("real backend failure");
  });
  assert.equal(errors.length, 1);

  // 4. Serialization defects are never masked as a closed socket.
  await sockets.answerOperation(alreadyClosed, "req-4", "Report failed", async () => {
    sockets.sendOutput(alreadyClosed, { bad: 1n });
  });
  assert.equal(errors.length, 2);

  // 5. Direct send() still throws so reverse-delivery lease release (claimPending) keeps its failure signal.
  assert.throws(() => sockets.send(closedOnSend, { ok: true }), /after close/u);

  // 6. workerd's punctuated close sentence maps to its fixed shape token rather than unlisted_17_80.
  assert.equal(runtimeFailureOrigin(new TypeError("Can't call WebSocket send() after close().")).errorShape,
    "websocket_send_after_close");
});
