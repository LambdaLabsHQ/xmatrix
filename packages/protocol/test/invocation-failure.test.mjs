import assert from "node:assert/strict";
import test from "node:test";
import { isLaunchHintRejection, launchRefusal, parameterFailureCodeFromDecisionRecord, preparationFailureSummary,
  preparationRejectionMessage, parseDecisionAnswerFailure, parseHarnessTooOld, parseHarnessSignedOut,
  harnessSignedOutNoticeOf, HARNESS_SIGNED_OUT_NOTICE_KIND, daemonOfflineRefusal, machineOfflineNoticeOf,
  MACHINE_OFFLINE_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND, launchRejectionNoticeOf,
  parseOfflineMachines, parseMachineAgents, parseQuotaExhausted,
  REGISTRATION_PREPARATION_REJECTION_CODES } from "../dist/index.js";

test("every registered summon rejection has a public, bounded explanation", () => {
  for (const code of REGISTRATION_PREPARATION_REJECTION_CODES) {
    assert.match(preparationRejectionMessage(code), /[Nn]o launch was allocated\.$/);
  }
  assert.match(preparationFailureSummary("registration_directory_unavailable"), /requested directory is not authorized/);
  assert.equal(preparationFailureSummary("registration_repository_unavailable"), undefined);
  assert.equal(preparationRejectionMessage("registration_environment_private_provider_payload"), undefined);
  // An offline machine is told apart from a missing registration or Workspace.
  assert.match(preparationFailureSummary("registration_daemon_offline"), /computer this agent runs on is offline.*send your message again\.$/);
  assert.doesNotMatch(preparationRejectionMessage("registration_daemon_offline"), /workspace|registered environment/i);
});

