const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  channelCatalogContentRevision,
  isPeerChannelSnapshotStale,
  mergeMonotonicChannelAuthority,
  mergeMonotonicSequence,
  parseChannelContentRevision,
} = require("./channel-content-revision.ts");

test("parsing accepts only protocol version 1 with a safe non-negative revision", () => {
  assert.equal(parseChannelContentRevision({ protocolVersion: 1, contentRevision: 0 }), 0);
  assert.equal(parseChannelContentRevision({ protocolVersion: 1, contentRevision: 42 }), 42);
  assert.equal(parseChannelContentRevision({ protocolVersion: 2, contentRevision: 42 }), undefined);
  assert.equal(parseChannelContentRevision({ protocolVersion: 1, contentRevision: -1 }), undefined);
  assert.equal(parseChannelContentRevision({ protocolVersion: 1, contentRevision: 1.5 }), undefined);
  assert.equal(parseChannelContentRevision({ protocolVersion: 1 }), undefined);
  assert.equal(parseChannelContentRevision(undefined), undefined);
  assert.equal(parseChannelContentRevision("7"), undefined);
});

test("the catalog row reader applies the same strict parse; absence is no signal", () => {
  assert.equal(
    channelCatalogContentRevision({ contentAuthority: { protocolVersion: 1, contentRevision: 7 } }),
    7,
  );
  assert.equal(channelCatalogContentRevision({}), undefined);
  assert.equal(
    channelCatalogContentRevision({ contentAuthority: { protocolVersion: 2, contentRevision: 7 } }),
    undefined,
  );
});

test("monotonic catalog authority and sequence mergers never regress confirmed watermarks", () => {
  const rev5 = { protocolVersion: 1, contentRevision: 5 };
  const rev3 = { protocolVersion: 1, contentRevision: 3 };
  const rev6 = { protocolVersion: 1, contentRevision: 6 };

  assert.equal(mergeMonotonicChannelAuthority(rev5, rev3), rev5);
  assert.equal(mergeMonotonicChannelAuthority(rev5, undefined), rev5);
  assert.equal(mergeMonotonicChannelAuthority(rev5, { protocolVersion: 2, contentRevision: 99 }), rev5);
  assert.equal(mergeMonotonicChannelAuthority(rev5, rev6), rev6);
  assert.equal(mergeMonotonicChannelAuthority(undefined, rev3), rev3);

  assert.equal(mergeMonotonicSequence(12, 8), 12);
  assert.equal(mergeMonotonicSequence(12, undefined), 12);
  assert.equal(mergeMonotonicSequence(12, 15), 15);
  assert.equal(mergeMonotonicSequence(undefined, 4), 4);
});

test("isPeerChannelSnapshotStale blocks older cross-tab peer broadcasts while allowing monotonic advances", () => {
  const local = {
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    historyHeadSequence: 12,
  };
  // Stale revision with equal or lower head -> rejected.
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 4 },
    historyHeadSequence: 12,
  }), true);
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 3 },
    historyHeadSequence: 9,
  }), true);
  // Missing authority with equal/lower head -> rejected.
  assert.equal(isPeerChannelSnapshotStale(local, { historyHeadSequence: 12 }), true);
  // Equal revision with lower head -> rejected.
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    historyHeadSequence: 10,
  }), true);
  // Newer revision -> admitted.
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 6 },
    historyHeadSequence: 12,
  }), false);
  // Equal revision with newer head -> admitted.
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    historyHeadSequence: 14,
  }), false);
  // Older/missing authority carrying strictly newer appended head -> admitted (catalog merger keeps rev=5 + head=14).
  assert.equal(isPeerChannelSnapshotStale(local, {
    contentAuthority: { protocolVersion: 1, contentRevision: 4 },
    historyHeadSequence: 14,
  }), false);
});
