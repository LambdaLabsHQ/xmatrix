import assert from "node:assert/strict";
import { test } from "node:test";

import { recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

/**
 * A runtime reports facts about its own work with `channel_activity`; the Hub
 * writes the activity entry itself (docs/design/conversation-activity.md §3.2),
 * and neither send path lets a caller supply metadata only the Hub may write.
 */

function harness(options = {}) {
  const { port, commands } = recordingAgentInstancePort({ respond: () => ({ sequence: 7 }), ...options });
  const session = {
    principal: {
      ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "agent-1",
      runId: "run-1", executionKey: "execution-1",
    },
    run: { instanceId: "instance-1", channelId: "channel" },
    presentation: { model: "claude-opus-5-5" },
  };
  return { commands, port, session };
}

test("a pull request report becomes a Hub-written activity entry under the Run's proof", async () => {
  const { commands, port, session } = harness();
  const reply = await port.execute(session, {
    type: "channel_activity", requestId: "r-1", channelId: "channel",
    activity: { kind: "pull_request", url: "https://github.com/a/b/pull/1" },
  });
  assert.equal(reply.type, "channel_message_dispatched");
  assert.equal(reply.messageId, "activity:r-1");
  const [{ family, input }] = commands;
  assert.equal(family, "append-message");
  assert.equal(input.messageKind, "xmatrix.activity");
  assert.deepEqual(input.principal, { kind: "agent", id: "agent-1" });
  assert.deepEqual(input.agentRunProof,
    { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" });
  assert.equal(input.residual.appMetadata.xmatrixProvenance, "activity");
  assert.equal(input.residual.appMetadata.xmatrixActivity.kind, "pull_request");
});

test("a runtime that still reports its plan is refused as ordinary, and nothing is written", async () => {
  const { commands, port, session } = harness();
  await assert.rejects(port.execute(session, {
    type: "channel_activity", requestId: "r-2", channelId: "channel",
    activity: { kind: "plan", completed: ["Run the e2e regression"], steps: [] },
  }), (error) => error.failure?.code === "channel_activity_retired" && error.ordinary === true);
  assert.equal(commands.length, 0);
});

test("an opened pull request subscribes the conversation it was opened in, as the Run's owner", async () => {
  const opened = [];
  const { commands, port, session } = harness({ pullRequestOpened: async (input) => { opened.push(input); } });
  await port.execute(session, {
    type: "channel_activity", requestId: "r-3", channelId: "channel",
    activity: { kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/189" },
  });
  assert.equal(commands[0].input.body, "↗ Opened pull request LambdaLabsHQ/xmatrix#189");
  assert.deepEqual(opened, [{ spaceId: "space", channelId: "channel", ownerUserId: "owner",
    repository: "LambdaLabsHQ/xmatrix", number: 189, commandId: "activity:r-3",
    subscriberInstanceId: "instance-1" }]);
  assert.equal(opened.length, 1);
});

test("a failed subscription still records the pull request and reports its class and code", async () => {
  const failure = Object.assign(new Error("Channel not found for the owner"), {
    name: "AppControlError", code: "channel_not_found", status: 404,
  });
  const { commands, port, session } = harness({ pullRequestOpened: async () => { throw failure; } });
  const logged = await capturingConsole(async () => {
    const reply = await port.execute(session, {
      type: "channel_activity", requestId: "r-5", channelId: "channel",
      activity: { kind: "pull_request", url: "https://github.com/a/b/pull/1" },
    });
    assert.equal(reply.type, "channel_message_dispatched");
  });
  assert.equal(commands.length, 1);
  assert.equal(logged.error.length, 0);
  assert.equal(logged.warn.length, 1);
  assert.equal(logged.warn[0][0],
    "Pull request subscription failed event=subscribe errorClass=AppControlError code=channel_not_found status=404");
  assert.equal(String(logged.warn[0][0]).includes("owner"), false);
});

test("a malformed or padded report is refused before anything is written and logs its static reason", async () => {
  const { commands, port, session } = harness();
  session.clientVersion = "4.16.1-beta.60";
  const logged = [];
  const originalError = console.error;
  console.error = (...args) => { logged.push(args); };
  try {
    await assert.rejects(port.execute(session, {
      type: "channel_activity", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/a/b/pull/0" },
    }), (error) => error.failure?.code === "invalid_channel_activity" && error.failure?.reason === undefined &&
      error.failure?.clientVersion === undefined);
    await assert.rejects(port.execute(session, {
      type: "channel_activity", channelId: "channel", messageId: "system:forged",
      activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
    }), (error) => error.failure?.code === "invalid_channel_activity" && error.failure?.clientVersion === undefined);
    session.clientVersion = "not a release";
    await assert.rejects(port.execute(session, {
      type: "channel_activity", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/a/b/pull/0" },
    }), (error) => error.failure?.code === "invalid_channel_activity");
    await assert.rejects(port.execute(session, {
      type: "channel_activity", channelId: "channel", body: "extra",
      activity: { kind: "pull_request", url: "https://github.com/a/b/pull/1" },
    }), (error) => error.failure?.code === "invalid_agent_message_fields");
  } finally {
    console.error = originalError;
  }
  assert.equal(commands.length, 0);
  assert.equal(logged[0]?.[1]?.reason, "pull_request_url");
  assert.equal(logged[0]?.[1]?.clientVersion, "4.16.1-beta.60");
  assert.equal(logged[1]?.[1]?.reason, "activity_message_id");
  assert.equal(logged[1]?.[1]?.clientVersion, "4.16.1-beta.60");
  assert.equal(logged[2]?.[1]?.reason, "pull_request_url");
  assert.equal(logged[2]?.[1]?.clientVersion, undefined);
});

test("an ordinary socket message keeps caller metadata but never Hub-only keys", async () => {
  const { commands, port, session } = harness();
  await port.execute(session, {
    type: "channel_message", requestId: "r-2", channelId: "channel", body: "hello",
    metadata: { kind: "xmatrix.questionnaire.v1", xmatrixProvenance: "system_fact",
      xmatrixActivity: { kind: "plan" }, xmatrixTurnRetry: { version: 1, state: "issued" }, crossChannelReply: { sourceChannelId: "elsewhere" } },
  });
  const [{ input }] = commands;
  assert.equal(input.messageKind, undefined);
  assert.deepEqual(input.residual.appMetadata, {
    kind: "xmatrix.questionnaire.v1",
    xmatrixQuestionnaireInstanceId: session.run.instanceId,
  });
});

test("a work activity report keeps its pre-allocated workMessageId and refuses reserved ids", async () => {
  const { commands, port, session } = harness();
  const reply = await port.execute(session, {
    type: "channel_activity", requestId: "r-work", channelId: "channel",
    messageId: "550e8400-e29b-41d4-a716-446655440000",
    activity: {
      kind: "work",
      startedAt: "2026-12-01T18:00:00Z",
      endedAt: "2026-12-01T18:00:24Z",
      steps: [
        { tool: "Read", detail: "packages/hub/src/index.ts", at: "2026-12-01T18:00:02Z" },
        { tool: "Edit", detail: "packages/hub/src/index.ts", diff: "-old\n+new", at: "2026-12-01T18:00:10Z" },
      ],
    },
  });
  assert.equal(reply.type, "channel_message_dispatched");
  assert.equal(reply.messageId, "550e8400-e29b-41d4-a716-446655440000");
  assert.equal(commands[0].input.messageKind, "xmatrix.activity");
  assert.equal(commands[0].input.body, "Worked for 24s · 2 actions · 1 file");
  assert.equal(commands[0].input.residual.appMetadata.xmatrixActivity.kind, "work");
  assert.equal(commands[0].input.residual.appMetadata.xmatrixActivity.steps[1].diff, "-old\n+new");

  await assert.rejects(port.execute(session, {
    type: "channel_activity", requestId: "r-bad-id", channelId: "channel",
    messageId: "system:forged",
    activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
  }), (error) => error.failure?.code === "invalid_channel_activity");
});

test("in-progress work activity updates an existing work entry in place before falling back to append", async () => {
  const stored = new Map();
  const { commands, port, session } = harness({
    updateWorkActivity: async (input) => {
      if (!stored.has(input.messageId)) return null;
      stored.set(input.messageId, input.activity);
      return { sequence: 7, entityVersion: 2 };
    },
    respond: (family, input) => {
      if (family === "append-message") {
        stored.set(input.messageId, input.residual.appMetadata.xmatrixActivity);
      }
      return { sequence: 7 };
    },
  });
  const workId = "660e8400-e29b-41d4-a716-446655440000";
  const first = await port.execute(session, {
    type: "channel_activity", requestId: "r-cp-1", channelId: "channel", messageId: workId,
    activity: {
      kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:02Z", inProgress: true,
      steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" }],
    },
  });
  assert.equal(first.type, "channel_message_dispatched");
  assert.equal(first.messageId, workId);
  assert.deepEqual(commands.map((c) => c.family), ["update-work-activity", "append-message"]);
  assert.equal(commands[1].input.residual.appMetadata.xmatrixActivity.inProgress, true);

  const second = await port.execute(session, {
    type: "channel_activity", requestId: "r-cp-2", channelId: "channel", messageId: workId,
    activity: {
      kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:09Z",
      steps: [
        { tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" },
        { tool: "Edit", detail: "a.ts", diff: "-old\n+new", at: "2026-12-01T18:00:06Z" },
      ],
    },
  });
  assert.equal(second.type, "channel_message_dispatched");
  assert.equal(second.messageId, workId);
  assert.deepEqual(commands.map((c) => c.family), ["update-work-activity", "append-message", "update-work-activity"]);
  assert.equal(stored.get(workId).inProgress, undefined);
  assert.equal(stored.get(workId).steps[1].diff, "-old\n+new");
});

test("a Hub that accepts activity says so when an Instance connects", async () => {
  const { AGENT_INSTANCE_HUB_CAPABILITIES } = await import(
    "../src/runtime-transport/postgres-agent-instance-port.ts");
  assert.ok(AGENT_INSTANCE_HUB_CAPABILITIES.includes("channel_activity"));
  assert.ok(AGENT_INSTANCE_HUB_CAPABILITIES.includes("channel_activity_work"));
  assert.ok(AGENT_INSTANCE_HUB_CAPABILITIES.includes("channel_activity_work_progress"));
  assert.ok(AGENT_INSTANCE_HUB_CAPABILITIES.includes("block_evaluation_trace_v1"));
});

test("work activity routes exclusively to block_evaluation_traces without writing channel_messages", async () => {
  const upserts = [];
  const { commands, port, session } = harness({
    upsertEvaluationTrace: async (input) => {
      upserts.push(input);
      return {
        spaceId: "space",
        channelId: input.channelId,
        evaluationId: input.evaluationId,
        subjectBlockId: input.subjectBlockId ?? null,
        actorInstanceId: input.actorInstanceId,
        actorName: input.actorName,
        status: input.turn.inProgress ? "running" : "settled",
        turns: [{ ...input.turn, durationMs: 5000 }],
        totalDurationMs: 5000,
        actionCount: input.turn.steps.length,
        addedLines: 0,
        removedLines: 0,
        createdAt: "2026-12-06T10:00:00Z",
        updatedAt: "2026-12-06T10:00:05Z",
      };
    },
  });
  const receipt = await port.execute(session, {
    type: "channel_activity",
    requestId: "r-ledger-1",
    channelId: "channel",
    messageId: "770e8400-e29b-41d4-a716-446655440000",
    activity: {
      kind: "work",
      startedAt: "2026-12-06T10:00:00Z",
      endedAt: "2026-12-06T10:00:05Z",
      evaluationId: "eval-block-13",
      turnId: "turn-1",
      subjectBlockId: "block-13",
      steps: [{ tool: "Read", detail: "file.ts", at: "2026-12-06T10:00:02Z" }],
    },
  });
  assert.equal(receipt.type, "channel_message_dispatched");
  assert.deepEqual(commands.map((c) => c.family), ["upsert-evaluation-trace"]);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].evaluationId, "eval-block-13");
  assert.equal(upserts[0].subjectBlockId, "block-13");
  assert.equal(upserts[0].turn.turnId, "turn-1");
});

test("work activity anchors to explicit afterMessageId or inferred activeMessageId and falls back cleanly if inferred target is gone", async () => {
  const { commands, port, session } = harness();
  session.presentation = { model: "claude-opus-5-5", runtimeState: { activeMessageId: "trigger-block-9" } };
  await port.execute(session, {
    type: "channel_activity", requestId: "r-inferred", channelId: "channel",
    activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
  });
  assert.equal(commands[0].input.afterMessageId, "trigger-block-9");
  assert.equal(commands[0].input.residual.afterMessageId, "trigger-block-9");

  // Explicit afterMessageId wins over inferred activeMessageId.
  await port.execute(session, {
    type: "channel_activity", requestId: "r-explicit", channelId: "channel",
    afterMessageId: "explicit-block-2",
    activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
  });
  assert.equal(commands[1].input.afterMessageId, "explicit-block-2");

  // Conflicting afterMessageId + underMessageId is rejected cleanly.
  await assert.rejects(port.execute(session, {
    type: "channel_activity", requestId: "r-conflict", channelId: "channel",
    afterMessageId: "a", underMessageId: "b",
    activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
  }), (error) => error.failure?.code === "invalid_channel_activity");

  // If inferred activeMessageId belongs to another channel, do not attempt a cross-channel anchor.
  const crossChannel = harness();
  crossChannel.session.presentation = {
    runtimeState: { activeChannelId: "other-channel", activeMessageId: "other-channel-block" },
  };
  await crossChannel.port.execute(crossChannel.session, {
    type: "channel_activity", requestId: "r-cross-channel", channelId: "channel",
    activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
  });
  assert.equal(crossChannel.commands.length, 1);
  assert.equal(crossChannel.commands[0].input.afterMessageId, undefined);
  assert.equal(crossChannel.commands[0].input.residual.afterMessageId, undefined);

  // XMATRIX-HUB-FF: when an inferred activeMessageId is unavailable in this Channel,
  // appendActivity falls back cleanly to tail append without reporting a Hub error.
  const { MessageAuthorityError } = await import("@xmatrix/db");
  const { messageCall } = await import("../src/runtime-transport/runtime-messages.ts");
  let attempts = 0;
  const fallback = harness({
    respond: (_family, input) => messageCall("append-message", async () => {
      attempts += 1;
      if (input.afterMessageId === "deleted-anchor") {
        throw new MessageAuthorityError("invalid_position_target", 400, "Position target is unavailable");
      }
      return { sequence: 8 };
    }),
  });
  fallback.session.presentation = { runtimeState: { activeChannelId: "channel", activeMessageId: "deleted-anchor" } };
  const logged = await capturingConsole(async () => {
    const reply = await fallback.port.execute(fallback.session, {
      type: "channel_activity", requestId: "r-fallback", channelId: "channel",
      activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] },
    });
    assert.equal(reply.type, "channel_message_dispatched");
  });
  assert.equal(attempts, 2);
  assert.equal(fallback.commands.at(-1).input.afterMessageId, undefined);
  assert.equal(logged.error.length, 0, "the work activity appended cleanly at the tail; nothing failed");
  assert.deepEqual(logged.warn.map(([msg, detail]) => [msg, detail.authorityCode, detail.status]),
    [["xMatrix runtime authority rejection", "invalid_position_target", 400]]);
});
