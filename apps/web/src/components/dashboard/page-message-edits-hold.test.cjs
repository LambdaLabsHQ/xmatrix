const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { fetchVersionedMessagePageEdits, heldPageMessageEdits } = require("./page-message-edits-hold.ts");

const edit = (messageId, pageId = "page:one") => ({ messageId, pageId, title: "Page", revisions: [{ revision: 2 }] });

test("a new read keeps the cards of messages still on screen", () => {
  const previous = { edits: [edit("m1"), edit("m2"), edit("m3", "page:two")] };
  assert.deepEqual(heldPageMessageEdits(previous, ["m2", "m3", "m4"]), { edits: [edit("m2"), edit("m3", "page:two")] });
});

test("nothing is held when no message from the last read is still asked about", () => {
  assert.equal(heldPageMessageEdits({ edits: [edit("m1")] }, ["m9"]), undefined);
  assert.equal(heldPageMessageEdits({ edits: [] }, ["m1"]), undefined);
  assert.equal(heldPageMessageEdits(undefined, ["m1"]), undefined);
});

test("human-relay invalidates page-message-edits and cursor-trail when live Agent blocks update in place", () => {
  const humanRelay = fs.readFileSync(path.join(__dirname, "human-relay.ts"), "utf8");
  const updatedIdx = humanRelay.indexOf('case "channel_message_updated":');
  assert.ok(updatedIdx > 0, "expected channel_message_updated handler");
  const updatedSection = humanRelay.slice(updatedIdx, updatedIdx + 900);
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("page-message-edits", message\.channelId\)/u,
    "in-place Agent block updates must refresh active page-message-edits queries",
  );
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("conversation-memory-cursor-trail", message\.channelId\)/u,
    "in-place Agent block updates must refresh active conversation-memory-cursor-trail queries",
  );
  assert.match(
    humanRelay,
    /createChannelSidecarRefresh\(\(kind, channelId\) => \{\s*void queryClient\.invalidateQueries\(\{ queryKey: xmatrixQueryKeys\.domain\(\{ userId \}, kind, \[channelId\]\) \}\);/u,
    "a sidecar refresh invalidates that read's queries for the Flow",
  );
});

test("fetchVersionedMessagePageEdits carries real server contentRevision and retries once on stale HTTP responses", async () => {
  const signal = new AbortController().signal;
  // 1. Stale HTTP r1 followed by matching r2 retries once and returns r2.
  let calls = 0;
  const retried = await fetchVersionedMessagePageEdits({
    expectedRevision: 2,
    signal,
    readBundled: () => undefined,
    fetchHttp: async () => {
      calls += 1;
      return calls === 1
        ? { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } }
        : { edits: [edit("m1")], contentAuthority: { protocolVersion: 1, contentRevision: 2 } };
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(retried, { edits: [edit("m1")], contentRevision: 2 });

  // 2. Stale r1 on attempt 1 can resolve from a freshly arrived openBundle without a second HTTP read.
  calls = 0;
  let bundledArrived = false;
  const fromBundle = await fetchVersionedMessagePageEdits({
    expectedRevision: 2,
    signal,
    readBundled: () => (bundledArrived ? { edits: [edit("m2")], contentRevision: 2 } : undefined),
    fetchHttp: async () => {
      calls += 1;
      bundledArrived = true;
      return { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } };
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(fromBundle, { edits: [edit("m2")], contentRevision: 2 });

  for (const [description, response, expectedCalls, resolvedRevision] of [
    ["still behind", { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } }, 2, 1],
    ["unversioned", { edits: [edit("m1")] }, 1, null],
    ["newer", { edits: [edit("m1")], contentAuthority: { protocolVersion: 1, contentRevision: 3 } }, 1, 3],
  ]) {
    calls = 0;
    const result = await fetchVersionedMessagePageEdits({
      expectedRevision: 2,
      signal,
      readBundled: () => undefined,
      fetchHttp: async () => { calls += 1; return response; },
    });
    assert.equal(calls, expectedCalls, description);
    assert.deepEqual(result, { edits: response.edits, contentRevision: resolvedRevision }, description);
  }

  // Network failure propagates on attempt 1 without retrying.
  calls = 0;
  await assert.rejects(
    fetchVersionedMessagePageEdits({
      expectedRevision: 2,
      signal,
      readBundled: () => undefined,
      fetchHttp: async () => {
        calls += 1;
        throw new Error("boom");
      },
    }),
    /boom/u,
  );
  assert.equal(calls, 1);
});

test("opening recovery only refreshes the lagging source and leaves the published screen alone", () => {
  const { openingFrameRepair } = require("./use-opening-frame-recovery.ts");
  const edits = { requiredRevision: 2, revision: 1, covered: true };
  assert.equal(openingFrameRepair("refresh", edits, false), "edits");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: null }, false), "edits");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: 3 }, false), "history");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: 2 }, false), "history");
  assert.equal(openingFrameRepair("wait", edits, false), null);
  assert.equal(openingFrameRepair("wait", edits, true), "edits");
  assert.equal(openingFrameRepair("keep", edits, true), null);
  assert.equal(openingFrameRepair("publish", edits, false), null);
});
