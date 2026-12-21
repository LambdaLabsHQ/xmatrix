import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { CHANNEL_CONTROL_CONTRACT, evaluateMessageAdmission, isAutoSummonCandidateBody, matchInteractionGrammar, parseMessageInteraction, MessageInteractionRegistry,
  parseConnectorActionCommand, parseConnectorInvocation, parseAgentControlCommands, parseAgentControlInvocations, parseAgentStopCommand, parseAgentStopInvocation,
  summarizeStopReceipts, agentInteractionTarget, connectorInteractionTarget,
  humanInteractionTarget, interactionRegistry, formatHandoffMention, parseHandoffInstanceMentions, hasOperationalAgentInvocation } from "../dist/index.js";

const vectors = JSON.parse(await readFile(new URL("./message-interaction-vectors.json", import.meta.url), "utf8"));
for (const { rule, body, matches } of vectors) {
  test(`${rule}: ${body}`, () => assert.deepEqual(matchInteractionGrammar(rule, body), matches));
}

test("imperative control commands are retired in parseMessageInteraction while launches and collaborators remain declarative", () => {
  const control = parseMessageInteraction("@codex /model test-model");
  assert.equal(control.refused, "retired_control_syntax");
  assert.equal(control.retiredControl, "model");
  assert.deepEqual(control.controls, []);
  assert.deepEqual(control.launches, []);
  const effort = parseMessageInteraction("@codex:1 /effort high");
  assert.equal(effort.refused, "retired_control_syntax");
  assert.equal(effort.retiredControl, "effort");
  const goal = parseMessageInteraction("@codex:1 /goal ship it");
  assert.equal(goal.refused, "retired_control_syntax");
  assert.equal(goal.retiredControl, "goal");
  const handoff = parseMessageInteraction("@codex:3:handoff:@auto", ["codex", "auto"]);
  assert.equal(handoff.refused, "retired_control_syntax");
  assert.equal(handoff.retiredControl, "handoff");
  assert.deepEqual(handoff.launches, []);
  assert.deepEqual(handoff.mentions, []);
  const reborn = parseMessageInteraction("@codex:3:reborn");
  assert.equal(reborn.refused, "retired_control_syntax");
  assert.equal(reborn.retiredControl, "reborn");
  assert.equal(parseMessageInteraction("@codex:new").refused, "retired_launch_syntax");
  const stopped = parseMessageInteraction("/stop all");
  assert.equal(stopped.refused, "retired_control_syntax");
  assert.equal(stopped.retiredControl, "stop");

  const collabOnly = parseMessageInteraction("```collaborators\n@claude:1 machine:Mac model:opus goal:\"修 bug\"\n```");
  assert.equal(collabOnly.refused, undefined);
  assert.equal(collabOnly.collaborators.wholeMessage, true);
  assert.equal(collabOnly.collaborators.facts.length, 1);
  assert.equal(collabOnly.collaborators.facts[0].model, "opus");
  assert.equal(collabOnly.collaborators.facts[0].goal, "修 bug");

  const mixed = parseMessageInteraction("请按下面协作：\n```collaborators\n@claude model:opus\n```");
  assert.equal(mixed.collaborators.wholeMessage, false);
  assert.equal(mixed.collaborators.facts.length, 1);
});

test("examples, escaped addresses and Markdown literals cannot execute controls", () => {
  for (const body of ["`@codex /model test`", "> @codex:3:reborn", "    @codex /effort high",
    "````\n@codex:3:handoff:@auto\n````", "\\@codex:3:reborn", "[@codex:3:reborn](https://example.com)"]) {
    const parsed = parseMessageInteraction(body);
    assert.deepEqual(parsed.controls, [], body);
    assert.deepEqual(parsed.reborn, [], body);
    assert.deepEqual(parsed.handoff, [], body);
    assert.deepEqual(parsed.launches, [], body);
  }
  assert.deepEqual(parseAgentControlCommands("@codex /model one\nexplain this"), []);
  assert.deepEqual(parseAgentControlCommands(Array(9).fill("@codex /model one").join("\n")), []);
});

const descriptor = (targetId, aliases = ["helper"]) => ({ schemaVersion: 1, descriptorRevision: "7", targetId,
  kind: "agent", aliases, operations: [{ id: "stop", syntaxRefs: ["lifecycle.stop.v1"],
    inputSchemaRef: "stop.v1", executionContract: "runtime-lifecycle.v1", presentationRef: "stop.v1" }] });

