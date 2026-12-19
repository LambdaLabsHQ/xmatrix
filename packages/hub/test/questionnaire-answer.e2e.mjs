import assert from "node:assert/strict";
import test from "node:test";
import { HARNESS_QUESTIONNAIRE_KIND, HUB_ROUTES, QUESTIONNAIRE_ANSWER_KIND } from "@xmatrix/protocol";
import { connectAgent, createPgSpawnableScenario, inTestTransaction, launchScenarioRun,
  MOCK_TOKEN, postChannelMessage, randomUUID, startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";

// Cross the real HTTP, PostgreSQL and socket boundaries: no history filter
// can mask a second row, and the runtime must get the key from the locked card.
test("a card answer survives reconnect and only edits its block, including legacy clients", async () => {
  const owner = randomUUID();
  const worker = await startMockUserHubWorker({ id: owner, name: "Owner", email: "owner@example.com" });
  let scenario, agent;
  try {
    scenario = await createPgSpawnableScenario(worker, { agentName: "codex" });
    const { channelId } = scenario;
    await inTestTransaction(tx => tx.query({ text: `INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ($1,'Owner','owner@example.com','owner',1,now(),now()) ON CONFLICT (id) DO NOTHING`, values: [owner] }));
    const { body, token } = await launchScenarioRun(worker, scenario);
    const connect = capabilities => connectAgent(worker, { ...body, capabilities }, token);
    const post = (path, data) => worker.fetch(path, { method: "POST",
      headers: { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(data) });
    const sql = text => inTestTransaction(tx => tx.query({ text, values: [channelId] }));
    const count = () => sql("SELECT count(*)::int AS count FROM data.messages WHERE channel_id=$1");
    const ask = async requestKey => (await postChannelMessage(worker, token, channelId, "Choose", {
      launch: false, metadata: { kind: HARNESS_QUESTIONNAIRE_KIND, requestKey,
        questions: [{ id: "q", label: "Choose", options: [{ id: "o1", label: "allow" }] }] },
    })).message.messageId;
    const card = await ask("first");
    const answers = { q: ["allow"] };
    const path = HUB_ROUTES.channel_block_answer(channelId, card);
    const before = await count();
    assert.equal((await post(path, { answers, requestKey: "ignored" })).status, 400);
    const response = await post(path, { answers });
    assert.equal(response.status, 200, await response.clone().text());
    assert.deepEqual((await response.json()).questionnaireState, { state: "answered", answers });
    assert.equal((await post(path, { answers })).status, 409);
    assert.deepEqual(await count(), before);

    agent = await connect(["agent_inbox_frame"]);
    const wake = await agent.inbox.waitFor(frame => frame.type === "agent_inbox_wake", "pending card on connect");
    assert.equal(wake.sourceBlockId, card);
    assert.equal(wake.payload.requestKey, "first");
    assert.deepEqual(wake.payload.answers, answers);
    agent.ws.send(JSON.stringify({ type: "agent_inbox_ack", channelId, inboxId: wake.inboxId }));
    await agent.request({ type: "ping" });
    const dispatched = await agent.request({ type: "channel_message", channelId, body: "Choose",
      metadata: { kind: HARNESS_QUESTIONNAIRE_KIND, requestKey: "native", harness: "codex",
        questions: [{ id: "q", label: "Choose", options: [{ id: "o1", label: "allow" }] }] } });
    assert.equal(dispatched.type, "channel_message_dispatched");
    const [request] = await sql("SELECT request_ref,delivery_message_id FROM data.norn_requests WHERE channel_id=$1");
    assert.equal(request?.delivery_message_id, dispatched.messageId);
    const nativeCount = await count();
    // A direct edit cannot bypass the current request holder.
    assert.equal((await post(HUB_ROUTES.channel_block_answer(channelId, dispatched.messageId), { answers })).status, 404);
    const native = await post(HUB_ROUTES.channel_norn_request_answer(channelId, request.request_ref),
      { outcome: "answered", text: "Choose: allow", answers });
    assert.equal(native.status, 200, await native.clone().text());
    const bridged = await agent.inbox.waitFor(entry => entry.type === "agent_inbox_wake" &&
      entry.sourceBlockId === dispatched.messageId, "live answer to a native request");
    assert.equal(bridged.payload.requestKey, "native");
    assert.deepEqual(bridged.payload.answers, answers);
    agent.ws.send(JSON.stringify({ type: "agent_inbox_ack", channelId, inboxId: bridged.inboxId }));
    await agent.request({ type: "ping" });
    assert.deepEqual(await count(), nativeCount);
    agent.ws.close();

    agent = await connect([]);
    const second = await ask("second");
    const beforeLegacy = await count();
    const legacy = await post(HUB_ROUTES.channel_messages(channelId), {
      body: "allow", replyToMessageId: second,
      metadata: { kind: QUESTIONNAIRE_ANSWER_KIND, questionnaireMessageId: second, requestKey: "wrong", answers },
    });
    assert.equal(legacy.status, 200, await legacy.clone().text());
    const frame = await agent.inbox.waitFor(entry => entry.type === "channel_message_received" &&
      entry.message.metadata?.kind === QUESTIONNAIRE_ANSWER_KIND, "legacy wire answer");
    assert.equal(frame.message.metadata.requestKey, "second");
    assert.equal(frame.message.sequence, undefined);
    agent.ws.send(JSON.stringify({ type: "channel_message_ack", channelId, messageId: frame.message.messageId }));
    await agent.request({ type: "ping" });
    assert.deepEqual(await count(), beforeLegacy);
    assert.deepEqual(await sql(`SELECT count(*)::int AS total, count(acknowledged_at)::int AS done
      FROM data.agent_inbox WHERE channel_id=$1 AND wake_kind='questionnaire-answer'`), [{ total: 3, done: 3 }]);
  } finally {
    agent?.ws.close();
    scenario?.daemon.ws.close();
    await worker.stop();
  }
});
