import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "pg";

import {
  CREDITS_PER_SEAT, FREE_SPACE_MESSAGE_LIMIT, GRACE_CREDITS_PER_SEAT, spaceBilling,
} from "../dist/index.js";

const connectionString = process.env.XMATRIX_TEST_POSTGRES_URL;
const integration = connectionString || process.env.XMATRIX_REQUIRE_POSTGRES_TEST === "true"
  ? test : test.skip;

// The publishing statement's parameter shape: $2 Space id, $6 commit time,
// $10 billable, $13 author kind, $14 credits waived, $15 the owner, $16 the
// author's name. The others carry the message itself and are typed here only.
const publish = (client, spaceId, billable, author = "user", at = new Date().toISOString(), waived = false,
  who = { owner: author === "app" ? "" : "owner-1", name: author === "agent" ? "claude" : author === "app" ? "github" : "" }) =>
  client.query({
    text: `WITH ${spaceBilling.message.ctes}
      SELECT admission.*, COALESCE(NOT $10 OR (${spaceBilling.message.accepts}), FALSE) AS accepted,
        $1::text, $3::text, $4::text, $5::text, $7::text, $8::text, $9::text, $11::text, $12::text,
        $13::text, $14::boolean, $15::text, $16::text FROM admission`,
    values: ["", spaceId, "", "", "", at, "", "", "", billable, "", "", author, waived, who.owner, who.name],
  }).then((result) => result.rows[0]);

/** A page revision by the Space's owner, or by their Agent "claude". */
const durableWrite = (client, input) => spaceBilling.durableWrite(transaction(client),
  { ownerUserId: "owner-1", authorName: input.author === "agent" ? "claude" : "", ...input });

const ledger = (client, spaceId) => client.query(`SELECT meter,author_kind,owner_user_id,author_name,write_kind,
  units::int AS units FROM data.space_credit_usage WHERE space_id=$1
  ORDER BY meter,author_kind,author_name,write_kind`, [spaceId]).then((result) => result.rows);

const transaction = (client) => ({
  query: (query) => client.query({ text: query.text, values: query.values }).then((result) => result.rows),
});

async function raceConcurrentPublish(left, right, firstArgs, secondArgs, now, expectedRejectionCode) {
  await left.query("BEGIN");
  await right.query("BEGIN");
  const first = await publish(left, ...firstArgs);
  const second = publish(right, ...secondArgs);
  await left.query("COMMIT");
  const late = await second;
  await right.query("COMMIT");
  assert.deepEqual([first.accepted, late.accepted], [true, false]);
  assert.equal(spaceBilling.message.rejection(late, { now })?.code, expectedRejectionCode);
}

