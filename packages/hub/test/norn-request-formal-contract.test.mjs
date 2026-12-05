import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  nornAnswerGate,
  nornBrokeHandoffGate,
  nornMultiBlockPartition,
  nornQuestionAskGate,
} from "@xmatrix/core-mbt";
import { nornProgramsIn, nornQuestionSource } from "../src/norn-host.ts";

const REQUEST_STATES = ["open", "completed", "cancelled", "expired"];

describe("norn request formal contract (Z3-proved algebra + pure host rules)", () => {
  test("NR1: request answer authority partition holds exhaustively across all 32 (holder × caller × match × state) tuples", () => {
    for (const holderIsRun of [false, true]) {
      for (const callerIsRun of [false, true]) {
        for (const callerMatchesHolder of [false, true]) {
          for (const state of REQUEST_STATES) {
            const decision = nornAnswerGate({ holderIsRun, callerIsRun, callerMatchesHolder, state });
            if (holderIsRun !== callerIsRun || !callerMatchesHolder) {
              assert.equal(decision.admitted, false);
              assert.equal(decision.httpStatus, 403);
            } else if (state !== "open") {
              assert.equal(decision.admitted, false);
              assert.equal(decision.httpStatus, callerIsRun ? 409 : 404);
            } else {
              assert.equal(decision.admitted, true);
              assert.equal(decision.httpStatus, 200);
            }
          }
        }
      }
    }
  });

  test("NR2: question ask gate enforces >= 2 distinct options for choose and matches nornQuestionSource refusal", () => {
    for (const verb of ["ask", "confirm", "choose"]) {
      for (let options = 0; options <= 4; options += 1) {
        assert.equal(nornQuestionAskGate(verb, options), verb !== "choose" || options >= 2);
      }
    }
    const refused = nornQuestionSource({ verb: "choose", who: "@Norn", question: "Which path?", options: ["fast"] });
    assert.ok("refusal" in refused);
    assert.match(refused.refusal, /two or more different options/u);
    const valid = nornQuestionSource({ verb: "confirm", who: "@Norn", question: "Use fast path?", by: "1d", otherwise: "No" });
    assert.ok("source" in valid);
    assert.match(valid.source, /^switch confirm\(/u);
  });

  test("NR3: multi-block partition conserves started + failed == total and distinguishes norn run vs display blocks", () => {
    for (let total = 1; total <= 5; total += 1) {
      for (let failed = 0; failed <= total; failed += 1) {
        const part = nornMultiBlockPartition(total, failed);
        assert.equal(part.started + part.failed, total);
        assert.equal(part.outcome, part.started === 0 ? "all_failed" : failed > 0 ? "partial_started" : "all_started");
      }
    }
    const parsed = nornProgramsIn([
      "```norn run first",
      `confirm(@Norn, "A?")->wait`,
      "```",
      "```norn",
      `ask(@Norn, "shown only")->wait`,
      "```",
      "```norn 1 run second",
      `confirm(@Norn, "B?")->wait`,
      "```",
    ].join("\n"));
    assert.deepEqual(parsed.map((b) => [b.index, b.name]), [[0, "first"], [1, "second"]]);
  });

  test("NR4: broke handoff gate never respawns user-killed runs and caps crash retries at one", () => {
    for (let prior = 0; prior <= 5; prior += 1) {
      assert.equal(nornBrokeHandoffGate(prior, true), "settle_broke_no_respawn");
      assert.equal(nornBrokeHandoffGate(prior, false), prior === 0 ? "hand_on_once" : "settle_broke_no_respawn");
    }
  });
});
