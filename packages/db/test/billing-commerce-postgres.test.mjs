import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

import { spaceBilling } from "../../billing-official/dist/index.js";
import {
  createAuthorityDatabase,
  PostgresAppleBillingRepository,
  PostgresAppleCommerceRepository,
  PostgresAppCredentialRepository,
  PostgresBillingGrantRepository,
  PostgresBillingRepository,
  PostgresCreditPackRepository,
  PostgresGooglePlayBillingRepository,
  PostgresStripeAccountRepository,
} from "../dist/index.js";
import { encryptSecretValue } from "../dist/secret-value-control.js";
import { cleanupSpaceRowsAndClose, seedSpaceGraph, withIsolatedDb } from "./pg-seed.fixture.mjs";
import { connectionString, connectorDatabase, integration } from "./postgres-database.fixture.mjs";

integration("Apple & Google Play subscriptions bind immutably, respect expiry/deletion, and count assigned seats", () =>
  withIsolatedDb("store_billing", async ({ client, run, db }) => {
    const billing = new PostgresBillingRepository(db, "shard-0");
    const apple = new PostgresAppleBillingRepository(db, billing);
    const play = new PostgresGooglePlayBillingRepository(db, billing);

    // 1. Apple IAP purchase ownership, multiseat, Stripe conflict, expiry, and deleted-account lock.
    for (const spaceId of ["apple-a", "apple-b"]) await seedSpaceGraph(client, { spaceId, ownerUserId: "apple-owner", controlHead: true });
    const prepApple = (spaceId, actorUserId = "apple-owner") => apple.prepare({
      requestId: randomUUID(), commandId: randomUUID(), actorUserId, spaceId, interval: "month", productId: "sh.xmatrix.app.pro.monthly",
    });
    await assert.rejects(prepApple("apple-a", "outsider"));
    const [aa, ab] = await Promise.all([prepApple("apple-a"), prepApple("apple-b")]);
    assert.notEqual(aa.appAccountToken, ab.appAccountToken);
    assert.equal((await prepApple("apple-a")).appAccountToken, aa.appAccountToken);
    const aClaims = await Promise.allSettled([aa, ab].map(({ appAccountToken }) => apple.claim(randomUUID(), "Production", "1000001", appAccountToken)));
    assert.equal(aClaims.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(aClaims.find((x) => x.status === "rejected").reason.code, "apple_subscription_bound_elsewhere");
    const aWin = aClaims[0].status === "fulfilled" ? aa : ab;
    const aBind = await apple.resolve(randomUUID(), aWin.appAccountToken);
    await apple.claim(randomUUID(), "Production", "1000001", aWin.appAccountToken);
    const applyApple = (end, cmd, signedAt, quantity = 1) => billing.applyProviderEvent({
      requestId: cmd, commandId: cmd, providerEventId: cmd, eventType: "apple.subscription.reconciled",
      payloadDigest: "a".repeat(64), eventCreatedAt: signedAt,
      subscription: { billingProvider: "apple", id: "apple:Production:1000001", customerId: aWin.appAccountToken, priceId: "sh.xmatrix.app.pro.monthly", status: "active", quantity, currentPeriodEnd: end, cancelAtPeriodEnd: true, spaceId: aBind.spaceId, billingOwnerUserId: "apple-owner" },
    });
    const signedAt = new Date().toISOString(), future = new Date(Date.now() + 60_000).toISOString();
    assert.equal((await applyApple(future, "apple-first", signedAt)).plan, "pro");
    assert.equal((await applyApple(future, "apple-first", signedAt)).plan, "pro");
    await run(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,'apple-member','member',1,now(),now())`, [aBind.spaceId]);
    assert.equal((await applyApple(future, "apple-multiseat", new Date(Date.parse(signedAt) + 1_000).toISOString(), 3)).plan, "pro");
    assert.deepEqual((await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: aBind.spaceId, actorUserId: "apple-owner" })).billing.seats, { used: 2, limit: 3 });
    await assert.rejects(billing.createCheckoutIntent({ requestId: "sc", commandId: "sc", actorUserId: "apple-owner", spaceId: aBind.spaceId, interval: "month", priceId: "price_test", seatQuantity: 1 }));
    await run("UPDATE data.space_billing_subscriptions SET current_period_end=now()-interval '1 second' WHERE space_id=$1", [aBind.spaceId]);
    assert.equal((await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: aBind.spaceId, actorUserId: "apple-owner" })).billing.plan, "free");
    await run(`INSERT INTO control.account_deletion_requests(user_id,request_id,state,receipt_hash,committed_at) VALUES('apple-owner',$1,'committed',$2,now())`, [randomUUID(), "b".repeat(64)]);
    const aRet = await apple.resolve(randomUUID(), aWin.appAccountToken);
    assert.deepEqual([aRet.accountDeleted, aRet.spaceId], [true, aBind.spaceId]);
    await assert.rejects(apple.claim(randomUUID(), "Production", "1000001", aWin === aa ? ab.appAccountToken : aa.appAccountToken), { code: "apple_subscription_bound_elsewhere" });

    // 2. Apple assigned organization seats.
    for (const [u, s, r] of [["org-owner", "org-space", "owner"], ["org-member", "member-space", "owner"], ["org-member", "org-space", "viewer"]]) {
      await run(`INSERT INTO control.user_space_memberships(user_id,space_id,role,membership_version,updated_at) VALUES ($1,$2,$3,1,now())`, [u, s, r]);
    }
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const seat = (id, extra = {}) => ({ environment: "Production", originalTransactionId: id, productId: "sh.xmatrix.app.pro.monthly", expiresAt, active: true, signedAt, ...extra });
    await assert.rejects(apple.claimAssignedSeat(randomUUID(), { ...seat("500"), userId: "org-member", spaceId: "org-space", groupKey: "org:9" }), { code: "apple_seat_space_owner_required" });
    const s1 = await apple.claimAssignedSeat(randomUUID(), { ...seat("500"), userId: "org-owner", spaceId: "org-space", groupKey: "org:9" });
    assert.equal(typeof s1.maxSignedAt, "string");
    assert.deepEqual({ ...s1, periodEnd: undefined, maxSignedAt: undefined }, { groupKey: "org:9", spaceId: "org-space", ownerUserId: "org-owner", holderRole: "owner", activeSeats: 1, productId: "sh.xmatrix.app.pro.monthly", periodEnd: undefined, maxSignedAt: undefined });
    const s2 = await apple.claimAssignedSeat(randomUUID(), { ...seat("501"), userId: "org-member", spaceId: "member-space", groupKey: "org:9" });
    assert.deepEqual([s2.spaceId, s2.holderRole, s2.activeSeats], ["org-space", "viewer", 2]);
    await assert.rejects(apple.claimAssignedSeat(randomUUID(), { ...seat("501"), userId: "org-owner", spaceId: "org-space", groupKey: "org:9" }), { code: "apple_subscription_bound_elsewhere" });
    assert.deepEqual([await apple.seatGroupSpace(randomUUID(), "Production", "org:9"), await apple.seatGroupSpace(randomUUID(), "Production", "org:unknown")], ["org-space", null]);
    assert.equal((await apple.refreshAssignedSeat(randomUUID(), seat("501", { active: false, signedAt: new Date(Date.parse(signedAt) - 60_000).toISOString() }))).activeSeats, 2);
    assert.equal((await apple.refreshAssignedSeat(randomUUID(), seat("501", { active: false, signedAt: new Date(Date.parse(signedAt) + 60_000).toISOString() }))).activeSeats, 1);
    assert.equal(await apple.refreshAssignedSeat(randomUUID(), seat("999")), null);

    // 3. Google Play purchase token ownership, expiry, portal refusal, and account deletion.
    for (const spaceId of ["play-a", "play-b"]) await seedSpaceGraph(client, { spaceId, ownerUserId: "play-owner", controlHead: true });
    const prepPlay = (spaceId, actorUserId = "play-owner") => play.prepare({ requestId: randomUUID(), commandId: randomUUID(), actorUserId, spaceId, interval: "month", productId: "monthly" });
    await assert.rejects(prepPlay("play-a", "outsider"));
    const [pa, pb] = await Promise.all([prepPlay("play-a"), prepPlay("play-b")]);
    assert.notEqual(pa.accountToken, pb.accountToken);
    assert.equal((await prepPlay("play-a")).accountToken, pa.accountToken);
    const digest = "c".repeat(64);
    const pClaims = await Promise.allSettled([pa, pb].map(({ accountToken }) => play.claim(randomUUID(), "Production", digest, accountToken)));
    assert.equal(pClaims.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(pClaims.find((x) => x.status === "rejected").reason.code, "google_play_subscription_bound_elsewhere");
    const pWin = pClaims[0].status === "fulfilled" ? pa : pb;
    const pBind = await play.resolve(randomUUID(), pWin.accountToken);
    await play.claim(randomUUID(), "Production", digest, pWin.accountToken);
    assert.equal((await billing.applyProviderEvent({
      requestId: "g-first", commandId: "g-first", providerEventId: "g-first", eventType: "google.subscription.reconciled",
      payloadDigest: "a".repeat(64), eventCreatedAt: new Date().toISOString(),
      subscription: { billingProvider: "google", id: `google:Production:${digest.slice(0, 40)}`, customerId: pWin.accountToken, priceId: "monthly", status: "active", quantity: 1, currentPeriodEnd: future, cancelAtPeriodEnd: false, spaceId: pBind.spaceId, billingOwnerUserId: "play-owner" },
    })).plan, "pro");
    assert.equal((await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: pBind.spaceId, actorUserId: "play-owner" })).billing.subscription.billingProvider, "google");
    await assert.rejects(billing.portalReference({ requestId: randomUUID(), spaceId: pBind.spaceId, actorUserId: "play-owner" }), { code: "google_play_managed_subscription" });
    await run("UPDATE data.space_billing_subscriptions SET current_period_end=now()-interval '1 second' WHERE space_id=$1", [pBind.spaceId]);
    assert.equal((await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: pBind.spaceId, actorUserId: "play-owner" })).billing.plan, "free");
    await run(`INSERT INTO control.account_deletion_requests(user_id,request_id,state,receipt_hash,committed_at) VALUES('play-owner',$1,'committed',$2,now())`, [randomUUID(), "b".repeat(64)]);
    assert.equal((await play.resolve(randomUUID(), pWin.accountToken)).accountDeleted, true);
  }, { shard: true }));

integration("complimentary Pro grants & itemized Free/Pro billing usage breakdown", () =>
  withIsolatedDb("billing_grants_usage", async ({ client, run, db }) => {
    const billing = new PostgresBillingRepository(db, "shard-0");
    const grants = new PostgresBillingGrantRepository(db, billing);
    const seedSpace = (spaceId, ownerUserId, members = []) => seedSpaceGraph(client, { spaceId, ownerUserId, controlHead: true, members });

    await seedSpace("grant-a", "alice", [{ userId: "bob", role: "member" }, { userId: "viewer-1", role: "viewer" }]);
    await seedSpace("grant-b", "bob");
    await seedSpace("grant-paid", "carol");
    const issue = (userId, digest, reference = `feedback:${userId}`, resend = false) =>
      grants.issue({ requestId: randomUUID(), userId, digest, reference, resend, reason: "Onboarding report", actor: "test-operator" });
    const redeem = (userId, spaceId, digest) => grants.redeem({ requestId: randomUUID(), userId, spaceId, digest });
    const read = (spaceId, actorUserId) => billing.readSpaceBilling({ requestId: randomUUID(), spaceId, actorUserId });
    const alice = "a".repeat(64), bob = "b".repeat(64), carol = "c".repeat(64);

    const issued = await issue("alice", alice);
    assert.deepEqual([issued.send, issued.grant.status, issued.grant.periodEnd, issued.grant.spaceId], [true, "issued", null, null]);
    assert.equal(JSON.stringify(issued).includes(alice), false);
    assert.ok((await grants.markSent(randomUUID(), issued.grant.grantId, alice)).sentAt);
    assert.equal((await issue("alice", bob)).send, false);
    assert.equal((await read("grant-a", "alice")).billing.plan, "free");
    await assert.rejects(redeem("bob", "grant-b", alice), { code: "billing_code_invalid" });
    await assert.rejects(redeem("alice", "grant-a", bob), { code: "billing_code_invalid" });
    await run("UPDATE control.billing_grants SET created_at=now()-interval '8 days' WHERE user_id='alice'");
    await redeem("alice", "grant-a", alice);
    const first = await grants.read(randomUUID(), "alice");
    assert.deepEqual([first.status, first.seatQuantity], ["applied", 2]);
    const days = (Date.parse(first.periodEnd) - Date.now()) / 86_400_000;
    assert.ok(days > 29.9 && days <= 30.001);
    const granted = (await read("grant-a", "alice")).billing;
    assert.deepEqual([granted.plan, granted.subscription.billingProvider, granted.subscription.cancelAtPeriodEnd, granted.seats], ["pro", "grant", true, { used: 2, limit: 2 }]);
    await redeem("alice", "grant-a", alice);
    assert.equal((await grants.read(randomUUID(), "alice")).periodEnd, first.periodEnd);
    await assert.rejects(issue("alice", bob, "other"), { code: "billing_grant_already_used" });
    await assert.rejects(issue("bob", bob, "feedback:alice"), { code: "billing_grant_reference_used" });
    await assert.rejects(issue("alice", bob, "feedback:alice", true), { code: "billing_grant_already_used" });

    const old = await issue("bob", carol);
    await assert.rejects(issue("bob", bob, "feedback:bob", true), { code: "billing_grant_recent" });
    await run("UPDATE control.billing_grants SET code_issued_at=now()-interval '2 minutes' WHERE user_id='bob'");
    await issue("bob", bob, "feedback:bob", true);
    await assert.rejects(grants.markSent(randomUUID(), old.grant.grantId, carol), { code: "billing_grant_replaced" });
    await assert.rejects(redeem("bob", "grant-b", carol), { code: "billing_code_invalid" });
    await assert.rejects(redeem("bob", "grant-a", bob), { code: "billing_owner_required" });
    await redeem("bob", "grant-b", bob);

    await run(`INSERT INTO data.space_billing_subscriptions (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,
      seat_quantity,current_period_end,cancel_at_period_end,provider_event_created_at,version,created_at,updated_at,billing_provider)
      VALUES ('grant-paid','carol','cus_1','sub_1','price_1','pro','active',1,now()+interval '20 days',false,now(),1,now(),now(),'stripe')`);
    await issue("carol", carol);
    await assert.rejects(redeem("carol", "grant-paid", carol), { code: "billing_subscription_active" });
    await seedSpace("large", "carol", Array.from({ length: 10 }, (_, i) => ({ userId: `person-${i}`, role: "member" })));
    await assert.rejects(redeem("carol", "large", carol), { code: "billing_grant_too_many_seats" });
    await seedSpace("left", "carol"); await seedSpace("right", "carol");
    const race = await Promise.allSettled(["left", "right"].map((id) => redeem("carol", id, carol)));
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(race.find((r) => r.status === "rejected").reason.code, "billing_code_claimed");
    assert.deepEqual((await Promise.all(["left", "right"].map((id) => read(id, "carol")))).map((r) => r.billing.plan).sort(), ["free", "pro"]);

    await run(`INSERT INTO control.billing_grants (grant_id,user_id,space_id,reference,reason,actor,seat_quantity,period_end)
      SELECT gen_random_uuid(),'legacy-'||i,'other','old-'||i,'report','admin',1,now() FROM generate_series(1,17) AS i`);
    assert.equal((await grants.read(randomUUID(), "legacy-1")).status, "applied");
    await assert.rejects(issue("legacy-1", bob), { code: "billing_grant_already_used" });
    await assert.rejects(issue("dave", bob, "old-1"), { code: "billing_grant_reference_used" });
    const cap = await Promise.allSettled([issue("dave", bob), issue("erin", carol)]);
    assert.equal(cap.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(cap.find((r) => r.status === "rejected").reason.code, "billing_grant_daily_limit");

    await assert.rejects(billing.portalReference({ requestId: randomUUID(), spaceId: "grant-a", actorUserId: "alice" }), { code: "complimentary_subscription" });
    await billing.createCheckoutIntent({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "alice", spaceId: "grant-a", interval: "month", priceId: "price_test", seatQuantity: 2 });
    const bought = await billing.applyProviderEvent({
      requestId: "evt-1", commandId: "evt-1", providerEventId: "evt-1", eventType: "customer.subscription.created",
      payloadDigest: "a".repeat(64), eventCreatedAt: new Date().toISOString(),
      subscription: { id: "sub_alice", customerId: "cus_alice", priceId: "price_test", status: "active", quantity: 2, currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(), cancelAtPeriodEnd: false, spaceId: "grant-a", billingOwnerUserId: "alice" },
    });
    assert.deepEqual([bought.plan, bought.subscription.billingProvider], ["pro", "stripe"]);
    await redeem("alice", "grant-a", alice);
    assert.equal((await read("grant-a", "alice")).billing.subscription.billingProvider, "stripe");
    await run("UPDATE data.space_billing_subscriptions SET current_period_end=now()-interval '1 second' WHERE space_id='grant-b'");
    assert.equal((await read("grant-b", "bob")).billing.plan, "free");
    await billing.createCheckoutIntent({ requestId: randomUUID(), commandId: randomUUID(), actorUserId: "bob", spaceId: "grant-b", interval: "month", priceId: "price_test", seatQuantity: 1 });

    // Itemized Free & Pro usage breakdown.
    const uSpace = "usage-space";
    const now = new Date();
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
    await seedSpaceGraph(client, { spaceId: uSpace, ownerUserId: "ada", members: [{ userId: "bo", role: "member", email: "bo@example.com" }] });
    await run(`UPDATE data.space_members SET email='ada@example.com',display_name='Ada' WHERE space_id=$1 AND user_id='ada'`, [uSpace]);
    const addUsage = (p, m, k, o, n, w, u) => run(`INSERT INTO data.space_credit_usage (space_id,period_start,meter,author_kind,owner_user_id,author_name,write_kind,units,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),now())`, [uSpace, p, m, k, o, n, w, u]);
    await addUsage(lastMonth, "free", "user", "ada", "", "message", 3);
    await addUsage(month, "free", "user", "ada", "", "page_revision", 2);
    await addUsage(month, "free", "agent", "bo", "codex", "message", 4);
    await run(`INSERT INTO data.account_free_credit_state (owner_user_id,period_start,credits_used,version,created_at,updated_at)
      VALUES ('ada',$1::date,11,1,now(),now())`, [month]);
    const free = await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: uSpace, actorUserId: "ada", itemize: { creditsWaived: false } });
    assert.equal(free.billing.usage.meter, "free");
    assert.equal(free.billing.freeUsage.used, 11);
    assert.equal(free.billing.freeUsage.remaining, 489);
    assert.equal(free.billing.freeUsage.scope, "account");
    assert.equal(free.billing.freeUsage.periodStart, month);
    assert.equal(free.billing.usage.otherSpacesUsed, 5, "credits from other Free Spaces are aggregated without cross-Space metadata");
    assert.deepEqual(free.billing.usage.items.map((i) => [i.kind, i.ownerName, i.name, i.messages, i.pageRevisions, i.units]), [["agent", "bo@example.com", "codex", 4, 0, 4], ["user", "Ada", "", 0, 2, 2]]);
    assert.equal((await read(uSpace, "ada")).billing.usage, undefined);

    await run(`INSERT INTO data.space_billing_subscriptions (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at) VALUES ($1,'ada','cus_usage',$1,'price_test','pro','active',2,now(),1,now(),now())`, [uSpace]);
    await run(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at) VALUES ('ada','m1','claude',1,now(),now())`);
    await run(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at) VALUES ($1,'ada','m1','claude','reviewer','{}',1,now(),now())`, [uSpace]);
    await addUsage(lastMonth, "credit", "agent", "ada", "reviewer", "message", 50);
    await addUsage(month, "credit", "agent", "ada", "reviewer", "message", 7);
    await addUsage(month, "credit", "agent", "ada", "reviewer", "page_revision", 3);
    await addUsage(month, "credit", "app", "", "github", "message", 2);
    await run(`INSERT INTO data.paid_call_receipts (space_id,call_id,actor_user_id,request_digest,attempt_token,kind,reserved_units,reserved_credits,allocation_json,status,actual_units,actual_credits,outcome,created_at,updated_at)
      VALUES ($1,'x:1','bo','d','t','x_post',1,30,'{}','settled',1,30,'ok',now(),now()),($1,'x:2','bo','d','t','x_post_read',10,100,'{}','reserved',NULL,NULL,NULL,now(),now())`, [uSpace]);
    const pro = await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: uSpace, actorUserId: "ada", itemize: { creditsWaived: true } });
    assert.deepEqual([pro.billing.plan, pro.billing.usage.meter, pro.billing.usage.waived], ["pro", "credit", true]);
    assert.deepEqual(pro.billing.usage.items.map((i) => [i.kind, i.ownerUserId, i.name, i.harness ?? null, i.messages, i.pageRevisions, i.units]),
      [["x", "bo", "", null, 0, 0, 130], ["agent", "ada", "reviewer", "claude", 7, 3, 10], ["app", "", "github", null, 2, 0, 2]]);
    assert.ok(pro.billing.usage.since);
  }, { shard: true }));

integration("credit packs admit only Pro owners and settle once under concurrency", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const id = `pack-${randomUUID()}`;
  const db = createAuthorityDatabase({ connectionString, shardId: id, applicationName: "credit-packs-test", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 5_000 });
  const packs = new PostgresCreditPackRepository(db, id, spaceBilling);
  const create = (actorUserId = id, commandId = "buy") => packs.create({ requestId: randomUUID(), commandId, spaceId: id, actorUserId });
  try {
    await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ($1,'active','test',now(),now())`, [id]);
    await client.query(`INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at) VALUES ($1,$1,1,'active','test',now(),now())`, [id]);
    await client.query(`INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$1,'pack test',$1,1,'{}',now(),now())`, [id]);
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at) VALUES ($1,$1,'owner',1,now(),now())`, [id]);
    await client.query(`INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ($1,1,now())`, [id]);
    await assert.rejects(create(), (e) => e.code === "credit_pack_pro_required");
    await client.query(`INSERT INTO data.space_billing_subscriptions (space_id,billing_owner_user_id,billing_provider,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at)
      VALUES ($1,$1,'stripe',$1,$1,'price','pro','active',1,now(),1,now(),now())`, [id]);
    await assert.rejects(create(`${id}-outsider`), (e) => e.code === "billing_owner_required");
    const [purchase, concurrent] = await Promise.all([create(), create(id, "another-tab")]);
    assert.equal(purchase.purchase_id, concurrent.purchase_id);
    assert.equal((await create()).purchase_id, purchase.purchase_id);
    const payment = { purchaseId: purchase.purchase_id, spaceId: id, ownerUserId: id, sessionId: `cs_test_${randomUUID()}`, amountCents: 1_000, currency: "usd" };
    for (const bad of [{ amountCents: 1 }, { currency: "eur" }, { ownerUserId: "other" }]) {
      await assert.rejects(packs.settle(randomUUID(), { ...payment, ...bad }), (e) => e.code === "credit_purchase_mismatch");
    }
    const results = await Promise.all([packs.settle("webhook", payment), packs.settle("browser", payment)]);
    assert.equal(results.filter((r) => r.credited).length, 1);
    await packs.record({ requestId: "rec-after", spaceId: id, purchaseId: purchase.purchase_id, sessionId: payment.sessionId });
    await client.query("DELETE FROM data.idempotency_keys WHERE space_id=$1", [id]);
    assert.equal((await packs.settle("after-replay-expiry", payment)).replayed, true);
    await assert.rejects(packs.settle("diff-session", { ...payment, sessionId: "cs_test_other" }), (e) => e.code === "credit_purchase_mismatch");
    assert.equal(Number((await client.query("SELECT pack_balance FROM data.space_credit_state WHERE space_id=$1", [id])).rows[0].pack_balance), 5_000);
    assert.equal((await client.query("SELECT status FROM data.space_credit_purchases WHERE space_id=$1", [id])).rows[0].status, "completed");
  } finally {
    for (const table of ["space_credit_purchases", "space_credit_state", "space_billing_subscriptions", "space_control_heads", "idempotency_keys", "outbox", "space_members", "spaces"]) {
      await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [id]);
    }
    await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [id]);
    await client.query("DELETE FROM control.postgres_shards WHERE shard_id=$1", [id]);
    await client.end();
  }
});

integration("Apple commerce watches baseline, deduplicate across lease loss, fence access/credential changes, and reset epochs on resubscribe", async () => {
  const waiting = [{ kind: "subscription", id: "s1", state: "WAITING_FOR_REVIEW" }];
  const reviewed = [{ kind: "subscription", id: "s1", state: "IN_REVIEW" }];
  const withCommerce = async (work) => {
    const { client, database, sql } = await connectorDatabase("apple-commerce-test");
    const space = `apple-${randomUUID()}`, connection = `${space}:appstoreconnect`, relation = `${space}:relation`;
    const repo = new PostgresAppleCommerceRepository(database);
    try {
      await sql(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES($1,'owner','owner',1,now(),now())`, [space]);
      await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES($1,$1,'test','test','open',$1,1,now(),now())`, [space]);
      await sql(`INSERT INTO data.app_connector_connections(space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
        VALUES($1,$2,1,'appstoreconnect','Apple','configured','api-token','[]','[]','[]','[]','owner',$1,now(),now())`, [space, connection]);
      await sql(`INSERT INTO data.app_connector_credentials(connection_id,space_id,field_names_json,encrypted_value_json,version,updated_by,created_at,updated_at) VALUES($1,$2,'[]','{}',1,'owner',now(),now())`, [connection, space]);
      const subscribe = () => sql(`INSERT INTO data.app_source_relations(relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
        VALUES($1,$2,$3,$3,'repository','appstoreconnect:com.example.app','["commerce"]',1,'owner',now(),now())`, [relation, connection, space]);
      await subscribe();
      const due = () => sql("UPDATE data.app_apple_commerce_watches SET available_at=now()-interval '1 minute' WHERE relation_id=$1", [relation]);
      await work({ repo, sql, space, connection, relation, due, subscribe });
    } finally {
      for (const table of ["app_source_relations", "channels", "app_connector_credentials", "app_connector_connections", "space_members"]) await sql(`DELETE FROM data.${table} WHERE space_id=$1`, [space]);
      await database.close?.(); await client.end();
    }
  };

  await withCommerce(async ({ repo, sql, relation, due, subscribe }) => {
    const claims = await Promise.all([repo.claim(), repo.claim()]);
    assert.equal(claims.flat().length, 1);
    const first = claims.flat()[0];
    assert.deepEqual(await repo.route(first), { spaceId: first.spaceId, channelId: first.channelId, authorityRootUserId: "owner", features: ["commerce"] });
    assert.deepEqual(await repo.stage(first, waiting), []);
    const scope = { spaceId: first.spaceId, channelId: first.channelId, userId: "owner", sourceRef: first.sourceRef };
    const status = await repo.status(scope);
    assert.ok(status.products === 1 && status.pending === 0 && status.observedAt.endsWith("Z"));
    assert.deepEqual([await repo.status({ ...scope, userId: "outsider" }), await repo.status({ ...scope, channelId: "other" })], [null, null]);
    await repo.finish(first, false);
    const cadence = (await sql("SELECT extract(epoch FROM available_at)::numeric % 300=0 AS next_cron_boundary, available_at<=now()+interval '5 minutes' AS within_one_pass FROM data.app_apple_commerce_watches WHERE relation_id=$1", [relation])).rows[0];
    assert.deepEqual([cadence.next_cron_boundary, cadence.within_one_pass], [true, true]);
    await due();
    const [second] = await repo.claim();
    const change = await repo.stage(second, reviewed);
    assert.deepEqual(change, [{ kind: "subscription", id: "s1", state: "IN_REVIEW", previous: "WAITING_FOR_REVIEW", sequence: "1" }]);
    assert.deepEqual(await repo.stage(second, reviewed), change);
    await sql("UPDATE data.app_apple_commerce_watches SET lease_until=now()-interval '1 second' WHERE relation_id=$1", [relation]);
    assert.equal(await repo.current(second), false);
    const [recovery] = await repo.claim();
    assert.deepEqual(recovery.pending, change);
    await repo.delivered(second, "1"); await repo.finish(second, false);
    assert.equal(await repo.current(recovery), true);
    await repo.delivered(recovery, "1"); await repo.finish(recovery, false); await due();
    const [last] = await repo.claim();
    assert.deepEqual([last.pending, await repo.stage(last, reviewed)], [[], []]);

    // Resubscribe starts a new watchId epoch.
    await sql("DELETE FROM data.app_source_relations WHERE relation_id=$1", [relation]);
    await subscribe();
    const [after] = await repo.claim();
    assert.notEqual(after.watchId, last.watchId);
    assert.equal(await repo.current(last), false);
    assert.deepEqual(await repo.stage(after, waiting), []);
    assert.equal((await repo.stage(after, reviewed))[0].sequence, "1");
  });

  for (const change of ["permission", "subscription", "credential", "disconnect"]) {
    await withCommerce(async ({ repo, sql, space, relation, connection, due }) => {
      const [first] = await repo.claim(); await repo.stage(first, waiting); await repo.stage(first, reviewed);
      if (change === "permission") await sql("UPDATE data.space_members SET role='viewer' WHERE space_id=$1", [space]);
      if (change === "subscription") await sql("UPDATE data.app_source_relations SET version=version+1 WHERE relation_id=$1", [relation]);
      if (change === "credential") await sql("UPDATE data.app_connector_credentials SET version=version+1 WHERE connection_id=$1", [connection]);
      if (change === "disconnect") await sql("UPDATE data.app_connector_connections SET status='disconnected' WHERE connection_id=$1", [connection]);
      assert.deepEqual([await repo.current(first), await repo.route(first)], [false, null]);
      await assert.rejects(repo.stage(first, reviewed), /access changed/);
      await repo.finish(first, true); await due();
      const next = await repo.claim();
      if (change === "subscription" || change === "credential") {
        assert.deepEqual([next.length, next[0].snapshot, next[0].pending], [1, null, []]);
        assert.equal((await repo.status({ spaceId: space, channelId: space, userId: "owner", sourceRef: first.sourceRef })).observedAt, null);
        assert.deepEqual(await repo.stage(next[0], reviewed), []);
      } else assert.deepEqual(next, []);
      await sql("DELETE FROM data.app_source_relations WHERE relation_id=$1", [relation]);
      assert.equal((await sql("SELECT * FROM data.app_apple_commerce_watches WHERE relation_id=$1", [relation])).rows.length, 0);
    });
  }
});

integration("Stripe multi-merchant accounts: isolation, revocation, leased refresh, concurrency, pagination, and legacy expand adoption", async () => {
  const material = "stripe-account-fixture-key", clientId = "ca_fixture", a = "acct_first", b = "acct_second";
  const grant = (id, changes = {}) => ({
    accountId: id, appClientId: clientId, name: id, generation: randomUUID(),
    accessToken: `access-${id}`, refreshToken: `refresh-${id}`, expiresAt: Date.now() + 3_600_000,
    authorizedAt: new Date(Date.now() - 5_000).toISOString(), ...changes,
  });
  const seedStripe = async (sql, spaceId) => {
    await sql(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at) VALUES ($1,'stripe-owner','owner',1,now(),now()),($1,'stripe-member','member',1,now(),now())`, [spaceId]);
    await sql(`INSERT INTO data.app_connector_connections (connection_id,space_id,provider_id,provider_name,auth_mode,status,version,created_by,search_rank_sequence,channel_ids_json,capabilities_json,secret_refs_json,scopes_json,created_at,updated_at)
      VALUES ($1||':stripe',$1,'stripe','Stripe','oauth','configured',1,'stripe-owner',$2,'[]','[]','[]','[]',now(),now())`, [spaceId, randomUUID()]);
  };
  const withStripe = async (run) => {
    const { client, database, sql } = await connectorDatabase("stripe-accounts-test");
    const spaceId = `stripe-accounts-${randomUUID()}`;
    try {
      await seedStripe(sql, spaceId);
      const repo = new PostgresStripeAccountRepository(database, material);
      const snapshot = async () => {
        const r = (await sql("SELECT version,search_rank_sequence FROM data.app_connector_connections WHERE connection_id=$1", [`${spaceId}:stripe`])).rows[0];
        return { connectionVersion: Number(r.version), connectionGeneration: r.search_rank_sequence };
      };
      const connect = async (value) => repo.connect({ spaceId, actorUserId: "stripe-owner", grant: value, snapshot: await snapshot() });
      const route = (id) => repo.eventConnections({ appClientId: clientId, accountId: id, limit: 50 });
      const list = (after) => repo.list({ spaceId, actorUserId: "stripe-owner", ...(after ? { after } : {}) });
      const claim = (id) => repo.claimRefresh({ spaceId, accountId: id, appClientId: clientId });
      await run({ repo, database, sql, spaceId, snapshot, connect, route, list, claim });
    } finally {
      await cleanupSpaceRowsAndClose(sql, database, client, ["app_connector_credentials", "app_connector_connections", "space_members"], spaceId);
    }
  };

  await withStripe(async ({ repo, sql, spaceId, connect, list, route, claim }) => {
    const first = grant(a); await connect(first); await connect(grant(b));
    assert.deepEqual((await list()).accounts.map((x) => x.id), [a, b]);
    assert.deepEqual([(await route(a))[0].spaceId, (await route(b))[0].spaceId], [spaceId, spaceId]);
    assert.equal((await claim(a)).grant.accessToken, `access-${a}`);
    assert.doesNotMatch(JSON.stringify(await list()), /access-|refresh-/);
    const stored = (await sql("SELECT * FROM data.app_stripe_account_grants WHERE space_id=$1", [spaceId])).rows;
    assert.doesNotMatch(JSON.stringify(stored), /access-acct|refresh-acct/);
    const origB = stored.find((r) => r.account_id === b).encrypted_value_json;
    await sql("UPDATE data.app_stripe_account_grants SET encrypted_value_json=$2::jsonb WHERE connection_id=$1 AND account_id=$3", [`${spaceId}:stripe`, JSON.stringify(stored.find((r) => r.account_id === a).encrypted_value_json), b]);
    await assert.rejects(claim(b), /integrity check/);
    await sql("UPDATE data.app_stripe_account_grants SET encrypted_value_json=$2::jsonb WHERE connection_id=$1 AND account_id=$3", [`${spaceId}:stripe`, JSON.stringify(origB), b]);
    await assert.rejects(repo.list({ spaceId, actorUserId: "stripe-member" }));
    await connect(grant(a, { accessToken: "new-access-a", refreshToken: "new-refresh-a" }));
    await repo.rejectGrant({ spaceId, accountId: a, generation: first.generation });
    await assert.rejects(repo.remove({ spaceId, actorUserId: "stripe-owner", accountId: a, generation: first.generation }), /changed/);
    assert.deepEqual([(await claim(b)).grant.accessToken, (await claim(a)).grant.accessToken], [`access-${b}`, "new-access-a"]);

    // Revocation eventAt fencing + removal.
    const eventAt = new Date(Date.now() - 2_000).toISOString();
    const retire = () => repo.retireAccount({ appClientId: clientId, accountId: a, eventAt, limit: 50 });
    assert.deepEqual([await retire(), await route(a), (await route(b)).length], [1, [], 1]);
    assert.equal((await list()).accounts.find((x) => x.id === a).status, "reconnect");
    await connect(grant(a, { authorizedAt: new Date().toISOString() }));
    assert.deepEqual([await retire(), (await route(a)).length], [0, 1]);
    const newest = (await list()).accounts.find((x) => x.id === a);
    await repo.remove({ spaceId, actorUserId: "stripe-owner", accountId: a, generation: newest.generation });
    assert.equal((await route(b)).length, 1);

    // Pagination >50 rows.
    await connect(grant(a));
    await sql(`INSERT INTO data.app_stripe_account_grants (connection_id,space_id,account_id,app_client_id,display_name,grant_generation,authorized_at,connected_by,status,credential_version,envelope_kind,encrypted_value_json,updated_at)
      SELECT connection_id,space_id,'acct_page'||lpad(n::text,3,'0'),app_client_id,'Merchant '||n,gen_random_uuid(),authorized_at,connected_by,'reconnect',1,'account',NULL,updated_at
      FROM data.app_stripe_account_grants CROSS JOIN generate_series(1,60) n WHERE connection_id=$1 AND account_id=$2`, [`${spaceId}:stripe`, a]);
    const p1 = await list(), p2 = await list(p1.after);
    assert.deepEqual([p1.accounts.length, p2.accounts.length, p2.after], [50, 12, null]);
  });

  await withStripe(async ({ repo, database, spaceId, connect, claim, route, list }) => {
    await connect(grant(a, { expiresAt: Date.now() - 1 })); await connect(grant(b));
    const competing = await Promise.allSettled([claim(a), claim(a)]);
    assert.equal(competing.filter((v) => v.status === "fulfilled").length, 1);
    assert.equal(competing.find((v) => v.status === "rejected").reason.status, 503);
    const leased = competing.find((v) => v.status === "fulfilled").value;
    assert.equal((await claim(b)).lease, null);
    const rotated = { ...leased.grant, accessToken: "rotated-a", refreshToken: "rotated-refresh-a", expiresAt: Date.now() + 3_600_000 };
    await repo.finishRefresh({ spaceId, claim: leased, grant: rotated });
    await repo.finishRefresh({ spaceId, claim: leased, grant: rotated });
    assert.equal((await claim(a)).grant.accessToken, "rotated-a");
    await connect(grant(a, { expiresAt: Date.now() - 1 }));
    const stale = await claim(a);
    await connect(grant(a, { accessToken: "reconnected-a", refreshToken: "reconnected-refresh-a" }));
    await assert.rejects(repo.finishRefresh({ spaceId, claim: stale, grant: { ...stale.grant, accessToken: "late-a", refreshToken: "late-refresh-a", expiresAt: Date.now() + 3_600_000 } }), /changed/);
    assert.equal((await claim(a)).grant.accessToken, "reconnected-a");

    await connect(grant(a, { expiresAt: Date.now() - 1 }));
    await repo.finishRefresh({ spaceId, claim: await claim(a) });
    assert.deepEqual([await route(a), (await list()).accounts.find((x) => x.id === a).status], [[], "reconnect"]);
    await repo.rejectGrant({ spaceId, accountId: b, generation: (await claim(b)).grant.generation });
    assert.deepEqual(await route(b), []);
    await new PostgresAppCredentialRepository(database, material).put({
      requestId: randomUUID(), spaceId, providerId: "stripe", actorUserId: "stripe-owner",
      fields: { signingSecret: "whsec_manual_fixture" }, policy: { allowed: ["signingSecret"] }, at: new Date().toISOString(),
    });
    assert.deepEqual([(await list()).accounts, await route(b)], [[], []]);
  });

  await withStripe(async ({ repo, sql, spaceId, snapshot, connect, route, list }) => {
    const orig = await snapshot();
    const outcomes = await Promise.allSettled([a, b].map((id) => repo.connect({ spaceId, actorUserId: "stripe-owner", grant: grant(id), snapshot: orig })));
    assert.deepEqual([outcomes.filter((v) => v.status === "fulfilled").length, (await list()).accounts.length], [1, 1]);
    await sql("UPDATE data.app_connector_connections SET status='disconnected',version=version+1 WHERE connection_id=$1", [`${spaceId}:stripe`]);
    await assert.rejects(repo.connect({ spaceId, actorUserId: "stripe-owner", grant: grant("acct_late"), snapshot: orig }), /changed/);
    assert.deepEqual([await route(a), await route(b)], [[], []]);
    await connect(grant("acct_late"));
    assert.equal((await route("acct_late")).length, 1);
  });

  // Expand migration adoption.
  await withIsolatedDb("stripe_migration", async ({ client, session }) => {
    const sql = (text, values) => client.query(text, values);
    const spaceId = `stripe-legacy-${randomUUID()}`;
    await seedStripe(sql, spaceId);
    await sql("DROP TABLE data.app_stripe_account_grants");
    const fields = { oauthToken: "legacy-access", oauthRefreshToken: "legacy-refresh", oauthExpiresAt: String(Date.now() + 3_600_000), stripeUserId: a };
    const envelope = await encryptSecretValue(material, `app-connection:${spaceId}:stripe`, "credentials", 7, JSON.stringify(fields));
    await sql(`INSERT INTO data.app_connector_credentials(connection_id,space_id,version,field_names_json,encrypted_value_json,updated_by,created_at,updated_at) VALUES ($1||':stripe',$1,7,$2::jsonb,$3::jsonb,'stripe-owner',now(),now())`, [spaceId, JSON.stringify(Object.keys(fields)), JSON.stringify(envelope)]);
    await sql(`INSERT INTO data.app_connector_oauth_installations(connection_id,space_id,provider_id,app_client_id,installation_id,credential_version,updated_at,grant_generation) VALUES ($1||':stripe',$1,'stripe',$2,$3,7,now(),gen_random_uuid())`, [spaceId, clientId, a]);
    await sql(await readFile(new URL("../migrations/0231_expand_stripe_account_grants.sql", import.meta.url), "utf8"));
    assert.equal((await sql("SELECT legacy_pending FROM data.app_stripe_account_grants")).rows[0].legacy_pending, true);
    await new PostgresAppCredentialRepository(session, material).put({
      requestId: randomUUID(), spaceId, providerId: "stripe", actorUserId: "hub:oauth-refresh", asHub: true,
      expectedVersion: 7, fields: { oauthToken: "latest-legacy-access" }, policy: { allowed: ["oauthToken"] }, at: new Date().toISOString(),
    });
    const repo = new PostgresStripeAccountRepository(session, material);
    assert.equal((await repo.list({ spaceId, actorUserId: "stripe-owner" })).accounts[0].id, a);
    assert.equal((await repo.claimRefresh({ spaceId, accountId: a, appClientId: clientId })).grant.accessToken, "latest-legacy-access");
    assert.deepEqual([
      (await sql("SELECT count(*)::int AS n FROM data.app_connector_credentials")).rows[0].n,
      (await sql("SELECT count(*)::int AS n FROM data.app_connector_oauth_installations")).rows[0].n,
      (await repo.list({ spaceId, actorUserId: "stripe-owner" })).accounts.length,
    ], [0, 0, 1]);
  }, { shard: true, authority: false });
});
