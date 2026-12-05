import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  TURN_RETRY_STATES,
  attentionShouldKeepChannelPresence,
  daemonSpawnOutcome,
  instanceDeletionFence,
  rebornReuseSessionKey,
  turnRetryFailureTransition,
  turnRetryIsActive,
  turnRetryTerminalActionState,
} from "@xmatrix/core-mbt";
import { agentRunForbiddenReason } from "../../db/dist/agent-channel-access.js";

describe("daemon lifecycle, deletion fence, reborn & turn-retry formal contract (Z3-proved)", () => {
  test("DL1-DL3: exhaustive 16-state daemon_spawn_outcome matrix enforces stop-fence supremacy and recoverable retry", () => {
    for (const spawnOk of [false, true]) {
      for (const recoverableFailure of [false, true]) {
        for (const runStopping of [false, true]) {
          for (const runTerminal of [false, true]) {
            const out = daemonSpawnOutcome({
              spawnOk,
              recoverableFailure,
              runStopping,
              runTerminal,
            });
            if (runTerminal) {
              assert.equal(out.runStatus, "unchanged", "terminal Run status is strictly immutable");
            } else if (spawnOk) {
              assert.equal(
                out.runStatus,
                runStopping ? "unchanged" : "running",
                "DL1: stop-fenced Run never regains running authority on late spawn_ok",
              );
            } else if (recoverableFailure) {
              assert.equal(out.runStatus, "unchanged", "DL2: recoverable spawn failure keeps Run live");
            } else {
              assert.equal(out.runStatus, "failed", "DL3: non-recoverable spawn failure fails non-terminal Run");
            }
            const expectedLaunch = spawnOk ? "spawned" : recoverableFailure ? "queued" : "failed";
            assert.equal(out.launchState, expectedLaunch);
          }
        }
      }
    }
  });

  test("DL4-DL5: owner-delete fence is strictly permanent and preserves processMayStillRun on failed stop", () => {
    for (const isDeleted of [false, true]) {
      for (const hasStopFailure of [false, true]) {
        const fence = instanceDeletionFence({ isDeleted, hasStopFailure });
        assert.equal(fence.allowReborn, !isDeleted);
        assert.equal(fence.accessAllowed, !isDeleted);
        assert.equal(fence.processMayStillRun, hasStopFailure);
      }
    }
    const baseProof = { runId: "run:1", instanceId: "inst:1", executionKey: "exec:1" };
    const deletedReason = agentRunForbiddenReason({
      run: {
        runStatus: "running",
        channelId: "ch:1",
        instanceChannelId: "ch:1",
        metadata: { executionKey: "exec:1", instanceDeletion: { state: "deleted" } },
      },
      agentId: "inst:1",
      proof: baseProof,
    });
    assert.equal(deletedReason, "instance_deleted");
    const handedOffReason = agentRunForbiddenReason({
      run: {
        runStatus: "running",
        channelId: "ch:1",
        instanceChannelId: "ch:1",
        metadata: { executionKey: "exec:1", instanceHandoff: { targetInstanceId: "inst:2" } },
      },
      agentId: "inst:1",
      proof: baseProof,
    });
    assert.equal(handedOffReason, "instance_handed_off");
    const liveReason = agentRunForbiddenReason({
      run: {
        runStatus: "running",
        channelId: "ch:1",
        instanceChannelId: "ch:1",
        metadata: { executionKey: "exec:1" },
      },
      agentId: "inst:1",
      proof: baseProof,
    });
    assert.equal(liveReason, undefined);
  });

  test("DL6: reborn session-key reuse holds iff not deleted, prior session key exists, and continuity is compatible", () => {
    for (const isDeleted of [false, true]) {
      for (const hasPriorSessionKey of [false, true]) {
        for (const continuityCompatible of [false, true]) {
          assert.equal(
            rebornReuseSessionKey({ isDeleted, hasPriorSessionKey, continuityCompatible }),
            !isDeleted && hasPriorSessionKey && continuityCompatible,
          );
        }
      }
    }
  });

  test("turn retry state machine: capacity × safe × budget exhaustive bounds and terminal absorption", () => {
    for (const isCapacity of [false, true]) {
      for (const safeToContinue of [false, true]) {
        for (const used of [0, 1, 2, 3]) {
          const next = turnRetryFailureTransition({ isCapacity, safeToContinue, used });
          if (!isCapacity) {
            assert.equal(next.state, "ineligible");
            assert.equal(next.delayMs, 0);
          } else if (!safeToContinue) {
            assert.equal(next.state, "unsafe");
            assert.equal(next.delayMs, 0);
          } else if (used >= 3) {
            assert.equal(next.state, "exhausted");
            assert.equal(next.delayMs, 0);
          } else {
            assert.equal(next.state, "waiting");
            assert.equal(next.attempt, used + 1);
            assert.ok(next.delayMs > 0);
          }
        }
      }
    }
    for (const prevState of TURN_RETRY_STATES) {
      const active = turnRetryIsActive(prevState);
      assert.equal(active, prevState === "waiting" || prevState === "issued");
      for (const action of ["completed", "cancelled"]) {
        const sameOpNext = turnRetryTerminalActionState({ prevState, sameOperation: true, action });
        const otherOpNext = turnRetryTerminalActionState({ prevState, sameOperation: false, action });
        if (!active) {
          assert.equal(sameOpNext, prevState, "terminal retry states are strictly absorbing");
          assert.equal(otherOpNext, prevState);
        } else {
          assert.equal(sameOpNext, action);
          assert.equal(otherOpNext, prevState, "unrelated operation never cancels or completes active retry");
        }
      }
    }
    assert.equal(attentionShouldKeepChannelPresence("working", true, false), true);
  });
});
