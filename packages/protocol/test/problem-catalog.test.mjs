import assert from "node:assert/strict";
import test from "node:test";
import {
  HANDOFF_REFUSALS, REBORN_REFUSALS, STARTUP_FAILURES, startupFailureWords, LAUNCH_REJECTION_CAUSES_ZH, lifecycleRefusalCode, lifecycleRefusalRow,
  lifecycleRefusalText, lifecycleRefusalWords, launchRejectionCause, launchRejectionWords, failureReasonCopy, launchFailureCopy, parseStoredFailureReason,
  rebornFailureCopy, routingFailureCopy, WAKE_EXTRA_CAUSES, PERMANENT_WAKE_REFUSAL_CODES, REBORN_FAILURE_CAUSES_ZH, ROUTING_FAILURE_CAUSES,
} from "../dist/problem-catalog.js";
import { REBORN_FAILURE_REASONS } from "../dist/agent-continuation.js";
import { ROUTING_FAILURE_TEXT } from "../dist/agent-routing.js";
import { detailsErrorCodeText } from "../dist/opaque-error-code.js";
import { publicMachineStartupFailure } from "../dist/machine-startup-failure.js";
import { PREPARATION_REJECTION_MESSAGES, REGISTRATION_PREPARATION_REJECTION_CODES } from "../dist/invocation-failure.js";

const placeholders = (text) => [...text.matchAll(/\{([a-z]+)\}/gu)].map(match => match[1]);
const used = (words) => new Set([words.title, words.explanation, ...words.steps].flatMap(placeholders));
const LIFECYCLE_VALUES = new Set(["source", "successor", "other"]);

for (const [family, rows] of Object.entries({ handoff: HANDOFF_REFUSALS, reborn: REBORN_REFUSALS })) {
  test(`every ${family} row says the same thing in each language, with values it is given`, () => {
    for (const [code, row] of Object.entries(rows)) {
      assert.deepEqual(Object.keys(row).sort(), ["en", "zh"], code);
      assert.deepEqual([...used(row.zh)].sort(), [...used(row.en)].sort(), `${family}.${code} placeholders differ`);
      for (const name of used(row.en)) assert.ok(LIFECYCLE_VALUES.has(name), `${family}.${code} names {${name}}`);
      // The Web draws a note on the `@` its text names (command-notices.ts noticesNaming).
      assert.ok(used(row.en).has("source"), `${family}.${code} names the address it answers`);
      for (const words of Object.values(row)) {
        assert.ok(words.title.trim(), `${family}.${code} has a title`);
        assert.ok(words.steps.length > 0, `${family}.${code} says what to do next`);
        assert.doesNotMatch(JSON.stringify(words), /\b[a-z]+_[a-z_]+\b/u, `${family}.${code} shows no error code`);
      }
    }
  });
}

test("every launch rejection code the Hub can record has Chinese words, and no stray rows", () => {
  const codes = new Set([...Object.keys(PREPARATION_REJECTION_MESSAGES), ...REGISTRATION_PREPARATION_REJECTION_CODES]);
  for (const code of codes) assert.ok(Object.hasOwn(LAUNCH_REJECTION_CAUSES_ZH, code), `${code} has no Chinese cause`);
  for (const code of Object.keys(LAUNCH_REJECTION_CAUSES_ZH)) assert.ok(codes.has(code), `${code} is not a rejection code`);
  for (const [code, text] of Object.entries(LAUNCH_REJECTION_CAUSES_ZH)) {
    assert.match(text, /[一-鿿]/u, `${code} is Chinese`);
    assert.doesNotMatch(text, /\b[a-z]+_[a-z_]+\b/u, `${code} shows no error code`);
  }
  assert.equal(launchRejectionCause("registration_quota_exhausted", "zh"), LAUNCH_REJECTION_CAUSES_ZH.registration_quota_exhausted);
  assert.equal(launchRejectionCause("registration_quota_exhausted", "en"),
    PREPARATION_REJECTION_MESSAGES.registration_quota_exhausted.replace(/ No launch was allocated\.$/u, ""));
});

