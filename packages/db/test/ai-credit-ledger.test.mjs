import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { spaceBilling } from "../../billing-official/dist/index.js";
import {
  BillingControlError,
  PostgresAiCreditLedger,
  PostgresAiCreditPackRepository,
  PostgresBillingRepository,
} from "../dist/index.js";
import { seedSpaceGraph, withIsolatedDb } from "./pg-seed.fixture.mjs";
import { integration } from "./postgres-database.fixture.mjs";
import { publicationPlacement, recordingDatabase } from "./recording-database.fixture.mjs";

test("PostgresAiCreditLedger validates bounds, caches, and Business/Trial/Credits 402 rejections", async () => {
  assert.throws(
    () => new PostgresAiCreditLedger({ cacheMode: "cached" }, "shard-0", spaceBilling),
    (e) => e instanceof BillingControlError && e.code === "cached_authority_forbidden",
  );

  const makeDb = (overrides = {}) =>
    recordingDatabase((query) => publicationPlacement(query) ?? ({
      ai_reserve_space_lock_v1: [{ space_id: "space-1", owner_user_id: "owner-1" }],
      ai_reserve_idempotency_v2: [],
      ai_reserve_subscription_lock_v2: [],
      ai_reserve_trial_lock_v1: [{ trial_limit: 50, credits_used: 45 }],
      ...overrides,
    }[query.name] ?? []));

  const ledger = new PostgresAiCreditLedger(makeDb(), "shard-0", spaceBilling);

  // Exceeding maxTaskCapCredits is rejected with 400 before touching balances.
  await assert.rejects(
    ledger.reserve({
      requestId: "r-cap",
      commandId: "cmd-cap",
      spaceId: "space-1",
      ownerUserId: "owner-1",
      actorUserId: "owner-1",
      tier: "auto",
      reserveCredits: 300,
      maxTaskCapCredits: 250,
    }),
    (e) => e instanceof BillingControlError && e.status === 400 && e.code === "invalid_ai_credit_request",
  );

  // Select tier on Free/Pro is rejected with 402 ai_business_required.
  await assert.rejects(
    ledger.reserve({
      requestId: "r-sel",
      commandId: "cmd-sel",
      spaceId: "space-1",
      ownerUserId: "owner-1",
      actorUserId: "owner-1",
      tier: "select",
      reserveCredits: 10,
      maxTaskCapCredits: 250,
    }),
    (e) => e instanceof BillingControlError && e.status === 402 && e.code === "ai_business_required",
  );

  // Auto tier on Free/Pro with insufficient lifetime trial is rejected with 402 ai_trial_exhausted.
  await assert.rejects(
    ledger.reserve({
      requestId: "r-trial",
      commandId: "cmd-trial",
      spaceId: "space-1",
      ownerUserId: "owner-1",
      actorUserId: "owner-1",
      tier: "auto",
      reserveCredits: 10,
      maxTaskCapCredits: 250,
    }),
    (e) => e instanceof BillingControlError && e.status === 402 && e.code === "ai_trial_exhausted",
  );

  // Business with exhausted Standard + packs is rejected with 402 ai_credits_exhausted.
  const bizExhausted = new PostgresAiCreditLedger(makeDb({
    ai_reserve_subscription_lock_v2: [{
      plan: "business", status: "active", seat_quantity: 1, billing_provider: "stripe",
      current_period_end: "2027-01-01T00:00:00.000Z", grace_until: null,
    }],
    ai_reserve_space_state_lock_v1: [{
      period_start: "2026-12-01", standard_used: 1500, select_used: 0,
      monthly_pack_balance: 5, monthly_pack_used: 995, permanent_pack_balance: 0, permanent_pack_used: 0,
    }],
  }), "shard-0", spaceBilling);
  await assert.rejects(
    bizExhausted.reserve({
      requestId: "r-biz",
      commandId: "cmd-biz",
      spaceId: "space-1",
      ownerUserId: "owner-1",
      actorUserId: "owner-1",
      tier: "auto",
      reserveCredits: 10,
      maxTaskCapCredits: 250,
      now: "2026-12-24T12:00:00.000Z",
    }),
    (e) => e instanceof BillingControlError && e.status === 402 && e.code === "ai_credits_exhausted",
  );
});

