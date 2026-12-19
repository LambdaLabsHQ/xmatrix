import assert from "node:assert/strict";
import { test } from "node:test";

import { PostgresAgentInboxRepository } from "@xmatrix/db";
import { QUESTIONNAIRE_ANSWER_KIND, extractAgentInboxWakeSpec, isNonDocumentRuntimeRecord } from "@xmatrix/protocol";
import { deliverAgentInboxWake, mirrorAgentInboxWake } from "../src/agent-inbox.ts";
import { isVisibleDocumentChunk, projectChannelDocumentWindow } from "../src/channel-document-adapter.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";

test("extractAgentInboxWakeSpec and mirrorAgentInboxWake persist every runtime wake family into data.agent_inbox and ignore Document Blocks", async () => {
  const enqueued = [];
  const deps = {
    enqueue: async (entry) => {
      enqueued.push(entry);
      return { inserted: true };
    },
  };
  const notice = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  const cases = [
    {
      messageId: "switch-1",
      body: "resume after switch",
      residual: { appMetadata: { ...notice, sourceMessageId: "ctrl-1", xmatrixSwitchContinuation: { version: 1, instanceId: "ins-1", requestIds: ["r1"] } } },
      expected: { wakeKind: "switch-continuation", targetInstanceId: "ins-1", sourceBlockId: "ctrl-1" },
    },
    {
      messageId: "retry-1",
      body: "retry turn",
      residual: { replyToMessageId: "src-1", appMetadata: { ...notice, xmatrixTurnRetry: { version: 1, state: "issued", instanceId: "ins-2" } } },
      expected: { wakeKind: "capacity-retry", targetInstanceId: "ins-2", sourceBlockId: "src-1" },
    },
    {
      messageId: "settings-ready:card-1",
      body: "settings in",
      residual: { replyToMessageId: "card-1", appMetadata: { ...notice, xmatrixQuiet: true, xmatrixConnectorRequesterInstanceId: "ins-3", xmatrixSettingsReady: { cardMessageId: "card-1", settings: ["secret:KEY"] } } },
      expected: { wakeKind: "settings-ready", targetInstanceId: "ins-3", sourceBlockId: "card-1" },
    },
    {
      messageId: "collab-goal:1",
      body: "@codex:1 /goal ship",
      residual: { appMetadata: { xmatrixQuiet: true, xmatrixCollaboratorGoalSync: true, target: "codex:1", goal: "ship" } },
      expected: { wakeKind: "collaborator-goal-sync", targetInstanceId: "codex:1", sourceBlockId: null },
    },
    {
      messageId: "receipt-wake:1",
      body: "connector done",
      residual: { replyToMessageId: "cmd-1", appMetadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "ins-4", xmatrixConnectorReceiptWake: { version: 1, commandMessageId: "cmd-1", receiptId: "r-1" } } },
      expected: { wakeKind: "connector-receipt-wake", targetInstanceId: "ins-4", sourceBlockId: "cmd-1" },
    },
    {
      messageId: "norn-harness-answer:rq-1",
      body: "allow",
      residual: { replyToMessageId: "card-1", appMetadata: { kind: QUESTIONNAIRE_ANSWER_KIND, questionnaireMessageId: "card-1", xmatrixQuestionnaireInstanceId: "ins-5", requestKey: "rq-1", answers: { q1: ["allow"] } } },
      expected: { wakeKind: "questionnaire-answer", targetInstanceId: "ins-5", sourceBlockId: "card-1" },
    },
  ];
  for (const item of cases) {
    assert.deepEqual(
      extractAgentInboxWakeSpec({ metadata: item.residual.appMetadata, replyToMessageId: item.residual.replyToMessageId }),
      item.expected,
    );
    const mirrored = await mirrorAgentInboxWake({}, { spaceId: "sp-1", channelId: "ch-1", command: item }, deps);
    assert.equal(mirrored, true);
  }
  assert.equal(enqueued.length, cases.length);
  assert.equal(
    await mirrorAgentInboxWake({}, { spaceId: "sp-1", channelId: "ch-1", command: { messageId: "doc-1", body: "Hello world" } }, deps),
    false,
  );
});

test("PostgresAgentInboxRepository bounds fields and issues enqueue/list/acknowledge queries in transactions", async () => {
  const calls = [];
  const repo = new PostgresAgentInboxRepository({
    async transaction(_meta, fn) {
      return fn({
        async query(q) {
          calls.push(q);
          if (q.name === "agent_inbox_enqueue_v1") return [{ inbox_id: q.values[2] }];
          if (q.name === "agent_inbox_list_pending_v1") {
            return [{
              space_id: "sp-1",
              channel_id: "ch-1",
              inbox_id: "wake-1",
              target_instance_id: "ins-1",
              wake_kind: "settings-ready",
              source_block_id: "card-1",
              body: "ready",
              payload_json: { ok: true },
              created_at: "2026-12-18T20:00:00.000Z",
              acknowledged_at: null,
            }];
          }
          if (q.name === "agent_inbox_acknowledge_v1") return [{ inbox_id: q.values[2] }];
          return [];
        },
      });
    },
  });
  const enq = await repo.enqueue({
    requestId: "req-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    inboxId: "wake-1",
    targetInstanceId: "ins-1",
    wakeKind: "settings-ready",
    sourceBlockId: "card-1",
    body: "ready",
    payload: { ok: true },
  });
  assert.equal(enq.inserted, true);
  const pending = await repo.listPendingForInstance({
    requestId: "req-2",
    spaceId: "sp-1",
    channelId: "ch-1",
    instanceId: "ins-1",
  });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].wakeKind, "settings-ready");
  const acked = await repo.acknowledge({
    requestId: "req-3",
    spaceId: "sp-1",
    channelId: "ch-1",
    inboxId: "wake-1",
  });
  assert.equal(acked, true);
  assert.deepEqual(calls.map((c) => c.name), [
    "agent_inbox_enqueue_v1",
    "agent_inbox_list_pending_v1",
    "agent_inbox_acknowledge_v1",
  ]);
});