integration("the per-account monthly Free allowance, cross-Space sharing, monthly reset, and 10-minute page edit coalescing hold against the real schema", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const owner = `official-owner-${crypto.randomUUID()}`;
  const spaceA = `official-billing-a-${crypto.randomUUID()}`;
  const spaceB = `official-billing-b-${crypto.randomUUID()}`;
  const now = "2026-12-15T12:00:00.000Z";
  const periodStart = "2026-12-01";
  try {
    await client.query("BEGIN");
    for (const spaceId of [spaceA, spaceB]) {
      await client.query(`INSERT INTO data.spaces
        (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,'Official billing test',$1,1,'{}',$3,$3)`, [spaceId, owner, now]);
      await spaceBilling.spaceCreated(transaction(client), { spaceId, now });
    }
    await client.query(`INSERT INTO data.account_free_credit_state
      (owner_user_id,period_start,credits_used,version,created_at,updated_at)
      VALUES ($1,$2,$3,1,$4,$4)`, [owner, periodStart, FREE_SPACE_MESSAGE_LIMIT - 2, now]);

    // A page revision in Space A takes 1 credit from the owner's monthly pool.
    assert.equal(await durableWrite(client, { spaceId: spaceA, now, kind: "page_revision", author: "person", pageId: "page-1" }), null);
    // Another revision by the same author on the same page within 10 minutes coalesces to 0 extra credits.
    assert.equal(await durableWrite(client, { spaceId: spaceA, now: "2026-12-15T12:05:00.000Z", kind: "page_revision", author: "person", pageId: "page-1" }), null);
    // A message in Space B draws the 500th (final) credit from the exact same owner pool.
    const last = await publish(client, spaceB, true, "user", "2026-12-15T12:06:00.000Z");
    assert.equal(last.accepted, true);
    assert.equal(spaceBilling.message.rejection(last, { now: "2026-12-15T12:06:00.000Z" }), null);
    // Even after hitting 500, an active 10-minute session on page-1 still coalesces for that same author.
    assert.equal(await durableWrite(client, { spaceId: spaceA, now: "2026-12-15T12:09:59.000Z", kind: "page_revision", author: "person", pageId: "page-1" }), null);
    // A different page, different author, or >= 10 minutes later requires a new credit and is refused with 402 + reset date.
    const diffPage = await durableWrite(client, { spaceId: spaceA, now: "2026-12-15T12:09:59.000Z", kind: "page_revision", author: "person", pageId: "page-2" });
    assert.equal(diffPage?.code, "payment_required");
    assert.equal(diffPage?.details?.resetsOn, "2027-01-01");
    const afterWindow = await durableWrite(client, { spaceId: spaceA, now: "2026-12-15T12:10:00.000Z", kind: "page_revision", author: "person", pageId: "page-1" });
    assert.equal(afterWindow?.code, "payment_required");
    const diffAuthor = await durableWrite(client, { spaceId: spaceA, now: "2026-12-15T12:05:00.000Z", kind: "page_revision", author: "agent", pageId: "page-1" });
    assert.equal(diffAuthor?.code, "payment_required");
    const over = await publish(client, spaceA, true, "user", "2026-12-15T12:07:00.000Z");
    assert.equal(over.accepted, false);
    assert.equal(spaceBilling.message.rejection(over, { now: "2026-12-15T12:07:00.000Z" })?.code, "payment_required");
    assert.equal((await publish(client, spaceA, false, "user", "2026-12-15T12:07:00.000Z")).accepted, true, "system messages are not billable");
    assert.deepEqual(await ledger(client, spaceA), [
      { meter: "free", author_kind: "user", owner_user_id: "owner-1", author_name: "", write_kind: "page_revision", units: 1 },
    ], "coalesced edits and refusals do not inflate the usage ledger");
    assert.deepEqual(await ledger(client, spaceB), [
      { meter: "free", author_kind: "user", owner_user_id: "owner-1", author_name: "", write_kind: "message", units: 1 },
    ]);

    // Next UTC month resets the owner's allowance atomically (and does not coalesce across month boundary).
    const nextMonth = "2027-01-01T00:01:00.000Z";
    const rolled = await publish(client, spaceA, true, "user", nextMonth);
    assert.equal(rolled.accepted, true);
    assert.equal(Number(rolled.free_message_count), 1);

    for (const [index, role] of ["owner", "member", "admin"].entries()) {
      assert.equal(await spaceBilling.seatAdmission(transaction(client), { spaceId: spaceA, now }), null, role);
      await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
        VALUES ($1,$2,$3,1,now(),now())`, [spaceA, `user-${index}`, role]);
    }
    assert.equal((await spaceBilling.seatAdmission(transaction(client), { spaceId: spaceA, now }))?.code,
      "billing_seat_limit");
    assert.equal(await spaceBilling.spaceDeletion(transaction(client), { spaceId: spaceA, now }), null);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});

integration("two Free Spaces owned by the same account racing for the 500th monthly credit admit exactly one", async () => {
  const setup = new Client({ connectionString });
  const [left, right] = [new Client({ connectionString }), new Client({ connectionString })];
  await Promise.all([setup.connect(), left.connect(), right.connect()]);
  const owner = `official-free-race-owner-${crypto.randomUUID()}`;
  const spaceA = `official-free-race-a-${crypto.randomUUID()}`;
  const spaceB = `official-free-race-b-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const periodStart = `${now.slice(0, 7)}-01`;
  try {
    for (const spaceId of [spaceA, spaceB]) {
      await setup.query(`INSERT INTO data.spaces
        (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,'Free race',$1,1,'{}',now(),now())`, [spaceId, owner]);
    }
    await setup.query(`INSERT INTO data.account_free_credit_state
      (owner_user_id,period_start,credits_used,version,created_at,updated_at)
      VALUES ($1,$2,$3,1,now(),now())`, [owner, periodStart, FREE_SPACE_MESSAGE_LIMIT - 1]);

    await raceConcurrentPublish(left, right, [spaceA, true, "user", now], [spaceB, true, "user", now], now, "payment_required");
  } finally {
    await setup.query("DELETE FROM data.account_free_credit_state WHERE owner_user_id=$1", [owner]);
    for (const spaceId of [spaceA, spaceB]) {
      for (const table of ["space_credit_usage", "spaces"]) {
        await setup.query(`DELETE FROM data.${table} WHERE space_id=$1`, [spaceId]);
      }
    }
    await Promise.all([setup.end(), left.end(), right.end()]);
  }
});

integration("a past-due Space in its grace takes no page revision", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const spaceId = `official-grace-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$1,'Grace test',$1,1,'{}',now(),now())`, [spaceId]);
    await spaceBilling.spaceCreated(transaction(client), { spaceId, now });
    await client.query(`INSERT INTO data.space_billing_subscriptions
      (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,
       seat_quantity,grace_until,provider_event_created_at,version,created_at,updated_at)
      VALUES ($1,'owner-1','cus_test',$1,'price_test','pro','past_due',1,now()+interval '1 day',now(),1,now(),now())`,
    [spaceId]);
    assert.equal((await durableWrite(client, { spaceId, now, kind: "page_revision", author: "person" }))?.code, "billing_grace_read_only");
    const usage = await client.query("SELECT credits_used FROM data.account_free_credit_state WHERE owner_user_id=$1", [spaceId]);
    assert.equal(usage.rows.length, 0, "a grace refusal takes nothing from the Free allowance");
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});

