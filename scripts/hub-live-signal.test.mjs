import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";

import { hubLiveKey, waitForHubLiveSignal } from "./hub-live-signal.mjs";

const SHA = "b".repeat(40);

test("hubLiveKey validates inputs and builds exact run-scoped R2 key", () => {
  assert.equal(hubLiveKey({ runId: "1234", attempt: "2", sha: SHA }), `handoffs/hub-live/1234/2/${SHA}.json`);
  assert.throws(() => hubLiveKey({ runId: "../x", attempt: "1", sha: SHA }), /numeric/u);
  assert.throws(() => hubLiveKey({ runId: "1234", attempt: "1", sha: "short" }), /40-character/u);
});

test("waitForHubLiveSignal waits past 404 until live, aborts immediately on failed or tampered payload", async () => {
  let reads = 0;
  let current = 0;
  const mockBody = (obj) => ({ Body: Readable.from([Buffer.from(JSON.stringify(obj))]) });
  const notFound = Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });

  const liveClient = {
    async send() {
      reads += 1;
      if (reads < 3) throw notFound;
      return mockBody({ runId: "10", attempt: "1", deploySha: SHA, status: "live" });
    },
  };
  const result = await waitForHubLiveSignal({
    client: liveClient,
    bucket: "b",
    runId: "10",
    attempt: "1",
    sha: SHA,
    timeoutMs: 10_000,
    pollMs: 500,
    sleep: async (ms) => { current += ms; },
    now: () => current,
  });
  assert.equal(result.status, "live");
  assert.equal(reads, 3);

  const failedClient = {
    async send() {
      return mockBody({ runId: "10", attempt: "1", deploySha: SHA, status: "failed" });
    },
  };
  await assert.rejects(
    () => waitForHubLiveSignal({ client: failedClient, bucket: "b", runId: "10", attempt: "1", sha: SHA }),
    /reported failure/u,
  );

  const tamperedClient = {
    async send() {
      return mockBody({ runId: "10", attempt: "1", deploySha: "c".repeat(40), status: "live" });
    },
  };
  await assert.rejects(
    () => waitForHubLiveSignal({ client: tamperedClient, bucket: "b", runId: "10", attempt: "1", sha: SHA }),
    /does not match/u,
  );
});