test("opaque launch rejections have full bilingual problem-card rows; others synthesize steps", () => {
  const changed = launchRejectionWords("registration_launch_changed", "zh");
  assert.equal(changed.title, "这次召唤的配置和正在启动的那次不一致");
  assert.match(changed.explanation, /没有再启动/);
  assert.ok(changed.steps.length >= 2);
  assert.doesNotMatch(JSON.stringify(changed), /registration_launch_changed/);
  const en = launchRejectionWords("registration_launch_changed", "en");
  assert.match(en.title, /setup changed/i);
  assert.doesNotMatch(JSON.stringify(en), /\{[a-z]+\}/);
  const generic = launchRejectionWords("registration_not_found", "zh");
  assert.equal(generic.title, LAUNCH_REJECTION_CAUSES_ZH.registration_not_found.replace(/\.\s*$/u, ""));
  assert.equal(generic.explanation, "所以没有启动 Agent。");
  assert.ok(generic.steps.length >= 1);
});

test("a refusal's Channel text is its English row with the code last", () => {
  const text = lifecycleRefusalText("handoff", "registration_quota_exhausted", { source: "@claude:1", successor: "@claude" });
  assert.match(text, /^@claude couldn't take over @claude:1: out of quota\. @claude:1 has stopped and its work is kept, .* send @claude:1:handoff:@auto\. .* \[registration_quota_exhausted\]$/u);
  assert.doesNotMatch(text, /\{[a-z]+\}/u, "every placeholder is filled");
  const zh = lifecycleRefusalWords("handoff", "registration_quota_exhausted", "zh", { source: "@claude:1", successor: "@claude" });
  assert.equal(zh.title, "@claude 额度用完了，没能接手 @claude:1");
  assert.match(lifecycleRefusalWords("handoff", "registration_quota_exhausted", "en", { source: "@a:1", successor: "@auto" }).steps[0],
    /@a:1:handoff:@<agent>/u, "a failed @auto is not offered @auto again");
});

test("codes without their own row read from their family's", () => {
  assert.equal(lifecycleRefusalRow("handoff", "registration_harness_unavailable"), HANDOFF_REFUSALS.no_machine);
  assert.equal(lifecycleRefusalRow("handoff", "registration_model_unavailable"), HANDOFF_REFUSALS.launch_failed);
  assert.equal(lifecycleRefusalRow("handoff", "something_new"), HANDOFF_REFUSALS.registration_handoff_failed);
  assert.equal(lifecycleRefusalRow("reborn", "something_new"), REBORN_REFUSALS.registration_reborn_failed);
});

test("a note's code is recorded beside it, or read from the fixed sentence older notes used", () => {
  assert.equal(lifecycleRefusalCode({ code: "registration_quota_exhausted", body: "…" }), "registration_quota_exhausted");
  assert.equal(lifecycleRefusalCode({ body: "xMatrix could not hand off @claude:1 to @claude (registration_quota_exhausted)." }),
    "registration_quota_exhausted");
  assert.equal(lifecycleRefusalCode({ body: "Reborn failed [registration_daemon_offline] for @codex:2. No recovery was queued." }),
    "registration_daemon_offline");
  assert.equal(lifecycleRefusalCode({ body: "xMatrix could not find @codex:2 to reborn." }), "lifecycle_source_not_found");
  assert.equal(lifecycleRefusalCode({ body: "xMatrix refused an invalid handoff source for @codex:2." }), "lifecycle_source_invalid");
  assert.equal(lifecycleRefusalCode({ body: "Something else (registration_quota_exhausted)." }), undefined);
});

test("every startup failure code the classifier answers with has a row in both languages", () => {
  const samples = ["something odd happened", "repository_access_unavailable: no", "machine_not_answering: no",
    "harness_refused: ZCode is refused", "harness_missing: codex", "harness_session_in_use: held", "base_ref_unresolved", "No space left on device",
    "fetch_required_failed", "git fetch timed out", "remote repository x is not accessible"];
  const codes = new Set([...samples.map(sample => publicMachineStartupFailure(sample).code), "machine_unavailable"]);
  assert.equal(codes.size, 12, "each sample reaches its own code");
  for (const code of codes) assert.ok(Object.hasOwn(STARTUP_FAILURES, code), `${code} has no row`);
  for (const [code, row] of Object.entries(STARTUP_FAILURES)) {
    assert.ok(codes.has(code), `${code} is not a startup failure code`);
    assert.deepEqual([...used(row.zh)].sort(), [...used(row.en)].sort(), `${code} placeholders differ`);
    for (const name of used(row.en)) assert.ok(["agent", "machine"].includes(name), `${code} names {${name}}`);
    for (const words of Object.values(row)) assert.doesNotMatch(JSON.stringify(words), /\b[a-z]+_[a-z_]+\b/u, `${code} shows no code`);
  }
  assert.equal(startupFailureWords("machine_disk_full", "zh", { agent: "@codex", machine: "mac-mini" }).title, "mac-mini 磁盘满了");
  assert.equal(startupFailureWords("brand_new", "en", { agent: "@codex" }).title, "@codex couldn't start on its computer");
});

test("a stored wake reason is never shown as its bare error code", () => {
  assert.deepEqual(parseStoredFailureReason("registration_disabled"),
    { code: "registration_disabled", hasColonDetail: false });
  assert.deepEqual(parseStoredFailureReason("reborn_spawn_failed: slot reclaimed"),
    { code: "reborn_spawn_failed", detail: "slot reclaimed", hasColonDetail: true });

  const disabled = failureReasonCopy("registration_disabled", "zh");
  assert.equal(disabled.primary, LAUNCH_REJECTION_CAUSES_ZH.registration_disabled);
  assert.equal(detailsErrorCodeText(disabled.code), "registration_disabled");
  assert.doesNotMatch(disabled.primary, /\b[a-z]+_[a-z_]+\b/u);
  assert.equal(failureReasonCopy("registration_disabled", "en").primary,
    "This Agent is disabled in this Space. Enable it in Space settings or choose another Agent.");

  // Startup failures written to rest_reason must hit STARTUP_FAILURES, never collapse to generic.
  const missing = failureReasonCopy("harness_missing: codex", "zh");
  assert.equal(missing.primary, "那台电脑 上没有装 这个 Agent 的程序");
  assert.equal(detailsErrorCodeText(missing.code), "harness_missing");
  assert.equal(missing.detail, "codex");
  const repoDenied = failureReasonCopy("repository_access_unavailable: token denied", "en");
  assert.equal(repoDenied.primary, "This Agent couldn't reach the repository");
  assert.equal(detailsErrorCodeText(repoDenied.code), "repository_access_unavailable");

  const reborn = failureReasonCopy("reborn_spawn_failed: slot reclaimed", "zh");
  assert.equal(reborn.primary, "恢复原会话失败了。");
  assert.equal(detailsErrorCodeText(reborn.code), "reborn_spawn_failed");
  assert.equal(reborn.detail, "slot reclaimed");
  assert.equal(rebornFailureCopy("reborn_spawn_failed", "zh"), "恢复原会话失败了。");
  assert.equal(rebornFailureCopy("reborn_spawn_failed", "en"), "Resuming the original session failed.");

  // Routing failure codes map cleanly in both languages without leaking raw codes.
  assert.equal(routingFailureCopy("jev_rate_limited", "zh"), ROUTING_FAILURE_CAUSES.jev_rate_limited.zh);
  assert.equal(routingFailureCopy("timeout", "en"), ROUTING_FAILURE_TEXT.timeout);
  assert.doesNotMatch(routingFailureCopy("brand_new_routing_code", "zh"), /brand_new_routing_code/);

  // Unknown bare codes (snake_case, UPPER, dotted, kebab-case, single lowercase token) never leak.
  for (const bare of ["brand_new_internal_code", "ECONNREFUSED", "INVALID_OTP", "relay.registration_timeout", "jev-unavailable", "aborted"]) {
    const out = failureReasonCopy(bare, "en");
    assert.equal(out.primary, "This Agent couldn't wake. Send a reborn, or choose another Agent.", bare);
    assert.equal(detailsErrorCodeText(out.code), bare);
    assert.doesNotMatch(out.primary, new RegExp(bare.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")));
  }

  // Ordinary lowercase prose prefixes with `:` are preserved rather than swallowed.
  for (const prose of ["error: connection reset", "git: command not found", "codex: session expired"]) {
    const out = failureReasonCopy(prose, "en");
    assert.equal(out.primary, prose);
    assert.equal(out.code, undefined);
  }

  // Known single-word catalog codes still match even with `: detail`.
  const forbidden = failureReasonCopy("forbidden: denied by policy", "zh");
  assert.equal(forbidden.primary, REBORN_FAILURE_CAUSES_ZH.forbidden);
  assert.equal(detailsErrorCodeText(forbidden.code), "forbidden");
  assert.equal(forbidden.detail, "denied by policy");

  assert.equal(launchFailureCopy("registration_quota_exhausted", "zh"),
    LAUNCH_REJECTION_CAUSES_ZH.registration_quota_exhausted);
  assert.doesNotMatch(launchFailureCopy("totally_unknown", "en"), /totally_unknown/);
});

test("every wake, reborn, and routing code has bilingual words with no bare error code leaks", () => {
  const bareCode = /\b(?:[a-z]+_[a-z_]+|[A-Z]{3,}_[A-Z0-9_]+)\b/u;

  // Every REBORN_FAILURE_REASONS key + reborn_failed has a Chinese cause and no stray keys.
  const rebornCodes = new Set([...Object.keys(REBORN_FAILURE_REASONS), "reborn_failed"]);
  for (const code of rebornCodes) assert.ok(Object.hasOwn(REBORN_FAILURE_CAUSES_ZH, code), `${code} missing zh reborn cause`);
  for (const code of Object.keys(REBORN_FAILURE_CAUSES_ZH)) assert.ok(rebornCodes.has(code), `${code} stray zh reborn cause`);
  for (const [code, text] of Object.entries(REBORN_FAILURE_CAUSES_ZH)) {
    assert.match(text, /[一-鿿]/u, `${code} is Chinese`);
    assert.doesNotMatch(text, bareCode, `${code} shows no error code`);
  }

  const assertBilingualCauseMap = (rows) => {
    for (const [code, row] of Object.entries(rows)) {
      assert.deepEqual(Object.keys(row).sort(), ["en", "zh"], code);
      assert.match(row.zh, /[一-鿿]/u, `${code} is Chinese`);
      for (const text of Object.values(row)) assert.doesNotMatch(text, bareCode, `${code} shows no error code`);
    }
  };

  // Every ROUTING_FAILURE_TEXT key has bilingual words and no stray keys.
  const routingCodes = new Set(Object.keys(ROUTING_FAILURE_TEXT));
  for (const code of routingCodes) assert.ok(Object.hasOwn(ROUTING_FAILURE_CAUSES, code), `${code} missing routing cause`);
  for (const code of Object.keys(ROUTING_FAILURE_CAUSES)) assert.ok(routingCodes.has(code), `${code} stray routing cause`);
  assertBilingualCauseMap(ROUTING_FAILURE_CAUSES);
  assertBilingualCauseMap(WAKE_EXTRA_CAUSES);

  // Every PERMANENT_WAKE_REFUSAL_CODES entry resolves to a specific catalog sentence (not generic).
  for (const code of PERMANENT_WAKE_REFUSAL_CODES) {
    for (const locale of ["en", "zh"]) {
      const res = failureReasonCopy(code, locale);
      assert.notEqual(res.primary, locale === "zh"
        ? "这个 Agent 没法唤醒。发送 reborn，或换一个 Agent。"
        : "This Agent couldn't wake. Send a reborn, or choose another Agent.", `${code} (${locale}) fell back to generic`);
      assert.doesNotMatch(res.primary, bareCode, `${code} (${locale}) leaked code`);
    }
  }
});
