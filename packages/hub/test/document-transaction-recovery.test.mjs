import assert from "node:assert/strict";
import test from "node:test";
import { sha256Hex } from "@xmatrix/protocol";
import { canonicalJson } from "../src/relay-v2-primitives.ts";
import { projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import { executeUnifiedDocumentPatch } from "../src/document-transactions.ts";
import {
  originLostError,
  placedCommitFenceRows,
  wireRecoveryDatabase,
} from "../../db/test/wire-recovery.fixture.mjs";

const hostChannelId = "channel-1";
const spaceId = "space-1";
const ownerId = "user-1";
const authUser = { id: ownerId, email: "owner@example.test", name: "Owner", avatarUrl: null };
const actor = {
  principal: { kind: "user", id: ownerId },
  from: { identityId: `user:${ownerId}`, kind: "user", id: ownerId, name: "Owner", label: "Owner" },
};
const routeRow = {
  channel_id: hostChannelId,
  space_id: spaceId,
  shard_id: "shard-0",
  placement_epoch: 1,
  entity_version: 1,
};

async function replayFixture(failure) {
  const opId = "doc-tx-j8-replay";
  const request = { mode: "append", text: "Recovered", expectedRevision: 2, opId };
  const snapshot = {
    rawMessages: [],
    hasOlder: false,
    window: projectChannelDocumentWindow(hostChannelId, [], false, {
      historyHeadSequence: 0,
      contentRevision: 2,
    }),
  };
  const requestDigest = await sha256Hex(canonicalJson({
    opId,
    hostChannelId,
    principal: { kind: "user", id: ownerId },
    patch: request,
  }));
  const replayResponse = {
    ok: true,
    transactionGroupId: "doc-tx-group-j8",
    opId,
    results: [{
      source: { kind: "flow", channelId: hostChannelId },
      newRevision: 3,
      appliedFrom: 0,
      appliedTo: 0,
      totalChars: 0,
      evictBlockIds: [],
    }],
    undo: { transactionGroupId: "doc-tx-group-j8", inverseSpans: [] },
  };
  const { database, pools } = wireRecoveryDatabase("replay-read", [undefined, failure], {
    shardId: "shard-0",
    phaseForQuery: (text) => text.includes("FROM data.idempotency_keys") && text.includes("expires_at>clock_timestamp()")
      ? "replay-read" : "other",
    rowsForQuery: (text) => {
      const fence = placedCommitFenceRows(text);
      if (fence) return fence;
      if (text.includes("FROM control.channel_space_routes")) return [routeRow];
      if (text.includes("FROM data.idempotency_keys") && text.includes("expires_at>clock_timestamp()")) {
        return [{ command_kind: "document-transaction", request_digest: requestDigest, result_json: replayResponse }];
      }
      return [];
    },
  });
  return { database, pools, request, snapshot, opId };
}

// XMATRIX-HUB-J8: document.transaction is database-only until COMMIT. A
// pre-COMMIT 08006 (or lock deadline) releases no work and replays once on a
// fresh session instead of surfacing the origin disconnect.
test("XMATRIX-HUB-J8: document.transaction replays once after a pre-COMMIT 08006 or lock timeout", async () => {
  const lockTimeout = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
  for (const failure of [originLostError(), lockTimeout]) {
    const fixture = await replayFixture(failure);
    const result = await executeUnifiedDocumentPatch(
      { RELAY_POSTGRES: { connectionString: "postgres://fixture" }, RELAY_POSTGRES_SHARD_ID: "shard-0" },
      {
        hostChannelId,
        authUser,
        actor,
        opId: fixture.opId,
        patch: { request: fixture.request, snapshot: fixture.snapshot },
        authorityDatabase: fixture.database,
      },
    );
    assert.equal(result.ok, true);
    assert.equal(result.contentRevision, 3);
    const replayReads = fixture.pools
      .flatMap((pool) => pool.queries)
      .filter((sql) => sql.includes("FROM data.idempotency_keys") && sql.includes("expires_at>clock_timestamp()"));
    assert.equal(replayReads.length, 2, "transaction replayed exactly once on a fresh session");
    const committed = fixture.pools.filter((pool) => pool.queries.includes("COMMIT"));
    assert.equal(committed.length, 1, "only the successful retry commits");
    assert.ok(fixture.pools.every((pool) => pool.ended), "each transaction session is closed");
  }
});