test("registry refuses ambiguous aliases, unknown operations and reserved names", () => {
  const registry = new MessageInteractionRegistry([descriptor("a"), descriptor("b")]);
  assert.equal(registry.resolve("helper", "stop").status, "ambiguous");
  assert.equal(registry.resolve("missing", "stop").status, "unknown");
  const unique = new MessageInteractionRegistry([descriptor("a")]);
  assert.equal(unique.resolve("helper", "launch").status, "unsupported");
  assert.equal(unique.resolve("HELPER", "stop").target.targetId, "a");
  assert.throws(() => new MessageInteractionRegistry([descriptor("a", ["auto"])]));
  assert.throws(() => new MessageInteractionRegistry([descriptor("a"), descriptor("a")]));
  const bad = descriptor("a"); bad.operations[0].syntaxRefs = ["remote-script.v1"];
  assert.throws(() => new MessageInteractionRegistry([bad]));
  const human = descriptor("human"); human.kind = "human";
  assert.throws(() => new MessageInteractionRegistry([human]));
});

test("a person's display name may hold single spaces; an Agent's alias is one word", () => {
  const person = humanInteractionTarget("u1", ["Online Person"]);
  assert.equal(new MessageInteractionRegistry([person]).resolve("online person", "mention").status, "resolved");
  for (const alias of ["Two  Spaces", "Tab\tName", "@Person"]) {
    assert.throws(() => new MessageInteractionRegistry([humanInteractionTarget("u2", [alias])]), alias);
  }
  assert.throws(() => new MessageInteractionRegistry([agentInteractionTarget("a1", "two words")]));
});

test("shared target projections pass the registry, and a refused one is left out", () => {
  const registry = interactionRegistry([
    humanInteractionTarget("u1", ["Dana", "dana-h"]),
    agentInteractionTarget("a1", "codex"), connectorInteractionTarget("github", ["create_issue", "Bad Id"]),
    humanInteractionTarget("u2", ["everyone"]), agentInteractionTarget("a2", "codex"),
  ]);
  assert.deepEqual(registry.descriptors().map(item => item.targetId),
    ["human:u1", "agent:a1", "connector:github", "agent:a2"]);
  assert.equal(registry.resolve("dana-h", "mention").target.targetId, "human:u1");
  assert.equal(registry.resolve("github", "create_issue").operation.presentationRef, "connector.v1");
  assert.equal(registry.resolve("github", "bad id").status, "unsupported");
  // Two Agents of one name stay listed but cannot be resolved by that name alone.
  assert.equal(registry.resolve("codex", "launch").status, "ambiguous");
  assert.equal(new MessageInteractionRegistry([agentInteractionTarget("a1", "codex")]).resolve("codex", "handoff")
    .operation.executionContract, "runtime-lifecycle.v1");
});

test("catalog copies cannot mutate the resolver or smuggle regular expressions", () => {
  const source = descriptor("stable");
  const registry = new MessageInteractionRegistry([source]);
  source.aliases[0] = "other";
  registry.descriptors()[0].aliases[0] = "other";
  registry.resolve("helper", "stop").target.targetId = "spoofed";
  assert.equal(registry.resolve("helper", "stop").target.targetId, "stable");
  assert.equal(parseConnectorActionCommand(".*", "@github:comment:x hi"), undefined);
  assert.deepEqual(parseConnectorActionCommand("github", "@github:comment:x hello\nworld"), {
    actionId: "comment", statement: { target: "x", text: "hello\nworld" } });
});

test("a connector invocation spans its whole first-line statement", () => {
  const body = "  @github:comment:LambdaLabsHQ/xmatrix#737 Decision: steer\nsecond line";
  const invocation = parseConnectorInvocation(body);
  assert.equal(invocation.text, "@github:comment:LambdaLabsHQ/xmatrix#737 Decision: steer");
  assert.equal(invocation.start, 2);
  assert.equal(body.slice(invocation.start, invocation.commandEnd), "@github:comment:LambdaLabsHQ/xmatrix#737");
  assert.equal(body.slice(invocation.target.start, invocation.target.end), "LambdaLabsHQ/xmatrix#737");
  assert.deepEqual([invocation.provider, invocation.action], ["github", "comment"]);
  const bare = parseConnectorInvocation("@GitHub:Policy");
  assert.equal(bare.text, "@GitHub:Policy");
  assert.equal(bare.commandEnd, bare.end);
  assert.equal(bare.target, undefined);
  // Unknown connectors and actions, later lines and quotes are not commands.
  assert.equal(parseConnectorInvocation("@nope:comment:x hi"), undefined);
  assert.equal(parseConnectorInvocation("@github:dance:x"), undefined);
  assert.equal(parseConnectorInvocation("hello\n@github:comment:x hi"), undefined);
  assert.equal(parseConnectorInvocation("> @github:comment:x hi"), undefined);
});

