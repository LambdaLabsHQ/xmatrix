import assert from "node:assert/strict";
import { test } from "node:test";

import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { settleQuestionnaireInPlace } from "../src/command-result.ts";
import { questionnaireAnswerTarget, settledQuestionnaireRefusal } from "../src/questionnaire-answer.ts";
import { answerQuestionnaireCard } from "../src/questionnaire-answer-inbox.ts";
import { QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE, questionnaireStateOf } from "@xmatrix/protocol";

/**
 * A harness withdraws a question it asked on a card (the person answered in
 * the Channel instead, or its turn ended). Hub settles the card in place and
 * broadcasts the card's `questionnaireState` directly on that block — never
 * appending a separate withdrawal prose row to the Channel document.
 */
const session = channelInstanceSession();
const withdrawal = { type: "harness_question_closed", requestId: "report-1", channelId: "channel", cardRequestId: "card-1" };

test("a withdrawal settles only the asking Instance's card in place and appends no document row", async () => {
  const { port, commands } = recordingAgentInstancePort({
    settleQuestionnaire: async () => ({ state: { state: "cancelled" }, changed: true }),
  });
  const receipt = await port.execute(session, withdrawal);
  assert.equal(receipt.type, "pong");
  assert.equal(receipt.requestId, "report-1", "the host keeps the report until Hub answers it");
  assert.deepEqual(commands.map((command) => command.family), ["settle-questionnaire"]);
  const [settle] = commands;
  assert.deepEqual(settle.input, {
    channelId: "channel",
    messageId: "message:card-1",
    settlement: { state: "cancelled" },
    askedByInstanceId: "instance-1",
  });
});

test("settleQuestionnaireInPlace pushes live questionnaireState only when the card newly settles", async () => {
  const pushed = [];
  const first = await settleQuestionnaireInPlace(
    {},
    { channelId: "channel", messageId: "message:card-1", settlement: { state: "cancelled", reason: "interrupted" } },
    {
      settle: async (env, input) => ({ state: input.settlement, changed: true }),
      publish: async (_env, payload) => { pushed.push(payload); },
    },
  );
  assert.deepEqual(first, { state: { state: "cancelled", reason: "interrupted" }, changed: true });
  assert.deepEqual(pushed, [{
    channelId: "channel",
    messageId: "message:card-1",
    state: { state: "cancelled", reason: "interrupted" },
  }]);

  await settleQuestionnaireInPlace(
    {},
    { channelId: "channel", messageId: "message:card-1", settlement: { state: "cancelled" } },
    {
      settle: async () => ({ state: { state: "answered" }, changed: false }),
      publish: async (_env, payload) => { pushed.push(payload); },
    },
  );
  assert.equal(pushed.length, 1, "already settled cards emit no second live state push");
});

test("a malformed withdrawal is refused", async () => {
  const { port } = recordingAgentInstancePort({ settleQuestionnaire: async () => null });
  await assert.rejects(port.execute(session, { ...withdrawal, cardRequestId: "bad id" }));
});

test("an answer names its card, and a settled card refuses it with the reason", () => {
  assert.deepEqual(questionnaireAnswerTarget({ kind: "xmatrix.questionnaire_answer.v1", questionnaireMessageId: " card ",
    answers: { branch: ["main", 3] } }), { cardMessageId: "card", answers: { branch: ["main"] } });
  assert.equal(questionnaireAnswerTarget({ kind: "other", questionnaireMessageId: "card" }), undefined);
  assert.equal(settledQuestionnaireRefusal({ state: "cancelled" }).code, "questionnaire_withdrawn");
  assert.match(settledQuestionnaireRefusal({ state: "cancelled" }).error, /Send it as a new message/u);
  assert.equal(settledQuestionnaireRefusal({ state: "answered" }).code, "questionnaire_answered");
});

