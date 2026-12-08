import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  startupFailureWakeGate,
  startupNoticePlan,
  unansweredStartVerdict,
} from "@xmatrix/core-mbt";
import { humanizeMachineRunFailureDetail } from "../src/machine-run-failure.ts";
import { machineRunFailureNoticeCommand } from "../src/machine-run-failure-notice.ts";

const REST_STATES = ["none", "interrupted", "sleeping", "wake_failed", "stopped"];

describe("startup failure formal contract (Z3-proved algebra + boundary copy)", () => {
  test("SF1: notice placement and deduplication scope hold across all (summoned × held-session) cases", () => {
    for (const hasSourceMessage of [false, true]) {
      for (const isHeldSession of [false, true]) {
        const plan = startupNoticePlan({ hasSourceMessage, isHeldSession });
        assert.equal(plan.target, hasSourceMessage ? "summon_chip" : "channel_message");
        assert.equal(plan.postChannelMessage, !hasSourceMessage);
        assert.equal(plan.dedupeScope, isHeldSession ? "instance" : "run");
      }
    }
  });

  test("SF2: wrapper_startup_failed strictly transitions every prior rest state to wake_failed and blocks auto-wake", () => {
    for (const priorRestState of REST_STATES) {
      const failed = startupFailureWakeGate({ isWrapperStartupFailed: true, priorRestState });
      assert.equal(failed.nextRestState, "wake_failed");
      assert.equal(failed.allowAutoWake, false);

      const intact = startupFailureWakeGate({ isWrapperStartupFailed: false, priorRestState });
      assert.equal(intact.nextRestState, priorRestState);
      assert.equal(intact.allowAutoWake, priorRestState === "interrupted" || priorRestState === "sleeping");
    }
  });

  test("SF3: silent-machine 3-delivery cutoff never fails a connected Agent across attempts 0..10", () => {
    for (let attempts = 0; attempts <= 10; attempts += 1) {
      const connected = unansweredStartVerdict({ attempts, agentConnected: true });
      assert.equal(connected.verdict, "keep_live");
      assert.equal(connected.emitNotice, false);

      const silent = unansweredStartVerdict({ attempts, agentConnected: false });
      assert.equal(silent.verdict, attempts >= 3 ? "fail_not_answering" : "retry_delivery");
      assert.equal(silent.emitNotice, attempts >= 3);
    }
  });

  test("pre-spawn repository preparation codes preserve cause and redact private paths", async () => {
    for (const [reason, expectedCode] of [
      ["base_ref_unresolved: could not resolve origin default branch after fetch", "repository_base_unresolved"],
      ["fetch_required_failed: required origin fetch failed (\n ! [rejected] main -> origin/main (non-fast-forward))", "repository_fetch_failed"],
    ]) {
      const rawError = `repo pool lease unavailable (${reason}) /private/TOKEN_SENTINEL`;
      const humanized = humanizeMachineRunFailureDetail(rawError);
      assert.equal(humanized.code, expectedCode);
      assert.ok(humanized.summary.includes(reason));
      assert.doesNotMatch(humanized.summary, /TOKEN_SENTINEL/u);

      const command = await machineRunFailureNoticeCommand({
        runId: `run:${expectedCode}`,
        channelId: "ch-1",
        agentName: "codex-repo-failure",
        detail: rawError,
        ownerUserId: "user-1",
        ownerEmail: "owner@example.test",
        machineId: "machine:1",
        hostId: "host-1",
      });
      assert.ok(command.body.includes(reason));
      assert.doesNotMatch(command.body, /initial commit|Check the machine|TOKEN_SENTINEL/u);
      assert.equal(command.residual.appMetadata.failureCode, expectedCode);
    }
  });
});
