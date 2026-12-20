import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_QUOTA_RETRY_NOTICE_KIND,
  HARNESS_SIGNED_OUT_NOTICE_KIND,
  LAUNCH_REJECTION_NOTICE_KIND,
  MACHINE_OFFLINE_NOTICE_KIND,
  ONBOARDING_MESSAGE_KIND,
  RUNTIME_FAILURE_MESSAGE_KIND,
  TURN_RETRY_MESSAGE_KIND,
  isDismissibleProblemMessageKind,
  isDismissibleProblemNoticeMetadata,
} from "../dist/index.js";

test("isDismissibleProblemMessageKind admits only runtime-failure and turn-retry kinds", () => {
  assert.equal(isDismissibleProblemMessageKind(RUNTIME_FAILURE_MESSAGE_KIND), true);
  assert.equal(isDismissibleProblemMessageKind(TURN_RETRY_MESSAGE_KIND), true);
  assert.equal(isDismissibleProblemMessageKind("xmatrix.message.text"), false);
  assert.equal(isDismissibleProblemMessageKind(ONBOARDING_MESSAGE_KIND), false);
  assert.equal(isDismissibleProblemMessageKind("xmatrix.system.secret-request"), false);
  assert.equal(isDismissibleProblemMessageKind("xmatrix.system.cross-space-read"), false);
  assert.equal(isDismissibleProblemMessageKind("xmatrix.system.credits"), false);
  assert.equal(isDismissibleProblemMessageKind("xmatrix.system.harness-sign-in-request"), false);
  assert.equal(isDismissibleProblemMessageKind(undefined), false);
});

test("isDismissibleProblemNoticeMetadata classifies error notices and excludes approvals/guides/receipts", () => {
  const sys = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  assert.equal(
    isDismissibleProblemNoticeMetadata({
      ...sys,
      kind: AGENT_QUOTA_RETRY_NOTICE_KIND,
      xmatrixQuotaRetryId: "a".repeat(64),
    }),
    true,
  );
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, xmatrixTurnFailure: true }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, xmatrixBackgroundTaskInterruption: true }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, xmatrixTurnRetry: { attempt: 1 } }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, source: "machine_run_failure" }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, source: "startup_fallback" }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, source: "turn_stalled" }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, kind: MACHINE_OFFLINE_NOTICE_KIND }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, kind: LAUNCH_REJECTION_NOTICE_KIND }), true);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, kind: HARNESS_SIGNED_OUT_NOTICE_KIND }), true);

  // Agent-initiated sign-in requests and non-error system notices are NOT dismissible problem notices.
  assert.equal(
    isDismissibleProblemNoticeMetadata({ ...sys, kind: HARNESS_SIGNED_OUT_NOTICE_KIND, requestedBy: "@codex:1" }),
    false,
  );
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, kind: ONBOARDING_MESSAGE_KIND }), false);
  assert.equal(isDismissibleProblemNoticeMetadata({ ...sys, source: "billing_notice" }), false);
  assert.equal(isDismissibleProblemNoticeMetadata({ xmatrixTurnFailure: true }), false);
  assert.equal(isDismissibleProblemNoticeMetadata(undefined), false);
});