test("answerQuestionnaireCard edits the card in place and wakes the runtime from Agent Inbox without a message row", async () => {
  const calls = [];
  const deps = {
    settle: async (_env, input) => {
      calls.push(["settle", input]);
      return { state: input.settlement, changed: true };
    },
    route: async () => ({ spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 }),
    enqueue: async (_env, input) => {
      calls.push(["enqueue", input]);
      return { inserted: true };
    },
    deliver: async (_env, input) => {
      calls.push(["deliver", input]);
      return { delivered: true, unsupported: false };
    },
    appendMessage: async () => {
      calls.push(["append"]);
      return Response.json({});
    },
  };
  const result = await answerQuestionnaireCard({}, {
    channelId: "channel",
    messageId: "card-1",
    answers: { q1: ["allow"] },
    answerText: "allow",
    requestKey: "rq-1",
    targetInstanceId: "ins-1",
    principal: { kind: "user", id: "u1" },
  }, deps);
  assert.deepEqual(result, {
    state: { state: "answered", answers: { q1: ["allow"] } },
    changed: true,
    wokeRuntime: true,
  });
  assert.deepEqual(calls.map(([kind]) => kind), ["settle", "enqueue", "deliver"]);
  const [, enqueued] = calls.find(([kind]) => kind === "enqueue");
  assert.equal(enqueued.inboxId, "questionnaire-answer:card-1");
  assert.equal(enqueued.wakeKind, "questionnaire-answer");
  assert.equal(enqueued.targetInstanceId, "ins-1");
  assert.equal(enqueued.sourceBlockId, "card-1");
  assert.deepEqual(enqueued.payload, {
    kind: "xmatrix.questionnaire_answer.v1",
    questionnaireMessageId: "card-1",
    xmatrixQuestionnaireInstanceId: "ins-1",
    requestKey: "rq-1",
    answers: { q1: ["allow"] },
  });
  const [, delivered] = calls.find(([kind]) => kind === "deliver");
  assert.deepEqual(delivered.wake, {
    type: "agent_inbox_wake",
    channelId: "channel",
    inboxId: "questionnaire-answer:card-1",
    wakeKind: "questionnaire-answer",
    sourceBlockId: "card-1",
    payload: enqueued.payload,
  });
});

test("answerQuestionnaireCard keeps the legacy quiet envelope only for an unsupported runtime", async () => {
  const appended = [];
  const result = await answerQuestionnaireCard({}, {
    channelId: "channel",
    messageId: "card-1",
    answers: { q1: ["allow"] },
    answerText: "allow",
    requestKey: "rq-1",
    targetInstanceId: "ins-old",
    principal: { kind: "user", id: "u1" },
  }, {
    settle: async (_env, input) => ({ state: input.settlement, changed: true }),
    route: async () => ({ spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 }),
    enqueue: async () => ({ inserted: true }),
    deliver: async () => ({ delivered: false, unsupported: true }),
    appendMessage: async (_env, channelId, command) => {
      appended.push({ channelId, command });
      return Response.json({});
    },
  });
  assert.equal(result?.wokeRuntime, false);
  assert.equal(appended.length, 1);
  assert.equal(appended[0].channelId, "channel");
  assert.equal(appended[0].command.messageId, "questionnaire-answer:card-1");
  assert.equal(appended[0].command.residual.appMetadata.kind, "xmatrix.questionnaire_answer.v1");
});

test("only the Hub's own annotation settles a card", () => {
  const hub = { namespace: QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE, authorUserId: "system:xmatrix", payload: { state: "cancelled" } };
  assert.deepEqual(questionnaireStateOf([hub]), { state: "cancelled" });
  assert.deepEqual(
    questionnaireStateOf([{ ...hub, payload: { state: "cancelled", reason: "interrupted" } }]),
    { state: "cancelled", reason: "interrupted" },
  );
  assert.equal(questionnaireStateOf([{ ...hub, authorUserId: "user:mallory" }]), undefined);
  assert.equal(questionnaireStateOf([{ ...hub, payload: { state: "open" } }]), undefined);
  assert.deepEqual(questionnaireStateOf([{ ...hub, payload: { state: "answered", answers: { q: ["a", 1] } } }]),
    { state: "answered", answers: { q: ["a"] } });
});