test("connector JSON with a bare URL remains an executable statement, not quoted speech", () => {
  const json = JSON.stringify({ currencyCode: "IDR", mutateOperations: [
    { adGroupAdOperation: { create: { ad: { finalUrls: ["https://example.test/"] } } } },
  ] });
  const body = `@googleads:validate_mutations:1234567890 ${json}`;
  assert.equal(parseConnectorInvocation(body)?.action, "validate_mutations");
  assert.deepEqual(parseConnectorActionCommand("googleads", body), {
    actionId: "validate_mutations", statement: { target: "1234567890", text: json },
  });
  for (const quoted of [`\`${body}\``, `> ${body}`, `    ${body}`, `[${body}](https://other.test)`]) {
    assert.equal(parseConnectorInvocation(quoted), undefined, quoted);
  }
});

test("multiline pretty-printed connector JSON with emails and escapes stays an executable invocation", () => {
  const prettyJson = JSON.stringify({
    site: { type: "INET_DOMAIN", identifier: "example.test" },
    owners: ["owner@example.test", "admin@example.test"],
    note: 'say "hi" &amp; [docs](https://example.test)',
  }, null, 2);
  const body = `@googlesearchconsole:api_write:PUT:/siteVerification/v1/webResource/dns%3A%2F%2Fexample.test digest=c6ec4b intent="Add admin@example.test alongside owner@example.test"\n${prettyJson}`;
  const invocation = parseConnectorInvocation(body);
  assert.equal(invocation?.provider, "googlesearchconsole");
  assert.equal(invocation?.action, "api_write");
  assert.equal(invocation?.start, 0);
  assert.equal(parseConnectorActionCommand("googlesearchconsole", body)?.actionId, "api_write");
  // Indented code block before the command line still rejects the command.
  assert.equal(parseConnectorInvocation(`\n    ${body}`), undefined);
  assert.equal(parseConnectorInvocation(`> ${body}`), undefined);
});

test("a zero-width escape after the @ is the command the Hub runs, so it is highlighted too", () => {
  const body = "@\u200Bcloudflare:query_database:acct/nomadcafe-d1 SELECT 1\nLIMIT 3";
  assert.deepEqual(parseConnectorActionCommand("cloudflare", body), {
    actionId: "query_database", statement: { target: "acct/nomadcafe-d1", text: "SELECT 1\nLIMIT 3" } });
  const invocation = parseConnectorInvocation(body);
  assert.equal(invocation.text, "@\u200Bcloudflare:query_database:acct/nomadcafe-d1 SELECT 1");
  assert.equal(body.slice(invocation.start, invocation.commandEnd), "@\u200Bcloudflare:query_database:acct/nomadcafe-d1");
  assert.equal(body.slice(invocation.target.start, invocation.target.end), "acct/nomadcafe-d1");
  assert.equal(parseConnectorInvocation("\u200B ＠\u200B\u200DGitHub:Policy").text, "＠\u200B\u200DGitHub:Policy");
});

test("a stop invocation is the command span the chip hangs on", () => {
  const exact = parseAgentStopInvocation("@claude:1:stop");
  assert.equal(exact.start, 0);
  assert.equal(exact.end, "@claude:1:stop".length);
  assert.equal(exact.text, "@claude:1:stop");
  assert.deepEqual(parseAgentStopCommand("@claude:1:stop"), { target: exact.target, all: exact.all });
  assert.deepEqual({ target: exact.target, all: exact.all }, { target: "claude:1", all: false });
  const all = parseAgentStopInvocation("/kill all");
  assert.equal(all.text, "/kill all");
  assert.equal(all.all, true);
  assert.equal(parseAgentStopCommand("/kill all").all, true);
  const reasoned = parseAgentStopInvocation("@grok:3:stop grok:2 继续，停掉 grok:3。");
  assert.deepEqual([reasoned.start, reasoned.end, reasoned.text, reasoned.reason],
    [0, "@grok:3:stop".length, "@grok:3:stop", "grok:2 继续，停掉 grok:3。"]);
  assert.equal(parseAgentStopInvocation("/stop all  done for today\n").text, "/stop all");
  assert.equal(parseAgentStopInvocation("`@claude:1:stop`"), undefined);
  assert.equal(parseAgentStopInvocation("please @claude:1:stop"), undefined);
});

