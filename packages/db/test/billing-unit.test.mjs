import assert from "node:assert/strict";
import test from "node:test";

import { PostgresAppleCommerceRepository } from "../dist/index.js";
import { BillingControlError, PostgresBillingRepository } from "../dist/billing-control.js";
import { createAuthorityDatabaseRouter } from "../dist/router.js";
import { makeRoutedDb } from "./unit-helpers.fixture.mjs";
import {
  publicationPlacement,
  recordingDatabase,
  routedEntityDirectory,
} from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

test("billing checkout creation is owner-scoped, idempotent, auditable, routes via directory, and refuses cached DBs", async () => {
  const db = recordingDatabase((query) => publicationPlacement(query) ?? ({
    billing_checkout_route_source_v1: [{ route_version: 3, updated_at: "2026-08-30T00:00:00.000Z" }],
    billing_require_owner_v1: [{ user_id: "owner-1" }],
    billing_checkout_seats_v1: [{ count: 1 }],
    billing_head_advance_v1: [{ commit_sequence: 3 }],
  }[query.name] ?? []));
  const created = await new PostgresBillingRepository(db, "shard-0").createCheckoutIntent({
    requestId: "request-1", commandId: "command-1", spaceId: "space-1",
    actorUserId: "owner-1", interval: "month", priceId: "price-1", seatQuantity: 2,
  });
  assert.equal(created.intent.spaceId, "space-1");
  for (const name of ["billing_checkout_insert_v3", "billing_outbox_v1", "billing_idempotency_write_v1", "entity_space_route_publish_v1"]) {
    assert.equal(db.calls.some((c) => c.name === name), true, name);
  }

  const directory = routedEntityDirectory({
    entity_kind: "billing-checkout", entity_id: "intent-1", space_id: "space-1",
    shard_id: "shard-1", placement_epoch: 7, entity_version: 1, route_version: 3,
  });
  const shard0 = recordingDatabase(() => []);
  const shard1 = makeRoutedDb({
    billing_checkout_record_lock_v1: [{
      status: "pending", expires_at: new Date(Date.now() + 60_000).toISOString(), provider_checkout_session_id: null,
    }],
    billing_head_advance_v1: [{ commit_sequence: 4 }],
  });
  const recorded = await new PostgresBillingRepository(
    createAuthorityDatabaseRouter({ directory, shards: { "shard-0": shard0, "shard-1": shard1 } }), "shard-0",
  ).recordCheckoutSession({ requestId: "record-routed", commandId: "command-routed", intentId: "intent-1", sessionId: "session-1" });
  assert.deepEqual(recorded, { recorded: true });
  assert.equal(shard1.calls.some((c) => c.name === "billing_checkout_record_v1"), true);
  assert.equal(shard0.calls.some((c) => c.name === "billing_checkout_record_v1"), false);

  assert.throws(() => new PostgresBillingRepository({ cacheMode: "cached" }, "shard-0"),
    (e) => e instanceof BillingControlError && e.code === "cached_authority_forbidden");
});

