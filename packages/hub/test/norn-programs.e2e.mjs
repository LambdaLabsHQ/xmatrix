import { answerNornRequest, askNornQuestion, createPgSpawnableScenario, inTestTransaction, isSpawnOf, runHubCommand as run, startMockUserHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { assert, connectAgent, runAgentConnection, channelHistory, mintAgentRunToken, MOCK_TOKEN, postChannelMessage, randomUUID, test } from "./agent-mention-spawn.fixture.mjs";

const program = source => `Run this review.\n\n\`\`\`norn run\n${source}\n\`\`\``;
const until = async (read, what) => {
  for (const deadline = Date.now() + 30_000; Date.now() < deadline;) {
    const value = await read();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  throw new Error(`timed out waiting for ${what}`);
};

// Request authority boundaries (403/404/409), question option validation,
// multi-block partition, and syntax refusals are formally proved in Z3
// (`packages/core-mbt/mbt/norn_request_policy.mbt`) and verified in
// `norn-request-formal-contract.test.mjs`, `norn-host.test.mjs`, and
// `norn-programs-postgres.test.mjs`. This E2E proves the orthogonal Workerd +
// Daemon + Run-to-Human question card round-trip wiring end to end.
test("a program in a message asks an Agent, bridges a Run question card to a person, and stops the Run on completion", async () => {
  const ownerId = `norn-${randomUUID()}`;
  const worker = await startMockUserHubWorker({ id: ownerId, email: "norn@example.com", name: "Norn" });
  let daemon, agent;
  try {
    const scenario = await createPgSpawnableScenario(worker, { agentName: "codex" });
    ({ daemon } = scenario);
    const { channelId, spaceId, registration } = scenario;
    const messages = async () => (await channelHistory(worker, MOCK_TOKEN, channelId, 50)).messages;
    const readProgram = async (programId) => {
      const response = await worker.fetch(`/api/spaces/${encodeURIComponent(spaceId)}/norn-programs/${encodeURIComponent(programId)}`,
        { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } });
      assert.equal(response.status, 200);
      return (await response.json()).program;
    };
    await inTestTransaction(tx => tx.query({ text: `INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ($1,'Norn','norn@example.com','norn',1,now(),now()) ON CONFLICT (id) DO NOTHING`, values: [ownerId] }));
    const answer = (ref, body, token = MOCK_TOKEN) => worker.fetch(`/api/channels/${channelId}/norn-requests/${ref}/answer`,
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });

    const sent = (await postChannelMessage(worker, MOCK_TOKEN, channelId, program(`type verdict = Sound | Flawed(string)
switch run(@codex, "Review the design")->wait {
| Answered(Sound) => "sound"
| Answered(Flawed(why)) => why
| other => fail(other)
}`))).message;
    const delivery = await until(async () => (await messages()).find(message =>
      message.replyToMessageId === sent.messageId && message.body.startsWith("@codex\n")), "the delivery");
    const requestRef = /`request:(r[a-z0-9]+)`/u.exec(delivery.body)?.[1];
    assert.ok(requestRef, delivery.body);
    const spawn = await daemon.inbox.waitFor(message => message.type === "machine_spawn_agent" &&
      message.channelId === channelId && isSpawnOf(message, registration), "the holder's spawn");
    const runToken = await mintAgentRunToken(worker, daemon, spawn, channelId);

    const context = await (await worker.fetch(`/api/channels/${channelId}/launch-context?startedFor=${encodeURIComponent(delivery.messageId)}`,
      { headers: { Authorization: `Bearer ${runToken}` } })).json();
    assert.match(context.startedForPrompt, /Review the design/u);
    assert.doesNotMatch(context.text ?? "", /Run this review/u);

    const listed = await run(worker, runToken, ["requests"]);
    assert.match(listed.stdout, new RegExp(`You hold:\\n  ${requestRef}\\t`, "u"));
    assert.equal((await answerNornRequest(worker, MOCK_TOKEN, requestRef, "Sound")).status, 403);
    assert.match((await answerNornRequest(worker, runToken, requestRef, "Fine")).body.refusal, /The report must be verdict/u);

    // Run asks a person via Run-scoped request API; person answers on the card; answer returns to the Run.
    assert.equal((await askNornQuestion(worker, runToken, { verb: "confirm", who: "@Norn", question: "Use the fast path?", by: "1d", otherwise: "No" })).status, 200);
    const question = await until(async () => (await messages()).find(message =>
      message.messageResidual?.appMetadata?.nornRequest?.text === "Use the fast path?"), "the Run's question");
    const connect = capabilities => connectAgent(worker, { ...runAgentConnection(spawn, channelId, scenario), capabilities }, runToken);
    agent = await connect(["agent_inbox_frame", "agent_inbox_instructions_v1"]);
    assert.equal((await (await answer(question.messageResidual.appMetadata.nornRequest.ref, { outcome: "answered", text: "Yes" })).json()).status, "completed");
    const wake = await agent.inbox.waitFor(frame => frame.type === "agent_inbox_wake" && frame.wakeKind === "norn-end-wake",
      "the answer coming back to the Run");
    assert.match(wake.payload.body, /^@codex:\d+ The program finished: Answered\(Yes\)$/u);
    assert.equal(wake.sequence, undefined);
    assert.equal(wake.sourceBlockId, undefined);
    agent.ws.close();
    agent = await connect(["agent_inbox_frame"]);
    const replay = await agent.inbox.waitFor(frame => frame.type === "channel_message_received" &&
      frame.message.messageId === wake.inboxId, "legacy resume of pending program result");
    assert.equal(replay.message.body, wake.payload.body);
    assert.equal(replay.message.sequence, undefined);
    agent.ws.send(JSON.stringify({ type: "channel_message_ack", channelId, messageId: wake.inboxId }));
    await agent.request({ type: "ping" });
    const query = text => inTestTransaction(tx => tx.query({ text, values: [channelId] }));
    assert.deepEqual(await query(`SELECT wake_kind,acknowledged_at IS NOT NULL AS consumed FROM data.agent_inbox
      WHERE channel_id=$1 ORDER BY wake_kind`),
      [{ wake_kind: "norn-ask", consumed: true }, { wake_kind: "norn-end-wake", consumed: true }]);
    assert.deepEqual(await query(`SELECT message_id FROM data.messages WHERE channel_id=$1
      AND (message_id LIKE 'norn-ask:%' OR message_id LIKE 'norn-end:norn-ask:%')`), []);

    const answered = await answerNornRequest(worker, runToken, requestRef, "Flawed(\"no owner on failure\")");
    assert.equal(answered.status, 200);
    assert.equal(answered.body.status, "completed");
    assert.equal((await answerNornRequest(worker, runToken, requestRef, "Sound")).status, 409);

    const ended = await until(async () => {
      const current = await readProgram(sent.messageId);
      return current?.state === "completed" ? current : null;
    }, "the program's owned completion state");
    assert.equal(ended.result, "no owner on failure");
    assert.equal((await messages()).some(message => message.messageId.startsWith("norn-answer:")), false,
      "an Agent's accepted answer edits the request card without an answer block");
    const stop = await daemon.inbox.waitFor(message => message.type === "machine_stop_agent" && message.runId === spawn.runId, "the holder's stop");
    assert.equal(stop.runId, spawn.runId);
    assert.equal((await messages()).some(message =>
      message.replyToMessageId === sent.messageId && message.body.startsWith("The program finished")), false,
      "human-authored channel programs own their terminal result instead of appending a standalone norn-end message");
  } finally {
    agent?.ws.close();
    daemon?.ws.close();
    await worker.stop();
  }
});
