import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  quotaClassifyHandoffPrecheck,
  quotaRecoveryRoute,
  quotaRetryDecideChoice,
  quotaRetryEvaluateReadiness,
} from "@xmatrix/core-mbt";

const STATES = ["offered", "waiting", "dispatching", "dispatched", "cancelled"];
const ACTIONS = ["wait", "cancel", "check"];

describe("quota retry formal contract (Z3-proved algebra)", () => {
  test("QR1-QR2: exhaustive state × action matrix enforces terminal absorption and opt-in scheduling", () => {
    for (const state of STATES) {
      for (const action of ACTIONS) {
        const decision = quotaRetryDecideChoice(state, action);
        if (state === "dispatched") {
          assert.equal(decision.nextState, "dispatched");
          assert.equal(decision.httpStatus, 409);
          assert.equal(decision.scheduleCheck, false);
          assert.equal(decision.reconcileDispatch, false);
        } else if (state === "cancelled") {
          assert.equal(decision.nextState, "cancelled");
          assert.equal(decision.httpStatus, action === "cancel" ? 202 : 409,
            "stale device cannot reopen a cancelled quota wait");
          assert.equal(decision.scheduleCheck, false);
          assert.equal(decision.reconcileDispatch, false);
        } else if (action === "cancel") {
          assert.equal(decision.nextState, "cancelled");
          assert.equal(decision.httpStatus, 202);
          assert.equal(decision.scheduleCheck, false);
        } else if (state === "dispatching" && action === "check") {
          assert.equal(decision.httpStatus, 409);
          assert.equal(decision.nextState, "dispatching");
          assert.equal(decision.scheduleCheck, false);
        } else if (state === "dispatching") {
          assert.equal(decision.nextState, "dispatching");
          assert.equal(decision.httpStatus, 202);
          assert.equal(decision.reconcileDispatch, true,
            "lost-ack dispatching wait reconciles the existing intent instead of minting a second one");
        } else {
          assert.equal(decision.nextState, "waiting");
          assert.equal(decision.httpStatus, 202);
          assert.equal(decision.scheduleCheck, true);
        }
      }
    }
  });

  test("QR3: expired routing hold never counts as provider confirmation across all 32 boolean states", () => {
    for (const quotaOpen of [false, true]) {
      for (const newerThanFence of [false, true]) {
        for (const modelUsedUp of [false, true]) {
          for (const accountOpen of [false, true]) {
            for (const holdExpired of [false, true]) {
              const verdict = quotaRetryEvaluateReadiness({
                quotaOpen, newerThanFence, modelUsedUp, accountOpen, holdExpired,
              });
              assert.equal(verdict.ready, quotaOpen && newerThanFence);
              assert.equal(verdict.doorbell, !(modelUsedUp && accountOpen));
              if (holdExpired && (!quotaOpen || !newerThanFence)) {
                assert.equal(verdict.ready, false, "merely expiring a hold is unknown quota, never confirmation");
              }
            }
          }
        }
      }
    }
  });

  test("QR4-QR5: recovery routing exhaustively separates model-scoped resume, sleeping handoff stop, and opt-in wait", () => {
    for (const isModelScoped of [false, true]) {
      for (const hasAltModel of [false, true]) {
        for (const hasSuccessor of [false, true]) {
          for (const sourceSleeping of [false, true]) {
            const route = quotaRecoveryRoute({ isModelScoped, hasAltModel, hasSuccessor, sourceSleeping });
            assert.equal(route.autoSchedule, false, "recovery never auto-schedules without author opt-in");
            if (isModelScoped && hasAltModel) {
              assert.equal(route.route, "resume_alt_model");
              assert.equal(route.emitHandoff, false);
            } else if (hasSuccessor) {
              assert.equal(route.route, "handoff_successor");
              assert.equal(route.stopSourceFirst, true);
              assert.equal(route.allowSourceWake, false, "successor reply must never wake the stopped source");
              assert.equal(route.emitHandoff, !sourceSleeping);
            } else {
              assert.equal(route.route, "offer_wait");
              assert.equal(route.emitHandoff, false);
            }
          }
        }
      }
    }
    const usageLimitPrecheck = quotaClassifyHandoffPrecheck({
      isUsageLimit: true, isQuotaExhausted: true, hasExplicitPlacement: true,
    });
    assert.equal(usageLimitPrecheck.keepSource, false);
    assert.equal(usageLimitPrecheck.refusalCode, "none");
  });
});