test("stop receipts summarize without treating acceptance as confirmation", () => {
  const stop = (phase, machineName) => ({ stopId: phase + (machineName ?? ""), channelId: "c", sourceMessageId: "m",
    runId: phase + (machineName ?? ""), targetName: "claude", phase, requestedAt: "2026-10-06T08:46:35.000Z",
    ...(machineName ? { machineName } : {}) });
  assert.equal(summarizeStopReceipts([stop("confirmed", "srv"), stop("accepted", "srv")]).phase, "accepted");
  assert.equal(summarizeStopReceipts([stop("confirmed", "a"), stop("failed", "b")]).phase, "failed");
  assert.equal(summarizeStopReceipts([]).phase, "unconfirmed");
  const confirmed = summarizeStopReceipts([stop("confirmed", "build-box-1"), stop("confirmed", "build-box-1")]);
  assert.equal(confirmed.phase, "confirmed");
  assert.equal(confirmed.confirmed, 2);
  assert.equal(confirmed.machineName, "build-box-1");
  assert.equal(summarizeStopReceipts([stop("confirmed", "a"), stop("confirmed", "b")]).machineName, undefined);
});

test("control statements report the span each was written at", () => {
  const body = "@claude:1 /model fable\n  @claude:1 /effort  ";
  assert.deepEqual(parseAgentControlInvocations(body), [
    { kind: "model", target: "claude:1", value: "fable", start: 0, end: 22, text: "@claude:1 /model fable" },
    { kind: "effort", target: "claude:1", start: 25, end: 42, text: "@claude:1 /effort" },
  ]);
  assert.deepEqual(parseAgentControlInvocations("@claude:1 /effort max please"), []);
});

test("a command's recorded result merges its outcomes, notes, and interrupts from Hub annotations only", async () => {
  const { commandResultOf, mergeCommandResult } = await import("../dist/index.js");
  const hub = (id, payload) => ({ id, namespace: "xmatrix.command-result", authorUserId: "system:xmatrix", payload });
  const controls = [{ kind: "effort", target: "claude:1", status: "switched", selected: "max" }];
  const interrupt = { instanceId: "ch:1", agentName: "claude", channelInstanceId: "1", at: "2026-10-21T22:00:00Z" };
  const result = commandResultOf([
    hub("r:controls", { controls }),
    hub("r:stop", { note: { text: "Stopped @claude:1.", at: "2026-10-21T22:00:02Z", stopOutcome: "stopped" } }),
    hub("r:cleanup", { note: { text: "Host cleanup pending.", at: "2026-10-21T22:00:01Z" } }),
    hub("r:interrupt", { interrupts: [interrupt] }),
    { ...hub("forged", { controls: [], interrupts: [{ ...interrupt, instanceId: "ch:9" }] }), authorUserId: "user:1" },
  ]);
  assert.deepEqual(result.controls, controls);
  assert.deepEqual(result.notes.map((note) => [note.id, note.stopOutcome]), [["r:cleanup", undefined], ["r:stop", "stopped"]]);
  assert.deepEqual(result.interrupts, [interrupt]);
  const replayed = mergeCommandResult(result, "r:stop", { note: { text: "Stopped again.", at: "2026-10-21T22:00:03Z" } });
  assert.equal(replayed.notes.length, 2);
  const dupInterrupt = mergeCommandResult(replayed, "r:interrupt", { interrupts: [{ ...interrupt, at: "2026-10-21T22:00:04Z" }] });
  assert.deepEqual(dupInterrupt.interrupts, [{ ...interrupt, at: "2026-10-21T22:00:04Z" }]);
  assert.equal(commandResultOf([]), undefined);
});

