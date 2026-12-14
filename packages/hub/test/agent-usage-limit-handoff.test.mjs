import assert from "node:assert/strict";
import { test } from "node:test";

import { recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";
import { usageLimitHandoffTarget } from "../src/runtime-transport/agent-usage-limit-handoff.ts";
import { MessageAuthorityError } from "@xmatrix/db";
import { messageCall } from "../src/runtime-transport/runtime-messages.ts";
import { RuntimeAuthorityOperationError } from "../src/runtime-transport/runtime-operation-failure.ts";

/**
 * An Instance whose provider account is used up reports `usage_limited`; the
 * Hub posts the turn-failure notice, holds the Instance's quota pool until the
 * reset, and posts `@<name>:<n>:handoff:@auto`. Moving the work is that
 * ordinary handoff's job, exactly as if somebody had typed it.
 */

function harness(hold = async () => ({ quotaPoolId: "pool", limitedUntil: "2026-10-01T13:00:00.000Z", usedUp: "account" }),
  holdsNornRequest = async () => false) {
  const { port, commands } = recordingAgentInstancePort({
    respond: (family, input) => family === "registration-usage-limit-hold" ? hold(input) : { sequence: 7 },
    offerUsageLimitRetry: async () => undefined,
    holdsNornRequest,
  });
  const session = {
    principal: {
      ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "agent-1", agentName: "claude",
      runId: "run-1", executionKey: "execution-1",
    },
    run: { instanceId: "instance-1", channelId: "channel", channelInstanceId: "3" },
    presentation: { model: "claude-opus-5-5", models: [
      { id: "default", model: "claude-opus-5-5", displayName: "Opus 5.5", quotaScopes: ["Opus"] }] },
  };
  return { commands, port, session };
}

const limited = {
  type: "agent_lifecycle", channelId: "channel", layer: "application", status: "failed",
  reason: "usage_limited", detail: "You've hit your limit · resets 1pm", resetsAt: "2026-10-01T13:00:00Z",
};

test("a usage-limited turn holds its pool before its notice wakes anyone, then declaratively reconciles handoff to @auto (zero chat commands)", async () => {
  const { commands, port, session } = harness();
  await port.execute(session, limited);
  assert.deepEqual(commands.map(command => command.family),
    ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"]);
  // The notice wakes the Channel's resting Instances: those of this used-up
  // registration must already read it held, or they wake into the same limit.
  const [hold, notice, handoff] = commands;
  assert.equal(notice.input.residual.appMetadata.xmatrixTurnFailure, true);
  assert.deepEqual(notice.input.residual.appMetadata.xmatrixFailureEvidence.usageLimit,
    { resetsAt: "2026-10-01T13:00:00Z" });
  assert.match(notice.input.body, /hit your limit/);
  assert.deepEqual(hold.input, { commandId: hold.input.commandId, actorUserId: "owner", channelId: "channel",
    sourceInstanceId: "instance-1", resetsAt: "2026-10-01T13:00:00Z" });
  // Declarative reconcile handoff — never posts an imperative `@claude:3:handoff:@auto` chat message.
  assert.equal(handoff.input.channelId, "channel");
  assert.equal(handoff.input.actorUserId, "owner");
  assert.equal(handoff.input.target, "claude:3");
  assert.equal(handoff.input.ordinal, 3);
  assert.equal(handoff.input.instanceId, "instance-1");
  assert.equal(handoff.input.sourceMessageId, notice.input.messageId);
  assert.match(handoff.input.requestId, /^usage-limit-handoff:/u);
});

test("a Run that holds a Norn program's request is handed on by the program, not by a handoff besides", async () => {
  const { commands, port, session } = harness(undefined, async ({ principal }) => principal.runId === "run-1");
  await port.execute(session, limited);
  // The pool is held and the failure told; the program sees the turn broke off and hands its request on once.
  assert.deepEqual(commands.map(command => command.family), ["registration-usage-limit-hold", "append-message"]);
  assert.equal(commands[1].input.residual.appMetadata.xmatrixTurnFailure, true);
});

test("Cursor ACP -32603 [resource_exhausted] holds the quota pool as usage_limited so Norn @auto retry avoids the exhausted registration", async () => {
  const { commands, port, session } = harness(undefined, async ({ principal }) => principal.runId === "run-1");
  session.principal.agentName = "cursor";
  await port.execute(session, {
    type: "agent_lifecycle",
    channelId: "channel",
    layer: "application",
    status: "failed",
    reason: "turn_failed",
    detail: "Cursor ACP turn failed: Internal error | code=-32603 | [resource_exhausted] Error",
  });
  assert.deepEqual(commands.map(command => command.family), ["registration-usage-limit-hold", "append-message"]);
  assert.equal(Object.hasOwn(commands[0].input, "billingRefusal"), false);
  assert.deepEqual(commands[1].input.residual.appMetadata.xmatrixFailureEvidence.usageLimit, {});
  assert.deepEqual(commands[1].input.residual.appMetadata.xmatrixFailureEvidence.codes, ["-32603", "resource_exhausted"]);
});

test("a replayed usage-limit signal resolves to the same hold and handoff request id", async () => {
  const first = harness();
  await first.port.execute(first.session, limited);
  const second = harness();
  await second.port.execute(second.session, limited);
  assert.deepEqual(second.commands.map(command => command.input.commandId ?? command.input.requestId ?? command.input.payload?.commandId),
    first.commands.map(command => command.input.commandId ?? command.input.requestId ?? command.input.payload?.commandId));
  assert.equal(second.commands[2].input.requestId, first.commands[2].input.requestId);
});

test("a turn that used up one model's quota carries its reading to the hold and waits for a retry, never a handoff", async () => {
  const { commands, port, session } = harness(async () => ({ quotaPoolId: "pool", limitedUntil: "2026-11-19T18:00:00.000Z",
    usedUp: "scope", scope: "Fable" }));
  const usage = { quotaSource: "provider_api", quotaObservedAt: "2026-11-15T12:00:00Z",
    quotaUsages: [{ label: "1w", percent: 55, resetAt: "2026-11-19T17:59:59Z" }],
    scopedQuotaUsages: [{ label: "1w", percent: 100, resetAt: "2026-11-19T17:59:59Z", scope: "Fable" }] };
  await port.execute(session, { ...limited, resetsAt: "2026-11-19T18:00:00Z", quotaScope: "Fable", usage });
  assert.deepEqual(commands.map(command => command.family),
    ["registration-usage-limit-hold", "append-message", "offer-usage-limit-retry"]);
  const [hold, notice, retry] = commands;
  assert.deepEqual(hold.input, { commandId: hold.input.commandId, actorUserId: "owner", channelId: "channel",
    sourceInstanceId: "instance-1", resetsAt: "2026-11-19T18:00:00Z", quotaScope: "Fable", usage });
  // The retry waits on the model the turn ran, by the scope that ran out.
  assert.deepEqual(retry.input, { channelId: "channel", actorUserId: "owner", sourceMessageId: notice.input.messageId,
    sourceMention: "@claude:3", sourceRunId: "run-1", sourceInstanceId: "instance-1",
    model: { model: "claude-opus-5-5", quotaScopes: ["Fable"] } });
});

test("a usage limit no window explains holds the pool and waits for a retry on the model's own scopes", async () => {
  const { commands, port, session } = harness(async () => ({ quotaPoolId: "pool", limitedUntil: "2026-10-01T13:00:00.000Z",
    usedUp: "unresolved" }));
  await port.execute(session, { ...limited, quotaScope: "unresolved", quotaScopeReason: "usage_read_failed" });
  assert.deepEqual(commands.map(command => command.family),
    ["registration-usage-limit-hold", "append-message", "offer-usage-limit-retry"]);
  assert.equal(commands[0].input.quotaScope, "unresolved");
  assert.equal(commands[0].input.quotaScopeReason, "usage_read_failed");
  assert.deepEqual(commands[2].input.model, { model: "claude-opus-5-5", quotaScopes: ["Opus"] });
});

test("an ordinary turn failure never starts a handoff", async () => {
  const { commands, port, session } = harness();
  await port.execute(session, { ...limited, reason: "turn_failed", detail: "stream disconnected" });
  assert.deepEqual(commands.map(command => command.family), ["append-message"]);
  assert.equal(commands[0].input.residual.appMetadata.xmatrixFailureEvidence.usageLimit, undefined);
});

test("a refused hold still hands the work off", async () => {
  const { commands, port, session } = harness(async () => {
    throw new RuntimeAuthorityOperationError("registration-usage-limit-hold", 409, { code: "forbidden" });
  });
  await port.execute(session, limited);
  assert.equal(commands.at(-1).family, "reconcile-usage-limit-handoff");
  assert.equal(commands.at(-1).input.target, "claude:3");
});

/** The real append failure path: the message authority's refusal, classified by messageCall. */
function appendRefusedWith(code) {
  const { session } = harness();
  const { commands, port } = recordingAgentInstancePort({
    respond: (family) => family === "append-message"
      ? messageCall("append-message", async () => { throw new MessageAuthorityError(code, 409, "refused"); })
      : { sequence: 7 },
  });
  return { commands, port, session };
}

test("a replayed failure whose notice is committed is not an error and still completes its handoff (XMATRIX-HUB-66, XMATRIX-HUB-67)", async () => {
  for (const code of ["idempotency_conflict", "message_exists"]) {
    const { commands, port, session } = appendRefusedWith(code);
    const logged = await capturingConsole(() => port.execute(session, limited));
    assert.deepEqual(logged.error, [], code);
    assert.ok(logged.warn.every(([message, detail]) => message === "xMatrix runtime authority rejection" && detail.status === 409), code);
    // Hub may have stopped after the notice committed: the replay resumes the
    // hold and handoff, whose own ids make a repeat change nothing.
    assert.deepEqual(commands.map(command => command.family),
      ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"], code);
    assert.equal(commands[2].input.target, "claude:3", code);
  }
});

test("each failure has its own notice: a named failure by its id, an unnamed one by its whole error", async () => {
  const messageIds = async (...signals) => {
    const { commands, port, session } = harness();
    for (const signal of signals) await port.execute(session, signal);
    return commands.filter(command => command.family === "append-message").map(command => command.input.messageId);
  };
  const failure = { ...limited, reason: "turn_failed", detail: "stream disconnected" };
  const prefix = "x".repeat(200);
  const [first, second] = await messageIds({ ...failure, detail: `${prefix} first` }, { ...failure, detail: `${prefix} second` });
  assert.notEqual(first, second, "two errors that open the same way are two notices");
  const [named, replayed] = await messageIds({ ...failure, requestId: "failure-1" }, { ...failure, requestId: "failure-1", detail: "other" });
  assert.equal(named, replayed, "a resent failure keeps its notice");
  const [again] = await messageIds({ ...failure, requestId: "failure-2" });
  assert.notEqual(named, again);
});

test("Hub reads a usage limit from the original error even when the host said only turn_failed", async () => {
  const { commands, port, session } = harness();
  await port.execute(session, { ...limited, reason: "turn_failed", resetsAt: undefined });
  assert.deepEqual(commands.map(command => command.family), ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"]);
  assert.deepEqual(commands[1].input.residual.appMetadata.xmatrixFailureEvidence.usageLimit, {});
});

test("Claude's session-limit error reaches the card without inventing an HTTP status or reset date", async () => {
  const { commands, port, session } = harness();
  await port.execute(session, { ...limited, reason: "turn_failed", resetsAt: undefined,
    detail: "You've hit your session limit · resets 2:50am (UTC)" });
  const notice = commands[1].input;
  assert.deepEqual(notice.residual.appMetadata.xmatrixFailureEvidence.usageLimit, {});
  assert.deepEqual(notice.residual.appMetadata.xmatrixFailureEvidence.httpStatuses, []);
  assert.match(notice.body, /resets 2:50am \(UTC\)/u);
  assert.deepEqual(commands.map(command => command.family), ["registration-usage-limit-hold", "append-message", "reconcile-usage-limit-handoff"]);
});

test("any other refused turn-failure notice is still reported as an error", async () => {
  const { commands, port, session } = appendRefusedWith("message_sender_unavailable");
  const logged = await capturingConsole(() => port.execute(session, limited));
  assert.deepEqual(logged.error.map(([message]) => message),
    ["xMatrix runtime authority rejection", "Agent turn-failure notice could not be committed"]);
  assert.deepEqual(logged.warn, []);
  // The client sees the folded code; the log names the authority's own (XMATRIX-HUB-7B).
  assert.equal(logged.error[0][1].code, "runtime.authority_rejected");
  assert.equal(logged.error[0][1].authorityCode, "message_sender_unavailable");
  // The account is used up whether or not its notice posts; nothing is handed off without it.
  assert.deepEqual(commands.map(command => command.family), ["registration-usage-limit-hold", "append-message"]);
});

test("only an addressable Instance gets a handoff target", () => {
  assert.deepEqual(usageLimitHandoffTarget(" claude ", "3"), { target: "claude:3", ordinal: 3 });
  assert.equal(usageLimitHandoffTarget("claude", undefined), undefined);
  assert.equal(usageLimitHandoffTarget("  ", "3"), undefined);
});

test("account billing refusals flag billingRefusal on the hold; scoped payment refusals carry the model's quota scope", async () => {
  // DeepSeek / Anthropic prepaid balance refusals hold the whole account even when the model has quotaScopes.
  for (const detail of [
    "DeepSeek Harness ACP turn failed: Internal error: turn failed: Insufficient Balance",
    "Your credit balance is too low to access the Anthropic API.",
  ]) {
    const { commands, port, session } = harness();
    await port.execute(session, { ...limited, resetsAt: undefined, detail });
    const hold = commands.find(command => command.family === "registration-usage-limit-hold");
    assert.equal(hold.input.billingRefusal, true, detail);
    assert.equal(Object.hasOwn(hold.input, "scopedBillingRefusal"), false, detail);
    assert.equal(Object.hasOwn(hold.input, "quotaScope"), false, detail);
  }
  // Cursor's payment-method refusal on an API model scopes the hold to `API` and offers a model-scoped retry.
  {
    const { commands, port, session } = harness(async () => ({ quotaPoolId: "pool", limitedUntil: "2027-11-20T00:00:00.000Z",
      usedUp: "scope", scope: "API" }));
    session.principal.agentName = "cursor";
    session.presentation = { model: "gemini-4-neon", models: [
      { id: "default", model: "default", displayName: "Auto", isDefault: true, quotaScopes: ["Auto"] },
      { id: "gemini-4-neon", model: "gemini-4-neon", displayName: "Gemini 4 Neon", quotaScopes: ["API"] },
    ] };
    await port.execute(session, { ...limited, resetsAt: undefined,
      detail: "Cursor refused the turn for its account: Add a payment method to continue" });
    assert.deepEqual(commands.map(command => command.family),
      ["registration-usage-limit-hold", "append-message", "offer-usage-limit-retry"]);
    assert.equal(commands[0].input.billingRefusal, true);
    assert.equal(commands[0].input.scopedBillingRefusal, true);
    assert.equal(commands[0].input.quotaScope, "API");
    assert.deepEqual(commands[2].input.model, { model: "gemini-4-neon", quotaScopes: ["API"] });
  }
  const { commands, port, session } = harness();
  await port.execute(session, limited);
  const hold = commands.find(command => command.family === "registration-usage-limit-hold");
  assert.equal(Object.hasOwn(hold.input, "billingRefusal"), false);
});

test("a signed-out turn failure records turnSignedOutAt via recordSignedOutTurn", async () => {
  let recorded = 0;
  const { session } = harness();
  const { port } = recordingAgentInstancePort({
    respond: () => ({ sequence: 7 }),
    recordSignedOutTurn: async () => { recorded += 1; },
  });
  await port.execute(session, { ...limited, reason: "harness_signed_out", detail: "Antigravity is signed out" });
  assert.equal(recorded, 1);
});