integration("a paid Space's Agent credits run included, packs, grace, then refuse", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const spaceId = `official-credits-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const state = (values) => client.query(`UPDATE data.space_credit_state SET included_used=$2,pack_balance=$3,
    grace_used=$4,pack_used=0 WHERE space_id=$1`, [spaceId, values.included, values.packs ?? 0, values.grace ?? 0]);
  const credits = async () => (await client.query(
    "SELECT * FROM data.space_credit_state WHERE space_id=$1", [spaceId])).rows[0];
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$1,'Credits test',$1,1,'{}',now(),now())`, [spaceId]);
    await spaceBilling.spaceCreated(transaction(client), { spaceId, now });
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,'owner-1','owner',1,now(),now())`, [spaceId]);
    await client.query(`INSERT INTO data.space_billing_subscriptions
      (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,
       seat_quantity,provider_event_created_at,version,created_at,updated_at)
      VALUES ($1,'owner-1','cus_test',$1,'price_test','pro','active',1,now(),1,now(),now())`, [spaceId]);

    // People write for free; an Agent's first write opens the month.
    assert.equal((await publish(client, spaceId, true, "user")).credit_metered, false);
    assert.equal(await credits(), undefined);
    const first = await publish(client, spaceId, true, "agent");
    assert.equal(first.accepted, true);
    assert.equal(Number((await credits()).included_used), 1);
    assert.equal((await publish(client, spaceId, false, "agent")).credit_metered, false, "system notices are free");

    // 80% of the included credits is told once.
    await state({ included: CREDITS_PER_SEAT * 0.8 - 1 });
    const eighty = await publish(client, spaceId, true, "app");
    assert.equal(spaceBilling.message.notice(eighty)?.key.endsWith(":1"), true);
    assert.equal(spaceBilling.message.notice(await publish(client, spaceId, true, "agent")), null);

    // Included credits gone: packs are used before the grace.
    await state({ included: CREDITS_PER_SEAT, packs: 1 });
    assert.equal((await publish(client, spaceId, true, "agent")).accepted, true);
    assert.deepEqual([Number((await credits()).pack_balance), Number((await credits()).pack_used)], [0, 1]);
    assert.equal((await publish(client, spaceId, true, "agent")).accepted, true);
    assert.equal(Number((await credits()).grace_used), 1);

    // The last grace credit pauses Agents and says so; the next write is refused.
    await state({ included: CREDITS_PER_SEAT, grace: GRACE_CREDITS_PER_SEAT - 1 });
    const last = await publish(client, spaceId, true, "agent");
    assert.equal(last.accepted, true);
    assert.equal(spaceBilling.message.notice(last)?.key.endsWith(":3"), true);
    const refused = await publish(client, spaceId, true, "agent");
    assert.equal(refused.accepted, false);
    assert.equal(spaceBilling.message.rejection(refused, { now })?.code, "credits_exhausted");
    assert.equal((await publish(client, spaceId, true, "user")).accepted, true, "people still write");
    const waived = await publish(client, spaceId, true, "agent", now, true);
    assert.deepEqual([waived.accepted, waived.credit_metered], [true, false], "an operator Space is not charged");
    assert.equal((await durableWrite(client, { spaceId, now, kind: "page_revision", author: "agent" }))?.code, "credits_exhausted");
    assert.equal(await durableWrite(client, { spaceId, now, kind: "page_revision", author: "person" }), null, "people still edit pages");
    assert.deepEqual(await ledger(client, spaceId), [
      { meter: "credit", author_kind: "agent", owner_user_id: "owner-1", author_name: "claude", write_kind: "message", units: 6 },
      { meter: "credit", author_kind: "app", owner_user_id: "", author_name: "github", write_kind: "message", units: 1 },
    ], "charged writes are itemized, the waived one too; people's writes and refusals are not");

    // A new month starts the counters again and keeps the pack balance.
    await client.query("UPDATE data.space_credit_state SET pack_balance=7 WHERE space_id=$1", [spaceId]);
    const next = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() + 1, 2)).toISOString();
    assert.equal((await publish(client, spaceId, true, "agent", next)).accepted, true);
    const rolled = await credits();
    assert.deepEqual([Number(rolled.included_used), Number(rolled.grace_used), Number(rolled.pack_balance),
      Number(rolled.notice_level)], [1, 0, 7, 0]);
    assert.equal(await durableWrite(client, { spaceId, now: next, kind: "page_revision", author: "agent" }), null);
    assert.equal(Number((await credits()).included_used), 2);

    // A page revision has no Channel to tell: the crossing it makes is announced by the next message.
    await state({ included: CREDITS_PER_SEAT * 0.8 - 1 });
    assert.equal(await durableWrite(client, { spaceId, now: next, kind: "page_revision", author: "agent" }), null);
    assert.equal(Number((await credits()).notice_level), 0);
    assert.equal(spaceBilling.message.notice(await publish(client, spaceId, true, "agent", next))?.key.endsWith(":1"), true);

    // The operator's own Space is not charged for page revisions either.
    await state({ included: CREDITS_PER_SEAT, grace: GRACE_CREDITS_PER_SEAT });
    assert.equal(await durableWrite(client, { spaceId, now: next, kind: "page_revision", author: "agent", creditsWaived: true }), null);
    assert.equal(Number((await credits()).grace_used), GRACE_CREDITS_PER_SEAT);

    // Mid-month seat increase withholding bounds effective included/grace and clears on UTC month rollover.
    await client.query("UPDATE data.space_billing_subscriptions SET seat_quantity=2 WHERE space_id=$1", [spaceId]);
    await client.query(`UPDATE data.space_credit_state
      SET included_used=5999, grace_used=0, pack_balance=0,
          included_proration_withheld=4000, grace_proration_withheld=2000
      WHERE space_id=$1`, [spaceId]);
    assert.equal((await publish(client, spaceId, true, "agent", next)).accepted, true);
    assert.equal(Number((await credits()).included_used), 6000);
    // Next credit spills into prorated grace (effective included = 10000 - 4000 = 6000).
    assert.equal((await publish(client, spaceId, true, "agent", next)).accepted, true);
    assert.equal(Number((await credits()).grace_used), 1);
    const monthAfter = new Date(Date.UTC(new Date(next).getUTCFullYear(), new Date(next).getUTCMonth() + 1, 2)).toISOString();
    assert.equal((await publish(client, spaceId, true, "agent", monthAfter)).accepted, true);
    const cleared = await credits();
    assert.deepEqual([Number(cleared.included_proration_withheld), Number(cleared.grace_proration_withheld)], [0, 0]);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});

integration("two Agent writes racing for the last credit admit exactly one", async () => {
  const setup = new Client({ connectionString });
  const [left, right] = [new Client({ connectionString }), new Client({ connectionString })];
  await Promise.all([setup.connect(), left.connect(), right.connect()]);
  const spaceId = `official-credits-race-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const periodStart = `${now.slice(0, 7)}-01`;
  try {
    await setup.query(`INSERT INTO data.spaces
      (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$1,'Credits race',$1,1,'{}',now(),now())`, [spaceId]);
    await setup.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,'owner-1','owner',1,now(),now())`, [spaceId]);
    await setup.query(`INSERT INTO data.space_billing_subscriptions
      (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,provider_price_id,plan,status,
       seat_quantity,provider_event_created_at,version,created_at,updated_at)
      VALUES ($1,'owner-1','cus_race',$1,'price_test','pro','active',1,now(),1,now(),now())`, [spaceId]);
    await setup.query(`INSERT INTO data.space_credit_state
      (space_id,period_start,included_used,grace_used,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,1,now(),now())`, [spaceId, periodStart, CREDITS_PER_SEAT, GRACE_CREDITS_PER_SEAT - 1]);

    await raceConcurrentPublish(left, right, [spaceId, true, "agent", now], [spaceId, true, "agent", now], now, "credits_exhausted");
  } finally {
    for (const table of ["space_credit_state", "space_billing_subscriptions", "space_members", "spaces"]) {
      await setup.query(`DELETE FROM data.${table} WHERE space_id=$1`, [spaceId]);
    }
    await Promise.all([setup.end(), left.end(), right.end()]);
  }
});

integration("an account creates Spaces while it owns fewer than two Free ones", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  const owner = `official-owner-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const personal = `${owner}-personal`;
  const create = (spaceId) => client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,'Free Space allowance test',$1,1,'{}',now(),now())`, [spaceId, owner]);
  const admit = () => spaceBilling.spaceCreation(transaction(client),
    { ownerUserId: owner, now, personalSpaceIds: [personal, `private:${owner}`] });
  try {
    await client.query("BEGIN");
    await create(personal);
    await create(`private:${owner}`);
    await create(`${owner}-a`);
    assert.equal(await admit(), null, "the Spaces the product made for the account are not counted");
    await create(`${owner}-b`);
    assert.deepEqual(await admit(), {
      code: "free_space_limit", status: 402,
      message: "Upgrade an existing Space to Pro or delete one to create another Free Space",
      details: { freeSpaces: 2, freeSpaceLimit: 2 },
    });

    await client.query(`INSERT INTO data.space_billing_subscriptions
      (space_id,billing_owner_user_id,billing_provider,provider_customer_id,provider_subscription_id,
       provider_price_id,plan,status,seat_quantity,provider_event_created_at,version,created_at,updated_at)
      VALUES ($1,$2,'stripe','customer',$1,'price','pro','active',1,now(),1,now(),now())`, [`${owner}-a`, owner]);
    assert.equal(await admit(), null, "a Space on a paid plan is not Free");
    await client.query(`UPDATE data.space_billing_subscriptions SET billing_provider='apple',
      current_period_end=now()-interval '1 day' WHERE space_id=$1`, [`${owner}-a`]);
    assert.equal((await admit())?.code, "free_space_limit", "a lapsed App Store subscription is Free again");

    await client.query(`INSERT INTO data.space_deletions
      (space_id,space_name,owner_user_id,requested_at,purge_after,state,members_json,automations_json,version,updated_at)
      VALUES ($1,'deleted',$2,now(),now()+interval '7 days','scheduled','[]','[]',1,now())`, [`${owner}-b`, owner]);
    assert.equal(await admit(), null, "a deleted Space is no longer owned");
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
