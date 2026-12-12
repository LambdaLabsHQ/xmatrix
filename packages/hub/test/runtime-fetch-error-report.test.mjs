import assert from "node:assert/strict";
import test from "node:test";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { captureErrorReports } from "./support/error-reports.mjs";

test("Runtime reports the receiving exception before RPC obscures it and preserves its rejection", async (t) => {
  const envelopes = captureErrorReports(t);
  const original = new Error("receiving socket failed");
  const pending = [];
  let attempts = 0;
  const runtime = Object.create(RelayRuntimeLive.prototype);
  Object.assign(runtime, {
    ctx: { waitUntil: (task) => pending.push(task) },
    productAdapter: {
      evictSilentMachineDaemons() { return 0; },
      machineDaemonRunNeedsWatch() { return false; },
      deliverChannelAgentPresence() { attempts += 1; throw original; },
    },
  });
  const request = () => new Request("https://relay-runtime/internal/product/channel-agent-presence?private-query", {
    method: "POST",
    body: JSON.stringify({ channelId: "private-channel", reason: "update", card: { id: "private-agent" },
      recipients: [{ userId: "private-user", digest: false, card: true, channel: false, immediate: [] }] }),
  });
  await assert.rejects(runtime.fetch(request()), (error) => error === original);
  assert.equal(attempts, 1, "a partial broadcast must never be replayed");
  await Promise.all(pending);
  const events = envelopes.flatMap(envelope => envelope.split("\n")
    .filter(line => line.startsWith("{"))
    .map(line => JSON.parse(line)).filter(value => value.exception));
  assert.equal(events.length, 1);
  assert.equal(events[0].tags.operation, "RelayRuntime.fetch");
  assert.equal(events[0].exception.values.at(-1).value, original.message);
  assert.ok(events[0].exception.values.at(-1).stacktrace.frames.length > 0);
  assert.doesNotMatch(envelopes.join("\n"), /private-(?:query|channel|agent|user)/u);

  const response = await runtime.fetch(new Request(request().url, { method: "POST", body: "{}" }));
  assert.equal(response.status, 400, "ordinary validation responses remain responses");
  assert.equal(attempts, 1);
  assert.equal(envelopes.length, 1);

  runtime.ctx.waitUntil = () => { throw new Error("report scheduling failed"); };
  await assert.rejects(runtime.fetch(request()), (error) => error === original);
  assert.equal(attempts, 2, "reporting failure must preserve the original delivery rejection");
});

// XMATRIX-HUB-EF: arming the Machine Daemon Run watch alarm can hit a
// transient Cloudflare Durable Object storage reset; warn cleanly without
// console.error or Sentry noise, while unexpected failures keep structured
// diagnostic reporting instead of raw console.error.
test("Machine Daemon Run watch warns on transient DO storage resets and reports unexpected failures structurally (XMATRIX-HUB-EF)", async (t) => {
  const envelopes = captureErrorReports(t);
  const errored = t.mock.method(console, "error", () => {});
  const warned = t.mock.method(console, "warn", () => {});
  const pending = [];
  let storageError = new Error(
    "Internal error in Durable Object storage caused object to be reset; reference = 820fpmsmij8t3ind5f2d97s6",
  );
  let sweepError = null;
  const runtime = Object.create(RelayRuntimeLive.prototype);
  Object.assign(runtime, {
    ctx: {
      id: { toString: () => "relay-runtime-test-cell" },
      waitUntil: (task) => pending.push(task),
      storage: {
        async getAlarm() { return null; },
        async setAlarm() {
          if (storageError) throw storageError;
        },
      },
    },
    productAdapter: {
      evictSilentMachineDaemons() {
        if (sweepError) throw sweepError;
        return 0;
      },
      machineDaemonRunNeedsWatch() { return true; },
    },
  });

  await runtime.alarm();
  await Promise.all(pending.splice(0));
  assert.equal(errored.mock.calls.length, 0);
  assert.equal(warned.mock.calls.length, 1);
  assert.equal(warned.mock.calls[0].arguments[0], "Machine Daemon Run watch could not be armed");
  assert.equal(warned.mock.calls[0].arguments[1].transient, true);
  assert.equal(envelopes.length, 0, "transient DO storage reset must not open a Sentry event");

  storageError = new TypeError("unexpected alarm storage contract bug");
  sweepError = new RangeError("unexpected daemon silence sweep bug");
  await runtime.alarm();
  await Promise.all(pending.splice(0));
  assert.equal(errored.mock.calls.length, 0);
  const events = envelopes.flatMap(envelope => envelope.split("\n")
    .filter(line => line.startsWith("{"))
    .map(line => JSON.parse(line)).filter(value => value.exception));
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map(event => event.tags.operation),
    ["relay_runtime.machine_daemon_silence_sweep", "relay_runtime.machine_daemon_watch"],
  );
  assert.equal(events[0].exception.values.at(-1).value, sweepError.message);
  assert.equal(events[1].exception.values.at(-1).value, storageError.message);
});
