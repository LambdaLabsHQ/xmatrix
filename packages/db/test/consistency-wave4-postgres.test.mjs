import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  createAuthorityDatabase,
  PostgresAppRepository,
  PostgresAppleBillingRepository,
  PostgresBillingRepository,
  PostgresContentRepository,
  PostgresNornProgramRepository,
  PostgresPageRepository,
  PostgresSpaceControlRepository,
  PostgresSpaceSecretRepository,
  readPageNornPrograms,
} from "../dist/index.js";
import { spaceBilling } from "../../billing-official/dist/index.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("Wave 4 billing: grant never blocks earlier paid webhook, expired google parity across billing-official, durableWrite seat limit, ownership transfer", async (t) => {
  const pg = await isolatedPostgres("wave4_billing", { shard: true });
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  const billing = new PostgresBillingRepository(db, "shard-0");

  await spaces.createSpace({
    requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-bill", ownerUserId: "owner", name: "Bill Space",
  });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-bill", spaceId: "sp-bill",
    name: "General", mode: "open", principal: { kind: "user", id: "owner" },
  });

  // D7-09: Complimentary Pro grant stamped now must not cause an earlier paid receipt to be dropped as stale.
  const grantEnd = new Date(Date.now() + 7 * 86_400_000).toISOString();
  await billing.applyGrant({
    requestId: randomUUID(), grantId: "grant-1", spaceId: "sp-bill", userId: "owner", periodEnd: grantEnd,
  });
  const earlierPaidAt = new Date(Date.now() - 60_000).toISOString();
  const paidEnd = new Date(Date.now() + 30 * 86_400_000).toISOString();
  const applied = await billing.applyProviderEvent({
    requestId: randomUUID(), commandId: randomUUID(), providerEventId: "evt-paid-earlier",
    eventType: "apple.subscription.reconciled", payloadDigest: "a".repeat(64),
    eventCreatedAt: earlierPaidAt,
    subscription: {
      billingProvider: "apple", id: "sub-apple-1", customerId: "cust-1", priceId: "pro-monthly",
      status: "active", quantity: 1, currentPeriodEnd: paidEnd, cancelAtPeriodEnd: false,
      spaceId: "sp-bill", billingOwnerUserId: "owner",
    },
  });
  assert.notEqual(applied.ignoredStale, true, "paid receipt with earlier signedAt must override grant instead of ignored_stale");
  const readAfterPaid = await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: "sp-bill", actorUserId: "owner" });
  assert.equal(readAfterPaid.billing.subscription?.billingProvider, "apple");

  // D7-13: Renewals/cancellations for existing provider_subscription_id must still settle after Space ownership transfer.
  await pg.run(`UPDATE data.space_members SET role='member' WHERE space_id='sp-bill' AND user_id='owner'`);
  await pg.run(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
    VALUES('sp-bill','new-owner','owner',1,now(),now())`);
  await pg.run(`UPDATE data.spaces SET owner_user_id='new-owner' WHERE space_id='sp-bill'`);
  const renewed = await billing.applyProviderEvent({
    requestId: randomUUID(), commandId: randomUUID(), providerEventId: "evt-after-transfer",
    eventType: "apple.subscription.renewed", payloadDigest: "b".repeat(64),
    eventCreatedAt: new Date(Date.now() + 1_000).toISOString(),
    subscription: {
      billingProvider: "apple", id: "sub-apple-1", customerId: "cust-1", priceId: "pro-monthly",
      status: "active", quantity: 1, currentPeriodEnd: paidEnd, cancelAtPeriodEnd: true,
      spaceId: "sp-bill", billingOwnerUserId: "owner",
    },
  });
  assert.notEqual(renewed.ignoredStale, true, "existing subscription webhook must settle after Space ownership transfer");

  // D7-11: durableWrite must refuse over-seat-limit Pro Spaces symmetrically with message().
  // Space currently has 2 members (owner + new-owner) and seat_quantity = 1.
  const nowIso = new Date().toISOString();
  const durableRefusal = await db.transaction({ requestId: randomUUID(), operation: "test.durable_write_seat_limit" }, (tx) =>
    spaceBilling.durableWrite(tx, {
      spaceId: "sp-bill", author: "agent", creditsWaived: false,
      ownerUserId: "new-owner", authorName: "agent", now: nowIso,
    }));
  assert.equal(durableRefusal?.code, "billing_seat_limit");

  // D7-10: Expired google subscription must be treated as Free across readSpaceBilling AND billing-official.
  const past = new Date(Date.now() - 3_600_000).toISOString();
  await pg.run(`UPDATE data.space_billing_subscriptions
    SET billing_provider='google', current_period_end=$1, seat_quantity=5 WHERE space_id='sp-bill'`, [past]);
  const readGoogle = await billing.readSpaceBilling({ requestId: randomUUID(), spaceId: "sp-bill", actorUserId: "new-owner" });
  assert.equal(readGoogle.billing.plan, "free");
  // Reduce to 1 member so seat_limit doesn't trigger; exhaust 500 monthly account Free credits so only an active Pro plan would allow a write.
  await pg.run(`DELETE FROM data.space_members WHERE space_id='sp-bill' AND user_id='owner'`);
  const currentMonth = `${nowIso.slice(0, 7)}-01`;
  await pg.run(`INSERT INTO data.account_free_credit_state(owner_user_id,period_start,credits_used,version,created_at,updated_at)
    VALUES('new-owner',$1::date,500,1,now(),now()) ON CONFLICT(owner_user_id) DO UPDATE SET period_start=$1::date,credits_used=500`, [currentMonth]);
  const googleExpiredWrite = await db.transaction({ requestId: randomUUID(), operation: "test.google_expired" }, (tx) =>
    spaceBilling.durableWrite(tx, {
      spaceId: "sp-bill", author: "user", creditsWaived: false,
      ownerUserId: "new-owner", authorName: "new-owner", now: nowIso,
    }));
  assert.equal(googleExpiredWrite?.code, "payment_required", "expired google subscription must NOT be admitted as Pro in billing-official");

  // D7-12: Apple seat group period_end must exclude revoked seats and compute maxSignedAt monotonically.
  await pg.run(`INSERT INTO control.user_space_memberships(user_id,space_id,role,membership_version,updated_at)
    VALUES('apple-owner','sp-apple','owner',1,now()),('apple-member','sp-apple','member',1,now())`);
  const apple = new PostgresAppleBillingRepository(db, billing);
  const activeExp = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const revokedLongerExp = new Date(Date.now() + 90 * 86_400_000).toISOString();
  const t1 = new Date(Date.now() - 5_000).toISOString();
  const t2 = new Date(Date.now() - 1_000).toISOString();
  await apple.claimAssignedSeat(randomUUID(), {
    environment: "Production", originalTransactionId: "9001", productId: "sh.xmatrix.app.pro.monthly",
    expiresAt: activeExp, active: true, signedAt: t2, userId: "apple-owner", spaceId: "sp-apple", groupKey: "org:acme",
  });
  const groupState = await apple.claimAssignedSeat(randomUUID(), {
    environment: "Production", originalTransactionId: "9002", productId: "sh.xmatrix.app.pro.monthly",
    expiresAt: revokedLongerExp, active: false, signedAt: t1, userId: "apple-member", spaceId: "sp-apple", groupKey: "org:acme",
  });
  assert.equal(groupState.activeSeats, 1);
  assert.equal(Date.parse(groupState.periodEnd ?? ""), Date.parse(activeExp), "revoked seat expires_at must not extend group period_end");
  assert.equal(Date.parse(groupState.maxSignedAt), Date.parse(t2), "maxSignedAt must track monotonic max across seats");
});

integration("Wave 4 auth & isolation: inherited effectivelyRestricted, pageMediaHolding, closed-channel listExecutions & secret cardRows, Norn reopen & retiredFromPageAt", async (t) => {
  const pg = await isolatedPostgres("wave4_auth_norn", { shard: true });
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  const pages = new PostgresPageRepository(db);
  const content = new PostgresContentRepository(db, "shard-0");
  const apps = new PostgresAppRepository(db);
  const secrets = new PostgresSpaceSecretRepository(db, "wave4-secret-test-material-0123456789");

  await spaces.createSpace({
    requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-iso", ownerUserId: "owner", name: "Iso Space",
  });
  await pg.run(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
    VALUES('sp-iso','member','member',1,now(),now()),('sp-iso','viewer','viewer',1,now(),now())`);
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-open", spaceId: "sp-iso",
    name: "Open", mode: "open", principal: { kind: "user", id: "owner" },
  });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-closed", spaceId: "sp-iso",
    name: "Secret", mode: "closed", principal: { kind: "user", id: "owner" },
  });

  // D7-02 + D7-08: Child of restricted page reports effectivelyRestricted=true; its media has heldByOpenPage=false.
  const { page: restrictedParent } = await pages.create({
    requestId: randomUUID(), spaceId: "sp-iso", principal: { kind: "user", id: "owner" },
    title: "Secret Root", body: "# Secret Root\n", accessMode: "restricted",
  });
  const { page: childPage } = await pages.create({
    requestId: randomUUID(), spaceId: "sp-iso", principal: { kind: "user", id: "owner" },
    title: "Child Under Secret", body: "# Child Under Secret\n", parentPageId: restrictedParent.pageId, accessMode: "open",
  });
  const { page: openPage } = await pages.create({
    requestId: randomUUID(), spaceId: "sp-iso", principal: { kind: "user", id: "owner" },
    title: "Open Page", body: "# Open Page\n", accessMode: "open",
  });
  const childAccess = await pages.access({
    requestId: randomUUID(), spaceId: "sp-iso", pageId: childPage.pageId, principal: { kind: "user", id: "owner" },
  });
  assert.equal(childAccess.accessMode, "open");
  assert.equal(childAccess.effectivelyRestricted, true);

  const hash = "e".repeat(64);
  await pg.run(`INSERT INTO data.content_objects
    (space_id,object_id,object_kind,storage_key,checksum,byte_length,direct_child_count,direct_child_bytes,direct_children_digest,created_at,gc_not_before)
    VALUES('sp-iso',$1,'xmatrix.blob.v1','k',$2,10,0,0,'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',now(),now())`, [`sha256:${hash}`, hash]);
  await pg.run(`INSERT INTO data.content_refs(space_id,root_set_id,generation,ref_id,owner_kind,owner_id,child_object_id,child_checksum,child_bytes,logical_bytes,created_at)
    VALUES('sp-iso','space:sp-iso',0,$1,'page_media',$2,$3,$4,10,10,now())`,
    [`page-media:${childPage.pageId}:${hash}`, childPage.pageId, `sha256:${hash}`, hash]);
  const onOpen = await content.pageMediaHolding({
    requestId: randomUUID(), spaceId: "sp-iso", pageId: openPage.pageId, contentHash: hash,
  });
  assert.equal(onOpen.heldForPage, false);
  assert.equal(onOpen.heldByOpenPage, false, "media held only by child of restricted page must not be served from an open page");
  const onChild = await content.pageMediaHolding({
    requestId: randomUUID(), spaceId: "sp-iso", pageId: childPage.pageId, contentHash: hash,
  });
  assert.equal(onChild.heldForPage, true);

  // D7-05: listExecutions filters closed-channel executions from excluded members & filters by providerIds.
  await pg.run(`INSERT INTO data.app_connector_executions
    (execution_id,space_id,channel_id,message_id,provider_id,provider_name,action_id,status,requested_by,version,created_at,updated_at)
    VALUES
      ('ex-open','sp-iso','ch-open','m1','github','GitHub','read','completed','owner',1,now(),now()),
      ('ex-closed','sp-iso','ch-closed','m2','stripe','Stripe','read','completed','owner',1,now(),now())`);
  const memberExecs = await apps.listExecutions({
    requestId: randomUUID(), spaceId: "sp-iso", actorUserId: "member", limit: 20,
  });
  assert.deepEqual(memberExecs.executions.map((e) => e.id), ["ex-open"], "member excluded from closed channel must not see closed-channel executions");
  const ownerStripeExecs = await apps.listExecutions({
    requestId: randomUUID(), spaceId: "sp-iso", actorUserId: "owner", limit: 20, providerIds: ["stripe"],
  });
  assert.deepEqual(ownerStripeExecs.executions.map((e) => e.id), ["ex-closed"]);

  // D7-07: secret cardRows must not leak closed-channel Runs to excluded Space members.
  await pg.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES('ch-closed:1#1','owner','ch-closed','running',1,'{}'::jsonb,now(),now())`);
  await secrets.put({ spaceId: "sp-iso", userId: "owner", secretRef: "api_key", value: "top-secret-val" });
  await assert.rejects(
    secrets.requestStatus({ userId: "member", runId: "ch-closed:1#1", channelId: "ch-closed", secretRef: "api_key" }),
    { code: "run_not_found" },
    "excluded member must not probe closed-channel secret cards",
  );
  const ownerCard = await secrets.requestStatus({
    userId: "owner", runId: "ch-closed:1#1", channelId: "ch-closed", secretRef: "api_key",
  });
  assert.equal(ownerCard.saved, true);

  // D7-21 + D7-24: settledRequestForReopen blocks viewers/non-holders; recordSettledRequestRevision updates ledger_json; readPageNornPrograms exposes retiredFromPageAt.
  const norn = new PostgresNornProgramRepository(db, {
    spaceId: "sp-iso", shardId: "shard-0", placementEpoch: 1,
  });
  await pg.run(`INSERT INTO data.norn_programs
    (space_id,program_id,channel_id,page_id,page_name,author_kind,author_id,authority_user_id,source,state,retired_from_page_at,ledger_json,created_at,updated_at)
    VALUES('sp-iso','prog-1','ch-open',$1,'deploy','user','owner','owner','ask(@member,"go?")','completed',now(),
      '{"requests":{"r1":{"reply":{"tag":"Answered","value":{"type":"string","value":"Yes"}}}}}'::jsonb,now(),now())`,
    [openPage.pageId]);
  await pg.run(`INSERT INTO data.norn_requests
    (space_id,program_id,request_id,request_ref,channel_id,holder,holder_user_id,epoch,delivery_message_id,delivered_at,settled_at,created_at)
    VALUES('sp-iso','prog-1','r1','ref-1','ch-open','@member','member',1,'m-deliv',now(),now(),now())`);

  const viewerReopen = await norn.settledRequestForReopen({
    requestId: randomUUID(), channelId: "ch-open", requestRef: "ref-1", userId: "viewer",
  });
  assert.equal(viewerReopen, undefined, "read-only viewer must not reopen a settled request");
  const holderReopen = await norn.settledRequestForReopen({
    requestId: randomUUID(), channelId: "ch-open", requestRef: "ref-1", userId: "member",
  });
  assert.equal(holderReopen?.programId, "prog-1");
  const revisedOk = await norn.recordSettledRequestRevision({
    requestId: randomUUID(), channelId: "ch-open", programId: "prog-1", ledgerRequestId: "r1",
    reply: { tag: "Answered", value: { type: "string", value: "No" } },
    revisedByUserId: "member", revisedAt: new Date().toISOString(),
  });
  assert.equal(revisedOk, true);
  const [progRow] = await pg.run(`SELECT ledger_json->'requests'->'r1'->'reply'->'value'->>'value' AS val,
    ledger_json->'requests'->'r1'->'previousReply'->'value'->>'value' AS prev
    FROM data.norn_programs WHERE program_id='prog-1'`);
  assert.equal(progRow.val, "No");
  assert.equal(progRow.prev, "Yes");

  const pageProgs = await readPageNornPrograms(db, { requestId: randomUUID(), spaceId: "sp-iso", pageId: openPage.pageId });
  assert.equal(pageProgs.length, 1);
  assert.ok(pageProgs[0]?.retiredFromPageAt, "readPageNornPrograms must expose retiredFromPageAt");
});
