import assert from "node:assert/strict";
import test from "node:test";

import { ControlError } from "@xmatrix/db";
import { readLocalePreference, userPreferenceDatabaseContext } from "../src/user-preference-postgres-authority.ts";

const placement = {
  spaceId: "space-1",
  shardId: "shard-0",
  placementEpoch: 3,
  state: "active",
  targetShardId: null,
  planClass: "free",
};

test("PostgreSQL preference authority rejects moving routes", () => {
  assert.throws(
    () => userPreferenceDatabaseContext("request-1", "preference.read", {
      ...placement, state: "moving", targetShardId: "shard-1",
    }),
    (error) => error instanceof ControlError && error.code === "space_placement_unavailable" &&
      error.status === 503 && error.retryable === true && /access is fenced/u.test(error.message),
  );
  assert.throws(
    () => userPreferenceDatabaseContext("request-1", "preference.read", {
      ...placement, targetShardId: "shard-1",
    }),
    (error) => error instanceof ControlError && error.code === "space_placement_unavailable" &&
      error.status === 503 && error.retryable === true && /access is fenced/u.test(error.message),
  );
  assert.deepEqual(
    userPreferenceDatabaseContext("request-1", "preference.read", placement),
    {
      requestId: "request-1",
      operation: "preference.read",
      placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 3 },
    },
  );
});

test("PostgreSQL preference authority returns 404 space_not_found when Space placement is absent", async () => {
  let closed = 0;
  const database = {
    cacheMode: "disabled",
    openSession() { return { ...this, close: async () => { closed++; } }; },
    transaction: async (_context, callback) => callback({ query: async () => [] }),
  };
  await assert.rejects(
    readLocalePreference({}, { spaceId: "deleted-space", userId: "user-1" }, { database }),
    (error) => error instanceof ControlError && error.code === "space_not_found" && error.status === 404,
  );
  assert.equal(closed, 1);
});
