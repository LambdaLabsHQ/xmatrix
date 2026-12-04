import assert from "node:assert/strict";
import test from "node:test";
import {
  markedChannelBodyAdmitted,
  markedLivePreviewAdmitted,
  markedParserBoundaryNextCode,
  markedParserBoundaryOutcome,
  markedPatchBodyAdmitted,
  markedTurnEndBareFlushAdmitted,
} from "@xmatrix/core-mbt";

/**
 * Exhaustive model checker for xMatrix's marked Channel body admission and
 * parser boundary isolation invariants (Z3-proved in
 * `packages/core-mbt/mbt/marked_channel_admission.mbt`).
 */

const EVENT_KINDS = [
  "local_text",
  "status",
  "invalid_marker",
  "unclosed_reply",
  "empty_reply",
  "control_action",
  "closed_body_reply",
];

const ACTIVE_KINDS = ["none", "doc", "say", "status", "invalid_doc"];
const CODE_STATES = ["none", "inline", "fence"];
const BOUNDARY_KINDS = ["tool_call", "thinking", "turn_end", "turn_start", "unquoted_opener"];
const CODE_BOUNDARY_KINDS = [
  "tool_call",
  "thinking",
  "turn_end",
  "turn_start",
  "marker_open",
  "marker_close",
  "newline",
];
const TURN_OUTCOMES = ["completed", "failed", "interrupted", "cancelled"];
const BOOLS = [false, true];

test("exhaustive tag-only Channel body admission matrix", () => {
  for (const eventKind of EVENT_KINDS) {
    for (const isPageCowrite of BOOLS) {
      for (const isClosed of BOOLS) {
        for (const hasValidTarget of BOOLS) {
          for (const hasNonEmptyBody of BOOLS) {
            for (const isControl of BOOLS) {
              for (const bareCharCount of [0, 39, 40, 90, 2000]) {
                const admitted = markedChannelBodyAdmitted({
                  eventKind,
                  isPageCowrite,
                  isClosed,
                  hasValidTarget,
                  hasNonEmptyBody,
                  isControl,
                  bareCharCount,
                });
                const expected =
                  eventKind === "closed_body_reply" &&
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
  for (const activeKind of ACTIVE_KINDS) {
    for (const targetsLocalChannel of BOOLS) {
      for (const isPatch of BOOLS) {
        for (const isControl of BOOLS) {
          for (const isPageCowrite of BOOLS) {
            const admitted = markedLivePreviewAdmitted({
              activeKind,
              targetsLocalChannel,
              isPatch,
              isControl,
              isPageCowrite,
            });
            const expected =
              (activeKind === "doc" || activeKind === "say") &&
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
  for (const activeKind of ACTIVE_KINDS) {
    for (const codeState of CODE_STATES) {
      for (const boundaryKind of CODE_BOUNDARY_KINDS) {
        const nextCode = markedParserBoundaryNextCode({ activeKind, codeState, boundaryKind });
        if (boundaryKind !== "newline") {
          assert.equal(nextCode, "none");
        } else if (activeKind === "status" || activeKind === "invalid_doc" || codeState === "inline") {
          assert.equal(nextCode, "none");
        } else {
          assert.equal(nextCode, codeState);
        }
      }
    }
    for (const boundaryKind of BOUNDARY_KINDS) {
      const outcome = markedParserBoundaryOutcome({ activeKind, boundaryKind });
      if (activeKind === "none") {
        assert.equal(outcome, "noop");
      } else if (activeKind === "status") {
        assert.equal(outcome, "flush_status");
      } else if (activeKind === "invalid_doc") {
        assert.equal(outcome, "emit_invalid_marker");
      } else if (boundaryKind === "unquoted_opener") {
        assert.equal(outcome, "noop");
      } else {
        assert.equal(outcome, "abort_unclosed_reply");
      }
    }
  }
});

test("exhaustive patch containment and turn-end bare-text silence matrix", () => {
  for (const isPatch of BOOLS) {
    for (const patchApplied of BOOLS) {
      for (const hasNonEmptyResult of BOOLS) {
        assert.equal(
          markedPatchBodyAdmitted({ isPatch, patchApplied, hasNonEmptyResult }),
          isPatch ? patchApplied && hasNonEmptyResult : hasNonEmptyResult,
        );
      }
    }
  }
  for (const turnOutcome of TURN_OUTCOMES) {
    for (const bareNonWsChars of [0, 1, 40, 90, 5000]) {
      for (const hasParagraphBreak of BOOLS) {
        assert.equal(
          markedTurnEndBareFlushAdmitted({ turnOutcome, bareNonWsChars, hasParagraphBreak }),
          false,
        );
      }
    }
  }
});
