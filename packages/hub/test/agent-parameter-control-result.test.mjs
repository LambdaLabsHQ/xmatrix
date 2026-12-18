import assert from "node:assert/strict";
import { test } from "node:test";

import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { parameterControlNotice } from "../src/runtime-transport/postgres-agent-instance-port.ts";

/**
 * An Instance applies a `/config` or `/fast` control and reports the facts:
 * the parameter, its value now, its choices or the original error. Hub words
 * the notice and posts it as its own fact replying to the control, rather than
 * the Instance posting prose as its speech.
 */
const session = channelInstanceSession();
const result = { type: "agent_parameter_control_result", channelId: "channel", sourceMessageId: "control-1",
  parameter: "fast", action: "toggle", current: "on", choices: ["on", "off"] };

test("Hub records the control's outcome in place on its source block with zero appended messages", async () => {
  const { port, commands } = recordingAgentInstancePort();
  await port.execute(session, result);
  assert.deepEqual(commands.map((command) => command.family), ["record-command-result"]);
  const [recorded] = commands;
  assert.equal(recorded.input.channelId, "channel");
  assert.equal(recorded.input.messageId, "control-1");
  assert.equal(recorded.input.key, "parameter-control:instance-1");
  assert.deepEqual(recorded.input.entry, {
    note: {
      text: "Set `fast` to `on` for codex:2.",
      code: "parameter_control",
    },
  });
  const again = recordingAgentInstancePort();
  await again.port.execute(session, result);
  assert.equal(again.commands[0].input.key, recorded.input.key, "a resent result overwrites the same annotation key");
});

test("a query, a provider note and a refusal read from the facts, with the original error", () => {
  assert.equal(parameterControlNotice("codex:2", { parameter: "fast", action: "query", current: "off",
    choices: ["on", "off"], notice: "cooldown" }), "codex:2 `fast`: `off` (cooldown). Choices: on, off.");
  assert.equal(parameterControlNotice("codex:2", { parameter: "speed", action: "select",
    error: "Harness parameter 'speed' does not support 'warp'" }),
    "Could not change `speed` for codex:2: Harness parameter 'speed' does not support 'warp'");
  assert.equal(parameterControlNotice("codex:2", { action: "query", error: "Use /config <parameter> [value]" }),
    "Could not read a parameter for codex:2: Use /config <parameter> [value]");
  assert.doesNotMatch(parameterControlNotice("@auto", { action: "select", error: "ask @auto" }), /[@＠]/u);
});

test("a result for another channel is refused", async () => {
  const { port } = recordingAgentInstancePort();
  await assert.rejects(port.execute(session, { ...result, channelId: "elsewhere" }));
});

test("a pending selection never announces the previous observed value as applied", async () => {
  const { port, commands } = recordingAgentInstancePort();
  await port.execute(session, { ...result, action: "select", current: "off", pending: "on" });
  assert.equal(commands[0].input.entry.note.text,
    "Selected `fast` to `on` for codex:2; awaiting provider confirmation (current: `off`).");
  assert.equal(parameterControlNotice("codex:2", { ...result, action: "query", current: undefined, pending: "on" }),
    "codex:2 `fast`: `not reported`. Pending selection: `on`. Choices: on, off.");
  assert.equal(parameterControlNotice("codex:2", { ...result, current: undefined }),
    "The provider has not reported `fast` for codex:2.");
});
