import assert from "node:assert/strict";
import { test } from "node:test";
import { commandResultOf, mergeCommandResults, SYSTEM_ANNOTATION_AUTHOR } from "@xmatrix/protocol";
import { agentTurnFailureAppendCommand } from "../src/runtime-transport/agent-turn-failure-notice.ts";
import { machineRunFailureNoticeCommand, signedOutStartNoticeCommand } from "../src/machine-run-failure-notice.ts";
import { recordRepeatedAgentProblem, updateAgentProblem } from "../src/agent-problem-notice.ts";

const base = { channelId: "channel", instanceId: "instance", runId: "instance#1", ownerUserId: "owner",
  agentName: "test", agentId: "agent", executionKey: "key", senderSnapshot: { model: "model" },
  machineId: "machine", ownerEmail: "owner@example.test", hostId: "host" };

function turn(noticeId, extra = {}) {
  return agentTurnFailureAppendCommand({ ...base, detail: "Request timed out", noticeId, ...extra }).payload;
}

function fixture(command) {
  const source = { messageId: command.messageId, channelId: command.channelId };
  const anchor = { ...source, messageKind: command.messageKind, body: command.body,
    metadata: command.residual.appMetadata,
    from: { ...command.senderSnapshot, instanceId: command.agentRunProof?.instanceId,
      userId: base.ownerUserId, agentId: command.principal.id, kind: command.principal.kind } };
  const messages = [anchor], pushes = [];
  let annotation;
  const dependencies = {
    history: async (_, input) => {
      assert.equal(input.principal.id, base.ownerUserId);
      assert.equal(input.channelId, base.channelId);
      return { messages };
    },
    patch: async (_, input) => {
      assert.equal(input.messageId, source.messageId);
      const payload = input.transform(annotation?.payload);
      if (!payload) return null;
      annotation = { id: input.annotationId, namespace: input.namespace, authorUserId: SYSTEM_ANNOTATION_AUTHOR, payload };
      anchor.commandResult = commandResultOf([annotation]);
      return annotation;
    },
    publish: async (_, input) => pushes.push(input.payload),
  };
  const repeat = next => recordRepeatedAgentProblem({}, { ownerUserId: base.ownerUserId, command: next }, dependencies);
  const attach = retryId => updateAgentProblem({}, source, { retryId }, dependencies);
  return { messages, pushes, anchor, dependencies, repeat, attach };
}

test("one locked annotation counts repeated failures across unrelated messages, including out-of-order replay", async () => {
  const { messages, pushes, anchor, repeat, attach } = fixture(turn("one"));
  messages.push({ messageId: "text", from: { instanceId: "another" } });
  assert.equal(await repeat(turn("one")), false, "replay of the anchor keeps normal append idempotency");
  assert.equal(await repeat(turn("two")), true);
  assert.equal(await repeat(turn("three")), true);
  assert.equal(await repeat(turn("two")), true);
  assert.equal(pushes.length, 2);
  assert.deepEqual(anchor.commandResult.problem, { count: 3, references: ["two", "three"] });
  const retryId = "a".repeat(64);
  assert.equal(await attach(retryId), true);
  assert.equal(await attach(retryId), true);
  assert.equal(await attach("b".repeat(64)), false);
  assert.equal(pushes.length, 3);
  assert.deepEqual(pushes.at(-1), anchor.commandResult);
  assert.deepEqual(mergeCommandResults(pushes.at(-1), pushes[0]), anchor.commandResult);
  assert.deepEqual(mergeCommandResults(pushes[1], pushes.at(-1)), anchor.commandResult);
  assert.equal(await repeat(turn("four", { detail: "New failure" })), false);
  assert.equal(await repeat(turn("four", { senderSnapshot: { model: "new" } })), false);
  messages.push({ messageId: "answer", from: { instanceId: base.instanceId } });
  assert.equal(await repeat(turn("four")), false);
});

test("machine starts across Runs share an unresolved failure but separate sign-in requests keep their own actions", async () => {
  const start = runId => machineRunFailureNoticeCommand({ ...base, runId, detail: "wrapper_startup_failed" });
  const first = fixture(await start("instance#1"));
  assert.equal(await first.repeat(await start("instance#2")), true);
  assert.equal(await first.repeat(await start("other#2")), false);
  assert.deepEqual(first.pushes[0].problem, { count: 2, references: ["instance#2"] });
  const signIn = (runId, sourceMessageId) => signedOutStartNoticeCommand({ ...base, runId, sourceMessageId,
    sourceMention: "@test", signedOut: { machineId: "machine", harness: "codex", program: "Codex" } });
  const second = fixture(await signIn("instance#1", "original"));
  assert.equal(await second.repeat(await signIn("instance#2", "original")), true);
  assert.equal(await second.repeat(await signIn("instance#3", "new")), false);
});

test("a retry follows only its own Run and a failed lookup or withdrawn anchor always falls back to append", async () => {
  const limited = (id, runId = base.runId) => turn(id, { reason: "usage_limited", runId });
  const { repeat, attach, dependencies, pushes } = fixture(limited("one"));
  assert.equal(await repeat(limited("two")), false);
  await attach("a".repeat(64));
  assert.equal(await repeat(limited("two")), true);
  assert.equal(await repeat(limited("three", "instance#2")), false);
  assert.equal(pushes.at(-1).problem.retryId, "a".repeat(64));
  dependencies.patch = async () => null;
  assert.equal(await repeat(limited("three")), false);
  dependencies.history = async () => { throw new Error("unavailable"); };
  assert.equal(await repeat(limited("four")), false);
});
