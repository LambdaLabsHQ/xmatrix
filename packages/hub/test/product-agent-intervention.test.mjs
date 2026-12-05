import assert from "node:assert/strict";
import { test } from "node:test";

import { parseProductAgentStopCommand } from "../src/product-agent-intervention.ts";

test("historical stop syntax parser retains exact channel address for context classification", () => {
  assert.deepEqual(parseProductAgentStopCommand("@codex:12:stop"), {
    target: "codex:12",
    all: false,
  });
  assert.deepEqual(parseProductAgentStopCommand("@xMatrix:stop"), {
    target: "xMatrix",
    all: false,
  });
  assert.deepEqual(parseProductAgentStopCommand("/kill @codex:2 investigate"), {
    target: "codex:2",
    all: false,
    reason: "investigate",
  });
  assert.deepEqual(parseProductAgentStopCommand("/kill all"), {
    target: "all",
    all: true,
  });
  assert.equal(parseProductAgentStopCommand("please stop codex"), undefined);
});