test("Hub instructions to one Agent Instance are recognized; notices people read are not", async () => {
  const { COLLABORATOR_INSTRUCTION_MESSAGE_KIND, isAgentInstruction } = await import("../dist/index.js");
  assert.equal(COLLABORATOR_INSTRUCTION_MESSAGE_KIND, "xmatrix.agent.instruction");
  const notice = { xmatrixSystemNotice: true, xmatrixProvenance: "system_fact" };
  assert.equal(isAgentInstruction({ ...notice, xmatrixSwitchContinuation: { version: 1 } }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixPageCoWrite: { version: 1 } }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixNornEndWake: { version: 1, programId: "m1" } }), true);
  assert.equal(isAgentInstruction({ xmatrixProvenance: "system_fact", xmatrixConnectorReceiptWake: { version: 1, commandMessageId: "m1", receiptId: "system:m1:sentry" } }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixTurnRetry: { version: 1, state: "issued" } }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixCollaboratorGoalSync: true, target: "codex:1", goal: "ship" }), true);
  assert.equal(isAgentInstruction({ xmatrixCollaboratorGoalSync: true, target: "codex:1", goal: null }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixQuiet: true, xmatrixSettingsReady: { cardMessageId: "c1", settings: ["secret:KEY"] } }), true);
  assert.equal(isAgentInstruction({ ...notice, xmatrixSettingsReady: { cardMessageId: "c1", settings: ["secret:KEY"] } }), true);
  // The people-facing retry notice and a caller's look-alike metadata are not instructions.
  assert.equal(isAgentInstruction({ ...notice, xmatrixTurnRetry: { state: "waiting", attempt: 1 } }), false);
  assert.equal(isAgentInstruction({ xmatrixSettingsReady: { cardMessageId: "c1" } }), false);
  assert.equal(isAgentInstruction({ xmatrixPageCoWrite: { version: 1 } }), false);
  assert.equal(isAgentInstruction({ xmatrixNornEndWake: { version: 1 } }), false);
  assert.equal(isAgentInstruction({ xmatrixConnectorReceiptWake: { version: 1 } }), false);
  assert.equal(isAgentInstruction(undefined), false);
});

test("commandResult owns connector receipts (with private owner and fixes) and supports clearing diagnostic notes", async () => {
  const { COMMAND_RESULT_ANNOTATION_NAMESPACE, SYSTEM_ANNOTATION_AUTHOR, commandResultOf, mergeCommandResult } = await import("../dist/index.js");
  const hub = (id, payload) => ({ id, namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, authorUserId: SYSTEM_ANNOTATION_AUTHOR, payload });
  const initial = commandResultOf([
    hub("r:norn-start", { note: { text: "The program was not started:\n\n```text\n1:1 error\n```", code: "norn_start_refused", at: "2026-12-10T08:00:00Z" } }),
    hub("r:conn-1", {
      connectorReceipt: {
        id: "system:m1:gmail",
        appId: "gmail",
        appName: "Gmail",
        body: "App connector command status:\n- Gmail read: completed; ok.",
        at: "2026-12-10T08:00:01Z",
        privateOwnerUserId: "user:owner",
        fixes: [{ providerId: "gmail", actionId: "read", executionId: "exec-1", remedy: { kind: "reconnect" } }],
      },
    }),
  ]);
  assert.equal(initial.notes.length, 1);
  assert.equal(initial.notes[0].code, "norn_start_refused");
  assert.equal(initial.connectorReceipts.length, 1);
  assert.equal(initial.connectorReceipts[0].privateOwnerUserId, "user:owner");
  assert.equal(initial.connectorReceipts[0].fixes.length, 1);

  const cleared = mergeCommandResult(initial, "r:norn-start", {
    note: { text: "", code: "norn_start_refused", cleared: true, at: "2026-12-10T08:00:05Z" },
  });
  assert.equal(cleared.notes[0].cleared, true);
  assert.equal(cleared.notes[0].text, "");
  // Out-of-order older refusal cannot resurrect over a newer clear.
  const stale = mergeCommandResult(cleared, "r:norn-start", {
    note: { text: "old error", code: "norn_start_refused", at: "2026-12-10T08:00:02Z" },
  });
  assert.equal(stale.notes[0].cleared, true);
});

// The real App Store catalog crossed 64 commands. Its tail must remain routable,
// while an oversized descriptor must fail instead of silently dropping commands.
test("connector catalogs retain actions beyond 64 and reject overflow explicitly", () => {
  const ids = Array.from({ length: 80 }, (_, index) => `action_${index}`);
  const target = connectorInteractionTarget("store", ids);
  assert.equal(new MessageInteractionRegistry([target]).resolve("store", "action_79").status, "resolved");
  assert.throws(() => connectorInteractionTarget("store", Array.from({ length: 257 }, (_, index) => `action_${index}`)), /catalog exceeds its limit/u);
});

