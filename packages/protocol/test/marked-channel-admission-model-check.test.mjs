import assert from "node:assert/strict";
import test from "node:test";
import {
  marked_channel_body_admitted,
  marked_live_preview_admitted,
  marked_parser_boundary_next_active,
  marked_parser_boundary_next_code,
  marked_parser_boundary_outcome,
  marked_parser_code_after_fence_char,
  marked_patch_body_admitted,
  marked_turn_end_bare_flush_admitted,
} from "../../core-mbt/generated/core.js";

/**
 * Exhaustive model checker for xMatrix's marked Channel body admission and
 * parser boundary isolation invariants (Z3-proved in
 * `packages/core-mbt/mbt/marked_channel_admission.mbt`).
 */

const BOOLS = [false, true];

test("exhaustive tag-only Channel body admission matrix", () => {
  for (let eventKind = 0; eventKind <= 6; eventKind++) {
    for (const isPageCowrite of BOOLS) {
      for (const isClosed of BOOLS) {
        for (const hasValidTarget of BOOLS) {
          for (const hasNonEmptyBody of BOOLS) {
            for (const isControl of BOOLS) {
              for (const bareCharCount of [0, 39, 40, 90, 2000]) {
                const admitted = marked_channel_body_admitted(
                  eventKind,
                  isPageCowrite,
                  isClosed,
                  hasValidTarget,
                  hasNonEmptyBody,
                  isControl,
                  bareCharCount,
                );
                const expected =
                  eventKind === 6 &&
                  !isPageCowrite &&
                  isClosed &&
                  hasValidTarget &&
                  hasNonEmptyBody &&
                  !isControl;
                assert.equal(admitted, expected);
              }
            }
          }
        }
      }
    }
  }
});

test("exhaustive live preview containment matrix", () => {
  for (let activeKind = 0; activeKind <= 4; activeKind++) {
    for (const targetsLocalChannel of BOOLS) {
      for (const isPatch of BOOLS) {
        for (const isControl of BOOLS) {
          for (const isPageCowrite of BOOLS) {
            const admitted = marked_live_preview_admitted(
              activeKind,
              targetsLocalChannel,
              isPatch,
              isControl,
              isPageCowrite,
            );
            const expected =
              (activeKind === 1 || activeKind === 2) &&
              targetsLocalChannel &&
              !isPatch &&
              !isControl &&
              !isPageCowrite;
            assert.equal(admitted, expected);
          }
        }
      }
    }
  }
});

test("exhaustive parser boundary isolation and fail-closed outcome matrix", () => {
  for (let activeKind = 0; activeKind <= 4; activeKind++) {
    for (let codeState = 0; codeState <= 2; codeState++) {
      for (const isBacktick of BOOLS) {
        for (const runLen of [1, 2, 3, 4]) {
          for (const atLineStart of BOOLS) {
            for (const openLen of [0, 1, 3]) {
              for (const sameMark of BOOLS) {
                const next = marked_parser_code_after_fence_char(
                  activeKind,
                  codeState,
                  isBacktick,
                  runLen,
                  atLineStart,
                  openLen,
                  sameMark,
                );
                assert.ok(next >= 0 && next <= 2);
                if (activeKind === 3 || activeKind === 4) {
                  assert.equal(next, 0);
                }
              }
            }
          }
        }
      }
      for (let boundaryKind = 0; boundaryKind <= 6; boundaryKind++) {
        const nextCode = marked_parser_boundary_next_code(activeKind, codeState, boundaryKind);
        if (boundaryKind !== 6) {
          assert.equal(nextCode, 0);
        } else if (activeKind === 3 || activeKind === 4 || codeState === 1) {
          assert.equal(nextCode, 0);
        } else {
          assert.equal(nextCode, codeState);
        }
      }
    }
    for (let boundaryKind = 0; boundaryKind <= 4; boundaryKind++) {
      const outcome = marked_parser_boundary_outcome(activeKind, boundaryKind);
      const nextActive = marked_parser_boundary_next_active(activeKind, boundaryKind);
      if (activeKind === 0) {
        assert.equal(outcome, 0);
        assert.equal(nextActive, 0);
      } else if (activeKind === 3) {
        assert.equal(outcome, 1);
        assert.equal(nextActive, 0);
      } else if (activeKind === 4) {
        assert.equal(outcome, 3);
        assert.equal(nextActive, 0);
      } else if (boundaryKind === 4) {
        assert.equal(outcome, 0);
        assert.equal(nextActive, activeKind);
      } else {
        assert.equal(outcome, 2);
        assert.equal(nextActive, 0);
      }
    }
  }
});

test("exhaustive patch containment and turn-end bare-text silence matrix", () => {
  for (const isPatch of BOOLS) {
    for (const patchApplied of BOOLS) {
      for (const hasNonEmptyResult of BOOLS) {
        assert.equal(
          marked_patch_body_admitted(isPatch, patchApplied, hasNonEmptyResult),
          isPatch ? patchApplied && hasNonEmptyResult : hasNonEmptyResult,
        );
      }
    }
  }
  for (let turnOutcome = 0; turnOutcome <= 3; turnOutcome++) {
    for (const bareNonWsChars of [0, 1, 40, 90, 5000]) {
      for (const hasParagraphBreak of BOOLS) {
        assert.equal(
          marked_turn_end_bare_flush_admitted(turnOutcome, bareNonWsChars, hasParagraphBreak),
          false,
        );
      }
    }
  }
});