test("blockless document projection and HumanRuntimeTransport live delivery reject every non-document runtime record", async () => {
  const runtimeRecords = [
    { messageId: "norn-ask:1", body: "ask source", metadata: {} },
    { messageId: "norn-end:norn-ask:1", body: "The program finished: Answered(Yes)", metadata: {} },
    { messageId: "settings-ready:c1", body: "settings in", metadata: { xmatrixSystemNotice: true, xmatrixQuiet: true, xmatrixSettingsReady: { cardMessageId: "c1" } } },
    { messageId: "collab-goal:1", body: "@codex:1 /goal ship", metadata: { xmatrixCollaboratorGoalSync: true } },
    { messageId: "norn-harness-answer:rq-1", body: "allow", metadata: { kind: QUESTIONNAIRE_ANSWER_KIND, questionnaireMessageId: "card-1", xmatrixQuestionnaireInstanceId: "ins-5", requestKey: "rq-1", answers: { q1: ["allow"] } } },
    { messageId: "questionnaire-withdrawn:q1", body: "withdrew this question", metadata: { xmatrixSystemNotice: true, xmatrixQuestionnaireState: { messageId: "q1", state: "cancelled" } } },
  ];
  for (const record of runtimeRecords) {
    assert.equal(isNonDocumentRuntimeRecord(record), true, record.messageId);
    assert.equal(isVisibleDocumentChunk(record), false, `document view must exclude ${record.messageId}`);
  }
  const projected = projectChannelDocumentWindow("ch-1", [
    { messageId: "b-1", sequence: 1, position: "a0", body: "First paragraph." },
    ...runtimeRecords.map((r, idx) => ({ ...r, sequence: idx + 2, position: `a${idx + 1}` })),
    { messageId: "b-2", sequence: 10, position: "a9", body: "Second paragraph." },
  ], false);
  assert.deepEqual(projected.chunks.map((c) => c.chunkId), ["b-1", "b-2"]);

  const sent = [];
  const ws = {
    readyState: 1,
    send: (raw) => sent.push(JSON.parse(String(raw))),
    close: () => {},
  };
  const port = new HumanRuntimeTransport({
    authenticate: async (msg) => ({
      user: { id: "u1", name: "Daniel", email: "u1@test" },
      connected: {
        type: "human_connected",
        requestId: msg.requestId,
        user: { id: "u1", name: "Daniel", email: "u1@test" },
        spaces: [],
      },
    }),
    focusChannel: async () => undefined,
    disconnected: async () => {},
  });
  port.accept(ws);
  await port.handleFrame(ws, JSON.stringify({
    type: "human_connect",
    token: "t",
    requestId: "r-1",
    device: { client: "desktop", platform: "macos", version: "5.0.2", protocolVersion: 2 },
  }));
  sent.length = 0;

  for (const record of runtimeRecords) {
    assert.deepEqual(
      port.deliverChannelMessage({
        channelId: "ch-1",
        messageId: record.messageId,
        sequence: 5,
        body: record.body,
        sentAt: "2026-12-18T20:00:00.000Z",
        from: { identityId: "user:u1", kind: "user", label: "xMatrix", userId: "u1", email: "u1@test" },
        metadata: record.metadata,
        recipientUserIds: ["u1"],
      }),
      { matched: 0, delivered: 0 },
    );
  }
  assert.equal(sent.length, 0);

  assert.deepEqual(
    port.deliverChannelMessage({
      channelId: "ch-1",
      messageId: "b-1",
      sequence: 6,
      body: "Visible Document Block",
      sentAt: "2026-12-18T20:00:01.000Z",
      from: { identityId: "user:u1", kind: "user", label: "Daniel", userId: "u1", email: "u1@test" },
      recipientUserIds: ["u1"],
    }),
    { matched: 1, delivered: 1 },
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "channel_message_received");
  await port.handleClose(ws);
});

test("deliverAgentInboxWake posts one typed wake frame to Runtime cells without touching data.messages", async () => {
  const calls = [];
  const wake = {
    type: "agent_inbox_wake",
    channelId: "ch-1",
    inboxId: "questionnaire-answer:card-1",
    wakeKind: "questionnaire-answer",
    sourceBlockId: "card-1",
    payload: {
      kind: QUESTIONNAIRE_ANSWER_KIND,
      questionnaireMessageId: "card-1",
      requestKey: "rq-1",
      answers: { q1: ["allow"] },
    },
  };
  const delivered = await deliverAgentInboxWake({}, {
    channelId: "ch-1",
    instanceId: "ins-1",
    wake,
  }, {
    cells: [{
      async fetch(request) {
        calls.push({ url: request.url, body: await request.json() });
        return Response.json({ delivered: true, unsupported: false });
      },
    }],
  });
  assert.deepEqual(delivered, { delivered: true, unsupported: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://relay-runtime.internal/internal/product-agent/agent-inbox-wake");
  assert.deepEqual(calls[0].body, { channelId: "ch-1", instanceId: "ins-1", wake });

  const unsupported = await deliverAgentInboxWake({}, {
    channelId: "ch-1",
    instanceId: "ins-1",
    wake,
  }, {
    cells: [{
      async fetch() { return Response.json({ delivered: false, unsupported: true }); },
    }],
  });
  assert.deepEqual(unsupported, { delivered: false, unsupported: true });
});