test("handoff mentions parse trailing and condition-first launch parameters cleanly", () => {
  const trailing = '@claude:2:handoff:@codex machine:"My Laptop" model:gpt-5.4 effort:high fast:on finish';
  const [t] = parseHandoffInstanceMentions(trailing);
  assert.equal(t.sourceAgentName, "claude");
  assert.equal(t.channelInstanceId, 2);
  assert.equal(t.successorName, "codex");
  assert.equal(t.conditionFirst, false);
  assert.equal(trailing.slice(t.start, t.headEnd), "@claude:2:handoff:@codex");
  assert.equal(trailing.slice(t.start, t.end), '@claude:2:handoff:@codex machine:"My Laptop" model:gpt-5.4 effort:high fast:on');
  assert.deepEqual(t.tags, { machine: "My Laptop", model: "gpt-5.4", effort: "high", parameters: '{"fast":"on"}' });
  assert.equal(t.conditions.length, 4);
  assert.equal(t.error, undefined);

  const condFirst = '@claude:2:handoff:@machine:"My Laptop" model:claude-opus-4-6 effort:high continue';
  const [c] = parseHandoffInstanceMentions(condFirst);
  assert.equal(c.successorName, "auto");
  assert.equal(c.conditionFirst, true);
  assert.equal(condFirst.slice(c.successorStart, c.end), '@machine:"My Laptop" model:claude-opus-4-6 effort:high');
  assert.deepEqual(c.tags, { machine: "My Laptop", model: "claude-opus-4-6", effort: "high" });
  assert.equal(hasOperationalAgentInvocation(condFirst), true);

  const plan = parseMessageInteraction(condFirst, ["claude"]);
  assert.equal(plan.refused, "retired_control_syntax");
  assert.equal(plan.retiredControl, "handoff");
  assert.deepEqual(plan.launches, []);
  assert.deepEqual(plan.mentions, []);

  // Conflicting harness is flagged, incomplete condition-first stays prose, and quoted/backticked examples do not execute.
  assert.ok(parseHandoffInstanceMentions("@claude:2:handoff:@codex harness:claude")[0].error);
  assert.deepEqual(parseHandoffInstanceMentions("@claude:2:handoff:@machine:"), []);
  assert.deepEqual(parseHandoffInstanceMentions("`@claude:2:handoff:@machine:Laptop`"), []);

  // Round-trip formatting matches both named and condition-first handoff spellings.
  assert.equal(formatHandoffMention("claude:2", { harness: "codex", machine: "My Laptop", model: "gpt-5.4" }),
    '@claude:2:handoff:@codex machine:"My Laptop" model:gpt-5.4');
  assert.equal(formatHandoffMention("claude:2", { machine: "My Laptop", model: "gpt-5.4" }, true),
    '@claude:2:handoff:@machine:"My Laptop" model:gpt-5.4');
  assert.equal(formatHandoffMention("claude:2", {}), "@claude:2:handoff:@auto");
});

test("evaluateMessageAdmission rejects all retired imperative controls before commit while allowing ordinary/declarative messages", () => {
  for (const [body, expectedKind] of [
    ["@grok:1:stop", "stop"],
    ["@grok:1:kill wrong branch", "stop"],
    ["/stop all", "stop"],
    ["/kill all", "stop"],
    ["@claude:1:reborn", "reborn"],
    ["@claude:1:handoff:@auto", "handoff"],
    ["@claude:1:interrupt", "interrupt"],
    ["@claude:1 /model opus", "model"],
    ["@claude:1 /effort high", "effort"],
    ["@claude:1 /goal ship it", "goal"],
  ]) {
    const verdict = evaluateMessageAdmission(body);
    assert.equal(verdict.allowCommit, false, `must reject before commit: ${body}`);
    assert.equal(verdict.rejectRetiredControl, true, `must flag retired control: ${body}`);
    assert.equal(verdict.retiredControl, expectedKind, `retiredControl for ${body}`);
    assert.ok(verdict.notice);
  }
  for (const allowed of [
    "@antigravity model:gemini-4-neon effort:high fix the bug",
    "Ordinary text mentioning `@grok:1:stop` inside inline code",
    "```collaborators\n@claude:1 model:opus effort:high\n```",
  ]) {
    const verdict = evaluateMessageAdmission(allowed);
    assert.equal(verdict.allowCommit, true, `must allow commit: ${allowed}`);
    assert.equal(verdict.rejectRetiredControl, false, `must not reject: ${allowed}`);
  }
  assert.equal(evaluateMessageAdmission("@grok:1:stop", { isSystemFactNotice: true }).allowCommit, true);
});

