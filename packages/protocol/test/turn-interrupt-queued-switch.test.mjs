import assert from "node:assert/strict";
import test from "node:test";

import {
  mergeAgentInstancePresentation,
  normalizeAgentInstanceDurablePresentation,
  parseAgentInterruptCommand,
  parseAgentInterruptInvocation,
  parseMessageInteraction,
} from "../dist/index.js";

test("parseAgentInterruptCommand parses :interrupt, /interrupt, and xmatrix interrupt without matching code", () => {
  assert.deepEqual(parseAgentInterruptCommand("@claude:1:interrupt wrong branch"), {
    target: "claude:1",
    all: false,
    reason: "wrong branch",
  });
  assert.deepEqual(parseAgentInterruptCommand("/interrupt claude:2"), {
    target: "claude:2",
    all: false,
  });
  assert.deepEqual(parseAgentInterruptCommand("/interrupt all"), {
    target: "all",
    all: true,
  });
  assert.deepEqual(parseAgentInterruptCommand("xmatrix interrupt codex:1 pause now"), {
    target: "codex:1",
    all: false,
    reason: "pause now",
  });
  assert.equal(parseAgentInterruptCommand("`@claude:1:interrupt`"), undefined);
  assert.equal(parseAgentInterruptCommand("> /interrupt claude:1"), undefined);

  const invocation = parseAgentInterruptInvocation("@claude:1:interrupt stop this turn");
  assert.equal(invocation?.text, "@claude:1:interrupt");
  assert.equal(invocation?.reason, "stop this turn");
});

test("parseMessageInteraction refuses imperative interrupt syntax without waking mentions or launches", () => {
  const plan = parseMessageInteraction("@claude:1:interrupt");
  assert.equal(plan.refused, "retired_control_syntax");
  assert.equal(plan.retiredControl, "interrupt");
  assert.equal(plan.stop, undefined);
  assert.equal(plan.interrupt, undefined);
  assert.deepEqual(plan.mentions, []);
  assert.deepEqual(plan.launches, []);
});

test("pendingModel and pendingEffort survive presentation merge and clear on null", () => {
  const queued = mergeAgentInstancePresentation(
    { model: "claude-sonnet-4-6", effort: "medium" },
    { type: "presence_update", status: "busy", pendingModel: "claude-opus-4-6", pendingEffort: "high" },
  );
  assert.equal(queued?.model, "claude-sonnet-4-6");
  assert.equal(queued?.pendingModel, "claude-opus-4-6");
  assert.equal(queued?.pendingEffort, "high");

  const durable = normalizeAgentInstanceDurablePresentation(queued);
  assert.equal(durable.pendingModel, "claude-opus-4-6");
  assert.equal(durable.pendingEffort, "high");

  const cleared = mergeAgentInstancePresentation(queued, {
    type: "presence_update",
    status: "idle",
    model: "claude-opus-4-6",
    effort: "high",
    pendingModel: null,
    pendingEffort: null,
  });
  assert.equal(cleared?.model, "claude-opus-4-6");
  assert.equal(cleared?.pendingModel, undefined);
  assert.equal(cleared?.pendingEffort, undefined);
});
