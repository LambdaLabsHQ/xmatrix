import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAuthorityDatabase, PostgresBillingGrantRepository, PostgresBillingRepository } from "../dist/index.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("complimentary Pro is one month per person, never over a live subscription, and gives way to a purchase", async () => {
  const f = await isolatedPostgres("billing_grants", { shard: true });
  const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const billing = new PostgresBillingRepository(db, "shard-0");
  const grants = new PostgresBillingGrantRepository(db, billing);
  try {
    const space = async (spaceId, owner, members = []) => {
      await f.run(`INSERT INTO control.space_placement
        (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
        VALUES ($1,'shard-0',1,'active','test',now(),now())`, [spaceId]);
      await f.run(`INSERT INTO data.spaces
        (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,$1,$1,1,'{}',now(),now())`, [spaceId, owner]);
      await f.run("INSERT INTO data.space_control_heads VALUES ($1,0,now())", [spaceId]);
      for (const [user, role] of [[owner, "owner"], ...members]) await f.run(`INSERT INTO data.space_members
        (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$2,$3,1,now(),now())`, [spaceId, user, role]);
    };
    await space("grant-a", "alice", [["bob", "member"], ["viewer-1", "viewer"]]);
    await space("grant-b", "bob");
    await space("grant-paid", "carol");
    const issue = (userId, digest, reference = "feedback:" + userId, resend = false) =>
      grants.issue({ requestId: randomUUID(), userId, digest, reference, resend,
        reason: "Onboarding report", actor: "test-operator" });
    const redeem = (userId, spaceId, digest) => grants.redeem({ requestId: randomUUID(), userId, spaceId, digest });
    const read = (spaceId, actorUserId) => billing.readSpaceBilling({ requestId: randomUUID(), spaceId, actorUserId });
    const alice = "a".repeat(64), bob = "b".repeat(64), carol = "c".repeat(64);
    const issued = await issue("alice", alice);
    assert.equal(issued.send, true);
    assert.equal(issued.grant.status, "issued");
    assert.equal(issued.grant.periodEnd, null);
    assert.equal(issued.grant.spaceId, null);
    assert.equal(JSON.stringify(issued).includes(alice), false);
    const sent = await grants.markSent(randomUUID(), issued.grant.grantId, alice);
    assert.ok(sent.sentAt);
    assert.equal((await issue("alice", bob)).send, false, "a retry cannot replace a code or send more mail");
    assert.equal((await read("grant-a", "alice")).billing.plan, "free");
    await assert.rejects(redeem("bob", "grant-b", alice), { code: "billing_code_invalid" });
    await assert.rejects(redeem("alice", "grant-a", bob), { code: "billing_code_invalid" });
    await f.run("UPDATE control.billing_grants SET created_at=now()-interval '8 days' WHERE user_id='alice'");
    await redeem("alice", "grant-a", alice);
    const first = await grants.read(randomUUID(), "alice");
    assert.equal(first.status, "applied");
    assert.equal(first.seatQuantity, 2, "seats cover owner and member, not viewers");
    const days = (Date.parse(first.periodEnd) - Date.now()) / 86_400_000;
    assert.ok(days > 29.9 && days <= 30.001, "the 30 days begin at redemption");
    const granted = (await read("grant-a", "alice")).billing;
    assert.equal(granted.plan, "pro");
    assert.equal(granted.subscription.billingProvider, "grant");
    assert.equal(granted.subscription.cancelAtPeriodEnd, true);
    assert.deepEqual(granted.seats, { used: 2, limit: 2 });

    await redeem("alice", "grant-a", alice);
    assert.equal((await grants.read(randomUUID(), "alice")).periodEnd, first.periodEnd);
    await assert.rejects(issue("alice", bob, "other"), { code: "billing_grant_already_used" });
    await assert.rejects(issue("bob", bob, "feedback:alice"), { code: "billing_grant_reference_used" });
    await assert.rejects(issue("alice", bob, "feedback:alice", true), { code: "billing_grant_already_used" });

    const old = await issue("bob", carol);
    await assert.rejects(issue("bob", bob, "feedback:bob", true), { code: "billing_grant_recent" });
    await f.run("UPDATE control.billing_grants SET code_issued_at=now()-interval '2 minutes' WHERE user_id='bob'");
    await issue("bob", bob, "feedback:bob", true);
    await assert.rejects(grants.markSent(randomUUID(), old.grant.grantId, carol), { code: "billing_grant_replaced" });
    await assert.rejects(redeem("bob", "grant-b", carol), { code: "billing_code_invalid" });
    await assert.rejects(redeem("bob", "grant-a", bob), { code: "billing_owner_required" });
    await redeem("bob", "grant-b", bob);
    // A Space someone already pays for is never given one.
    await f.run(`INSERT INTO data.space_billing_subscriptions
      (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,
       seat_quantity,current_period_end,cancel_at_period_end,provider_event_created_at,version,created_at,updated_at,billing_provider)
      VALUES ('grant-paid','carol','cus_1','sub_1','price_1','pro','active',1,now()+interval '20 days',false,now(),1,now(),now(),'stripe')`);
    await issue("carol", carol);
    await assert.rejects(redeem("carol", "grant-paid", carol), { code: "billing_subscription_active" });
    assert.equal((await grants.read(randomUUID(), "carol")).status, "issued");
    await space("large", "carol", Array.from({ length: 10 }, (_, i) => ["person-" + i, "member"]));
    await assert.rejects(redeem("carol", "large", carol), { code: "billing_grant_too_many_seats" });
    await space("left", "carol");
    await space("right", "carol");
    const race = await Promise.allSettled(["left", "right"].map(id => redeem("carol", id, carol)));
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(race.find(r => r.status === "rejected").reason.code, "billing_code_claimed");
    assert.deepEqual((await Promise.all(["left", "right"].map(id => read(id, "carol"))))
      .map(r => r.billing.plan).sort(), ["free", "pro"]);

    // Legacy grants still occupy both unique keys. Only one concurrent issuer can take slot 20.
    await f.run(`INSERT INTO control.billing_grants
        (grant_id,user_id,space_id,reference,reason,actor,seat_quantity,period_end)
      SELECT gen_random_uuid(),'legacy-'||i,'other','old-'||i,'report','admin',1,now()
      FROM generate_series(1,17) AS i`);
    assert.equal((await grants.read(randomUUID(), "legacy-1")).status, "applied");
    await assert.rejects(issue("legacy-1", bob), { code: "billing_grant_already_used" });
    await assert.rejects(issue("dave", bob, "old-1"), { code: "billing_grant_reference_used" });
    const cap = await Promise.allSettled([issue("dave", bob), issue("erin", carol)]);
    assert.equal(cap.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(cap.find(r => r.status === "rejected").reason.code, "billing_grant_daily_limit");

    await assert.rejects(billing.portalReference({ requestId: randomUUID(), spaceId: "grant-a", actorUserId: "alice" }),
      { code: "complimentary_subscription" });
    // Buying Pro is open during the grant, and the purchase replaces it.
    await billing.createCheckoutIntent({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "alice",
      spaceId: "grant-a", interval: "month", priceId: "price_test", seatQuantity: 2 });
    const bought = await billing.applyProviderEvent({ requestId: "evt-1", commandId: "evt-1", providerEventId: "evt-1",
      eventType: "customer.subscription.created", payloadDigest: "a".repeat(64), eventCreatedAt: new Date().toISOString(),
      subscription: { id: "sub_alice", customerId: "cus_alice", priceId: "price_test", status: "active", quantity: 2,
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(), cancelAtPeriodEnd: false,
        spaceId: "grant-a", billingOwnerUserId: "alice" } });
    assert.equal(bought.plan, "pro");
    assert.equal(bought.subscription.billingProvider, "stripe");

    await redeem("alice", "grant-a", alice);
    assert.equal((await read("grant-a", "alice")).billing.subscription.billingProvider, "stripe");

    // The grant ends on its own, and then the owner can buy Pro.
    await f.run("UPDATE data.space_billing_subscriptions SET current_period_end=now()-interval '1 second' WHERE space_id='grant-b'");
    assert.equal((await read("grant-b", "bob")).billing.plan, "free");
    await billing.createCheckoutIntent({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "bob",
      spaceId: "grant-b", interval: "month", priceId: "price_test", seatQuantity: 1 });
  } finally { await f.close(); }
});
