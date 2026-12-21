import assert from "node:assert/strict";
import test from "node:test";
import { sha256Hex } from "@xmatrix/protocol";
import { canonicalJson } from "../src/relay-v2-primitives.ts";
import { projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import { executeUnifiedDocumentPatch } from "../src/document-transactions.ts";
import { channelDocumentSessionStub } from "../src/channel-document-do-host.ts";
import { pageSessionStub } from "../src/page-session-client.ts";
import { channelDocumentSessionId, pageSessionId } from "../src/page-session-id.ts";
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

// XMATRIX-HUB-J9/K6/G0: pin ChannelDocumentSession DOs beside PostgreSQL via
// XMATRIX_RUNTIME_LOCATION_HINT (including the hint in the DO name so existing
// remote DOs migrate cleanly), and hint newly created RelayPageSession DOs
// without changing pageSessionId (preserving persisted Page DO storage).
test("XMATRIX-HUB-J9/K6/G0: document session DO stubs apply XMATRIX_RUNTIME_LOCATION_HINT", () => {
  const calls = [];
  const namespace = {
    idFromName(name) {
      return { name };
    },
    get(id, options) {
      calls.push({ name: id.name, options });
      return { id, options };
    },
  };

  channelDocumentSessionStub({ RELAY_PAGE_SESSION: namespace, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }, "ch-1", "scope-a");
  channelDocumentSessionStub({ RELAY_PAGE_SESSION: namespace }, "ch-1", "scope-a");
  pageSessionStub({ RELAY_PAGE_SESSION: namespace, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }, "sp-1", "pg-1");

  assert.deepEqual(calls, [
    { name: `${channelDocumentSessionId("ch-1", "scope-a")}@apac`, options: { locationHint: "apac" } },
    { name: channelDocumentSessionId("ch-1", "scope-a"), options: undefined },
    { name: pageSessionId("sp-1", "pg-1"), options: { locationHint: "apac" } },
  ]);
});

// XMATRIX-HUB-J9/K6: when a pre-COMMIT 08006 already spent the 8s replay budget
// (such as PG 25P04 transaction_timeout surfaced as 08006 via Hyperdrive), do
// not start a second 10s attempt that doubles wall clock and lock hold time.
test("XMATRIX-HUB-J9/K6: document.transaction does not replay after the 8s replay budget elapses", async () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    const fixture = await replayFixture(originLostError());
    const baseOpenSession = fixture.database.openSession.bind(fixture.database);
    fixture.database.openSession = () => {
      const session = baseOpenSession();
      const baseTx = session.transaction.bind(session);
      session.transaction = async (context, callback) => {
        try {
          return await baseTx(context, callback);
        } catch (error) {
          // Simulate a 10s PG transaction_timeout before failure returns.
          now += 10_200;
          throw error;
        }
      };
      return session;
    };
    await assert.rejects(
      executeUnifiedDocumentPatch(
        { RELAY_POSTGRES: { connectionString: "postgres://fixture" }, RELAY_POSTGRES_SHARD_ID: "shard-0" },
        {
          hostChannelId,
          authUser,
          actor,
          opId: fixture.opId,
          patch: { request: fixture.request, snapshot: fixture.snapshot },
          authorityDatabase: fixture.database,
        },
      ),
      (error) => error?.code === "08006",
    );
    const replayReads = fixture.pools
      .flatMap((pool) => pool.queries)
      .filter((sql) => sql.includes("FROM data.idempotency_keys") && sql.includes("expires_at>clock_timestamp()"));
    assert.equal(replayReads.length, 1, "must not start a second attempt once 8s replay budget elapsed");
  } finally {
    Date.now = realNow;
  }
});
