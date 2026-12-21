import assert from "node:assert/strict";
import test from "node:test";
import { PostgresAppleCommerceRepository } from "../dist/index.js";
import { recordingDatabase } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const sampleJob = {
  watchId: "watch-1",
  relationId: "rel-1",
  relationVersion: 1,
  spaceId: "space-1",
  channelId: "channel-1",
  connectionId: "conn-1",
  generation: "gen-1",
  credentialVersion: 1,
  userId: "owner",
  sourceRef: "appstoreconnect:com.example.app",
  leaseId: "00000000-0000-4000-8000-000000000001",
  snapshot: null,
  pending: [],
  sequence: "0",
};

const activeRow = {
  snapshot_json: [],
  pending_json: [],
  sequence: "0",
  space_id: "space-1",
  channel_id: "channel-1",
  created_by: "owner",
};

test("XMATRIX-HUB-FZ: apple-commerce current and route run as lock-free single_read without FOR UPDATE", async () => {
  const db = recordingDatabase(() => [activeRow]);
  const repo = new PostgresAppleCommerceRepository(db);
  assert.equal(await repo.current(sampleJob), true);
  assert.deepEqual(await repo.route(sampleJob), {
    spaceId: "space-1",
    channelId: "channel-1",
    authorityRootUserId: "owner",
    features: ["commerce"],
  });
  const contexts = db.calls.filter(entry => entry.context).map(entry => entry.context);
  assert.deepEqual(contexts.map(context => [context.operation, context.statement]), [
    ["app.apple-commerce.current", "single_read"],
    ["app.apple-commerce.route", "single_read"],
  ]);
  const queries = db.calls.filter(entry => entry.name);
  assert.equal(queries.length, 2);
  assert.ok(queries.every(query => query.name === "apple_commerce_current_read_v1"));
  assert.ok(queries.every(query => !query.text.includes("FOR UPDATE")));
});

test("XMATRIX-HUB-FZ: apple-commerce current and route replay once on transient 08006 without BEGIN/COMMIT", async () => {
  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("read", [lost], {
    phaseForQuery: text => (text.includes("data.app_apple_commerce_watches") ? "read" : "other"),
    rowsForQuery: text => (text.includes("data.app_apple_commerce_watches") ? [activeRow] : []),
  });
  const repo = new PostgresAppleCommerceRepository(database);
  assert.equal(await repo.current(sampleJob), true);
  assert.equal(pools.length, 1);
  assert.equal(pools[0].ended, true);
  assert.deepEqual(pools[0].releases, [true, false]);
  assert.ok(pools[0].queries.every(sql => !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(pools[0].queries.filter(sql => sql.includes("data.app_apple_commerce_watches")).length, 2);
});