test("channel-control-contract.json SSOT stays in lockstep with message-interaction-grammar.json", async () => {
  const grammar = JSON.parse(
    await readFile(new URL("../src/message-interaction-grammar.json", import.meta.url), "utf8"),
  );
  const byId = new Map(grammar.rules.map((r) => [r.id, r]));
  const grammarRetiredIds = grammar.rules.filter((r) => r.retired === true).map((r) => r.id).sort();
  const contractRetiredIds = [...CHANNEL_CONTROL_CONTRACT.retiredChatControlRuleIds].sort();
  assert.deepEqual(
    contractRetiredIds,
    grammarRetiredIds,
    "channel-control-contract.json retiredChatControlRuleIds must match message-interaction-grammar.json retired rules bidirectionally",
  );
  for (const ruleId of CHANNEL_CONTROL_CONTRACT.retiredChatControlRuleIds) {
    const rule = byId.get(ruleId);
    assert.ok(rule, `contract rule ${ruleId} must exist in message-interaction-grammar.json`);
    assert.equal(rule.retired, true, `contract rule ${ruleId} must remain retired: true`);
  }
  assert.ok(CHANNEL_CONTROL_CONTRACT.markedDocControlVerbs.allowed.includes("collaborators"));
  assert.ok(CHANNEL_CONTROL_CONTRACT.markedDocControlVerbs.forbidden.includes("agent"));
});

test("isAutoSummonCandidateBody guards against half-finished drafts and explicit controls", () => {
  // Half-finished / non-prose inputs must not jump the gun.
  for (const skip of [
    "",
    "   ",
    "![image.png](attachment:87971540-8aad-4d4a-8822-5a5fae68a7f6)",
    "![a.png](attachment:1) ![b.png](attachment:2)",
    "我想去掉这个启动器 @",
    "看下 @cl",
    "要不要叫 **@codex**？",
    "**@codex:7**",
    "请（@claude）看下",
    "查下 #",
    "看看 [[",
    "/help",
    "@claude 帮我看一下",
    "@auto model:opus 修一下",
    "```collaborators\n@claude model:opus\n```",
    "```norn run\nask(@Daniel, \"hi\")->wait\n```",
    "@github:list_issues",
    "> Is this a question?\n\n— [Article](https://example.test/article)\n\n",
    "> Is this a question?\n\n— [Article](https://example.test/article)\n\n看下 @",
    "> Is this a question?\n\n— [Article](https://example.test/article)\n\n@claude 帮我看一下",
  ]) {
    assert.equal(isAutoSummonCandidateBody(skip), false, `expected false for: ${skip}`);
  }
  // Settled prose (including prose with screenshots, backticked examples, or discussion heads) is eligible.
  for (const allow of [
    "a",
    "查",
    "> Is this a question?\n\n— [Article](https://example.test/article)\n\n为",
    "帮我看看登录测试为什么在 CI 偶发失败",
    "![image.png](attachment:1) 我想重构这个启动器，让它和声明式召唤语法完全统一",
    "我想优化 `@claude` 的参数补全逻辑",
    "Contact foo@example.com about the release",
    "> Is this a question?\n\n— [Article](https://example.test/article)\n\n帮我比较一下",
    "> Run @codex to inspect\n\n— [Article](https://example.test/article)\n\n这段什么意思",
  ]) {
    assert.equal(isAutoSummonCandidateBody(allow), true, `expected true for: ${allow}`);
  }

  // Adversarial O(n) regressions for #139 (repeated unclosed Markdown images) and `norn ... run`.
  const start = performance.now();
  assert.equal(isAutoSummonCandidateBody("![".repeat(10_000)), true);
  assert.equal(isAutoSummonCandidateBody("![](".repeat(10_000)), true);
  assert.equal(isAutoSummonCandidateBody("norn ".repeat(10_000)), true);
  assert.equal(isAutoSummonCandidateBody("hello\n   /"), false);
  assert.equal(isAutoSummonCandidateBody("hello\n   @foo/"), false);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 500, `expected linear-time auto-summon guard, took ${elapsedMs.toFixed(1)}ms`);
});