integration("AI dual-pool ledger: lifetime trial across Spaces, Business waterfall, reverse refunds, cross-month guard, and packs", () =>
  withIsolatedDb("ai_dual_pool_ledger", async ({ client, db }) => {
    const billing = new PostgresBillingRepository(db, "shard-0", spaceBilling);
    const ledger = new PostgresAiCreditLedger(db, "shard-0", spaceBilling);
    const packs = new PostgresAiCreditPackRepository(db, "shard-0", spaceBilling);

    await seedSpaceGraph(client, { spaceId: "free-s1", ownerUserId: "owner-1", controlHead: true });
    await seedSpaceGraph(client, { spaceId: "free-s2", ownerUserId: "owner-1", controlHead: true });

    // 1. Free/Pro one-time trial is account-scoped across Spaces and never resets across months.
    const r1 = await ledger.reserve({
      requestId: randomUUID(), commandId: "trial-1", spaceId: "free-s1",
      ownerUserId: "owner-1", actorUserId: "owner-1", tier: "auto",
      reserveCredits: 30, maxTaskCapCredits: 100, now: "2026-12-15T00:00:00.000Z",
    });
    assert.deepEqual({ plan: r1.plan, tier: r1.tier, pool: r1.pool, reservedCredits: r1.reservedCredits, remainingCredits: r1.remainingCredits }, {
      plan: "free", tier: "auto", pool: "trial", reservedCredits: 30, remainingCredits: 20,
    });

    // Idempotent replay returns exact reservation without double debit.
    const r1Replay = await ledger.reserve({
      requestId: randomUUID(), commandId: "trial-1", spaceId: "free-s1",
      ownerUserId: "owner-1", actorUserId: "owner-1", tier: "auto",
      reserveCredits: 30, maxTaskCapCredits: 100, now: "2026-12-15T00:00:01.000Z",
    });
    assert.equal(r1Replay.reservationId, r1.reservationId);
    assert.equal(r1Replay.remainingCredits, 20);
    assert.equal(r1Replay.replayed, true);

    // Finalize with partial actual charge refunds remainder to lifetime trial.
    const f1 = await ledger.finalize({
      requestId: randomUUID(), spaceId: "free-s1", reservationId: r1.reservationId,
      actualCreditsCharged: 12, outcome: "completed", now: "2026-12-15T00:01:00.000Z",
    });
    assert.deepEqual(f1, { settledCredits: 12, refundedCredits: 18, remainingCredits: 38, replayed: false });

    // Replay finalize is idempotent.
    const f1Replay = await ledger.finalize({
      requestId: randomUUID(), spaceId: "free-s1", reservationId: r1.reservationId,
      actualCreditsCharged: 12, outcome: "completed", now: "2026-12-15T00:02:00.000Z",
    });
    assert.deepEqual(f1Replay, { settledCredits: 12, refundedCredits: 18, remainingCredits: 38, replayed: true });

    // Second Free Space owned by same user shares the remaining 38 lifetime trial credits even in next UTC month.
    await assert.rejects(
      ledger.reserve({
        requestId: randomUUID(), commandId: "trial-s2-over", spaceId: "free-s2",
        ownerUserId: "owner-1", actorUserId: "owner-1", tier: "auto",
        reserveCredits: 40, maxTaskCapCredits: 100, now: "2027-01-10T00:00:00.000Z",
      }),
      (e) => e instanceof BillingControlError && e.status === 402 && e.code === "ai_trial_exhausted",
    );

    // Select tier refused on Free Space.
    await assert.rejects(
      ledger.reserve({
        requestId: randomUUID(), commandId: "trial-select", spaceId: "free-s1",
        ownerUserId: "owner-1", actorUserId: "owner-1", tier: "select",
        reserveCredits: 5, maxTaskCapCredits: 100, now: "2026-12-15T00:03:00.000Z",
      }),
      (e) => e instanceof BillingControlError && e.status === 402 && e.code === "ai_business_required",
    );

    // A default task can use the last 38 credits but cannot replay the inference.
    const last = {
      commandId: "trial-last", spaceId: "free-s2", ownerUserId: "owner-1", actorUserId: "owner-1",
      tier: "auto", reserveCredits: 50, maxTaskCapCredits: 50, allowPartial: true,
    };
    const partial = await ledger.reserve({ ...last, requestId: randomUUID() });
    assert.equal(partial.reservedCredits, 38);
    assert.equal(partial.remainingCredits, 0);
    const replay = await ledger.reserve({ ...last, requestId: randomUUID() });
    assert.equal(replay.replayed, true);
    assert.equal(replay.reservationId, partial.reservationId);
    assert.equal(replay.reservedCredits, 38);
    await assert.rejects(ledger.reserve({ ...last, actorUserId: "other", requestId: randomUUID() }),
      (e) => e.status === 409 && e.code === "idempotency_conflict");
    await assert.rejects(ledger.reserve({ ...last, commandId: "trial-empty", requestId: randomUUID() }),
      (e) => e.status === 402 && e.code === "ai_trial_exhausted");
    await ledger.finalize({
      requestId: randomUUID(), spaceId: last.spaceId, reservationId: partial.reservationId,
      actualCreditsCharged: 0, outcome: "failed_refundable",
    });

    // The first two reservations in different Spaces share a single trial row.
    const race = ["race-a", "race-b"];
    for (const spaceId of race) {
      await seedSpaceGraph(client, { spaceId, ownerUserId: "race-owner", controlHead: true });
    }
    const shared = await Promise.all(race.map((spaceId) => ledger.reserve({
      ...last, requestId: randomUUID(), commandId: spaceId, spaceId,
      ownerUserId: "race-owner", actorUserId: "race-owner", reserveCredits: 40,
    })));
    assert.deepEqual(shared.map((r) => r.reservedCredits).sort((a, b) => a - b), [10, 40]);

    // 2. Upgrade free-s1 to Business (2 seats = 3,000 Standard + 1,000 Select).
    const applied = await billing.applyProviderEvent({
      requestId: randomUUID(), commandId: "biz-sub-1", providerEventId: "evt_biz_1",
      eventType: "customer.subscription.created", payloadDigest: "a".repeat(64),
      eventCreatedAt: "2026-12-15T01:00:00.000Z",
      subscription: {
        billingProvider: "stripe", plan: "business", id: "sub_biz_1", customerId: "cus_biz_1",
        priceId: "price_biz_monthly", status: "active", quantity: 2,
        currentPeriodEnd: "2027-01-15T01:00:00.000Z", cancelAtPeriodEnd: false,
        spaceId: "free-s1", billingOwnerUserId: "owner-1",
      },
    });
    assert.equal(applied.plan, "business");
    assert.equal(applied.aiCredits.standard.included, 3000);
    assert.equal(applied.aiCredits.select.included, 1000);

    // 3. Buy & settle both monthly ($10/1k) and permanent ($13/1k) Space shared AI packs.
    const monthlyOrder = await packs.create({
      requestId: randomUUID(), commandId: "ai-pack-m1", spaceId: "free-s1",
      actorUserId: "owner-1", packKind: "monthly",
    });
    await packs.record({ requestId: randomUUID(), spaceId: "free-s1", purchaseId: monthlyOrder.purchase_id, sessionId: "cs_ai_m1" });
    const mSettled = await packs.settle(randomUUID(), {
      purchaseId: monthlyOrder.purchase_id, spaceId: "free-s1", ownerUserId: "owner-1",
      sessionId: "cs_ai_m1", packKind: "monthly", amountCents: 1_000, currency: "usd",
    });
    assert.deepEqual(mSettled, { credited: true, packKind: "monthly", credits: 1000 });

    const permOrder = await packs.create({
      requestId: randomUUID(), commandId: "ai-pack-p1", spaceId: "free-s1",
      actorUserId: "owner-1", packKind: "permanent",
    });
    await packs.record({ requestId: randomUUID(), spaceId: "free-s1", purchaseId: permOrder.purchase_id, sessionId: "cs_ai_p1" });
    const pSettled = await packs.settle(randomUUID(), {
      purchaseId: permOrder.purchase_id, spaceId: "free-s1", ownerUserId: "owner-1",
      sessionId: "cs_ai_p1", packKind: "permanent", amountCents: 1_300, currency: "usd",
    });
    assert.deepEqual(pSettled, { credited: true, packKind: "permanent", credits: 1000 });

    // 4. Waterfall reserve across Select included (1000) -> monthly pack (1000) -> permanent pack (1000).
    const nowDec = "2026-12-20T00:00:00.000Z";
    const rSel = await ledger.reserve({
      requestId: randomUUID(), commandId: "biz-sel-1", spaceId: "free-s1",
      ownerUserId: "owner-1", actorUserId: "owner-1", tier: "select",
      reserveCredits: 2200, maxTaskCapCredits: 2500, now: nowDec,
    });
    assert.equal(rSel.plan, "business");
    assert.equal(rSel.pool, "select");
    assert.equal(rSel.remainingCredits, 800);

    // 5. Cross-month finalize (Jan 2027) refunds ONLY permanent pack (200), never re-minting expired Dec monthly credits!
    const fCross = await ledger.finalize({
      requestId: randomUUID(), spaceId: "free-s1", reservationId: rSel.reservationId,
      actualCreditsCharged: 500, outcome: "completed", now: "2027-01-02T00:00:00.000Z",
    });
    assert.equal(fCross.settledCredits, 500);
    assert.equal(fCross.refundedCredits, 200);
    // In Jan 2027: fresh 1000 Select included + 0 expired monthly pack + 1000 restored permanent pack = 2000!
    assert.equal(fCross.remainingCredits, 2000);

    // 6. aborted_ambiguous keeps full reservation; failed_refundable refunds 100%.
    const rAmb = await ledger.reserve({
      requestId: randomUUID(), commandId: "biz-amb-1", spaceId: "free-s1",
      ownerUserId: "owner-1", actorUserId: "owner-1", tier: "auto",
      reserveCredits: 100, maxTaskCapCredits: 250, now: "2027-01-03T00:00:00.000Z",
    });
    const fAmb = await ledger.finalize({
      requestId: randomUUID(), spaceId: "free-s1", reservationId: rAmb.reservationId,
      actualCreditsCharged: 0, outcome: "aborted_ambiguous", now: "2027-01-03T00:01:00.000Z",
    });
    assert.equal(fAmb.settledCredits, 100);
    assert.equal(fAmb.refundedCredits, 0);

    const rFail = await ledger.reserve({
      requestId: randomUUID(), commandId: "biz-fail-1", spaceId: "free-s1",
      ownerUserId: "owner-1", actorUserId: "owner-1", tier: "auto",
      reserveCredits: 100, maxTaskCapCredits: 250, now: "2027-01-03T00:02:00.000Z",
    });
    const fFail = await ledger.finalize({
      requestId: randomUUID(), spaceId: "free-s1", reservationId: rFail.reservationId,
      actualCreditsCharged: 50, outcome: "failed_refundable", now: "2027-01-03T00:03:00.000Z",
    });
    assert.equal(fFail.settledCredits, 0);
    assert.equal(fFail.refundedCredits, 100);
  }),
);
