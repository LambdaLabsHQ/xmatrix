import assert from "node:assert/strict";
import test from "node:test";

import {
  attentionDecideFocus,
  attentionIsPresenceAlive,
  attentionResolvePhaseSince,
  blockSessionAlarmAction,
  blockSessionDisconnectPlan,
  blockSessionIdleSettleAction,
  channelAboutCoalesceSchedule,
  channelAboutNameDecision,
  commentAstRunMapRange,
  commentPickNearestOccurrence,
  commentSlotPlacementDecision,
  ifcDslApplyAuthoredOp,
  ifcDslApplyVerifiedCheckpoint,
  ifcDslIngestHistoryWarmup,
  ifcDslIngestPersistenceAck,
  ifcDslIngestRuntimeProjection,
  routingClampObservedMs,
  routingWindowExpiry,
} from "@xmatrix/core-mbt";
import { isQuotaBalanceExhausted, routingQuotaObservation } from "../dist/index.js";

const EDGE_NUMBERS = [NaN, Infinity, -Infinity, -1, 0, 1, 2 ** 31, -(2 ** 31) - 1, 2 ** 53, -(2 ** 53), 1e25];
const EDGE_BIGINTS = [-1n, 0n, 1n, 9_007_199_254_740_990n, 2n ** 64n, -(2n ** 64n)];

test("core-mbt TS FFI adapters clamp non-finite and out-of-range numbers without RangeError", () => {
  for (const n of EDGE_NUMBERS) {
    assert.doesNotThrow(() => attentionIsPresenceAlive(false, n, n, n));
    assert.doesNotThrow(() => attentionResolvePhaseSince({
      hasPrev: true,
      sameContainer: true,
      prevVerb: "reading",
      nextVerb: "writing",
      sameObject: false,
      prevSince: n,
      explicitSince: n,
      at: n,
    }));
    assert.doesNotThrow(() => attentionDecideFocus({
      hasPrev: true,
      sameContainer: true,
      sameBlock: false,
      prevVerb: "reading",
      prevSince: n,
      nextVerb: "writing",
      sameObject: false,
      softRead: false,
      hasResolvedBlock: true,
      explicitSince: n,
      at: n,
    }));
    assert.doesNotThrow(() => blockSessionDisconnectPlan({
      remainingClients: n,
      dirty: true,
      tombstoned: false,
      hasActiveAgentStream: false,
    }));
    assert.doesNotThrow(() => blockSessionAlarmAction({
      hasActiveAgentStream: false,
      activeClients: n,
      hasPendingEdits: true,
      deferEmpty: false,
      hasUnnotifiedCommit: false,
      hasIncompleteDecl: false,
    }));
    assert.doesNotThrow(() => blockSessionIdleSettleAction({
      hasActiveAgentStream: false,
      activeClients: n,
      hasPendingEdits: false,
      hasUnnotifiedCommit: false,
      hibernateIfIdle: true,
    }));
    assert.doesNotThrow(() => commentAstRunMapRange({
      rawStart: n,
      rawEnd: n,
      runRawStart: n,
      runRawEnd: n,
      runRenderedStart: n,
      runRenderedEnd: n,
    }));
    assert.doesNotThrow(() => commentPickNearestOccurrence(n, n, n));
    assert.doesNotThrow(() => commentSlotPlacementDecision({
      hasInlineRange: true,
      fromPos: n,
      toPos: n,
      inTextblock: true,
      textblockAfter: n,
      docEnd: n,
    }));
    assert.doesNotThrow(() => channelAboutCoalesceSchedule({
      nowMs: n,
      delayMs: n,
      existingDirtySinceMs: n,
      maxWaitMs: n,
    }));
    assert.doesNotThrow(() => channelAboutNameDecision({
      autoName: true,
      autoNameSettled: false,
      forceName: false,
      throughSequence: n,
    }));
    assert.doesNotThrow(() => routingClampObservedMs(n, n, n));
    assert.doesNotThrow(() => routingWindowExpiry({
      observed: n,
      now: n,
      isExhausted: false,
      resetMs: n,
      allowed: undefined,
      normalMaxAgeMs: n,
      exhaustedMaxAgeMs: n,
    }));
  }

  for (const b of EDGE_BIGINTS) {
    const state = {
      authoredBodyHash: b,
      pendingOpCount: -5,
      activeTicketId: b,
      committedBodyHash: b,
      committedVersion: b,
      settledOpCount: 2 ** 31,
      previewBodyHash: b,
      warmupVersion: b,
      ackedHintSeq: b,
      runtimeChipTag: -10,
      lowBranchFlag: true,
      imeCandidateHash: b,
    };
    assert.doesNotThrow(() => ifcDslApplyAuthoredOp(state, b, true));
    assert.doesNotThrow(() => ifcDslApplyVerifiedCheckpoint(state, b, b, 2 ** 31));
    assert.doesNotThrow(() => ifcDslIngestHistoryWarmup(state, b, b));
    assert.doesNotThrow(() => ifcDslIngestPersistenceAck(state, b));
    assert.doesNotThrow(() => ifcDslIngestRuntimeProjection(state, -99, false, b));
  }
});

test("isQuotaBalanceExhausted matches routingQuotaObservation across all allowed/amount combinations", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  const observedAt = "2026-12-21T11:55:00Z";
  for (const [allowed, amount, expectedExhausted] of [
    [true, 12.34, false],
    [true, 0, false],
    [false, 12.34, true],
    [false, 0, true],
    [undefined, 0, true],
    [undefined, 3, false],
  ]) {
    assert.equal(isQuotaBalanceExhausted({ amount, allowed }), expectedExhausted);
    const obs = routingQuotaObservation({
      quotaSource: "provider_api",
      quotaObservedAt: observedAt,
      quotaAccount: {
        ...(allowed !== undefined ? { allowed } : {}),
        credits: { balance: amount, currency: "CNY" },
      },
    }, now);
    assert.equal(obs?.value, expectedExhausted ? 0 : 100);
  }
});