test("seatUpdateReference enforces owner, Stripe provider, active status, and billable seat floor", async () => {
  const makeDb = (subRow, used = 2) => recordingDatabase((query) => publicationPlacement(query) ?? ({
    billing_require_owner_v1: [{ user_id: "owner-1" }],
    billing_seat_update_reference_v1: subRow ? [subRow] : [],
    billing_seat_update_used_v1: [{ count: used }],
  }[query.name] ?? []));

  const ok = await new PostgresBillingRepository(makeDb({
    billing_provider: "stripe", provider_customer_id: "cus_1", provider_subscription_id: "sub_1",
    provider_price_id: "price_1", status: "active", seat_quantity: 2,
  }, 2), "shard-0").seatUpdateReference({
    requestId: "r-ok", spaceId: "space-1", actorUserId: "owner-1", seatQuantity: 5,
  });
  assert.deepEqual(ok, {
    customerId: "cus_1", subscriptionId: "sub_1", priceId: "price_1", currentSeatQuantity: 2, usedSeats: 2,
  });

  await assert.rejects(
    new PostgresBillingRepository(makeDb({
      billing_provider: "stripe", provider_customer_id: "cus_1", provider_subscription_id: "sub_1",
      provider_price_id: "price_1", status: "active", seat_quantity: 3,
    }, 3), "shard-0").seatUpdateReference({
      requestId: "r-low", spaceId: "space-1", actorUserId: "owner-1", seatQuantity: 2,
    }),
    (e) => e instanceof BillingControlError && e.code === "billing_seat_quantity_too_low",
  );

  await assert.rejects(
    new PostgresBillingRepository(makeDb({
      billing_provider: "apple", provider_customer_id: "tok", provider_subscription_id: "apple:Production:1",
      provider_price_id: "p", status: "active", seat_quantity: 1,
    }, 1), "shard-0").seatUpdateReference({
      requestId: "r-apple", spaceId: "space-1", actorUserId: "owner-1", seatQuantity: 2,
    }),
    (e) => e instanceof BillingControlError && e.code === "apple_managed_subscription",
  );

  await assert.rejects(
    new PostgresBillingRepository(makeDb({
      billing_provider: "stripe", provider_customer_id: "cus_1", provider_subscription_id: "sub_1",
      provider_price_id: "price_1", status: "past_due", seat_quantity: 2,
    }, 1), "shard-0").seatUpdateReference({
      requestId: "r-past-due", spaceId: "space-1", actorUserId: "owner-1", seatQuantity: 4,
    }),
    (e) => e instanceof BillingControlError && e.code === "billing_subscription_inactive",
  );
});

test("XMATRIX-HUB-FZ: apple-commerce current and route run lock-free single_read and replay once on 08006", async () => {
  const sampleJob = {
    watchId: "watch-1", relationId: "rel-1", relationVersion: 1, spaceId: "space-1", channelId: "channel-1",
    connectionId: "conn-1", generation: "gen-1", credentialVersion: 1, userId: "owner",
    sourceRef: "appstoreconnect:com.example.app", leaseId: "00000000-0000-4000-8000-000000000001",
    snapshot: null, pending: [], sequence: "0",
  };
  const activeRow = { snapshot_json: [], pending_json: [], sequence: "0", space_id: "space-1", channel_id: "channel-1", created_by: "owner" };

  const db = recordingDatabase(() => [activeRow]);
  const repo = new PostgresAppleCommerceRepository(db);
  assert.equal(await repo.current(sampleJob), true);
  assert.deepEqual(await repo.route(sampleJob), { spaceId: "space-1", channelId: "channel-1", authorityRootUserId: "owner", features: ["commerce"] });
  assert.deepEqual(db.calls.filter((e) => e.context).map((e) => [e.context.operation, e.context.statement]), [
    ["app.apple-commerce.current", "single_read"],
    ["app.apple-commerce.route", "single_read"],
  ]);
  const queries = db.calls.filter((e) => e.name);
  assert.equal(queries.length, 2);
  assert.ok(queries.every((q) => q.name === "apple_commerce_current_read_v1" && !q.text.includes("FOR UPDATE")));

  const lost = Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
  const { database, pools } = wireRecoveryDatabase("read", [lost], {
    phaseForQuery: (t) => (t.includes("data.app_apple_commerce_watches") ? "read" : "other"),
    rowsForQuery: (t) => (t.includes("data.app_apple_commerce_watches") ? [activeRow] : []),
  });
  assert.equal(await new PostgresAppleCommerceRepository(database).current(sampleJob), true);
  assert.deepEqual([pools.length, pools[0].ended, pools[0].releases], [1, true, [true, false]]);
  assert.ok(pools[0].queries.every((s) => !/^(BEGIN|COMMIT)/u.test(s)));
  assert.equal(pools[0].queries.filter((s) => s.includes("data.app_apple_commerce_watches")).length, 2);
});
