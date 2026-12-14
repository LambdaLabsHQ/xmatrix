import test from "node:test";
import assert from "node:assert/strict";
import { CHANNEL_ACTIVITY_MESSAGE_KIND } from "@xmatrix/protocol";
import { selectAgentRunWorkBlockId } from "../src/channel-messages.ts";

test("selectAgentRunWorkBlockId picks newest non-recalled prose block for the instance and skips activities, connector traces, and standalone commands", () => {
  const messages = [
    {
      messageId: "m-other-agent",
      from: { kind: "agent", instanceId: "ch-1:2" },
      body: "Another agent's work block",
    },
    {
      messageId: "m-prose-old",
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "Initial diagnosis",
    },
    {
      messageId: "m-prose-current",
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "**iOS 1.0.7** submitted for review",
    },
    {
      messageId: "m-activity",
      messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "Opened pull request #536",
    },
    {
      messageId: "m-read-call",
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "@appstoreconnect:status:com.madebyrobot.nomadcafe",
      messageResidual: { appMetadata: { xmatrixConnectorResultVisibility: "public" } },
    },
    {
      messageId: "m-write-call",
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "@appstoreconnect:submit:com.madebyrobot.nomadcafe 1.0.7",
    },
    {
      messageId: "m-recalled",
      from: { kind: "agent", instanceId: "ch-1:1" },
      body: "Deleted draft",
      recalledAt: "2026-12-11T15:17:00.000Z",
    },
  ];

  assert.equal(selectAgentRunWorkBlockId(messages, "ch-1:1"), "m-prose-current");
  assert.equal(selectAgentRunWorkBlockId(messages, "ch-1:2"), "m-other-agent");
  assert.equal(selectAgentRunWorkBlockId(messages, "ch-1:99"), undefined);
});