test("only mention-only outcomes and machine-naming prompts are launch hints; failures are not", () => {
  for (const code of ["launch_not_requested", "summon_intent_reference", "summon_intent_explanation", "summon_intent_example",
    "registration_machine_not_auto_assigned", "registration_machine_ambiguous"]) {
    assert.equal(isLaunchHintRejection(code), true, code);
  }
  for (const code of ["registration_quota_exhausted", "registration_daemon_offline", "registration_launch_rejected",
    "registration_machine_unavailable", "unknown"]) {
    assert.equal(isLaunchHintRejection(code), false, code);
  }
  // Every machine hint has a public explanation the card can show.
  assert.match(preparationFailureSummary("registration_machine_not_auto_assigned"), /machine:<name>/);
  assert.match(preparationFailureSummary("registration_machine_ambiguous"), /More than one person's machine/);
});

test("a named offline machine is not reported as a missing registration", () => {
  const code = (...args) => launchRefusal(...args).code;
  const offline = [{ machineId: "laptop-id", machineName: "Laptop", reason: "daemon_offline" }];
  assert.equal(code("registration_machine_unavailable", "Laptop", offline), "registration_daemon_offline");
  assert.equal(code("registration_not_found", "machine:laptop-id", [{ machineId: "machine:laptop-id", reason: "daemon_offline" }]), "registration_daemon_offline");
  assert.equal(code("registration_machine_unavailable", "Other", offline), "registration_machine_unavailable");
  assert.equal(code("registration_not_found", undefined, offline), "registration_not_found");
  assert.equal(code("registration_harness_unavailable", "Laptop", offline), "registration_harness_unavailable");
});

test("an offline refusal names its machines and how to bring one back", () => {
  const blocked = [{ machineId: "laptop-id", machineName: "Laptop", reason: "daemon_offline" },
    { machineId: "laptop-id", machineName: "Laptop", reason: "daemon_offline" },
    { machineId: "mac-id", reason: "harness_outdated",
      tooOld: { program: "Codex", version: "0.1.0", minimumVersion: "0.2.0" } }];
  // Each offline machine once; a machine blocked for another reason is not offline.
  assert.deepEqual(daemonOfflineRefusal(blocked), { code: "registration_daemon_offline",
    offline: [{ machineId: "laptop-id", machineName: "Laptop" }] });
  assert.deepEqual(launchRefusal("registration_machine_unavailable", "Laptop", blocked.slice(0, 1)),
    { code: "registration_daemon_offline", offline: [{ machineId: "laptop-id", machineName: "Laptop" }] });
  assert.equal(preparationRejectionMessage("registration_daemon_offline", [{ machineId: "laptop-id", machineName: "Laptop" }]),
    "Laptop is offline, so nothing was launched. Turn it on and open xMatrix there (the desktop app, or `xmatrix setup daemon` in a terminal), " +
    "then send your message again. No launch was allocated.");
  // A stored detail is read back only whole and bounded.
  assert.equal(parseOfflineMachines([{ machineId: "" }]), undefined);
  assert.equal(parseOfflineMachines([{ machineId: "a", machineName: "x\ny" }]), undefined);
  assert.equal(parseOfflineMachines(Array.from({ length: 9 }, (_, index) => ({ machineId: `m${index}` }))), undefined);
  assert.deepEqual(parseOfflineMachines([{ machineId: "a" }]), [{ machineId: "a" }]);
  // The notice carries the machines and the summon to send again.
  assert.deepEqual(machineOfflineNoticeOf({ kind: MACHINE_OFFLINE_NOTICE_KIND, offline: [{ machineId: "a" }],
    sourceMention: "@codex", sourceMessageId: "m1" }), { offline: [{ machineId: "a" }], summon: { sourceMention: "@codex", sourceMessageId: "m1" } });
  assert.equal(machineOfflineNoticeOf({ kind: MACHINE_OFFLINE_NOTICE_KIND, offline: [] }), null);
  assert.equal(machineOfflineNoticeOf({ kind: HARNESS_SIGNED_OUT_NOTICE_KIND, offline: [{ machineId: "a" }] }), null);
});

test("a named machine that does not run the Agent says what it does run", () => {
  assert.equal(preparationRejectionMessage("registration_machine_unavailable",
    { machineName: "Laptop", harnesses: ["codex", "cursor", "grok"] }),
    "Laptop does not run this Agent. It runs codex, cursor and grok; mention one of those, or see every machine's Agents " +
    "on the Agents page or with xmatrix agent list. No launch was allocated.");
  assert.match(preparationRejectionMessage("registration_machine_unavailable", { machineName: "Laptop", harnesses: [] }),
    /^Laptop does not run this Agent\. It runs no Agent in this Space, /);
  // Without a stored detail the code alone still points at the list.
  assert.match(preparationRejectionMessage("registration_machine_unavailable"), /xmatrix agent list/);
  // A stored detail is read back only whole and bounded.
  assert.equal(parseMachineAgents({ machineName: "Laptop", harnesses: ["Codex"] }), undefined);
  assert.equal(parseMachineAgents({ machineName: "", harnesses: [] }), undefined);
  assert.equal(parseMachineAgents({ machineName: "Laptop", harnesses: Array.from({ length: 65 }, () => "codex") }), undefined);
});

test("a named model whose own quota is used up says until when", () => {
  const detail = { model: "Fable 5.2", resetsAt: "2026-11-19T08:00:00.000Z" };
  assert.equal(preparationRejectionMessage("registration_quota_exhausted", detail),
    "The provider quota for Fable 5.2 is used up until 2026-11-19 08:00 UTC. Choose another model or Agent, " +
    "or wait for the reset and send your message again. No launch was allocated.");
  // Without a stored detail the code alone stands; a detail is read back only whole.
  assert.match(preparationRejectionMessage("registration_quota_exhausted"), /provider account quota/);
  assert.equal(parseQuotaExhausted({ model: "Fable 5.2", resetsAt: "soon" }), undefined);
  assert.equal(parseQuotaExhausted({ resetsAt: detail.resetsAt }), undefined);
});

test("a launch only a too-old harness could take names the program, its version and the update", () => {
  const tooOld = { program: "Cursor CLI", version: "2025.09.12-4852336", minimumVersion: "2026.01.01",
    machineName: "Laptop", update: "cursor-agent update" };
  const outdated = [{ machineId: "laptop-id", machineName: "Laptop", reason: "harness_outdated", tooOld }];
  assert.deepEqual(launchRefusal("registration_not_found", undefined, outdated), { code: "registration_harness_outdated", tooOld });
  assert.equal(launchRefusal("registration_machine_unavailable", "Laptop", outdated).code, "registration_harness_outdated");
  // Another machine being too old says nothing about the one named.
  assert.deepEqual(launchRefusal("registration_machine_unavailable", "Other", outdated), { code: "registration_machine_unavailable" });

  assert.equal(preparationRejectionMessage("registration_harness_outdated", tooOld),
    "Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later. " +
    'Run "cursor-agent update" there, then try again. No launch was allocated.');
  const { machineName: _machine, update: _update, ...unnamed } = tooOld;
  assert.equal(preparationFailureSummary("registration_harness_outdated", unnamed),
    "Cursor CLI is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later. Update it on that computer, then try again.");
  // A stored detail is read back only whole and bounded.
  assert.equal(parseHarnessTooOld({ ...tooOld, program: "" }), undefined);
  assert.equal(parseHarnessTooOld({ ...tooOld, update: "cursor-agent update\nrm -rf /" }), undefined);
  assert.equal(parseHarnessTooOld({ ...tooOld, machineName: "x".repeat(201) }), undefined);
  assert.deepEqual(parseHarnessTooOld(tooOld), tooOld);
  // Another code's detail is not read as one.
  assert.equal(preparationRejectionMessage("registration_daemon_offline", tooOld), preparationRejectionMessage("registration_daemon_offline"));
});

test("a generic launch-rejection notice carries its code, and older bodies recover it", () => {
  const body = "Agent launch failed: This summon's setup changed while an earlier start for the same message was still preparing, so no new Agent was started. Send the message again with the setup you want. No launch was allocated. (registration_launch_changed)";
  assert.deepEqual(launchRejectionNoticeOf({
    kind: LAUNCH_REJECTION_NOTICE_KIND, code: "registration_launch_changed",
    sourceMention: "@antigravity", sourceMessageId: "m1",
  }, body), { code: "registration_launch_changed", hubBody: body,
    summon: { sourceMention: "@antigravity", sourceMessageId: "m1" } });
  // Older Hub notices had no kind: the trailing (code) is enough.
  assert.deepEqual(launchRejectionNoticeOf({ xmatrixSystemNotice: true, sourceMessageId: "m1" }, body),
    { code: "registration_launch_changed", hubBody: body });
  // Specialized cards keep their own kinds and codes.
  assert.equal(launchRejectionNoticeOf({ kind: MACHINE_OFFLINE_NOTICE_KIND, offline: [{ machineId: "a" }] },
    "Agent launch failed: Laptop is offline. No launch was allocated. (registration_daemon_offline)"), null);
  assert.equal(launchRejectionNoticeOf({ kind: LAUNCH_REJECTION_NOTICE_KIND, code: "registration_daemon_offline" }, body), null);
  assert.equal(launchRejectionNoticeOf({ kind: LAUNCH_REJECTION_NOTICE_KIND, code: "Not A Code" }, body), null);
});

test("a signed-out notice names the program and machine to sign in, and the summon to send again", () => {
  const signedOut = { harness: "codex", program: "Codex", machineId: "mac-id", machineName: "mac-mini" };
  // No launch is refused for it beforehand: only the program says so, when given work.
  assert.equal(preparationRejectionMessage("registration_harness_signed_out", signedOut), undefined);
  assert.equal(parseHarnessSignedOut({ ...signedOut, harness: "Codex X" }), undefined);
  assert.equal(parseHarnessSignedOut({ ...signedOut, machineName: "a\nb" }), undefined);
  assert.deepEqual(parseHarnessSignedOut(signedOut), signedOut);

  const notice = { kind: HARNESS_SIGNED_OUT_NOTICE_KIND, signedOut, sourceMention: "@auto", sourceMessageId: "m-1" };
  assert.deepEqual(harnessSignedOutNoticeOf(notice), { signedOut, summon: { sourceMention: "@auto", sourceMessageId: "m-1" } });
  // A later turn answers no summon: only the sign-in.
  assert.deepEqual(harnessSignedOutNoticeOf({ kind: HARNESS_SIGNED_OUT_NOTICE_KIND, signedOut }), { signedOut });
  assert.deepEqual(harnessSignedOutNoticeOf({ ...notice, sourceMention: "auto" }), { signedOut });
  assert.equal(harnessSignedOutNoticeOf({ ...notice, signedOut: { ...signedOut, program: "" } }), null);
  assert.equal(harnessSignedOutNoticeOf({ ...notice, kind: "other" }), null);
});

test("historical failure evidence resolves to the same public cause as new rejections", () => {
  for (const [record, expected] of [
    [{ status: "failed", reason: "timeout" }, "routing_parameter_jev_aborted"],
    [{ status: "failed", reason: "invalid_answer" }, "routing_parameter_invalid_answer"],
    [{ status: "failed", reason: "provider_error", code: "jev_rate_limited" }, "routing_parameter_jev_rate_limited"],
    [{ status: "failed", reason: "timeout", code: "jev_rate_limited" }, "routing_parameter_jev_aborted"],
    [{ status: "failed", reason: "provider_error", code: "jev_secret_private" }, "routing_parameter_jev_evaluation_failed"],
  ]) {
    assert.equal(parameterFailureCodeFromDecisionRecord(record), expected);
    assert.ok(preparationFailureSummary(expected));
    assert.match(preparationRejectionMessage(expected), /No launch was allocated\.$/);
  }
  assert.equal(parameterFailureCodeFromDecisionRecord({ status: "succeeded", code: "jev_rate_limited" }), undefined);
  assert.equal(preparationRejectionMessage("private_provider_error"), undefined);
});

test("answer failures name the actual request key without a fixed parameter list", () => {
  const detail = { questionKey: "browserMode", issue: "choice_not_offered" };
  assert.deepEqual(parseDecisionAnswerFailure(detail), detail);
  assert.equal(preparationFailureSummary("routing_parameter_invalid_answer", detail),
    `xMatrix's "browserMode" answer selected an option that was not offered.`);
  assert.equal(parseDecisionAnswerFailure({ questionKey: "private\ntext", issue: "choice_not_offered" }), undefined);
  assert.equal(parseDecisionAnswerFailure({ questionKey: "browserMode", issue: "private error" }), undefined);
});

